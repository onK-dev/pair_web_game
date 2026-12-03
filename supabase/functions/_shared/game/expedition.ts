// 원정 출발과 결과 계산. 결과는 전부 여기서(코드가) 정하고, LLM은 서술만 한다.
// 식량은 공용 저장고에서 꺼내 가고, 전리품은 공용 저장고로 들어간다.
// 원정 중 적을 만나면 출발 전에 정한 작전(교전·신중·은신)대로 자동 전투를 한다.

import { enemyById, EQUIPMENT, ITEMS, JOB_SPECIALTY, RECIPES, zoneById } from "./content.ts";
import { gearEffects, gearName, isAtWorkbench, isBroken } from "./crafting.ts";
import { accrueRest, applyXp, HOUR_MS, isInjured } from "./progression.ts";
import { chance, createRng, randInt, weightedPick, type Rng } from "./rng.ts";
import { addItems, hasItems, removeItems } from "./inventory.ts";
import { josa } from "./josa.ts";
import { shelterBonuses } from "./shelter.ts";
import type {
  Character,
  CombatLine,
  DurationHours,
  EnemyDef,
  Encounter,
  EquipSlot,
  ExpeditionStep,
  Expedition,
  ExpeditionMode,
  ExpeditionResult,
  GearInstance,
  LootEntry,
  LootLine,
  Shelter,
  Stance,
} from "./types.ts";

/** 원정 시간별 권장 식량 수. 모자라면 굶주림 상태로 출발한다 */
export const RATIONS_NEEDED: Record<DurationHours, number> = { 1: 0, 2: 1, 4: 1, 8: 2 };
/** 원정 시간별 수색 횟수 */
export const SEARCH_ROLLS: Record<DurationHours, number> = { 1: 2, 2: 3, 4: 5, 8: 8 };
/** 가공하지 않은 식량을 원정 중 먹었을 때의 회복량 */
const RAW_RATION_HEAL = 5;
/** 한 번의 전투에서 오가는 최대 턴 수 */
const MAX_TURNS = 8;
const MAX_DODGE = 0.4;
const HIT_CHANCE = 0.85;
/** 굶주린 채 싸우면 받는 피해 배율 */
const HUNGRY_DAMAGE = 1.3;

/** 작전별 규칙 */
export const STANCE_RULES: Record<Stance, {
  encounter: number; retreatAt: number; xpMul: number; rollsDelta: number; lootBonus: number; sneak: boolean;
}> = {
  fight: { encounter: 0.04, retreatAt: 0.2, xpMul: 1.25, rollsDelta: 0, lootBonus: 0.1, sneak: false },
  careful: { encounter: 0, retreatAt: 0.5, xpMul: 1, rollsDelta: 0, lootBonus: 0, sneak: false },
  stealth: { encounter: -0.04, retreatAt: 0.6, xpMul: 0.8, rollsDelta: -1, lootBonus: 0, sneak: true },
};

export const FLAVOR_BEATS: Record<string, string[]> = {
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
  stance: Stance;
  durationHours: DurationHours;
  rations: string[];
}

export type StartOutcome =
  | { ok: true; expedition: Expedition; character: Character; shelter: Shelter }
  | { ok: false; reason: string };

export function startExpedition(character: Character, shelter: Shelter, params: StartParams, now: number): StartOutcome {
  if (isInjured(character, now)) return { ok: false, reason: "부상에서 회복하는 중이라 원정을 떠날 수 없다." };
  if (isAtWorkbench(shelter, character.id)) return { ok: false, reason: "작업대에서 일하는 중이라 떠날 수 없다." };
  zoneById(params.zoneId); // 존재 확인
  for (const id of params.rations) {
    if (!ITEMS[id]?.ration) return { ok: false, reason: `${josa(ITEMS[id]?.name ?? id, "은/는")} 식량으로 챙길 수 없다.` };
  }
  if (!hasItems(shelter.stash, params.rations)) return { ok: false, reason: "저장고에 식량이 부족하다." };

  const bonuses = shelterBonuses(shelter);
  const expedition: Expedition = {
    id: params.id,
    characterId: character.id,
    zoneId: params.zoneId,
    mode: params.mode,
    stance: params.stance,
    durationHours: params.durationHours,
    rations: [...params.rations],
    startedAt: now,
    endsAt: now + params.durationHours * HOUR_MS,
    status: "active",
  };
  return {
    ok: true,
    expedition,
    character: accrueRest(character, now, bonuses.restXpPerHour, bonuses.restXpCap),
    shelter: { ...shelter, stash: removeItems(shelter.stash, params.rations) },
  };
}

