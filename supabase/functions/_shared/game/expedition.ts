// 원정 출발과 결과 계산. 결과는 전부 여기서(코드가) 정하고, LLM은 서술만 한다.

import { ITEMS, JOB_SPECIALTY, RECIPES, zoneById } from "./content.ts";
import { accrueRest, applyXp, HOUR_MS, isInjured } from "./progression.ts";
import { chance, createRng, randInt, weightedPick } from "./rng.ts";
import { addItems, hasItems, removeItems } from "./inventory.ts";
import { josa } from "./josa.ts";
import type {
  Character,
  DurationHours,
  Expedition,
  ExpeditionMode,
  ExpeditionResult,
  Inventory,
  LootEntry,
  LootLine,
} from "./types.ts";

/** 원정 시간별 권장 식량 수. 모자라면 굶주림 상태로 출발한다 */
export const RATIONS_NEEDED: Record<DurationHours, number> = { 1: 0, 2: 1, 4: 1, 8: 2 };
/** 원정 시간별 수색 횟수 */
export const SEARCH_ROLLS: Record<DurationHours, number> = { 1: 2, 2: 3, 4: 5, 8: 8 };
/** 쓰러졌을 때 부상이 지속되는 시간 */
export const INJURY_HOURS = 4;
/** 가공하지 않은 식량을 원정 중 먹었을 때의 회복량 */
const RAW_RATION_HEAL = 5;

const FLAVOR_BEATS: Record<string, string[]> = {
  old_town: ["bells_silent", "graffiti_shell", "infected_in_alley", "quiet_streets"],
  pilgrim_street: ["abandoned_backpacks", "shell_signs", "guestbook_found", "rain_on_roofs"],
  vineyard: ["fog_over_vines", "animal_tracks", "infected_in_rows", "rotting_harvest"],
  nive_river: ["river_mist", "old_bridge", "something_in_water", "fishing_line"],
  gendarmerie: ["barricades", "radio_static", "spent_casings", "border_flag"],
};

export interface StartParams {
  id: string;
  zoneId: string;
  mode: ExpeditionMode;
  durationHours: DurationHours;
  rations: string[];
}

export type StartOutcome =
  | { ok: true; expedition: Expedition; character: Character; inventory: Inventory }
  | { ok: false; reason: string };

export function startExpedition(
  character: Character,
  inventory: Inventory,
  params: StartParams,
  now: number,
): StartOutcome {
  if (isInjured(character, now)) return { ok: false, reason: "부상에서 회복하는 중이라 원정을 떠날 수 없다." };
  zoneById(params.zoneId); // 존재 확인
  for (const id of params.rations) {
    if (!ITEMS[id]?.ration) return { ok: false, reason: `${josa(ITEMS[id]?.name ?? id, "은/는")} 식량으로 챙길 수 없다.` };
  }
  if (!hasItems(inventory, params.rations)) return { ok: false, reason: "가방에 식량이 부족하다." };

  const expedition: Expedition = {
    id: params.id,
    characterId: character.id,
    zoneId: params.zoneId,
    mode: params.mode,
    durationHours: params.durationHours,
    rations: [...params.rations],
    startedAt: now,
    endsAt: now + params.durationHours * HOUR_MS,
    status: "active",
  };
  return {
    ok: true,
    expedition,
    character: accrueRest(character, now),
    inventory: removeItems(inventory, params.rations),
  };
}

function rationEffects(rations: string[]) {
  let heal = 0;
  let lootBonus = 0;
  let damageReduction = 0;
  for (const id of rations) {
    const recipe = RECIPES.find((r) => r.dishId === id);
    if (!recipe) {
      heal += RAW_RATION_HEAL;
      continue;
    }
    heal += recipe.heal;
    if (recipe.buff?.type === "lootBonus") lootBonus += recipe.buff.value;
    if (recipe.buff?.type === "damageReduction") damageReduction = Math.max(damageReduction, recipe.buff.value);
  }
  return { heal, lootBonus, damageReduction };
}

function mergeLoot(lines: LootLine[]): LootLine[] {
  const map = new Map<string, number>();
  for (const l of lines) map.set(l.itemId, (map.get(l.itemId) ?? 0) + l.qty);
  return [...map.entries()].filter(([, q]) => q > 0).map(([itemId, qty]) => ({ itemId, qty }));
}

