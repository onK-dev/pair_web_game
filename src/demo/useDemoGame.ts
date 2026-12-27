// 데모 모드: 서버 없이 한 기기에서 두 사람 역할을 번갈아 해 보는 저장소.
// localStorage에 저장하고, 서술은 템플릿으로 만든다. Supabase 연결 후에도 화면 확인용으로 남겨 둔다.

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  addItems,
  buildFacility,
  buyDecor,
  claimFocus,
  emptyDecor,
  emptyFocus,
  finishFocus,
  FOCUS_KINDS,
  placeDecor,
  removeDecor,
  startFocus,
  stopFocus,
  type DecorState,
  type FocusKind,
  type FocusMinutes,
  type FocusState,
  buildTimeline,
  collectProduction,
  cook,
  createCharacter,
  equipFromRack,
  finishCraft,
  gearName,
  salvageFromRack,
  startCraft,
  eat,
  emptyShelter,
  equipmentById,
  facilityById,
  HOUR_MS,
  ITEMS,
  josa,
  planRecipe,
  resolveExpedition,
  startExpedition,
  templateNarration,
  treat,
  type Character,
  type CraftNote,
  type CraftRequest,
  type Expedition,
  type ExpeditionResult,
  type TimelineEntry,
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

export interface PendingOutcome {
  result: ExpeditionResult;
  character: Character;
  timeline: TimelineEntry[];
}

export interface DemoState {
  version: 5;
  /** 데모용 시간 빨리 감기(ms) */
  clockOffset: number;
  activePlayer: PlayerId;
  characters: Record<PlayerId, Character>;
  /** 두 사람이 함께 쓰는 은신처(공용 저장고와 시설) */
  shelter: Shelter;
  expeditions: Expedition[];
  /** 출발할 때 미리 정해 둔 원정 결과. 시간에 맞춰 기록으로 공개되고, 귀환하면 반영된다 */
  pending: Record<string, PendingOutcome>;
  reports: Report[];
  /** 제작·수리·강화 일지 */
  notes: CraftNote[];
  shelterLog: ShelterLogLine[];
  /** 사람별 집중 기록 */
  focus: Record<PlayerId, FocusState>;
  /** 은신처 장식 (두 사람 공용) */
  decor: DecorState;
}

const STORAGE_KEY = "remaining-road-demo-v5";
const OLD_KEYS = ["remaining-road-demo-v1", "remaining-road-demo-v2", "remaining-road-demo-v3", "remaining-road-demo-v4"];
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
    version: 5,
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
    pending: {},
    reports: [],
    notes: [],
    shelterLog: [{ at: now, text: "버려진 와이너리의 지하 저장고에 짐을 풀었다. 들고 온 것을 한 선반에 모았다." }],
    focus: { p1: emptyFocus(), p2: emptyFocus() },
    decor: emptyDecor(),
  };
}

function load(): DemoState {
  for (const k of OLD_KEYS) localStorage.removeItem(k);
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as DemoState;
      // 집중과 장식이 없던 때의 저장도 그대로 이어서 쓴다
      if (parsed.version === 5) {
        return { ...parsed, focus: parsed.focus ?? { p1: emptyFocus(), p2: emptyFocus() }, decor: parsed.decor ?? emptyDecor() };
      }
    }
  } catch {
    // 저장값이 깨졌으면 새로 시작한다
  }
  return initialState();
}

function pushLog(state: DemoState, lines: ShelterLogLine[]): ShelterLogLine[] {
  return [...lines, ...state.shelterLog].slice(0, LOG_LIMIT);
}

function settle(state: DemoState, now: number): DemoState {
  return settleFocus(settleWorld(state, now), now);
}

/** 끝난 집중을 반영한다. 원정 중이면 귀환할 때까지 기다린다 (원정 결과가 캐릭터를 덮어쓰기 때문) */
function settleFocus(state: DemoState, now: number): DemoState {
  let next = state;
  for (const pid of ["p1", "p2"] as const) {
    const focus = finishFocus(next.focus[pid], now);
    if (focus !== next.focus[pid]) next = { ...next, focus: { ...next.focus, [pid]: focus } };
    if (focus.done.length === 0 || next.expeditions.some((e) => e.characterId === pid)) continue;
    const out = claimFocus(focus, next.characters[pid], next.shelter);
    const logs = out.rewards.map((r) => ({
      at: r.focus.at,
      text: `${josa(next.characters[pid].name, "이/가")} ${FOCUS_KINDS[r.focus.kind].chore} (${r.focus.minutes}분 집중${r.candles ? `, 양초 ${r.candles}` : ""}${r.loot.length ? `, ${lootText(r.loot)}` : ""})`,
    })).reverse();
    next = {
      ...next,
      focus: { ...next.focus, [pid]: out.state },
      characters: { ...next.characters, [pid]: out.character },
      shelter: out.shelter,
      shelterLog: pushLog(next, logs),
    };
  }
  return next;
}