export interface Effects {
  attack: number;
  defense: number;
  dodge: number;
  lootBonus: number;
  cacheBonus: number;
  huntBonus: number;
}

/** 챙긴 요리의 버프와 착용 장비 효과를 합친다 */
export function combinedEffects(rations: string[], character: Character): Effects {
  const e: Effects = { attack: 0, defense: 0, dodge: 0.05 + character.stats.agility * 0.01, lootBonus: 0, cacheBonus: 0, huntBonus: 0 };
  for (const id of new Set(rations)) {
    const buff = RECIPES.find((r) => r.dishId === id)?.buff;
    if (buff) e[buff.type] += buff.value;
  }
  for (const gear of Object.values(character.equipment)) {
    if (!gear) continue;
    const g = gearEffects(gear);
    for (const k of Object.keys(g) as (keyof Effects)[]) e[k] += g[k] ?? 0;
  }
  e.dodge = Math.min(MAX_DODGE, e.dodge);
  return e;
}

export function healOf(itemId: string): number {
  return RECIPES.find((r) => r.dishId === itemId)?.heal ?? RAW_RATION_HEAL;
}

function mergeLoot(lines: LootLine[]): LootLine[] {
  const map = new Map<string, number>();
  for (const l of lines) map.set(l.itemId, (map.get(l.itemId) ?? 0) + l.qty);
  return [...map.entries()].filter(([, q]) => q > 0).map(([itemId, qty]) => ({ itemId, qty }));
}

/** 전투 한 번에 필요한 상태. 전투가 이어지며 바뀐다 */
interface FightState {
  hp: number;
  equipment: Partial<Record<EquipSlot, GearInstance>>;
  pack: string[];
  eaten: string[];
  loot: LootLine[];
  /** 전투에서 받은 피해 합계 */
  damage: number;
}

function gearRef(gear: GearInstance, wearer: string): string {
  const name = gearName(gear);
  return gear.maker && gear.maker !== wearer ? `${josa(gear.maker, "이/가")} 만든 ${name}` : name;
}

/** "덧댄 재킷+1" → "재킷"처럼 짧게 부른다 */
function equipShort(gear: GearInstance): string {
  const name = gearName(gear).replace(/\+\d$/, "");
  return name.split(" ").slice(-1)[0];
}

