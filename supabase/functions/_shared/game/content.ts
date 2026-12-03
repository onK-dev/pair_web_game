// 챕터 1(생장피에드포르) 콘텐츠: 아이템, 지역, 레시피.
// 수치는 1단계 테스트용 초안이다. 2주 플레이 후 조정한다.

import type { EnemyDef, EquipmentDef, FacilityDef, FacilityId, ItemDef, RecipeDef, Stance, ZoneDef } from "./types.ts";

export const ITEMS: Record<string, ItemDef> = {
  // 곡물
  baguette: { id: "baguette", name: "딱딱한 바게트", category: "grain", description: "돌처럼 굳었지만 물에 적시면 먹을 만하다.", ration: true },
  rice: { id: "rice", name: "쌀 한 봉지", category: "grain", description: "순례자 숙소 찬장에서 나온 쌀." },
  // 육류
  game_meat: { id: "game_meat", name: "사냥감 고기", category: "meat", description: "산토끼나 멧돼지에서 얻은 고기." },
  chorizo: { id: "chorizo", name: "초리소", category: "meat", description: "매콤한 훈제 소시지. 오래 간다.", ration: true },
  jamon: { id: "jamon", name: "하몽 조각", category: "meat", description: "저장고 천장에 매달려 있던 햄." },
  // 채소·약초
  wild_greens: { id: "wild_greens", name: "들나물", category: "veg", description: "포도밭 고랑에서 뜯은 쌉싸름한 잎." },
  herb: { id: "herb", name: "약초", category: "herb", description: "열을 내리는 데 쓰는 풀. 의무병이 잘 알아본다." },
  // 기타 식재료
  canned_beans: { id: "canned_beans", name: "콩 통조림", category: "canned", description: "찌그러졌지만 멀쩡하다.", ration: true },
  cheese: { id: "cheese", name: "양젖 치즈", category: "dairy", description: "피레네 산자락의 단단한 치즈.", ration: true },
  salt: { id: "salt", name: "소금", category: "seasoning", description: "모든 요리의 시작." },
  olive_oil: { id: "olive_oil", name: "올리브유", category: "seasoning", description: "반쯤 남은 병." },
  wine: { id: "wine", name: "와인 한 병", category: "seasoning", description: "와이너리 저장고의 붉은 와인." },
  water: { id: "water", name: "깨끗한 물", category: "water", description: "끓여서 식힌 물." },
  // 재료
  scrap: { id: "scrap", name: "고철", category: "material", description: "녹슨 철판과 파이프." },
  parts: { id: "parts", name: "기계 부품", category: "material", description: "나사, 베어링, 작은 모터." },
  fuel: { id: "fuel", name: "연료", category: "material", description: "반쯤 찬 휘발유 통." },
  cloth: { id: "cloth", name: "천 조각", category: "material", description: "붕대나 가방 수선에 쓴다." },
  medicine: { id: "medicine", name: "의약품", category: "material", description: "유통기한이 지난 진통제와 소독약." },
  // 완성 요리
  pilgrim_soup: { id: "pilgrim_soup", name: "순례자 수프", category: "dish", description: "곡물과 채소를 끓인 소박한 수프.", ration: true },
  jamon_sandwich: { id: "jamon_sandwich", name: "하몽 샌드위치", category: "dish", description: "빵 사이에 고기를 끼운 원정 도시락.", ration: true },
  game_stew: { id: "game_stew", name: "사냥감 스튜", category: "dish", description: "고기와 채소를 오래 끓인 스튜.", ration: true },
  herb_tea: { id: "herb_tea", name: "약초 차", category: "dish", description: "쓰지만 정신이 또렷해진다.", ration: true },
  wine_braise: { id: "wine_braise", name: "와인 졸임", category: "dish", description: "와인에 고기를 졸인 저장고 특식.", ration: true },
};

