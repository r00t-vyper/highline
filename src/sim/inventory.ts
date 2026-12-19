/**
 * Split-Grid Inventory & Block Stack System
 *
 * - Dynamic slot capacity driven by equipped Backpack Tier (12 / 18 / 20 / 24 / 32 slots).
 * - 1-slot-per-block-type stackable block inventory (broken/crafted blocks stack up to 64 in one slot).
 * - Supports drag-and-drop swap, stack-merging, and quick-transfer between backpack and ANY container/corpse.
 * - Starts the player after the Plane Crash with ONLY a Crowbar (Empty Hand is always slot 0 on hotbar).
 * - Includes surface footprint eligibility check (`blockLeavesFootprint`).
 */

import { BLOCK_IDS, getBlockCatalogItem, MeleeWeaponId } from './catalog';
import {
  computeGearStats,
  EquipmentPaneSlot,
  EquippedGearLoadout,
  findPreferredPaneSlotForGear,
  GearInstance,
  getGearItem,
  legacyArmorTierToGearId,
  legacyBackpackTierToGearId,
  makeGearInstance,
} from './gearRegistry';
import { ArmorTierId, BackpackTierId, HandheldLightId } from './progression';
import {
  EXPANSION_BLOCK_REGISTRY,
  EXPANSION_ITEM_REGISTRY,
  type ItemConditionMeta,
  type ModularToolBuild,
} from './ironAshfallRegistry';

export type InventoryItemCategory =
  | 'weapon'
  | 'melee'
  | 'ammo'
  | 'block'
  | 'food'
  | 'medical'
  | 'material'
  | 'equipable'
  | 'quest';

export type EquipableItemKind = 'watch' | 'backpack' | 'armor' | 'light';

export interface InventorySlotItem {
  id: string;
  code: string;
  name: string;
  category: InventoryItemCategory;
  quantity: number;
  maxStack: number;
  iconColor: string;
  iconGlyph: string;
  summary: string;
  blockId?: number;
  wytexTileId?: number;
  weaponCode?: string;
  meleeId?: MeleeWeaponId;
  ammoKey?: 'rifle3006' | 'carbine300blk' | 'shotgun12ga' | 'pistol9mm' | 'rimfire22' | 'arrows';
  equipKind?: EquipableItemKind;
  equipValue?: BackpackTierId | ArmorTierId | HandheldLightId | 'watch';
  gearId?: string;
  durability?: number;
  maxDurability?: number;
  weightKg?: number;
  effectKind?:
    | 'bandage'
    | 'splint'
    | 'ki_tablet'
    | 'painkillers'
    | 'cbd_oil'
    | 'rolled_joint'
    | 'psilocybin_mushroom'
    | 'ration'
    | 'huckleberries'
    | 'cooked_meat'
    | 'water_bottle';
  resourceKey?:
    | 'wood'
    | 'lumber'
    | 'stone'
    | 'iron'
    | 'coal'
    | 'lead'
    | 'brass'
    | 'cloth'
    | 'hemp'
    | 'yarrowHerbs'
    | 'berries'
    | 'rawVenison'
    | 'hide'
    | 'feathers'
    | 'mushrooms'
    | 'sticks'
    | 'thatch'
    | 'flint'
    | 'fat'
    | 'bone'
    | 'seasonedWood';
  expansionItemId?: string;
  conditionMeta?: ItemConditionMeta;
  modularTool?: ModularToolBuild;
}

export interface InventoryState {
  capacity: number;
  slots: Array<InventorySlotItem | null>;
}

let nextSlotItemUid = 1;

export function makeSlotItemUid(prefix = 'itm'): string {
  return `${prefix}_${nextSlotItemUid++}`;
}

export function createEmptyGrid(capacity: number): Array<InventorySlotItem | null> {
  return Array.from({ length: Math.max(1, capacity) }, () => null);
}

