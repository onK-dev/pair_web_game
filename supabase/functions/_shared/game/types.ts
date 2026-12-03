// 게임 규칙의 공용 타입. 브라우저(데모)와 서버(Supabase Edge Function)가 함께 쓴다.
// Deno 호환을 위해 import 경로에 .ts 확장자를 붙인다.

export type Job = "medic" | "mechanic";

export type ItemCategory =
  | "grain"
  | "meat"
  | "veg"
  | "herb"
  | "canned"
  | "dairy"
  | "seasoning"
  | "water"
  | "material"
  | "dish";

export interface ItemDef {
  id: string;
  name: string;
  category: ItemCategory;
  description: string;
  /** 원정 식량으로 쓸 수 있는가 */
  ration?: boolean;
}

export type StatKey = "vitality" | "strength" | "agility" | "senses";

export type Stats = Record<StatKey, number>;

export interface Character {
  id: string;
  name: string;
  job: Job;
  level: number;
  xp: number;
  hp: number;
  maxHp: number;
  stats: Stats;
  /** 부상 상태가 풀리는 시각(ms). 없으면 부상 아님 */
  injuredUntil: number | null;
  /** 휴식 보너스로 남은 경험치 풀. 원정에서 얻는 경험치를 이만큼 두 배로 쳐 준다 */
  restXp: number;
  /** 마지막 원정이 끝난 시각(ms). 휴식 보너스 계산용 */
  lastActiveAt: number;
}

/** 아이템 id → 수량 */
export type Inventory = Record<string, number>;

export type LootTag = "salvage" | "forage" | "hunt" | "common";

export interface LootEntry {
  itemId: string;
  weight: number;
  min: number;
  max: number;
  tag: LootTag;
}

export interface ZoneDef {
  id: string;
  name: string;
  chapter: number;
  /** 1(낮음)~3(높음) */
  risk: 1 | 2 | 3;
  description: string;
  loot: LootEntry[];
}

export type ExpeditionMode = "explore" | "hunt";

export const DURATIONS_HOURS = [1, 2, 4, 8] as const;
export type DurationHours = (typeof DURATIONS_HOURS)[number];

export interface Expedition {
  id: string;
  characterId: string;
  zoneId: string;
  mode: ExpeditionMode;
  durationHours: DurationHours;
  /** 출발 시 가방에서 빠져나간 식량 아이템 id 목록 */
  rations: string[];
  startedAt: number;
  endsAt: number;
  status: "active" | "resolved";
}

export type BuffType = "heal" | "lootBonus" | "damageReduction";

export interface RecipeDef {
  id: string;
  /** 완성 요리의 아이템 id */
  dishId: string;
  name: string;
  /** 필요한 재료 범주(중복 허용, 순서 무관) */
  requires: ItemCategory[];
  /** 범주 대신 특정 아이템이 꼭 들어가야 할 때 */
  requiresItems?: string[];
  medicOnly: boolean;
  heal: number;
  buff?: { type: Exclude<BuffType, "heal">; value: number };
  description: string;
}

export interface LootLine {
  itemId: string;
  qty: number;
}

/** 서버(또는 데모)가 계산한 원정 결과. LLM은 이 값을 바꾸지 않고 서술만 한다. */
export interface ExpeditionResult {
  expeditionId: string;
  characterId: string;
  zoneId: string;
  mode: ExpeditionMode;
  durationHours: DurationHours;
  loot: LootLine[];
  damageTaken: number;
  hpAfter: number;
  injured: boolean;
  xpGained: number;
  restXpUsed: number;
  leveledUpTo: number | null;
  /** 식량이 모자랐는가 */
  hungry: boolean;
  /** 서술에 쓸 사건 태그 (예: "found_cache", "close_call") */
  beats: string[];
}

export interface Report {
  id: string;
  expeditionId: string;
  characterId: string;
  createdAt: number;
  result: ExpeditionResult;
  narration: string;
  /** "llm" 또는 "template"(LLM을 쓸 수 없을 때의 대체 서술) */
  narrator: "llm" | "template";
}
