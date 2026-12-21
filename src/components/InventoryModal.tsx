import { useMemo, useState } from 'react';
import { Hammer, Search, Shield, Utensils, X } from 'lucide-react';
import {
  canCraftRecipe,
  craftRecipe,
  HOTBAR_SIZE,
  swapInventorySlots,
} from '../game/inventory';
import { CATEGORY_LABELS, filterItems, getItemDef } from '../game/items';
import { RECIPES } from '../game/recipes';
import type {
  ArmorSlot,
  EquippedArmor,
  GameMode,
  InventorySlot,
  ItemCategory,
  ItemId,
} from '../game/types';
import { ItemIcon } from './ItemIcon';

interface InventoryModalProps {
  mode: GameMode;
  usingTable: boolean;
  inventory: (InventorySlot | null)[];
  armor: EquippedArmor;
  selectedSlot: number;
  onUpdate: (inv: (InventorySlot | null)[], armor: EquippedArmor) => void;
  onEatSlot: (slotIndex: number) => void;
  onDropSlot: (slotIndex: number) => void;
  onCraftSuccess: () => void;
  onClose: () => void;
}

const CATEGORIES: ItemCategory[] = [
  'all',
  'building',
  'nature',
  'ores',
  'utility',
  'tools',
  'combat',
  'food',
];

const ARMOR_SLOTS: { key: ArmorSlot; label: string }[] = [
  { key: 'helmet', label: '투구' },
  { key: 'chestplate', label: '흉갑' },
  { key: 'leggings', label: '레깅스' },
  { key: 'boots', label: '부츠' },
];