/**
 * Plane crash starter inventory: ONLY a rugged steel Crowbar + 1 emergency field bandage in jacket pockets.
 */
export function createStarterInventory(capacity = 12): InventoryState {
  const slots = createEmptyGrid(capacity);
  slots[0] = makeMeleeInventoryItem('crowbar');
  slots[1] = makeMedicalInventoryItem('bandage', 1);
  return { capacity, slots };
}

export function makeMeleeInventoryItem(meleeId: MeleeWeaponId): InventorySlotItem {
  const defs: Record<
    MeleeWeaponId,
    { name: string; glyph: string; color: string; summary: string }
  > = {
    empty_hand: {
      name: 'Empty Hands',
      glyph: 'HND',
      color: '#c7a484',
      summary: 'Bare survival hands — fastest sprint & clean interaction.',
    },
    crowbar: {
      name: 'Salvaged Steel Crowbar',
      glyph: 'BAR',
      color: '#a35645',
      summary: 'Pries open crash luggage, breaks planks, and cleaves infected.',
    },
    hatchet: {
      name: 'Camp Hatchet',
      glyph: 'HAT',
      color: '#8c694a',
      summary: 'Fast chopping hatchet for pine logs and close-quarters defense.',
    },
    fire_axe: {
      name: 'Firefighter Axe',
      glyph: 'AXE',
      color: '#b64638',
      summary: 'Heavy two-handed timber axe with devastating charged cleave.',
    },
    spiked_bat: {
      name: 'Spiked Ranch Bat',
      glyph: 'BAT',
      color: '#9c7848',
      summary: 'High-stagger barbed timber bat for crowd control.',
    },
    machete: {
      name: 'Brush Machete',
      glyph: 'MCH',
      color: '#7c8b8e',
      summary: 'Rapid slash blade for tall foliage, hemp, and close defense.',
    },
    pickaxe: {
      name: 'Miner Pickaxe',
      glyph: 'PCK',
      color: '#7c8594',
      summary: 'Fast stone, ore, brick, cinderblock, and vault mining tool.',
    },
    shovel: {
      name: 'Trench Shovel',
      glyph: 'SHV',
      color: '#857463',
      summary: 'Rapidly digs dirt, loam, mud, clay, gravel, and snowdrifts.',
    },
    handsaw: {
      name: 'Carpenter Handsaw',
      glyph: 'SAW',
      color: '#a89268',
      summary: 'Rhythmic push-pull saw that mills logs & planks into extra Milled Lumber.',
    },
    stone_knife: {
      name: 'Knapped Stone Knife',
      glyph: 'KNV',
      color: '#8d8f86',
      summary: 'Crude flint blade lashed to greenwood. Skins hides and cuts tall grass for thatch.',
    },
    stone_hatchet: {
      name: 'Lashed Stone Hatchet',
      glyph: 'SHT',
      color: '#827664',
      summary: 'River-stone head lashed with plant fiber. Reliable early timber chopper.',
    },
    stone_pickaxe: {
      name: 'Lashed Stone Pickaxe',
      glyph: 'SPK',
      color: '#7c7b72',
      summary: 'Chipped flint pick lashed to a straight branch for breaking stone.',
    },
    wooden_spear: {
      name: 'Sharpened Wooden Spear',
      glyph: 'SPR',
      color: '#9c7448',
      summary: 'Fire-hardened thrusting spear with extended reach against infected.',
    },
  };
  const d = defs[meleeId];
  return {
    id: makeSlotItemUid('melee'),
    code: `tool_${meleeId}`,
    name: d.name,
    category: 'melee',
    quantity: 1,
    maxStack: 1,
    iconColor: d.color,
    iconGlyph: d.glyph,
    summary: d.summary,
    meleeId,
  };
}

