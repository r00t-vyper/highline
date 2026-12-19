import React, { useMemo, useState } from 'react';
import {
  computeDismantleYield,
  EXPANSION_BIOME_REGISTRY,
  EXPANSION_BLOCK_REGISTRY,
  EXPANSION_ITEM_REGISTRY,
  type ExpansionItemCategory,
} from '../sim/ironAshfallRegistry';
import {
  EXPANSION_CRAFTING_RECIPES,
  EXPANSION_STATION_LABELS,
  type ExpansionStationTier,
} from '../sim/survivalLoops';
import {
  attachFirearmMod,
  cleanWeaponWithKit,
  clearWeaponJam,
  createFirearmState,
  fireExpansionWeapon,
  getEffectiveFirearmStats,
  loadAmmoVariant,
  type FirearmInstanceState,
} from '../sim/firearmsExpansion';
import { getExpansionIconDataUrl, synthesizeBlockTexels } from '../engine/proceduralAssets';

type SubTab = 'biomes' | 'blocks' | 'items' | 'recipes' | 'weapons';

const blockPreviewCache = new Map<string, string>();
function getBlockPreviewDataUrl(blockId: string): string {
  const cached = blockPreviewCache.get(blockId);
  if (cached) return cached;
  const def = EXPANSION_BLOCK_REGISTRY[blockId];
  if (!def || typeof document === 'undefined') return '';
  const buf = synthesizeBlockTexels(def.textureSpec);
  const canvas = document.createElement('canvas');
  canvas.width = buf.width;
  canvas.height = buf.height;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const img = ctx.createImageData(buf.width, buf.height);
    img.data.set(buf.rgba);
    ctx.putImageData(img, 0, 0);
  }
  const url = canvas.toDataURL('image/png');
  blockPreviewCache.set(blockId, url);
  return url;
}

interface IronAshfallTabProps {
  onGrantExpansionItem?: (expansionId: string, quantity?: number) => void;
}

