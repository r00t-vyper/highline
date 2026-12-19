import React, { useMemo, useState } from 'react';
import {
  Backpack,
  Hammer,
  HeartPulse,
  Award,
  Save,
  BookOpen,
  X,
  Watch,
  Shield,
  Flashlight,
} from 'lucide-react';
import {
  CRAFTING_RECIPES,
  RESOURCE_LABELS,
  ResourceKey,
  WorkstationKind,
  canAffordRecipe,
} from '../sim/crafting';
import { MASTER_CATALOG } from '../sim/catalog';
import {
  ARMOR_TIERS,
  BACKPACK_TIERS,
  HANDHELD_LIGHTS,
  SKILL_META,
  SkillId,
} from '../sim/progression';
import { getItemIconUrl } from '../sim/itemIcons';
import { HudSnapshot } from '../sim/uiTypes';
import { DecodedWytexArchive } from '../sim/wytex';

interface FieldKitDrawerProps {
  hud: HudSnapshot;
  wytexArchive: DecodedWytexArchive | null;
  tilePreviews: string[];
  onCraft: (recipeId: string) => void;
  onUseInventorySlot: (slotIdx: number) => void;
  onDropInventorySlot: (slotIdx: number) => void;
  onSaveCharacter: () => void;
  onSaveWorld: () => void;
  onClose: () => void;
}

type DrawerTab = 'backpack' | 'skills' | 'crafting' | 'medical' | 'catalog';

const SKILL_ORDER: SkillId[] = [
  'endurance',
  'zombies',
  'hunting',
  'woodcutting',
  'crafting',
  'cooking',
  'perception',
];