export function makeWeaponInventoryItem(weaponCode: string, displayName: string): InventorySlotItem {
  const isBow = weaponCode === 'wpn_hunting_bow';
  return {
    id: makeSlotItemUid('wpn'),
    code: weaponCode,
    name: displayName,
    category: 'weapon',
    quantity: 1,
    maxStack: 1,
    iconColor: isBow ? '#6b7e5c' : '#5e6b74',
    iconGlyph: isBow ? 'BOW' : 'GUN',
    summary: isBow
      ? 'Silent compound hunting bow with draw tension & recoverable arrows.'
      : 'Frontier firearm — click Equip or keep in backpack to load into hotbar.',
    weaponCode,
  };
}

export function makeBlockInventoryItem(blockId: number, quantity = 1): InventorySlotItem {
  const cat = getBlockCatalogItem(blockId);
  const name = cat?.name ?? `Block #${blockId}`;
  return {
    id: makeSlotItemUid('blk'),
    code: `block_${blockId}`,
    name,
    category: 'block',
    quantity: Math.max(1, quantity),
    maxStack: 64,
    iconColor: '#6d7768',
    iconGlyph: 'BLK',
    summary: `Placeable building block (1 slot per block type, stacks to 64).`,
    blockId,
    wytexTileId: cat?.voxelBlock?.wytexTileId ?? 0,
  };
}

export function makeMedicalInventoryItem(
  effectKind:
    | 'bandage'
    | 'splint'
    | 'ki_tablet'
    | 'painkillers'
    | 'cbd_oil'
    | 'rolled_joint'
    | 'psilocybin_mushroom'
    | 'ration'
    | 'huckleberries'
    | 'cooked_meat'
    | 'water_bottle',
  quantity = 1,
): InventorySlotItem {
  const table: Record<
    typeof effectKind,
    {
      name: string;
      category: InventoryItemCategory;
      maxStack: number;
      color: string;
      glyph: string;
      summary: string;
    }
  > = {
    bandage: {
      name: 'Hemostatic Bandage',
      category: 'medical',
      maxStack: 8,
      color: '#c75a4e',
      glyph: 'BND',
      summary: 'Stops bleeding across hit zones and restores +420 mL blood.',
    },
    splint: {
      name: 'SAM Field Splint',
      category: 'medical',
      maxStack: 4,
      color: '#c98842',
      glyph: 'SPL',
      summary: 'Stabilizes fractured limbs and restores mobility.',
    },
    ki_tablet: {
      name: 'KI Anti-Rad Tablets',
      category: 'medical',
      maxStack: 8,
      color: '#86b562',
      glyph: 'RAD',
      summary: 'Clears 28 mSv of Continuity Vault reactor & underground radiation.',
    },
    painkillers: {
      name: 'Frontier Painkillers',
      category: 'medical',
      maxStack: 8,
      color: '#d49d56',
      glyph: 'PNK',
      summary: 'Masks limb pain, boosts stamina regen & steadies aim for 60s.',
    },
    cbd_oil: {
      name: 'Hemp CBD Tincture Oil',
      category: 'medical',
      maxStack: 6,
      color: '#6ea86a',
      glyph: 'CBD',
      summary: 'Steady gentle healing (+32 HP over time), lowers heart rate & calms tremors.',
    },
    rolled_joint: {
      name: 'Rolled Hemp Joint',
      category: 'medical',
      maxStack: 8,
      color: '#7da260',
      glyph: 'JNT',
      summary: 'Calms nerves, cuts aim sway & warms morale (-adrenaline, +calm).',
    },
    psilocybin_mushroom: {
      name: 'Psilocybin Meadow Cap',
      category: 'food',
      maxStack: 8,
      color: '#9c78c8',
      glyph: 'SHM',
      summary: 'Heightens perception/focus, boosts color saturation & DOF, +permanent Perception.',
    },
    ration: {
      name: 'Canned Ranch Stew',
      category: 'food',
      maxStack: 6,
      color: '#b87f4a',
      glyph: 'STW',
      summary: 'Hearty frontier ration (+580 kcal, +26% hydration, +0.9°C warmth).',
    },
    huckleberries: {
      name: 'Wild Highline Huckleberries',
      category: 'food',
      maxStack: 16,
      color: '#6b5da8',
      glyph: 'BRY',
      summary: 'Fresh alpine berries (+160 kcal, +18% hydration, +8 HP).',
    },
    cooked_meat: {
      name: 'Seared Venison Jerky',
      category: 'food',
      maxStack: 10,
      color: '#9e533c',
      glyph: 'JKY',
      summary: 'Smoked backcountry meat (+640 kcal, +24 HP, +0.7°C warmth).',
    },
    water_bottle: {
      name: 'Snowmelt Canteen',
      category: 'food',
      maxStack: 4,
      color: '#4e8bb0',
      glyph: 'H2O',
      summary: 'Clean mountain water (+42% hydration).',
    },
  };
  const d = table[effectKind];
  return {
    id: makeSlotItemUid('med'),
    code: `use_${effectKind}`,
    name: d.name,
    category: d.category,
    quantity: Math.max(1, quantity),
    maxStack: d.maxStack,
    iconColor: d.color,
    iconGlyph: d.glyph,
    summary: d.summary,
    effectKind,
  };
}

