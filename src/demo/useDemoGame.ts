// 데모 모드: 서버 없이 한 기기에서 두 사람 역할을 번갈아 해 보는 저장소.
// localStorage에 저장하고, 서술은 템플릿으로 만든다. Supabase 연결 후에도 화면 확인용으로 남겨 둔다.

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  buildFacility,
  collectProduction,
  cook,
  craftEquipment,
  createCharacter,
  eat,
  emptyShelter,
  equipmentById,
  facilityById,
  HOUR_MS,
  ITEMS,
  josa,
  planRecipe,
  resolveExpedition,
  shelterBonuses,
  startExpedition,
  templateNarration,
  treat,
  type Character,
  type Expedition,
  type FacilityId,
  type LootLine,
  type RecipeDef,
  type Report,
  type Shelter,
  type StartParams,
} from "@game";

export type PlayerId = "p1" | "p2";

export interface ShelterLogLine {
  at: number;
  text: string;
}

export interface DemoState {
  version: 2;
  /** 데모용 시간 빨리 감기(ms) */
  clockOffset: number;
  activePlayer: PlayerId;
  characters: Record<PlayerId, Character>;
  /** 두 사람이 함께 쓰는 은신처(공용 저장고와 시설) */
  shelter: Shelter;
  expeditions: Expedition[];
  reports: Report[];
  shelterLog: ShelterLogLine[];
}

const STORAGE_KEY = "remaining-road-demo-v3";
const OLD_KEYS = ["remaining-road-demo-v1", "remaining-road-demo-v2"];
const LOG_LIMIT = 40;

function newId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function lootText(lines: LootLine[]): string {
  return lines.map((l) => `${ITEMS[l.itemId]?.name ?? l.itemId} ${l.qty}`).join(", ");
}

function initialState(): DemoState {
  const now = Date.now();
  return {
    version: 2,
    clockOffset: 0,
    activePlayer: "p1",
    characters: {
      p1: createCharacter("p1", "하린", "medic", now),
      p2: createCharacter("p2", "도윤", "mechanic", now),
    },
    // 첫날 짐: 두 사람이 들고 온 것을 한데 모았다. 화덕 하나는 바로 지을 수 있게 재료를 넣어 둔다
    shelter: emptyShelter({
      baguette: 3, canned_beans: 1, herb: 1, water: 2, wild_greens: 1, chorizo: 2,
      scrap: 3, parts: 1, cloth: 1,
    }),
    expeditions: [],
    reports: [],
    shelterLog: [{ at: now, text: "버려진 와이너리의 지하 저장고에 짐을 풀었다. 들고 온 것을 한 선반에 모았다." }],
  };
}

function load(): DemoState {
  for (const k of OLD_KEYS) localStorage.removeItem(k);
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as DemoState;
      if (parsed.version === 2) return parsed;
    }
  } catch {
    // 저장값이 깨졌으면 새로 시작한다
  }
  return initialState();
}

function pushLog(state: DemoState, lines: ShelterLogLine[]): ShelterLogLine[] {
  return [...lines, ...state.shelterLog].slice(0, LOG_LIMIT);
}

