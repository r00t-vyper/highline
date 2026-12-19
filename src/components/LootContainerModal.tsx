import React, { useState } from 'react';
import { Package, ArrowRightLeft, Backpack, X, CheckCheck } from 'lucide-react';
import { InventorySlotItem } from '../sim/inventory';
import { getItemIconUrl } from '../sim/itemIcons';
import { OpenLootTarget } from '../sim/uiTypes';
import { BACKPACK_TIERS, BackpackTierId } from '../sim/progression';

interface LootContainerModalProps {
  openTarget: OpenLootTarget;
  playerSlots: Array<InventorySlotItem | null>;
  playerCapacity: number;
  backpackTier: BackpackTierId;
  tilePreviews: string[];
  onDragTransfer: (
    fromSide: 'player' | 'container',
    fromIdx: number,
    toSide: 'player' | 'container',
    toIdx: number,
  ) => void;
  onQuickTransfer: (fromSide: 'player' | 'container', idx: number) => void;
  onUsePlayerSlot: (idx: number) => void;
  onDropPlayerSlot: (idx: number) => void;
  onTakeAll: () => void;
  onClose: () => void;
}

interface DragPayload {
  side: 'player' | 'container';
  index: number;
}

export const LootContainerModal: React.FC<LootContainerModalProps> = ({
  openTarget,
  playerSlots,
  playerCapacity,
  backpackTier,
  tilePreviews,
  onDragTransfer,
  onQuickTransfer,
  onUsePlayerSlot,
  onDropPlayerSlot,
  onTakeAll,
  onClose,
}) => {
  const [dragInfo, setDragInfo] = useState<DragPayload | null>(null);
  const [hoveredItem, setHoveredItem] = useState<{
    side: 'player' | 'container';
    idx: number;
    item: InventorySlotItem;
  } | null>(null);

  const packMeta = BACKPACK_TIERS[backpackTier];

  const handleDropOn = (toSide: 'player' | 'container', toIdx: number) => {
    if (!dragInfo) return;
    if (dragInfo.side === toSide && dragInfo.index === toIdx) {
      setDragInfo(null);
      return;
    }
    onDragTransfer(dragInfo.side, dragInfo.index, toSide, toIdx);
    setDragInfo(null);
  };

  const renderSlot = (
    item: InventorySlotItem | null,
    side: 'player' | 'container',
    idx: number,
  ) => {
    const isDragging = dragInfo?.side === side && dragInfo?.index === idx;
    const blockTile =
      item?.category === 'block' && typeof item.wytexTileId === 'number'
        ? tilePreviews[item.wytexTileId]
        : undefined;

    return (
      <div
        key={`${side}-${idx}`}
        draggable={Boolean(item)}
        onDragStart={() => {
          if (item) setDragInfo({ side, index: idx });
        }}
        onDragEnd={() => setDragInfo(null)}
        onDragOver={(e) => {
          e.preventDefault();
        }}
        onDrop={(e) => {
          e.preventDefault();
          handleDropOn(side, idx);
        }}
        onClick={(e) => {
          if (!item) return;
          if (e.shiftKey || side === 'container') {
            onQuickTransfer(side, idx);
          } else {
            setHoveredItem({ side, idx, item });
          }
        }}
        onDoubleClick={() => {
          if (!item) return;
          if (side === 'player') {
            onUsePlayerSlot(idx);
          } else {
            onQuickTransfer('container', idx);
          }
        }}
        onMouseEnter={() => {
          if (item) setHoveredItem({ side, idx, item });
        }}
        className={`relative flex h-16 w-full select-none flex-col items-center justify-center border transition-colors ${
          isDragging
            ? 'border-[#d4a259] bg-[#2a241b]'
            : item
              ? 'cursor-grab border-[#3d474f] bg-[#161c21] hover:border-[#d4a259]'
              : 'border-[#252c32] bg-[#0d1115]/90 hover:border-[#414c55]'
        }`}
        title={item ? `${item.name} — Drag to move/swap, Click/Shift-Click to transfer` : 'Empty Grid Slot'}
      >
        {item ? (
          <>
            {blockTile ? (
              <img
                src={blockTile}
                alt={item.name}
                className="h-9 w-9 border border-[#2c343b] object-cover"
                style={{ imageRendering: 'pixelated' }}
              />
            ) : (
              <img
                src={getItemIconUrl(item)}
                alt={item.name}
                className="h-9 w-9 object-contain"
                style={{ imageRendering: 'pixelated' }}
              />
            )}
            <span className="mt-1 max-w-[92%] truncate font-mono text-[9px] text-[#cfd6dc]">
              {item.name}
            </span>
            {item.quantity > 1 && (
              <span className="absolute right-1 top-0.5 bg-[#0b0e11]/90 px-1 font-mono text-[9px] font-bold text-[#e5be78]">
                ×{item.quantity}
              </span>
            )}
          </>
        ) : (
          <span className="font-mono text-[9px] text-[#303940]">{idx + 1}</span>
        )}
      </div>
    );
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#06080b]/82 p-4">
      <div className="flex max-h-[88vh] w-full max-w-5xl flex-col border border-[#444f58] bg-[#11161b] text-[#e7e4dc] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#2c343b] bg-[#0c1014] px-5 py-3">
          <div className="flex items-center gap-3">
            <ArrowRightLeft className="h-4 w-4 text-[#d4a259]" />
            <div>
              <h2 className="font-mono text-sm font-bold uppercase tracking-[0.16em] text-[#f0ece2]">
                Field Looting — {openTarget.title}
              </h2>
              <p className="font-mono text-[10px] text-[#8c97a0]">
                Drag & drop items between grids • Click container item to loot • Double-click pack item to use/equip
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onTakeAll}
              className="flex items-center gap-1.5 border border-[#5f7d57] bg-[#213322] px-3 py-1.5 font-mono text-[11px] font-semibold uppercase tracking-wider text-[#d8efd4] hover:bg-[#2a422b]"
            >
              <CheckCheck className="h-3.5 w-3.5" />
              Take All
            </button>
            <button
              type="button"
              onClick={onClose}
              className="flex items-center gap-1 border border-[#454f57] bg-[#1a2026] px-3 py-1.5 font-mono text-[11px] uppercase tracking-wider text-[#cfd6dc] hover:border-[#d4a259] hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
              Close [Esc]
            </button>
          </div>
        </div>

        {/* Split Grids */}
        <div className="grid flex-1 grid-cols-1 gap-5 overflow-y-auto p-5 md:grid-cols-2">
          {/* LEFT: Player Backpack */}
          <div className="flex flex-col border border-[#2c343b] bg-[#0c1014] p-3.5">
            <div className="mb-3 flex items-center justify-between border-b border-[#232a30] pb-2">
              <div className="flex items-center gap-2">
                <Backpack className="h-4 w-4 text-[#d4a259]" />
                <span className="font-mono text-xs font-bold uppercase tracking-wider text-[#ece7dd]">
                  {packMeta.name}
                </span>
              </div>
              <span className="font-mono text-[10px] text-[#97a3ac]">
                {playerSlots.filter(Boolean).length} / {playerCapacity} SLOTS
              </span>
            </div>

            <div className="grid grid-cols-4 gap-1.5">
              {playerSlots.slice(0, playerCapacity).map((slot, idx) =>
                renderSlot(slot, 'player', idx),
              )}
            </div>
          </div>

          {/* RIGHT: Open Container or Corpse */}
          <div className="flex flex-col border border-[#2c343b] bg-[#0c1014] p-3.5">
            <div className="mb-3 flex items-center justify-between border-b border-[#232a30] pb-2">
              <div className="flex items-center gap-2">
                <Package className="h-4 w-4 text-[#8fb888]" />
                <span className="font-mono text-xs font-bold uppercase tracking-wider text-[#ece7dd]">
                  {openTarget.title}
                </span>
              </div>
              <span className="font-mono text-[10px] text-[#8d99a2] uppercase">
                {openTarget.subtitle}
              </span>
            </div>

            <div className="grid grid-cols-4 gap-1.5">
              {openTarget.slots.map((slot, idx) => renderSlot(slot, 'container', idx))}
            </div>

            {openTarget.slots.every((s) => s === null) && (
              <div className="mt-4 border border-dashed border-[#2b343c] py-3 text-center font-mono text-[11px] text-[#7c8790]">
                Container is empty.
              </div>
            )}
          </div>
        </div>

        {/* Bottom Item Inspector & Actions */}
        <div className="flex min-h-[68px] items-center justify-between border-t border-[#2c343b] bg-[#0b0e12] px-5 py-2.5">
          {hoveredItem ? (
            <>
              <div className="pr-4">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs font-bold text-[#f2ede3]">
                    {hoveredItem.item.name}
                  </span>
                  <span className="border border-[#39424a] bg-[#181f25] px-1.5 py-0.5 font-mono text-[9px] uppercase text-[#c7a162]">
                    {hoveredItem.item.category}
                  </span>
                </div>
                <p className="mt-0.5 font-mono text-[11px] text-[#9aa5ae]">
                  {hoveredItem.item.summary}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                {hoveredItem.side === 'player' ? (
                  <>
                    <button
                      type="button"
                      onClick={() => onUsePlayerSlot(hoveredItem.idx)}
                      className="border border-[#d4a259]/70 bg-[#2a2318] px-3 py-1 font-mono text-[10px] font-semibold uppercase tracking-wider text-[#f3dca8] hover:bg-[#3a3020]"
                    >
                      Use / Equip
                    </button>
                    <button
                      type="button"
                      onClick={() => onQuickTransfer('player', hoveredItem.idx)}
                      className="border border-[#3f4a53] bg-[#192026] px-2.5 py-1 font-mono text-[10px] uppercase text-[#cfd6dc] hover:border-[#8fa0ad]"
                    >
                      Stash
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onDropPlayerSlot(hoveredItem.idx);
                        setHoveredItem(null);
                      }}
                      className="border border-[#6e3a36] bg-[#2a1716] px-2.5 py-1 font-mono text-[10px] uppercase text-[#ebb2ac] hover:bg-[#3a1f1d]"
                    >
                      Drop
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => onQuickTransfer('container', hoveredItem.idx)}
                    className="border border-[#5f7d57] bg-[#203321] px-3 py-1 font-mono text-[10px] font-semibold uppercase tracking-wider text-[#d8efd4] hover:bg-[#2a422b]"
                  >
                    Take Item
                  </button>
                )}
              </div>
            </>
          ) : (
            <span className="font-mono text-[11px] text-[#78838c]">
              Hover or select any item to inspect stats, equip, consume, or drag between grids.
            </span>
          )}
        </div>
      </div>
    </div>
  );
};