export function makeGearInventoryItem(gearId: string, durabilityOverride?: number): InventorySlotItem {
  const def = getGearItem(gearId);
  if (!def) {
    return makeEquipableInventoryItem('armor', 'flannel', gearId, 'Frontier wearable item.');
  }
  const maxD = def.maxDurability;
  const dur =
    typeof durabilityOverride === 'number'
      ? Math.max(1, Math.min(maxD, Math.round(durabilityOverride)))
      : def.durability;
  const equipKind: EquipableItemKind | undefined =
    def.slot === 'watch'
      ? 'watch'
      : def.slot === 'backpack'
        ? 'backpack'
        : def.legacyArmorTier
          ? 'armor'
          : undefined;
  const equipValue =
    def.slot === 'watch'
      ? 'watch'
      : def.legacyBackpackTier ?? def.legacyArmorTier;
  return {
    id: makeSlotItemUid('gear'),
    code: `gear_${def.id}`,
    name: def.name,
    category: 'equipable',
    quantity: 1,
    maxStack: 1,
    iconColor: def.tintColor,
    iconGlyph: def.shortTag,
    summary: def.summary,
    equipKind,
    equipValue,
    gearId: def.id,
    durability: dur,
    maxDurability: maxD,
    weightKg: def.weight,
  };
}

export function makeEquipableInventoryItem(
  equipKind: EquipableItemKind,
  equipValue: BackpackTierId | ArmorTierId | HandheldLightId | 'watch',
  name: string,
  summary: string,
): InventorySlotItem {
  const colorMap: Record<EquipableItemKind, string> = {
    watch: '#d1b262',
    backpack: '#7c6a4a',
    armor: '#5b6e66',
    light: '#64c27c',
  };
  const glyphMap: Record<EquipableItemKind, string> = {
    watch: 'CLK',
    backpack: 'PAK',
    armor: 'ARM',
    light: 'LGT',
  };
  const gearId =
    equipKind === 'watch'
      ? 'field_wristwatch'
      : equipKind === 'backpack'
        ? legacyBackpackTierToGearId(equipValue as BackpackTierId) ?? undefined
        : equipKind === 'armor'
          ? legacyArmorTierToGearId(equipValue as ArmorTierId)
          : undefined;
  const gearDef = gearId ? getGearItem(gearId) : null;
  return {
    id: makeSlotItemUid('eq'),
    code: gearDef ? `gear_${gearDef.id}` : `eq_${equipKind}_${equipValue}`,
    name,
    category: 'equipable',
    quantity: 1,
    maxStack: 1,
    iconColor: gearDef ? gearDef.tintColor : colorMap[equipKind],
    iconGlyph: gearDef ? gearDef.shortTag : glyphMap[equipKind],
    summary,
    equipKind,
    equipValue,
    gearId: gearDef?.id,
    durability: gearDef?.durability,
    maxDurability: gearDef?.maxDurability,
    weightKg: gearDef?.weight,
  };
}

