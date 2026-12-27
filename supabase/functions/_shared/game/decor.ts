// 은신처 꾸미기: 양초로 물건을 들이고, 정해진 자리에 놓는다. 새 물건은 DECOR에 한 줄 더하고
// src/pixel/sprites.ts에 같은 id의 그림을 넣으면 된다.

export type SlotKind = "wall" | "floor";

export interface DecorDef { id: string; name: string; slot: SlotKind; candles: number; description: string }

export const DECOR: DecorDef[] = [
  { id: "lantern", name: "벽걸이 등", slot: "wall", candles: 1, description: "기름 냄새가 조금 난다." },
  { id: "map", name: "순례길 지도", slot: "wall", candles: 2, description: "산티아고까지 남은 길." },
  { id: "shell", name: "가리비 표지", slot: "wall", candles: 2, description: "순례자의 표식." },
  { id: "barrel", name: "와인통", slot: "floor", candles: 1, description: "비었지만 앉기에 좋다." },
  { id: "books", name: "책 더미", slot: "floor", candles: 2, description: "젖었다 마른 책들." },
  { id: "plant", name: "올리브 화분", slot: "floor", candles: 3, description: "아직 살아 있다." },
  { id: "radio", name: "낡은 라디오", slot: "floor", candles: 4, description: "가끔 잡음 사이로 목소리가 들린다." },
];

export const SLOTS: { id: string; kind: SlotKind; x: number; y: number }[] = [
  { id: "w1", kind: "wall", x: 34, y: 12 }, { id: "w2", kind: "wall", x: 80, y: 12 }, { id: "w3", kind: "wall", x: 126, y: 12 },
  { id: "f1", kind: "floor", x: 6, y: 90 }, { id: "f2", kind: "floor", x: 44, y: 94 }, { id: "f3", kind: "floor", x: 116, y: 94 }, { id: "f4", kind: "floor", x: 154, y: 90 },
];

export interface DecorState { owned: string[]; placed: Record<string, string> }

export const emptyDecor = (): DecorState => ({ owned: [], placed: {} });

export function decorById(id: string): DecorDef {
  const d = DECOR.find((x) => x.id === id);
  if (!d) throw new Error(`알 수 없는 장식: ${id}`);
  return d;
}

export type DecorOutcome = { ok: true; decor: DecorState; candles: number } | { ok: false; reason: string };

export function buyDecor(decor: DecorState, candles: number, id: string): DecorOutcome {
  const def = decorById(id);
  if (decor.owned.includes(id)) return { ok: false, reason: "이미 가지고 있다." };
  if (candles < def.candles) return { ok: false, reason: `양초가 ${def.candles - candles}개 모자라다.` };
  return { ok: true, decor: { ...decor, owned: [...decor.owned, id] }, candles: candles - def.candles };
}

/** 자리에 놓는다. 다른 자리에 있던 물건은 옮겨지고, 그 자리에 있던 물건은 치워진다 */
export function placeDecor(decor: DecorState, slotId: string, id: string): DecorState | null {
  const slot = SLOTS.find((s) => s.id === slotId);
  if (!slot || !decor.owned.includes(id) || decorById(id).slot !== slot.kind) return null;
  const placed = Object.fromEntries(Object.entries(decor.placed).filter(([, v]) => v !== id));
  return { ...decor, placed: { ...placed, [slotId]: id } };
}

export function removeDecor(decor: DecorState, id: string): DecorState {
  return { ...decor, placed: Object.fromEntries(Object.entries(decor.placed).filter(([, v]) => v !== id)) };
}