export interface ResolveOutcome {
  result: ExpeditionResult;
  character: Character;
  inventory: Inventory;
}

/** 원정 결과를 계산해 캐릭터와 가방에 반영한다. 같은 원정 id면 결과가 항상 같다 */
export function resolveExpedition(
  expedition: Expedition,
  character: Character,
  inventory: Inventory,
): ResolveOutcome {
  const rng = createRng(expedition.id);
  const zone = zoneById(expedition.zoneId);
  const specialty = JOB_SPECIALTY[character.job];
  const effects = rationEffects(expedition.rations);
  const hungry = expedition.rations.length < RATIONS_NEEDED[expedition.durationHours];
  const beats: string[] = [];

  const table: LootEntry[] = zone.loot.map((e) => {
    if (e.tag !== "hunt") return e;
    return { ...e, weight: expedition.mode === "hunt" ? e.weight * 3 : e.weight * 0.5 };
  });

  const loot: LootLine[] = [];
  let damage = 0;
  const rolls = SEARCH_ROLLS[expedition.durationHours];
  const dangerChance =
    0.06 * zone.risk + (expedition.mode === "hunt" ? 0.06 : 0) - character.stats.agility * 0.005;

  for (let i = 0; i < rolls; i++) {
    const entry = weightedPick(rng, table);
    let qty = randInt(rng, entry.min, entry.max);
    if (entry.tag === specialty) qty *= 2;
    if (entry.tag === "hunt" && expedition.mode === "hunt") qty += 1;
    if (chance(rng, effects.lootBonus)) qty += 1;
    loot.push({ itemId: entry.itemId, qty });

    if (chance(rng, dangerChance)) {
      let hit = randInt(rng, 4, 10) * zone.risk;
      hit *= 1 - Math.min(0.5, character.stats.strength * 0.02);
      hit *= 1 - effects.damageReduction;
      if (hungry) hit *= 1.5;
      damage += Math.round(hit);
      beats.push(hit >= 15 ? "close_call" : "skirmish");
    }
  }

  // 감각이 좋으면 숨겨진 물자를 찾는다
  if (chance(rng, 0.1 + character.stats.senses * 0.01)) {
    const entry = weightedPick(rng, table);
    loot.push({ itemId: entry.itemId, qty: randInt(rng, entry.min, entry.max) * 2 });
    beats.push("found_cache");
  }

  const flavor = FLAVOR_BEATS[zone.id] ?? [];
  if (flavor.length > 0) beats.push(flavor[Math.floor(rng() * flavor.length)]);
  if (hungry) beats.push("hungry");
  if (expedition.mode === "hunt") beats.push("hunting");

  let finalLoot = mergeLoot(loot);
  let hpAfter = character.hp - damage;
  let injured = false;
  let injuredUntil = character.injuredUntil;
  if (hpAfter <= 0) {
    injured = true;
    hpAfter = 1;
    injuredUntil = expedition.endsAt + INJURY_HOURS * HOUR_MS;
    finalLoot = finalLoot.map((l) => ({ ...l, qty: Math.floor(l.qty / 2) })).filter((l) => l.qty > 0);
    beats.push("retreated_injured");
  }
  hpAfter = Math.min(character.maxHp, hpAfter + effects.heal);

  const baseXp = rolls * 4 * zone.risk + (expedition.mode === "hunt" ? rolls * 2 : 0);
  const restXpUsed = Math.min(character.restXp, baseXp);
  const progressed = applyXp(
    { ...character, hp: hpAfter, injuredUntil, restXp: character.restXp - restXpUsed, lastActiveAt: expedition.endsAt },
    baseXp + restXpUsed,
  );

  const result: ExpeditionResult = {
    expeditionId: expedition.id,
    characterId: character.id,
    zoneId: zone.id,
    mode: expedition.mode,
    durationHours: expedition.durationHours,
    loot: finalLoot,
    damageTaken: damage,
    hpAfter: progressed.character.hp,
    injured,
    xpGained: baseXp + restXpUsed,
    restXpUsed,
    leveledUpTo: progressed.leveledUpTo,
    hungry,
    beats,
  };

  return {
    result,
    character: progressed.character,
    inventory: addItems(inventory, finalLoot),
  };
}