export function InventoryModal({
  mode,
  usingTable,
  inventory,
  armor,
  selectedSlot,
  onUpdate,
  onEatSlot,
  onDropSlot,
  onCraftSuccess,
  onClose,
}: InventoryModalProps) {
  const [activeTab, setActiveTab] = useState<'bag' | 'creative' | 'craft'>(
    usingTable ? 'craft' : mode === 'creative' ? 'creative' : 'bag',
  );
  const [category, setCategory] = useState<ItemCategory>('all');
  const [search, setSearch] = useState('');
  const [pickedSlotIdx, setPickedSlotIdx] = useState<number | null>(null);
  const [targetHotbarIdx, setTargetHotbarIdx] = useState<number>(selectedSlot);

  const catalog = useMemo(() => filterItems(category, search), [category, search]);

  const handleSlotClick = (idx: number) => {
    if (pickedSlotIdx === null) {
      if (inventory[idx]) setPickedSlotIdx(idx);
      return;
    }
    const nextInv = swapInventorySlots(inventory, pickedSlotIdx, idx);
    onUpdate(nextInv, armor);
    setPickedSlotIdx(null);
  };

  const handleEquipOrUse = (idx: number) => {
    const slot = inventory[idx];
    if (!slot) return;
    const def = getItemDef(slot.itemId);
    if (!def) return;
    if (def.armorSlot) {
      const prevEquipped = armor[def.armorSlot];
      const nextInv = inventory.map((s) => (s ? { ...s } : null));
      nextInv[idx] = prevEquipped ? { itemId: prevEquipped, count: 1 } : null;
      const nextArmor: EquippedArmor = { ...armor, [def.armorSlot]: slot.itemId };
      onUpdate(nextInv, nextArmor);
      setPickedSlotIdx(null);
    } else if (def.nutrition) {
      onEatSlot(idx);
    }
  };

  const handleUnequipArmor = (slotKey: ArmorSlot) => {
    const itemId = armor[slotKey];
    if (!itemId) return;
    const emptyIdx = inventory.findIndex((s) => s === null);
    if (emptyIdx === -1) return;
    const nextInv = inventory.map((s) => (s ? { ...s } : null));
    nextInv[emptyIdx] = { itemId, count: 1 };
    onUpdate(nextInv, { ...armor, [slotKey]: null });
  };

  const handleAddFromCreative = (itemId: ItemId) => {
    const def = getItemDef(itemId);
    if (!def) return;
    const nextInv = inventory.map((s) => (s ? { ...s } : null));
    nextInv[targetHotbarIdx] = { itemId, count: def.maxStack };
    onUpdate(nextInv, armor);
  };

  const handleCraft = (recipeId: string) => {
    const recipe = RECIPES.find((r) => r.id === recipeId);
    if (!recipe) return;
    const result = craftRecipe(inventory, recipe, usingTable || mode === 'creative', mode);
    if (!result) return;
    onUpdate(result, armor);
    onCraftSuccess();
  };

  const visibleRecipes = useMemo(
    () =>
      RECIPES.filter((r) => (usingTable || mode === 'creative' ? true : !r.requiresTable || canCraftRecipe(inventory, r, true, mode))),
    [inventory, mode, usingTable],
  );

  const selectedDef = pickedSlotIdx !== null ? getItemDef(inventory[pickedSlotIdx]?.itemId) : undefined;

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/65 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-label={usingTable ? '작업대' : '인벤토리'}
        className={`voxel-panel w-full max-h-[90vh] flex flex-col p-5 gap-4 ${
          activeTab === 'bag' ? 'max-w-2xl' : 'max-w-4xl'
        }`}
      >
        {/* Top bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveTab('bag')}
              className={`voxel-btn px-4 h-9 text-xs font-bold cursor-pointer ${
                activeTab === 'bag' ? 'voxel-btn-primary' : ''
              }`}
            >
              인벤토리 / 갑옷
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('craft')}
              className={`voxel-btn px-4 h-9 text-xs font-bold flex items-center gap-1.5 cursor-pointer ${
                activeTab === 'craft' ? 'voxel-btn-primary' : ''
              }`}
            >
              <Hammer className="w-3.5 h-3.5" />
              {usingTable ? '작업대 제작 (3×3)' : '제작 메뉴'}
            </button>
            {mode === 'creative' && (
              <button
                type="button"
                onClick={() => setActiveTab('creative')}
                className={`voxel-btn px-4 h-9 text-xs font-bold cursor-pointer ${
                  activeTab === 'creative' ? 'voxel-btn-primary' : ''
                }`}
              >
                크리에이티브 블록 검색
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="인벤토리 닫기"
            className="voxel-btn h-8 w-8 flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Content body */}
        <div className="flex-1 overflow-y-auto min-h-[260px]">
          {activeTab === 'creative' && mode === 'creative' && (
            <div className="flex flex-col gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative flex-1 min-w-[200px]">
                  <Search className="w-4 h-4 text-[#9aa2ad] absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={search}
                    placeholder="블록/아이템 검색 (예: 잔디, 유리, 곡괭이, 검...)"
                    onChange={(e) => setSearch(e.target.value)}
                    className="w-full bg-[#121519] border-2 border-[#434a54] pl-8 pr-3 py-1.5 text-sm text-white outline-none focus:border-[#68bf41]"
                  />
                </div>
                <div className="flex flex-wrap gap-1">
                  {CATEGORIES.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setCategory(cat)}
                      className={`voxel-btn px-2.5 h-8 text-[11px] font-bold cursor-pointer whitespace-nowrap ${
                        category === cat ? 'voxel-btn-primary' : ''
                      }`}
                    >
                      {CATEGORY_LABELS[cat]}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-6 sm:grid-cols-9 md:grid-cols-10 gap-1.5">
                {catalog.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    title={`${item.name} (${item.englishName})`}
                    onClick={() => handleAddFromCreative(item.id)}
                    className="voxel-slot h-14 flex flex-col items-center justify-center gap-0.5 p-1 hover:border-[#8be068] cursor-pointer"
                  >
                    <ItemIcon itemId={item.id} size={28} />
                    <span className="text-[9px] text-[#d6d2c4] truncate w-full text-center">
                      {item.name}
                    </span>
                  </button>
                ))}
              </div>
              <p className="text-xs text-[#9fa7b2]">
                아이템을 클릭하면 아래 선택된 핫바 슬롯({targetHotbarIdx + 1}번)에 추가됩니다.
              </p>
            </div>
          )}

          {activeTab === 'bag' && (
            <div className="flex flex-col md:flex-row gap-5">
              {/* Armor slots */}
              <div className="flex md:flex-col gap-2 shrink-0">
                <div className="text-xs font-bold text-[#d6d2c4] flex items-center gap-1 mb-0.5">
                  <Shield className="w-3.5 h-3.5" /> 갑옷 장착
                </div>
                {ARMOR_SLOTS.map(({ key, label }) => {
                  const id = armor[key];
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => handleUnequipArmor(key)}
                      title={id ? `${getItemDef(id)?.name} 해제` : `${label} 빈 슬롯`}
                      className="voxel-slot w-14 h-14 flex flex-col items-center justify-center cursor-pointer"
                    >
                      {id ? (
                        <ItemIcon itemId={id} size={30} />
                      ) : (
                        <span className="text-[10px] text-[#7c8490]">{label}</span>
                      )}
                    </button>
                  );
                })}
              </div>

              {/* 27-slot backpack */}
              <div className="flex-1 flex flex-col gap-2">
                <div className="text-xs font-bold text-[#d6d2c4]">가방 (클릭해서 이동/교환)</div>
                <div className="grid grid-cols-9 gap-1.5">
                  {inventory.slice(HOTBAR_SIZE).map((slot, i) => {
                    const idx = i + HOTBAR_SIZE;
                    const active = pickedSlotIdx === idx;
                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => handleSlotClick(idx)}
                        title={slot ? getItemDef(slot.itemId)?.name : undefined}
                        className={`relative aspect-square flex items-center justify-center cursor-pointer ${
                          active ? 'voxel-slot voxel-slot-active' : 'voxel-slot hover:border-[#8c95a3]'
                        }`}
                      >
                        {slot && <ItemIcon itemId={slot.itemId} size={28} />}
                        {slot && slot.count > 1 && (
                          <span className="absolute bottom-0.5 right-1 text-[10px] font-mono font-bold text-white drop-shadow-[0_1px_1px_#000]">
                            {slot.count}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>

                {pickedSlotIdx !== null && selectedDef && (
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2 bg-[#14171c] border border-[#3a424d] px-3 py-2 text-xs">
                    <span className="font-bold text-white">{selectedDef.name}</span>
                    <div className="flex items-center gap-2">
                      {selectedDef.armorSlot && (
                        <button
                          type="button"
                          onClick={() => handleEquipOrUse(pickedSlotIdx)}
                          className="voxel-btn voxel-btn-primary px-3 h-7 text-xs font-bold cursor-pointer"
                        >
                          갑옷 장착
                        </button>
                      )}
                      {selectedDef.nutrition && (
                        <button
                          type="button"
                          onClick={() => handleEquipOrUse(pickedSlotIdx)}
                          className="voxel-btn voxel-btn-primary px-3 h-7 text-xs font-bold flex items-center gap-1 cursor-pointer"
                        >
                          <Utensils className="w-3 h-3" /> 먹기
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          onDropSlot(pickedSlotIdx);
                          setPickedSlotIdx(null);
                        }}
                        className="voxel-btn px-3 h-7 text-xs font-bold cursor-pointer"
                      >
                        바닥에 버리기(공유)
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {activeTab === 'craft' && (
            <div className="flex flex-col gap-3">
              {!usingTable && mode === 'survival' && (
                <p className="text-xs text-[#e2c26b] bg-[#2a2314] border border-[#6e5624] px-3 py-2">
                  도구·갑옷·침대 등 고급 조합법은 <strong>작업대</strong>를 설치하고 우클릭해 제작할 수 있습니다.
                </p>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {visibleRecipes.map((r) => {
                  const craftable = canCraftRecipe(inventory, r, usingTable || mode === 'creative', mode);
                  return (
                    <div
                      key={r.id}
                      className={`flex items-center justify-between gap-2 border px-3 py-2 ${
                        craftable
                          ? 'bg-[#172118] border-[#4f9b35]/60'
                          : 'bg-[#14171c] border-[#303640] opacity-70'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <ItemIcon itemId={r.result} size={28} />
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-white truncate">{r.name}</div>
                          <div className="text-[10px] text-[#aeb6c2] truncate">
                            {r.ingredients
                              .map((ing) => `${getItemDef(ing.itemId)?.name ?? ing.itemId} ×${ing.count}`)
                              .join(', ')}
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={!craftable}
                        onClick={() => handleCraft(r.id)}
                        className={`voxel-btn px-3 h-7 text-xs font-bold shrink-0 ${
                          craftable ? 'voxel-btn-primary cursor-pointer' : 'cursor-not-allowed opacity-50'
                        }`}
                      >
                        제작
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Bottom Hotbar strip inside Inventory */}
        <div className="border-t border-white/10 pt-3 flex flex-col gap-1.5">
          <div className="text-xs font-bold text-[#d6d2c4]">핫바 (1~9번 슬롯)</div>
          <div className="grid grid-cols-9 gap-1.5 max-w-[540px]">
            {Array.from({ length: HOTBAR_SIZE }).map((_, idx) => {
              const slot = inventory[idx];
              const isActive =
                activeTab === 'creative' ? targetHotbarIdx === idx : pickedSlotIdx === idx;
              return (
                <button
                  key={idx}
                  type="button"
                  onClick={() => {
                    if (activeTab === 'creative') setTargetHotbarIdx(idx);
                    else handleSlotClick(idx);
                  }}
                  className={`relative aspect-square flex items-center justify-center cursor-pointer ${
                    isActive ? 'voxel-slot voxel-slot-active' : 'voxel-slot hover:border-[#8c95a3]'
                  }`}
                >
                  <span className="absolute top-0.5 left-1 text-[9px] font-mono text-white/40">
                    {idx + 1}
                  </span>
                  {slot && <ItemIcon itemId={slot.itemId} size={28} />}
                  {slot && slot.count > 1 && (
                    <span className="absolute bottom-0.5 right-1 text-[10px] font-mono font-bold text-white drop-shadow-[0_1px_1px_#000]">
                      {slot.count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
