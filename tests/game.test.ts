import { describe, expect, it } from "vitest";
import {
  buildFacility,
  buildTimeline,
  revealedTimeline,
  collectProduction,
  cook,
  createCharacter,
  eat,
  emptyShelter,
  equipFromRack,
  equipmentById,
  findRecipe,
  finishCraft,
  HOUR_MS,
  maxDurabilityOf,
  newGear,
  planRecipe,
  RECIPES,
  resolveExpedition,
  shelterBonuses,
  startCraft,
  startExpedition,
  templateNarration,
  treat,
  ZONES,
  type Character,
  type Shelter,
  type StartParams,
} from "@game";

const NOW = Date.UTC(2026, 11, 3, 9, 0, 0);
const at = (stash: Record<string, number> = {}, extra: Partial<Shelter> = {}): Shelter => ({ ...emptyShelter(stash), ...extra });
const built = (...ids: string[]) => Object.fromEntries(ids.map((id) => [id, { builtAt: NOW, lastCollectedAt: NOW }]));
const params = (p: Partial<StartParams> & { id: string }): StartParams => ({
  zoneId: "old_town", mode: "explore", stance: "careful", durationHours: 2, rations: [], ...p,
});
function go(c: Character, shelter: Shelter, p: Partial<StartParams> & { id: string }) {
  const s = startExpedition(c, shelter, params(p), NOW);
  if (!s.ok) throw new Error(s.reason);
  return { s, r: resolveExpedition(s.expedition, s.character, s.shelter) };
}
const geared = (c: Character, maker = "도윤"): Character => ({
  ...c,
  equipment: { weapon: newGear(equipmentById("pipe_spear"), maker, "w"), armor: newGear(equipmentById("padded_jacket"), maker, "a") },
});

describe("원정", () => {
  it("같은 원정 id는 항상 같은 결과를 낸다", () => {
    const c = createCharacter("c1", "하린", "medic", NOW);
    const s = startExpedition(c, at({ baguette: 1 }), params({ id: "exp-1", zoneId: "vineyard", rations: ["baguette"] }), NOW);
    if (!s.ok) throw new Error(s.reason);
    expect(resolveExpedition(s.expedition, s.character, s.shelter).result).toEqual(resolveExpedition(s.expedition, s.character, s.shelter).result);
  });

  it("출발하면 식량이 저장고에서 빠지고 도착 시각이 정해진다", () => {
    const c = createCharacter("c1", "A", "mechanic", NOW);
    const s = startExpedition(c, at({ chorizo: 2 }), params({ id: "e", durationHours: 4, rations: ["chorizo"] }), NOW);
    expect(s.ok).toBe(true);
    if (!s.ok) return;
    expect(s.shelter.stash).toEqual({ chorizo: 1 });
    expect(s.expedition.endsAt - NOW).toBe(4 * HOUR_MS);
  });

  it("식량이 아닌 물건이나 없는 식량으로는 출발할 수 없다", () => {
    const c = createCharacter("c1", "A", "mechanic", NOW);
    expect(startExpedition(c, at({ scrap: 1 }), params({ id: "e", rations: ["scrap"] }), NOW).ok).toBe(false);
    expect(startExpedition(c, at(), params({ id: "e", rations: ["baguette"] }), NOW).ok).toBe(false);
  });

  it("부상 중에는 출발할 수 없다", () => {
    const c = { ...createCharacter("c1", "A", "medic", NOW), injuredUntil: NOW + HOUR_MS };
    expect(startExpedition(c, at(), params({ id: "e", durationHours: 1 }), NOW).ok).toBe(false);
  });

  it("전문 직업은 자기 분야 물자를 더 많이 얻는다 (1000회 평균)", () => {
    const salvageIds = new Set(["scrap", "parts", "fuel", "cloth"]);
    const total = (job: "medic" | "mechanic") => {
      let sum = 0;
      for (let i = 0; i < 1000; i++) {
        const { r } = go(createCharacter("c", "A", job, NOW), at(), { id: `e${i}`, zoneId: "gendarmerie", durationHours: 1, stance: "stealth" });
        sum += r.result.loot.filter((l) => salvageIds.has(l.itemId)).reduce((a, l) => a + l.qty, 0);
      }
      return sum;
    };
    expect(total("mechanic")).toBeGreaterThan(total("medic") * 1.5);
  });

  it("오래 쉬면 휴식 경험치로 경험치를 더 받는다", () => {
    const fresh = createCharacter("c", "A", "medic", NOW);
    const rested = { ...fresh, lastActiveAt: NOW - 10 * HOUR_MS };
    const a = go(fresh, at(), { id: "same", durationHours: 1 }).r;
    const b = go(rested, at(), { id: "same", durationHours: 1 }).r;
    expect(b.result.xpGained).toBeGreaterThan(a.result.xpGained);
    expect(b.result.restXpUsed).toBeGreaterThan(0);
  });

  it("모든 지역에 전리품과 적이 정의되어 있다", () => {
    for (const z of ZONES) {
      expect(z.loot.length).toBeGreaterThan(0);
      expect(z.enemies.length).toBeGreaterThan(0);
    }
  });

  it("작업대에서 일하는 정비공은 원정을 떠날 수 없다", () => {
    const mech = createCharacter("m", "도윤", "mechanic", NOW);
    const shelter = at({ cloth: 3, scrap: 1 }, { facilities: built("workbench") });
    const job = startCraft(mech, shelter, { kind: "craft", defId: "padded_jacket", targetId: "m" }, mech, { makerAway: false, targetAway: false }, NOW, "j1");
    if (!job.ok) throw new Error(job.reason);
    expect(startExpedition(mech, job.shelter, params({ id: "x" }), NOW).ok).toBe(false);
  });
});

