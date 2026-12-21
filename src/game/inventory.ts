import { getItemDef } from './items';
import {
  BlockId,
  ItemConst,
  type CraftingRecipe,
  type EquippedArmor,
  type GameMode,
  type InventorySlot,
  type ItemId,
} from './types';

export const HOTBAR_SIZE = 9;
export const INVENTORY_SIZE = 36; // 0..8 hotbar, 9..35 bag

export function createStarterInventory(mode: GameMode): (InventorySlot | null)[] {
  const inv: (InventorySlot | null)[] = new Array(INVENTORY_SIZE).fill(null);
  if (mode === 'creative') {
    inv[0] = { itemId: BlockId.Grass, count: 64 };
    inv[1] = { itemId: BlockId.Cobblestone, count: 64 };
    inv[2] = { itemId: BlockId.OakPlanks, count: 64 };
    inv[3] = { itemId: BlockId.Glass, count: 64 };
    inv[4] = { itemId: BlockId.Brick, count: 64 };
    inv[5] = { itemId: BlockId.OakLog, count: 64 };
    inv[6] = { itemId: BlockId.Torch, count: 64 };
    inv[7] = { itemId: BlockId.Bed, count: 16 };
    inv[8] = { itemId: ItemConst.DiamondSword, count: 1 };
  } else {
    // Survival starts minimal & authentic so gathering wood and crafting matters
    inv[0] = { itemId: ItemConst.WoodPickaxe, count: 1 };
    inv[1] = { itemId: ItemConst.WoodAxe, count: 1 };
    inv[2] = { itemId: BlockId.Torch, count: 8 };
    inv[3] = { itemId: ItemConst.Apple, count: 4 };
    inv[4] = { itemId: BlockId.OakPlanks, count: 8 };
  }
  return inv;
}

export function createEmptyArmor(): EquippedArmor {
  return {
    helmet: null,
    chestplate: null,
    leggings: null,
    boots: null,
  };
}

export function countItem(inv: (InventorySlot | null)[], itemId: ItemId): number {
  let total = 0;
  for (const slot of inv) {
    if (slot && slot.itemId === itemId) total += slot.count;
  }
  return total;
}

export function addItemToInventory(
  inv: (InventorySlot | null)[],
  itemId: ItemId,
  amount: number,
): { next: (InventorySlot | null)[]; remaining: number } {
  const def = getItemDef(itemId);
  if (!def || amount <= 0) return { next: inv, remaining: amount };
  const next = inv.map((s) => (s ? { ...s } : null));
  let remaining = amount;

  // Fill existing matching stacks first
  if (def.maxStack > 1) {
    for (let i = 0; i < next.length && remaining > 0; i++) {
      const slot = next[i];
      if (slot && slot.itemId === itemId && slot.count < def.maxStack) {
        const take = Math.min(remaining, def.maxStack - slot.count);
        slot.count += take;
        remaining -= take;
      }
    }
  }

  // Then fill empty slots
  for (let i = 0; i < next.length && remaining > 0; i++) {
    if (!next[i]) {
      const take = Math.min(remaining, def.maxStack);
      next[i] = { itemId, count: take };
      remaining -= take;
    }
  }

  return { next, remaining };
}

export function removeItemFromInventory(
  inv: (InventorySlot | null)[],
  itemId: ItemId,
  amount: number,
): (InventorySlot | null)[] | null {
  if (countItem(inv, itemId) < amount) return null;
  const next = inv.map((s) => (s ? { ...s } : null));
  let remaining = amount;
  for (let i = next.length - 1; i >= 0 && remaining > 0; i--) {
    const slot = next[i];
    if (slot && slot.itemId === itemId) {
      const take = Math.min(remaining, slot.count);
      slot.count -= take;
      remaining -= take;
      if (slot.count <= 0) next[i] = null;
    }
  }
  return next;
}