export const RECIPES: RecipeDef[] = [
  {
    id: "pilgrim_soup", dishId: "pilgrim_soup", name: "순례자 수프",
    requires: ["grain", "veg"], medicOnly: false, heal: 20,
    description: "곡물 + 채소. 기본 회복.",
  },
  {
    id: "jamon_sandwich", dishId: "jamon_sandwich", name: "하몽 샌드위치",
    requires: ["grain", "meat"], medicOnly: false, heal: 15,
    buff: { type: "lootBonus", value: 0.1 },
    description: "곡물 + 육류. 가벼운 회복, 원정 획득량 소폭 증가.",
  },
  // 아래는 전투용 버프 요리: 의무병만 만들 수 있다
  {
    id: "herb_tea", dishId: "herb_tea", name: "약초 차",
    requires: ["herb", "water"], medicOnly: true, heal: 10,
    buff: { type: "dodge", value: 0.12 },
    description: "약초 + 물. 감각이 또렷해져 공격을 잘 피한다.",
  },
  {
    id: "game_stew", dishId: "game_stew", name: "사냥감 스튜",
    requires: ["meat", "veg", "seasoning"], medicOnly: true, needsFacility: "stove", heal: 35,
    buff: { type: "attack", value: 3 },
    description: "육류 + 채소 + 조미료. 힘이 붙어 공격이 세진다. 화덕 필요.",
  },
  {
    id: "wine_braise", dishId: "wine_braise", name: "와인 졸임",
    requires: ["meat", "seasoning"], requiresItems: ["wine"], medicOnly: true, needsFacility: "stove", heal: 40,
    buff: { type: "defense", value: 2 },
    description: "육류 + 와인. 몸이 데워져 덜 다친다. 화덕 필요.",
  },
];

export const ZONES: ZoneDef[] = [
  {
    id: "old_town", name: "성벽 안 구시가지", chapter: 1, risk: 1,
    description: "분홍빛 사암 집들이 늘어선 골목. 감염자는 적지만 쓸 만한 건 거의 털렸다.",
    loot: [
      { itemId: "baguette", weight: 3, min: 1, max: 2, tag: "forage" },
      { itemId: "canned_beans", weight: 3, min: 1, max: 2, tag: "common" },
      { itemId: "cloth", weight: 3, min: 1, max: 2, tag: "salvage" },
      { itemId: "scrap", weight: 3, min: 1, max: 3, tag: "salvage" },
      { itemId: "salt", weight: 2, min: 1, max: 1, tag: "forage" },
    ],
    enemies: [{ enemyId: "walker", weight: 4 }, { enemyId: "stray_dog", weight: 2 }, { enemyId: "horde", weight: 1 }],
  },
  {
    id: "pilgrim_street", name: "순례자 숙소 거리", chapter: 1, risk: 1,
    description: "가리비 표식이 붙은 알베르게들. 순례자들이 남기고 간 배낭이 굴러다닌다.",
    loot: [
      { itemId: "rice", weight: 2, min: 1, max: 2, tag: "forage" },
      { itemId: "water", weight: 3, min: 1, max: 2, tag: "common" },
      { itemId: "medicine", weight: 2, min: 1, max: 1, tag: "forage" },
      { itemId: "cheese", weight: 2, min: 1, max: 1, tag: "forage" },
      { itemId: "parts", weight: 2, min: 1, max: 1, tag: "salvage" },
      { itemId: "olive_oil", weight: 2, min: 1, max: 1, tag: "forage" },
    ],
    enemies: [{ enemyId: "walker", weight: 4 }, { enemyId: "stray_dog", weight: 3 }],
  },
  {
    id: "vineyard", name: "외곽 포도밭", chapter: 1, risk: 2,
    description: "말라 버린 포도 넝쿨 사이로 짐승과 감염자가 함께 돌아다닌다.",
    loot: [
      { itemId: "wine", weight: 2, min: 1, max: 1, tag: "forage" },
      { itemId: "wild_greens", weight: 3, min: 1, max: 3, tag: "forage" },
      { itemId: "herb", weight: 3, min: 1, max: 2, tag: "forage" },
      { itemId: "game_meat", weight: 2, min: 1, max: 2, tag: "hunt" },
      { itemId: "fuel", weight: 1, min: 1, max: 1, tag: "salvage" },
    ],
    enemies: [{ enemyId: "dog_pack", weight: 3 }, { enemyId: "boar", weight: 3 }, { enemyId: "walker", weight: 2 }],
  },
  {
    id: "nive_river", name: "니브강 둑", chapter: 1, risk: 2,
    description: "옛 다리 아래로 강물이 흐른다. 물은 많지만 무엇이 물가로 내려오는지 모른다.",
    loot: [
      { itemId: "water", weight: 4, min: 1, max: 3, tag: "common" },
      { itemId: "game_meat", weight: 3, min: 1, max: 2, tag: "hunt" },
      { itemId: "herb", weight: 2, min: 1, max: 2, tag: "forage" },
      { itemId: "parts", weight: 2, min: 1, max: 2, tag: "salvage" },
      { itemId: "jamon", weight: 1, min: 1, max: 1, tag: "forage" },
    ],
    enemies: [{ enemyId: "boar", weight: 2 }, { enemyId: "river_thing", weight: 2 }, { enemyId: "walker", weight: 2 }],
  },
  {
    id: "gendarmerie", name: "버려진 헌병대 초소", chapter: 1, risk: 3,
    description: "국경 쪽 언덕의 초소. 물자는 많지만 그만큼 위험하다.",
    loot: [
      { itemId: "parts", weight: 3, min: 1, max: 3, tag: "salvage" },
      { itemId: "fuel", weight: 3, min: 1, max: 2, tag: "salvage" },
      { itemId: "medicine", weight: 3, min: 1, max: 2, tag: "forage" },
      { itemId: "scrap", weight: 2, min: 2, max: 4, tag: "salvage" },
      { itemId: "chorizo", weight: 2, min: 1, max: 2, tag: "forage" },
    ],
    enemies: [{ enemyId: "helmeted", weight: 3 }, { enemyId: "horde", weight: 3 }, { enemyId: "dog_pack", weight: 1 }],
  },
];