/** 시간이 흐른 만큼 시설 생산물을 거두고, 끝난 원정을 정산한다 */
function settle(state: DemoState, now: number): DemoState {
  let next = state;

  const harvest = collectProduction(next.shelter, now);
  const facilitiesMoved = harvest.shelter.facilities !== next.shelter.facilities &&
    JSON.stringify(harvest.shelter.facilities) !== JSON.stringify(next.shelter.facilities);
  if (harvest.produced.length > 0 || facilitiesMoved) {
    next = {
      ...next,
      shelter: harvest.shelter,
      shelterLog: harvest.produced.length > 0
        ? pushLog(next, [{ at: now, text: `시설에서 거둔 것: ${lootText(harvest.produced)}` }])
        : next.shelterLog,
    };
  }

  const due = next.expeditions.filter((e) => e.status === "active" && e.endsAt <= now);
  if (due.length === 0) return next;

  const characters = { ...next.characters };
  let shelter = next.shelter;
  const reports: Report[] = [];
  const logs: ShelterLogLine[] = [];
  for (const exp of [...due].sort((a, b) => a.endsAt - b.endsAt)) {
    const pid = exp.characterId as PlayerId;
    const partner: PlayerId = pid === "p1" ? "p2" : "p1";
    const outcome = resolveExpedition(exp, characters[pid], shelter.stash, shelterBonuses(shelter));
    characters[pid] = outcome.character;
    shelter = { ...shelter, stash: outcome.stash };
    reports.push({
      id: newId("rep"),
      expeditionId: exp.id,
      characterId: pid,
      createdAt: exp.endsAt,
      result: outcome.result,
      narration: templateNarration(outcome.result, characters[pid], characters[partner].name),
      narrator: "template",
    });
    const who = characters[pid].name;
    logs.push({
      at: exp.endsAt,
      text: outcome.result.loot.length > 0
        ? `${josa(who, "이/가")} 돌아와 선반에 짐을 풀었다: ${lootText(outcome.result.loot)}`
        : `${josa(who, "이/가")} 빈손으로 돌아왔다.`,
    });
  }
  const dueIds = new Set(due.map((e) => e.id));
  return {
    ...next,
    characters,
    shelter,
    expeditions: next.expeditions.filter((e) => !dueIds.has(e.id)),
    reports: [...reports.sort((a, b) => b.createdAt - a.createdAt), ...next.reports].slice(0, 60),
    shelterLog: pushLog(next, logs.sort((a, b) => b.at - a.at)),
  };
}

export type ActionResult = { ok: true; message?: string } | { ok: false; reason: string };

