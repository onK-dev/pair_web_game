import {
  facilityById,
  healValueOf,
  ITEMS,
  planRecipe,
  RECIPES,
  type ItemCategory,
  type RecipeDef,
} from "@game";
import type { DemoGame } from "../demo/useDemoGame";
import { itemName } from "./format";

const FOOD_CATS: ItemCategory[] = ["dish", "grain", "meat", "veg", "herb", "canned", "dairy", "seasoning", "water"];

export function KitchenTab({ game, flash }: { game: DemoGame; flash: (msg: string) => void }) {
  const { character, shelter, stash } = game;

  // 지금 만들 수 있는 레시피를 위로 올린다
  const plans = RECIPES.map((recipe) => ({ recipe, plan: planRecipe(recipe, character.job, shelter) }))
    .sort((a, b) => Number(b.plan.ok) - Number(a.plan.ok));

  const food = Object.entries(stash)
    .filter(([id, q]) => q > 0 && FOOD_CATS.includes(ITEMS[id]?.category))
    .sort((a, b) => Number(ITEMS[b[0]].category === "dish") - Number(ITEMS[a[0]].category === "dish"));

  return (
    <div className="stack">
      <section className="card">
        <h3>무엇을 만들까</h3>
        <p className="muted small">
          공용 저장고에 재료가 있으면 알아서 골라 넣는다.
          {character.job === "medic" ? " 전투용 버프 요리는 의무병만 만들 수 있다." : " 전투용 버프 요리는 의무병이 만든다. 재료를 모아 두자."}
        </p>
        <ul className="recipes">
          {plans.map(({ recipe, plan }) => (
            <RecipeRow
              key={recipe.id}
              recipe={recipe}
              ready={plan.ok}
              detail={plan.ok ? `넣을 재료: ${plan.ingredients.map(itemName).join(", ")}` : plan.reason}
              onCook={() => {
                const r = game.actions.cookRecipe(recipe);
                flash(r.ok ? r.message ?? "완성" : r.reason);
              }}
            />
          ))}
        </ul>
      </section>

      <section className="card">
        <h3>먹을 것</h3>
        {food.length === 0 && <p className="muted">저장고에 먹을 것이 없다.</p>}
        <ul className="items">
          {food.map(([id, qty]) => {
            const heal = healValueOf(id);
            return (
              <li key={id}>
                <div>
                  <strong>{ITEMS[id].name}</strong> <span className="muted">×{qty}</span>
                  <div className="muted small">{ITEMS[id].description}</div>
                </div>
                {heal > 0 && (
                  <div className="item-actions">
                    <button
                      className="btn btn-small"
                      onClick={() => {
                        const r = game.actions.eat(id);
                        flash(r.ok ? r.message ?? "먹었다" : r.reason);
                      }}
                    >
                      먹기 +{heal}
                    </button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}

function RecipeRow({ recipe, ready, detail, onCook }: { recipe: RecipeDef; ready: boolean; detail: string; onCook: () => void }) {
  return (
    <li className={`recipe ${ready ? "ready" : ""}`}>
      <div>
        <strong>{recipe.name}</strong>
        {recipe.medicOnly && <span className="badge">의무병 전용</span>}
        {recipe.needsFacility && <span className="badge">{facilityById(recipe.needsFacility).name}</span>}
        <div className="muted small">{recipe.description}</div>
        <div className={`small ${ready ? "good" : "muted"}`}>{detail}</div>
      </div>
      <button className="btn btn-small btn-primary" disabled={!ready} onClick={onCook}>
        만들기
      </button>
    </li>
  );
}