/** 챕터 1의 적. 실존 집단이 아니라 감염자와 변이 짐승만 적으로 둔다 */
export const ENEMIES: EnemyDef[] = [
  { id: "walker", name: "배회하는 감염자", kind: "infected", hp: 14, attack: [3, 6], verb: "팔을 휘둘렀다", xp: 6,
    drops: [{ itemId: "cloth", qty: 1, chance: 0.4 }] },
  { id: "stray_dog", name: "굶주린 들개", kind: "beast", hp: 12, attack: [3, 7], verb: "물어뜯었다", xp: 6, drops: [] },
  { id: "horde", name: "감염자 무리", kind: "infected", hp: 28, attack: [4, 8], verb: "한꺼번에 덮쳐 왔다", xp: 12,
    drops: [{ itemId: "medicine", qty: 1, chance: 0.3 }, { itemId: "scrap", qty: 2, chance: 0.5 }] },
  { id: "dog_pack", name: "들개 떼", kind: "beast", hp: 22, attack: [4, 9], verb: "사방에서 달려들었다", xp: 10, drops: [] },
  { id: "boar", name: "변이 멧돼지", kind: "beast", hp: 30, attack: [6, 10], verb: "엄니로 들이받았다", xp: 14,
    drops: [{ itemId: "game_meat", qty: 2, chance: 1 }] },
  { id: "river_thing", name: "물가의 무언가", kind: "unknown", hp: 26, attack: [5, 10], verb: "물속에서 끌어당겼다", xp: 14,
    drops: [{ itemId: "parts", qty: 1, chance: 0.5 }] },
  { id: "helmeted", name: "철모를 쓴 감염자", kind: "infected", hp: 34, attack: [6, 11], verb: "곤봉을 내리쳤다", xp: 18,
    drops: [{ itemId: "parts", qty: 1, chance: 0.6 }, { itemId: "medicine", qty: 1, chance: 0.5 }] },
];

export function enemyById(id: string): EnemyDef {
  const e = ENEMIES.find((x) => x.id === id);
  if (!e) throw new Error(`알 수 없는 적: ${id}`);
  return e;
}

export const STANCE_LABEL: Record<Stance, string> = { fight: "교전", careful: "신중", stealth: "은신" };
export const STANCE_HELP: Record<Stance, string> = {
  fight: "적을 찾아 싸운다. 전투가 잦고 끝까지 버티지만, 전리품과 경험치를 더 얻는다.",
  careful: "싸움은 피하지 않되, 체력이 절반 밑으로 떨어지면 물러선다.",
  stealth: "적을 피해 숨어 다닌다. 거의 다치지 않지만 수색을 덜 한다.",
};

export function zoneById(id: string): ZoneDef {
  const zone = ZONES.find((z) => z.id === id);
  if (!zone) throw new Error(`알 수 없는 지역: ${id}`);
  return zone;
}

export function itemById(id: string): ItemDef {
  const item = ITEMS[id];
  if (!item) throw new Error(`알 수 없는 아이템: ${id}`);
  return item;
}

export const JOB_LABEL: Record<"medic" | "mechanic", string> = {
  medic: "의무병 겸 요리사",
  mechanic: "정비공 겸 수색자",
};

/** 직업별 전문 획득 태그. 해당 태그 아이템은 두 배로 얻는다 */
export const JOB_SPECIALTY: Record<"medic" | "mechanic", "forage" | "salvage"> = {
  medic: "forage",
  mechanic: "salvage",
};

