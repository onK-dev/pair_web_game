// 작업대: 정비공이 시간을 들여 장비를 만들고, 고치고, 강화한다.
// 완성된 장비는 보관대에 놓이고, 받는 사람이 직접 꺼내 입는다. 만든 사람의 이름이 각인된다.

import { equipmentById, ITEMS, SLOT_LABEL } from "./content.ts";
import { hasItems, removeItems } from "./inventory.ts";
import { josa } from "./josa.ts";
import { HOUR_MS } from "./progression.ts";
import { createRng } from "./rng.ts";
import { costToIds, hasFacility } from "./shelter.ts";
import type {
  Character,
  CraftJob,
  CraftKind,
  CraftNote,
  EquipmentDef,
  EquipSlot,
  GearEffects,
  GearInstance,
  Job,
  Shelter,
} from "./types.ts";

export const MAX_GEAR_LEVEL = 2;
/** 작업 종류별 걸리는 시간(시간). 강화는 단계마다 다르다 */
export const CRAFT_HOURS = { craft: 2, repair: 1, upgrade: { 1: 2, 2: 4 } as Record<number, number> };
/** 강화 한 단계마다 효과가 이만큼(비율) 커진다 */
const LEVEL_SCALE = 0.5;
/** 강화 한 단계마다 늘어나는 최대 내구도 */
const LEVEL_DURABILITY = 4;

export function gearName(gear: GearInstance): string {
  const def = equipmentById(gear.defId);
  return gear.level > 0 ? `${def.name}+${gear.level}` : def.name;
}

export function maxDurabilityOf(gear: GearInstance): number {
  return equipmentById(gear.defId).maxDurability + gear.level * LEVEL_DURABILITY;
}

export function isBroken(gear: GearInstance): boolean {
  return gear.durability <= 0;
}

/** 강화 단계를 반영한 효과. 부서진 장비는 효과가 없다 */
export function gearEffects(gear: GearInstance): GearEffects {
  if (isBroken(gear)) return {};
  const base = equipmentById(gear.defId).effects;
  const k = 1 + gear.level * LEVEL_SCALE;
  const out: GearEffects = {};
  for (const [key, v] of Object.entries(base) as [keyof GearEffects, number][]) {
    out[key] = key === "attack" || key === "defense" || key === "huntBonus" ? Math.round(v * k) : Math.round(v * k * 100) / 100;
  }
  return out;
}

export function newGear(def: EquipmentDef, maker: string, uid: string): GearInstance {
  return { uid, defId: def.id, level: 0, durability: def.maxDurability, maker };
}

/** 강화 비용: 만들 때 재료의 일부 + 단계만큼 기계 부품 */
export function upgradeCost(def: EquipmentDef, toLevel: number): Record<string, number> {
  const cost: Record<string, number> = {};
  for (const [id, n] of Object.entries(def.cost)) cost[id] = Math.ceil(n * toLevel * 0.5);
  cost.parts = (cost.parts ?? 0) + toLevel;
  return cost;
}

export type CraftRequest =
  | { kind: "craft"; defId: string; targetId: string }
  | { kind: "repair" | "upgrade"; slot: EquipSlot; targetId: string };

export interface CraftContext {
  /** 정비공이 원정 중인가 */
  makerAway: boolean;
  /** 받는 사람이 원정 중인가 (수리·강화는 장비를 맡겨야 하므로 은신처에 있어야 한다) */
  targetAway: boolean;
}

export type CraftPlan =
  | { ok: true; cost: Record<string, number>; hours: number; def: EquipmentDef; gear?: GearInstance }
  | { ok: false; reason: string };

/** 작업을 시작할 수 있는지, 비용과 시간은 얼마인지 따진다 (화면에서 버튼을 켜고 끌 때도 쓴다) */
export function planCraft(job: Job, shelter: Shelter, req: CraftRequest, target: Character, ctx: CraftContext): CraftPlan {
  if (job !== "mechanic") return { ok: false, reason: "작업대는 정비공만 쓸 수 있다." };
  if (!hasFacility(shelter, "workbench")) return { ok: false, reason: "작업대가 있어야 한다." };
  if (shelter.workbench) return { ok: false, reason: "작업대에서 다른 일을 하는 중이다." };
  if (ctx.makerAway) return { ok: false, reason: "원정 중에는 작업대를 쓸 수 없다." };

  if (req.kind === "craft") {
    const def = equipmentById(req.defId);
    if (!shelter.blueprints.includes(def.id)) return { ok: false, reason: "설계도가 없다." };
    return { ok: true, cost: def.cost, hours: CRAFT_HOURS.craft, def };
  }

  const gear = target.equipment[req.slot];
  if (!gear) return { ok: false, reason: `${SLOT_LABEL[req.slot]} 칸이 비어 있다.` };
  if (ctx.targetAway) return { ok: false, reason: `${josa(target.name, "이/가")} 돌아와야 장비를 맡길 수 있다.` };
  const def = equipmentById(gear.defId);
  if (req.kind === "repair") {
    if (gear.durability >= maxDurabilityOf(gear)) return { ok: false, reason: "고칠 데가 없다." };
    return { ok: true, cost: def.repairCost, hours: CRAFT_HOURS.repair, def, gear };
  }
  if (gear.level >= MAX_GEAR_LEVEL) return { ok: false, reason: "더 강화할 수 없다." };
  const to = gear.level + 1;
  return { ok: true, cost: upgradeCost(def, to), hours: CRAFT_HOURS.upgrade[to], def, gear };
}

