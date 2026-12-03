// 음식 조합, 먹기, 치료. 재료와 요리는 모두 공용 저장고에 있다.

import { facilityById, ITEMS, MEDIC_SERVINGS, RECIPES } from "./content.ts";
import { addItems, hasItems, removeItems } from "./inventory.ts";
import { josa } from "./josa.ts";
import type { Character, FacilityId, Inventory, Job, RecipeDef, Shelter } from "./types.ts";

/** 가공하지 않은 식재료를 그냥 먹었을 때의 회복량 */
export const RAW_FOOD_HEAL = 5;
/** 치료 한 번에 드는 의약품과 회복량 */
export const TREAT_MEDICINE_COST = 1;
export const TREAT_HEAL = 20;

const CATEGORY_LABEL: Record<string, string> = {
  grain: "곡물", meat: "육류", veg: "채소", herb: "약초", canned: "통조림",
  dairy: "유제품", seasoning: "조미료", water: "물",
};

function sameMultiset(a: string[], b: string[]): boolean {
  if (a.length !== b.length) return false;
  const x = [...a].sort();
  const y = [...b].sort();
  return x.every((v, i) => v === y[i]);
}

/** 재료 조합에 맞는 레시피를 찾는다. 직업과 시설 제한은 따지지 않는다 */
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

export type RecipePlan =
  | { ok: true; ingredients: string[] }
  | { ok: false; reason: string; missing: string[] };

/**
 * 레시피에 들어갈 재료를 저장고에서 자동으로 고른다.
 * 특정 재료(예: 와인)를 먼저 넣고, 나머지 범주는 가장 많이 쌓인 재료부터 쓴다.
 */
export function planRecipe(recipe: RecipeDef, job: Job, shelter: Shelter): RecipePlan {
  const missing: string[] = [];
  if (recipe.medicOnly && job !== "medic") return { ok: false, reason: "의무병 전용", missing };
  if (recipe.needsFacility && !shelter.facilities[recipe.needsFacility as FacilityId]) {
    return { ok: false, reason: `${facilityById(recipe.needsFacility).name} 필요`, missing };
  }
  const left: Inventory = { ...shelter.stash };
  const picked: string[] = [];
  const remainingCats = [...recipe.requires];
  for (const id of recipe.requiresItems ?? []) {
    if ((left[id] ?? 0) <= 0) {
      missing.push(ITEMS[id]?.name ?? id);
      continue;
    }
    left[id] -= 1;
    picked.push(id);
    const idx = remainingCats.indexOf(ITEMS[id].category);
    if (idx >= 0) remainingCats.splice(idx, 1);
  }
  for (const cat of remainingCats) {
    const candidates = Object.entries(left)
      .filter(([id, n]) => n > 0 && ITEMS[id]?.category === cat)
      .sort((a, b) => b[1] - a[1]);
    if (candidates.length === 0) {
      missing.push(CATEGORY_LABEL[cat] ?? cat);
      continue;
    }
    const [id] = candidates[0];
    left[id] -= 1;
    picked.push(id);
  }
  if (missing.length > 0) return { ok: false, reason: `부족: ${missing.join(", ")}`, missing };
  return { ok: true, ingredients: picked };
}

export type CookOutcome =
  | { ok: true; recipe: RecipeDef; servings: number; stash: Inventory }
  | { ok: false; reason: string };

export function cook(job: Job, shelter: Shelter, ingredientIds: string[]): CookOutcome {
  if (ingredientIds.length < 2) return { ok: false, reason: "재료를 두 개 이상 골라야 한다." };
  if (!hasItems(shelter.stash, ingredientIds)) return { ok: false, reason: "저장고에 재료가 부족하다." };
  const recipe = findRecipe(ingredientIds);
  if (!recipe) return { ok: false, reason: "이 조합으로는 먹을 만한 게 나오지 않는다." };
  if (recipe.medicOnly && job !== "medic") return { ok: false, reason: `${josa(recipe.name, "은/는")} 의무병만 만들 수 있다.` };
  if (recipe.needsFacility && !shelter.facilities[recipe.needsFacility]) {
    return { ok: false, reason: `${josa(facilityById(recipe.needsFacility).name, "이/가")} 있어야 만들 수 있다.` };
  }
  const servings = job === "medic" ? MEDIC_SERVINGS : 1;
  const stash = addItems(removeItems(shelter.stash, ingredientIds), [{ itemId: recipe.dishId, qty: servings }]);
  return { ok: true, recipe, servings, stash };
}

export function healValueOf(itemId: string): number {
  const recipe = RECIPES.find((r) => r.dishId === itemId);
  if (recipe) return recipe.heal;
  const item = ITEMS[itemId];
  if (!item || item.category === "material" || item.category === "seasoning") return 0;
  return RAW_FOOD_HEAL;
}

export type EatOutcome =
  | { ok: true; healed: number; character: Character; stash: Inventory }
  | { ok: false; reason: string };

export function eat(character: Character, stash: Inventory, itemId: string): EatOutcome {
  if (!hasItems(stash, [itemId])) return { ok: false, reason: "저장고에 없다." };
  const heal = healValueOf(itemId);
  if (heal === 0) return { ok: false, reason: "먹을 수 있는 것이 아니다." };
  if (character.hp >= character.maxHp) return { ok: false, reason: "이미 체력이 가득하다." };
  const hp = Math.min(character.maxHp, character.hp + heal);
  return {
    ok: true,
    healed: hp - character.hp,
    character: { ...character, hp },
    stash: removeItems(stash, [itemId]),
  };
}

export type TreatOutcome =
  | { ok: true; patient: Character; stash: Inventory }
  | { ok: false; reason: string };

/** 의무병이 자신이나 동료의 부상을 치료한다. 의약품을 쓰고 부상 상태를 즉시 푼다 */
export function treat(medic: Character, stash: Inventory, patient: Character): TreatOutcome {
  if (medic.job !== "medic") return { ok: false, reason: "치료는 의무병만 할 수 있다." };
  if (patient.injuredUntil === null) return { ok: false, reason: "치료할 부상이 없다." };
  const cost = Array(TREAT_MEDICINE_COST).fill("medicine");
  if (!hasItems(stash, cost)) return { ok: false, reason: "의약품이 없다." };
  return {
    ok: true,
    patient: { ...patient, injuredUntil: null, hp: Math.min(patient.maxHp, patient.hp + TREAT_HEAL) },
    stash: removeItems(stash, cost),
  };
}