/** 은신처 시설. 정비공이 재료로 짓고, 두 사람이 함께 혜택을 받는다 */
export const FACILITIES: FacilityDef[] = [
  {
    id: "stove", name: "화덕", builder: "mechanic",
    cost: { scrap: 3, parts: 1 },
    description: "사냥감 스튜, 와인 졸임 같은 고급 요리를 할 수 있다.",
  },
  {
    id: "rain_collector", name: "빗물 정수기", builder: "mechanic",
    cost: { scrap: 2, cloth: 2 },
    description: "2시간마다 깨끗한 물이 1개씩 고인다 (최대 4개).",
    produces: { itemId: "water", everyHours: 2, cap: 4 },
  },
  {
    id: "workbench", name: "작업대", builder: "mechanic",
    cost: { scrap: 4, parts: 2 },
    description: "두 사람이 쓸 무기, 재킷, 배낭, 손전등을 만들 수 있다.",
  },
  {
    id: "bed", name: "제대로 된 침대", builder: "mechanic",
    cost: { cloth: 3, scrap: 2 },
    description: "쉬는 동안 휴식 보너스가 두 배로 빨리 쌓이고, 상한도 늘어난다.",
  },
  {
    id: "garden", name: "지하 텃밭", builder: "any",
    cost: { scrap: 1, cloth: 1, water: 2 },
    description: "3시간마다 들나물이 1개씩 자란다 (최대 3개).",
    produces: { itemId: "wild_greens", everyHours: 3, cap: 3 },
  },
  {
    id: "infirmary", name: "의무실", builder: "medic",
    cost: { cloth: 2, parts: 1, medicine: 1 },
    description: "쓰러졌을 때 부상 기간이 4시간에서 2시간으로 줄어든다.",
  },
];

export function facilityById(id: FacilityId): FacilityDef {
  const f = FACILITIES.find((x) => x.id === id);
  if (!f) throw new Error(`알 수 없는 시설: ${id}`);
  return f;
}

/** 작업대에서 정비공이 만드는 장비. 설계도가 있어야 만들 수 있다 */
export const EQUIPMENT: EquipmentDef[] = [
  {
    id: "pipe_spear", name: "쇠파이프 창", slot: "weapon",
    cost: { scrap: 3, parts: 1 }, repairCost: { scrap: 1 }, maxDurability: 12,
    effects: { attack: 3, huntBonus: 1 },
    description: "공격 +3, 사냥할 때 고기를 더 얻는다.",
  },
  {
    id: "padded_jacket", name: "덧댄 재킷", slot: "armor",
    cost: { cloth: 3, scrap: 1 }, repairCost: { cloth: 1 }, maxDurability: 12,
    effects: { defense: 2 },
    description: "맞을 때마다 피해를 2 막는다.",
  },
  {
    id: "mended_pack", name: "수선한 배낭", slot: "bag", blueprintZone: "old_town",
    cost: { cloth: 2, parts: 1 }, repairCost: { cloth: 1 }, maxDurability: 10,
    effects: { lootBonus: 0.25 },
    description: "수색할 때마다 25% 확률로 하나 더 챙긴다.",
  },
  {
    id: "flashlight", name: "손전등", slot: "tool", blueprintZone: "pilgrim_street",
    cost: { parts: 2, fuel: 1 }, repairCost: { parts: 1 }, maxDurability: 10,
    effects: { cacheBonus: 0.15, dodge: 0.05 },
    description: "숨겨진 물자를 더 잘 찾고, 매복을 먼저 알아챈다.",
  },
  {
    id: "pruning_hook", name: "포도 전정낫", slot: "weapon", blueprintZone: "vineyard",
    cost: { scrap: 2, parts: 2, fuel: 1 }, repairCost: { parts: 1 }, maxDurability: 14,
    effects: { attack: 5 },
    description: "포도나무를 치던 낫을 벼렸다. 공격 +5.",
  },
  {
    id: "fishing_net", name: "강 그물", slot: "tool", blueprintZone: "nive_river",
    cost: { cloth: 2, scrap: 1 }, repairCost: { cloth: 1 }, maxDurability: 10,
    effects: { huntBonus: 2 },
    description: "사냥할 때 고기를 훨씬 많이 얻는다.",
  },
  {
    id: "riot_vest", name: "방호 조끼", slot: "armor", blueprintZone: "gendarmerie",
    cost: { cloth: 2, scrap: 3, parts: 2 }, repairCost: { scrap: 1, cloth: 1 }, maxDurability: 16,
    effects: { defense: 4 },
    description: "초소에 남은 조끼를 덧대어 고쳤다. 맞을 때마다 피해를 4 막는다.",
  },
];

/** 처음부터 알고 있는 설계도 */
export const STARTING_BLUEPRINTS = EQUIPMENT.filter((e) => !e.blueprintZone).map((e) => e.id);

export function equipmentById(id: string): EquipmentDef {
  const e = EQUIPMENT.find((x) => x.id === id);
  if (!e) throw new Error(`알 수 없는 장비: ${id}`);
  return e;
}

export const SLOT_LABEL = { weapon: "무기", armor: "옷", bag: "가방", tool: "도구" } as const;