export const FieldKitDrawer: React.FC<FieldKitDrawerProps> = ({
  hud,
  tilePreviews,
  onCraft,
  onUseInventorySlot,
  onDropInventorySlot,
  onSaveCharacter,
  onSaveWorld,
  onClose,
}) => {
  const [tab, setTab] = useState<DrawerTab>('backpack');
  const [craftFilter, setCraftFilter] = useState<'all' | WorkstationKind>('all');
  const [catalogSearch, setCatalogSearch] = useState('');
  const [selectedSlotIdx, setSelectedSlotIdx] = useState<number | null>(null);

  const packMeta = BACKPACK_TIERS[hud.equipables.backpackTier];
  const armorMeta = ARMOR_TIERS[hud.equipables.armorTier];
  const lightMeta = HANDHELD_LIGHTS[hud.equipables.activeLight];

  const filteredCatalog = useMemo(() => {
    const q = catalogSearch.trim().toLowerCase();
    if (!q) return MASTER_CATALOG.slice(0, 60);
    return MASTER_CATALOG.filter(
      (item) =>
        item.name.toLowerCase().includes(q) ||
        item.code.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q),
    ).slice(0, 80);
  }, [catalogSearch]);

  const selectedItem =
    selectedSlotIdx !== null ? hud.inventorySlots[selectedSlotIdx] ?? null : null;

  return (
    <div className="fixed inset-0 z-35 flex items-center justify-end bg-[#05070a]/72">
      <div className="flex h-full w-full max-w-2xl flex-col border-l border-[#454f58] bg-[#10151a] text-[#ede8de] shadow-2xl">
        {/* Top Bar */}
        <div className="flex items-center justify-between border-b border-[#2b333a] bg-[#0b0f13] px-5 py-3.5">
          <div>
            <h2 className="font-mono text-sm font-bold uppercase tracking-[0.2em] text-[#f2ece0]">
              Field Kit & Frontier Gear
            </h2>
            <p className="font-mono text-[10px] text-[#8d98a1]">
              {hud.characterName} · {hud.worldName} · {hud.inventoryUsed}/{hud.inventoryCapacity} Pack Slots
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onSaveCharacter}
              className="flex items-center gap-1 border border-[#4e6350] bg-[#1a291c] px-2.5 py-1 font-mono text-[10px] font-bold uppercase text-[#d2ebd0] hover:bg-[#243826] cursor-pointer"
              title="Save Character Profile Separately"
            >
              <Save className="h-3 w-3" />
              Save Char
            </button>
            <button
              type="button"
              onClick={onSaveWorld}
              className="flex items-center gap-1 border border-[#5c5340] bg-[#262116] px-2.5 py-1 font-mono text-[10px] font-bold uppercase text-[#f0dfb8] hover:bg-[#352e1e] cursor-pointer"
              title="Save World State Separately"
            >
              <Save className="h-3 w-3" />
              Save World
            </button>
            <button
              type="button"
              onClick={onClose}
              className="flex items-center gap-1 border border-[#454f58] bg-[#192026] px-2.5 py-1 font-mono text-[10px] uppercase text-[#cfd7dd] hover:border-[#d4a259] cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
              [Tab]
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div
          className={`grid border-b border-[#2a3239] bg-[#0e1318] font-mono text-[10px] font-bold uppercase tracking-wider ${
            hud.playMode === 'creative' && !hud.mpConnected ? 'grid-cols-5' : 'grid-cols-4'
          }`}
        >
          {[
            { id: 'backpack' as const, label: 'Pack', icon: Backpack },
            { id: 'skills' as const, label: 'Skills', icon: Award },
            { id: 'crafting' as const, label: 'Craft', icon: Hammer },
            { id: 'medical' as const, label: 'Vitals', icon: HeartPulse },
            ...(hud.playMode === 'creative' && !hud.mpConnected
              ? [{ id: 'catalog' as const, label: 'Item Search', icon: BookOpen }]
              : []),
          ].map((t) => {
            const Icon = t.icon;
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`flex items-center justify-center gap-1.5 border-r border-[#232a30] py-2.5 cursor-pointer ${
                  active
                    ? 'bg-[#1c232b] text-[#e8ba6c] border-b-2 border-b-[#d4a259]'
                    : 'text-[#8e9aa3] hover:text-white'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {t.label}
              </button>
            );
          })}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4">
          {/* BACKPACK & EQUIPABLES */}
          {tab === 'backpack' && (
            <div className="space-y-4">
              {/* Equipables Bar */}
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                <div className="border border-[#2f3840] bg-[#141a20] p-2.5">
                  <div className="flex items-center gap-1 font-mono text-[9px] uppercase text-[#8d99a3]">
                    <Watch className="h-3 w-3 text-[#d4a259]" />
                    Wristwatch
                  </div>
                  <div className="mt-1 font-mono text-[11px] font-bold text-[#f0ece3]">
                    {hud.equipables.watchEquipped ? 'Equipped' : 'Missing'}
                  </div>
                </div>
                <div className="border border-[#2f3840] bg-[#141a20] p-2.5">
                  <div className="flex items-center gap-1 font-mono text-[9px] uppercase text-[#8d99a3]">
                    <Backpack className="h-3 w-3 text-[#9ab888]" />
                    Pack ({packMeta.slots})
                  </div>
                  <div className="mt-1 truncate font-mono text-[11px] font-bold text-[#f0ece3]">
                    {packMeta.name}
                  </div>
                </div>
                <div className="border border-[#2f3840] bg-[#141a20] p-2.5">
                  <div className="flex items-center gap-1 font-mono text-[9px] uppercase text-[#8d99a3]">
                    <Shield className="h-3 w-3 text-[#7da6c7]" />
                    Armor ({Math.round(armorMeta.damageReduction * 100)}%)
                  </div>
                  <div className="mt-1 truncate font-mono text-[11px] font-bold text-[#f0ece3]">
                    {armorMeta.name}
                  </div>
                </div>
                <div className="border border-[#2f3840] bg-[#141a20] p-2.5">
                  <div className="flex items-center gap-1 font-mono text-[9px] uppercase text-[#8d99a3]">
                    <Flashlight className="h-3 w-3 text-[#e0b868]" />
                    Light [L]
                  </div>
                  <div className="mt-1 truncate font-mono text-[11px] font-bold text-[#f0ece3]">
                    {lightMeta.name}
                  </div>
                </div>
              </div>

              {/* Grid */}
              <div className="grid grid-cols-4 gap-1.5 sm:grid-cols-6">
                {hud.inventorySlots.slice(0, hud.inventoryCapacity).map((slot, idx) => {
                  const isSel = selectedSlotIdx === idx;
                  const blockTile =
                    slot?.category === 'block' && typeof slot.wytexTileId === 'number'
                      ? tilePreviews[slot.wytexTileId]
                      : undefined;
                  return (
                    <button
                      key={`pack-${idx}`}
                      type="button"
                      onClick={() => setSelectedSlotIdx(idx)}
                      onDoubleClick={() => {
                        if (slot) onUseInventorySlot(idx);
                      }}
                      className={`relative flex h-16 flex-col items-center justify-center border p-1 transition-colors cursor-pointer ${
                        isSel
                          ? 'border-[#e6b868] bg-[#2a2216]'
                          : slot
                            ? 'border-[#39424b] bg-[#161c22] hover:border-[#8fa0ad]'
                            : 'border-[#232a30] bg-[#0c1014]'
                      }`}
                    >
                      {slot ? (
                        <>
                          {blockTile ? (
                            <img
                              src={blockTile}
                              alt={slot.name}
                              className="h-8 w-8 border border-[#2c343b] object-cover"
                              style={{ imageRendering: 'pixelated' }}
                            />
                          ) : (
                            <img
                              src={getItemIconUrl(slot)}
                              alt={slot.name}
                              className="h-8 w-8 object-contain"
                              style={{ imageRendering: 'pixelated' }}
                            />
                          )}
                          <span className="mt-1 w-full truncate text-center font-mono text-[8px] text-[#d5dce2]">
                            {slot.name}
                          </span>
                          {slot.quantity > 1 && (
                            <span className="absolute right-1 top-0.5 font-mono text-[9px] font-bold text-[#e6b868]">
                              ×{slot.quantity}
                            </span>
                          )}
                        </>
                      ) : (
                        <span className="font-mono text-[8px] text-[#313a42]">{idx + 1}</span>
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Selected Item Action Panel */}
              <div className="border border-[#2f3840] bg-[#0c1014] p-3">
                {selectedItem && selectedSlotIdx !== null ? (
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="font-mono text-xs font-bold text-[#f2ece0]">
                        {selectedItem.name}
                      </div>
                      <p className="mt-0.5 font-mono text-[10px] text-[#98a4ad]">
                        {selectedItem.summary}
                      </p>
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => onUseInventorySlot(selectedSlotIdx)}
                        className="border border-[#d4a259] bg-[#2a2216] px-3 py-1.5 font-mono text-[10px] font-bold uppercase text-[#f5dfb0] hover:bg-[#3a2f1e] cursor-pointer"
                      >
                        Use / Equip
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onDropInventorySlot(selectedSlotIdx);
                          setSelectedSlotIdx(null);
                        }}
                        className="border border-[#753d38] bg-[#291615] px-2.5 py-1.5 font-mono text-[10px] uppercase text-[#ebb5af] hover:bg-[#3b201e] cursor-pointer"
                      >
                        Drop
                      </button>
                    </div>
                  </div>
                ) : (
                  <p className="font-mono text-[10px] text-[#7f8a94]">
                    Click any backpack item to inspect, double-click to equip/consume. Broken blocks stack 1-slot-per-type up to 64.
                  </p>
                )}
              </div>

              {/* Material Pouch Summary */}
              <div className="border border-[#2b333a] bg-[#0e1318] p-3">
                <div className="mb-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-[#c5b79c]">
                  Material & Forage Pouch
                </div>
                <div className="grid grid-cols-3 gap-1.5 font-mono text-[10px] text-[#bac4cc] sm:grid-cols-5">
                  <span>Sticks: {hud.pouch.sticks ?? 0}</span>
                  <span>Seasoned: {hud.pouch.seasonedWood ?? 0}</span>
                  <span>Thatch: {hud.pouch.thatch ?? 0}</span>
                  <span>Flint: {hud.pouch.flint ?? 0}</span>
                  <span>Wood: {hud.pouch.wood}</span>
                  <span>Lumber: {hud.pouch.lumber}</span>
                  <span>Stone: {hud.pouch.stone}</span>
                  <span>Iron: {hud.pouch.iron}</span>
                  <span>Coal: {hud.pouch.coal}</span>
                  <span>Cloth: {hud.pouch.cloth}</span>
                  <span>Hemp: {hud.pouch.hemp}</span>
                  <span>Yarrow: {hud.pouch.yarrowHerbs}</span>
                  <span>Berries: {hud.pouch.berries}</span>
                  <span>Venison: {hud.pouch.rawVenison}</span>
                  <span>Hide: {hud.pouch.hide}</span>
                  <span>Fat: {hud.pouch.fat ?? 0}</span>
                  <span>Bone: {hud.pouch.bone ?? 0}</span>
                  <span>Mushr: {hud.pouch.mushrooms}</span>
                  <span>Lead: {hud.pouch.lead}</span>
                  <span>Brass: {hud.pouch.brass}</span>
                  <span>Feath: {hud.pouch.feathers}</span>
                </div>
              </div>
            </div>
          )}

          {/* SKILLS TAB */}
          {tab === 'skills' && (
            <div className="space-y-3">
              {SKILL_ORDER.map((id) => {
                const meta = SKILL_META[id];
                const st = hud.skills[id];
                const pct = st.level >= 10 ? 100 : Math.min(100, Math.round((st.xp / Math.max(1, st.nextLevelXp)) * 100));
                return (
                  <div key={id} className="border border-[#2d363e] bg-[#141a20] p-3">
                    <div className="flex items-center justify-between font-mono text-xs">
                      <span className="font-bold text-[#f2ece0]">{meta.label}</span>
                      <span className="font-bold" style={{ color: meta.color }}>
                        LV. {st.level} / 10
                      </span>
                    </div>
                    <p className="mt-0.5 font-mono text-[10px] text-[#94a0aa]">{meta.description}</p>
                    <div className="mt-2 h-2 w-full bg-[#0b0e12]">
                      <div
                        className="h-full transition-all"
                        style={{ width: `${pct}%`, backgroundColor: meta.color }}
                      />
                    </div>
                    <div className="mt-1 flex justify-between font-mono text-[9px] text-[#7c8892]">
                      <span>{st.level >= 10 ? 'MASTERED' : `${Math.round(st.xp)} / ${st.nextLevelXp} XP`}</span>
                      <span>{pct}%</span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* CRAFTING TAB */}
          {tab === 'crafting' && (
            <div className="space-y-2.5">
              <div className="border border-[#38424b] bg-[#141b21] px-3 py-2 font-mono text-[10px] text-[#c7d1d9]">
                Nearby Workstation:{' '}
                <strong className="uppercase text-[#e5b567]">
                  {hud.nearCraftingBench ?? 'Field Hands Only (Stand near a Carpentry, Gunsmith, Forge, or Cooking Bench for advanced recipes)'}
                </strong>
              </div>
              <div className="flex flex-wrap gap-1">
                {(['all', 'hand', 'carpentry', 'smithing', 'reloading', 'cooking'] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setCraftFilter(st)}
                    className={`border px-2 py-1 font-mono text-[9px] font-bold uppercase cursor-pointer ${
                      craftFilter === st
                        ? 'border-[#d4a259] bg-[#2a2216] text-[#f5dfb0]'
                        : 'border-[#2f3840] bg-[#10151a] text-[#8d98a1] hover:text-white'
                    }`}
                  >
                    {st === 'all' ? 'All' : st}
                  </button>
                ))}
              </div>
              {CRAFTING_RECIPES.filter((r) => craftFilter === 'all' || r.station === craftFilter).map((recipe) => {
                const isCreative = hud.playMode === 'creative';
                const stationOk =
                  isCreative ||
                  recipe.station === 'hand' ||
                  recipe.station === hud.nearCraftingBench;
                const canAfford = isCreative || canAffordRecipe(hud.pouch, recipe);
                const craftable = stationOk && canAfford;
                return (
                  <div
                    key={recipe.id}
                    className={`flex items-center justify-between gap-3 border p-3 ${
                      craftable
                        ? 'border-[#4a5c46] bg-[#141d15]'
                        : 'border-[#272f36] bg-[#12171c] opacity-85'
                    }`}
                  >
                    <div>
                      <div className="flex items-center gap-2 font-mono text-xs font-bold text-[#f2ece0]">
                        <span>{recipe.name}</span>
                        <span className="border border-[#3b454e] bg-[#1a2128] px-1.5 py-0.5 text-[9px] uppercase text-[#c7a05d]">
                          {recipe.station}
                        </span>
                      </div>
                      <p className="mt-0.5 font-mono text-[10px] text-[#98a4ad]">{recipe.description}</p>
                      <div className="mt-1 flex flex-wrap gap-x-2.5 gap-y-0.5 font-mono text-[9px]">
                        {isCreative ? (
                          <span className="text-[#9ec98d]">Creative Mode — Free Craft</span>
                        ) : (
                          Object.entries(recipe.cost).map(([k, v]) => {
                            const have = hud.pouch[k as ResourceKey] ?? 0;
                            const need = v ?? 0;
                            const ok = have >= need;
                            return (
                              <span key={k} className={ok ? 'text-[#9ec98d]' : 'text-[#d9847c]'}>
                                {RESOURCE_LABELS[k as ResourceKey] ?? k} {have}/{need}
                              </span>
                            );
                          })
                        )}
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={!craftable}
                      onClick={() => onCraft(recipe.id)}
                      className={`shrink-0 border px-3 py-1.5 font-mono text-[10px] font-bold uppercase ${
                        craftable
                          ? 'border-[#d4a259] bg-[#c78b3e] text-[#111518] hover:bg-[#dba150] cursor-pointer'
                          : 'border-[#333c44] bg-[#181e24] text-[#6d7882] cursor-not-allowed'
                      }`}
                    >
                      {isCreative ? 'Craft Free' : !stationOk ? 'Bench' : canAfford ? 'Craft' : 'Missing'}
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          {/* MEDICAL & BIOMETRICS TAB */}
          {tab === 'medical' && (
            <div className="space-y-3 font-mono text-xs">
              <div className="grid grid-cols-2 gap-2">
                <div className="border border-[#2e373f] bg-[#141a20] p-3">
                  <div className="text-[10px] text-[#8d98a1]">BLOOD VOLUME</div>
                  <div className="mt-1 text-base font-bold text-[#e57368]">
                    {Math.round(hud.bio.bloodMl)} mL
                  </div>
                </div>
                <div className="border border-[#2e373f] bg-[#141a20] p-3">
                  <div className="text-[10px] text-[#8d98a1]">CORE TEMPERATURE</div>
                  <div className="mt-1 text-base font-bold text-[#89bddb]">
                    {hud.bio.coreTempC.toFixed(1)}°C
                  </div>
                </div>
                <div className="border border-[#2e373f] bg-[#141a20] p-3">
                  <div className="text-[10px] text-[#8d98a1]">RADIATION ABSORBED</div>
                  <div className="mt-1 text-base font-bold text-[#86db6c]">
                    {hud.bio.radiationMsv.toFixed(1)} mSv (Rad Shield {Math.round(armorMeta.radProtection * 100)}%)
                  </div>
                </div>
                <div className="border border-[#2e373f] bg-[#141a20] p-3">
                  <div className="text-[10px] text-[#8d98a1]">CALORIES & HYDRATION</div>
                  <div className="mt-1 text-base font-bold text-[#e6b868]">
                    {Math.round(hud.bio.calories)} kcal · {Math.round(hud.bio.hydration)}%
                  </div>
                </div>
              </div>
              <div className="border border-[#2e373f] bg-[#141a20] p-3">
                <div className="mb-2 text-[10px] font-bold uppercase text-[#c7b89c]">
                  9-Zone Anatomical Condition
                </div>
                <div className="grid grid-cols-3 gap-2 text-[10px]">
                  {Object.entries(hud.bio.zones).map(([k, zn]) => (
                    <div key={k} className="border border-[#283038] bg-[#0e1318] p-2">
                      <div className="uppercase text-[#a4b0ba]">{k}</div>
                      <div className="font-bold text-[#f0ece3]">
                        {Math.round(zn.hp)}/100
                      </div>
                      {zn.bleeding > 0 && <div className="text-[#eb6358]">BLEEDING</div>}
                      {zn.fractured && <div className="text-[#e6a44e]">FRACTURED</div>}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* ITEM SEARCH CATALOG TAB (CREATIVE ONLY) */}
          {tab === 'catalog' && hud.playMode === 'creative' && !hud.mpConnected && (
            <div className="space-y-3">
              <input
                type="text"
                value={catalogSearch}
                onChange={(e) => setCatalogSearch(e.target.value)}
                placeholder={`Search ${MASTER_CATALOG.length} frontier items, weapons, blocks & consumables...`}
                className="w-full border border-[#3a444d] bg-[#0c1014] px-3 py-2 font-mono text-xs text-[#f0ece3] focus:border-[#d4a259] focus:outline-none"
              />
              <div className="space-y-1.5">
                {filteredCatalog.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between border border-[#262e36] bg-[#13181e] px-3 py-2 font-mono text-[11px]"
                  >
                    <div>
                      <div className="font-bold text-[#ede8de]">{item.name}</div>
                      <div className="text-[9px] text-[#85919b]">{item.code} · {item.category}</div>
                    </div>
                    <span className="text-[10px] text-[#d4a259]">{item.massKg} kg</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