export function makeBedrollInventoryItem(): InventorySlotItem {
  return {
    id: makeSlotItemUid('bedroll'),
    code: 'deploy_bedroll',
    name: 'Canvas Survival Bedroll',
    category: 'material',
    quantity: 1,
    maxStack: 1,
    iconColor: '#5e704c',
    iconGlyph: 'BED',
    summary: 'Portable canvas sleeping bag. Select and Right-Click/Use to pitch on the ground, [F] to sleep, [G] to roll back up.',
  };
}

export function makeAmmoInventoryItem(
  ammoKey: 'rifle3006' | 'carbine300blk' | 'shotgun12ga' | 'pistol9mm' | 'rimfire22' | 'arrows',
  quantity: number,
): InventorySlotItem {
  const labels: Record<typeof ammoKey, { name: string; glyph: string; color: string }> = {
    rifle3006: { name: '.30-06 / 7.62 Rifle Rounds', glyph: '306', color: '#c49d56' },
    carbine300blk: { name: '5.56 / .300 Carbine Rounds', glyph: '556', color: '#a89652' },
    shotgun12ga: { name: '12ga Buckshot Shells', glyph: '12G', color: '#b84c3c' },
    pistol9mm: { name: '9mm / .357 Sidearm Rounds', glyph: '9MM', color: '#ba8c52' },
    rimfire22: { name: '.22 LR Trail Rounds', glyph: '.22', color: '#9c9264' },
    arrows: { name: 'Broadhead Hunting Arrows', glyph: 'ARW', color: '#6b8e5e' },
  };
  const d = labels[ammoKey];
  return {
    id: makeSlotItemUid('ammo'),
    code: `ammo_${ammoKey}`,
    name: d.name,
    category: 'ammo',
    quantity: Math.max(1, quantity),
    maxStack: 60,
    iconColor: d.color,
    iconGlyph: d.glyph,
    summary: `Ammunition stack — click Use or drag into backpack to add to ammo reserves.`,
    ammoKey,
  };
}

export function makeMaterialInventoryItem(
  resourceKey: NonNullable<InventorySlotItem['resourceKey']>,
  name: string,
  quantity: number,
  color = '#8a7a62',
  glyph = 'MAT',
): InventorySlotItem {
  return {
    id: makeSlotItemUid('mat'),
    code: `mat_${resourceKey}`,
    name,
    category: 'material',
    quantity: Math.max(1, quantity),
    maxStack: 48,
    iconColor: color,
    iconGlyph: glyph,
    summary: `Crafting & survival material (${name}).`,
    resourceKey,
  };
}

export function makeQuestInventoryItem(code: string, name: string, summary: string): InventorySlotItem {
  return {
    id: makeSlotItemUid('qst'),
    code,
    name,
    category: 'quest',
    quantity: 1,
    maxStack: 4,
    iconColor: '#d4a84c',
    iconGlyph: 'QST',
    summary,
  };
}

/**
 * Adds an item into a slot grid, stacking with matching `code` up to `maxStack` first,
 * then filling the first empty slot. Returns leftover quantity that could not fit.
 */
export function addItemToGrid(
  slots: Array<InventorySlotItem | null>,
  item: InventorySlotItem,
): number {
  let remaining = item.quantity;
  if (item.maxStack > 1) {
    for (let i = 0; i < slots.length && remaining > 0; i++) {
      const existing = slots[i];
      if (existing && existing.code === item.code && existing.quantity < existing.maxStack) {
        const take = Math.min(remaining, existing.maxStack - existing.quantity);
        existing.quantity += take;
        remaining -= take;
      }
    }
  }
  while (remaining > 0) {
    const emptyIdx = slots.findIndex((s) => s === null);
    if (emptyIdx === -1) break;
    const put = Math.min(remaining, item.maxStack);
    slots[emptyIdx] = {
      ...item,
      id: makeSlotItemUid('itm'),
      quantity: put,
    };
    remaining -= put;
  }
  return remaining;
}

