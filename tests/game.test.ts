import { describe, expect, it } from "vitest";
import {
  buildFacility,
  collectProduction,
  cook,
  craftEquipment,
  emptyShelter,
  planRecipe,
  RECIPES,
  shelterBonuses,
  createCharacter,
  eat,
  findRecipe,
  HOUR_MS,
  resolveExpedition,
  startExpedition,
  templateNarration,
  treat,
  ZONES,
} from "@game";

const NOW = Date.UTC(2026, 11, 3, 9, 0, 0);

describe("원정", () => {
  it("같은 원정 id는 항상 같은 결과를 낸다", () => {
    const c = createCharacter("c1", "하린", "medic", NOW);
    const s = startExpedition(c, { baguette: 1 }, { id: "exp-1", zoneId: "vineyard", mode: "explore", durationHours: 2, rations: ["baguette"] }, NOW);
    if (!s.ok) throw new Error(s.reason);
    const a = resolveExpedition(s.expedition, s.character, s.stash);
    const b = resolveExpedition(s.expedition, s.character, s.stash);
    expect(a.result).toEqual(b.result);
  });

  it("출발하면 식량이 가방에서 빠지고 도착 시각이 정해진다", () => {
    const c = createCharacter("c1", "A", "mechanic", NOW);
    const s = startExpedition(c, { chorizo: 2 }, { id: "e", zoneId: "old_town", mode: "explore", durationHours: 4, rations: ["chorizo"] }, NOW);
    expect(s.ok).toBe(true);
    if (!s.ok) return;
    expect(s.stash).toEqual({ chorizo: 1 });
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
        const r = resolveExpedition(s.expedition, s.character, s.stash);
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
      const r = resolveExpedition(s.expedition, s.character, s.stash);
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
    const ra = resolveExpedition(a.expedition, a.character, a.stash);
    const rb = resolveExpedition(b.expedition, b.character, b.stash);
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
    const shelter = emptyShelter({ baguette: 1, wild_greens: 1 });
    const m = cook("medic", shelter, ["baguette", "wild_greens"]);
    const k = cook("mechanic", shelter, ["baguette", "wild_greens"]);
    expect(m.ok && m.stash.pilgrim_soup).toBe(2);
    expect(k.ok && k.stash.pilgrim_soup).toBe(1);
  });

  it("의무병 전용 요리는 정비공이 만들 수 없다", () => {
    expect(cook("mechanic", emptyShelter({ herb: 1, water: 1 }), ["herb", "water"]).ok).toBe(false);
    expect(cook("medic", emptyShelter({ herb: 1, water: 1 }), ["herb", "water"]).ok).toBe(true);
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
    expect(r.stash.medicine).toBeUndefined();
  });
});

describe("요리 자동 채우기", () => {
  const recipe = (id: string) => RECIPES.find((r) => r.id === id)!;

  it("재료가 있으면 저장고에서 알맞은 재료를 골라 준다", () => {
    const plan = planRecipe(recipe("pilgrim_soup"), "medic", emptyShelter({ rice: 1, baguette: 3, wild_greens: 1 }));
    expect(plan.ok).toBe(true);
    if (!plan.ok) return;
    expect(plan.ingredients).toContain("baguette"); // 더 많이 쌓인 곡물부터 쓴다
    expect(plan.ingredients).toContain("wild_greens");
  });

  it("재료가 모자라면 무엇이 모자란지 알려 준다", () => {
    const plan = planRecipe(recipe("pilgrim_soup"), "medic", emptyShelter({ baguette: 1 }));
    expect(plan.ok).toBe(false);
    if (plan.ok) return;
    expect(plan.missing).toContain("채소");
  });

  it("화덕 요리는 화덕이 없으면 만들 수 없다", () => {
    const stash = { game_meat: 1, wine: 1, herb: 1, salt: 1, wild_greens: 1, water: 1 };
    const withoutStove = planRecipe(recipe("wine_braise"), "medic", emptyShelter(stash));
    expect(withoutStove.ok).toBe(false);
    const withStove = planRecipe(recipe("wine_braise"), "medic", {
      stash, facilities: { stove: { builtAt: NOW, lastCollectedAt: NOW } },
    });
    expect(withStove.ok).toBe(true);
    if (withStove.ok) expect(cook("medic", { stash, facilities: { stove: { builtAt: NOW, lastCollectedAt: NOW } } }, withStove.ingredients).ok).toBe(true);
  });

  it("자동으로 고른 재료로 실제 요리가 된다 (모든 레시피)", () => {
    const rich = { baguette: 3, rice: 3, game_meat: 3, chorizo: 3, jamon: 3, wild_greens: 3, herb: 3, canned_beans: 3, cheese: 3, salt: 3, olive_oil: 3, wine: 3, water: 3 };
    const shelter = { stash: rich, facilities: { stove: { builtAt: NOW, lastCollectedAt: NOW } } };
    for (const r of RECIPES) {
      const plan = planRecipe(r, "medic", shelter);
      expect(plan.ok, r.id).toBe(true);
      if (!plan.ok) continue;
      const out = cook("medic", shelter, plan.ingredients);
      expect(out.ok && out.recipe.id, r.id).toBe(r.id);
    }
  });
});

