import { describe, expect, it } from "vitest";
import {
  cook,
  createCharacter,
  eat,
  findRecipe,
  HOUR_MS,
  resolveExpedition,
  startExpedition,
  templateNarration,
  treat,
  ZONES,
  type Inventory,
} from "@game";

const NOW = Date.UTC(2026, 11, 3, 9, 0, 0);

describe("원정", () => {
  it("같은 원정 id는 항상 같은 결과를 낸다", () => {
    const c = createCharacter("c1", "하린", "medic", NOW);
    const s = startExpedition(c, { baguette: 1 }, { id: "exp-1", zoneId: "vineyard", mode: "explore", durationHours: 2, rations: ["baguette"] }, NOW);
    if (!s.ok) throw new Error(s.reason);
    const a = resolveExpedition(s.expedition, s.character, s.inventory);
    const b = resolveExpedition(s.expedition, s.character, s.inventory);
    expect(a.result).toEqual(b.result);
  });

  it("출발하면 식량이 가방에서 빠지고 도착 시각이 정해진다", () => {
    const c = createCharacter("c1", "A", "mechanic", NOW);
    const s = startExpedition(c, { chorizo: 2 }, { id: "e", zoneId: "old_town", mode: "explore", durationHours: 4, rations: ["chorizo"] }, NOW);
    expect(s.ok).toBe(true);
    if (!s.ok) return;
    expect(s.inventory).toEqual({ chorizo: 1 });
    expect(s.expedition.endsAt - NOW).toBe(4 * HOUR_MS);
  });

  it("식량이 아닌 물건이나 없는 식량으로는 출발할 수 없다", () => {
    const c = createCharacter("c1", "A", "mechanic", NOW);
    expect(startExpedition(c, { scrap: 1 }, { id: "e", zoneId: "old_town", mode: "explore", durationHours: 2, rations: ["scrap"] }, NOW).ok).toBe(false);
    expect(startExpedition(c, {}, { id: "e", zoneId: "old_town", mode: "explore", durationHours: 2, rations: ["baguette"] }, NOW).ok).toBe(false);
  });

  it("부상 중에는 출발할 수 없다", () => {
    const c = { ...createCharacter("c1", "A", "medic", NOW), injuredUntil: NOW + HOUR_MS };
    expect(startExpedition(c, {}, { id: "e", zoneId: "old_town", mode: "explore", durationHours: 1, rations: [] }, NOW).ok).toBe(false);
  });

  it("전문 직업은 자기 분야 물자를 더 많이 얻는다 (1000회 평균)", () => {
    const salvageIds = new Set(["scrap", "parts", "fuel", "cloth"]);
    const total = (job: "medic" | "mechanic") => {
      let sum = 0;
      for (let i = 0; i < 1000; i++) {
        const c = createCharacter("c", "A", job, NOW);
        const s = startExpedition(c, {}, { id: `e${i}`, zoneId: "gendarmerie", mode: "explore", durationHours: 1, rations: [] }, NOW);
        if (!s.ok) throw new Error(s.reason);
        const r = resolveExpedition(s.expedition, s.character, s.inventory);
        sum += r.result.loot.filter((l) => salvageIds.has(l.itemId)).reduce((a, l) => a + l.qty, 0);
      }
      return sum;
    };
    expect(total("mechanic")).toBeGreaterThan(total("medic") * 1.5);
  });

  it("쓰러지면 부상 상태로 돌아오고 체력은 0이 되지 않는다", () => {
    let injuredSeen = false;
    for (let i = 0; i < 300 && !injuredSeen; i++) {
      const c = { ...createCharacter("c", "A", "medic", NOW), hp: 5 };
      const s = startExpedition(c, {}, { id: `x${i}`, zoneId: "gendarmerie", mode: "hunt", durationHours: 8, rations: [] }, NOW);
      if (!s.ok) throw new Error(s.reason);
      const r = resolveExpedition(s.expedition, s.character, s.inventory);
      if (r.result.injured) {
        injuredSeen = true;
        expect(r.character.hp).toBeGreaterThan(0);
        expect(r.character.injuredUntil).toBeGreaterThan(s.expedition.endsAt);
      }
    }
    expect(injuredSeen).toBe(true);
  });

  it("오래 쉬면 휴식 경험치로 경험치를 더 받는다", () => {
    const fresh = createCharacter("c", "A", "medic", NOW);
    const rested = { ...fresh, lastActiveAt: NOW - 10 * HOUR_MS };
    const params = { id: "same", zoneId: "old_town", mode: "explore" as const, durationHours: 1 as const, rations: [] };
    const a = startExpedition(fresh, {}, params, NOW);
    const b = startExpedition(rested, {}, params, NOW);
    if (!a.ok || !b.ok) throw new Error("start failed");
    const ra = resolveExpedition(a.expedition, a.character, a.inventory);
    const rb = resolveExpedition(b.expedition, b.character, b.inventory);
    expect(rb.result.xpGained).toBeGreaterThan(ra.result.xpGained);
    expect(rb.result.restXpUsed).toBeGreaterThan(0);
  });

  it("모든 지역의 전리품은 정의된 아이템이다", () => {
    for (const z of ZONES) for (const e of z.loot) expect(e.itemId).toBeTruthy();
  });
});