export function removeItemCodeFromGrid(
  slots: Array<InventorySlotItem | null>,
  code: string,
  amount = 1,
): number {
  let needed = amount;
  for (let i = 0; i < slots.length && needed > 0; i++) {
    const s = slots[i];
    if (!s || s.code !== code) continue;
    const take = Math.min(needed, s.quantity);
    s.quantity -= take;
    needed -= take;
    if (s.quantity <= 0) slots[i] = null;
  }
  return amount - needed;
}

/**
 * Unturned / EFT Drag-and-Drop transfer between any two grids (or within the same grid).
 * - If destination is empty -> moves item.
 * - If destination has same `code` and stackable -> merges up to `maxStack`.
 * - Otherwise -> swaps the two slots cleanly.
 */
export function transferBetweenSlotGrids(
  fromGrid: Array<InventorySlotItem | null>,
  fromIdx: number,
  toGrid: Array<InventorySlotItem | null>,
  toIdx: number,
): boolean {
  if (fromIdx < 0 || fromIdx >= fromGrid.length || toIdx < 0 || toIdx >= toGrid.length) {
    return false;
  }
  if (fromGrid === toGrid && fromIdx === toIdx) return false;
  const src = fromGrid[fromIdx];
  if (!src) return false;
  const dst = toGrid[toIdx];

  if (!dst) {
    toGrid[toIdx] = src;
    fromGrid[fromIdx] = null;
    return true;
  }

  if (dst.code === src.code && dst.maxStack > 1 && dst.quantity < dst.maxStack) {
    const room = dst.maxStack - dst.quantity;
    const moved = Math.min(room, src.quantity);
    dst.quantity += moved;
    src.quantity -= moved;
    if (src.quantity <= 0) fromGrid[fromIdx] = null;
    return true;
  }

  // Swap slots
  toGrid[toIdx] = src;
  fromGrid[fromIdx] = dst;
  return true;
}

/**
 * Quick-moves a slot item from one grid to the first stackable/empty slot in the destination grid.
 */
export function quickTransferSlot(
  fromGrid: Array<InventorySlotItem | null>,
  fromIdx: number,
  toGrid: Array<InventorySlotItem | null>,
): boolean {
  const src = fromGrid[fromIdx];
  if (!src) return false;
  const leftover = addItemToGrid(toGrid, src);
  if (leftover === src.quantity) return false;
  if (leftover <= 0) {
    fromGrid[fromIdx] = null;
  } else {
    src.quantity = leftover;
  }
  return true;
}

export function resizeInventoryCapacity(inv: InventoryState, newCapacity: number): InventorySlotItem[] {
  const clamped = Math.max(12, Math.min(40, newCapacity));
  const overflow: InventorySlotItem[] = [];
  if (clamped > inv.slots.length) {
    while (inv.slots.length < clamped) inv.slots.push(null);
  } else if (clamped < inv.slots.length) {
    // First compact any trailing-slot items into open holes within [0 .. clamped - 1]
    for (let i = clamped; i < inv.slots.length; i++) {
      const itm = inv.slots[i];
      if (!itm) continue;
      inv.slots[i] = null;
      const holeIdx = inv.slots.findIndex((s, idx) => idx < clamped && s === null);
      if (holeIdx !== -1) {
        inv.slots[holeIdx] = itm;
      } else {
        overflow.push(itm);
      }
    }
    inv.slots.length = clamped;
  }
  inv.capacity = clamped;
  return overflow;
}

