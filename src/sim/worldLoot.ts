/**
 * Ground Firearms, EFT Container & Corpse Loot Grids (All 13 Hero Weapons)
 *
 * - Supports all 13 flagship Wyoming firearms + compound bow from the 2,000-item Master Catalog.
 * - Generates Unturned/EFT grid loot arrays for every container tier (crash luggage, house dresser,
 *   gun shop rack, vault locker, ambulance cabinet, weed farm stash, campsite pack) AND fallen corpses
 *   (zombies, uranium ghouls, raiders, deer, elk, cows, wolves, spiders).
 */

import { BLOCK_IDS, MeleeWeaponId } from './catalog';
import { InfectedArchetypeId, ZOMBIE_OUTFITS, ZombieOutfitId } from './infected';
import {
  addItemToGrid,
  createEmptyGrid,
  InventorySlotItem,
  makeAmmoInventoryItem,
  makeBlockInventoryItem,
  makeEquipableInventoryItem,
  makeGearInventoryItem,
  makeMaterialInventoryItem,
  makeMedicalInventoryItem,
  makeMeleeInventoryItem,
  makeQuestInventoryItem,
  makeWeaponInventoryItem,
} from './inventory';
import {
  computeDismantleYield,
  EXPANSION_ITEM_REGISTRY,
  ExpansionBiomeId,
  rollExpansionBiomeLoot,
} from './ironAshfallRegistry';

export type WorldLootKind = 'gun' | 'ammo' | 'medkit' | 'bandage' | 'ration' | 'scrap';

export interface WorldLootItem {
  id: number;
  kind: WorldLootKind;
  x: number;
  y: number;
  z: number;
  yaw: number;
  label: string;
  weaponCode?: string;
  ammoInMag?: number;
  reserveAmmo?: number;
  ammoAmount?: number;
  expansionItemId?: string;
  expansionQty?: number;
  pickedUp: boolean;
}

let nextLootId = 1;

export function createWorldLootItem(params: Omit<WorldLootItem, 'id' | 'pickedUp'>): WorldLootItem {
  return {
    id: nextLootId++,
    pickedUp: false,
    ...params,
  };
}

export const HERO_WEAPON_CODES: readonly string[] = [
  'wpn_ranch_3006_bolt',
  'wpn_300blk_suppressed',
  'wpn_12ga_pump',
  'wpn_3030_lever',
  'wpn_357_revolver',
  'wpn_ar15_556',
  'wpn_9mm_pistol',
  'wpn_mp5_smg',
  'wpn_dbl_12ga',
  'wpn_22lr_trail',
  'wpn_trench_1897',
  'wpn_akm_762',
  'wpn_hunting_bow',
];

export const LOOTABLE_FIREARM_CODES: readonly string[] = HERO_WEAPON_CODES;

export const FIREARM_DISPLAY_LABELS: Record<string, string> = {
  wpn_ranch_3006_bolt: 'Model 70 .30-06 Bolt Rifle',
  wpn_300blk_suppressed: 'Suppressed .300 BLK Carbine',
  wpn_12ga_pump: '870 12ga Pump Shotgun',
  wpn_3030_lever: 'Model 94 .30-30 Lever Carbine',
  wpn_357_revolver: 'Security-Six .357 Revolver',
  wpn_ar15_556: 'Guardline 5.56mm Carbine',
  wpn_9mm_pistol: 'M9 9mm Field Pistol',
  wpn_mp5_smg: 'MP5A3 9mm Submachine Gun',
  wpn_dbl_12ga: 'Coach 12ga Double-Barrel',
  wpn_22lr_trail: '.22 LR Trail Carbine',
  wpn_trench_1897: 'Model 1897 Trench 12ga',
  wpn_akm_762: 'AKM 7.62×39mm Rifle',
  wpn_hunting_bow: 'Compound Hunting Bow',
};

