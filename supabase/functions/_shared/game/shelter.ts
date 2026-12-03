// 은신처: 공용 저장고, 시설 건설과 생산, 장비 제작.
// 정비공이 모아 온 재료가 여기서 두 사람 모두의 이익으로 바뀐다.

import { equipmentById, facilityById, FACILITIES, ITEMS } from "./content.ts";
import { addItems, hasItems, removeItems } from "./inventory.ts";
import { josa } from "./josa.ts";
import { HOUR_MS, REST_XP_CAP, REST_XP_PER_HOUR } from "./progression.ts";
import type { Character, FacilityId, Inventory, Job, LootLine, Shelter } from "./types.ts";

export function emptyShelter(stash: Inventory = {}): Shelter {
  return { stash, facilities: {} };
}

export function costToIds(cost: Record<string, number>): string[] {
  return Object.entries(cost).flatMap(([id, n]) => Array(n).fill(id));
}

export function missingFor(stash: Inventory, cost: Record<string, number>): LootLine[] {
  return Object.entries(cost)
    .map(([itemId, n]) => ({ itemId, qty: n - (stash[itemId] ?? 0) }))
    .filter((l) => l.qty > 0);
}

export function hasFacility(shelter: Shelter, id: FacilityId): boolean {
  return shelter.facilities[id] !== undefined;
}

/** 시설이 주는 상시 효과 */
export interface ShelterBonuses {
  restXpPerHour: number;
  restXpCap: number;
  injuryHours: number;
}

export function shelterBonuses(shelter: Shelter): ShelterBonuses {
  const bed = hasFacility(shelter, "bed");
  return {
    restXpPerHour: bed ? REST_XP_PER_HOUR * 2 : REST_XP_PER_HOUR,
    restXpCap: bed ? REST_XP_CAP + 50 : REST_XP_CAP,
    injuryHours: hasFacility(shelter, "infirmary") ? 2 : 4,
  };
}

export const DEFAULT_BONUSES: ShelterBonuses = shelterBonuses(emptyShelter());

export type ShelterOutcome =
  | { ok: true; shelter: Shelter; message: string }
  | { ok: false; reason: string };

export function canBuild(job: Job, id: FacilityId): boolean {
  const def = facilityById(id);
  return def.builder === "any" || def.builder === job;
}

export function buildFacility(job: Job, shelter: Shelter, id: FacilityId, now: number): ShelterOutcome {
  const def = facilityById(id);
  if (hasFacility(shelter, id)) return { ok: false, reason: `${josa(def.name, "은/는")} 이미 있다.` };
  if (!canBuild(job, id)) {
    const who = def.builder === "mechanic" ? "정비공" : "의무병";
    return { ok: false, reason: `${josa(def.name, "은/는")} ${who}만 지을 수 있다.` };
  }
  const ids = costToIds(def.cost);
  if (!hasItems(shelter.stash, ids)) return { ok: false, reason: "저장고에 재료가 부족하다." };
  return {
    ok: true,
    shelter: {
      stash: removeItems(shelter.stash, ids),
      facilities: { ...shelter.facilities, [id]: { builtAt: now, lastCollectedAt: now } },
    },
    message: `${josa(def.name, "을/를")} 지었다.`,
  };
}

/** 시간이 지나 쌓인 생산물을 저장고로 옮긴다. 상한을 넘은 만큼은 버려진다 */
export function collectProduction(shelter: Shelter, now: number): { shelter: Shelter; produced: LootLine[] } {
  const produced: LootLine[] = [];
  const facilities = { ...shelter.facilities };
  for (const def of FACILITIES) {
    const state = facilities[def.id];
    if (!state || !def.produces) continue;
    const step = def.produces.everyHours * HOUR_MS;
    const ticks = Math.floor((now - state.lastCollectedAt) / step);
    if (ticks <= 0) continue;
    const stock = shelter.stash[def.produces.itemId] ?? 0;
    const room = Math.max(0, def.produces.cap - stock);
    const qty = Math.min(ticks, room);
    if (qty > 0) produced.push({ itemId: def.produces.itemId, qty });
    // 상한에 걸려도 시계는 앞으로 돌린다 (쌓아 두기 방지)
    facilities[def.id] = { ...state, lastCollectedAt: state.lastCollectedAt + ticks * step };
  }
  return { shelter: { stash: addItems(shelter.stash, produced), facilities }, produced };
}

export type CraftOutcome =
  | { ok: true; shelter: Shelter; character: Character; message: string }
  | { ok: false; reason: string };

/** 정비공이 작업대에서 장비를 만들어 대상(자신이나 동료)에게 착용시킨다 */
export function craftEquipment(job: Job, shelter: Shelter, equipmentId: string, target: Character): CraftOutcome {
  if (job !== "mechanic") return { ok: false, reason: "장비는 정비공만 만들 수 있다." };
  if (!hasFacility(shelter, "workbench")) return { ok: false, reason: "작업대가 있어야 한다." };
  const def = equipmentById(equipmentId);
  const ids = costToIds(def.cost);
  if (!hasItems(shelter.stash, ids)) return { ok: false, reason: "저장고에 재료가 부족하다." };
  if (target.equipment[def.slot] === def.id) return { ok: false, reason: `${josa(target.name, "은/는")} 이미 ${josa(def.name, "을/를")} 갖고 있다.` };
  return {
    ok: true,
    shelter: { ...shelter, stash: removeItems(shelter.stash, ids) },
    character: { ...target, equipment: { ...target.equipment, [def.slot]: def.id } },
    message: `${target.name}에게 ${josa(def.name, "을/를")} 만들어 주었다.`,
  };
}

export function describeCost(cost: Record<string, number>): string {
  return Object.entries(cost)
    .map(([id, n]) => `${ITEMS[id]?.name ?? id} ${n}`)
    .join(", ");
}
