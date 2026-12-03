// 가방(인벤토리) 조작. 항상 새 객체를 돌려준다.

import type { Inventory, LootLine } from "./types.ts";

function countIds(ids: string[]): Map<string, number> {
  const need = new Map<string, number>();
  for (const id of ids) need.set(id, (need.get(id) ?? 0) + 1);
  return need;
}

export function hasItems(inventory: Inventory, ids: string[]): boolean {
  for (const [id, n] of countIds(ids)) {
    if ((inventory[id] ?? 0) < n) return false;
  }
  return true;
}

export function removeItems(inventory: Inventory, ids: string[]): Inventory {
  const next = { ...inventory };
  for (const [id, n] of countIds(ids)) {
    const left = (next[id] ?? 0) - n;
    if (left < 0) throw new Error(`아이템 부족: ${id}`);
    if (left === 0) delete next[id];
    else next[id] = left;
  }
  return next;
}

export function addItems(inventory: Inventory, lines: LootLine[]): Inventory {
  const next = { ...inventory };
  for (const { itemId, qty } of lines) {
    if (qty <= 0) continue;
    next[itemId] = (next[itemId] ?? 0) + qty;
  }
  return next;
}
