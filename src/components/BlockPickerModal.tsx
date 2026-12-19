/**
 * Minecraft-Style Visual Icon Block Picker ([B])
 *
 * Pure pixel-art icon grid decoded directly from the 56-tile .wytex RGBA archive —
 * NO text list! Hovering any block tile reveals a crisp floating mouseover tooltip
 * with structural, ballistic, dynamic-use, and transparency details.
 */

import React, { useMemo, useState } from 'react';
import { BUILD_OPTIONS, BuildOption } from '../engine/gameEngine';
import { renderWytexTileDataUrl } from '../engine/voxelMesher';
import { getBlockCatalogItem, getBlockTrait } from '../sim/catalog';
import { DecodedWytexArchive } from '../sim/wytex';

interface BlockPickerModalProps {
  wytexArchive: DecodedWytexArchive | null;
  selectedBlockId: number;
  onSelectBlock: (blockId: number) => void;
  onClose: () => void;
}

const CATEGORIES: Array<'All' | BuildOption['category']> = [
  'All',
  'Structure',
  'Doors & Glass',
  'Workstations',
  'Tactical',
  'Nature',
];

export const BlockPickerModal: React.FC<BlockPickerModalProps> = ({
  wytexArchive,
  selectedBlockId,
  onSelectBlock,
  onClose,
}) => {
  const [cat, setCat] = useState<'All' | BuildOption['category']>('All');
  const [hovered, setHovered] = useState<BuildOption | null>(null);
  const [mousePos, setMousePos] = useState({ x: 0, y: 0 });

  const items = useMemo(
    () => (cat === 'All' ? BUILD_OPTIONS : BUILD_OPTIONS.filter((b) => b.category === cat)),
    [cat],
  );

  const hoveredCatalog = hovered ? getBlockCatalogItem(hovered.blockId) : null;
  const hoveredTrait = hovered ? getBlockTrait(hovered.blockId) : undefined;

  return (
    <div
      className="fixed inset-0 z-35 flex items-center justify-center bg-[#0d0c0a]/72 p-4"
      onMouseMove={(e) => setMousePos({ x: e.clientX, y: e.clientY })}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Visual Block Palette"
        className="w-full max-w-2xl bg-[#191714] border border-[#ede7dc]/22 rounded-sm shadow-2xl overflow-hidden flex flex-col"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-5 py-3 bg-[#131210] border-b border-[#ede7dc]/12">
          <div>
            <h2 className="font-display text-xl font-bold tracking-wider text-[#f2ebe0]">
              BLOCK PALETTE
            </h2>
            <p className="text-[11px] text-[#a59b8a]">
              Hover any icon for physics &amp; dynamic uses · Click to equip Builder [5]
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 bg-[#27241f] hover:bg-[#353029] text-[#ede7dc] text-xs font-medium rounded-xs cursor-pointer"
          >
            Close [B]
          </button>
        </div>

        {/* Category Filter Tabs */}
        <div className="flex flex-wrap gap-1.5 px-5 py-3 bg-[#161411] border-b border-[#ede7dc]/10">
          {CATEGORIES.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setCat(c)}
              className={`px-2.5 py-1 text-xs rounded-xs border transition-colors cursor-pointer whitespace-nowrap ${
                cat === c
                  ? 'bg-[#c68341] text-[#171411] border-[#e0aa6d] font-semibold'
                  : 'bg-[#1f1d19] text-[#c5bba9] border-[#ede7dc]/14 hover:bg-[#2a2621]'
              }`}
            >
              {c}
            </button>
          ))}
        </div>

        {/* Pure Visual Minecraft-Style Pixel Icon Grid */}
        <div className="p-5 grid grid-cols-5 sm:grid-cols-6 md:grid-cols-7 gap-2.5 max-h-[54vh] overflow-y-auto highline-scroll">
          {items.map((opt) => {
            const trait = getBlockTrait(opt.blockId);
            const tileId = trait?.wytexTileId ?? 0;
            const iconUrl = wytexArchive ? renderWytexTileDataUrl(wytexArchive, tileId, 56) : '';
            const active = selectedBlockId === opt.blockId;
            const isTransparent = Boolean(trait?.isCutout || trait?.isGlass || trait?.isLiquid);

            return (
              <button
                key={opt.blockId}
                type="button"
                aria-label={opt.label}
                onMouseEnter={() => setHovered(opt)}
                onMouseLeave={() => setHovered((cur) => (cur?.blockId === opt.blockId ? null : cur))}
                onClick={() => {
                  onSelectBlock(opt.blockId);
                  onClose();
                }}
                className={`relative aspect-square p-1.5 rounded-xs border-2 transition-transform hover:scale-105 cursor-pointer flex items-center justify-center ${
                  active
                    ? 'border-[#e6b36a] bg-[#3b2c1a] shadow-[0_0_12px_rgba(218,158,76,0.35)]'
                    : 'border-[#ede7dc]/18 bg-[#23201c] hover:border-[#c68341]'
                }`}
              >
                {/* Transparency checkerboard for Fancy Leaves, Grass, Glass & Water */}
                <div
                  className="w-full h-full flex items-center justify-center rounded-[1px] overflow-hidden"
                  style={
                    isTransparent
                      ? {
                          backgroundImage:
                            'linear-gradient(45deg, #2d2a25 25%, transparent 25%), linear-gradient(-45deg, #2d2a25 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #2d2a25 75%), linear-gradient(-45deg, transparent 75%, #2d2a25 75%)',
                          backgroundSize: '12px 12px',
                          backgroundPosition: '0 0, 0 6px, 6px -6px, -6px 0px',
                          backgroundColor: '#1b1916',
                        }
                      : { backgroundColor: '#1b1916' }
                  }
                >
                  {iconUrl ? (
                    <img
                      src={iconUrl}
                      alt={opt.label}
                      className="w-full h-full object-contain [image-rendering:pixelated]"
                    />
                  ) : (
                    <div className="w-8 h-8 bg-[#6a6054]" />
                  )}
                </div>

                {/* Tiny corner badge for interactive doors / benches / glass */}
                {(trait?.isDoor || trait?.workstationKind || trait?.isGlass) && (
                  <span className="absolute bottom-1 right-1 px-1 py-0.2 bg-[#141310]/90 text-[9px] font-mono-tabular text-[#e2b97b] rounded-[1px]">
                    {trait.isDoor ? 'F' : trait.workstationKind ? '⚙' : '◇'}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Bottom concise legend bar */}
        <div className="px-5 py-2.5 bg-[#131210] border-t border-[#ede7dc]/10 flex items-center justify-between text-[11px] font-mono-tabular text-[#a59b8a]">
          <span>{items.length} visual 0.5m blocks · 104-tile 16×16 .wytex RGBA</span>
          <span>Selected: {BUILD_OPTIONS.find((b) => b.blockId === selectedBlockId)?.label ?? 'Custom Block'}</span>
        </div>
      </div>

      {/* Floating Mouseover Info Tooltip (Minecraft-style hover inspection) */}
      {hovered && (
        <div
          className="fixed z-50 pointer-events-none w-64 bg-[#12100e]/96 border border-[#d69b54]/65 rounded-xs px-3 py-2.5 shadow-2xl"
          style={{
            left: Math.min(window.innerWidth - 275, mousePos.x + 18),
            top: Math.min(window.innerHeight - 165, mousePos.y + 18),
          }}
        >
          <div className="flex items-center justify-between gap-2 mb-1">
            <span className="text-xs font-bold text-[#f4ede1]">{hovered.label}</span>
            <span className="text-[10px] font-mono-tabular text-[#d49c59] uppercase">{hovered.category}</span>
          </div>
          <p className="text-[11px] text-[#cfc5b5] leading-snug mb-2">{hovered.role}</p>
          {hoveredTrait && (
            <div className="grid grid-cols-2 gap-x-3 gap-y-0.5 text-[10px] font-mono-tabular text-[#a79c8b] border-t border-[#ede7dc]/12 pt-1.5">
              <span>Ballistic: {hoveredTrait.penetrationResistanceJ} J</span>
              <span>Traction: μ {hoveredTrait.frictionMu.toFixed(2)}</span>
              <span>Mass: {hoveredCatalog?.massKg ?? '—'} kg</span>
              <span>
                {hoveredTrait.isGlass
                  ? 'Translucent Glass'
                  : hoveredTrait.isCutout
                    ? 'Fancy Alpha Cutout'
                    : hoveredTrait.isDoor
                      ? 'Hinged Interactive'
                      : hoveredTrait.workstationKind
                        ? 'Crafting Station'
                        : hoveredTrait.ignitionTempK > 0
                          ? 'Flammable'
                          : 'Fireproof'}
              </span>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