export const FIREARM_HOTBAR_LABELS: Record<string, string> = {
  wpn_ranch_3006_bolt: '.30-06 Bolt',
  wpn_300blk_suppressed: '.300 BLK Sup',
  wpn_12ga_pump: '12ga Pump',
  wpn_3030_lever: '.30-30 Lever',
  wpn_357_revolver: '.357 Rev',
  wpn_ar15_556: '5.56 Guard',
  wpn_9mm_pistol: '9mm Pistol',
  wpn_mp5_smg: 'MP5 SMG',
  wpn_dbl_12ga: 'Coach 12ga',
  wpn_22lr_trail: '.22 Trail',
  wpn_trench_1897: '1897 Trench',
  wpn_akm_762: 'AKM 7.62',
  wpn_hunting_bow: 'Hunting Bow',
};

function seededRand(seed: number): () => number {
  let s = (seed ^ 0x9e3779b9) >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export type ContainerLootTier =
  | 'crash_luggage'
  | 'house_dresser'
  | 'kitchen_fridge'
  | 'shed_toolbox'
  | 'campsite_pack'
  | 'gun_shop'
  | 'grocery_shelf'
  | 'ambulance_med'
  | 'weed_stash'
  | 'silo_crate'
  | 'vault_locker'
  | 'raider_cache'
  | 'car_pickup'
  | 'car_sedan'
  | 'car_ambulance';

export function generateContainerLootGrid(
  tier: ContainerLootTier,
  seed: number,
  slotsCount = 12,
): Array<InventorySlotItem | null> {
  const rng = seededRand(seed);
  const grid = createEmptyGrid(slotsCount);

  const pick = <T,>(arr: readonly T[]): T => arr[Math.floor(rng() * arr.length)];

  if (tier === 'crash_luggage') {
    // Crash site luggage guarantees vital early survival supplies + chance for Field Wristwatch & Flashlight!
    if (rng() < 0.65) {
      addItemToGrid(
        grid,
        makeEquipableInventoryItem(
          'watch',
          'watch',
          'Field Wristwatch',
          'Equip to reveal Frontier Clock & 8-Phase Moon indicator on your HUD.',
        ),
      );
    }
    if (rng() < 0.55) {
      addItemToGrid(
        grid,
        makeEquipableInventoryItem(
          'light',
          rng() < 0.5 ? 'flashlight' : 'glowstick_green',
          rng() < 0.5 ? 'Field Flashlight' : 'Chem-Light Glowstick (Green)',
          'Press [L] to walk around illuminating dark nights, caves, and vaults.',
        ),
      );
    }
    if (rng() < 0.45) {
      addItemToGrid(
        grid,
        makeEquipableInventoryItem(
          'backpack',
          'daypack',
          'Canvas Trail Daypack',
          'Expands backpack capacity to 18 EFT slots.',
        ),
      );
    }
    if (rng() < 0.38) addItemToGrid(grid, makeGearInventoryItem(rng() < 0.5 ? 'wool_beanie' : 'bandana_mask'));
    if (rng() < 0.25) addItemToGrid(grid, makeGearInventoryItem('brass_compass'));
    addItemToGrid(grid, makeMedicalInventoryItem('ration', 1 + (rng() < 0.4 ? 1 : 0)));
    addItemToGrid(grid, makeMedicalInventoryItem('water_bottle', 1));
    if (rng() < 0.5) addItemToGrid(grid, makeMedicalInventoryItem('bandage', 2));
    if (rng() < 0.35) addItemToGrid(grid, makeMeleeInventoryItem('hatchet'));
    if (rng() < 0.35) {
      const wpn = rng() < 0.5 ? 'wpn_9mm_pistol' : 'wpn_22lr_trail';
      addItemToGrid(grid, makeWeaponInventoryItem(wpn, FIREARM_DISPLAY_LABELS[wpn]));
      addItemToGrid(grid, makeAmmoInventoryItem(wpn === 'wpn_9mm_pistol' ? 'pistol9mm' : 'rimfire22', 14));
    }
    return grid;
  }

  if (tier === 'ambulance_med') {
    addItemToGrid(
      grid,
      makeQuestInventoryItem(
        'quest_carol_medcase',
        'Sealed Trauma Medcase',
        "Carol's clinic insulin & antibiotics salvaged from the roadside ambulance.",
      ),
    );
    addItemToGrid(grid, makeMedicalInventoryItem('bandage', 3));
    addItemToGrid(grid, makeMedicalInventoryItem('splint', 2));
    addItemToGrid(grid, makeMedicalInventoryItem('painkillers', 3));
    addItemToGrid(grid, makeMedicalInventoryItem('ki_tablet', 2));
    addItemToGrid(
      grid,
      makeEquipableInventoryItem(
        'light',
        'glowstick_amber',
        'Chem-Light Glowstick (Amber)',
        'Emergency amber chem-light for [L] walk-around illumination.',
      ),
    );
    return grid;
  }

  if (tier === 'vault_locker') {
    const highWeapons = ['wpn_akm_762', 'wpn_mp5_smg', 'wpn_ar15_556', 'wpn_300blk_suppressed', 'wpn_trench_1897'];
    const wpn = pick(highWeapons);
    addItemToGrid(grid, makeWeaponInventoryItem(wpn, FIREARM_DISPLAY_LABELS[wpn]));
    addItemToGrid(grid, makeAmmoInventoryItem('rifle3006', 24));
    addItemToGrid(grid, makeAmmoInventoryItem('carbine300blk', 30));
    addItemToGrid(grid, makeAmmoInventoryItem('shotgun12ga', 16));
    addItemToGrid(
      grid,
      makeEquipableInventoryItem(
        'armor',
        rng() < 0.5 ? 'plate_carrier' : 'hazmat_suit',
        rng() < 0.5 ? 'Vault Ceramic Plate Carrier' : 'NBC Lead-Lined Hazmat Suit',
        'High-grade bunker protection against rifle fire and Vault Reactor Shelter radiation.',
      ),
    );
    addItemToGrid(
      grid,
      makeEquipableInventoryItem(
        'backpack',
        'alpine_pack',
        'Expedition Alpine Pack',
        'Top-tier 32-slot frame pack for long frontier expeditions.',
      ),
    );
    addItemToGrid(
      grid,
      makeEquipableInventoryItem(
        'watch',
        'watch',
        'Field Wristwatch',
        'Equip to display frontier clock & lunar cycle on HUD.',
      ),
    );
    addItemToGrid(grid, makeGearInventoryItem(rng() < 0.5 ? 'ballistic_helmet' : 'respirator_mask'));
    if (rng() < 0.55) addItemToGrid(grid, makeGearInventoryItem(rng() < 0.5 ? 'combat_boots' : 'cargo_pants'));
    if (rng() < 0.45) addItemToGrid(grid, makeGearInventoryItem(rng() < 0.5 ? 'lead_locket' : 'miners_charm'));
    addItemToGrid(grid, makeMedicalInventoryItem('ki_tablet', 4));
    addItemToGrid(grid, makeMedicalInventoryItem('painkillers', 3));
    return grid;
  }

  if (tier === 'gun_shop') {
    const gunPool = [
      'wpn_ranch_3006_bolt',
      'wpn_3030_lever',
      'wpn_12ga_pump',
      'wpn_dbl_12ga',
      'wpn_357_revolver',
      'wpn_22lr_trail',
      'wpn_trench_1897',
      'wpn_hunting_bow',
    ];
    const wpn = pick(gunPool);
    addItemToGrid(grid, makeWeaponInventoryItem(wpn, FIREARM_DISPLAY_LABELS[wpn]));
    addItemToGrid(grid, makeAmmoInventoryItem('rifle3006', 15));
    addItemToGrid(grid, makeAmmoInventoryItem('shotgun12ga', 12));
    addItemToGrid(grid, makeAmmoInventoryItem('pistol9mm', 18));
    addItemToGrid(grid, makeAmmoInventoryItem('arrows', 12));
    if (rng() < 0.45) {
      addItemToGrid(
        grid,
        makeEquipableInventoryItem(
          'armor',
          'kevlar_vest',
          'County Sheriff Kevlar Vest',
          'Ballistic vest protecting thorax and abdomen.',
        ),
      );
    }
    return grid;
  }

  if (tier === 'weed_stash') {
    addItemToGrid(grid, makeMaterialInventoryItem('hemp', 'Wild Hemp Fiber', 5 + Math.floor(rng() * 5), '#6b9452', 'HMP'));
    addItemToGrid(grid, makeMedicalInventoryItem('rolled_joint', 2 + Math.floor(rng() * 2)));
    addItemToGrid(grid, makeMedicalInventoryItem('cbd_oil', 1 + (rng() < 0.5 ? 1 : 0)));
    if (rng() < 0.4) {
      addItemToGrid(grid, makeMedicalInventoryItem('psilocybin_mushroom', 2));
    }
    if (rng() < 0.45) {
      const wpn = rng() < 0.5 ? 'wpn_dbl_12ga' : 'wpn_akm_762';
      addItemToGrid(grid, makeWeaponInventoryItem(wpn, FIREARM_DISPLAY_LABELS[wpn]));
      addItemToGrid(grid, makeAmmoInventoryItem(wpn === 'wpn_dbl_12ga' ? 'shotgun12ga' : 'rifle3006', 12));
    }
    return grid;
  }

  if (tier === 'shed_toolbox' || tier === 'silo_crate') {
    const tools: MeleeWeaponId[] = ['pickaxe', 'shovel', 'handsaw', 'hatchet', 'fire_axe', 'machete'];
    addItemToGrid(grid, makeMeleeInventoryItem(pick(tools)));
    addItemToGrid(grid, makeMaterialInventoryItem('iron', 'Iron Scrap', 3 + Math.floor(rng() * 4), '#7a828a', 'IRN'));
    addItemToGrid(grid, makeMaterialInventoryItem('lumber', 'Milled Lumber', 4 + Math.floor(rng() * 4), '#a38258', 'LMB'));
    addItemToGrid(grid, makeBlockInventoryItem(BLOCK_IDS.WOOD_LADDER, 3));
    if (rng() < 0.5) {
      addItemToGrid(
        grid,
        makeEquipableInventoryItem(
          'light',
          rng() < 0.5 ? 'flashlight' : 'hand_torch',
          rng() < 0.5 ? 'Field Flashlight' : 'Pitch Pine Hand Torch',
          'Press [L] to carry handheld illumination.',
        ),
      );
    }
    if (rng() < 0.35) addItemToGrid(grid, makeGearInventoryItem('hard_hat'));
    return grid;
  }

  if (tier === 'grocery_shelf' || tier === 'kitchen_fridge') {
    addItemToGrid(grid, makeMedicalInventoryItem('ration', 2 + Math.floor(rng() * 2)));
    addItemToGrid(grid, makeMedicalInventoryItem('water_bottle', 1 + (rng() < 0.5 ? 1 : 0)));
    addItemToGrid(grid, makeMedicalInventoryItem('huckleberries', 3));
    if (rng() < 0.45) addItemToGrid(grid, makeMedicalInventoryItem('cooked_meat', 2));
    if (rng() < 0.35) addItemToGrid(grid, makeMedicalInventoryItem('painkillers', 1));
    return grid;
  }

  if (tier === 'raider_cache' || tier === 'campsite_pack') {
    if (rng() < 0.55) {
      const wpn = pick(['wpn_3030_lever', 'wpn_akm_762', 'wpn_hunting_bow', 'wpn_9mm_pistol', 'wpn_trench_1897']);
      addItemToGrid(grid, makeWeaponInventoryItem(wpn, FIREARM_DISPLAY_LABELS[wpn]));
    }
    addItemToGrid(grid, makeAmmoInventoryItem(pick(['rifle3006', 'pistol9mm', 'shotgun12ga', 'arrows']), 10 + Math.floor(rng() * 10)));
    addItemToGrid(grid, makeMedicalInventoryItem('bandage', 1 + (rng() < 0.4 ? 1 : 0)));
    addItemToGrid(grid, makeMedicalInventoryItem('cooked_meat', 1));
    if (rng() < 0.35) {
      addItemToGrid(
        grid,
        makeEquipableInventoryItem(
          'backpack',
          tier === 'raider_cache' ? 'tactical_pack' : 'daypack',
          tier === 'raider_cache' ? 'Guard Tactical Pack' : 'Canvas Trail Daypack',
          'Expands backpack slot capacity.',
        ),
      );
    }
    if (rng() < 0.35) {
      addItemToGrid(grid, makeGearInventoryItem(tier === 'raider_cache' ? 'ballistic_helmet' : 'elk_talisman'));
    }
    return grid;
  }

  if (tier === 'car_pickup' || tier === 'car_sedan' || tier === 'car_ambulance') {
    if (tier === 'car_ambulance') {
      addItemToGrid(grid, makeMedicalInventoryItem('bandage', 2 + Math.floor(rng() * 2)));
      addItemToGrid(grid, makeMedicalInventoryItem('splint', 1 + (rng() < 0.5 ? 1 : 0)));
      addItemToGrid(grid, makeMedicalInventoryItem('painkillers', 2));
      addItemToGrid(grid, makeMedicalInventoryItem('ki_tablet', 1));
      addItemToGrid(grid, makeMaterialInventoryItem('iron', 'Salvaged Auto Scrap', 2 + Math.floor(rng() * 2), '#7a828a', 'IRN'));
      if (rng() < 0.5) {
        addItemToGrid(
          grid,
          makeEquipableInventoryItem('light', 'flashlight', 'EMT Field Flashlight', 'Press [L] to illuminate dark nights and caves.'),
        );
      }
      return grid;
    }
    if (tier === 'car_pickup') {
      addItemToGrid(grid, makeMaterialInventoryItem('iron', 'Truck Scrap & Bolts', 3 + Math.floor(rng() * 3), '#7a828a', 'IRN'));
      addItemToGrid(grid, makeMeleeInventoryItem(rng() < 0.5 ? 'crowbar' : 'hatchet'));
      if (rng() < 0.65) addItemToGrid(grid, makeMedicalInventoryItem('ration', 1));
      if (rng() < 0.55) addItemToGrid(grid, makeMedicalInventoryItem('water_bottle', 1));
      if (rng() < 0.45) addItemToGrid(grid, makeAmmoInventoryItem(rng() < 0.5 ? 'shotgun12ga' : 'rifle3006', 8 + Math.floor(rng() * 6)));
      if (rng() < 0.25) {
        const wpn = rng() < 0.5 ? 'wpn_3030_lever' : 'wpn_12ga_pump';
        addItemToGrid(grid, makeWeaponInventoryItem(wpn, FIREARM_DISPLAY_LABELS[wpn]));
      }
      return grid;
    }
    // car_sedan
    addItemToGrid(grid, makeMaterialInventoryItem('cloth', 'Seat Upholstery Cloth', 2 + Math.floor(rng() * 2), '#a89c88', 'CLT'));
    addItemToGrid(grid, makeMaterialInventoryItem('iron', 'Car Trunk Scrap', 2 + Math.floor(rng() * 2), '#7a828a', 'IRN'));
    if (rng() < 0.65) addItemToGrid(grid, makeMedicalInventoryItem('water_bottle', 1));
    if (rng() < 0.55) addItemToGrid(grid, makeMedicalInventoryItem('bandage', 1));
    if (rng() < 0.45) addItemToGrid(grid, makeMedicalInventoryItem('ration', 1));
    if (rng() < 0.35) addItemToGrid(grid, makeAmmoInventoryItem('pistol9mm', 8 + Math.floor(rng() * 8)));
    if (rng() < 0.22) {
      addItemToGrid(grid, makeWeaponInventoryItem('wpn_9mm_pistol', FIREARM_DISPLAY_LABELS.wpn_9mm_pistol));
    }
    return grid;
  }

  // Default house_dresser
  addItemToGrid(grid, makeMaterialInventoryItem('cloth', 'Clean Cloth', 2 + Math.floor(rng() * 3), '#b5a894', 'CLT'));
  if (rng() < 0.45) addItemToGrid(grid, makeMedicalInventoryItem('bandage', 1));
  if (rng() < 0.4) addItemToGrid(grid, makeMedicalInventoryItem('painkillers', 1));
  if (rng() < 0.3) {
    addItemToGrid(
      grid,
      makeEquipableInventoryItem(
        'watch',
        'watch',
        'Field Wristwatch',
        'Equip to display frontier clock & lunar cycle on HUD.',
      ),
    );
  }
  if (rng() < 0.35) {
    addItemToGrid(
      grid,
      makeEquipableInventoryItem(
        'armor',
        rng() < 0.5 ? 'flannel' : 'leather_duster',
        rng() < 0.5 ? 'Heavy Wool Flannel' : 'Highline Saddle Duster',
        'Frontier outerwear for cold weather and scratch resistance.',
      ),
    );
  }
  if (rng() < 0.35) addItemToGrid(grid, makeAmmoInventoryItem('pistol9mm', 8));
  return grid;
}

export type CorpseLootKind =
  | 'zombie'
  | 'ghoul'
  | 'raider'
  | 'deer'
  | 'elk'
  | 'wolf'
  | 'cow'
  | 'spider';

export function generateCorpseLootGrid(
  kind: CorpseLootKind,
  entityId: number,
  archetype?: InfectedArchetypeId,
  outfitId?: ZombieOutfitId,
): Array<InventorySlotItem | null> {
  const rng = seededRand(entityId * 7919 + kind.length * 313);
  const grid = createEmptyGrid(8);

  if (kind === 'deer' || kind === 'elk' || kind === 'cow') {
    const meatQty = kind === 'elk' || kind === 'cow' ? 3 : 2;
    addItemToGrid(grid, makeMaterialInventoryItem('rawVenison', kind === 'cow' ? 'Raw Frontier Beef' : 'Raw Venison', meatQty, '#a84d42', 'MET'));
    addItemToGrid(grid, makeMaterialInventoryItem('hide', 'Thick Animal Hide', kind === 'cow' ? 3 : 2, '#8c6947', 'HDE'));
    if (kind === 'cow' && rng() < 0.35) {
      addItemToGrid(grid, makeMedicalInventoryItem('psilocybin_mushroom', 1));
    }
    return grid;
  }

  if (kind === 'wolf') {
    addItemToGrid(grid, makeMaterialInventoryItem('hide', 'Timber Wolf Pelt', 2, '#696c72', 'PLT'));
    addItemToGrid(grid, makeMaterialInventoryItem('rawVenison', 'Wolf Meat', 1, '#94483e', 'MET'));
    return grid;
  }

  if (kind === 'spider') {
    addItemToGrid(grid, makeMaterialInventoryItem('cloth', 'Spun Spider Silk', 3, '#c8c4b8', 'SLK'));
    addItemToGrid(grid, makeMedicalInventoryItem('painkillers', 1));
    if (rng() < 0.45) addItemToGrid(grid, makeMedicalInventoryItem('psilocybin_mushroom', 1));
    return grid;
  }

  if (kind === 'ghoul') {
    addItemToGrid(grid, makeMedicalInventoryItem('ki_tablet', 2));
    addItemToGrid(
      grid,
      makeEquipableInventoryItem(
        'light',
        'glowstick_green',
        'Chem-Light Glowstick (Green)',
        'Glowing chem-light scavenged from subterranean Continuity Vault reactor shelter.',
      ),
    );
    addItemToGrid(grid, makeMaterialInventoryItem('iron', 'Radioactive Scrap', 3, '#6da862', 'IRN'));
    if (rng() < 0.28) {
      addItemToGrid(
        grid,
        makeEquipableInventoryItem(
          'armor',
          'hazmat_suit',
          'NBC Lead-Lined Hazmat Suit',
          'Blocks 94% of Vault Reactor Shelter radiation.',
        ),
      );
    }
    return grid;
  }

  if (kind === 'raider') {
    const wpnPool = ['wpn_akm_762', 'wpn_3030_lever', 'wpn_mp5_smg', 'wpn_trench_1897', 'wpn_9mm_pistol'];
    const wpn = wpnPool[Math.floor(rng() * wpnPool.length)];
    addItemToGrid(grid, makeWeaponInventoryItem(wpn, FIREARM_DISPLAY_LABELS[wpn]));
    addItemToGrid(grid, makeAmmoInventoryItem(wpn === 'wpn_mp5_smg' || wpn === 'wpn_9mm_pistol' ? 'pistol9mm' : 'rifle3006', 14 + Math.floor(rng() * 12)));
    addItemToGrid(grid, makeMedicalInventoryItem('bandage', 1 + (rng() < 0.5 ? 1 : 0)));
    addItemToGrid(grid, makeMedicalInventoryItem('painkillers', 1));
    if (rng() < 0.45) addItemToGrid(grid, makeMedicalInventoryItem('ration', 1));
    if (rng() < 0.32) {
      addItemToGrid(
        grid,
        makeEquipableInventoryItem(
          'armor',
          'kevlar_vest',
          'County Sheriff Kevlar Vest',
          'Salvaged ballistic vest from frontier raider.',
        ),
      );
    }
    return grid;
  }

  // Infected zombie corpse: ALWAYS includes the visible clothing worn by this zombie!
  const outfit = outfitId ? ZOMBIE_OUTFITS[outfitId] : ZOMBIE_OUTFITS.red_flannel;
  addItemToGrid(
    grid,
    makeEquipableInventoryItem('armor', outfit.armorTier, outfit.label, outfit.summary),
  );
  addItemToGrid(grid, makeMaterialInventoryItem('cloth', 'Torn Cloth', 1 + (rng() < 0.5 ? 1 : 0), '#9c9282', 'CLT'));
  if (rng() < 0.65) addItemToGrid(grid, makeAmmoInventoryItem('pistol9mm', 4 + Math.floor(rng() * 6)));
  if (rng() < 0.45) addItemToGrid(grid, makeMedicalInventoryItem('bandage', 1));
  if (rng() < 0.3) addItemToGrid(grid, makeMedicalInventoryItem('ration', 1));
  if (archetype === 'county_sheriff' && rng() < 0.55) {
    addItemToGrid(grid, makeWeaponInventoryItem('wpn_357_revolver', FIREARM_DISPLAY_LABELS.wpn_357_revolver));
  } else if (archetype === 'national_guard' && rng() < 0.55) {
    addItemToGrid(grid, makeWeaponInventoryItem('wpn_ar15_556', FIREARM_DISPLAY_LABELS.wpn_ar15_556));
    if (rng() < 0.5) addItemToGrid(grid, makeGearInventoryItem('ballistic_helmet'));
  } else if (archetype === 'winter_trapper' && rng() < 0.45) {
    addItemToGrid(grid, makeWeaponInventoryItem('wpn_3030_lever', FIREARM_DISPLAY_LABELS.wpn_3030_lever));
    if (rng() < 0.5) addItemToGrid(grid, makeGearInventoryItem('wool_beanie'));
  } else if (archetype === 'miner_industrial' && rng() < 0.5) {
    addItemToGrid(grid, makeMeleeInventoryItem('pickaxe'));
    if (rng() < 0.55) addItemToGrid(grid, makeGearInventoryItem('hard_hat'));
  }
  return grid;
}

export interface CorpseLootBundle {
  ammoRounds: number;
  bandages: number;
  rations: number;
  ironScrap: number;
  gunpowder: number;
  droppedWeaponCode?: string;
  summary: string;
}

export function rollInfectedCorpseLoot(archetype: InfectedArchetypeId, entityId: number): CorpseLootBundle {
  const h = ((entityId * 2654435761) >>> 0) % 100;
  let ammoRounds = 4 + (h % 6);
  let bandages = h > 42 ? 1 : 0;
  let rations = h % 3 === 0 ? 1 : 0;
  let ironScrap = 1 + (h % 3);
  let gunpowder = 1 + (h % 2);
  let droppedWeaponCode: string | undefined;

  if (archetype === 'county_sheriff') {
    ammoRounds = 10 + (h % 8);
    bandages = 1;
    if (h > 45) droppedWeaponCode = 'wpn_357_revolver';
  } else if (archetype === 'national_guard') {
    ammoRounds = 16 + (h % 14);
    bandages = 2;
    gunpowder = 3;
    if (h > 35) droppedWeaponCode = 'wpn_ar15_556';
  } else if (archetype === 'winter_trapper') {
    ammoRounds = 8 + (h % 6);
    rations = 1;
    if (h > 50) droppedWeaponCode = 'wpn_3030_lever';
  } else if (archetype === 'ranch_heavy') {
    ammoRounds = 6 + (h % 6);
    ironScrap = 3;
    if (h > 55) droppedWeaponCode = 'wpn_12ga_pump';
  } else if (archetype === 'miner_industrial') {
    ironScrap = 4;
    gunpowder = 3;
  }

  const parts: string[] = [];
  if (ammoRounds > 0) parts.push(`+${ammoRounds} Ammo`);
  if (bandages > 0) parts.push(`+${bandages} Bandage`);
  if (rations > 0) parts.push(`+${rations} Ration`);
  if (ironScrap > 0) parts.push(`+${ironScrap} Scrap`);
  if (gunpowder > 0) parts.push(`+${gunpowder} Powder`);
  if (droppedWeaponCode) {
    parts.push(`Dropped ${FIREARM_DISPLAY_LABELS[droppedWeaponCode] ?? 'Firearm'}`);
  }

  return {
    ammoRounds,
    bandages,
    rations,
    ironScrap,
    gunpowder,
    droppedWeaponCode,
    summary: parts.join(', '),
  };
}

/**
 * Additive Iron & Ashfall (Phase A) biome-aware loot roll hook producing ready-to-insert
 * `InventorySlotItem` entries linked back to `EXPANSION_ITEM_REGISTRY`.
 */
export function buildExpansionInventoryItem(itemId: string, quantity = 1): InventorySlotItem | null {
  const def = EXPANSION_ITEM_REGISTRY[itemId];
  if (!def) return null;
  const catMap = {
    raw_material: 'material',
    medical: 'medical',
    food_water: 'food',
    tool_utility: 'equipable',
    armor_clothing: 'equipable',
    melee_weapon: 'melee',
    firearm: 'weapon',
    ammo_variant: 'ammo',
    attachment: 'material',
  } as const;
  return {
    id: `exp_${itemId}_${Math.floor(Math.random() * 1e9)}`,
    code: itemId,
    name: def.name,
    category: catMap[def.category],
    quantity: Math.max(1, Math.min(def.stackSize, Math.round(quantity))),
    maxStack: def.stackSize,
    iconColor: def.iconSpec.primaryHex,
    iconGlyph: def.shortTag,
    summary: def.description,
    weightKg: def.weightKg,
    expansionItemId: def.id,
    conditionMeta: def.meleeStats
      ? { durability: def.meleeStats.maxDurability, maxDurability: def.meleeStats.maxDurability, edgeSharpness: 1.0 }
      : def.spoilageModel
        ? { freshnessState: 'fresh', ageHours: 0, saltPreserved: false }
        : def.firearmStats
          ? { jammed: false, chamberedRound: false, attachments: [] }
          : undefined,
  };
}

export function rollExpansionLootForContainer(
  biomeId: ExpansionBiomeId,
  seed: number,
  maxItems = 3,
): InventorySlotItem[] {
  const rolled = rollExpansionBiomeLoot(biomeId, seed, maxItems);
  const out: InventorySlotItem[] = [];
  for (const drop of rolled) {
    const it = buildExpansionInventoryItem(drop.itemId, drop.count);
    if (it) out.push(it);
  }
  return out;
}

export function dismantleExpansionItemToGrid(
  itemId: string,
  grid: Array<InventorySlotItem | null>,
  toolQualityMult = 1.0,
  seed = 1,
): Array<{ itemId: string; count: number }> {
  const yields = computeDismantleYield(itemId, toolQualityMult, seed);
  for (const y of yields) {
    const it = buildExpansionInventoryItem(y.itemId, y.count);
    if (it) addItemToGrid(grid, it);
  }
  return yields;
}

