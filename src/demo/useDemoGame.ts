// 데모 모드: 서버 없이 한 기기에서 두 사람 역할을 번갈아 해 보는 저장소.
// localStorage에 저장하고, 서술은 템플릿으로 만든다. Supabase 연결 후에도 화면 확인용으로 남겨 둔다.

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  cook,
  createCharacter,
  eat,
  HOUR_MS,
  josa,
  resolveExpedition,
  startExpedition,
  templateNarration,
  treat,
  type Character,
  type Expedition,
  type Inventory,
  type Report,
  type StartParams,
} from "@game";

export type PlayerId = "p1" | "p2";

export interface ShelterLogLine {
  at: number;
  text: string;
}

export interface DemoState {
  version: 1;
  /** 데모용 시간 빨리 감기(ms) */
  clockOffset: number;
  activePlayer: PlayerId;
  characters: Record<PlayerId, Character>;
  inventories: Record<PlayerId, Inventory>;
  expeditions: Expedition[];
  reports: Report[];
  shelterLog: ShelterLogLine[];
}

const STORAGE_KEY = "remaining-road-demo-v1";

function newId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function initialState(): DemoState {
  const now = Date.now();
  return {
    version: 1,
    clockOffset: 0,
    activePlayer: "p1",
    characters: {
      p1: createCharacter("p1", "나", "medic", now),
      p2: createCharacter("p2", "친구", "mechanic", now),
    },
    inventories: {
      p1: { baguette: 2, canned_beans: 1, herb: 1, water: 2, wild_greens: 1 },
      p2: { baguette: 1, chorizo: 2, scrap: 2 },
    },
    expeditions: [],
    reports: [],
    shelterLog: [{ at: now, text: "버려진 와이너리의 지하 저장고에 짐을 풀었다." }],
  };
}

function load(): DemoState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as DemoState;
      if (parsed.version === 1) return parsed;
    }
  } catch {
    // 저장값이 깨졌으면 새로 시작한다
  }
  return initialState();
}

/** 끝난 원정을 모두 결과 처리한다 */
function settle(state: DemoState, now: number): DemoState {
  const due = state.expeditions.filter((e) => e.status === "active" && e.endsAt <= now);
  if (due.length === 0) return state;
  let next = { ...state, characters: { ...state.characters }, inventories: { ...state.inventories } };
  const reports: Report[] = [];
  for (const exp of due) {
    const pid = exp.characterId as PlayerId;
    const outcome = resolveExpedition(exp, next.characters[pid], next.inventories[pid]);
    next.characters[pid] = outcome.character;
    next.inventories[pid] = outcome.inventory;
    reports.push({
      id: newId("rep"),
      expeditionId: exp.id,
      characterId: pid,
      createdAt: exp.endsAt,
      result: outcome.result,
      narration: templateNarration(outcome.result, next.characters[pid]),
      narrator: "template",
    });
  }
  const dueIds = new Set(due.map((e) => e.id));
  next = {
    ...next,
    expeditions: next.expeditions.filter((e) => !dueIds.has(e.id)),
    reports: [...reports.sort((a, b) => b.createdAt - a.createdAt), ...next.reports].slice(0, 60),
  };
  return next;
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

  // 시간이 흐르면 끝난 원정을 정산한다
  useEffect(() => {
    setState((s) => settle(s, Date.now() + s.clockOffset));
  }, [tick]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  }, [state]);

  const me = state.activePlayer;
  const partner: PlayerId = me === "p1" ? "p2" : "p1";

  const activeExpedition = useMemo(
    () => state.expeditions.find((e) => e.characterId === me && e.status === "active") ?? null,
    [state.expeditions, me],
  );

  const start = useCallback(
    (params: Omit<StartParams, "id">): ActionResult => {
      if (state.expeditions.some((e) => e.characterId === me)) return { ok: false, reason: "이미 원정 중이다." };
      const out = startExpedition(state.characters[me], state.inventories[me], { ...params, id: newId("exp") }, now);
      if (!out.ok) return out;
      setState((s) => ({
        ...s,
        characters: { ...s.characters, [me]: out.character },
        inventories: { ...s.inventories, [me]: out.inventory },
        expeditions: [...s.expeditions, out.expedition],
      }));
      return { ok: true };
    },
    [state, me, now],
  );

  const doCook = useCallback(
    (ingredients: string[]): ActionResult => {
      const out = cook(state.characters[me].job, state.inventories[me], ingredients);
      if (!out.ok) return out;
      const who = state.characters[me].name;
      setState((s) => ({
        ...s,
        inventories: { ...s.inventories, [me]: out.inventory },
        shelterLog: [{ at: now, text: `${josa(who, "이/가")} ${out.recipe.name} ${out.servings}인분을 만들었다.` }, ...s.shelterLog].slice(0, 40),
      }));
      return { ok: true, message: `${out.recipe.name} ${out.servings}인분 완성` };
    },
    [state, me, now],
  );

  const doEat = useCallback(
    (itemId: string): ActionResult => {
      const out = eat(state.characters[me], state.inventories[me], itemId);
      if (!out.ok) return out;
      setState((s) => ({
        ...s,
        characters: { ...s.characters, [me]: out.character },
        inventories: { ...s.inventories, [me]: out.inventory },
      }));
      return { ok: true, message: `체력 ${out.healed} 회복` };
    },
    [state, me],
  );

  const doTreat = useCallback(
    (target: PlayerId): ActionResult => {
      const out = treat(state.characters[me], state.inventories[me], state.characters[target]);
      if (!out.ok) return out;
      const medicName = state.characters[me].name;
      const patientName = state.characters[target].name;
      setState((s) => ({
        ...s,
        characters: { ...s.characters, [target]: out.patient },
        inventories: { ...s.inventories, [me]: out.medicInventory },
        shelterLog: [{ at: now, text: `${josa(medicName, "이/가")} ${patientName}의 상처를 치료했다.` }, ...s.shelterLog].slice(0, 40),
      }));
      return { ok: true, message: `${patientName} 치료 완료` };
    },
    [state, me, now],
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
    inventory: state.inventories[me],
    activeExpedition,
    partnerExpedition: state.expeditions.find((e) => e.characterId === partner) ?? null,
    reports: state.reports,
    actions: { start, cook: doCook, eat: doEat, treat: doTreat, fastForward, switchPlayer, reset },
  };
}

export type DemoGame = ReturnType<typeof useDemoGame>;