function fight(
  rng: Rng,
  enemy: EnemyDef,
  character: Character,
  st: FightState,
  stance: Stance,
  rations: string[],
  hungry: boolean,
): Encounter {
  const N = character.name;
  const E = enemy.name;
  const lines: CombatLine[] = [];
  const rules = STANCE_RULES[stance];
  const eff = () => combinedEffects(rations, { ...character, equipment: st.equipment });
  let partnerGear: string | null = null;
  // 같은 싸움에서 장비 이름(과 만든 사람)은 처음 한 번만 길게 말한다
  let weaponNamed = false;
  let armorNamed = false;
  let blockedTotal = 0;
  let weaponUsed = false;
  let armorUsed = false;

  const finish = (outcome: Encounter["outcome"]): Encounter => {
    // 장비가 닳는다
    for (const [slot, used] of [["weapon", weaponUsed], ["armor", armorUsed]] as const) {
      const g = st.equipment[slot];
      if (!g || !used || isBroken(g)) continue;
      const next = { ...g, durability: g.durability - 1 };
      st.equipment = { ...st.equipment, [slot]: next };
      if (isBroken(next)) lines.push({ kind: "broken", text: `${josa(gearName(next), "이/가")} 망가졌다. 작업대에서 고쳐야 한다.` });
    }
    const armor = st.equipment.armor;
    if (armor && armor.maker !== N && blockedTotal >= 3) partnerGear = gearName(armor);
    const weapon = st.equipment.weapon;
    if (!partnerGear && outcome === "won" && weapon && weapon.maker !== N) partnerGear = gearName(weapon);
    return { enemyId: enemy.id, enemyName: E, outcome, lines, partnerGear };
  };

  const takeHit = (extra = ""): boolean => {
    const e = eff();
    if (chance(rng, e.dodge)) {
      lines.push({ kind: "dodge", text: `${josa(N, "은/는")} 몸을 틀어 ${E}의 공격을 피했다.` });
      return false;
    }
    let raw = randInt(rng, enemy.attack[0], enemy.attack[1]);
    if (hungry) raw = Math.round(raw * HUNGRY_DAMAGE);
    const blocked = Math.min(Math.max(0, raw - 1), e.defense);
    const taken = raw - blocked;
    st.hp -= taken;
    st.damage += taken;
    const armor = st.equipment.armor;
    if (blocked > 0 && armor && !isBroken(armor)) {
      armorUsed = true;
      blockedTotal += blocked;
      const ref = armorNamed ? equipShort(armor) : gearRef(armor, N);
      armorNamed = true;
      lines.push({ kind: "block", text: `${extra}${josa(E, "이/가")} ${enemy.verb} (-${taken}). ${josa(ref, "이/가")} ${blocked}만큼 막아 냈다.` });
    } else {
      lines.push({ kind: "hurt", text: `${extra}${josa(E, "이/가")} ${enemy.verb} (-${taken}).` });
    }
    return st.hp <= 0;
  };

  // 은신: 먼저 숨어서 지나가기를 기다려 본다
  if (rules.sneak) {
    if (chance(rng, 0.45 + character.stats.senses * 0.03 + eff().dodge * 0.5)) {
      lines.push({ kind: "sneak", text: `${josa(N, "은/는")} 숨을 죽이고 ${josa(E, "이/가")} 지나가기를 기다렸다. 들키지 않았다.` });
      return finish("avoided");
    }
    lines.push({ kind: "hurt", text: `숨으려 했지만 ${josa(E, "이/가")} 먼저 알아챘다.` });
  }

  let enemyHp = enemy.hp;
  for (let turn = 0; turn < MAX_TURNS; turn++) {
    // 내 공격
    const weapon = st.equipment.weapon && !isBroken(st.equipment.weapon) ? st.equipment.weapon : null;
    if (chance(rng, HIT_CHANCE)) {
      const dmg = randInt(rng, 3, 6) + Math.floor(character.stats.strength * 0.5) + eff().attack;
      enemyHp -= dmg;
      if (weapon) weaponUsed = true;
      const verb = ["내리쳤다", "후려쳤다", "찔렀다"][randInt(rng, 0, 2)];
      if (!weapon) {
        const fist = ["주먹을 휘둘렀다", "발로 걷어찼다", "어깨로 들이받았다"][randInt(rng, 0, 2)];
        const text = weaponNamed ? `${josa(N, "이/가")} 다시 ${fist} (-${dmg}).` : `${josa(N, "은/는")} 맨손으로 ${josa(E, "을/를")} 상대했다. ${fist} (-${dmg}).`;
        weaponNamed = true;
        lines.push({ kind: "attack", text });
      } else if (!weaponNamed) {
        weaponNamed = true;
        const owner = weapon.maker !== N ? `${josa(weapon.maker, "이/가")} 만들어 준 ` : "";
        lines.push({ kind: "attack", text: `${josa(N, "은/는")} ${owner}${josa(gearName(weapon), "을/를")} 고쳐 쥐고 ${josa(E, "을/를")} ${verb} (-${dmg}).` });
      } else {
        lines.push({ kind: "attack", text: `${josa(N, "이/가")} 다시 ${josa(equipShort(weapon), "으로/로")} ${verb} (-${dmg}).` });
      }
    } else {
      lines.push({ kind: "miss", text: `${josa(N, "이/가")} 휘두른 공격이 빗나갔다.` });
    }
    if (enemyHp <= 0) {
      lines.push({ kind: "win", text: `${josa(E, "이/가")} 쓰러졌다.` });
      for (const d of enemy.drops) {
        if (!chance(rng, d.chance)) continue;
        st.loot.push({ itemId: d.itemId, qty: d.qty });
        lines.push({ kind: "drop", text: `${E}에게서 ${ITEMS[d.itemId]?.name ?? d.itemId} ${d.qty}개를 챙겼다.` });
      }
      return finish("won");
    }
    // 적의 공격
    if (takeHit()) {
      lines.push({ kind: "down", text: `${josa(N, "이/가")} 쓰러졌다.` });
      return finish("down");
    }
    // 작전에 따라 물러설지 정한다
    if (st.hp < character.maxHp * rules.retreatAt) {
      if (chance(rng, 0.6 + character.stats.agility * 0.03)) {
        lines.push({ kind: "flee", text: `${josa(N, "은/는")} 더 버티지 않고 물러섰다.` });
      } else {
        if (takeHit("물러서다 한 번 더 맞았다. ")) {
          lines.push({ kind: "down", text: `${josa(N, "이/가")} 쓰러졌다.` });
          return finish("down");
        }
        lines.push({ kind: "flee", text: `${josa(N, "은/는")} 간신히 거리를 벌려 달아났다.` });
      }
      return finish("fled");
    }
  }
  lines.push({ kind: "flee", text: `싸움이 길어지자 ${josa(E, "은/는")} 물러갔다.` });
  return finish("fled");
}