export function useDemoGame() {
  const [state, setState] = useState<DemoState>(load);
  const [tick, setTick] = useState(() => Date.now());

  const now = tick + state.clockOffset;

  useEffect(() => {
    const t = setInterval(() => setTick(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  // 시간이 흐르면 생산물과 끝난 원정을 정산한다
  useEffect(() => {
    setState((s) => settle(s, Date.now() + s.clockOffset));
  }, [tick]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  }, [state]);

  const me = state.activePlayer;
  const partner: PlayerId = me === "p1" ? "p2" : "p1";
  const myName = state.characters[me].name;

  const activeExpedition = useMemo(
    () => state.expeditions.find((e) => e.characterId === me && e.status === "active") ?? null,
    [state.expeditions, me],
  );

  const start = useCallback(
    (params: Omit<StartParams, "id">): ActionResult => {
      if (state.expeditions.some((e) => e.characterId === me)) return { ok: false, reason: "이미 원정 중이다." };
      const out = startExpedition(
        state.characters[me], state.shelter.stash, { ...params, id: newId("exp") }, now, shelterBonuses(state.shelter),
      );
      if (!out.ok) return out;
      setState((s) => ({
        ...s,
        characters: { ...s.characters, [me]: out.character },
        shelter: { ...s.shelter, stash: out.stash },
        expeditions: [...s.expeditions, out.expedition],
        shelterLog: params.rations.length > 0
          ? pushLog(s, [{ at: now, text: `${josa(myName, "이/가")} 식량을 챙겨 나갔다: ${params.rations.map((id) => ITEMS[id]?.name ?? id).join(", ")}` }])
          : s.shelterLog,
      }));
      return { ok: true };
    },
    [state, me, now, myName],
  );

  /** 레시피를 고르면 저장고에서 재료를 자동으로 골라 요리한다 */
  const cookRecipe = useCallback(
    (recipe: RecipeDef): ActionResult => {
      const plan = planRecipe(recipe, state.characters[me].job, state.shelter);
      if (!plan.ok) return { ok: false, reason: plan.reason };
      const out = cook(state.characters[me].job, state.shelter, plan.ingredients);
      if (!out.ok) return out;
      const used = plan.ingredients.map((id) => ITEMS[id]?.name ?? id).join(", ");
      setState((s) => ({
        ...s,
        shelter: { ...s.shelter, stash: out.stash },
        shelterLog: pushLog(s, [{ at: now, text: `${josa(myName, "이/가")} ${josa(used, "으로/로")} ${out.recipe.name} ${out.servings}인분을 만들었다.` }]),
      }));
      return { ok: true, message: `${out.recipe.name} ${out.servings}인분 완성` };
    },
    [state, me, now, myName],
  );

  const doEat = useCallback(
    (itemId: string): ActionResult => {
      const out = eat(state.characters[me], state.shelter.stash, itemId);
      if (!out.ok) return out;
      setState((s) => ({
        ...s,
        characters: { ...s.characters, [me]: out.character },
        shelter: { ...s.shelter, stash: out.stash },
      }));
      return { ok: true, message: `체력 ${out.healed} 회복` };
    },
    [state, me],
  );

  const doTreat = useCallback(
    (target: PlayerId): ActionResult => {
      const out = treat(state.characters[me], state.shelter.stash, state.characters[target]);
      if (!out.ok) return out;
      const patientName = target === me ? "자기" : state.characters[target].name;
      setState((s) => ({
        ...s,
        characters: { ...s.characters, [target]: out.patient },
        shelter: { ...s.shelter, stash: out.stash },
        shelterLog: pushLog(s, [{ at: now, text: `${josa(myName, "이/가")} ${patientName}의 상처를 치료했다.` }]),
      }));
      return { ok: true, message: `${state.characters[target].name} 치료 완료` };
    },
    [state, me, now, myName],
  );

  const build = useCallback(
    (id: FacilityId): ActionResult => {
      const out = buildFacility(state.characters[me].job, state.shelter, id, now);
      if (!out.ok) return out;
      setState((s) => ({
        ...s,
        shelter: out.shelter,
        shelterLog: pushLog(s, [{ at: now, text: `${josa(myName, "이/가")} ${out.message}` }]),
      }));
      return { ok: true, message: `${facilityById(id).name} 완성` };
    },
    [state, me, now, myName],
  );

  const craft = useCallback(
    (equipmentId: string, target: PlayerId): ActionResult => {
      const out = craftEquipment(state.characters[me].job, state.shelter, equipmentId, state.characters[target]);
      if (!out.ok) return out;
      const gear = equipmentById(equipmentId).name;
      const text = target === me
        ? `${josa(myName, "이/가")} 자기가 쓸 ${josa(gear, "을/를")} 만들었다.`
        : `${josa(myName, "이/가")} ${out.message}`;
      setState((s) => ({
        ...s,
        shelter: out.shelter,
        characters: { ...s.characters, [target]: out.character },
        shelterLog: pushLog(s, [{ at: now, text }]),
      }));
      return { ok: true, message: `${gear} 완성` };
    },
    [state, me, now, myName],
  );

  const fastForward = useCallback((hours: number) => {
    setState((s) => ({ ...s, clockOffset: s.clockOffset + hours * HOUR_MS }));
  }, []);

  const switchPlayer = useCallback(() => {
    setState((s) => ({ ...s, activePlayer: s.activePlayer === "p1" ? "p2" : "p1" }));
  }, []);

  const reset = useCallback(() => setState(initialState()), []);

  return {
    state,
    now,
    me,
    partner,
    character: state.characters[me],
    partnerCharacter: state.characters[partner],
    shelter: state.shelter,
    stash: state.shelter.stash,
    activeExpedition,
    partnerExpedition: state.expeditions.find((e) => e.characterId === partner) ?? null,
    reports: state.reports,
    actions: {
      start, cookRecipe, eat: doEat, treat: doTreat, build, craft, fastForward, switchPlayer, reset,
    },
  };
}

export type DemoGame = ReturnType<typeof useDemoGame>;
