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
  /** 착용 장비: 칸 → 장비 한 점 (만든 사람, 강화 단계, 내구도가 있다) */
  equipment: Partial<Record<EquipSlot, GearInstance>>;
}

export type EquipSlot = "weapon" | "armor" | "bag" | "tool";

export interface GearEffects {
  /** 공격할 때 더하는 피해 */
  attack?: number;
  /** 맞을 때 막아 내는 피해 */
  defense?: number;
  /** 공격을 피할 확률 */
  dodge?: number;
  /** 수색마다 물건을 하나 더 얻을 확률 */
  lootBonus?: number;
  /** 숨겨진 물자 발견 확률 증가 */
  cacheBonus?: number;
  /** 사냥 원정에서 고기 추가 획득량 */
  huntBonus?: number;
}

export interface EquipmentDef {
  id: string;
  name: string;
  slot: EquipSlot;
  /** 재료 id → 수량 */
  cost: Record<string, number>;
  /** 수리할 때 드는 재료 */
  repairCost: Record<string, number>;
  effects: GearEffects;
  maxDurability: number;
  /** 설계도를 찾을 수 있는 지역. 없으면 처음부터 알고 있다 */
  blueprintZone?: string;
  description: string;
}

/** 실제로 만들어진 장비 한 점 */
export interface GearInstance {
  uid: string;
  defId: string;
  /** 강화 단계 0~2 */
  level: number;
  durability: number;
  /** 만든 사람 이름 (각인) */
  maker: string;
}

export type CraftKind = "craft" | "repair" | "upgrade";

/** 작업대에서 진행 중인 일. 작업대는 한 번에 한 가지 일만 한다 */
export interface CraftJob {
  id: string;
  kind: CraftKind;
  defId: string;
  /** 받을 사람 캐릭터 id */
  targetId: string;
  /** 만드는 정비공 캐릭터 id */
  makerId: string;
  makerName: string;
  startedAt: number;
  endsAt: number;
  /** 수리·강화 중인 장비 (작업대에 올려 둔 동안은 착용할 수 없다) */
  gear?: GearInstance;
}

/** 작업대 옆 보관대: 완성된 장비가 주인을 기다린다 */
export interface RackItem {
  gear: GearInstance;
  forId: string;
}

/** 제작·수리·강화가 끝나면 두 사람의 일지에 남는 기록 */
export interface CraftNote {
  id: string;
  at: number;
  kind: CraftKind;
  makerId: string;
  targetId: string;
  title: string;
  text: string;
}

export type FacilityId = "stove" | "rain_collector" | "garden" | "bed" | "workbench" | "infirmary";

export interface FacilityDef {
  id: FacilityId;
  name: string;
  cost: Record<string, number>;
  /** 지을 수 있는 직업. "any"는 둘 다 */
  builder: Job | "any";
  description: string;
  /** 시간이 지나면 저장고에 쌓이는 생산물 */
  produces?: { itemId: string; everyHours: number; cap: number };
}

export interface FacilityState {
  builtAt: number;
  /** 생산물을 마지막으로 거둔 시각 */
  lastCollectedAt: number;
}

/** 두 사람이 함께 쓰는 은신처: 공용 저장고, 시설, 작업대 */
export interface Shelter {
  stash: Inventory;
  facilities: Partial<Record<FacilityId, FacilityState>>;
  /** 알고 있는 장비 설계도 (두 사람 공유) */
  blueprints: string[];
  workbench: CraftJob | null;
  rack: RackItem[];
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
  /** 이 지역에서 마주치는 적 */
  enemies: { enemyId: string; weight: number }[];
}

export interface EnemyDef {
  id: string;
  name: string;
  kind: "infected" | "beast" | "unknown";
  hp: number;
  attack: [number, number];
  /** 공격 묘사 (예: "물어뜯었다") */
  verb: string;
  xp: number;
  /** 쓰러뜨리면 얻는 것 */
  drops: { itemId: string; qty: number; chance: number }[];
}

/** 작전: 출발 전에 정하는 전투 방침 */
export type Stance = "fight" | "careful" | "stealth";

export interface CombatLine {
  kind: "attack" | "miss" | "hurt" | "block" | "dodge" | "eat" | "win" | "flee" | "sneak" | "down" | "broken" | "drop";
  text: string;
}

export interface Encounter {
  enemyId: string;
  enemyName: string;
  outcome: "won" | "fled" | "avoided" | "down";
  lines: CombatLine[];
  /** 동료가 만든 장비가 이 싸움에서 제 몫을 했는가 (서술용) */
  partnerGear: string | null;
}

export type ExpeditionMode = "explore" | "hunt";

export const DURATIONS_HOURS = [1, 2, 4, 8] as const;
export type DurationHours = (typeof DURATIONS_HOURS)[number];

export interface Expedition {
  id: string;
  characterId: string;
  zoneId: string;
  mode: ExpeditionMode;
  stance: Stance;
  durationHours: DurationHours;
  /** 출발 시 공용 저장고에서 꺼내 간 식량 아이템 id 목록 */
  rations: string[];
  startedAt: number;
  endsAt: number;
  status: "active" | "resolved";
}

export type BuffType = "lootBonus" | "attack" | "defense" | "dodge";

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
  /** 이 시설이 있어야 만들 수 있다 */
  needsFacility?: FacilityId;
  heal: number;
  buff?: { type: BuffType; value: number };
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
  stance: Stance;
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
  /** 서술에 쓸 사건 태그 (예: "found_cache", "found_blueprint") */
  beats: string[];
  encounters: Encounter[];
  /** 이번 원정에서 찾은 설계도 (장비 id) */
  blueprintFound: string | null;
  /** 원정 중 먹은 식량 */
  eaten: string[];
  /** 원정 중 일어난 일의 순서 (실시간 원정 기록을 만들 때 쓴다) */
  steps: ExpeditionStep[];
}

export type ExpeditionStep =
  | { t: "search"; roll: number; itemId: string; qty: number; hunted: boolean; specialty: boolean }
  | { t: "fight"; roll: number; encounter: number }
  | { t: "cache"; itemId: string; qty: number }
  | { t: "blueprint"; id: string };

/** 실시간 원정 기록 한 줄. at은 출발 시각부터의 경과(ms) */
export interface TimelineEntry {
  at: number;
  kind: "depart" | "travel" | "omen" | "search" | "combat" | "find" | "return" | "down";
  /** 전투 줄이면 세부 종류 (공격, 피격, 막음 등). 화면 색 구분용 */
  combat?: CombatLine["kind"];
  text: string;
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
  /** 원정 중 실시간으로 공개됐던 기록 전체 */
  timeline?: TimelineEntry[];
}