export const IronAshfallTab: React.FC<IronAshfallTabProps> = ({ onGrantExpansionItem }) => {
  const [subTab, setSubTab] = useState<SubTab>('items');
  const [search, setSearch] = useState('');
  const [itemCategory, setItemCategory] = useState<'all' | ExpansionItemCategory>('all');
  const [stationFilter, setStationFilter] = useState<'all' | ExpansionStationTier>('all');
  const [selectedWeaponId, setSelectedWeaponId] = useState('item_dmr_marksman_rifle');
  const [weaponState, setWeaponState] = useState<FirearmInstanceState>(
    () => createFirearmState('item_dmr_marksman_rifle', true)!,
  );
  const [weaponLog, setWeaponLog] = useState('Ready — test ammo, attachments, suppressor wear, jams & brass.');

  const biomes = useMemo(() => Object.values(EXPANSION_BIOME_REGISTRY), []);
  const blocks = useMemo(() => {
    const q = search.trim().toLowerCase();
    return Object.values(EXPANSION_BLOCK_REGISTRY).filter(
      (b) => !q || b.name.toLowerCase().includes(q) || b.category.toLowerCase().includes(q),
    );
  }, [search]);

  const items = useMemo(() => {
    const q = search.trim().toLowerCase();
    return Object.values(EXPANSION_ITEM_REGISTRY).filter((it) => {
      if (itemCategory !== 'all' && it.category !== itemCategory) return false;
      return !q || it.name.toLowerCase().includes(q) || it.shortTag.toLowerCase().includes(q) || it.description.toLowerCase().includes(q);
    });
  }, [search, itemCategory]);

  const recipes = useMemo(() => {
    const q = search.trim().toLowerCase();
    return EXPANSION_CRAFTING_RECIPES.filter((r) => {
      if (stationFilter !== 'all' && r.station !== stationFilter) return false;
      return !q || r.name.toLowerCase().includes(q) || r.description.toLowerCase().includes(q);
    });
  }, [search, stationFilter]);

  const firearms = useMemo(
    () => Object.values(EXPANSION_ITEM_REGISTRY).filter((x) => Boolean(x.firearmStats)),
    [],
  );

  const activeWeaponDef = EXPANSION_ITEM_REGISTRY[selectedWeaponId];
  const activeWeaponEff = getEffectiveFirearmStats(weaponState);

  const handleSelectWeapon = (id: string) => {
    setSelectedWeaponId(id);
    const next = createFirearmState(id, true);
    if (next) setWeaponState(next);
    setWeaponLog(`Loaded ${EXPANSION_ITEM_REGISTRY[id]?.name ?? id}`);
  };

  const handleFireTest = () => {
    const copy: FirearmInstanceState = {
      ...weaponState,
      attachments: weaponState.attachments.map((a) => ({ ...a })),
    };
    const res = fireExpansionWeapon(copy, Math.random());
    setWeaponState(copy);
    if (!res.fired) {
      setWeaponLog(res.reason ?? 'Did not fire');
    } else {
      const parts = [
        `Fired ${res.loudnessDb} dB`,
        `${res.muzzleVelocityMs} m/s`,
        `Pen C${res.armorPenClass}`,
      ];
      if (res.brassEjectedItemId) parts.push('+1 Brass');
      if (res.suppressorBroke) parts.push('Suppressor WORE OUT!');
      if (res.jammedOnCycle) parts.push('JAMMED! Click Tap-Rack');
      setWeaponLog(parts.join(' · '));
    }
  };

  return (
    <div className="space-y-3 font-mono">
      {/* Header Stats */}
      <div className="flex flex-wrap items-center justify-between gap-2 border border-[#3a444d] bg-[#12181e] px-3 py-2 text-[10px] text-[#cfd7dd]">
        <div className="font-bold uppercase tracking-wider text-[#e8ba6c]">
          Iron &amp; Ashfall Expansion · Highline Basin
        </div>
        <div className="flex flex-wrap gap-3 text-[#9aa6b0]">
          <span>{biomes.length} Biomes</span>
          <span>{Object.keys(EXPANSION_BLOCK_REGISTRY).length} Blocks (32px/m)</span>
          <span>{Object.keys(EXPANSION_ITEM_REGISTRY).length} Items</span>
          <span>{EXPANSION_CRAFTING_RECIPES.length} Tier 0–5 Recipes</span>
        </div>
      </div>

      {/* Sub-navigation */}
      <div className="flex flex-wrap gap-1.5">
        {(
          [
            { id: 'items', label: 'Items (169)' },
            { id: 'recipes', label: 'Tier 0–5 Craft (78)' },
            { id: 'blocks', label: 'Blocks (59)' },
            { id: 'biomes', label: 'Biomes (6)' },
            { id: 'weapons', label: 'Firearm Lab' },
          ] as const
        ).map((st) => (
          <button
            key={st.id}
            type="button"
            onClick={() => setSubTab(st.id)}
            className={`border px-2.5 py-1 text-[10px] font-bold uppercase cursor-pointer ${
              subTab === st.id
                ? 'border-[#d4a259] bg-[#2a2316] text-[#f5d28c]'
                : 'border-[#2f3840] bg-[#12171d] text-[#98a3ad] hover:text-white'
            }`}
          >
            {st.label}
          </button>
        ))}
      </div>

      {(subTab === 'items' || subTab === 'blocks' || subTab === 'recipes') && (
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={`Search ${subTab}...`}
          className="w-full border border-[#3a444d] bg-[#0c1014] px-3 py-1.5 text-[11px] text-[#f0ece3] focus:border-[#d4a259] focus:outline-none"
        />
      )}

      {/* ITEMS SUBTAB */}
      {subTab === 'items' && (
        <div className="space-y-2">
          <div className="flex flex-wrap gap-1">
            {(
              [
                'all',
                'raw_material',
                'medical',
                'food_water',
                'tool_utility',
                'armor_clothing',
                'melee_weapon',
                'firearm',
                'ammo_variant',
                'attachment',
              ] as const
            ).map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setItemCategory(cat)}
                className={`border px-2 py-0.5 text-[9px] uppercase cursor-pointer ${
                  itemCategory === cat
                    ? 'border-[#c99b52] bg-[#262016] text-[#e8ba6c]'
                    : 'border-[#283038] bg-[#10151a] text-[#849099]'
                }`}
              >
                {cat.replace('_', ' ')}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-1 gap-1.5 md:grid-cols-2">
            {items.slice(0, 80).map((it) => {
              const dismantle = computeDismantleYield(it.id, 1.0, 42);
              return (
                <div
                  key={it.id}
                  className="flex items-start gap-2.5 border border-[#262e36] bg-[#13181e] p-2 text-[10px]"
                >
                  <img
                    src={getExpansionIconDataUrl(it.id)}
                    alt={it.name}
                    className="h-8 w-8 shrink-0 border border-[#2f3942] bg-[#0c1014] p-0.5 [image-rendering:pixelated]"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate font-bold text-[#ede8de]">{it.name}</span>
                      <div className="flex shrink-0 items-center gap-1.5">
                        <span className="text-[9px] text-[#d4a259]">
                          {it.weightKg}kg · x{it.stackSize}
                        </span>
                        {onGrantExpansionItem && (
                          <button
                            type="button"
                            onClick={() => onGrantExpansionItem(it.id, it.stackSize > 1 ? Math.min(8, it.stackSize) : 1)}
                            className="border border-[#d4a259] bg-[#2a2316] px-1.5 py-0.5 text-[9px] font-bold uppercase text-[#f5d28c] hover:bg-[#3d311c] cursor-pointer"
                          >
                            + Give
                          </button>
                        )}
                      </div>
                    </div>
                    <div className="mt-0.5 text-[9px] text-[#8f9ba6]">{it.description}</div>
                    <div className="mt-1 flex flex-wrap gap-1.5 text-[9px] text-[#6d877b]">
                      {it.armorStats && (
                        <span className="text-[#9ec5e6]">
                          Class {it.armorStats.armorClass} · {Math.round(it.armorStats.radProtection * 100)}% Rad · +{it.armorStats.cloWarmth} Clo
                        </span>
                      )}
                      {it.meleeStats && (
                        <span className="text-[#d9a679]">
                          {it.meleeStats.lightDamage}/{it.meleeStats.heavyDamage} dmg · {it.meleeStats.reachM}m
                        </span>
                      )}
                      {it.firearmStats && (
                        <span className="text-[#e08b7b]">
                          {it.firearmStats.caliber} · {it.firearmStats.loudnessDb} dB
                        </span>
                      )}
                      {dismantle.length > 0 && (
                        <span className="text-[#a89f8d]">
                          Scrap: {dismantle.map((d) => `${d.count}× ${EXPANSION_ITEM_REGISTRY[d.itemId]?.shortTag ?? d.itemId}`).join(', ')}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
          {items.length > 80 && (
            <div className="text-center text-[9px] text-[#7a8690]">
              Showing 80 of {items.length} — narrow search or category filter to inspect more.
            </div>
          )}
        </div>
      )}

      {/* BLOCKS SUBTAB */}
      {subTab === 'blocks' && (
        <div className="grid grid-cols-1 gap-1.5 md:grid-cols-2">
          {blocks.map((blk) => (
            <div
              key={blk.id}
              className="flex items-start gap-2.5 border border-[#262e36] bg-[#13181e] p-2 text-[10px]"
            >
              <img
                src={getBlockPreviewDataUrl(blk.id)}
                alt={blk.name}
                className="h-9 w-9 shrink-0 border border-[#3a444d] bg-[#0c1014] [image-rendering:pixelated]"
              />
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate font-bold text-[#ede8de]">{blk.name}</span>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <span className="text-[9px] text-[#d4a259]">T{blk.tier} · {blk.hardnessHp} HP</span>
                    {onGrantExpansionItem && (
                      <button
                        type="button"
                        onClick={() => onGrantExpansionItem(blk.id, 64)}
                        className="border border-[#d4a259] bg-[#2a2316] px-1.5 py-0.5 text-[9px] font-bold uppercase text-[#f5d28c] hover:bg-[#3d311c] cursor-pointer"
                      >
                        +64
                      </button>
                    )}
                  </div>
                </div>
                <div className="text-[9px] text-[#8f9ba6]">{blk.description}</div>
                <div className="mt-1 text-[9px] text-[#9ec5e6]">
                  Tool: {blk.requiredToolClass} · Acoustic Loss: {blk.acousticLossDb} dB · Insul: {Math.round(blk.thermalInsulation * 100)}%
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* BIOMES SUBTAB */}
      {subTab === 'biomes' && (
        <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
          {biomes.map((b) => (
            <div key={b.id} className="border border-[#2f3840] bg-[#12181e] p-3 text-[10px]">
              <div className="flex items-center justify-between">
                <span className="font-bold text-[#e8ba6c]">{b.name}</span>
                {b.hazards.requiresHazmatUndersuit && (
                  <span className="border border-[#b84c3c] bg-[#2e1613] px-1.5 py-0.5 text-[8px] font-bold text-[#f09b8d]">
                    HAZMAT REQ
                  </span>
                )}
              </div>
              <div className="mt-1 text-[9px] text-[#9aa6b0]">{b.summary}</div>
              <div className="mt-2 grid grid-cols-2 gap-1 text-[9px] text-[#c5cfd6]">
                <span>Temp: {b.climate.nightTempC}°C .. {b.climate.dayTempC}°C</span>
                <span>Rad Base: {b.hazards.baselineRadMsvH} mSv/h</span>
                <span>Dehydr: {b.climate.dehydrationMult}×</span>
                <span>Spoil: {b.climate.spoilageRateMult}×</span>
                <span>Dry Speed: {b.climate.woodDryingMult}×</span>
                <span>AI Sight: {b.climate.aiSightMult}×</span>
              </div>
              <div className="mt-1.5 text-[9px] text-[#8db89d]">
                Chain: {b.exclusiveChains.join(' · ')}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* RECIPES SUBTAB */}
      {subTab === 'recipes' && (
        <div className="space-y-2">
          <div className="flex flex-wrap gap-1">
            <button
              type="button"
              onClick={() => setStationFilter('all')}
              className={`border px-2 py-0.5 text-[9px] uppercase cursor-pointer ${
                stationFilter === 'all' ? 'border-[#d4a259] bg-[#2a2316] text-[#e8ba6c]' : 'border-[#283038] bg-[#10151a] text-[#849099]'
              }`}
            >
              All ({EXPANSION_CRAFTING_RECIPES.length})
            </button>
            {(Object.keys(EXPANSION_STATION_LABELS) as ExpansionStationTier[]).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStationFilter(st)}
                className={`border px-2 py-0.5 text-[9px] uppercase cursor-pointer ${
                  stationFilter === st ? 'border-[#d4a259] bg-[#2a2316] text-[#e8ba6c]' : 'border-[#283038] bg-[#10151a] text-[#849099]'
                }`}
              >
                T{st.slice(-1)}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-1 gap-1.5 md:grid-cols-2">
            {recipes.map((r) => (
              <div key={r.id} className="border border-[#262e36] bg-[#13181e] p-2 text-[10px]">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-[#ede8de]">{r.name}</span>
                  <span className="text-[9px] text-[#d4a259]">T{r.tier} · {r.noiseDb} dB</span>
                </div>
                <div className="mt-0.5 text-[9px] text-[#8f9ba6]">{r.description}</div>
                <div className="mt-1 text-[9px] text-[#b8c4cc]">
                  Needs: {r.inputs.map((inp) => `${inp.count}× ${EXPANSION_ITEM_REGISTRY[inp.itemId]?.name ?? inp.itemId}`).join(' + ')}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* FIREARM LAB SUBTAB */}
      {subTab === 'weapons' && activeWeaponDef?.firearmStats && (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          <div className="space-y-1">
            {firearms.map((fw) => (
              <button
                key={fw.id}
                type="button"
                onClick={() => handleSelectWeapon(fw.id)}
                className={`flex w-full items-center gap-2 border px-2 py-1.5 text-left text-[10px] cursor-pointer ${
                  fw.id === selectedWeaponId
                    ? 'border-[#d4a259] bg-[#2a2316] text-[#f5d28c]'
                    : 'border-[#283038] bg-[#12171d] text-[#c5cfd6]'
                }`}
              >
                <img
                  src={getExpansionIconDataUrl(fw.id)}
                  alt={fw.name}
                  className="h-6 w-6 [image-rendering:pixelated]"
                />
                <span className="truncate">{fw.name}</span>
              </button>
            ))}
          </div>
          <div className="space-y-2 border border-[#2f3840] bg-[#12181e] p-3 text-[10px] md:col-span-2">
            <div className="flex items-center justify-between">
              <span className="font-bold text-[#e8ba6c]">{activeWeaponDef.name}</span>
              <span className="text-[9px] text-[#9aa6b0]">
                {activeWeaponEff.caliber} · {weaponState.magRounds}/{activeWeaponEff.maxMagCapacity}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-1.5 text-[10px] text-[#d4dce3] sm:grid-cols-4">
              <span>Noise: {activeWeaponEff.effectiveLoudnessDb} dB</span>
              <span>Vel: {activeWeaponEff.muzzleVelocityMs} m/s</span>
              <span>Pen: C{activeWeaponEff.armorPenClass}</span>
              <span>Jam: {Math.round(activeWeaponEff.jamChance * 100)}%</span>
              <span>Cond: {weaponState.conditionPct}%</span>
              <span>Brass: {weaponState.totalBrassEjected}</span>
              <span>Optic: {activeWeaponEff.magnification}×</span>
              <span>{weaponState.jammed ? 'JAMMED' : 'CLEAR'}</span>
            </div>

            {/* Ammo Selector */}
            <div className="flex flex-wrap gap-1">
              {activeWeaponDef.firearmStats.supportedAmmoIds.map((aid) => (
                <button
                  key={aid}
                  type="button"
                  onClick={() => {
                    const next: FirearmInstanceState = {
                      ...weaponState,
                      attachments: weaponState.attachments.map((a) => ({ ...a })),
                    };
                    loadAmmoVariant(next, aid, activeWeaponEff.maxMagCapacity);
                    setWeaponState(next);
                    setWeaponLog(`Loaded ${EXPANSION_ITEM_REGISTRY[aid]?.name ?? aid}`);
                  }}
                  className={`border px-2 py-0.5 text-[9px] cursor-pointer ${
                    weaponState.ammoItemId === aid
                      ? 'border-[#d4a259] bg-[#2a2316] text-[#f5d28c]'
                      : 'border-[#2f3840] bg-[#0e1318] text-[#9aa6b0]'
                  }`}
                >
                  {EXPANSION_ITEM_REGISTRY[aid]?.name ?? aid}
                </button>
              ))}
            </div>

            {/* Attachments */}
            <div className="flex flex-wrap gap-1">
              {activeWeaponDef.firearmStats.supportedAttachmentIds.map((attId) => {
                const mounted = weaponState.attachments.some((a) => a.itemId === attId);
                return (
                  <button
                    key={attId}
                    type="button"
                    onClick={() => {
                      const next: FirearmInstanceState = {
                        ...weaponState,
                        attachments: weaponState.attachments.map((a) => ({ ...a })),
                      };
                      attachFirearmMod(next, attId);
                      setWeaponState(next);
                      setWeaponLog(`Mounted ${EXPANSION_ITEM_REGISTRY[attId]?.name ?? attId}`);
                    }}
                    className={`border px-2 py-0.5 text-[9px] cursor-pointer ${
                      mounted
                        ? 'border-[#5a9e78] bg-[#16291f] text-[#a3e0bc]'
                        : 'border-[#2f3840] bg-[#0e1318] text-[#9aa6b0]'
                    }`}
                  >
                    + {EXPANSION_ITEM_REGISTRY[attId]?.name ?? attId}
                  </button>
                );
              })}
            </div>

            {/* Actions */}
            <div className="flex flex-wrap gap-2 pt-1">
              <button type="button" onClick={handleFireTest} className="border border-[#c9653c] bg-[#361c14] px-3 py-1 text-[10px] font-bold text-[#ffd2b8] cursor-pointer">
                Fire Test Shot
              </button>
              <button
                type="button"
                onClick={() => {
                  const next: FirearmInstanceState = { ...weaponState, attachments: weaponState.attachments.map((a) => ({ ...a })) };
                  const r = clearWeaponJam(next);
                  setWeaponState(next);
                  setWeaponLog(r.cleared ? 'Tap-rack cleared jam!' : 'Chamber already clear');
                }}
                className="border border-[#c99b4c] bg-[#2e2414] px-3 py-1 text-[10px] font-bold text-[#f5d28c] cursor-pointer"
              >
                Tap-Rack Jam
              </button>
              <button
                type="button"
                onClick={() => {
                  const next: FirearmInstanceState = { ...weaponState, attachments: weaponState.attachments.map((a) => ({ ...a })) };
                  cleanWeaponWithKit(next);
                  setWeaponState(next);
                  setWeaponLog('Cleaned with Gun Oil & Rag (+40% condition)');
                }}
                className="border border-[#4a7c8c] bg-[#14262e] px-3 py-1 text-[10px] font-bold text-[#a8dce8] cursor-pointer"
              >
                Clean Kit
              </button>
              <button
                type="button"
                onClick={() => {
                  const next = createFirearmState(selectedWeaponId, true);
                  if (next) setWeaponState(next);
                  setWeaponLog('Reloaded fresh magazine');
                }}
                className="border border-[#454f58] bg-[#192026] px-3 py-1 text-[10px] text-[#cfd7dd] cursor-pointer"
              >
                Reload
              </button>
            </div>
            <div className="border border-[#262e36] bg-[#0c1014] px-2.5 py-1.5 text-[10px] text-[#e8ba6c]">
              {weaponLog}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
