import { useMemo } from 'react';
import { getItemIconUrl } from '../engine/textures';
import { getItemDef } from '../game/items';
import type { ItemId } from '../game/types';

interface ItemIconProps {
  itemId: ItemId;
  size?: number;
  className?: string;
}

export function ItemIcon({ itemId, size = 32, className = '' }: ItemIconProps) {
  const src = useMemo(() => getItemIconUrl(itemId), [itemId]);
  const def = getItemDef(itemId);
  return (
    <img
      src={src}
      alt={def?.name ?? 'item'}
      width={size}
      height={size}
      draggable={false}
      className={`pixel-art pointer-events-none select-none ${className}`}
    />
  );
}
