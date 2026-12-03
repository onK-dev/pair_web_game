// Supabase Edge Function (Deno): 끝난 원정을 정산하고 Claude로 탐사 일지를 쓴다.
// 5분마다 예약 실행(pg_cron)으로 호출된다. 초안이며 아직 실제 프로젝트에서 실행해 보지 않았다.
//
// 필요한 비밀 값 (supabase secrets set ...):
//   ANTHROPIC_API_KEY   Claude Console에서 발급한 API 키 (브라우저 코드에는 절대 넣지 않는다)
//   CRON_SECRET         예약 실행만 이 함수를 부를 수 있게 하는 임의의 긴 문자열
//   NARRATION_MODEL     (선택) 서술 모델. 기본값 claude-opus-5-5
// SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY는 Supabase가 자동으로 넣어 준다.

import Anthropic from "npm:@anthropic-ai/sdk@^1.16.0";
import { createClient } from "npm:@supabase/supabase-js@2";
import {
  buildNarrationRequest,
  resolveExpedition,
  templateNarration,
  WORLD_BIBLE,
  type Character,
  type DurationHours,
  type Expedition,
  type ExpeditionResult,
  type ExpeditionMode,
  type Inventory,
} from "../_shared/game/index.ts";

const BATCH = 20;
const MODEL = Deno.env.get("NARRATION_MODEL") ?? "claude-opus-5-5";
// 서버 측 거절 대체(fallbacks)를 지원하는 모델에서만 켠다
const FALLBACK_CAPABLE = new Set(["claude-opus-5-5", "claude-sonnet-5-5", "claude-fable-5-2"]);

const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
const anthropic = new Anthropic(); // ANTHROPIC_API_KEY를 환경에서 읽는다

interface ExpeditionRow {
  id: string;
  party_id: string;
  character_id: string;
  zone_id: string;
  mode: ExpeditionMode;
  duration_hours: DurationHours;
  rations: string[];
  started_at: string;
  ends_at: string;
}

function toExpedition(row: ExpeditionRow): Expedition {
  return {
    id: row.id,
    characterId: row.character_id,
    zoneId: row.zone_id,
    mode: row.mode,
    durationHours: row.duration_hours,
    rations: row.rations,
    startedAt: Date.parse(row.started_at),
    endsAt: Date.parse(row.ends_at),
    status: "active",
  };
}

async function narrate(result: ExpeditionResult, character: Character): Promise<{ text: string; narrator: "llm" | "template" }> {
  try {
    const params = {
      model: MODEL,
      max_tokens: 4000,
      output_config: { effort: "low" as const },
      system: [{ type: "text" as const, text: WORLD_BIBLE, cache_control: { type: "ephemeral" as const } }],
      messages: [{ role: "user" as const, content: buildNarrationRequest(result, character) }],
      ...(FALLBACK_CAPABLE.has(MODEL)
        ? { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" as const }
        : {}),
    };
    const response = await anthropic.beta.messages.create(params);
    if (response.stop_reason === "refusal") throw new Error("서술 요청이 거절됨");
    const text = response.content
      .map((block) => (block.type === "text" ? block.text : ""))
      .join("")
      .trim();
    if (!text) throw new Error("빈 서술");
    return { text, narrator: "llm" };
  } catch (error) {
    if (error instanceof Anthropic.RateLimitError) console.error("Claude 사용량 제한, 템플릿으로 대체");
    else if (error instanceof Anthropic.APIError) console.error(`Claude API 오류 ${error.status}: ${error.message}`);
    else console.error("서술 실패, 템플릿으로 대체:", error);
    return { text: templateNarration(result, character), narrator: "template" };
  }
}

async function settleOne(row: ExpeditionRow): Promise<"done" | "skipped"> {
  // 다른 실행과 겹치지 않게 'resolving'으로 먼저 선점한다
  const { data: claimed } = await supabase
    .from("expeditions")
    .update({ status: "resolving" })
    .eq("id", row.id)
    .eq("status", "active")
    .select("id");
  if (!claimed || claimed.length === 0) return "skipped";

  const { data: charRow, error } = await supabase
    .from("characters")
    .select("id, state, inventory")
    .eq("id", row.character_id)
    .single();
  if (error || !charRow) throw new Error(`캐릭터를 찾을 수 없음: ${row.character_id}`);

  const character = { ...(charRow.state as Character), id: charRow.id };
  const outcome = resolveExpedition(toExpedition(row), character, charRow.inventory as Inventory);
  const narration = await narrate(outcome.result, outcome.character);

  // 보고서가 먼저 들어가야 중복 정산이 막힌다 (expedition_id unique)
  const { error: reportError } = await supabase.from("reports").insert({
    party_id: row.party_id,
    expedition_id: row.id,
    character_id: row.character_id,
    result: outcome.result,
    narration: narration.text,
    narrator: narration.narrator,
  });
  if (reportError) throw reportError;

  await supabase
    .from("characters")
    .update({ state: outcome.character, inventory: outcome.inventory, updated_at: new Date().toISOString() })
    .eq("id", row.character_id);
  await supabase.from("expeditions").update({ status: "resolved" }).eq("id", row.id);

  // TODO(다음 단계): 이 캐릭터 주인의 push_subscriptions로 "원정대가 돌아왔습니다" 웹 푸시 보내기
  return "done";
}

Deno.serve(async (req) => {
  if (req.headers.get("Authorization") !== `Bearer ${Deno.env.get("CRON_SECRET")}`) {
    return new Response("unauthorized", { status: 401 });
  }
  const { data: due, error } = await supabase
    .from("expeditions")
    .select("id, party_id, character_id, zone_id, mode, duration_hours, rations, started_at, ends_at")
    .eq("status", "active")
    .lte("ends_at", new Date().toISOString())
    .order("ends_at")
    .limit(BATCH);
  if (error) return new Response(error.message, { status: 500 });

  const summary = { done: 0, skipped: 0, failed: 0 };
  for (const row of (due ?? []) as ExpeditionRow[]) {
    try {
      summary[await settleOne(row)] += 1;
    } catch (e) {
      summary.failed += 1;
      console.error(`원정 ${row.id} 정산 실패:`, e);
      // 실패한 원정은 다음 실행에서 다시 시도하도록 되돌린다
      await supabase.from("expeditions").update({ status: "active" }).eq("id", row.id).eq("status", "resolving");
    }
  }
  return Response.json(summary);
});
