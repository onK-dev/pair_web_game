// 챕터 1(생장피에드포르) 콘텐츠: 아이템, 지역, 레시피.
// 수치는 1단계 테스트용 초안이다. 2주 플레이 후 조정한다.

import type { EquipmentDef, FacilityDef, FacilityId, ItemDef, RecipeDef, ZoneDef } from "./types.ts";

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
  herb_tea: { id: "herb_tea", name: "약초 차", category: "dish", description: "쓰지만 몸이 덜 상하게 해 준다.", ration: true },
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
  {
    id: "game_stew", dishId: "game_stew", name: "사냥감 스튜",
    requires: ["meat", "veg", "seasoning"], medicOnly: false, needsFacility: "stove", heal: 35,
    buff: { type: "lootBonus", value: 0.2 },
    description: "육류 + 채소 + 조미료. 큰 회복, 원정 획득량 증가. 화덕 필요.",
  },
  {
    id: "herb_tea", dishId: "herb_tea", name: "약초 차",
    requires: ["herb", "water"], medicOnly: true, heal: 10,
    buff: { type: "damageReduction", value: 0.3 },
    description: "약초 + 물. 원정 중 받는 피해 감소. 의무병 전용.",
  },
  {
    id: "wine_braise", dishId: "wine_braise", name: "와인 졸임",
    requires: ["meat", "seasoning"], requiresItems: ["wine"], medicOnly: true, needsFacility: "stove", heal: 50,
    description: "육류 + 와인. 아주 큰 회복. 의무병 전용, 화덕 필요.",
  },
];

/** 의무병은 같은 재료로 요리를 이만큼 만든다 (다른 직업은 1인분) */
export const MEDIC_SERVINGS = 2;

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
  },
];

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

/** 작업대에서 정비공이 만드는 장비. 만든 장비는 나나 동료에게 바로 착용시킨다 */
export const EQUIPMENT: EquipmentDef[] = [
  {
    id: "pipe_spear", name: "쇠파이프 창", slot: "weapon",
    cost: { scrap: 3, parts: 1 },
    effects: { damageReduction: 0.15, huntBonus: 1 },
    description: "피해 15% 감소, 사냥할 때 고기를 더 얻는다.",
  },
  {
    id: "padded_jacket", name: "덧댄 재킷", slot: "armor",
    cost: { cloth: 3, scrap: 1 },
    effects: { damageReduction: 0.2 },
    description: "피해 20% 감소.",
  },
  {
    id: "mended_pack", name: "수선한 배낭", slot: "bag",
    cost: { cloth: 2, parts: 1 },
    effects: { lootBonus: 0.25 },
    description: "수색할 때마다 25% 확률로 하나 더 챙긴다.",
  },
  {
    id: "flashlight", name: "손전등", slot: "tool",
    cost: { parts: 2, fuel: 1 },
    effects: { cacheBonus: 0.15 },
    description: "숨겨진 물자를 찾을 확률이 높아진다.",
  },
];

export function equipmentById(id: string): EquipmentDef {
  const e = EQUIPMENT.find((x) => x.id === id);
  if (!e) throw new Error(`알 수 없는 장비: ${id}`);
  return e;
}

export const SLOT_LABEL = { weapon: "무기", armor: "옷", bag: "가방", tool: "도구" } as const;
