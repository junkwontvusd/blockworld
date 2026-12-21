import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addItemToInventory,
  applyArmorDamageReduction,
  calculateArmorDefense,
  canCraftRecipe,
  consumeSelectedSlot,
  craftRecipe,
  createEmptyArmor,
  createStarterInventory,
  getHarvestDuration,
} from './inventory';
import { RECIPES } from './recipes';
import { BlockId, ItemConst, type InventorySlot } from './types';

test('creative mode does not decrease item quantity when consuming slot', () => {
  const inv = createStarterInventory('creative');
  const after = consumeSelectedSlot(inv, 0, 'creative', 1);
  assert.equal(after[0]?.count, 64);

  const surv = createStarterInventory('survival');
  const survAfter = consumeSelectedSlot(surv, 2, 'survival', 3);
  assert.equal(survAfter[2]?.count, 5);
});

test('crafting oak log into planks and crafting table works properly', () => {
  let inv: (InventorySlot | null)[] = createStarterInventory('survival').map(() => null);
  inv = addItemToInventory(inv, BlockId.OakLog, 1).next;

  const plankRecipe = RECIPES.find((r) => r.id === 'planks_oak')!;
  assert.equal(canCraftRecipe(inv, plankRecipe, false, 'survival'), true);
  const afterPlanks = craftRecipe(inv, plankRecipe, false, 'survival');
  assert.ok(afterPlanks);
  assert.equal(afterPlanks[0]?.itemId, BlockId.OakPlanks);
  assert.equal(afterPlanks[0]?.count, 4);

  const tableRecipe = RECIPES.find((r) => r.id === 'crafting_table')!;
  const afterTable = craftRecipe(afterPlanks, tableRecipe, false, 'survival');
  assert.ok(afterTable);
  assert.equal(afterTable[0]?.itemId, BlockId.CraftingTable);
  assert.equal(afterTable[0]?.count, 1);
});

test('armor defense reduces incoming damage and diamond pickaxe speeds up stone mining', () => {
  const armor = {
    ...createEmptyArmor(),
    helmet: ItemConst.DiamondHelmet,
    chestplate: ItemConst.DiamondChestplate,
    leggings: ItemConst.DiamondLeggings,
    boots: ItemConst.DiamondBoots,
  };
  const def = calculateArmorDefense(armor);
  assert.equal(def, 20);
  const reduced = applyArmorDamageReduction(10, def);
  assert.ok(reduced < 4 && reduced >= 2.5);

  const handTime = getHarvestDuration(BlockId.Stone, null, 'survival');
  const pickTime = getHarvestDuration(BlockId.Stone, ItemConst.DiamondPickaxe, 'survival');
  const creativeTime = getHarvestDuration(BlockId.Stone, null, 'creative');
  assert.equal(creativeTime, 0);
  assert.ok(pickTime < handTime * 0.25);
});
