// Инвентарь ресурсов и крафт по рецептам. Мгновенный — без таймеров ожидания.

import { RECIPES } from "./resources.js";

export function newInventory() {
  return {};
}

export function addResources(inv, gained) {
  for (const k in gained) inv[k] = (inv[k] || 0) + gained[k];
  return inv;
}

export function canCraft(inv, recipeId) {
  const r = RECIPES[recipeId];
  if (!r) return false;
  for (const k in r.cost) if ((inv[k] || 0) < r.cost[k]) return false;
  return true;
}

// Списывает ресурсы и возвращает true, если крафт удался.
export function craft(inv, recipeId) {
  if (!canCraft(inv, recipeId)) return false;
  const r = RECIPES[recipeId];
  for (const k in r.cost) inv[k] -= r.cost[k];
  return true;
}