describe("요리", () => {
  it("곡물 + 채소는 순례자 수프", () => {
    expect(findRecipe(["baguette", "wild_greens"])?.id).toBe("pilgrim_soup");
  });

  it("와인이 들어간 고기 요리는 와인 졸임이 우선한다", () => {
    expect(findRecipe(["game_meat", "wine"])?.id).toBe("wine_braise");
    expect(findRecipe(["game_meat", "salt"])).toBeNull();
  });

  it("의무병은 2인분, 정비공은 1인분을 만든다", () => {
    const inv: Inventory = { baguette: 1, wild_greens: 1 };
    const m = cook("medic", inv, ["baguette", "wild_greens"]);
    const k = cook("mechanic", inv, ["baguette", "wild_greens"]);
    expect(m.ok && m.inventory.pilgrim_soup).toBe(2);
    expect(k.ok && k.inventory.pilgrim_soup).toBe(1);
  });

  it("의무병 전용 요리는 정비공이 만들 수 없다", () => {
    expect(cook("mechanic", { herb: 1, water: 1 }, ["herb", "water"]).ok).toBe(false);
    expect(cook("medic", { herb: 1, water: 1 }, ["herb", "water"]).ok).toBe(true);
  });

  it("먹으면 회복되고 최대 체력을 넘지 않는다", () => {
    const c = { ...createCharacter("c", "A", "medic", NOW), hp: 70 };
    const r = eat(c, { wine_braise: 1 }, "wine_braise");
    expect(r.ok && r.character.hp).toBe(c.maxHp);
  });

  it("의무병은 동료의 부상을 의약품으로 치료한다", () => {
    const medic = createCharacter("m", "A", "medic", NOW);
    const patient = { ...createCharacter("p", "B", "mechanic", NOW), hp: 1, injuredUntil: NOW + HOUR_MS };
    const r = treat(medic, { medicine: 1 }, patient);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.patient.injuredUntil).toBeNull();
    expect(r.medicInventory.medicine).toBeUndefined();
  });
});

describe("서술", () => {
  it("템플릿 서술은 지역 이름과 인물 이름을 담는다", () => {
    const c = createCharacter("c1", "하린", "medic", NOW);
    const s = startExpedition(c, {}, { id: "n1", zoneId: "nive_river", mode: "hunt", durationHours: 1, rations: [] }, NOW);
    if (!s.ok) throw new Error(s.reason);
    const r = resolveExpedition(s.expedition, s.character, s.inventory);
    const text = templateNarration(r.result, c);
    expect(text).toContain("하린");
    expect(text).toContain("니브강 둑");
  });
});

describe("조사", () => {
  it("받침에 맞는 조사를 붙인다", async () => {
    const { josa } = await import("@game");
    expect(josa("나", "은/는")).toBe("나는");
    expect(josa("친구", "으로/로")).toBe("친구로");
    expect(josa("니브강 둑", "으로/로")).toBe("니브강 둑으로");
    expect(josa("외곽 포도밭", "으로/로")).toBe("외곽 포도밭으로");
    expect(josa("성벽 안 구시가지", "으로/로")).toBe("성벽 안 구시가지로");
    expect(josa("하몽 샌드위치", "을/를")).toBe("하몽 샌드위치를");
    expect(josa("약초 차", "은/는")).toBe("약초 차는");
    expect(josa("버려진 헌병대 초소", "으로/로")).toBe("버려진 헌병대 초소로");
    expect(josa("물", "으로/로")).toBe("물로");
  });
});