describe("은신처", () => {
  it("정비공은 재료로 화덕을 짓고, 의무병은 지을 수 없다", () => {
    const shelter = emptyShelter({ scrap: 3, parts: 1 });
    expect(buildFacility("medic", shelter, "stove", NOW).ok).toBe(false);
    const r = buildFacility("mechanic", shelter, "stove", NOW);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.shelter.facilities.stove).toBeDefined();
    expect(r.shelter.stash).toEqual({});
    expect(buildFacility("mechanic", r.shelter, "stove", NOW).ok).toBe(false); // 이미 있음
  });

  it("빗물 정수기는 시간이 지나면 물을 만들고 상한을 넘지 않는다", () => {
    const built = buildFacility("mechanic", emptyShelter({ scrap: 2, cloth: 2 }), "rain_collector", NOW);
    if (!built.ok) throw new Error(built.reason);
    const after5h = collectProduction(built.shelter, NOW + 5 * HOUR_MS);
    expect(after5h.shelter.stash.water).toBe(2);
    const after30h = collectProduction(after5h.shelter, NOW + 30 * HOUR_MS);
    expect(after30h.shelter.stash.water).toBe(4);
    // 꽉 찬 동안 흐른 시간은 쌓이지 않는다
    const drained = { ...after30h.shelter, stash: {} };
    expect(collectProduction(drained, NOW + 31 * HOUR_MS).shelter.stash.water ?? 0).toBe(0);
  });

  it("침대와 의무실이 휴식과 부상 회복을 바꾼다", () => {
    const base = shelterBonuses(emptyShelter());
    const upgraded = shelterBonuses({
      stash: {}, facilities: { bed: { builtAt: NOW, lastCollectedAt: NOW }, infirmary: { builtAt: NOW, lastCollectedAt: NOW } },
    });
    expect(upgraded.restXpPerHour).toBe(base.restXpPerHour * 2);
    expect(upgraded.injuryHours).toBeLessThan(base.injuryHours);
  });

  it("정비공은 작업대에서 동료의 장비를 만들어 입힌다", () => {
    const medic = createCharacter("m", "A", "medic", NOW);
    const noBench = craftEquipment("mechanic", emptyShelter({ cloth: 3, scrap: 1 }), "padded_jacket", medic);
    expect(noBench.ok).toBe(false);
    const shelter = { stash: { cloth: 3, scrap: 1 }, facilities: { workbench: { builtAt: NOW, lastCollectedAt: NOW } } };
    expect(craftEquipment("medic", shelter, "padded_jacket", medic).ok).toBe(false);
    const r = craftEquipment("mechanic", shelter, "padded_jacket", medic);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.character.equipment.armor).toBe("padded_jacket");
    expect(r.shelter.stash).toEqual({});
  });

  it("재킷을 입으면 같은 원정에서 피해가 줄어든다", () => {
    let plain = 0;
    let armored = 0;
    for (let i = 0; i < 300; i++) {
      const c = createCharacter("c", "A", "medic", NOW);
      const geared = { ...c, equipment: { armor: "padded_jacket" } };
      const params = { id: `d${i}`, zoneId: "gendarmerie", mode: "hunt" as const, durationHours: 4 as const, rations: [] };
      const a = startExpedition(c, {}, params, NOW);
      const b = startExpedition(geared, {}, params, NOW);
      if (!a.ok || !b.ok) throw new Error("start failed");
      plain += resolveExpedition(a.expedition, a.character, {}).result.damageTaken;
      armored += resolveExpedition(b.expedition, b.character, {}).result.damageTaken;
    }
    expect(armored).toBeLessThan(plain * 0.9);
  });

  it("전리품은 공용 저장고에 더해진다", () => {
    const c = createCharacter("c", "A", "mechanic", NOW);
    const s = startExpedition(c, { cheese: 1 }, { id: "loot", zoneId: "old_town", mode: "explore", durationHours: 2, rations: [] }, NOW);
    if (!s.ok) throw new Error(s.reason);
    const r = resolveExpedition(s.expedition, s.character, s.stash);
    expect(r.stash.cheese).toBeGreaterThanOrEqual(1);
    const total = (inv: Record<string, number>) => Object.values(inv).reduce((a, b) => a + b, 0);
    expect(total(r.stash)).toBe(1 + r.result.loot.reduce((a, l) => a + l.qty, 0));
  });
});

describe("서술", () => {
  it("템플릿 서술은 지역 이름과 인물 이름을 담는다", () => {
    const c = createCharacter("c1", "하린", "medic", NOW);
    const s = startExpedition(c, {}, { id: "n1", zoneId: "nive_river", mode: "hunt", durationHours: 1, rations: [] }, NOW);
    if (!s.ok) throw new Error(s.reason);
    const r = resolveExpedition(s.expedition, s.character, s.stash);
    const text = templateNarration(r.result, c, "도윤");
    expect(text).toContain("하린");
    expect(text).toContain("니브강");
    expect(text).toContain("도윤");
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
