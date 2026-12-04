import test from "node:test";
import assert from "node:assert/strict";
import { resourcesFromClears, RECIPES, STONE, WOOD, CLOTH } from "../src/resources.js";
import { newInventory, addResources, canCraft, craft } from "../src/craft.js";

test("цвета превращаются в ресурсы", () => {
  // индекс = цвет фишки: 0=камень, 1=дерево, 2=ткань, 3/4=нейтральные
  const gained = resourcesFromClears([3, 2, 1, 5, 0]);
  assert.equal(gained[STONE], 3);
  assert.equal(gained[WOOD], 2);
  assert.equal(gained[CLOTH], 1);
  assert.equal(Object.keys(gained).length, 3);
});

test("инвентарь копит ресурсы", () => {
  const inv = newInventory();
  addResources(inv, { [WOOD]: 2 });
  addResources(inv, { [WOOD]: 1, [STONE]: 1 });
  assert.equal(inv[WOOD], 3);
  assert.equal(inv[STONE], 1);
});

test("крафт списывает ресурсы и не идёт при нехватке", () => {
  const inv = newInventory();
  addResources(inv, { ...RECIPES.campfire.cost });
  assert.ok(canCraft(inv, "campfire"), "дерево+камень есть — костёр можно");
  assert.ok(craft(inv, "campfire"));
  assert.equal(inv[WOOD], 0);
  assert.equal(inv[STONE], 0);
  assert.equal(canCraft(inv, "campfire"), false, "ресурсы кончились — нельзя");
  assert.equal(craft(inv, "campfire"), false);
});