export type StartCraftOutcome =
  | { ok: true; shelter: Shelter; target: Character; job: CraftJob }
  | { ok: false; reason: string };

/** 작업을 시작한다. 재료를 쓰고, 수리·강화할 장비는 받는 사람에게서 벗겨 작업대에 올린다 */
export function startCraft(
  maker: Character,
  shelter: Shelter,
  req: CraftRequest,
  target: Character,
  ctx: CraftContext,
  now: number,
  jobId: string,
): StartCraftOutcome {
  const plan = planCraft(maker.job, shelter, req, target, ctx);
  if (!plan.ok) return plan;
  const ids = costToIds(plan.cost);
  if (!hasItems(shelter.stash, ids)) return { ok: false, reason: "저장고에 재료가 부족하다." };

  let nextTarget = target;
  if (plan.gear && req.kind !== "craft") {
    const equipment = { ...target.equipment };
    delete equipment[req.slot];
    nextTarget = { ...target, equipment };
  }
  const job: CraftJob = {
    id: jobId,
    kind: req.kind,
    defId: plan.def.id,
    targetId: target.id,
    makerId: maker.id,
    makerName: maker.name,
    startedAt: now,
    endsAt: now + plan.hours * HOUR_MS,
    gear: plan.gear,
  };
  return { ok: true, shelter: { ...shelter, stash: removeItems(shelter.stash, ids), workbench: job }, target: nextTarget, job };
}

/** 정비공이 작업대에 붙어 있는가 (그동안은 원정을 떠날 수 없다) */
export function isAtWorkbench(shelter: Shelter, characterId: string): boolean {
  return shelter.workbench !== null && shelter.workbench.makerId === characterId;
}

/** 끝난 작업을 마무리해 보관대에 올리고 제작 일지를 쓴다. 아직이면 null */
export function finishCraft(shelter: Shelter, targetName: string, now: number): { shelter: Shelter; note: CraftNote; gear: GearInstance } | null {
  const job = shelter.workbench;
  if (!job || job.endsAt > now) return null;
  const def = equipmentById(job.defId);
  let gear: GearInstance;
  if (job.kind === "craft") gear = newGear(def, job.makerName, `${job.id}-gear`);
  else if (job.kind === "repair") gear = { ...job.gear!, durability: maxDurabilityOf(job.gear!) };
  else {
    const up = { ...job.gear!, level: job.gear!.level + 1 };
    gear = { ...up, durability: maxDurabilityOf(up) };
  }
  const note = craftNote(job, gear, targetName);
  return {
    shelter: { ...shelter, workbench: null, rack: [...shelter.rack, { gear, forId: job.targetId }] },
    note,
    gear,
  };
}

export type EquipOutcome = { ok: true; shelter: Shelter; character: Character } | { ok: false; reason: string };

/** 보관대에서 장비를 꺼내 입는다. 입고 있던 장비는 보관대로 돌아간다 */
export function equipFromRack(character: Character, shelter: Shelter, uid: string, away: boolean): EquipOutcome {
  if (away) return { ok: false, reason: "원정 중에는 갈아입을 수 없다." };
  const idx = shelter.rack.findIndex((r) => r.gear.uid === uid);
  if (idx < 0) return { ok: false, reason: "보관대에 없다." };
  const item = shelter.rack[idx];
  if (item.forId !== character.id) return { ok: false, reason: "다른 사람 몫이다." };
  const slot = equipmentById(item.gear.defId).slot;
  const rack = shelter.rack.filter((_, i) => i !== idx);
  const old = character.equipment[slot];
  if (old) rack.push({ gear: old, forId: character.id });
  return {
    ok: true,
    shelter: { ...shelter, rack },
    character: { ...character, equipment: { ...character.equipment, [slot]: item.gear } },
  };
}

/** 보관대의 장비를 분해해 재료 일부를 돌려받는다 (쓰지 않는 옛 장비 정리용) */
export function salvageFromRack(shelter: Shelter, uid: string): { ok: true; shelter: Shelter; returned: Record<string, number> } | { ok: false; reason: string } {
  const item = shelter.rack.find((r) => r.gear.uid === uid);
  if (!item) return { ok: false, reason: "보관대에 없다." };
  const def = equipmentById(item.gear.defId);
  const returned: Record<string, number> = {};
  for (const [id, n] of Object.entries(def.cost)) {
    const q = Math.floor(n / 2);
    if (q > 0) returned[id] = q;
  }
  const stash = { ...shelter.stash };
  for (const [id, n] of Object.entries(returned)) stash[id] = (stash[id] ?? 0) + n;
  return { ok: true, shelter: { ...shelter, stash, rack: shelter.rack.filter((r) => r.gear.uid !== uid) }, returned };
}