export interface GearSwapResult {
  ok: boolean;
  reason?: string;
  overflow: InventorySlotItem[];
}

export function resolveItemGearId(item: InventorySlotItem): string | null {
  if (item.gearId && getGearItem(item.gearId)) return item.gearId;
  if (item.equipKind === 'watch') return 'field_wristwatch';
  if (item.equipKind === 'backpack' && item.equipValue) {
    return legacyBackpackTierToGearId(item.equipValue as BackpackTierId);
  }
  if (item.equipKind === 'armor' && item.equipValue) {
    return legacyArmorTierToGearId(item.equipValue as ArmorTierId);
  }
  return null;
}

/**
 * Equips a gear item from `inv.slots[invIdx]` into `targetSlot` (or its preferred slot).
 * Compacts items into remaining space cleanly and returns any `overflow` when capacity shrinks
 * so callers can drop overflow on the ground or block instead of deleting items!
 */
export function equipGearFromInventorySlot(
  inv: InventoryState,
  equipped: EquippedGearLoadout,
  invIdx: number,
  targetSlot?: EquipmentPaneSlot,
  enduranceLevel = 0,
): GearSwapResult {
  if (invIdx < 0 || invIdx >= inv.slots.length) {
    return { ok: false, reason: 'Invalid slot.', overflow: [] };
  }
  const src = inv.slots[invIdx];
  if (!src) return { ok: false, reason: 'Empty slot.', overflow: [] };
  const gearId = resolveItemGearId(src);
  const def = getGearItem(gearId);
  if (!def) return { ok: false, reason: 'Item is not wearable gear.', overflow: [] };

  const paneSlot = targetSlot ?? findPreferredPaneSlotForGear(equipped, def.id);
  if (!paneSlot) return { ok: false, reason: 'No compatible gear slot.', overflow: [] };
  const isTrinketPane =
    paneSlot === 'trinket1' || paneSlot === 'trinket2' || paneSlot === 'trinket3' || paneSlot === 'trinket4';
  if (isTrinketPane ? def.slot !== 'trinket' : def.slot !== paneSlot) {
    return { ok: false, reason: `${def.name} cannot be worn in ${paneSlot}.`, overflow: [] };
  }

  const prevInst = equipped[paneSlot];
  const nextInst = makeGearInstance(def.id, src.durability);
  if (!nextInst) return { ok: false, reason: 'Invalid gear definition.', overflow: [] };

  // Put displaced gear item back into the source inventory slot cleanly before capacity resize
  inv.slots[invIdx] = prevInst ? makeGearInventoryItem(prevInst.gearId, prevInst.durability) : null;
  equipped[paneSlot] = nextInst;

  const stats = computeGearStats(equipped, enduranceLevel);
  const overflow = resizeInventoryCapacity(inv, stats.inventoryCapacity);
  return { ok: true, overflow };
}

/**
 * Moves worn gear from `equipped[paneSlot]` back into `inv`.
 * Handles backpack downsizing safely: moves displaced items into open holes first and returns any genuine overflow.
 */
export function unequipGearSlotToInventory(
  inv: InventoryState,
  equipped: EquippedGearLoadout,
  paneSlot: EquipmentPaneSlot,
  preferredInvIdx?: number,
  enduranceLevel = 0,
): GearSwapResult {
  const prevInst = equipped[paneSlot];
  if (!prevInst) return { ok: false, reason: 'Slot already empty.', overflow: [] };
  const gearInvItem = makeGearInventoryItem(prevInst.gearId, prevInst.durability);

  // Simulate post-unequip capacity first so we don't trap an item beyond the shrunk grid
  equipped[paneSlot] = null;
  const stats = computeGearStats(equipped, enduranceLevel);
  const targetCap = stats.inventoryCapacity;

  // Try placing into preferred slot if within targetCap, else first free hole inside [0..targetCap-1]
  let placed = false;
  if (
    typeof preferredInvIdx === 'number' &&
    preferredInvIdx >= 0 &&
    preferredInvIdx < targetCap &&
    inv.slots[preferredInvIdx] === null
  ) {
    inv.slots[preferredInvIdx] = gearInvItem;
    placed = true;
  } else {
    for (let i = 0; i < targetCap; i++) {
      if (inv.slots[i] === null) {
        inv.slots[i] = gearInvItem;
        placed = true;
        break;
      }
    }
  }

  const overflow = resizeInventoryCapacity(inv, targetCap);
  if (!placed) {
    overflow.unshift(gearInvItem);
  }
  return { ok: true, overflow };
}

