import { addItemToInventory } from './inventory';
import {
  BlockId,
  ItemConst,
  type GameMode,
  type InventorySlot,
  type VillageStyle,
  type VillagerProfession,
  type VillagerTradeOffer,
} from './types';

export const PROFESSION_LABELS: Record<VillagerProfession, string> = {
  farmer: '농부',
  merchant: '상인',
  blacksmith: '대장장이',
  librarian: '사서',
  researcher: '극지 연구원',
};

export const VILLAGE_STYLE_LABELS: Record<VillageStyle, string> = {
  plains: '평원 마을',
  forest: '숲 마을',
  meadow: '초원 마을',
  desert: '사막 마을',
  arctic: '북극 마을',
  antarctic: '남극 연구 기지',
  mountain: '산악 마을',
};

export function getTradesForVillager(
  profession: VillagerProfession = 'merchant',
  style: VillageStyle = 'plains',
): VillagerTradeOffer[] {
  const baseTrades: Record<VillagerProfession, VillagerTradeOffer[]> = {
    farmer: [
      {
        id: 'f_sell_wheat',
        giveItemId: ItemConst.Wheat,
        giveCount: 6,
        receiveItemId: ItemConst.Emerald,
        receiveCount: 1,
      },
      {
        id: 'f_buy_bread',
        giveItemId: ItemConst.Emerald,
        giveCount: 1,
        receiveItemId: ItemConst.Bread,
        receiveCount: 4,
      },
      {
        id: 'f_buy_apple',
        giveItemId: ItemConst.Emerald,
        giveCount: 1,
        receiveItemId: ItemConst.Apple,
        receiveCount: 3,
      },
      {
        id: 'f_buy_pork',
        giveItemId: ItemConst.Emerald,
        giveCount: 2,
        receiveItemId: ItemConst.CookedPorkchop,
        receiveCount: 3,
      },
    ],
    merchant: [
      {
        id: 'm_sell_coal',
        giveItemId: ItemConst.Coal,
        giveCount: 8,
        receiveItemId: ItemConst.Emerald,
        receiveCount: 1,
      },
      {
        id: 'm_buy_torch',
        giveItemId: ItemConst.Emerald,
        giveCount: 1,
        receiveItemId: BlockId.Torch,
        receiveCount: 8,
      },
      {
        id: 'm_buy_lantern',
        giveItemId: ItemConst.Emerald,
        giveCount: 1,
        receiveItemId: BlockId.Lantern,
        receiveCount: 2,
      },
      {
        id: 'm_buy_glass',
        giveItemId: ItemConst.Emerald,
        giveCount: 1,
        receiveItemId: BlockId.Glass,
        receiveCount: 8,
      },
    ],
    blacksmith: [
      {
        id: 'b_sell_iron',
        giveItemId: ItemConst.IronIngot,
        giveCount: 4,
        receiveItemId: ItemConst.Emerald,
        receiveCount: 1,
      },
      {
        id: 'b_buy_iron_pick',
        giveItemId: ItemConst.Emerald,
        giveCount: 3,
        receiveItemId: ItemConst.IronPickaxe,
        receiveCount: 1,
      },
      {
        id: 'b_buy_iron_sword',
        giveItemId: ItemConst.Emerald,
        giveCount: 3,
        receiveItemId: ItemConst.IronSword,
        receiveCount: 1,
      },
      {
        id: 'b_buy_diamond_pick',
        giveItemId: ItemConst.Emerald,
        giveCount: 8,
        receiveItemId: ItemConst.DiamondPickaxe,
        receiveCount: 1,
      },
    ],
    librarian: [
      {
        id: 'l_sell_wood',
        giveItemId: BlockId.OakLog,
        giveCount: 8,
        receiveItemId: ItemConst.Emerald,
        receiveCount: 1,
      },
      {
        id: 'l_buy_bookshelf',
        giveItemId: ItemConst.Emerald,
        giveCount: 2,
        receiveItemId: BlockId.Bookshelf,
        receiveCount: 2,
      },
      {
        id: 'l_buy_bed',
        giveItemId: ItemConst.Emerald,
        giveCount: 2,
        receiveItemId: BlockId.Bed,
        receiveCount: 1,
      },
    ],
    researcher: [
      {
        id: 'r_sell_snowball',
        giveItemId: ItemConst.Snowball,
        giveCount: 6,
        receiveItemId: ItemConst.Emerald,
        receiveCount: 1,
      },
      {
        id: 'r_buy_fish',
        giveItemId: ItemConst.Emerald,
        giveCount: 1,
        receiveItemId: ItemConst.Fish,
        receiveCount: 3,
      },
      {
        id: 'r_buy_metal',
        giveItemId: ItemConst.Emerald,
        giveCount: 2,
        receiveItemId: BlockId.MetalPanel,
        receiveCount: 6,
      },
      {
        id: 'r_buy_diamond',
        giveItemId: ItemConst.Emerald,
        giveCount: 6,
        receiveItemId: ItemConst.Diamond,
        receiveCount: 1,
      },
    ],
  };

  const list = [...baseTrades[profession]];

  // Biome specialty bonus trade
  if (style === 'desert') {
    list.push({
      id: 'bio_desert_sandstone',
      giveItemId: ItemConst.Emerald,
      giveCount: 1,
      receiveItemId: BlockId.CutSandstone,
      receiveCount: 12,
    });
  } else if (style === 'arctic') {
    list.push({
      id: 'bio_arctic_icebrick',
      giveItemId: ItemConst.Emerald,
      giveCount: 1,
      receiveItemId: BlockId.IceBrick,
      receiveCount: 10,
    });
  } else if (style === 'antarctic') {
    list.push({
      id: 'bio_antarctic_glow',
      giveItemId: ItemConst.Emerald,
      giveCount: 2,
      receiveItemId: BlockId.Glowstone,
      receiveCount: 4,
    });
  } else if (style === 'mountain') {
    list.push({
      id: 'bio_mountain_emerald_sell',
      giveItemId: ItemConst.GoldIngot,
      giveCount: 2,
      receiveItemId: ItemConst.Emerald,
      receiveCount: 2,
    });
  }

  return list;
}

export function countInventoryItem(inv: (InventorySlot | null)[], itemId: number): number {
  let total = 0;
  for (const s of inv) {
    if (s && s.itemId === itemId) total += s.count;
  }
  return total;
}

export function executeVillagerTrade(
  inv: (InventorySlot | null)[],
  offer: VillagerTradeOffer,
  mode: GameMode,
): { ok: boolean; nextInventory: (InventorySlot | null)[]; error?: string } {
  const next = inv.map((s) => (s ? { ...s } : null));

  if (mode === 'survival') {
    const owned = countInventoryItem(next, offer.giveItemId);
    if (owned < offer.giveCount) {
      return { ok: false, nextInventory: inv, error: '재료가 부족합니다.' };
    }
    let toRemove = offer.giveCount;
    for (let i = 0; i < next.length && toRemove > 0; i++) {
      const slot = next[i];
      if (!slot || slot.itemId !== offer.giveItemId) continue;
      const take = Math.min(slot.count, toRemove);
      slot.count -= take;
      toRemove -= take;
      if (slot.count <= 0) next[i] = null;
    }
  }

  const added = addItemToInventory(next, offer.receiveItemId, offer.receiveCount);
  if (added.remaining > 0) {
    return { ok: false, nextInventory: inv, error: '인벤토리 공간이 부족합니다.' };
  }

  return { ok: true, nextInventory: added.next };
}
