// 캐릭터 생성, 경험치, 레벨, 휴식 보너스.

import type { Character, Job, Stats } from "./types.ts";

export const HOUR_MS = 60 * 60 * 1000;

/** 접속하지 않은 1시간마다 쌓이는 휴식 경험치 */
export const REST_XP_PER_HOUR = 10;
/** 휴식 경험치 상한 */
export const REST_XP_CAP = 100;

export function xpToNext(level: number): number {
  return 50 * level;
}

export function maxHpFor(stats: Stats): number {
  return 60 + stats.vitality * 4;
}

export function createCharacter(id: string, name: string, job: Job, now: number): Character {
  const stats: Stats = { vitality: 5, strength: 5, agility: 5, senses: 5 };
  if (job === "medic") stats.senses += 1;
  else stats.strength += 1;
  const maxHp = maxHpFor(stats);
  return {
    id,
    name,
    job,
    level: 1,
    xp: 0,
    hp: maxHp,
    maxHp,
    stats,
    injuredUntil: null,
    restXp: 0,
    lastActiveAt: now,
    equipment: {},
  };
}

/** 마지막 활동 이후 쉰 시간만큼 휴식 경험치를 쌓는다 (원정 출발 시 호출) */
export function accrueRest(
  character: Character,
  now: number,
  perHour: number = REST_XP_PER_HOUR,
  cap: number = REST_XP_CAP,
): Character {
  const idleHours = Math.max(0, Math.floor((now - character.lastActiveAt) / HOUR_MS));
  const restXp = Math.min(cap, character.restXp + idleHours * perHour);
  return { ...character, restXp };
}

/** 경험치를 더하고 레벨업을 처리한다. 레벨업마다 체력과 능력치가 오른다 */
export function applyXp(character: Character, gained: number): { character: Character; leveledUpTo: number | null } {
  let { level, xp, maxHp, hp } = character;
  const stats = { ...character.stats };
  xp += gained;
  let leveledUpTo: number | null = null;
  while (xp >= xpToNext(level)) {
    xp -= xpToNext(level);
    level += 1;
    stats.vitality += 1;
    if (character.job === "medic") stats.senses += 1;
    else stats.strength += 1;
    const newMax = maxHpFor(stats);
    hp += newMax - maxHp;
    maxHp = newMax;
    leveledUpTo = level;
  }
  return { character: { ...character, level, xp, maxHp, hp, stats }, leveledUpTo };
}

export function isInjured(character: Character, now: number): boolean {
  return character.injuredUntil !== null && character.injuredUntil > now;
}
