import { describe, expect, it } from "vitest";
import { buyDecor, claimFocus, createCharacter, DECOR, emptyDecor, emptyFocus, emptyShelter, finishFocus, focusLevel, MINUTE_MS, placeDecor, SLOTS, startFocus, stopFocus } from "../supabase/functions/_shared/game/index.ts";
/// <reference types="vite/client" />
const art = Object.keys(import.meta.glob("../src/pixel/sprites/*.png"));

const begin = (minutes: 25 | 50 = 25) => { const o = startFocus(emptyFocus(), { id: "f1", characterId: "p1", kind: "study", minutes }, 0); if (!o.ok) throw new Error(); return o.state; };
const me = () => ({ ...createCharacter("p1", "하린", "medic", 0), hp: 40 });

describe("집중", () => {
  it("끝까지 하면 25분마다 양초, 경험치, 체력을 준다", () => {
    const out = claimFocus(finishFocus(begin(50), 50 * MINUTE_MS), me(), emptyShelter());
    expect(out.state.candles).toBe(2);
    expect(out.character.xp).toBe(10);
    expect(out.character.hp).toBe(50);
    expect(out.state.minutes.study).toBe(50);
    expect(out.state.done).toEqual([]);
  });
  it("두 번 시작할 수 없고, 끝나기 전에는 끝나지 않는다", () => {
    const s = begin();
    expect(startFocus(s, { id: "f2", characterId: "p1", kind: "work", minutes: 25 }, 1).ok).toBe(false);
    expect(finishFocus(s, 25 * MINUTE_MS - 1)).toBe(s);
  });
  it("중간에 멈추면 한 만큼만, 5분 미만은 기록하지 않는다", () => {
    expect(stopFocus(begin(), 4 * MINUTE_MS).done).toEqual([]);
    const out = claimFocus(stopFocus(begin(), 15 * MINUTE_MS), me(), emptyShelter());
    expect([out.state.candles, out.character.xp, out.character.hp]).toEqual([0, 3, 40]);
  });
  it("같은 집중은 다시 계산해도 같은 재료가 나온다", () => {
    const s = finishFocus(begin(50), 50 * MINUTE_MS);
    expect(claimFocus(s, me(), emptyShelter()).rewards).toEqual(claimFocus(s, me(), emptyShelter()).rewards);
  });
  it("누적 100분마다 한 단계 오른다", () => expect([0, 99, 100, 250].map(focusLevel)).toEqual([1, 1, 2, 3]));
});

describe("꾸미기", () => {
  it("양초가 모자라면 못 사고, 사면 양초가 준다", () => {
    expect(buyDecor(emptyDecor(), 0, "lantern").ok).toBe(false);
    const o = buyDecor(emptyDecor(), 3, "map");
    expect(o.ok && [o.candles, o.decor.owned]).toEqual([1, ["map"]]);
  });
  it("벽 물건은 벽에만 놓이고, 옮기면 원래 자리는 빈다", () => {
    const d = { owned: ["map"], placed: {} };
    expect(placeDecor(d, "f1", "map")).toBeNull();
    expect(placeDecor(placeDecor(d, "w1", "map")!, "w2", "map")!.placed).toEqual({ w2: "map" });
  });
  it("모든 장식에 그림과 자리가 있다", () => DECOR.forEach((d) => { expect(art).toContain(`../src/pixel/sprites/${d.id}.png`); expect(SLOTS.some((s) => s.kind === d.slot)).toBe(true); }));
});