describe("전투", () => {
  it("교전 작전이 은신보다 전투를 더 많이 한다", () => {
    let fight = 0;
    let stealth = 0;
    for (let i = 0; i < 300; i++) {
      const c = createCharacter("c", "A", "medic", NOW);
      fight += go(c, at(), { id: `f${i}`, zoneId: "vineyard", durationHours: 4, stance: "fight" }).r.result.encounters.filter((e) => e.outcome !== "avoided").length;
      stealth += go(c, at(), { id: `f${i}`, zoneId: "vineyard", durationHours: 4, stance: "stealth" }).r.result.encounters.filter((e) => e.outcome !== "avoided").length;
    }
    expect(fight).toBeGreaterThan(stealth * 2);
  });

  it("장비를 갖추면 쓰러지는 일이 크게 줄고, 전투 기록에 장비가 등장한다", () => {
    let downPlain = 0;
    let downGeared = 0;
    let gearMentioned = false;
    for (let i = 0; i < 400; i++) {
      const c = createCharacter("c", "하린", "medic", NOW);
      const p = { id: `g${i}`, zoneId: "gendarmerie", durationHours: 8 as const, stance: "fight" as const };
      if (go(c, at(), p).r.result.injured) downPlain++;
      const g = go(geared(c), at(), p).r.result;
      if (g.injured) downGeared++;
      if (g.encounters.some((e) => e.lines.some((l) => l.text.includes("도윤이 만든")))) gearMentioned = true;
    }
    expect(downGeared).toBeLessThan(downPlain / 3);
    expect(gearMentioned).toBe(true);
  });

  it("쓰러지면 부상 상태로 돌아오고 체력은 0이 되지 않는다", () => {
    let seen = false;
    for (let i = 0; i < 300 && !seen; i++) {
      const c = { ...createCharacter("c", "A", "medic", NOW), hp: 5 };
      const { s, r } = go(c, at(), { id: `x${i}`, zoneId: "gendarmerie", mode: "hunt", durationHours: 8, stance: "fight" });
      if (r.result.injured) {
        seen = true;
        expect(r.character.hp).toBeGreaterThan(0);
        expect(r.character.injuredUntil).toBeGreaterThan(s.expedition.endsAt);
      }
    }
    expect(seen).toBe(true);
  });

  it("싸우면 무기와 방어구가 닳는다", () => {
    let worn = false;
    for (let i = 0; i < 50 && !worn; i++) {
      const { r } = go(geared(createCharacter("c", "A", "medic", NOW)), at(), { id: `w${i}`, zoneId: "gendarmerie", durationHours: 8, stance: "fight" });
      if (r.result.encounters.some((e) => e.outcome === "won")) {
        worn = r.character.equipment.weapon!.durability < maxDurabilityOf(r.character.equipment.weapon!);
      }
    }
    expect(worn).toBe(true);
  });

  it("의무병의 버프 요리를 챙기면 피해가 줄어든다", () => {
    let plain = 0;
    let buffed = 0;
    for (let i = 0; i < 300; i++) {
      const c = geared(createCharacter("c", "A", "mechanic", NOW));
      plain += go(c, at({ baguette: 2 }), { id: `b${i}`, zoneId: "gendarmerie", durationHours: 8, stance: "fight", rations: ["baguette", "baguette"] }).r.result.damageTaken;
      buffed += go(c, at({ wine_braise: 1, game_stew: 1 }), { id: `b${i}`, zoneId: "gendarmerie", durationHours: 8, stance: "fight", rations: ["wine_braise", "game_stew"] }).r.result.damageTaken;
    }
    expect(buffed).toBeLessThan(plain * 0.7);
  });

  it("설계도는 그 지역에서만 찾고, 찾으면 공용으로 알게 된다", () => {
    let found: string | null = null;
    for (let i = 0; i < 200 && !found; i++) {
      const { r } = go(createCharacter("c", "A", "medic", NOW), at(), { id: `bp${i}`, zoneId: "vineyard", durationHours: 4, stance: "stealth" });
      if (r.result.blueprintFound) {
        found = r.result.blueprintFound;
        expect(r.shelter.blueprints).toContain(found);
      }
    }
    expect(found).toBe("pruning_hook");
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

  it("요리는 누가 만들어도 1인분이다", () => {
    const m = cook("medic", at({ baguette: 1, wild_greens: 1 }), ["baguette", "wild_greens"]);
    expect(m.ok && m.stash.pilgrim_soup).toBe(1);
  });

  it("전투용 버프 요리는 의무병만 만들 수 있다", () => {
    for (const r of RECIPES.filter((x) => x.buff && x.buff.type !== "lootBonus")) expect(r.medicOnly).toBe(true);
    expect(cook("mechanic", at({ herb: 1, water: 1 }), ["herb", "water"]).ok).toBe(false);
    expect(cook("medic", at({ herb: 1, water: 1 }), ["herb", "water"]).ok).toBe(true);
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
    const plan = planRecipe(recipe("pilgrim_soup"), "medic", at({ rice: 1, baguette: 3, wild_greens: 1 }));
    expect(plan.ok).toBe(true);
    if (!plan.ok) return;
    expect(plan.ingredients).toContain("baguette");
    expect(plan.ingredients).toContain("wild_greens");
  });

  it("재료가 모자라면 무엇이 모자란지 알려 준다", () => {
    const plan = planRecipe(recipe("pilgrim_soup"), "medic", at({ baguette: 1 }));
    expect(plan.ok).toBe(false);
    if (!plan.ok) expect(plan.missing).toContain("채소");
  });

  it("화덕 요리는 화덕이 없으면 만들 수 없다", () => {
    const stash = { game_meat: 1, wine: 1, salt: 1 };
    expect(planRecipe(recipe("wine_braise"), "medic", at(stash)).ok).toBe(false);
    expect(planRecipe(recipe("wine_braise"), "medic", at(stash, { facilities: built("stove") })).ok).toBe(true);
  });

  it("자동으로 고른 재료로 실제 요리가 된다 (모든 레시피)", () => {
    const rich = { baguette: 3, rice: 3, game_meat: 3, chorizo: 3, jamon: 3, wild_greens: 3, herb: 3, canned_beans: 3, cheese: 3, salt: 3, olive_oil: 3, wine: 3, water: 3 };
    const shelter = at(rich, { facilities: built("stove") });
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
    const shelter = at({ scrap: 3, parts: 1 });
    expect(buildFacility("medic", shelter, "stove", NOW).ok).toBe(false);
    const r = buildFacility("mechanic", shelter, "stove", NOW);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.shelter.facilities.stove).toBeDefined();
    expect(r.shelter.stash).toEqual({});
    expect(buildFacility("mechanic", r.shelter, "stove", NOW).ok).toBe(false);
  });

  it("빗물 정수기는 시간이 지나면 물을 만들고 상한을 넘지 않는다", () => {
    const b = buildFacility("mechanic", at({ scrap: 2, cloth: 2 }), "rain_collector", NOW);
    if (!b.ok) throw new Error(b.reason);
    const after5h = collectProduction(b.shelter, NOW + 5 * HOUR_MS);
    expect(after5h.shelter.stash.water).toBe(2);
    const after30h = collectProduction(after5h.shelter, NOW + 30 * HOUR_MS);
    expect(after30h.shelter.stash.water).toBe(4);
    const drained = { ...after30h.shelter, stash: {} };
    expect(collectProduction(drained, NOW + 31 * HOUR_MS).shelter.stash.water ?? 0).toBe(0);
  });

  it("침대와 의무실이 휴식과 부상 회복을 바꾼다", () => {
    const base = shelterBonuses(at());
    const up = shelterBonuses(at({}, { facilities: built("bed", "infirmary") }));
    expect(up.restXpPerHour).toBe(base.restXpPerHour * 2);
    expect(up.injuryHours).toBeLessThan(base.injuryHours);
  });
});

describe("작업대", () => {
  const mech = createCharacter("m", "도윤", "mechanic", NOW);
  const medic = createCharacter("h", "하린", "medic", NOW);
  const ctx = { makerAway: false, targetAway: false };

  it("제작에는 시간이 걸리고, 끝나면 각인된 장비가 보관대에 놓인다", () => {
    const shelter = at({ cloth: 3, scrap: 1 }, { facilities: built("workbench") });
    expect(startCraft(medic, shelter, { kind: "craft", defId: "padded_jacket", targetId: "h" }, medic, ctx, NOW, "j").ok).toBe(false);
    const s = startCraft(mech, shelter, { kind: "craft", defId: "padded_jacket", targetId: "h" }, medic, ctx, NOW, "j");
    if (!s.ok) throw new Error(s.reason);
    expect(s.shelter.stash).toEqual({});
    expect(finishCraft(s.shelter, "하린", NOW + HOUR_MS)).toBeNull();
    const done = finishCraft(s.shelter, "하린", NOW + 2 * HOUR_MS);
    expect(done).not.toBeNull();
    expect(done!.shelter.rack[0].gear.maker).toBe("도윤");
    expect(done!.note.text).toContain("도윤");
    const worn = equipFromRack(medic, done!.shelter, done!.gear.uid, false);
    expect(worn.ok && worn.character.equipment.armor?.defId).toBe("padded_jacket");
  });

  it("설계도가 없으면 만들 수 없다", () => {
    const shelter = at({ scrap: 9, parts: 9, fuel: 9 }, { facilities: built("workbench") });
    expect(startCraft(mech, shelter, { kind: "craft", defId: "pruning_hook", targetId: "m" }, mech, ctx, NOW, "j").ok).toBe(false);
    expect(startCraft(mech, { ...shelter, blueprints: [...shelter.blueprints, "pruning_hook"] }, { kind: "craft", defId: "pruning_hook", targetId: "m" }, mech, ctx, NOW, "j").ok).toBe(true);
  });

  it("수리하면 내구도가 돌아오고, 강화하면 효과와 내구도가 늘어난다", () => {
    const g = { ...newGear(equipmentById("pipe_spear"), "도윤", "w"), durability: 2 };
    const holder = { ...medic, equipment: { weapon: g } };
    const shelter = at({ scrap: 9, parts: 9 }, { facilities: built("workbench") });
    const rep = startCraft(mech, shelter, { kind: "repair", slot: "weapon", targetId: "h" }, holder, ctx, NOW, "r");
    if (!rep.ok) throw new Error(rep.reason);
    expect(rep.target.equipment.weapon).toBeUndefined(); // 작업대에 맡겼다
    const repaired = finishCraft(rep.shelter, "하린", NOW + HOUR_MS)!;
    expect(repaired.gear.durability).toBe(maxDurabilityOf(g));

    const up = startCraft(mech, shelter, { kind: "upgrade", slot: "weapon", targetId: "h" }, holder, ctx, NOW, "u");
    if (!up.ok) throw new Error(up.reason);
    const upgraded = finishCraft(up.shelter, "하린", NOW + 2 * HOUR_MS)!;
    expect(upgraded.gear.level).toBe(1);
    expect(maxDurabilityOf(upgraded.gear)).toBeGreaterThan(maxDurabilityOf(g));
  });

  it("원정 중인 동료의 장비는 맡을 수 없다", () => {
    const holder = { ...medic, equipment: { weapon: newGear(equipmentById("pipe_spear"), "도윤", "w") } };
    const shelter = at({ scrap: 9, parts: 9 }, { facilities: built("workbench") });
    expect(startCraft(mech, shelter, { kind: "upgrade", slot: "weapon", targetId: "h" }, holder, { makerAway: false, targetAway: true }, NOW, "u").ok).toBe(false);
  });
});

describe("서술", () => {
  it("템플릿 서술은 지역, 인물, 동료 이름을 담는다", () => {
    const c = createCharacter("c1", "하린", "medic", NOW);
    const { r } = go(c, at(), { id: "n1", zoneId: "nive_river", mode: "hunt", durationHours: 1 });
    const text = templateNarration(r.result, c, "도윤");
    expect(text).toContain("하린");
    expect(text).toContain("니브강");
    expect(text).toContain("도윤");
  });

  it("전투가 있었으면 서술에 상대가 나온다", () => {
    for (let i = 0; i < 100; i++) {
      const c = createCharacter("c1", "하린", "medic", NOW);
      const { r } = go(c, at(), { id: `nf${i}`, zoneId: "vineyard", durationHours: 4, stance: "fight" });
      const fought = r.result.encounters.find((e) => e.outcome === "won");
      if (!fought) continue;
      expect(templateNarration(r.result, c, "도윤")).toContain(fought.enemyName);
      return;
    }
    throw new Error("전투가 한 번도 없었다");
  });
});

describe("실시간 원정 기록", () => {
  it("기록은 시간 순서이고 원정 시간 안에 있으며, 수색과 전투가 모두 담긴다", () => {
    for (let i = 0; i < 50; i++) {
      const c = createCharacter("c1", "하린", "medic", NOW);
      const { s, r } = go(c, at(), { id: `tl${i}`, zoneId: "vineyard", durationHours: 4, stance: "fight" });
      const tl = buildTimeline(r.result, s.character, "도윤");
      const D = 4 * HOUR_MS;
      expect(tl[0].kind).toBe("depart");
      for (let j = 1; j < tl.length; j++) expect(tl[j].at).toBeGreaterThanOrEqual(tl[j - 1].at);
      for (const e of tl) expect(e.at).toBeLessThanOrEqual(D);
      for (const enc of r.result.encounters) expect(tl.some((e) => e.text.includes(enc.enemyName))).toBe(true);
      const searches = r.result.steps.filter((st) => st.t === "search").length;
      expect(tl.filter((e) => e.kind === "search").length).toBe(searches);
      expect(buildTimeline(r.result, s.character, "도윤")).toEqual(tl);
    }
  });

  it("평소에는 느리고(최대 7분), 전투 직전 10분은 전조가 빨라진다", () => {
    const M = 60 * 1000;
    let omens = 0;
    let fights = 0;
    for (let i = 0; i < 40; i++) {
      const c = createCharacter("c1", "하린", "medic", NOW);
      const { s, r } = go(c, at(), { id: `pace${i}`, zoneId: "vineyard", durationHours: 4, stance: "fight" });
      if (r.result.injured) continue;
      const tl = buildTimeline(r.result, s.character, "도윤");
      const gaps = tl.slice(1).map((e, j) => e.at - tl[j].at);
      expect(Math.max(...gaps)).toBeLessThanOrEqual(7 * M);
      const starts = tl.filter((e, j) => e.kind === "combat" && tl[j - 1]?.kind !== "combat").map((e) => e.at);
      fights += starts.length;
      for (const f of starts) omens += tl.filter((e) => e.kind === "omen" && e.at < f && f - e.at <= 10 * M).length;
    }
    expect(fights).toBeGreaterThan(0);
    expect(omens / fights).toBeGreaterThanOrEqual(3);
  });

  it("지금 시각까지 지난 줄만 공개된다", () => {
    const c = createCharacter("c1", "하린", "medic", NOW);
    const { s, r } = go(c, at(), { id: "reveal", zoneId: "old_town", durationHours: 2 });
    const tl = buildTimeline(r.result, s.character);
    expect(revealedTimeline(tl, NOW, NOW)).toHaveLength(1); // 출발 줄만
    expect(revealedTimeline(tl, NOW, NOW + HOUR_MS).length).toBeLessThan(tl.length);
    expect(revealedTimeline(tl, NOW, NOW + 2 * HOUR_MS)).toHaveLength(tl.length);
  });
});

describe("조사", () => {
  it("받침에 맞는 조사를 붙인다", async () => {
    const { josa } = await import("@game");
    expect(josa("나", "은/는")).toBe("나는");
    expect(josa("니브강 둑", "으로/로")).toBe("니브강 둑으로");
    expect(josa("성벽 안 구시가지", "으로/로")).toBe("성벽 안 구시가지로");
    expect(josa("하몽 샌드위치", "을/를")).toBe("하몽 샌드위치를");
    expect(josa("물", "으로/로")).toBe("물로");
    expect(josa("창+1", "을/를")).toBe("창+1을");
    expect(josa("창+2", "을/를")).toBe("창+2를");
  });
});