/** 체력이 절반 밑이면 챙긴 식량 중 가장 많이 회복되는 것을 먹는다 */
function eatIfLow(character: Character, st: FightState, lines: CombatLine[]): void {
  while (st.hp < character.maxHp * 0.5 && st.pack.length > 0) {
    const best = [...st.pack].sort((a, b) => healOf(b) - healOf(a))[0];
    st.pack.splice(st.pack.indexOf(best), 1);
    st.eaten.push(best);
    const heal = Math.min(character.maxHp - st.hp, healOf(best));
    st.hp += heal;
    lines.push({ kind: "eat", text: `${josa(character.name, "이/가")} 숨을 돌리며 ${josa(ITEMS[best]?.name ?? best, "을/를")} 먹었다 (+${heal}).` });
  }
}

export interface ResolveOutcome {
  result: ExpeditionResult;
  character: Character;
  shelter: Shelter;
}

/** 원정 결과를 계산해 캐릭터와 은신처(공용 저장고, 설계도)에 반영한다. 같은 원정 id면 결과가 항상 같다 */
export function resolveExpedition(expedition: Expedition, character: Character, shelter: Shelter): ResolveOutcome {
  const rng = createRng(expedition.id);
  const zone = zoneById(expedition.zoneId);
  const stance: Stance = expedition.stance ?? "careful";
  const rules = STANCE_RULES[stance];
  const bonuses = shelterBonuses(shelter);
  const specialty = JOB_SPECIALTY[character.job];
  const hungry = expedition.rations.length < RATIONS_NEEDED[expedition.durationHours];
  const beats: string[] = [];
  const encounters: Encounter[] = [];
  const steps: ExpeditionStep[] = [];

  const st: FightState = {
    hp: character.hp,
    equipment: { ...character.equipment },
    pack: [...expedition.rations],
    eaten: [],
    loot: [],
    damage: 0,
  };

  const table: LootEntry[] = zone.loot.map((e) => {
    if (e.tag !== "hunt") return e;
    return { ...e, weight: expedition.mode === "hunt" ? e.weight * 3 : e.weight * 0.5 };
  });
  const enemyTable = zone.enemies.map((x) => {
    const beast = enemyById(x.enemyId).kind === "beast";
    return { ...x, weight: expedition.mode === "hunt" && beast ? x.weight * 3 : x.weight };
  });

  const rolls = Math.max(1, SEARCH_ROLLS[expedition.durationHours] + rules.rollsDelta);
  const encounterChance = 0.06 + 0.06 * zone.risk + (expedition.mode === "hunt" ? 0.07 : 0) + rules.encounter;
  let down = false;

  for (let i = 0; i < rolls && !down; i++) {
    const eff = combinedEffects(expedition.rations, { ...character, equipment: st.equipment });
    const entry = weightedPick(rng, table);
    let qty = randInt(rng, entry.min, entry.max);
    if (entry.tag === specialty) qty *= 2;
    if (entry.tag === "hunt" && expedition.mode === "hunt") qty += 1 + eff.huntBonus;
    if (chance(rng, eff.lootBonus + rules.lootBonus)) qty += 1;
    st.loot.push({ itemId: entry.itemId, qty });
    steps.push({
      t: "search", roll: i, itemId: entry.itemId, qty,
      hunted: entry.tag === "hunt" && expedition.mode === "hunt", specialty: entry.tag === specialty,
    });

    if (enemyTable.length > 0 && chance(rng, encounterChance)) {
      const enemy = enemyById(weightedPick(rng, enemyTable).enemyId);
      const enc = fight(rng, enemy, character, st, stance, expedition.rations, hungry);
      if (enc.outcome === "down") down = true;
      else eatIfLow(character, st, enc.lines);
      encounters.push(enc);
      steps.push({ t: "fight", roll: i, encounter: encounters.length - 1 });
    }
  }

  // 감각이 좋거나 손전등이 있으면 숨겨진 물자를 찾는다
  const effEnd = combinedEffects(expedition.rations, { ...character, equipment: st.equipment });
  let foundCache = false;
  if (!down && chance(rng, 0.1 + character.stats.senses * 0.01 + effEnd.cacheBonus)) {
    const entry = weightedPick(rng, table);
    const cacheQty = randInt(rng, entry.min, entry.max) * 2;
    st.loot.push({ itemId: entry.itemId, qty: cacheQty });
    steps.push({ t: "cache", itemId: entry.itemId, qty: cacheQty });
    beats.push("found_cache");
    foundCache = true;
  }

  // 이 지역에서만 나오는 설계도
  let blueprintFound: string | null = null;
  const unknown = EQUIPMENT.filter((e) => e.blueprintZone === zone.id && !shelter.blueprints.includes(e.id));
  if (!down && unknown.length > 0 && chance(rng, 0.12 + (foundCache ? 0.35 : 0))) {
    blueprintFound = unknown[randInt(rng, 0, unknown.length - 1)].id;
    steps.push({ t: "blueprint", id: blueprintFound });
    beats.push("found_blueprint");
  }

  const flavor = FLAVOR_BEATS[zone.id] ?? [];
  if (flavor.length > 0) beats.push(flavor[Math.floor(rng() * flavor.length)]);
  if (hungry) beats.push("hungry");
  if (expedition.mode === "hunt") beats.push("hunting");

  // 가방과 도구는 원정마다 조금씩 닳는다
  for (const slot of ["bag", "tool"] as const) {
    const g = st.equipment[slot];
    if (g && !isBroken(g)) st.equipment = { ...st.equipment, [slot]: { ...g, durability: g.durability - 1 } };
  }

  let finalLoot = mergeLoot(st.loot);
  let hpAfter = st.hp;
  let injuredUntil = character.injuredUntil;
  if (down) {
    hpAfter = 1;
    injuredUntil = expedition.endsAt + bonuses.injuryHours * HOUR_MS;
    finalLoot = finalLoot.map((l) => ({ ...l, qty: Math.floor(l.qty / 2) })).filter((l) => l.qty > 0);
    beats.push("retreated_injured");
  }
  // 남은 식량은 돌아오는 길에 먹는다
  for (const id of st.pack) {
    st.eaten.push(id);
    hpAfter = Math.min(character.maxHp, hpAfter + healOf(id));
  }

  const encounterXp = encounters.reduce((sum, enc) => {
    const xp = enemyById(enc.enemyId).xp;
    return sum + (enc.outcome === "won" ? xp : enc.outcome === "fled" ? Math.floor(xp / 3) : enc.outcome === "avoided" ? 2 : 0);
  }, 0);
  const baseXp = Math.round((rolls * 4 * zone.risk + (expedition.mode === "hunt" ? rolls * 2 : 0) + encounterXp) * rules.xpMul);
  const restXpUsed = Math.min(character.restXp, baseXp);
  const progressed = applyXp(
    {
      ...character,
      hp: hpAfter,
      injuredUntil,
      equipment: st.equipment,
      restXp: character.restXp - restXpUsed,
      lastActiveAt: expedition.endsAt,
    },
    baseXp + restXpUsed,
  );

  const result: ExpeditionResult = {
    expeditionId: expedition.id,
    characterId: character.id,
    zoneId: zone.id,
    mode: expedition.mode,
    stance,
    durationHours: expedition.durationHours,
    loot: finalLoot,
    damageTaken: st.damage,
    hpAfter: progressed.character.hp,
    injured: down,
    xpGained: baseXp + restXpUsed,
    restXpUsed,
    leveledUpTo: progressed.leveledUpTo,
    hungry,
    beats,
    encounters,
    blueprintFound,
    eaten: st.eaten,
    steps,
  };

  return {
    result,
    character: progressed.character,
    shelter: {
      ...shelter,
      stash: addItems(shelter.stash, finalLoot),
      blueprints: blueprintFound ? [...shelter.blueprints, blueprintFound] : shelter.blueprints,
    },
  };
}