/** 시간이 흐른 만큼 시설 생산물을 거두고, 끝난 원정을 정산한다 */
function settleWorld(state: DemoState, now: number): DemoState {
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

  // 작업대 일이 끝났으면 보관대에 올리고 일지를 남긴다
  const job = next.shelter.workbench;
  if (job && job.endsAt <= now) {
    const target = next.characters[job.targetId as PlayerId];
    const done = finishCraft(next.shelter, target.name, now);
    if (done) {
      const verb = job.kind === "craft" ? "만들어" : job.kind === "repair" ? "고쳐" : "강화해";
      next = {
        ...next,
        shelter: done.shelter,
        notes: [done.note, ...next.notes].slice(0, 40),
        shelterLog: pushLog(next, [{
          at: job.endsAt,
          text: `${josa(job.makerName, "이/가")} ${josa(gearName(done.gear), "을/를")} ${verb} 보관대에 올려 두었다.${job.targetId !== job.makerId ? ` (${target.name} 몫)` : ""}`,
        }]),
      };
    }
  }

  const due = next.expeditions.filter((e) => e.status === "active" && e.endsAt <= now);
  if (due.length === 0) return next;

  const characters = { ...next.characters };
  const pending = { ...next.pending };
  let shelter = next.shelter;
  const reports: Report[] = [];
  const logs: ShelterLogLine[] = [];
  for (const exp of [...due].sort((a, b) => a.endsAt - b.endsAt)) {
    const pid = exp.characterId as PlayerId;
    const partner: PlayerId = pid === "p1" ? "p2" : "p1";
    // 출발 때 정해 둔 결과를 그대로 반영한다 (중간에 본 기록과 어긋나지 않게)
    const outcome = pending[exp.id] ?? { ...resolveExpedition(exp, characters[pid], shelter), timeline: [] };
    delete pending[exp.id];
    characters[pid] = outcome.character;
    const found = outcome.result.blueprintFound;
    shelter = {
      ...shelter,
      stash: addItems(shelter.stash, outcome.result.loot),
      blueprints: found && !shelter.blueprints.includes(found) ? [...shelter.blueprints, found] : shelter.blueprints,
    };
    reports.push({
      id: newId("rep"),
      expeditionId: exp.id,
      characterId: pid,
      createdAt: exp.endsAt,
      result: outcome.result,
      narration: templateNarration(outcome.result, characters[pid], characters[partner].name),
      narrator: "template",
      timeline: outcome.timeline,
    });
    const who = characters[pid].name;
    logs.push({
      at: exp.endsAt,
      text: outcome.result.loot.length > 0
        ? `${josa(who, "이/가")} 돌아와 선반에 짐을 풀었다: ${lootText(outcome.result.loot)}`
        : `${josa(who, "이/가")} 빈손으로 돌아왔다.`,
    });
    if (outcome.result.blueprintFound) {
      logs.push({ at: exp.endsAt + 1, text: `${josa(who, "이/가")} ${equipmentById(outcome.result.blueprintFound).name} 설계도를 찾아 작업대에 붙여 두었다.` });
    }
  }
  const dueIds = new Set(due.map((e) => e.id));
  return {
    ...next,
    characters,
    shelter,
    pending,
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
      const out = startExpedition(state.characters[me], state.shelter, { ...params, id: newId("exp") }, now);
      if (!out.ok) return out;
      // 결과는 지금 정해진다. 화면에는 시간이 흐르는 대로 한 줄씩 공개된다
      const outcome = resolveExpedition(out.expedition, out.character, out.shelter);
      const timeline = buildTimeline(outcome.result, out.character, state.characters[partner].name);
      setState((s) => ({
        ...s,
        characters: { ...s.characters, [me]: out.character },
        shelter: out.shelter,
        expeditions: [...s.expeditions, out.expedition],
        pending: { ...s.pending, [out.expedition.id]: { result: outcome.result, character: outcome.character, timeline } },
        shelterLog: params.rations.length > 0
          ? pushLog(s, [{ at: now, text: `${josa(myName, "이/가")} 식량을 챙겨 나갔다: ${params.rations.map((id) => ITEMS[id]?.name ?? id).join(", ")}` }])
          : s.shelterLog,
      }));
      return { ok: true };
    },
    [state, me, partner, now, myName],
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
        shelterLog: pushLog(s, [{ at: now, text: `${josa(myName, "이/가")} ${josa(used, "으로/로")} ${josa(out.recipe.name, "을/를")} 만들었다.` }]),
      }));
      return { ok: true, message: `${out.recipe.name} 완성` };
    },
    [state, me, now, myName],
  );

  const doEat = useCallback(
    (itemId: string): ActionResult => {
      if (state.expeditions.some((e) => e.characterId === me)) return { ok: false, reason: "원정 중에는 저장고 음식을 먹을 수 없다." };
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

  const isAway = useCallback((pid: PlayerId) => state.expeditions.some((e) => e.characterId === pid), [state.expeditions]);

  const craft = useCallback(
    (req: CraftRequest): ActionResult => {
      const targetId = req.targetId as PlayerId;
      const out = startCraft(
        state.characters[me], state.shelter, req, state.characters[targetId],
        { makerAway: isAway(me), targetAway: isAway(targetId) }, now, newId("craft"),
      );
      if (!out.ok) return out;
      const gear = equipmentById(out.job.defId).name;
      const forWhom = targetId === me ? "자기" : state.characters[targetId].name;
      const what = req.kind === "craft" ? `${josa(forWhom, "이/가")} 쓸 ${josa(gear, "을/를")} 만들기` : req.kind === "repair" ? `${forWhom}의 ${gear} 수리` : `${forWhom}의 ${gear} 강화`;
      const hours = Math.round((out.job.endsAt - out.job.startedAt) / HOUR_MS);
      setState((s) => ({
        ...s,
        shelter: out.shelter,
        characters: { ...s.characters, [targetId]: out.target },
        shelterLog: pushLog(s, [{ at: now, text: `${josa(myName, "이/가")} 작업대에 앉았다: ${what} (${hours}시간)` }]),
      }));
      return { ok: true, message: `작업 시작 · ${hours}시간 뒤 완성` };
    },
    [state, me, now, myName, isAway],
  );

  const equip = useCallback(
    (uid: string): ActionResult => {
      const out = equipFromRack(state.characters[me], state.shelter, uid, isAway(me));
      if (!out.ok) return out;
      const worn = Object.values(out.character.equipment).find((g) => g?.uid === uid)!;
      const gift = worn.maker !== myName ? ` ${worn.maker}의 이름이 새겨져 있다.` : "";
      setState((s) => ({
        ...s,
        shelter: out.shelter,
        characters: { ...s.characters, [me]: out.character },
        shelterLog: pushLog(s, [{ at: now, text: `${josa(myName, "이/가")} ${josa(gearName(worn), "을/를")} 챙겼다.${gift}` }]),
      }));
      return { ok: true, message: `${gearName(worn)} 착용` };
    },
    [state, me, now, myName, isAway],
  );

  const salvage = useCallback(
    (uid: string): ActionResult => {
      const out = salvageFromRack(state.shelter, uid);
      if (!out.ok) return out;
      setState((s) => ({ ...s, shelter: out.shelter }));
      return { ok: true, message: "분해해서 재료를 조금 돌려받았다" };
    },
    [state],
  );

  const beginFocus = useCallback((kind: FocusKind, minutes: FocusMinutes): ActionResult => {
    const out = startFocus(state.focus[me], { id: newId("focus"), characterId: me, kind, minutes }, now);
    if (!out.ok) return out;
    setState((s) => ({ ...s, focus: { ...s.focus, [me]: out.state } }));
    return { ok: true };
  }, [state, me, now]);

  const endFocus = useCallback(() => {
    setState((s) => ({ ...s, focus: { ...s.focus, [me]: stopFocus(s.focus[me], Date.now() + s.clockOffset) } }));
  }, [me]);

  const buy = useCallback((id: string): ActionResult => {
    const out = buyDecor(state.decor, state.focus[me].candles, id);
    if (!out.ok) return out;
    setState((s) => ({ ...s, decor: out.decor, focus: { ...s.focus, [me]: { ...s.focus[me], candles: out.candles } } }));
    return { ok: true };
  }, [state, me]);

  const place = useCallback((slotId: string, id: string) => {
    setState((s) => ({ ...s, decor: placeDecor(s.decor, slotId, id) ?? s.decor }));
  }, []);

  const takeDown = useCallback((id: string) => setState((s) => ({ ...s, decor: removeDecor(s.decor, id) })), []);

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
    notes: state.notes,
    focus: state.focus[me],
    decor: state.decor,
    /** 원정의 실시간 기록 (아직 공개되지 않은 줄 포함. 화면에서 시각으로 거른다) */
    timelineOf: (expeditionId: string) => state.pending[expeditionId]?.timeline ?? [],
    isAway,
    actions: {
      start, cookRecipe, eat: doEat, treat: doTreat, build, craft, equip, salvage, fastForward, switchPlayer, reset,
      startFocus: beginFocus, stopFocus: endFocus, buyDecor: buy, placeDecor: place, removeDecor: takeDown,
    },
  };
}

export type DemoGame = ReturnType<typeof useDemoGame>;
