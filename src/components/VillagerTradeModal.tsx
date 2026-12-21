import { ArrowRight, Sparkles, X } from 'lucide-react';
import { getItemDef } from '../game/items';
import type {
  GameMode,
  InventorySlot,
  VillageStyle,
  VillagerProfession,
  VillagerTradeOffer,
} from '../game/types';
import {
  PROFESSION_LABELS,
  VILLAGE_STYLE_LABELS,
  countInventoryItem,
  getTradesForVillager,
} from '../game/villagerTrades';
import { ItemIcon } from './ItemIcon';

interface VillagerTradeModalProps {
  profession: VillagerProfession;
  style: VillageStyle;
  mode: GameMode;
  inventory: (InventorySlot | null)[];
  onTrade: (offer: VillagerTradeOffer) => void;
  onClose: () => void;
}

export function VillagerTradeModal({
  profession,
  style,
  mode,
  inventory,
  onTrade,
  onClose,
}: VillagerTradeModalProps) {
  const offers = getTradesForVillager(profession, style);
  const professionLabel = PROFESSION_LABELS[profession] ?? '주민';
  const styleLabel = VILLAGE_STYLE_LABELS[style] ?? '마을';

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/68 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="주민 거래"
        className="voxel-panel w-full max-w-lg p-6 flex flex-col gap-4 max-h-[88vh]"
      >
        <div className="flex items-center justify-between border-b border-white/10 pb-3">
          <div>
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#4ae07b]" />
              <h2 className="text-lg font-bold text-[#f7f5eb]">{professionLabel} 주민 거래</h2>
            </div>
            <p className="text-xs text-[#aeb6c2] mt-0.5">
              {styleLabel} · {mode === 'creative' ? '크리에이티브 자유 교환' : '재료 교환'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="닫기"
            className="voxel-btn h-8 w-8 flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto flex flex-col gap-2 pr-1">
          {offers.map((offer) => {
            const giveDef = getItemDef(offer.giveItemId);
            const recvDef = getItemDef(offer.receiveItemId);
            const owned = countInventoryItem(inventory, offer.giveItemId);
            const canAfford = mode === 'creative' || owned >= offer.giveCount;

            return (
              <div
                key={offer.id}
                className="flex items-center justify-between gap-3 bg-[#14181e] border border-[#363d48] px-3.5 py-2.5"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="flex items-center gap-2 min-w-[110px]">
                    <div className="relative w-9 h-9 bg-[#1c222b] border border-[#444d5b] flex items-center justify-center shrink-0">
                      <ItemIcon itemId={offer.giveItemId} size={24} />
                      <span className="absolute -bottom-1 -right-1 bg-[#101419] px-1 text-[10px] font-mono font-bold text-[#f7f5eb]">
                        {offer.giveCount}
                      </span>
                    </div>
                    <div className="text-xs leading-tight min-w-0">
                      <div className="font-semibold text-[#e6e9ef] truncate">
                        {giveDef?.name ?? '아이템'}
                      </div>
                      {mode === 'survival' && (
                        <div className={`text-[10px] ${canAfford ? 'text-[#8be068]' : 'text-[#f27e77]'}`}>
                          보유 {owned}
                        </div>
                      )}
                    </div>
                  </div>

                  <ArrowRight className="w-4 h-4 text-[#7d8694] shrink-0" />

                  <div className="flex items-center gap-2 min-w-[110px]">
                    <div className="relative w-9 h-9 bg-[#1c222b] border border-[#444d5b] flex items-center justify-center shrink-0">
                      <ItemIcon itemId={offer.receiveItemId} size={24} />
                      <span className="absolute -bottom-1 -right-1 bg-[#101419] px-1 text-[10px] font-mono font-bold text-[#8be068]">
                        {offer.receiveCount}
                      </span>
                    </div>
                    <span className="text-xs font-bold text-white truncate">
                      {recvDef?.name ?? '보상'}
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={!canAfford}
                  onClick={() => onTrade(offer)}
                  className={`voxel-btn px-3.5 h-8 text-xs font-bold shrink-0 ${
                    canAfford ? 'voxel-btn-primary cursor-pointer' : 'opacity-45 cursor-not-allowed'
                  }`}
                >
                  거래
                </button>
              </div>
            );
          })}
        </div>

        <div className="flex justify-end border-t border-white/10 pt-3">
          <button
            type="button"
            onClick={onClose}
            className="voxel-btn px-5 h-9 text-sm font-bold cursor-pointer"
          >
            닫기
          </button>
        </div>
      </div>
    </div>
  );
}