// ---------------------------------------------------------------------------
// 제작 일지 (템플릿). 나중에 LLM 서술로 바꿀 수 있게 결과와 글을 분리해 둔다.

const MATERIAL_PHRASE: Record<string, string> = {
  scrap: "녹슨 철판을 두드려 펴고",
  parts: "나사와 베어링을 하나씩 골라 끼우고",
  cloth: "천 조각을 몇 겹으로 겹쳐 꿰매고",
  fuel: "연료를 아껴 가며 불을 지피고",
};

const CRAFT_FOR_PARTNER = [
  "{M은} 작업대 앞에 {H}시간을 붙어 있었다. {MAT} 마지막으로 이음매를 하나하나 확인했다. 다 만든 {G}{을} 보관대에 올려 두고, 안쪽에 작게 '{M}'이라고 새겼다. {T}{이} 돌아오면 가장 먼저 보이도록.",
  "망치 소리가 저장고 안을 {H}시간 동안 울렸다. {MAT} {M은} 몇 번이나 {G}{을} 들어 무게를 가늠해 보았다. {T}에게 꼭 맞을 것이다. 보관대에 올려 두며 한쪽 구석에 이름을 새겼다.",
];
const CRAFT_FOR_SELF = [
  "{M은} 작업대 앞에 {H}시간을 앉아 있었다. {MAT} 자기가 쓸 {G}{을} 완성했다. 익숙한 무게였다.",
];
const REPAIR = [
  "{M은} {T}에게서 받은 {G}{을} 작업대에 펼쳐 놓았다. 해진 곳과 금 간 곳을 하나하나 짚어 가며 고쳤다. 원정에서 무엇을 막아 냈는지, 상처가 다 말해 주고 있었다.",
  "{G}에는 지난 원정의 흔적이 고스란히 남아 있었다. {M은} 말없이 그 자국들을 메웠다. 다시 {T}의 몫을 해 줄 것이다.",
];
const UPGRADE = [
  "{M은} {G}{을} 처음부터 다시 뜯었다. {MAT} {H}시간 뒤, 그것은 전보다 한 단계 단단해져 있었다.",
  "{H}시간 동안 {M은} 작업대를 떠나지 않았다. {MAT} 손볼 때마다 {G}{은} 조금씩 다른 물건이 되어 갔다.",
];

function craftNote(job: CraftJob, gear: GearInstance, targetName: string): CraftNote {
  const rng = createRng(`${job.id}:note`);
  const pick = (arr: string[]) => arr[Math.floor(rng() * arr.length)];
  const def = equipmentById(job.defId);
  const self = job.makerId === job.targetId;
  const pool = job.kind === "craft" ? (self ? CRAFT_FOR_SELF : CRAFT_FOR_PARTNER) : job.kind === "repair" ? REPAIR : UPGRADE;
  const mats = Object.keys(job.kind === "repair" ? def.repairCost : def.cost)
    .map((id) => MATERIAL_PHRASE[id])
    .filter(Boolean)
    .slice(0, 2);
  const name = gearName(gear);
  const hours = Math.round((job.endsAt - job.startedAt) / HOUR_MS);
  const text = pick(pool)
    .replaceAll("{MAT}", fixMaterial(mats))
    .replaceAll("{M은}", josa(job.makerName, "은/는"))
    .replaceAll("{M}", job.makerName)
    .replaceAll("{T}{이}", josa(targetName, "이/가"))
    .replaceAll("{T}", targetName)
    .replaceAll("{G}{을}", josa(name, "을/를"))
    .replaceAll("{G}{은}", josa(name, "은/는"))
    .replaceAll("{G}", name)
    .replaceAll("{H}", String(hours));
  const title: Record<CraftKind, string> = {
    craft: self ? `${name} 제작` : `${targetName}에게 줄 ${name}`,
    repair: `${name} 수리`,
    upgrade: `${name} 강화`,
  };
  return { id: `${job.id}-note`, at: job.endsAt, kind: job.kind, makerId: job.makerId, targetId: job.targetId, title: title[job.kind], text };
}

/** "A하고, B하고" → "A하고, B했다." 처럼 재료 묘사를 한 문장으로 맺는다 */
function fixMaterial(phrases: string[]): string {
  if (phrases.length === 0) return "";
  const last = phrases[phrases.length - 1].replace(/고$/, "");
  const body = [...phrases.slice(0, -1), `${last}었다.`].join(", ");
  return body.replace(/끼우었다\./, "끼웠다.").replace(/꿰매었다\./, "꿰맸다.").replace(/지피었다\./, "지폈다.").replace(/펴었다\./, "폈다.");
}

export function describeItems(cost: Record<string, number>): string {
  return Object.entries(cost).map(([id, n]) => `${ITEMS[id]?.name ?? id} ${n}`).join(", ");
}
