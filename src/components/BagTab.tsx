import { useState } from "react";
import { findRecipe, healValueOf, ITEMS, RECIPES, type ItemCategory } from "@game";
import type { DemoGame } from "../demo/useDemoGame";
import { itemName } from "./format";

const GROUPS: { label: string; cats: ItemCategory[] }[] = [
  { label: "요리", cats: ["dish"] },
  { label: "식재료", cats: ["grain", "meat", "veg", "herb", "canned", "dairy", "seasoning", "water"] },
  { label: "재료", cats: ["material"] },
];

const COOKABLE = new Set<ItemCategory>(["grain", "meat", "veg", "herb", "canned", "dairy", "seasoning", "water"]);

export function BagTab({ game, flash }: { game: DemoGame; flash: (msg: string) => void }) {
  const { inventory, character } = game;
  const [picked, setPicked] = useState<string[]>([]);
  const entries = Object.entries(inventory).filter(([, q]) => q > 0);
  const preview = picked.length >= 2 ? findRecipe(picked) : null;

  const pickedCount = (id: string) => picked.filter((p) => p === id).length;
  const togglePick = (id: string) => {
    if (pickedCount(id) < (inventory[id] ?? 0) && picked.length < 3) setPicked([...picked, id]);
    else setPicked(picked.filter((p, i) => !(p === id && i === picked.lastIndexOf(id))));
  };

  return (
    <div className="stack">
      <section className="card">
        <h3>요리하기</h3>
        <p className="muted small">
          식재료를 2~3개 골라 조합한다.
          {character.job === "medic" ? " 의무병은 한 번에 2인분을 만든다." : " 의무병이 만들면 2인분이 나온다."}
        </p>
        <div className="chips">
          {picked.length === 0 && <span className="muted small">아래 식재료를 눌러 고르세요.</span>}
          {picked.map((id, i) => (
            <span key={`${id}-${i}`} className="chip on">{itemName(id)}</span>
          ))}
        </div>
        {picked.length >= 2 && (
          <p className="small">{preview ? `→ ${preview.name}${preview.medicOnly ? " (의무병 전용)" : ""}` : "→ 알려진 조합이 아니다"}</p>
        )}
        <div className="row">
          <button
            className="btn btn-primary"
            disabled={picked.length < 2}
            onClick={() => {
              const r = game.actions.cook(picked);
              flash(r.ok ? r.message ?? "완성" : r.reason);
              if (r.ok) setPicked([]);
            }}
          >
            요리하기
          </button>
          {picked.length > 0 && (
            <button className="btn" onClick={() => setPicked([])}>비우기</button>
          )}
        </div>
      </section>

      {GROUPS.map((g) => {
        const list = entries.filter(([id]) => g.cats.includes(ITEMS[id]?.category));
        if (list.length === 0) return null;
        return (
          <section className="card" key={g.label}>
            <h3>{g.label}</h3>
            <ul className="items">
              {list.map(([id, qty]) => {
                const item = ITEMS[id];
                const heal = healValueOf(id);
                return (
                  <li key={id}>
                    <div>
                      <strong>{item.name}</strong> <span className="muted">×{qty}</span>
                      <div className="muted small">{item.description}</div>
                    </div>
                    <div className="item-actions">
                      {COOKABLE.has(item.category) && (
                        <button className={`btn btn-small ${pickedCount(id) > 0 ? "on" : ""}`} onClick={() => togglePick(id)}>
                          {pickedCount(id) > 0 ? `고름 ${pickedCount(id)}` : "재료로"}
                        </button>
                      )}
                      {heal > 0 && (
                        <button
                          className="btn btn-small"
                          onClick={() => {
                            const r = game.actions.eat(id);
                            flash(r.ok ? r.message ?? "먹었다" : r.reason);
                          }}
                        >
                          먹기 +{heal}
                        </button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}

      <section className="card">
        <h3>레시피 수첩</h3>
        <ul className="recipes">
          {RECIPES.map((r) => (
            <li key={r.id}>
              <strong>{r.name}</strong>
              {r.medicOnly && <span className="badge">의무병 전용</span>}
              <div className="muted small">{r.description}</div>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