export function consumeSelectedSlot(
  inv: (InventorySlot | null)[],
  slotIndex: number,
  mode: GameMode,
  amount = 1,
): (InventorySlot | null)[] {
  if (mode === 'creative') return inv;
  const slot = inv[slotIndex];
  if (!slot) return inv;
  const next = inv.map((s) => (s ? { ...s } : null));
  const target = next[slotIndex];
  if (!target) return next;
  target.count -= amount;
  if (target.count <= 0) next[slotIndex] = null;
  return next;
}

export function canCraftRecipe(
  inv: (InventorySlot | null)[],
  recipe: CraftingRecipe,
  hasTable: boolean,
  mode: GameMode,
): boolean {
  if (recipe.requiresTable && !hasTable) return false;
  if (mode === 'creative') return true;
  return recipe.ingredients.every((ing) => countItem(inv, ing.itemId) >= ing.count);
}

export function craftRecipe(
  inv: (InventorySlot | null)[],
  recipe: CraftingRecipe,
  hasTable: boolean,
  mode: GameMode,
): (InventorySlot | null)[] | null {
  if (!canCraftRecipe(inv, recipe, hasTable, mode)) return null;
  let working = inv;
  if (mode !== 'creative') {
    for (const ing of recipe.ingredients) {
      const removed = removeItemFromInventory(working, ing.itemId, ing.count);
      if (!removed) return null;
      working = removed;
    }
  }
  const { next, remaining } = addItemToInventory(working, recipe.result, recipe.count);
  if (remaining > 0) return null; // inventory full
  return next;
}

export function calculateArmorDefense(armor: EquippedArmor): number {
  let defense = 0;
  const slots: (ItemId | null)[] = [
    armor.helmet,
    armor.chestplate,
    armor.leggings,
    armor.boots,
  ];
  for (const id of slots) {
    if (!id) continue;
    const def = getItemDef(id);
    if (def?.defense) defense += def.defense;
  }
  return Math.min(20, defense);
}

export function applyArmorDamageReduction(rawDamage: number, defense: number): number {
  // Up to 70% mitigation at 20 armor points
  const reduction = Math.min(0.7, (defense / 20) * 0.7);
  return Math.max(0.5, rawDamage * (1 - reduction));
}

export function getHarvestDuration(
  blockId: BlockId,
  heldItemId: ItemId | null,
  mode: GameMode,
): number {
  if (mode === 'creative') return 0;
  const blockDef = getItemDef(blockId);
  if (!blockDef) return 0.5;
  const hardness = blockDef.hardness ?? 1;
  if (hardness >= 90) return Infinity; // Bedrock/liquid unbreakable in survival

  const toolDef = getItemDef(heldItemId);
  if (!toolDef || !toolDef.toolKind) return hardness;
  if (blockDef.preferredTool && toolDef.toolKind === blockDef.preferredTool) {
    return Math.max(0.12, hardness / (toolDef.miningSpeed ?? 1.5));
  }
  return hardness;
}

export function getAttackDamage(heldItemId: ItemId | null): number {
  const def = getItemDef(heldItemId);
  return def?.attackDamage ?? 1.5;
}

export function swapInventorySlots(
  inv: (InventorySlot | null)[],
  fromIdx: number,
  toIdx: number,
): (InventorySlot | null)[] {
  if (fromIdx === toIdx) return inv;
  const next = inv.map((s) => (s ? { ...s } : null));
  const a = next[fromIdx];
  const b = next[toIdx];
  // Merge identical stacks
  if (a && b && a.itemId === b.itemId) {
    const def = getItemDef(a.itemId);
    const max = def?.maxStack ?? 64;
    if (b.count < max) {
      const move = Math.min(a.count, max - b.count);
      b.count += move;
      a.count -= move;
      if (a.count <= 0) next[fromIdx] = null;
      return next;
    }
  }
  next[fromIdx] = b;
  next[toIdx] = a;
  return next;
}
