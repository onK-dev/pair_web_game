// 음식 조합, 먹기, 치료.

import { ITEMS, MEDIC_SERVINGS, RECIPES } from "./content.ts";
import { addItems, hasItems, removeItems } from "./inventory.ts";
import { josa } from "./josa.ts";
import type { Character, Inventory, Job, RecipeDef } from "./types.ts";

/** 가공하지 않은 식재료를 그냥 먹었을 때의 회복량 */
export const RAW_FOOD_HEAL = 5;
/** 치료 한 번에 드는 의약품과 회복량 */
export const TREAT_MEDICINE_COST = 1;
export const TREAT_HEAL = 20;

function sameMultiset(a: string[], b: string[]): boolean {
  if (a.length !== b.length) return false;
  const x = [...a].sort();
  const y = [...b].sort();
  return x.every((v, i) => v === y[i]);
}

/** 재료 조합에 맞는 레시피를 찾는다. 직업 제한은 따지지 않는다 */
export function findRecipe(ingredientIds: string[]): RecipeDef | null {
  const categories = ingredientIds.map((id) => ITEMS[id]?.category);
  if (categories.some((c) => c === undefined || c === "material" || c === "dish")) return null;
  const matches = RECIPES.filter(
    (r) => sameMultiset(r.requires, categories as string[]) &&
      (r.requiresItems ?? []).every((need) => ingredientIds.includes(need)),
  );
  // 특정 재료를 요구하는 레시피(예: 와인 졸임)를 우선한다
  matches.sort((a, b) => (b.requiresItems?.length ?? 0) - (a.requiresItems?.length ?? 0));
  return matches[0] ?? null;
}

export type CookOutcome =
  | { ok: true; recipe: RecipeDef; servings: number; inventory: Inventory }
  | { ok: false; reason: string };

export function cook(job: Job, inventory: Inventory, ingredientIds: string[]): CookOutcome {
  if (ingredientIds.length < 2) return { ok: false, reason: "재료를 두 개 이상 골라야 한다." };
  if (!hasItems(inventory, ingredientIds)) return { ok: false, reason: "가방에 재료가 부족하다." };
  const recipe = findRecipe(ingredientIds);
  if (!recipe) return { ok: false, reason: "이 조합으로는 먹을 만한 게 나오지 않는다." };
  if (recipe.medicOnly && job !== "medic") return { ok: false, reason: `${josa(recipe.name, "은/는")} 의무병만 만들 수 있다.` };
  const servings = job === "medic" ? MEDIC_SERVINGS : 1;
  const next = addItems(removeItems(inventory, ingredientIds), [{ itemId: recipe.dishId, qty: servings }]);
  return { ok: true, recipe, servings, inventory: next };
}

export function healValueOf(itemId: string): number {
  const recipe = RECIPES.find((r) => r.dishId === itemId);
  if (recipe) return recipe.heal;
  const item = ITEMS[itemId];
  if (!item || item.category === "material" || item.category === "seasoning") return 0;
  return RAW_FOOD_HEAL;
}

export type EatOutcome =
  | { ok: true; healed: number; character: Character; inventory: Inventory }
  | { ok: false; reason: string };

export function eat(character: Character, inventory: Inventory, itemId: string): EatOutcome {
  if (!hasItems(inventory, [itemId])) return { ok: false, reason: "가방에 없다." };
  const heal = healValueOf(itemId);
  if (heal === 0) return { ok: false, reason: "먹을 수 있는 것이 아니다." };
  const hp = Math.min(character.maxHp, character.hp + heal);
  return {
    ok: true,
    healed: hp - character.hp,
    character: { ...character, hp },
    inventory: removeItems(inventory, [itemId]),
  };
}

export type TreatOutcome =
  | { ok: true; patient: Character; medicInventory: Inventory }
  | { ok: false; reason: string };

/** 의무병이 자신이나 동료의 부상을 치료한다. 의약품을 쓰고 부상 상태를 즉시 푼다 */
export function treat(medic: Character, medicInventory: Inventory, patient: Character): TreatOutcome {
  if (medic.job !== "medic") return { ok: false, reason: "치료는 의무병만 할 수 있다." };
  if (patient.injuredUntil === null) return { ok: false, reason: "치료할 부상이 없다." };
  const cost = Array(TREAT_MEDICINE_COST).fill("medicine");
  if (!hasItems(medicInventory, cost)) return { ok: false, reason: "의약품이 없다." };
  return {
    ok: true,
    patient: { ...patient, injuredUntil: null, hp: Math.min(patient.maxHp, patient.hp + TREAT_HEAL) },
    medicInventory: removeItems(medicInventory, cost),
  };
}
