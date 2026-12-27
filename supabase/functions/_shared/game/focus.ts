// 집중(뽀모도로): 현실에서 집중한 시간이 은신처의 작은 일로 바뀐다.
// 원정 결과는 출발 때 정해지므로, 원정 중에 끝낸 집중은 done에 모아 두었다가 귀환한 뒤 반영한다.

import { addItems } from "./inventory.ts";
import { applyXp } from "./progression.ts";
import { chance, createRng, weightedPick } from "./rng.ts";
import type { Character, LootLine, Shelter } from "./types.ts";

export const MINUTE_MS = 60 * 1000;
export const FOCUS_MINUTES = [25, 50] as const;
export type FocusMinutes = (typeof FOCUS_MINUTES)[number];

export type FocusKind = "study" | "work" | "body";

export const FOCUS_KINDS: Record<FocusKind, { label: string; skill: string; chore: string }> = {
  study: { label: "공부", skill: "기록", chore: "낡은 수첩을 정리했다" },
  work: { label: "일", skill: "손질", chore: "선반의 물건을 손질했다" },
  body: { label: "운동", skill: "단련", chore: "저장고 계단을 오르내렸다" },
};

export interface FocusSession {
  id: string;
  characterId: string;
  kind: FocusKind;
  minutes: FocusMinutes;
  startedAt: number;
  endsAt: number;
}

/** 끝난 집중. done이 25보다 작을 수 있다(중간에 멈춘 경우) */
export interface FinishedFocus {
  id: string;
  kind: FocusKind;
  minutes: number;
  completed: boolean;
  at: number;
}

export interface FocusState {
  active: FocusSession | null;
  done: FinishedFocus[];
  /** 은신처를 꾸미는 데 쓰는 양초. 집중 25분에 1개 */
  candles: number;
  /** 분야별 누적 시간(분) */
  minutes: Record<FocusKind, number>;
}

export function emptyFocus(): FocusState {
  return { active: null, done: [], candles: 0, minutes: { study: 0, work: 0, body: 0 } };
}

/** 누적 100분마다 한 단계 */
export function focusLevel(minutes: number): number {
  return 1 + Math.floor(minutes / 100);
}

export function startFocus(
  state: FocusState, params: { id: string; characterId: string; kind: FocusKind; minutes: FocusMinutes }, now: number,
): { ok: true; state: FocusState } | { ok: false; reason: string } {
  if (state.active) return { ok: false, reason: "이미 집중하고 있다." };
  return { ok: true, state: { ...state, active: { ...params, startedAt: now, endsAt: now + params.minutes * MINUTE_MS } } };
}

/** 중간에 멈춘다. 벌은 없고, 5분 이상이면 한 만큼만 인정한다 */
export function stopFocus(state: FocusState, now: number): FocusState {
  const s = state.active;
  if (!s) return state;
  if (now >= s.endsAt) return finishFocus(state, now);
  const minutes = Math.floor((now - s.startedAt) / MINUTE_MS);
  const done = minutes >= 5 ? [...state.done, { id: s.id, kind: s.kind, minutes, completed: false, at: now }] : state.done;
  return { ...state, active: null, done };
}

export function finishFocus(state: FocusState, now: number): FocusState {
  const s = state.active;
  if (!s || s.endsAt > now) return state;
  return { ...state, active: null, done: [...state.done, { id: s.id, kind: s.kind, minutes: s.minutes, completed: true, at: s.endsAt }] };
}

export interface FocusReward {
  focus: FinishedFocus;
  xp: number;
  heal: number;
  candles: number;
  loot: LootLine[];
  leveledUpTo: number | null;
}

const FINDS = [
  { itemId: "scrap", weight: 4 },
  { itemId: "cloth", weight: 3 },
  { itemId: "herb", weight: 2 },
];

/** 은신처에 있을 때 끝난 집중을 한꺼번에 반영한다. 난수 시드는 집중 id라서 다시 계산해도 같다 */
export function claimFocus(state: FocusState, character: Character, shelter: Shelter): {
  state: FocusState; character: Character; shelter: Shelter; rewards: FocusReward[];
} {
  const minutes = { ...state.minutes };
  let candles = state.candles;
  let who = character;
  let stash = shelter.stash;
  const rewards: FocusReward[] = [];
  for (const f of state.done) {
    const units = f.completed ? Math.floor(f.minutes / 25) : 0;
    const xp = Math.floor(f.minutes / 5);
    const rng = createRng(`focus:${f.id}`);
    const loot: LootLine[] = [];
    for (let i = 0; i < units; i++) if (chance(rng, 0.5)) loot.push({ itemId: weightedPick(rng, FINDS).itemId, qty: 1 });
    const up = applyXp(who, xp);
    const hp = Math.min(up.character.maxHp, up.character.hp + units * 5);
    rewards.push({ focus: f, xp, heal: hp - up.character.hp, candles: units, loot, leveledUpTo: up.leveledUpTo });
    who = { ...up.character, hp };
    minutes[f.kind] += f.minutes;
    candles += units;
    stash = addItems(stash, loot);
  }
  return { state: { ...state, done: [], candles, minutes }, character: who, shelter: { ...shelter, stash }, rewards };
}