export function getBlockInventoryStacks(inv: InventoryState): InventorySlotItem[] {
  return inv.slots.filter(
    (s): s is InventorySlotItem => s !== null && s.category === 'block' && typeof s.blockId === 'number',
  );
}

/**
 * Only soft/deformable outdoor terrain blocks leave visible footprints!
 * Hard stone, concrete, planks, metal, and asphalt never leave bootprints.
 */
export function blockLeavesFootprint(blockId: number): boolean {
  return (
    blockId === BLOCK_IDS.HIGH_PLAINS_LOAM ||
    blockId === BLOCK_IDS.SANDY_SAGE_SOIL ||
    blockId === BLOCK_IDS.MEADOW_SOD ||
    blockId === BLOCK_IDS.PINE_DUFF ||
    blockId === BLOCK_IDS.WET_BENTONITE_CLAY ||
    blockId === BLOCK_IDS.DRY_BENTONITE_CLAY ||
    blockId === BLOCK_IDS.RIVER_SILT ||
    blockId === BLOCK_IDS.RED_DESERT_SAND ||
    blockId === BLOCK_IDS.CREEK_GRAVEL ||
    blockId === BLOCK_IDS.SNOW_DRIFT ||
    blockId === BLOCK_IDS.PACKED_SNOW ||
    blockId === BLOCK_IDS.VOLCANIC_ASH ||
    blockId === BLOCK_IDS.CHARRED_DUFF ||
    blockId === BLOCK_IDS.PEAT_MOSS ||
    blockId === BLOCK_IDS.PACKED_RANCH_DIRT
  );
}

export function makeExpansionInventoryItem(expansionItemId: string, quantity = 1): InventorySlotItem | null {
  const def = EXPANSION_ITEM_REGISTRY[expansionItemId];
  if (def) {
    const categoryMap: Record<string, InventoryItemCategory> = {
      raw_material: 'material',
      medical: 'medical',
      food_water: 'food',
      tool_utility: 'material',
      armor_clothing: 'equipable',
      melee_weapon: 'melee',
      firearm: 'weapon',
      ammo_variant: 'ammo',
      attachment: 'material',
    };
    return {
      id: makeSlotItemUid('ash'),
      code: def.id,
      name: def.name,
      category: categoryMap[def.category] ?? 'material',
      quantity: Math.max(1, Math.min(def.stackSize || 1, quantity)),
      maxStack: Math.max(1, def.stackSize || 1),
      iconColor: def.iconSpec?.primaryHex ?? '#8b7355',
      iconGlyph: (def.shortTag || 'ASH').slice(0, 4).toUpperCase(),
      summary: def.description,
      weightKg: def.weightKg,
      expansionItemId: def.id,
    };
  }
  const blk = EXPANSION_BLOCK_REGISTRY[expansionItemId];
  if (blk) {
    return {
      id: makeSlotItemUid('ashb'),
      code: blk.id,
      name: blk.name,
      category: 'block',
      quantity: Math.max(1, Math.min(64, quantity)),
      maxStack: 64,
      iconColor: '#6d7768',
      iconGlyph: 'BLK',
      summary: blk.description,
      weightKg: 1.5,
      expansionItemId: blk.id,
    };
  }
  return null;
}

