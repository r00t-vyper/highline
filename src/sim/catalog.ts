/**
 * Data-Driven 2,000-Item Master Catalog for Highline (Frontier Half-Voxel Survival)
 * Strict composition-over-inheritance schema with exact category allocations (IDs 0..1999)
 * and compile-time physics & ballistic energy validation.
 */

export type CatalogCategory =
  | 'natural_blocks'
  | 'architectural_blocks'
  | 'weapons_ammo'
  | 'clothing_armor'
  | 'raw_materials'
  | 'tools_utilities'
  | 'food_water'
  | 'vehicle_parts'
  | 'medical_supplies'
  | 'workstations_furniture';

export const CATEGORY_LABELS: Record<CatalogCategory, string> = {
  natural_blocks: 'Core Natural Voxels',
  architectural_blocks: 'Architectural & Structural',
  weapons_ammo: 'Firearms, Melee & Ammo',
  clothing_armor: 'Clothing, Cold Gear & Armor',
  raw_materials: 'Ingots, Alloys & Chem/Nuclear',
  tools_utilities: 'Tools, Smithing & Camp',
  food_water: 'Food, Water & Native Herbs',
  vehicle_parts: 'Vehicle & Generator Parts',
  medical_supplies: 'Medical, Trauma & Rad',
  workstations_furniture: 'Workstations & Furniture',
};

export const EXPECTED_CATEGORY_COUNTS: Record<CatalogCategory, number> = {
  natural_blocks: 82,
  architectural_blocks: 318,
  weapons_ammo: 260,
  clothing_armor: 260,
  raw_materials: 240,
  tools_utilities: 220,
  food_water: 220,
  vehicle_parts: 180,
  medical_supplies: 120,
  workstations_furniture: 100,
};

export interface VoxelBlockTrait {
  densityKgM3: number;
  compressiveLimitKpa: number;
  shearLimitKpa: number;
  tensileTransferRatio: number; // 0 = dry stone, 0.85 = steel beam
  frictionMu: number; // 0.12 wet bentonite, 0.85 dry granite
  thermalConductivity: number; // W/mK
  ignitionTempK: number; // 0 = non-combustible
  fuelEnergyKj: number;
  radiationMu: number; // Beer-Lambert linear attenuation coeff per 0.5m voxel
  emitsRadiationMsvH?: number;
  emitsHeatK?: number;
  isSolid: boolean;
  isWalkThrough?: boolean;
  isLiquid?: boolean;
  isFoliage?: boolean;
  isCutout?: boolean;
  isGlass?: boolean;
  isTreeLog?: boolean;
  isTreeLeaf?: boolean;
  requiresGroundSupport?: boolean;
  isBerryBush?: boolean;
  hasBerries?: boolean;
  isDoor?: boolean;
  doorOpen?: boolean;
  doorReinforced?: boolean;
  isLadder?: boolean;
  isTrapdoor?: boolean;
  trapdoorOpen?: boolean;
  isStair?: boolean;
  isSlab?: boolean;
  tintHex?: number;
  isPickupNode?: boolean;
  isCrop?: boolean;
  isBurntCrop?: boolean;
  isTrap?: boolean;
  trapDamage?: number;
  isExplosive?: boolean;
  isSludge?: boolean;
  emitsLight?: boolean;
  workstationKind?: 'carpentry' | 'smithing' | 'reloading' | 'cooking';
  stealthCover?: number; // 0..1 visual concealment when standing/crouching inside
  isBedrockAnchor?: boolean;
  wytexTileId: number;
  maxHp: number;
  penetrationResistanceJ: number; // Joules absorbed per 0.5m voxel
  ricochetFactor: number; // 0..1 tendency to ricochet at shallow angles
}

export type ScopeType = 'iron' | 'red_dot' | 'scout_3x' | 'hunting_4x';

export type MeleeWeaponId =
  | 'empty_hand'
  | 'crowbar'
  | 'hatchet'
  | 'fire_axe'
  | 'spiked_bat'
  | 'machete'
  | 'pickaxe'
  | 'shovel'
  | 'handsaw'
  | 'stone_knife'
  | 'stone_hatchet'
  | 'stone_pickaxe'
  | 'wooden_spear';

export interface MeleeWeaponDef {
  id: MeleeWeaponId;
  name: string;
  shortName: string;
  lightDamage: number;
  heavyDamage: number;
  reachM: number;
  swingSec: number;
  chargeSec: number;
  lightStamina: number;
  heavyStamina: number;
  cleaveRadiusM: number;
  maxTargets: number;
  toolRole: 'hand' | 'crowbar' | 'axe' | 'pickaxe' | 'shovel' | 'handsaw' | 'blade' | 'club';
  summary: string;
}

export const MELEE_WEAPONS: Record<MeleeWeaponId, MeleeWeaponDef> = {
  empty_hand: {
    id: 'empty_hand',
    name: 'Empty Hands',
    shortName: 'HANDS',
    lightDamage: 12,
    heavyDamage: 22,
    reachM: 1.75,
    swingSec: 0.42,
    chargeSec: 0.55,
    lightStamina: 6,
    heavyStamina: 14,
    cleaveRadiusM: 0.7,
    maxTargets: 1,
    toolRole: 'hand',
    summary: 'Bare survivalist hands — fast sprints, slowest bare-knuckle breaking.',
  },
  crowbar: {
    id: 'crowbar',
    name: 'Forged Pry Crowbar',
    shortName: 'CROWBAR',
    lightDamage: 32,
    heavyDamage: 62,
    reachM: 2.15,
    swingSec: 0.52,
    chargeSec: 0.65,
    lightStamina: 11,
    heavyStamina: 24,
    cleaveRadiusM: 1.15,
    maxTargets: 2,
    toolRole: 'crowbar',
    summary: 'Universal starter survival prybar — opens luggage, breaks crates/wood/stone faster than bare hands.',
  },
  hatchet: {
    id: 'hatchet',
    name: 'Hickory Camp Hatchet',
    shortName: 'HATCHET',
    lightDamage: 36,
    heavyDamage: 72,
    reachM: 2.05,
    swingSec: 0.48,
    chargeSec: 0.6,
    lightStamina: 12,
    heavyStamina: 25,
    cleaveRadiusM: 1.1,
    maxTargets: 2,
    toolRole: 'axe',
    summary: 'Compact timber hatchet for felling pines and swift defensive chops.',
  },
  fire_axe: {
    id: 'fire_axe',
    name: 'Pulaski Fire Axe',
    shortName: 'FIRE AXE',
    lightDamage: 52,
    heavyDamage: 108,
    reachM: 2.45,
    swingSec: 0.72,
    chargeSec: 0.88,
    lightStamina: 18,
    heavyStamina: 36,
    cleaveRadiusM: 1.55,
    maxTargets: 4,
    toolRole: 'axe',
    summary: 'Heavy wildland axe — devastating cleave and fastest timber felling.',
  },
  spiked_bat: {
    id: 'spiked_bat',
    name: 'Rail-Spike Ash Bat',
    shortName: 'SPIKE BAT',
    lightDamage: 44,
    heavyDamage: 92,
    reachM: 2.35,
    swingSec: 0.62,
    chargeSec: 0.78,
    lightStamina: 15,
    heavyStamina: 31,
    cleaveRadiusM: 1.45,
    maxTargets: 3,
    toolRole: 'club',
    summary: 'Ranch-modified ash bat studded with fencing spikes; wide knockback arc.',
  },
  machete: {
    id: 'machete',
    name: 'Brush-Clearing Machete',
    shortName: 'MACHETE',
    lightDamage: 42,
    heavyDamage: 84,
    reachM: 2.25,
    swingSec: 0.44,
    chargeSec: 0.58,
    lightStamina: 11,
    heavyStamina: 24,
    cleaveRadiusM: 1.35,
    maxTargets: 3,
    toolRole: 'blade',
    summary: 'Razor-edged trail blade for brush, hemp crops, and rapid multi-target slashes.',
  },
  pickaxe: {
    id: 'pickaxe',
    name: 'Hardrock Mining Pickaxe',
    shortName: 'PICKAXE',
    lightDamage: 38,
    heavyDamage: 76,
    reachM: 2.25,
    swingSec: 0.64,
    chargeSec: 0.76,
    lightStamina: 15,
    heavyStamina: 30,
    cleaveRadiusM: 1.15,
    maxTargets: 2,
    toolRole: 'pickaxe',
    summary: 'High-carbon mining pick — fastest tool for stone, ore, brick, and bunker concrete.',
  },
  shovel: {
    id: 'shovel',
    name: 'Trenching Steel Shovel',
    shortName: 'SHOVEL',
    lightDamage: 30,
    heavyDamage: 60,
    reachM: 2.2,
    swingSec: 0.56,
    chargeSec: 0.68,
    lightStamina: 12,
    heavyStamina: 24,
    cleaveRadiusM: 1.2,
    maxTargets: 2,
    toolRole: 'shovel',
    summary: 'Forged ranch spade — scoops loam, bentonite clay, gravel, sand, and snow rapidly.',
  },
  handsaw: {
    id: 'handsaw',
    name: 'Crosscut Lumber Handsaw',
    shortName: 'HANDSAW',
    lightDamage: 24,
    heavyDamage: 46,
    reachM: 2.0,
    swingSec: 0.5,
    chargeSec: 0.65,
    lightStamina: 10,
    heavyStamina: 20,
    cleaveRadiusM: 0.95,
    maxTargets: 1,
    toolRole: 'handsaw',
    summary: 'Rhythmic push-pull timber saw — slower than an axe on trees, but mills clean lumber planks directly.',
  },
  stone_knife: {
    id: 'stone_knife',
    name: 'Knapped Stone Knife',
    shortName: 'S-KNIFE',
    lightDamage: 22,
    heavyDamage: 40,
    reachM: 1.85,
    swingSec: 0.36,
    chargeSec: 0.48,
    lightStamina: 7,
    heavyStamina: 14,
    cleaveRadiusM: 0.8,
    maxTargets: 1,
    toolRole: 'blade',
    summary: 'Crude flint blade lashed to greenwood. Skins hides, cuts tall grass for thatch, and handles close defense.',
  },
  stone_hatchet: {
    id: 'stone_hatchet',
    name: 'Lashed Stone Hatchet',
    shortName: 'S-HATCH',
    lightDamage: 28,
    heavyDamage: 54,
    reachM: 1.98,
    swingSec: 0.54,
    chargeSec: 0.66,
    lightStamina: 13,
    heavyStamina: 24,
    cleaveRadiusM: 1.0,
    maxTargets: 2,
    toolRole: 'axe',
    summary: 'River-stone head bound with plant fiber. Slow but reliable timber chopper for early survival.',
  },
  stone_pickaxe: {
    id: 'stone_pickaxe',
    name: 'Lashed Stone Pickaxe',
    shortName: 'S-PICK',
    lightDamage: 26,
    heavyDamage: 48,
    reachM: 2.08,
    swingSec: 0.66,
    chargeSec: 0.78,
    lightStamina: 15,
    heavyStamina: 27,
    cleaveRadiusM: 1.0,
    maxTargets: 1,
    toolRole: 'pickaxe',
    summary: 'Chipped flint pick lashed to a straight branch. Breaks stone and shallow rock veins.',
  },
  wooden_spear: {
    id: 'wooden_spear',
    name: 'Sharpened Wooden Spear',
    shortName: 'SPEAR',
    lightDamage: 30,
    heavyDamage: 62,
    reachM: 2.75,
    swingSec: 0.58,
    chargeSec: 0.72,
    lightStamina: 12,
    heavyStamina: 22,
    cleaveRadiusM: 0.75,
    maxTargets: 1,
    toolRole: 'blade',
    summary: 'Fire-hardened pine thrusting spear with extended reach to keep threats at bay.',
  },
};

export interface FirearmTrait {
  action: 'bolt' | 'lever' | 'pump' | 'semi' | 'revolver' | 'bow';
  caliber: string;
  magCapacity: number;
  barrelLengthM: number;
  muzzleVelocityMs: number;
  bulletMassG: number;
  suppressed: boolean;
  subsonic: boolean;
  rpm: number;
  adsFov: number;
  recoilImpulseNs: number;
  baseSway: number;
  pellets?: number;
  spreadRad: number;
  scopeType?: ScopeType;
}

export interface CartridgeTrait {
  caliber: string;
  variant: string;
  bulletMassG: number;
  muzzleVelocityMs: number;
  kineticEnergyJ: number;
  ballisticCoeffG1: number;
  subsonic: boolean;
  armorPenetrationClass: number; // 0..4 (maps to NIJ classes)
}

export interface ArmorTrait {
  slot: 'head' | 'torso' | 'legs' | 'hands' | 'feet' | 'rig';
  nijClass: 0 | 1 | 2 | 3 | 4; // 0=cloth, 1=heavy winter/leather, 2=hard hat/light, 3=IIIA Kevlar, 4=Level IV Ceramic
  cloInsulation: number;
  waterproof: number; // 0..1
  windproof: number; // 0..1
  noiseDb: number;
  carryBonusKg?: number;
}

export interface MedicalTrait {
  stopsBleeding: number; // 0..1
  healsTrauma: number;
  splintsFracture?: boolean;
  clearsRadiationMsv?: number;
  warmsCoreC?: number;
  sterility: number; // 0..1
}

export interface FoodTrait {
  calories: number;
  hydrationMl: number;
  warmthC?: number;
  spoilageDays: number;
}

export interface ToolTrait {
  harvestPower: number;
  meleeDamage: number;
  reachM: number;
  staminaCost: number;
  role: 'axe' | 'pickaxe' | 'hammer' | 'knife' | 'crowbar' | 'geiger' | 'reloading' | 'utility';
}

export interface CatalogItem {
  id: number;
  code: string;
  name: string;
  category: CatalogCategory;
  subcategory: string;
  massKg: number;
  volumeL: number;
  durability: number;
  thermalInsulationClo: number;
  hardness: number; // Mohs-inspired 1..10
  acousticLossDb: number; // Sound attenuation dB per 0.5m
  summary: string;
  voxelBlock?: VoxelBlockTrait;
  firearm?: FirearmTrait;
  cartridge?: CartridgeTrait;
  armor?: ArmorTrait;
  medical?: MedicalTrait;
  food?: FoodTrait;
  tool?: ToolTrait;
}

/**
 * Canonical Voxel Block IDs (strictly matching CatalogItem.id values).
 * 0 = Air (not in catalog, reserved for empty voxel space).
 * Catalog items 0..81 are the 82 Core Natural Voxel Blocks; we offset voxel blockId = catalogId + 1
 * so blockId 0 is unambiguously Air!
 */
export const BLOCK_IDS = {
  AIR: 0,
  // Grass/Ferns/Shrubs (catalog 0..11 -> blockId 1..12)
  BIG_SAGEBRUSH: 1,
  SILVER_SAGEBRUSH: 2,
  RUBBER_RABBITBRUSH: 3,
  BUFFALO_GRASS: 4,
  BLUEBUNCH_WHEATGRASS: 5,
  WESTERN_JUNIPER_SHRUB: 6,
  MOUNTAIN_MAHOGANY: 7,
  BRACKEN_FERN: 8,
  CREEK_SEDGE: 9,
  PRICKLY_PEAR: 10,
  BERRY_BUSH_RIPE: 11,
  BERRY_BUSH_BARE: 12,
  // Native Medicinal Flowers (catalog 12..17 -> blockId 13..18)
  YARROW: 13,
  WILD_BERGAMOT: 14,
  HEARTLEAF_ARNICA: 15,
  FIREWEED: 16,
  PURPLE_CONEFLOWER: 17,
  SILVERY_LUPINE: 18,
  // Leaf blocks (catalog 18..23 -> blockId 19..24)
  LODGEPOLE_NEEDLES: 19,
  PONDEROSA_NEEDLES: 20,
  ENGELMANN_SPRUCE_NEEDLES: 21,
  DOUGLAS_FIR_NEEDLES: 22,
  QUAKING_ASPEN_LEAVES: 23,
  PLAINS_COTTONWOOD_LEAVES: 24,
  // Wood logs (catalog 24..29 -> blockId 25..30)
  LODGEPOLE_LOG: 25,
  PONDEROSA_LOG: 26,
  ENGELMANN_SPRUCE_LOG: 27,
  DOUGLAS_FIR_LOG: 28,
  QUAKING_ASPEN_LOG: 29,
  PLAINS_COTTONWOOD_LOG: 30,
  // 20 Soils / Ground (catalog 30..49 -> blockId 31..50)
  HIGH_PLAINS_LOAM: 31,
  SANDY_SAGE_SOIL: 32,
  WET_BENTONITE_CLAY: 33,
  DRY_BENTONITE_CLAY: 34,
  ALKALINE_CRUST: 35,
  ALPINE_SCREE: 36,
  CREEK_GRAVEL: 37,
  RIVER_SILT: 38,
  PINE_DUFF: 39,
  MEADOW_SOD: 40,
  RED_DESERT_SAND: 41,
  PACKED_RANCH_DIRT: 42,
  SNOW_DRIFT: 43,
  PACKED_SNOW: 44,
  PERMAFROST_LOAM: 45,
  PEAT_MOSS: 46,
  VOLCANIC_ASH: 47,
  CHARRED_DUFF: 48,
  SHALE_TALUS: 49,
  SNOWMELT_WATER: 50,
  // 20 Wyoming Stones / Minerals (catalog 50..69 -> blockId 51..70)
  WIND_RIVER_GRANITE: 51,
  COLUMBIA_BASALT: 52,
  PRECAMBRIAN_GNEISS: 53,
  QUARTZITE: 54,
  RED_DESERT_SANDSTONE: 55,
  SILTSTONE: 56,
  MUDSTONE: 57,
  MOWRY_SHALE: 58,
  GREEN_RIVER_OIL_SHALE: 59,
  MADISON_LIMESTONE: 60,
  BIGHORN_DOLOMITE: 61,
  TRAVERTINE: 62,
  CHERT: 63,
  OBSIDIAN: 64,
  PUMICE: 65,
  WELDED_TUFF: 66,
  EVAPORITE: 67,
  TRONA_BEDROCK: 68,
  COAL_CLASTIC: 69,
  POWDER_RIVER_SCORIA: 70,
  // 12 Geological Ores (catalog 70..81 -> blockId 71..82)
  HEMATITE_IRON_ORE: 71,
  MAGNETITE_IRON_ORE: 72,
  CHALCOPYRITE_COPPER_ORE: 73,
  MALACHITE_COPPER_ORE: 74,
  CASSITERITE_TIN_ORE: 75,
  BITUMINOUS_COAL_SEAM: 76,
  NATIVE_SULFUR_VENT: 77,
  GALENA_LEAD_ORE: 78,
  NATIVE_SILVER_VEIN: 79,
  NATIVE_GOLD_QUARTZ: 80,
  TRONA_SODA_ASH_ORE: 81,
  ROLL_FRONT_URANIUM_ORE: 82,
  // Key Processed & Architectural Blocks (catalog 82..399 -> blockId 83..400)
  PINE_LUMBER_WALL: 83,
  PINE_TIMBER_POST: 84,
  PINE_FLOOR_PLANK: 85,
  CEDAR_SHINGLE_ROOF: 86,
  POURED_CONCRETE: 87,
  REINFORCED_CONCRETE: 88,
  STRUCTURAL_STEEL_BEAM: 89,
  CORRUGATED_TIN_SHEET: 90,
  LEAD_SHIELDING_BLOCK: 91,
  SANDBAG_BARRICADE: 92,
  ASPHALT_HIGHWAY: 93,
  PINE_WINDOW_FRAME: 94,
  PINE_DOOR_PANEL: 95,
  SPLIT_RAIL_FENCE: 96,
  CAMPFIRE_HEARTH: 97,
  RUBBLE_DEBRIS: 98,
  CONCRETE_JERSEY_BARRIER: 99,
  MINE_CRIBBING_TIMBER: 100,
  MILITARY_SUPPLY_CRATE: 101,
  CHAINLINK_FENCE: 102,
  PINE_DOOR_OPEN: 103,
  IRON_DOOR_CLOSED: 104,
  IRON_DOOR_OPEN: 105,
  GLASS_CLEAR: 106,
  GLASS_AMBER: 107,
  GLASS_SAGE: 108,
  GLASS_COBALT: 109,
  GLASS_SMOKED: 110,
  CARPENTRY_BENCH: 111,
  SMITHING_FORGE: 112,
  RELOADING_BENCH: 113,
  COOKING_HERBAL_BENCH: 114,
  BARN_WOOD_WALL: 115,
  TOWN_BRICK_WALL: 116,
  // Frontier Survival, Structures, Ladders, Stairs, Vault & Hazards (catalog 116..157 -> blockId 117..158)
  BARBED_WIRE_TRAP: 117,
  SPIKE_TRAP: 118,
  BOARDED_WINDOW: 119,
  URANIUM_WASTE_DRUM: 120,
  CANNABIS_CROP: 121,
  BURNT_CROP: 122,
  SILO_GALVANIZED_WALL: 123,
  TRAILER_SIDING: 124,
  STORE_COUNTER: 125,
  TORCH_POST: 126,
  CRACKED_ASPHALT: 127,
  WOOD_LADDER: 128,
  METAL_LADDER: 129,
  WOOD_TRAPDOOR_CLOSED: 130,
  WOOD_TRAPDOOR_OPEN: 131,
  VAULT_TRAPDOOR_CLOSED: 132,
  VAULT_TRAPDOOR_OPEN: 133,
  PINE_STAIRS: 134,
  COBBLESTONE_STAIRS: 135,
  BRICK_STAIRS: 136,
  CONCRETE_STAIRS: 137,
  COBBLESTONE_WALL: 138,
  MOSSY_COBBLESTONE: 139,
  CINDERBLOCK_WALL: 140,
  VAULT_STEEL_WALL: 141,
  VAULT_BLAST_DOOR_CLOSED: 142,
  VAULT_BLAST_DOOR_OPEN: 143,
  WEATHERED_SHIPLAP: 144,
  SLATE_ROOF_TILE: 145,
  BOOKSHELF_CABINET: 146,
  CRACKED_BRICK_WALL: 147,
  FLUORESCENT_LIGHT_BLOCK: 148,
  GROUND_ROCK_NODE: 149,
  FALLEN_BRANCH_NODE: 150,
  NUCLEAR_SLUDGE: 151,
  EXPLOSIVE_FUEL_BARREL: 152,
  PSILOCYBIN_MUSHROOM: 153,
  COW_PATTY: 154,
  HUCKLEBERRY_BUSH_RIPE: 155,
  SILVER_BIRCH_LOG: 156,
  RED_CEDAR_LOG: 157,
  BLUE_SPRUCE_NEEDLES: 158,
  WHITE_PICKET_FENCE: 159,
  CEDAR_ROOF_STAIRS: 160,
  SLATE_ROOF_STAIRS: 161,
  TREE_SIDE_BRANCH: 162,
  CAVE_STONE: 163,
  STALACTITE: 164,
  STALAGMITE: 165,
  MOSSY_CAVE_STONE: 166,
  WET_LIMESTONE: 167,
  DRIPSTONE_PILLAR: 168,
  CAVE_CRYSTAL: 169,
  // Half-height log slabs for organic tree root flares & timber trim (extra traits, outside 2k catalog count)
  LODGEPOLE_LOG_SLAB: 401,
  PONDEROSA_LOG_SLAB: 402,
  QUAKING_ASPEN_LOG_SLAB: 403,
  SILVER_BIRCH_LOG_SLAB: 404,
  RED_CEDAR_LOG_SLAB: 405,
  COTTONWOOD_LOG_SLAB: 406,
  ENGELMANN_SPRUCE_LOG_SLAB: 407,
  // Realistic painted house siding color variants for procedural structure gen
  HOUSE_SIDING_SAGE: 408,
  HOUSE_SIDING_SLATE: 409,
  HOUSE_SIDING_CREAM: 410,
  HOUSE_SIDING_BARN_RED: 411,
  HOUSE_SIDING_SAND: 412,
  HOUSE_SIDING_CHARCOAL: 413,
} as const;

// Tile IDs matching wytex.ts procedural 16x16 material generator (104 tiles = 8x13 atlas)
export const WYTEX_TILES = {
  GRANITE: 0,
  SANDSTONE: 1,
  BASALT: 2,
  SHALE: 3,
  LIMESTONE: 4,
  SCORIA: 5,
  LOAM: 6,
  SAGE_SOIL: 7,
  WET_BENTONITE: 8,
  ALKALINE_CRUST: 9,
  ALPINE_SCREE: 10,
  CREEK_GRAVEL: 11,
  SNOW: 12,
  WATER: 13,
  LODGEPOLE_BARK: 14,
  ASPEN_BARK: 15,
  PINE_NEEDLES: 16,
  ASPEN_LEAVES: 17,
  SAGEBRUSH: 18,
  FLOWER_YARROW: 19,
  IRON_ORE: 20,
  COPPER_ORE: 21,
  COAL_ORE: 22,
  URANIUM_ORE: 23,
  LEAD_ORE: 24,
  GOLD_ORE: 25,
  PINE_LUMBER: 26,
  TIMBER_POST: 27,
  SHINGLE_ROOF: 28,
  CONCRETE: 29,
  STEEL_BEAM: 30,
  CORRUGATED_TIN: 31,
  LEAD_SHIELDING: 32,
  SANDBAG: 33,
  ASPHALT: 34,
  CAMPFIRE: 35,
  RUBBLE: 36,
  CRATE: 37,
  PINE_DOOR: 38,
  WINDOW_FRAME: 39,
  TALL_GRASS: 40,
  BERRY_BUSH_RIPE: 41,
  BERRY_BUSH_BARE: 42,
  GLASS_CLEAR: 43,
  GLASS_AMBER: 44,
  GLASS_SAGE: 45,
  GLASS_COBALT: 46,
  GLASS_SMOKED: 47,
  CARPENTRY_BENCH: 48,
  SMITHING_FORGE: 49,
  RELOADING_BENCH: 50,
  COOKING_HERBAL_BENCH: 51,
  IRON_DOOR: 52,
  BARN_SIDING: 53,
  BRICK_MASONRY: 54,
  COTTONWOOD_LEAVES: 55,
  BARBED_WIRE: 56,
  SPIKE_TRAP: 57,
  BOARDED_WINDOW: 58,
  URANIUM_DRUM: 59,
  CANNABIS_CROP: 60,
  BURNT_CROP: 61,
  SILO_METAL: 62,
  TRAILER_SIDING: 63,
  STORE_COUNTER: 64,
  TORCH_POST: 65,
  CRACKED_ASPHALT: 66,
  PONDEROSA_NEEDLES: 67,
  SPRUCE_NEEDLES: 68,
  DOUGLAS_FIR_NEEDLES: 69,
  WOOD_LADDER: 70,
  METAL_LADDER: 71,
  WOOD_TRAPDOOR: 72,
  VAULT_TRAPDOOR: 73,
  PINE_STAIRS: 74,
  COBBLESTONE: 75,
  MOSSY_COBBLESTONE: 76,
  CINDERBLOCK: 77,
  VAULT_STEEL: 78,
  VAULT_BLAST_DOOR: 79,
  SHIPLAP: 80,
  SLATE_ROOF: 81,
  BOOKSHELF: 82,
  CRACKED_BRICK: 83,
  FLUORESCENT_LIGHT: 84,
  GROUND_ROCK: 85,
  FALLEN_BRANCH: 86,
  NUCLEAR_SLUDGE: 87,
  EXPLOSIVE_BARREL: 88,
  PSILOCYBIN_MUSHROOM: 89,
  COW_PATTY: 90,
  HUCKLEBERRY_BUSH: 91,
  SILVER_BIRCH_BARK: 92,
  RED_CEDAR_BARK: 93,
  BLUE_SPRUCE_NEEDLES: 94,
  GRASS_TUFT: 95,
  BRACKEN_FERN: 96,
  CONCRETE_STAIRS: 97,
  BRICK_STAIRS: 98,
  COBBLESTONE_STAIRS: 99,
  HEMP_BALE: 100,
  RUSTED_SIGN_METAL: 101,
  AMBULANCE_PANEL: 102,
  AIRPLANE_FUSELAGE: 103,
  TREE_SIDE_BRANCH: 104,
  CAVE_STONE: 105,
  STALACTITE: 106,
  STALAGMITE: 107,
  MOSSY_CAVE_STONE: 108,
  WET_LIMESTONE: 109,
  DRIPSTONE: 110,
  CAVE_CRYSTAL: 111,
} as const;

function keJoules(massGrams: number, velocityMs: number): number {
  const mKg = massGrams / 1000;
  return Number((0.5 * mKg * velocityMs * velocityMs).toFixed(2));
}

function buildMasterCatalog(): CatalogItem[] {
  const items: CatalogItem[] = [];
  let nextId = 0;

  const push = (item: Omit<CatalogItem, 'id'>) => {
    items.push({ id: nextId++, ...item });
  };

  // =========================================================================
  // 1. CORE NATURAL VOXEL BLOCKS (EXACTLY 82: 12 + 6 + 6 + 6 + 20 + 20 + 12)
  // =========================================================================

  // 1a. 12 Grasses / Ferns / Shrubs / Vintage-Story Berry Bushes
  const shrubs: Array<[string, string, number, number, number, boolean, boolean]> = [
    ['Big Sagebrush', 'Aromatic Artemisia tridentata basin shrub; conceals crouching survivors.', 14, 540, WYTEX_TILES.SAGEBRUSH, false, false],
    ['Silver Sagebrush', 'Silvery high-plains shrub thriving on moist alluvial benches.', 12, 545, WYTEX_TILES.SAGEBRUSH, false, false],
    ['Rubber Rabbitbrush', 'Late-blooming golden-plumed dry steppe shrub.', 11, 550, WYTEX_TILES.SAGEBRUSH, false, false],
    ['Buffalo Tall Grass', 'Native frontier prairie tallgrass providing stealth cover & light slowdown.', 6, 520, WYTEX_TILES.TALL_GRASS, false, false],
    ['Bluebunch Wheatgrass', 'Deep-rooted high-plains bunchgrass hiding crouched hunters.', 7, 525, WYTEX_TILES.TALL_GRASS, false, false],
    ['Western Juniper Shrub', 'Gnarled aromatic conifer scrub on dry rocky slopes.', 22, 555, WYTEX_TILES.SAGEBRUSH, false, false],
    ['Mountain Mahogany', 'Dense iron-hard foothill scrub wood.', 26, 575, WYTEX_TILES.SAGEBRUSH, false, false],
    ['Bracken Fern', 'Shaded conifer-understory fern fronds concealing footsteps.', 5, 515, WYTEX_TILES.BRACKEN_FERN, false, false],
    ['Creek Sedge', 'Dense riparian sedge marking shallow water tables.', 8, 560, WYTEX_TILES.TALL_GRASS, false, false],
    ['Plains Prickly Pear', 'Spined dryland cactus pad on sandy southern aspects.', 10, 620, WYTEX_TILES.SAGEBRUSH, false, false],
    ['Wild Chokecherry Bush', 'Wild frontier berry thicket loaded with ripe chokecherries — press [F] to harvest!', 15, 550, WYTEX_TILES.BERRY_BUSH_RIPE, true, true],
    ['Harvested Berry Bush', 'Recently plucked wild chokecherry bush; regrows fresh berries over time.', 14, 550, WYTEX_TILES.BERRY_BUSH_BARE, true, false],
  ];
  for (const [name, summary, mass, ignK, tileId, isBerry, hasBerries] of shrubs) {
    push({
      code: `nat_shrub_${name.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`,
      name,
      category: 'natural_blocks',
      subcategory: isBerry ? 'Forageable Berry Bushes' : 'Grasses, Ferns & Shrubs',
      massKg: Number((mass * 0.125).toFixed(2)),
      volumeL: 125,
      durability: 18,
      thermalInsulationClo: 0.08,
      hardness: 1.5,
      acousticLossDb: 2.5,
      summary,
      voxelBlock: {
        densityKgM3: mass * 4,
        compressiveLimitKpa: 40,
        shearLimitKpa: 20,
        tensileTransferRatio: 0.1,
        frictionMu: 0.65,
        thermalConductivity: 0.08,
        ignitionTempK: ignK,
        fuelEnergyKj: 1800,
        radiationMu: 0.02,
        isSolid: false,
        isWalkThrough: true,
        isFoliage: true,
        isCutout: true,
        requiresGroundSupport: true,
        isBerryBush: isBerry,
        hasBerries,
        stealthCover: isBerry ? 0.68 : 0.58,
        wytexTileId: tileId,
        maxHp: 18,
        penetrationResistanceJ: 15,
        ricochetFactor: 0.0,
      },
    });
  }

  // 1b. 6 Native Medicinal Flowers
  const flowers: Array<[string, string]> = [
    ['Western Yarrow', 'Hemostatic wildflower; crushed leaves slow superficial bleeding.'],
    ['Wild Bergamot', 'Antiseptic native mint family bloom found near creek meadows.'],
    ['Heartleaf Arnica', 'Subalpine yellow aster used in bruise & sprain poultices.'],
    ['Fireweed', 'Early colonizer of charred timber burns; edible young shoots.'],
    ['Purple Coneflower', 'Prairie Echinacea root supporting immune resilience.'],
    ['Silvery Lupine', 'Nitrogen-fixing foothill bloom; toxic seeds if unboiled.'],
  ];
  for (const [name, summary] of flowers) {
    push({
      code: `nat_flower_${name.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`,
      name,
      category: 'natural_blocks',
      subcategory: 'Native Medicinal Flowers',
      massKg: 0.35,
      volumeL: 125,
      durability: 8,
      thermalInsulationClo: 0.02,
      hardness: 1.0,
      acousticLossDb: 0.5,
      summary,
      voxelBlock: {
        densityKgM3: 12,
        compressiveLimitKpa: 10,
        shearLimitKpa: 5,
        tensileTransferRatio: 0.05,
        frictionMu: 0.55,
        thermalConductivity: 0.05,
        ignitionTempK: 510,
        fuelEnergyKj: 400,
        radiationMu: 0.01,
        isSolid: false,
        isWalkThrough: true,
        isFoliage: true,
        isCutout: true,
        requiresGroundSupport: true,
        stealthCover: 0.25,
        wytexTileId: WYTEX_TILES.FLOWER_YARROW,
        maxHp: 8,
        penetrationResistanceJ: 5,
        ricochetFactor: 0,
      },
    });
  }

  // 1c. 6 Native Tree Leaf/Needle Blocks (Fancy see-through alpha cutout & walk-through with drag & stealth!)
  const leaves: Array<[string, number, string]> = [
    ['Lodgepole Pine Needles', WYTEX_TILES.PINE_NEEDLES, 'Fancy see-through conifer boughs; walk through slowly for canopy concealment.'],
    ['Ponderosa Pine Needles', WYTEX_TILES.PONDEROSA_NEEDLES, 'Long-needle foothill pine boughs; aromatic warm-green pitch.'],
    ['Engelmann Spruce Needles', WYTEX_TILES.SPRUCE_NEEDLES, 'High-elevation blue-green spruce boughs shedding snow well.'],
    ['Douglas Fir Needles', WYTEX_TILES.DOUGLAS_FIR_NEEDLES, 'Soft-needle montane fir foliage with deep forest-emerald shade cover.'],
    ['Quaking Aspen Leaves', WYTEX_TILES.ASPEN_LEAVES, 'Golden-green clonal grove foliage fluttering loudly in wind.'],
    ['Plains Cottonwood Leaves', WYTEX_TILES.COTTONWOOD_LEAVES, 'Broad riparian canopy strictly lining valley creek beds.'],
  ];
  for (const [name, tile, summary] of leaves) {
    push({
      code: `nat_leaves_${name.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`,
      name,
      category: 'natural_blocks',
      subcategory: 'Native Tree Canopies',
      massKg: 4.5,
      volumeL: 125,
      durability: 22,
      thermalInsulationClo: 0.12,
      hardness: 1.2,
      acousticLossDb: 3.2,
      summary,
      voxelBlock: {
        densityKgM3: 36,
        compressiveLimitKpa: 30,
        shearLimitKpa: 18,
        tensileTransferRatio: 0.15,
        frictionMu: 0.5,
        thermalConductivity: 0.06,
        ignitionTempK: 530,
        fuelEnergyKj: 2600,
        radiationMu: 0.03,
        isSolid: false,
        isWalkThrough: true,
        isFoliage: true,
        isCutout: true,
        isTreeLeaf: true,
        stealthCover: 0.72,
        wytexTileId: tile,
        maxHp: 22,
        penetrationResistanceJ: 25,
        ricochetFactor: 0,
      },
    });
  }

  // 1d. 6 Native Wood Logs
  const logs: Array<[string, number, number, string]> = [
    ['Lodgepole Pine Log', 470, WYTEX_TILES.LODGEPOLE_BARK, 'Straight structural timber prized for ranch posts & rafters.'],
    ['Ponderosa Pine Log', 510, WYTEX_TILES.LODGEPOLE_BARK, 'Thick furrowed fire-resistant bark; heavy heartwood.'],
    ['Engelmann Spruce Log', 430, WYTEX_TILES.LODGEPOLE_BARK, 'Lightweight high-altitude tonewood timber.'],
    ['Douglas Fir Log', 550, WYTEX_TILES.LODGEPOLE_BARK, 'High shear-strength structural beam timber.'],
    ['Quaking Aspen Log', 420, WYTEX_TILES.ASPEN_BARK, 'Chalk-white clonal trunk; clean smokeless campfire fuel.'],
    ['Plains Cottonwood Log', 440, WYTEX_TILES.LODGEPOLE_BARK, 'Gnarled thick-barked riparian timber along valley creeks.'],
  ];
  for (const [name, density, tile, summary] of logs) {
    push({
      code: `nat_log_${name.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`,
      name,
      category: 'natural_blocks',
      subcategory: 'Native Timber Logs',
      massKg: Number((density * 0.125).toFixed(2)),
      volumeL: 125,
      durability: 140,
      thermalInsulationClo: 0.35,
      hardness: 3.2,
      acousticLossDb: 11.5,
      summary,
      voxelBlock: {
        densityKgM3: density,
        compressiveLimitKpa: 28000,
        shearLimitKpa: 5800,
        tensileTransferRatio: 0.52,
        frictionMu: 0.72,
        thermalConductivity: 0.14,
        ignitionTempK: 585,
        fuelEnergyKj: 14500,
        radiationMu: 0.08,
        isSolid: true,
        isTreeLog: true,
        wytexTileId: tile,
        maxHp: 140,
        penetrationResistanceJ: 980,
        ricochetFactor: 0.08,
      },
    });
  }

  // 1e. 20 Soils / Ground Blocks
  const soils: Array<[string, number, number, number, boolean, boolean, string]> = [
    ['High Plains Loam', 1420, 0.76, WYTEX_TILES.LOAM, true, false, 'Fertile wind-blown valley topsoil supporting shortgrass.'],
    ['Sandy Sage Soil', 1560, 0.68, WYTEX_TILES.SAGE_SOIL, true, false, 'Dry basin aridisol with gritty quartz dust.'],
    ['Wet Bentonite Clay', 1780, 0.12, WYTEX_TILES.WET_BENTONITE, true, false, 'Notoriously slick alkali gumbo clay — causes severe boot slide.'],
    ['Dry Bentonite Clay', 1620, 0.72, WYTEX_TILES.WET_BENTONITE, true, false, 'Cracked popcorn-textured swelling clay; turns lethal when wet.'],
    ['Alkaline Flat Crust', 1680, 0.54, WYTEX_TILES.ALKALINE_CRUST, true, false, 'Crystalline evaporite salt crust across endorheic basins.'],
    ['Alpine Scree', 1940, 0.48, WYTEX_TILES.ALPINE_SCREE, true, false, 'Loose angular granite talus shifting underfoot on steep ridges.'],
    ['Creek Gravel', 1860, 0.6, WYTEX_TILES.CREEK_GRAVEL, true, false, 'Rounded cobble & pebble bars with loud crunching footsteps.'],
    ['River Silt', 1510, 0.34, WYTEX_TILES.LOAM, true, false, 'Fine damp riparian sediment along snowmelt channels.'],
    ['Conifer Pine Duff', 640, 0.64, WYTEX_TILES.LOAM, true, false, 'Dry needle litter dampening footsteps but feeding ground fires.'],
    ['Valley Meadow Sod', 1380, 0.78, WYTEX_TILES.LOAM, true, false, 'Root-bound valley grass turf with high boot traction.'],
    ['Red Desert Sand', 1600, 0.56, WYTEX_TILES.SANDSTONE, true, false, 'Iron-oxide stained aeolian dune sand.'],
    ['Packed Ranch Dirt', 1720, 0.7, WYTEX_TILES.SAGE_SOIL, true, false, 'Compacted gravel-dirt ranch track.'],
    ['Wind-Drifted Snow', 260, 0.38, WYTEX_TILES.SNOW, true, false, 'Deep leeward powder drift; high stamina drag & chilling wetness.'],
    ['Packed Snow Crust', 440, 0.32, WYTEX_TILES.SNOW, true, false, 'Wind-scoured sastrugi snow slab.'],
    ['Permafrost Loam', 1820, 0.42, WYTEX_TILES.ALPINE_SCREE, true, false, 'Frozen high-elevation subsoil resistant to digging.'],
    ['Subalpine Peat', 920, 0.5, WYTEX_TILES.LOAM, true, false, 'Spongy wet organic bog soil; burns slowly when dried.'],
    ['Volcanic Ash Deposit', 1120, 0.52, WYTEX_TILES.ALKALINE_CRUST, true, false, 'Pale Tertiary tuffaceous ash horizon.'],
    ['Charred Wildfire Duff', 710, 0.58, WYTEX_TILES.BASALT, true, false, 'Blackened ash & charcoal left after dry-lightning fire.'],
    ['Shale Talus', 1880, 0.44, WYTEX_TILES.SHALE, true, false, 'Brittle platy shale fragments skittering downhill.'],
    ['Snowmelt Creek Water', 1000, 0.25, WYTEX_TILES.WATER, false, true, 'Near-freezing Rocky Mountain snowmelt; rapidly spikes wetness & hypothermia.'],
  ];
  for (const [name, density, mu, tile, isSolid, isLiquid, summary] of soils) {
    push({
      code: `nat_soil_${name.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`,
      name,
      category: 'natural_blocks',
      subcategory: 'Frontier Soils & Ground',
      massKg: Number((density * 0.125).toFixed(2)),
      volumeL: 125,
      durability: isLiquid ? 10 : 65,
      thermalInsulationClo: 0.25,
      hardness: isLiquid ? 1 : 2.5,
      acousticLossDb: 14,
      summary,
      voxelBlock: {
        densityKgM3: density,
        compressiveLimitKpa: 4500,
        shearLimitKpa: 900,
        tensileTransferRatio: 0.08,
        frictionMu: mu,
        thermalConductivity: isLiquid ? 0.58 : 0.9,
        ignitionTempK: name.includes('Duff') ? 560 : 0,
        fuelEnergyKj: name.includes('Duff') ? 3200 : 0,
        radiationMu: 0.16,
        isSolid,
        isLiquid,
        isBedrockAnchor: isSolid,
        wytexTileId: tile,
        maxHp: 65,
        penetrationResistanceJ: isLiquid ? 120 : 1450,
        ricochetFactor: 0.06,
      },
    });
  }

  // 1f. 20 Frontier Stones & Minerals
  const stones: Array<[string, number, number, number, string]> = [
    ['Highline Granite', 2680, 0.85, WYTEX_TILES.GRANITE, 'Coarse crystalline uplift bedrock; extreme compression strength.'],
    ['Basin Basalt', 2920, 0.82, WYTEX_TILES.BASALT, 'Dense dark mafic volcanic rock; high ballistic ricochet.'],
    ['Deep Gneiss', 2740, 0.84, WYTEX_TILES.GRANITE, 'Banded metamorphic core stone beneath the highline uplift.'],
    ['Quartzite', 2650, 0.8, WYTEX_TILES.GRANITE, 'Fused silica metamorphic rock; sparks steel tools.'],
    ['Red Mesa Sandstone', 2320, 0.78, WYTEX_TILES.SANDSTONE, 'Porous iron-stained sedimentary host rock for roll-front uranium.'],
    ['Siltstone', 2400, 0.74, WYTEX_TILES.SANDSTONE, 'Fine clastic basin bed between sandstone strata.'],
    ['Mudstone', 2350, 0.7, WYTEX_TILES.SHALE, 'Massive fine-grained sedimentary claystone.'],
    ['Greyback Shale', 2420, 0.66, WYTEX_TILES.SHALE, 'Fissile siliceous canyon shale weathering into bentonite.'],
    ['Timberline Oil Shale', 2260, 0.68, WYTEX_TILES.SHALE, 'Kerogen-rich lacustrine marlstone capable of retorting fuel oil.'],
    ['Chalkrock Limestone', 2580, 0.8, WYTEX_TILES.LIMESTONE, 'Pale cliff-forming marine carbonate; lime & cement feedstock.'],
    ['Cragback Dolomite', 2840, 0.82, WYTEX_TILES.LIMESTONE, 'Dense magnesium carbonate ridge caprock.'],
    ['Travertine', 2460, 0.76, WYTEX_TILES.LIMESTONE, 'Banded hydrothermal spring carbonate.'],
    ['Chert', 2600, 0.75, WYTEX_TILES.SHALE, 'Conchoidal microcrystalline flint nodule for fire-starting.'],
    ['Obsidian', 2400, 0.62, WYTEX_TILES.BASALT, 'Volcanic glass from ancient caldera flows; razor fracture edges.'],
    ['Pumice', 850, 0.86, WYTEX_TILES.LIMESTONE, 'Vesicular lightweight volcanic abrasive stone.'],
    ['Welded Tuff', 2180, 0.78, WYTEX_TILES.SANDSTONE, 'Compacted ash-flow ignimbrite.'],
    ['Evaporite', 2160, 0.68, WYTEX_TILES.ALKALINE_CRUST, 'Basin gypsum & halite mineral bed.'],
    ['Trona Bedrock', 2140, 0.72, WYTEX_TILES.ALKALINE_CRUST, 'Alkali Flats sodium sesquicarbonate host rock.'],
    ['Coal-Bearing Clastic', 2380, 0.74, WYTEX_TILES.SHALE, 'Carbonaceous sandstone bracketing Redpine coal seams.'],
    ['Redpine Scoria', 2240, 0.84, WYTEX_TILES.SCORIA, 'Baked brick-red clinker formed over ancient burning coal beds.'],
  ];
  for (const [name, density, mu, tile, summary] of stones) {
    push({
      code: `nat_stone_${name.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`,
      name,
      category: 'natural_blocks',
      subcategory: 'Frontier Geological Strata',
      massKg: Number((density * 0.125).toFixed(2)),
      volumeL: 125,
      durability: 320,
      thermalInsulationClo: 0.2,
      hardness: 6.5,
      acousticLossDb: 28,
      summary,
      voxelBlock: {
        densityKgM3: density,
        compressiveLimitKpa: 95000,
        shearLimitKpa: 12000,
        tensileTransferRatio: 0.14,
        frictionMu: mu,
        thermalConductivity: 2.2,
        ignitionTempK: 0,
        fuelEnergyKj: 0,
        radiationMu: 0.42,
        isSolid: true,
        isBedrockAnchor: true,
        wytexTileId: tile,
        maxHp: 320,
        penetrationResistanceJ: 6800,
        ricochetFactor: 0.45,
      },
    });
  }

  // 1g. 12 Geological Ores
  const ores: Array<[string, number, number, number, string]> = [
    ['Hematite Iron Ore', 3850, WYTEX_TILES.IRON_ORE, 0, 'Rust-red iron oxide seam smelted for wrought iron & steel.'],
    ['Magnetite Iron Ore', 4100, WYTEX_TILES.IRON_ORE, 0, 'High-grade black magnetic iron ore in Precambrian basement.'],
    ['Chalcopyrite Copper Ore', 3500, WYTEX_TILES.COPPER_ORE, 0, 'Brassy sulfide ore yielding copper for brass casings & wire.'],
    ['Malachite Copper Ore', 3300, WYTEX_TILES.COPPER_ORE, 0, 'Oxidized green carbonate copper vein near fractured limestone.'],
    ['Cassiterite Tin Ore', 3900, WYTEX_TILES.LEAD_ORE, 0, 'Dense tin oxide vein alloyed with copper for bronze bearings.'],
    ['Bituminous Coal Seam', 1380, WYTEX_TILES.COAL_ORE, 0, 'High-BTU Powder River basin coal for forge smelting & heating.'],
    ['Native Sulfur Vent', 2070, WYTEX_TILES.GOLD_ORE, 0, 'Geothermal brimstone crystals essential for black powder & acid.'],
    ['Galena Lead Ore', 4850, WYTEX_TILES.LEAD_ORE, 0, 'Heavy silver-gray lead sulfide for bullet casting & rad shielding.'],
    ['Native Silver Quartz Vein', 3100, WYTEX_TILES.LEAD_ORE, 0, 'Hydrothermal quartz stringer bearing native silver.'],
    ['Native Gold Quartz Vein', 3250, WYTEX_TILES.GOLD_ORE, 0, 'South Pass style gold-bearing metamorphic quartz vein.'],
    ['Trona Soda Ash Ore', 2140, WYTEX_TILES.ALKALINE_CRUST, 0, 'Frontier industrial evaporite refined into glass & chemical alkali.'],
    ['Roll-Front Uranium Ore', 3450, WYTEX_TILES.URANIUM_ORE, 14.5, 'Sandstone redox uraninite deposit emitting real ionizing flux attenuated by concrete/lead.'],
  ];
  for (const [name, density, tile, radMsv, summary] of ores) {
    push({
      code: `nat_ore_${name.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`,
      name,
      category: 'natural_blocks',
      subcategory: 'Frontier Geological Ores',
      massKg: Number((density * 0.125).toFixed(2)),
      volumeL: 125,
      durability: 360,
      thermalInsulationClo: 0.15,
      hardness: 7.0,
      acousticLossDb: 30,
      summary,
      voxelBlock: {
        densityKgM3: density,
        compressiveLimitKpa: 110000,
        shearLimitKpa: 14000,
        tensileTransferRatio: 0.18,
        frictionMu: 0.8,
        thermalConductivity: 2.8,
        ignitionTempK: name.includes('Coal') ? 690 : name.includes('Sulfur') ? 510 : 0,
        fuelEnergyKj: name.includes('Coal') ? 32000 : 0,
        radiationMu: name.includes('Lead') ? 1.45 : 0.55,
        emitsRadiationMsvH: radMsv > 0 ? radMsv : undefined,
        isSolid: true,
        isBedrockAnchor: true,
        wytexTileId: tile,
        maxHp: 360,
        penetrationResistanceJ: 7400,
        ricochetFactor: 0.48,
      },
    });
  }

  // =========================================================================
  // 2. PROCESSED & ARCHITECTURAL BLOCKS (EXACTLY 318)
  // =========================================================================
  // First 20 canonical hero architectural blocks matching BLOCK_IDS 83..102
  const heroArch: Array<[string, number, number, number, number, number, number, number, number, string]> = [
    ['Milled Pine Lumber Wall', 480, 18000, 4200, 0.45, 0.08, 12, 820, WYTEX_TILES.PINE_LUMBER, '0.5m milled lodgepole framing wall; penetrable by rifle rounds.'],
    ['Load-Bearing Timber Post', 540, 32000, 6400, 0.58, 0.09, 13, 1150, WYTEX_TILES.TIMBER_POST, 'Vertical structural support column; destroying it triggers roof collapse.'],
    ['Milled Pine Floor Plank', 470, 16000, 4800, 0.52, 0.08, 11, 780, WYTEX_TILES.PINE_LUMBER, 'Tongue-and-groove subfloor deck block.'],
    ['Split Cedar Shingle Roof', 420, 11000, 3200, 0.42, 0.07, 9, 520, WYTEX_TILES.SHINGLE_ROOF, 'Sloped weatherproof ranch roofing shedding snow load.'],
    ['Poured Concrete Block', 2350, 42000, 9500, 0.25, 0.48, 32, 5400, WYTEX_TILES.CONCRETE, 'High-compression foundation & bunker masonry; stops handgun & shotgun rounds.'],
    ['Steel-Reinforced Concrete', 2520, 68000, 18000, 0.62, 0.58, 36, 8200, WYTEX_TILES.CONCRETE, 'Rebar-tied structural concrete rated for silo & checkpoint bunkers.'],
    ['Structural Steel I-Beam', 7850, 240000, 115000, 0.88, 0.95, 22, 12500, WYTEX_TILES.STEEL_BEAM, 'Extreme cantilever tensile transfer; ricochets standard rifle ballistics.'],
    ['Corrugated Tin Sheet', 1200, 9000, 4000, 0.55, 0.14, 6, 480, WYTEX_TILES.CORRUGATED_TIN, 'Thin ranch outbuilding siding; leaks acoustics and easily pierced by rifle fire.'],
    ['Lead Radiation Shielding', 11340, 18000, 7500, 0.35, 3.6, 38, 6200, WYTEX_TILES.LEAD_SHIELDING, 'High-atomic-density lead bricks providing near-total Beer-Lambert radiation attenuation.'],
    ['Filled Sandbag Barricade', 1850, 14000, 2200, 0.12, 0.34, 24, 3400, WYTEX_TILES.SANDBAG, '0.5m waist-high National Guard firing cover absorbing rifle energy cleanly.'],
    ['Asphalt Highway Slab', 2360, 38000, 7200, 0.18, 0.42, 26, 5100, WYTEX_TILES.ASPHALT, 'Weathered highline county highway blacktop.'],
    ['Framed Pine Window Sill', 390, 12000, 3100, 0.38, 0.05, 5, 320, WYTEX_TILES.WINDOW_FRAME, '0.5m firing port window casement for height-over-bore shooting.'],
    ['Heavy Pine Door Panel', 490, 14000, 3600, 0.44, 0.07, 10, 620, WYTEX_TILES.PINE_DOOR, 'Solid plank ranch door breachable by Heavy Ranch Hand infected.'],
    ['Split-Rail Lodgepole Fence', 360, 10000, 2800, 0.38, 0.04, 2, 420, WYTEX_TILES.TIMBER_POST, 'Traditional frontier ranch boundary rail; 1.0m vaultable cover.'],
    ['Stone-Ring Campfire Hearth', 1400, 22000, 4000, 0.15, 0.2, 8, 2200, WYTEX_TILES.CAMPFIRE, 'Active radiant thermal hearth warming surrounding voxels and drying wet gear.'],
    ['Fractured Rubble Debris', 1650, 8000, 1200, 0.05, 0.25, 16, 1800, WYTEX_TILES.RUBBLE, 'Collapsed masonry & timber detritus from structural failure.'],
    ['Concrete Jersey Barrier', 2400, 48000, 11000, 0.3, 0.5, 30, 6400, WYTEX_TILES.CONCRETE, 'Highway checkpoint ballistic barrier; waist-high crouch cover.'],
    ['Mine Cribbing Timber', 580, 38000, 7600, 0.6, 0.1, 14, 1300, WYTEX_TILES.TIMBER_POST, 'Treated Douglas fir shaft-support beam holding back overburden.'],
    ['National Guard Supply Crate', 420, 12000, 3500, 0.4, 0.09, 10, 680, WYTEX_TILES.CRATE, 'Olive-drab stenciled ammo & MRE wooden footlocker.'],
    ['Galvanized Chainlink Fence', 280, 16000, 6800, 0.65, 0.04, 1, 90, WYTEX_TILES.STEEL_BEAM, 'Perimeter checkpoint mesh permitting sight and bullets through.'],
    ['Open Pine Door Panel', 490, 14000, 3600, 0.44, 0.02, 2, 120, WYTEX_TILES.PINE_DOOR, 'Swung-open ranch door passage; press [F] to latch shut against infected.'],
    ['Reinforced Steel Bunker Door', 4800, 160000, 72000, 0.85, 0.8, 28, 8600, WYTEX_TILES.IRON_DOOR, 'Heavy riveted iron door — completely blocks zombies from opening or breaching.'],
    ['Open Steel Bunker Door', 4800, 160000, 72000, 0.85, 0.05, 4, 200, WYTEX_TILES.IRON_DOOR, 'Open reinforced bunker doorway; press [F] to bolt shut.'],
    ['Clear Architectural Glass', 2500, 26000, 6500, 0.12, 0.14, 14, 180, WYTEX_TILES.GLASS_CLEAR, 'Translucent window glass pane; shatters cleanly under ballistic trauma.'],
    ['Amber Stained Glass', 2520, 26000, 6500, 0.12, 0.14, 14, 180, WYTEX_TILES.GLASS_AMBER, 'Warm amber-tinted frontier glass pane casting golden indoor light.'],
    ['Sage Tinted Glass', 2520, 26000, 6500, 0.12, 0.14, 14, 180, WYTEX_TILES.GLASS_SAGE, 'Soft mountain-sage architectural glazing.'],
    ['Cobalt Stained Glass', 2520, 26000, 6500, 0.12, 0.14, 14, 180, WYTEX_TILES.GLASS_COBALT, 'Deep cobalt frontier saloon & chapel stained glass.'],
    ['Smoked Privacy Glass', 2550, 28000, 6800, 0.12, 0.15, 16, 220, WYTEX_TILES.GLASS_SMOKED, 'Dark tinted glass masking indoor silhouettes from passing infected.'],
    ['Carpentry Workbench', 620, 22000, 5200, 0.48, 0.1, 14, 980, WYTEX_TILES.CARPENTRY_BENCH, 'Dynamic woodworking station — press [F] to craft doors, frames, glass & furniture.'],
    ['Blacksmith Forge & Anvil', 2900, 82000, 22000, 0.45, 0.45, 26, 5200, WYTEX_TILES.SMITHING_FORGE, 'Dynamic smelting & forging bench — press [F] to smelt ores into iron doors & tools.'],
    ['Ammunition Reloading Bench', 880, 26000, 6800, 0.5, 0.18, 16, 1400, WYTEX_TILES.RELOADING_BENCH, 'Dynamic brass press & scale — press [F] to handload .30-06, .300 BLK & 12ga ammo.'],
    ['Field Cooking & Herbal Bench', 740, 20000, 4800, 0.4, 0.12, 12, 850, WYTEX_TILES.COOKING_HERBAL_BENCH, 'Dynamic camp kitchen & apothecary — press [F] to roast hunted game, berries & yarrow gauze.'],
    ['Weathered Red Barn Siding', 490, 18500, 4400, 0.46, 0.08, 12, 840, WYTEX_TILES.BARN_SIDING, 'Classic iron-oxide painted frontier barn board siding.'],
    ['Frontier Town Brick Masonry', 2180, 48000, 10200, 0.24, 0.46, 30, 5600, WYTEX_TILES.BRICK_MASONRY, 'Kiln-fired brick masonry used across Highline general store & sheriff office.'],
    // 42 New Hero Blocks (BLOCK_IDS 117..158)
    ['Barbed Wire Entanglement', 340, 8000, 3200, 0.45, 0.04, 2, 180, WYTEX_TILES.BARBED_WIRE, 'Craftable defensive tangle that shreds and slows infected & raiders.'],
    ['Punji Timber Spike Trap', 460, 12000, 4200, 0.42, 0.06, 4, 340, WYTEX_TILES.SPIKE_TRAP, 'Sharpened lodgepole stakes impaling anything stepping across the perimeter.'],
    ['Boarded-Up Window Planks', 520, 16000, 4100, 0.45, 0.09, 12, 740, WYTEX_TILES.BOARDED_WINDOW, 'Nailed horizontal pine storm boards sealing abandoned house windows.'],
    ['Radioactive Uranium Drum', 3200, 62000, 19000, 0.65, 0.85, 22, 4200, WYTEX_TILES.URANIUM_DRUM, 'Leaking yellow-banded nuclear waste drum emitting lethal gamma flux — requires Hazmat Suit!'],
    ['Wild Hemp Cannabis Crop', 45, 30, 18, 0.08, 0.02, 2, 25, WYTEX_TILES.CANNABIS_CROP, 'Tall aromatic hemp/cannabis plant — harvest for hemp cloth, rucksacks, CBD & joints; catches fire near flame!'],
    ['Smoldering Burnt Crop', 38, 25, 14, 0.05, 0.02, 2, 20, WYTEX_TILES.BURNT_CROP, 'Charred black smoldering crop stalks left behind after fire sweeps a farm.'],
    ['Galvanized Grain Silo Wall', 2800, 74000, 28000, 0.72, 0.34, 18, 3900, WYTEX_TILES.SILO_METAL, 'Riveted corrugated galvanized steel panels from high-plains agricultural silos.'],
    ['Weathered Trailer Siding', 980, 14000, 5200, 0.48, 0.12, 8, 620, WYTEX_TILES.TRAILER_SIDING, 'Faded ribbed aluminum siding found on mobile-home trailer parks.'],
    ['Frontier Store Counter', 560, 18000, 4600, 0.44, 0.08, 12, 860, WYTEX_TILES.STORE_COUNTER, 'Varnished pine shop counter & glass display base for grocery and gun shops.'],
    ['Pitch-Soaked Torch Post', 420, 11000, 3200, 0.38, 0.06, 4, 280, WYTEX_TILES.TORCH_POST, 'Burning frontier pine-pitch torch illuminating night camps and igniting nearby dry crops.'],
    ['Cracked Frontier Asphalt', 2280, 34000, 6800, 0.16, 0.4, 24, 4600, WYTEX_TILES.CRACKED_ASPHALT, 'Frost-heaved county road blacktop split by weeds and rubble.'],
    ['Timber Climbing Ladder', 380, 14000, 3800, 0.48, 0.04, 3, 240, WYTEX_TILES.WOOD_LADDER, 'Vertical lodgepole climbing ladder for fire watchtowers, lofts, and shafts.'],
    ['Galvanized Steel Ladder', 2400, 82000, 32000, 0.78, 0.24, 8, 2400, WYTEX_TILES.METAL_LADDER, 'Bolted bunker & silo access ladder engineered for vertical shafts.'],
    ['Hinged Pine Trapdoor', 460, 14000, 3600, 0.44, 0.06, 8, 520, WYTEX_TILES.WOOD_TRAPDOOR, 'Floor-mounted wooden hatch — press [F] to swing open above ladder shafts.'],
    ['Open Pine Trapdoor', 460, 14000, 3600, 0.44, 0.02, 2, 120, WYTEX_TILES.WOOD_TRAPDOOR, 'Swung-open wooden floor hatch allowing ladder passage.'],
    ['Heavy Vault Hatch Trapdoor', 4600, 145000, 66000, 0.84, 0.76, 26, 7800, WYTEX_TILES.VAULT_TRAPDOOR, 'Cold-War hardened steel doomsday bunker surface hatch — press [F] to unlatch!'],
    ['Open Vault Hatch Trapdoor', 4600, 145000, 66000, 0.84, 0.08, 4, 240, WYTEX_TILES.VAULT_TRAPDOOR, 'Unbolted steel doomsday bunker entry hatch.'],
    ['Milled Pine Stairs', 470, 16000, 4400, 0.46, 0.07, 10, 680, WYTEX_TILES.PINE_STAIRS, 'Stepped 3D lodgepole wooden stairs for porches, cabins, and lofts.'],
    ['Dressed Cobblestone Stairs', 2480, 58000, 12000, 0.2, 0.42, 26, 4800, WYTEX_TILES.COBBLESTONE_STAIRS, 'Stepped dry-laid mountain cobblestone steps.'],
    ['Town Brick Stairs', 2160, 44000, 9600, 0.22, 0.44, 26, 4600, WYTEX_TILES.BRICK_STAIRS, 'Kiln-fired brick storefront & porch steps.'],
    ['Poured Concrete Stairs', 2350, 46000, 10200, 0.26, 0.48, 28, 5200, WYTEX_TILES.CONCRETE_STAIRS, 'Cast concrete bunker & civic entrance steps.'],
    ['Stacked Cobblestone Wall', 2560, 66000, 13000, 0.18, 0.44, 28, 5400, WYTEX_TILES.COBBLESTONE, 'Chiseled river & granite cobblestone masonry wall.'],
    ['Mossy Cobblestone Wall', 2490, 60000, 11800, 0.17, 0.43, 28, 5100, WYTEX_TILES.MOSSY_COBBLESTONE, 'Weathered damp mountain stone masonry streaked with lichen and moss.'],
    ['Concrete Cinderblock Wall', 1980, 38000, 8200, 0.24, 0.38, 24, 4200, WYTEX_TILES.CINDERBLOCK, 'Hollow-core gray CMU masonry for sheds, garages, and basements.'],
    ['Vault Reinforced Steel Wall', 7600, 220000, 108000, 0.88, 1.35, 36, 11800, WYTEX_TILES.VAULT_STEEL, 'Heavy riveted Cold-War blast-resistant vault steel plating.'],
    ['Vault Blast Door', 6200, 195000, 92000, 0.86, 1.15, 34, 10200, WYTEX_TILES.VAULT_BLAST_DOOR, 'Armored doomsday bunker bulkhead door with wheel lock.'],
    ['Open Vault Blast Door', 6200, 195000, 92000, 0.86, 0.08, 4, 220, WYTEX_TILES.VAULT_BLAST_DOOR, 'Unsealed armored vault bulkhead passage.'],
    ['Weathered Shiplap Siding', 485, 17500, 4200, 0.45, 0.08, 12, 820, WYTEX_TILES.SHIPLAP, 'Horizontal lapped frontier clapboard siding used on homestead cabins.'],
    ['Split Slate Roof Tile', 2420, 44000, 8800, 0.22, 0.34, 20, 3400, WYTEX_TILES.SLATE_ROOF, 'Dark blue-gray quarried slate roofing shingles built for heavy snowpack.'],
    ['Timber Bookshelf Cabinet', 540, 15000, 3800, 0.42, 0.08, 12, 680, WYTEX_TILES.BOOKSHELF, 'Dusty frontier wooden bookcase stocked with regional field manuals and ledgers.'],
    ['Cracked Frontier Brick', 2040, 36000, 8000, 0.2, 0.42, 26, 4400, WYTEX_TILES.CRACKED_BRICK, 'Frost-spalled weathered brick masonry from neglected town blocks.'],
    ['Bunker Fluorescent Fixture', 620, 14000, 4000, 0.35, 0.08, 6, 420, WYTEX_TILES.FLUORESCENT_LIGHT, 'Emergency battery-backed bunker ceiling lamp casting cool white light underground.'],
    ['Loose Granite Field Rock', 1800, 18000, 4200, 0.1, 0.14, 4, 400, WYTEX_TILES.GROUND_ROCK, 'Pickupable surface cobble stone — press [F] to gather stone material.'],
    ['Fallen Dry Timber Branch', 360, 4000, 1200, 0.2, 0.02, 2, 80, WYTEX_TILES.FALLEN_BRANCH, 'Pickupable deadfall pine branch — press [F] to gather kindling & wood.'],
    ['Glowing Nuclear Coolant', 1240, 200, 100, 0.02, 0.24, 6, 90, WYTEX_TILES.NUCLEAR_SLUDGE, 'Irradiated Continuity Vault reactor sump coolant where Vault Security Ghouls lurk!'],
    ['Explosive Red Fuel Barrel', 920, 18000, 6200, 0.48, 0.14, 10, 640, WYTEX_TILES.EXPLOSIVE_BARREL, 'Volatile red petrol drum — shooting or striking detonates a fiery blast crater!'],
    ['Wild Psilocybin Mushroom', 24, 15, 10, 0.05, 0.01, 1, 10, WYTEX_TILES.PSILOCYBIN_MUSHROOM, 'Rare golden-cap meadow mushroom sprouting near cow patties — enhances focus & perception!'],
    ['Pasture Cow Patty', 140, 40, 20, 0.04, 0.02, 1, 15, WYTEX_TILES.COW_PATTY, 'Fresh meadow manure dropped by grazing cows; wild psilocybin mushrooms sprout nearby.'],
    ['Wild Huckleberry Bush', 18, 45, 22, 0.1, 0.02, 2, 18, WYTEX_TILES.HUCKLEBERRY_BUSH, 'High-country purple huckleberry thicket — press [F] to forage sweet berries!'],
    ['Silver Birch Log', 490, 26000, 5600, 0.5, 0.08, 11, 940, WYTEX_TILES.SILVER_BIRCH_BARK, 'Papery silver-white mountain birch trunk prized for fine carpentry.'],
    ['Western Red Cedar Log', 390, 24000, 5200, 0.52, 0.08, 12, 920, WYTEX_TILES.RED_CEDAR_BARK, 'Aromatic rot-resistant reddish cedar timber for shingles & cabins.'],
    ['Highland Blue Spruce Needles', 38, 32, 18, 0.15, 0.03, 3, 25, WYTEX_TILES.BLUE_SPRUCE_NEEDLES, 'Silvery-blue highland spruce canopy with layered frond depth.'],
    // 3 Architectural Yard & Roof Blocks (BLOCK_IDS 159..161)
    ['White Painted Picket Fence', 450, 14000, 3600, 0.44, 0.06, 6, 480, WYTEX_TILES.SHIPLAP, 'Classic crisp white-painted frontier yard picket fence perimeter.'],
    ['Slanted Cedar Roof Stairs', 420, 14500, 3800, 0.44, 0.07, 10, 620, WYTEX_TILES.SHINGLE_ROOF, 'Slanted red-cedar roof shingle stairs shedding highline mountain snow cleanly.'],
    ['Slanted Slate Roof Stairs', 2400, 44000, 8800, 0.22, 0.34, 20, 3400, WYTEX_TILES.SLATE_ROOF, 'Slanted dark slate roof stairs built for heavy town & cabin snowloads.'],
    // 4 Core Cave & Tree Branch Blocks (BLOCK_IDS 162..165)
    ['Tree Side Branch', 360, 4500, 1400, 0.22, 0.02, 2, 120, WYTEX_TILES.TREE_SIDE_BRANCH, 'Breakable deadwood limb jutting from conifer trunks — yields sticks for crafting.'],
    ['Cave Limestone Wall', 2620, 88000, 14200, 0.16, 0.46, 28, 6200, WYTEX_TILES.CAVE_STONE, 'Damp subterranean karst stone lining natural frontier caverns.'],
    ['Cave Stalactite', 2480, 36000, 6800, 0.14, 0.32, 12, 2400, WYTEX_TILES.STALACTITE, 'Hanging calcium dripstone icicle weeping groundwater from cave ceilings.'],
    ['Cave Stalagmite', 2480, 42000, 7400, 0.16, 0.34, 14, 2800, WYTEX_TILES.STALAGMITE, 'Rising mineral cone formed beneath dripping cavern stalactites.'],
    // 50 New Frontier Architectural, Cave & Homestead Blocks (BLOCK_IDS 166..215)
    ['Mossy Cave Stone', 2540, 74000, 12400, 0.16, 0.42, 26, 5400, WYTEX_TILES.MOSSY_CAVE_STONE, 'Lichen-coated cavern wall near cool underground water drips.'],
    ['Wet Cavern Limestone', 2600, 82000, 13200, 0.18, 0.45, 28, 5800, WYTEX_TILES.WET_LIMESTONE, 'Slick groundwater-glazed karst rock reflecting lantern beams.'],
    ['Banded Dripstone Pillar', 2520, 52000, 9200, 0.18, 0.38, 18, 3600, WYTEX_TILES.DRIPSTONE, 'Speleothem mineral column where stalactite and stalagmite fused.'],
    ['Glowing Cave Quartz Cluster', 2650, 28000, 5200, 0.12, 0.2, 6, 1600, WYTEX_TILES.CAVE_CRYSTAL, 'Faintly luminous subterranean mineral crystal veining deep chambers.'],
    ['Split Pine Half-Slab', 470, 14000, 3800, 0.45, 0.06, 8, 560, WYTEX_TILES.PINE_LUMBER, 'Level transition slab for smooth cabin porch and doorstep entries.'],
    ['Cobble Entry Slab', 2480, 52000, 11000, 0.22, 0.38, 22, 4200, WYTEX_TILES.COBBLESTONE, 'Low threshold stone slab stepping smoothly onto foundations.'],
    ['Concrete Curb Slab', 2350, 44000, 9200, 0.26, 0.42, 24, 4600, WYTEX_TILES.CONCRETE, 'Poured foundation apron slab bridging terrain slopes to doorways.'],
    ['Red Brick Entry Slab', 2160, 42000, 9000, 0.24, 0.4, 22, 4200, WYTEX_TILES.BRICK_MASONRY, 'Low kiln-brick doorstep slab for frontier shops.'],
    ['Timber Cabin Foundation', 560, 36000, 7400, 0.56, 0.14, 14, 1400, WYTEX_TILES.TIMBER_POST, 'Deep-set sill log footing keeping cabins level on hillsides.'],
    ['Quarried Granite Foundation', 2680, 96000, 15200, 0.24, 0.52, 32, 6800, WYTEX_TILES.GRANITE, 'Heavy dressed stone plinth anchoring buildings into slopes.'],
    ['Fieldstone Chimney Block', 2520, 68000, 12200, 0.18, 0.44, 28, 5400, WYTEX_TILES.COBBLESTONE, 'Mortared flue stone for cabin woodstoves and hearths.'],
    ['Terracotta Ridge Cap', 1980, 32000, 6800, 0.22, 0.28, 16, 2800, WYTEX_TILES.SCORIA, 'Curved clay ridge tile sealing pitched roof peaks.'],
    ['Standing-Seam Tin Roof', 1320, 12000, 5200, 0.58, 0.16, 8, 680, WYTEX_TILES.CORRUGATED_TIN, 'Waterproof pitched metal roofing for ranch barns and sheds.'],
    ['Dark Pine Shingle Roof', 430, 12000, 3400, 0.44, 0.08, 10, 580, WYTEX_TILES.SHINGLE_ROOF, 'Charred-oil treated wood shingle decking for mountain storms.'],
    ['Aged Barn Beam', 540, 30000, 6400, 0.58, 0.09, 13, 1180, WYTEX_TILES.BARN_SIDING, 'Heavy adze-hewn loft beam bracing iron-oxide barns.'],
    ['Chalked Clapboard Trim', 490, 16500, 4000, 0.44, 0.07, 11, 760, WYTEX_TILES.SHIPLAP, 'Sun-bleached frontier cornice trim and corner boarding.'],
    ['Wrought Iron Fence Panel', 6900, 160000, 74000, 0.82, 0.5, 8, 4200, WYTEX_TILES.STEEL_BEAM, 'Decorative spear-top estate and graveyard iron fencing.'],
    ['Ranch Corral Gate', 440, 14000, 3600, 0.44, 0.05, 4, 420, WYTEX_TILES.TIMBER_POST, 'Wide timber livestock chute gate framing pasture pens.'],
    ['Sandstone Ashlar Block', 2340, 48000, 8800, 0.18, 0.42, 26, 4800, WYTEX_TILES.SANDSTONE, 'Cut desert masonry block for canyon ruins and outposts.'],
    ['Carved Sandstone Pillar', 2340, 52000, 9200, 0.2, 0.44, 26, 5100, WYTEX_TILES.SANDSTONE, 'Fluted mesa stone support column.'],
    ['Chiseled Basalt Block', 2920, 98000, 15000, 0.2, 0.5, 32, 7200, WYTEX_TILES.BASALT, 'Dark volcanic dressed masonry for fortified basements.'],
    ['Packed Cobble Roadway', 2520, 62000, 12000, 0.2, 0.42, 26, 5200, WYTEX_TILES.CREEK_GRAVEL, 'Crown-graded frontier town street cobble.'],
    ['Painted Timber Shutters', 460, 12000, 3200, 0.42, 0.06, 8, 520, WYTEX_TILES.PINE_LUMBER, 'Hinged storm shutters protecting frontier cabin glass.'],
    ['Reinforced Steel Shutter', 5800, 175000, 82000, 0.85, 0.92, 28, 8800, WYTEX_TILES.STEEL_BEAM, 'Slotted ballistic steel window shutter for safehouses.'],
    ['Tarp-Wrapped Supply Bale', 380, 9000, 2800, 0.3, 0.06, 6, 420, WYTEX_TILES.HEMP_BALE, 'Weatherproof lashed hemp cargo bale stacked in barns.'],
    ['Stacked Hay Bale', 210, 4000, 1200, 0.18, 0.04, 4, 220, WYTEX_TILES.HEMP_BALE, 'Golden dry meadow hay bale for livestock shelters.'],
    ['Cedar Planter Box', 480, 12000, 3200, 0.38, 0.08, 8, 480, WYTEX_TILES.RED_CEDAR_BARK, 'Raised homestead herb trough lined with rich loam.'],
    ['Stone Wellhead Rim', 2560, 70000, 13200, 0.18, 0.44, 28, 5400, WYTEX_TILES.MOSSY_COBBLESTONE, 'Curved mossy masonry ring capping frontier water wells.'],
    ['Pantry Shelving Unit', 520, 14000, 3400, 0.42, 0.07, 10, 580, WYTEX_TILES.BOOKSHELF, 'Slatted pine storage rack for canned goods and jars.'],
    ['Oak Saloon Bar Front', 640, 20000, 4800, 0.48, 0.09, 13, 940, WYTEX_TILES.STORE_COUNTER, 'Paneled hardwood counter rescued from Highline tavern.'],
    ['Vault Hazard Stripe Wall', 7400, 210000, 102000, 0.86, 1.25, 34, 11200, WYTEX_TILES.URANIUM_DRUM, 'Yellow-and-black stencil warning bulkhead around blast bays.'],
    ['Bunker Ventilation Grate', 3400, 90000, 36000, 0.72, 0.3, 6, 2800, WYTEX_TILES.STEEL_BEAM, 'Louvered steel airflow shaft grille in underground vaults.'],
    ['Armory Steel Locker', 5200, 140000, 62000, 0.82, 0.72, 24, 6800, WYTEX_TILES.VAULT_STEEL, 'Heavy bolted weapons cabinet found inside bunker wing.'],
    ['Medical Tile Wall', 2180, 42000, 9200, 0.24, 0.4, 24, 4200, WYTEX_TILES.AMBULANCE_PANEL, 'Glazed white clinic masonry striped with emergency red trim.'],
    ['Emergency Beacon Light', 680, 15000, 4200, 0.36, 0.08, 6, 420, WYTEX_TILES.FLUORESCENT_LIGHT, 'Soft amber-white bulkhead lamp illuminating vault corridors.'],
    ['Cinderblock Foundation', 2080, 42000, 9000, 0.24, 0.4, 26, 4400, WYTEX_TILES.CINDERBLOCK, 'Hollow-core gray basement block supporting ranch porches.'],
    ['Checkered Diner Tile', 2140, 38000, 8200, 0.22, 0.36, 22, 3800, WYTEX_TILES.ALKALINE_CRUST, 'Weathered pale ceramic floor tile from roadside cafés.'],
    ['Quarried Slate Floor', 2480, 48000, 9600, 0.22, 0.38, 24, 4400, WYTEX_TILES.SLATE_ROOF, 'Flat split-slate flagstone flooring for hearths and entries.'],
    ['Rusted Culvert Pipe', 4600, 110000, 48000, 0.76, 0.42, 16, 4200, WYTEX_TILES.RUSTED_SIGN_METAL, 'Corrugated drainage culvert lining creek road embankments.'],
    ['Aluminum Wreckage Panel', 2700, 64000, 26000, 0.68, 0.28, 12, 2600, WYTEX_TILES.AIRPLANE_FUSELAGE, 'Riveted bush-plane fuselage skin salvaged for patches.'],
    ['Timber Decking Plank', 475, 16000, 4400, 0.5, 0.08, 11, 760, WYTEX_TILES.PINE_LUMBER, 'Spaced porch deck board for rain-shedding landings.'],
    ['Railroad Tie Wall', 680, 42000, 9200, 0.62, 0.14, 15, 1650, WYTEX_TILES.TIMBER_POST, 'Creosote-soaked heavy timber retaining wall block.'],
    ['Weathered Stucco Wall', 1940, 34000, 7400, 0.2, 0.34, 22, 3600, WYTEX_TILES.LIMESTONE, 'Sun-cracked lime plaster wall common on desert trading posts.'],
    ['Adobe Mudbrick Wall', 1860, 28000, 5800, 0.16, 0.36, 22, 3200, WYTEX_TILES.SANDSTONE, 'Sun-baked clay brick keeping canyon shelters cool.'],
    ['Steel Diamond Plate', 7400, 220000, 106000, 0.88, 0.96, 30, 10800, WYTEX_TILES.VAULT_STEEL, 'Non-slip raised-tread steel bunker catwalk decking.'],
    ['Frosted Skylight Glass', 2500, 26000, 6500, 0.12, 0.14, 14, 180, WYTEX_TILES.GLASS_CLEAR, 'Diffused overhead glass panel letting soft daylight down.'],
    ['Copper Pipe Conduit', 4200, 96000, 42000, 0.72, 0.38, 14, 3400, WYTEX_TILES.COPPER_ORE, 'Exposed utilitarian water and heating conduit line.'],
    ['Granite Retaining Curb', 2680, 88000, 14000, 0.2, 0.48, 30, 6400, WYTEX_TILES.GRANITE, 'Beveled highway shoulder block stabilizing gravel banks.'],
    ['Charred Ruin Timber', 410, 11000, 2600, 0.32, 0.05, 8, 420, WYTEX_TILES.BURNT_CROP, 'Scorched beam salvaged from burned frontier homesteads.'],
    ['Painted Road Divider', 2360, 38000, 7200, 0.18, 0.42, 26, 5100, WYTEX_TILES.ASPHALT, 'Faded yellow-striped county highway blacktop slab.'],
  ];
  for (const [name, density, comp, shear, tensile, radMu, acLoss, penJ, tile, summary] of heroArch) {
    const isCampfire = name.includes('Campfire') || name.includes('Forge') || name.includes('Torch Post');
    const isWood =
      name.includes('Pine') ||
      name.includes('Cedar') ||
      name.includes('Timber') ||
      name.includes('Rail') ||
      name.includes('Crate') ||
      name.includes('Barn') ||
      name.includes('Carpentry') ||
      name.includes('Boarded') ||
      name.includes('Shiplap') ||
      name.includes('Bookshelf') ||
      name.includes('Store Counter') ||
      name.includes('Birch') ||
      name.includes('Picket');
    const isGlass = name.includes('Glass') || name.includes('Window Sill');
    const isDoor = name.includes('Door Panel') || name.includes('Bunker Door') || name.includes('Blast Door');
    const doorOpen = isDoor && name.startsWith('Open ');
    const doorReinforced = name.includes('Steel Bunker') || name.includes('Blast Door');
    const isLadder = name.includes('Ladder');
    const isTrapdoor = name.includes('Trapdoor');
    const trapdoorOpen = isTrapdoor && name.startsWith('Open ');
    const isStair = name.includes('Stairs');
    const isPickupNode =
      name.includes('Field Rock') ||
      name.includes('Timber Branch') ||
      name.includes('Psilocybin Mushroom') ||
      name.includes('Cow Patty') ||
      name.includes('Side Branch');
    const isCrop = name.includes('Cannabis Crop');
    const isBurntCrop = name.includes('Burnt Crop');
    const isTrap = name.includes('Barbed Wire') || name.includes('Spike Trap');
    const isExplosive = name.includes('Explosive Red Fuel Barrel');
    const isSludge = name.includes('Nuclear Coolant') || name.includes('Nuclear Sludge');
    const isHuckleberry = name.includes('Huckleberry Bush');
    const isTreeLog = name === 'Silver Birch Log' || name === 'Western Red Cedar Log';
    const isTreeLeaf = name === 'Highland Blue Spruce Needles';
    const emitsLight =
      name.includes('Fluorescent Fixture') ||
      name.includes('Emergency Beacon Light') ||
      name.includes('Cave Quartz Cluster') ||
      name.includes('Torch Post') ||
      isCampfire ||
      isSludge;
    const emitsRad = name.includes('Uranium Drum') ? 22.0 : isSludge ? 16.0 : undefined;
    const isCaveFormation =
      name.includes('Stalactite') || name.includes('Stalagmite') || name.includes('Cave Quartz Cluster');
    const isCutout =
      isTrap ||
      isCrop ||
      isBurntCrop ||
      isLadder ||
      isPickupNode ||
      isHuckleberry ||
      isTreeLeaf ||
      isCaveFormation ||
      name.includes('Torch Post');
    const isWalkThrough =
      doorOpen ||
      trapdoorOpen ||
      isLadder ||
      isTrap ||
      isCrop ||
      isBurntCrop ||
      isPickupNode ||
      isSludge ||
      isHuckleberry ||
      isTreeLeaf ||
      isCaveFormation ||
      name.includes('Torch Post');
    const workstationKind: VoxelBlockTrait['workstationKind'] = name.includes('Carpentry')
      ? 'carpentry'
      : name.includes('Forge')
        ? 'smithing'
        : name.includes('Reloading')
          ? 'reloading'
          : name.includes('Cooking')
            ? 'cooking'
            : undefined;
    push({
      code: `arch_${name.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`,
      name,
      category: 'architectural_blocks',
      subcategory: workstationKind
        ? 'Dynamic Crafting Workbenches'
        : isGlass
          ? 'Translucent & Stained Glass'
          : isDoor || isTrapdoor
            ? 'Interactive Doors & Hatches'
            : isStair || isLadder
              ? 'Stairs & Vertical Ladders'
              : isTrap || isExplosive || isSludge
                ? 'Traps & World Hazards'
                : 'Core Structural & Defense',
      massKg: Number(Math.max(0.25, density * 0.125).toFixed(2)),
      volumeL: 125,
      durability: Math.round(penJ / 15) + 80,
      thermalInsulationClo: isWood ? 0.45 : 0.28,
      hardness: density > 2000 ? 7.0 : 3.5,
      acousticLossDb: acLoss,
      summary,
      voxelBlock: {
        densityKgM3: density,
        compressiveLimitKpa: comp,
        shearLimitKpa: shear,
        tensileTransferRatio: tensile,
        frictionMu: isSludge ? 0.24 : 0.76,
        thermalConductivity: density > 2000 ? 1.8 : 0.16,
        ignitionTempK: isCrop ? 430 : isWood ? 575 : 0,
        fuelEnergyKj: isCrop ? 2200 : isWood ? 11000 : 0,
        radiationMu: radMu,
        emitsRadiationMsvH: emitsRad,
        emitsHeatK: isCampfire ? 780 : undefined,
        emitsLight,
        isSolid: !isWalkThrough,
        isWalkThrough,
        isLiquid: isSludge,
        isSludge,
        isFoliage: isCrop || isBurntCrop || isHuckleberry || isTreeLeaf,
        isCutout,
        isGlass,
        isDoor,
        doorOpen,
        doorReinforced,
        isLadder,
        isTrapdoor,
        trapdoorOpen,
        isStair,
        isPickupNode,
        isCrop,
        isBurntCrop,
        isTrap,
        trapDamage: name.includes('Spike') ? 16 : name.includes('Barbed') ? 9 : undefined,
        isExplosive,
        isTreeLog,
        isTreeLeaf,
        isBerryBush: isHuckleberry,
        hasBerries: isHuckleberry,
        requiresGroundSupport: isCrop || isBurntCrop || isPickupNode || isHuckleberry,
        stealthCover: isCrop ? 0.74 : isHuckleberry ? 0.66 : isTreeLeaf ? 0.72 : undefined,
        workstationKind,
        isBedrockAnchor: name.includes('Asphalt') || name.includes('Jersey'),
        wytexTileId: tile,
        maxHp: isGlass
          ? 22
          : isExplosive
            ? 38
            : isCrop || isBurntCrop || isPickupNode || isHuckleberry
              ? 16
              : Math.round(penJ / 15) + 80,
        penetrationResistanceJ: penJ,
        ricochetFactor: density > 5000 ? 0.72 : density > 2000 ? 0.38 : 0.08,
      },
    });
  }

  // Remaining 242 Processed & Architectural Blocks via Archetype × Material Matrix (76 + 242 = 318)
  const archMaterials: Array<[string, number, number, number, number, number, number]> = [
    ['Lodgepole Pine', 480, 18000, 4200, 0.45, 0.08, WYTEX_TILES.PINE_LUMBER],
    ['Ponderosa Pine', 510, 20000, 4600, 0.48, 0.09, WYTEX_TILES.PINE_LUMBER],
    ['Douglas Fir', 550, 24000, 5600, 0.54, 0.1, WYTEX_TILES.TIMBER_POST],
    ['Aspen Plank', 420, 15000, 3600, 0.42, 0.07, WYTEX_TILES.PINE_LUMBER],
    ['Masonry Sandstone', 2280, 45000, 8200, 0.16, 0.4, WYTEX_TILES.SANDSTONE],
    ['Dressed Granite', 2680, 92000, 13000, 0.18, 0.48, WYTEX_TILES.GRANITE],
    ['Poured Concrete', 2350, 44000, 9600, 0.28, 0.5, WYTEX_TILES.CONCRETE],
    ['Reinforced Concrete', 2520, 68000, 18000, 0.62, 0.58, WYTEX_TILES.CONCRETE],
    ['Wrought Iron', 7400, 185000, 88000, 0.82, 0.88, WYTEX_TILES.STEEL_BEAM],
    ['Structural Steel', 7850, 240000, 115000, 0.88, 0.95, WYTEX_TILES.STEEL_BEAM],
    ['Corrugated Tin', 1150, 8800, 3900, 0.52, 0.14, WYTEX_TILES.CORRUGATED_TIN],
    ['Lead-Lined Composite', 6800, 28000, 12000, 0.42, 2.8, WYTEX_TILES.LEAD_SHIELDING],
    ['Rammed Earth', 1980, 19000, 3200, 0.12, 0.36, WYTEX_TILES.SAGE_SOIL],
    ['Wool-Insulated Panel', 620, 12000, 3400, 0.35, 0.12, WYTEX_TILES.PINE_LUMBER],
  ];
  const archShapes = [
    'Half-Wall Course',
    'Corner Pilaster',
    'Header Lintel',
    'Floor Joist Deck',
    'Gable Slope Block',
    'Stair Tread 0.5m',
    'Firing Port Embrasure',
    'Window Shutter Assembly',
    'Reinforced Door Jamb',
    'Heavy Trapdoor Hatch',
    'Siding Panel',
    'Acoustic Baffle Wall',
    'Chimney Flue Block',
    'Foundation Footing',
    'Cantilever Bracket',
    'Roof Truss Chord',
    'Barricade Spike Frame',
    'Bulkhead Partition',
    'Ventilation Louver',
    'Thermal Insulation Core',
    'Ballistic Parapet Cap',
    'Mine Arch Segment',
  ];
  // Remaining 185 Processed & Architectural Blocks via Archetype × Material Matrix (133 + 185 = 318)
  let archExtra = 0;
  for (const [matName, density, comp, shear, tensile, radMu, tile] of archMaterials) {
    for (const shape of archShapes) {
      if (archExtra >= 185) break;
      archExtra++;
      const isInsul = shape.includes('Insulation') || matName.includes('Wool');
      push({
        code: `arch_${matName.toLowerCase().replace(/[^a-z0-9]+/g, '_')}_${shape.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`,
        name: `${matName} ${shape}`,
        category: 'architectural_blocks',
        subcategory: shape,
        massKg: Number((density * 0.125).toFixed(2)),
        volumeL: 125,
        durability: Math.round(comp / 250) + 60,
        thermalInsulationClo: isInsul ? 1.4 : density > 2000 ? 0.25 : 0.42,
        hardness: density > 5000 ? 8.0 : density > 2000 ? 6.2 : 3.4,
        acousticLossDb: Math.min(42, Math.round(density / 95) + 6),
        summary: `0.5m³ ${matName.toLowerCase()} ${shape.toLowerCase()} calibrated for structural load & ballistic attenuation.`,
        voxelBlock: {
          densityKgM3: density,
          compressiveLimitKpa: comp,
          shearLimitKpa: shear,
          tensileTransferRatio: tensile,
          frictionMu: 0.74,
          thermalConductivity: isInsul ? 0.04 : density > 2000 ? 1.6 : 0.15,
          ignitionTempK: density < 700 ? 580 : 0,
          fuelEnergyKj: density < 700 ? 9500 : 0,
          radiationMu: radMu,
          isSolid: true,
          wytexTileId: tile,
          maxHp: Math.round(comp / 250) + 60,
          penetrationResistanceJ: Math.round(density * 1.6),
          ricochetFactor: density > 5000 ? 0.68 : density > 2000 ? 0.34 : 0.08,
        },
      });
    }
  }

  // =========================================================================
  // 3. FIREARMS, MELEE WEAPONS, AMMUNITION LOADS & ATTACHMENTS (EXACTLY 260)
  // =========================================================================
  const heroFirearms: Array<Omit<CatalogItem, 'id'>> = [
    {
      code: 'wpn_ranch_3006_bolt',
      name: 'Highline M70 .30-06 Bolt Rifle',
      category: 'weapons_ammo',
      subcategory: 'Bolt-Action Rifles',
      massKg: 3.65,
      volumeL: 5.2,
      durability: 100,
      thermalInsulationClo: 0,
      hardness: 7.5,
      acousticLossDb: 0,
      summary: 'Reliable frontier elk rifle; high muzzle energy punches cleanly through 0.5m pine cover & defeats IIIA Kevlar.',
      firearm: {
        action: 'bolt',
        caliber: '.30-06 Frontier',
        magCapacity: 5,
        barrelLengthM: 0.61,
        muzzleVelocityMs: 853,
        bulletMassG: 10.7,
        suppressed: false,
        subsonic: false,
        rpm: 52,
        adsFov: 36,
        recoilImpulseNs: 13.4,
        baseSway: 0.0042,
        spreadRad: 0.0012,
        scopeType: 'hunting_4x',
      },
    },
    {
      code: 'wpn_300blk_suppressed',
      name: 'Backcountry Patrol .300 Suppressed',
      category: 'weapons_ammo',
      subcategory: 'Suppressed Carbines',
      massKg: 3.3,
      volumeL: 4.8,
      durability: 100,
      thermalInsulationClo: 0,
      hardness: 7.8,
      acousticLossDb: 0,
      summary: 'Subsonic 220gr handloads paired with titanium baffle suppressor — eliminates supersonic N-wave crack.',
      firearm: {
        action: 'semi',
        caliber: '.300 BLK Subsonic',
        magCapacity: 20,
        barrelLengthM: 0.42,
        muzzleVelocityMs: 312,
        bulletMassG: 14.3,
        suppressed: true,
        subsonic: true,
        rpm: 380,
        adsFov: 38,
        recoilImpulseNs: 5.4,
        baseSway: 0.0036,
        spreadRad: 0.002,
        scopeType: 'scout_3x',
      },
    },
    {
      code: 'wpn_12ga_pump',
      name: 'Ranchhand 12ga Pump Shotgun',
      category: 'weapons_ammo',
      subcategory: 'Shotguns',
      massKg: 3.45,
      volumeL: 5.0,
      durability: 100,
      thermalInsulationClo: 0,
      hardness: 7.4,
      acousticLossDb: 0,
      summary: 'Tube-fed 00 buckshot workhorse; devastating close-range stopping power, stopped by Kevlar IIIA torso vests.',
      firearm: {
        action: 'pump',
        caliber: '12ga 00 Buck',
        magCapacity: 6,
        barrelLengthM: 0.56,
        muzzleVelocityMs: 404,
        bulletMassG: 3.5,
        suppressed: false,
        subsonic: false,
        rpm: 82,
        adsFov: 56,
        recoilImpulseNs: 14.8,
        baseSway: 0.0048,
        pellets: 8,
        spreadRad: 0.036,
        scopeType: 'iron',
      },
    },
    {
      code: 'wpn_3030_lever',
      name: 'Saddleline .30-30 Lever Carbine',
      category: 'weapons_ammo',
      subcategory: 'Lever-Action Carbines',
      massKg: 3.1,
      volumeL: 4.4,
      durability: 100,
      thermalInsulationClo: 0,
      hardness: 7.3,
      acousticLossDb: 0,
      summary: 'Compact timber-country saddle carbine with crisp rapid follow-up lever cycling.',
      firearm: {
        action: 'lever',
        caliber: '.30-30 Frontier',
        magCapacity: 6,
        barrelLengthM: 0.51,
        muzzleVelocityMs: 728,
        bulletMassG: 9.7,
        suppressed: false,
        subsonic: false,
        rpm: 98,
        adsFov: 44,
        recoilImpulseNs: 9.2,
        baseSway: 0.0038,
        spreadRad: 0.002,
        scopeType: 'scout_3x',
      },
    },
    {
      code: 'wpn_357_revolver',
      name: 'Trailwatch .357 Magnum Revolver',
      category: 'weapons_ammo',
      subcategory: 'Revolvers & Sidearms',
      massKg: 1.08,
      volumeL: 1.4,
      durability: 100,
      thermalInsulationClo: 0,
      hardness: 7.6,
      acousticLossDb: 0,
      summary: 'Cold-weather reliable double-action trail revolver impervious to magazine freeze.',
      firearm: {
        action: 'revolver',
        caliber: '.357 Magnum',
        magCapacity: 6,
        barrelLengthM: 0.15,
        muzzleVelocityMs: 440,
        bulletMassG: 10.2,
        suppressed: false,
        subsonic: false,
        rpm: 195,
        adsFov: 58,
        recoilImpulseNs: 5.8,
        baseSway: 0.0046,
        spreadRad: 0.0038,
        scopeType: 'iron',
      },
    },
    {
      code: 'wpn_ar15_556',
      name: 'Guardline 5.56mm Carbine',
      category: 'weapons_ammo',
      subcategory: 'Military Carbines',
      massKg: 3.15,
      volumeL: 4.6,
      durability: 100,
      thermalInsulationClo: 0,
      hardness: 8.0,
      acousticLossDb: 0,
      summary: 'Rare Frontier Guard checkpoint carbine with red-dot optic, flat trajectory, and high supersonic velocity.',
      firearm: {
        action: 'semi',
        caliber: '5.56×45mm NATO',
        magCapacity: 30,
        barrelLengthM: 0.37,
        muzzleVelocityMs: 910,
        bulletMassG: 4.0,
        suppressed: false,
        subsonic: false,
        rpm: 580,
        adsFov: 44,
        recoilImpulseNs: 4.9,
        baseSway: 0.0032,
        spreadRad: 0.0017,
        scopeType: 'red_dot',
      },
    },
    {
      code: 'wpn_9mm_pistol',
      name: 'Marshal P9 9mm Service Pistol',
      category: 'weapons_ammo',
      subcategory: 'Revolvers & Sidearms',
      massKg: 0.96,
      volumeL: 1.3,
      durability: 100,
      thermalInsulationClo: 0,
      hardness: 7.5,
      acousticLossDb: 0,
      summary: 'High-capacity 15-round county deputy sidearm with crisp fast draw.',
      firearm: {
        action: 'semi',
        caliber: '9×19mm Parabellum',
        magCapacity: 15,
        barrelLengthM: 0.125,
        muzzleVelocityMs: 365,
        bulletMassG: 8.0,
        suppressed: false,
        subsonic: false,
        rpm: 420,
        adsFov: 58,
        recoilImpulseNs: 3.8,
        baseSway: 0.004,
        spreadRad: 0.0042,
        scopeType: 'iron',
      },
    },
    {
      code: 'wpn_mp5_smg',
      name: 'Bunker K9 9mm Submachine Gun',
      category: 'weapons_ammo',
      subcategory: 'Submachine Guns',
      massKg: 2.85,
      volumeL: 3.9,
      durability: 100,
      thermalInsulationClo: 0,
      hardness: 7.9,
      acousticLossDb: 0,
      summary: 'Vault-grade roller-delayed 9mm SMG with reflex optic and surgical recoil control.',
      firearm: {
        action: 'semi',
        caliber: '9×19mm Parabellum',
        magCapacity: 30,
        barrelLengthM: 0.225,
        muzzleVelocityMs: 390,
        bulletMassG: 8.0,
        suppressed: false,
        subsonic: false,
        rpm: 820,
        adsFov: 46,
        recoilImpulseNs: 3.3,
        baseSway: 0.003,
        spreadRad: 0.0034,
        scopeType: 'red_dot',
      },
    },
    {
      code: 'wpn_dbl_12ga',
      name: 'Coach 12ga Double-Barrel Shotgun',
      category: 'weapons_ammo',
      subcategory: 'Shotguns',
      massKg: 2.95,
      volumeL: 4.3,
      durability: 100,
      thermalInsulationClo: 0,
      hardness: 7.4,
      acousticLossDb: 0,
      summary: 'Classic frontier stagecoach side-by-side 12ga; twin rapid blasts shred close threats.',
      firearm: {
        action: 'pump',
        caliber: '12ga 00 Buck',
        magCapacity: 2,
        barrelLengthM: 0.48,
        muzzleVelocityMs: 412,
        bulletMassG: 3.6,
        suppressed: false,
        subsonic: false,
        rpm: 230,
        adsFov: 56,
        recoilImpulseNs: 15.6,
        baseSway: 0.0046,
        pellets: 9,
        spreadRad: 0.042,
        scopeType: 'iron',
      },
    },
    {
      code: 'wpn_22lr_trail',
      name: 'Timberline .22 LR Trail Carbine',
      category: 'weapons_ammo',
      subcategory: 'Rimfire Carbines',
      massKg: 2.25,
      volumeL: 3.6,
      durability: 100,
      thermalInsulationClo: 0,
      hardness: 7.1,
      acousticLossDb: 0,
      summary: 'Featherweight iron-sight small-game & plinking rimfire carbine; light recoil and quiet report.',
      firearm: {
        action: 'semi',
        caliber: '.22 LR',
        magCapacity: 10,
        barrelLengthM: 0.47,
        muzzleVelocityMs: 335,
        bulletMassG: 2.6,
        suppressed: false,
        subsonic: true,
        rpm: 410,
        adsFov: 58,
        recoilImpulseNs: 1.7,
        baseSway: 0.0028,
        spreadRad: 0.002,
        scopeType: 'iron',
      },
    },
    {
      code: 'wpn_trench_1897',
      name: 'Ironline Trench 12ga Slamfire',
      category: 'weapons_ammo',
      subcategory: 'Shotguns',
      massKg: 3.6,
      volumeL: 5.1,
      durability: 100,
      thermalInsulationClo: 0,
      hardness: 7.7,
      acousticLossDb: 0,
      summary: 'Heat-shielded historic trench pump shotgun with tight choke and fast combat cycling.',
      firearm: {
        action: 'pump',
        caliber: '12ga 00 Buck',
        magCapacity: 6,
        barrelLengthM: 0.51,
        muzzleVelocityMs: 418,
        bulletMassG: 3.6,
        suppressed: false,
        subsonic: false,
        rpm: 128,
        adsFov: 54,
        recoilImpulseNs: 14.4,
        baseSway: 0.0046,
        pellets: 8,
        spreadRad: 0.03,
        scopeType: 'iron',
      },
    },
    {
      code: 'wpn_akm_762',
      name: 'Redrock 7.62×39mm Frontier Rifle',
      category: 'weapons_ammo',
      subcategory: 'Military Carbines',
      massKg: 3.45,
      volumeL: 4.9,
      durability: 100,
      thermalInsulationClo: 0,
      hardness: 8.2,
      acousticLossDb: 0,
      summary: 'Rugged stamped-steel 7.62×39mm surplus carbine prized in doomsday vaults and raider strongholds.',
      firearm: {
        action: 'semi',
        caliber: '7.62×39mm',
        magCapacity: 30,
        barrelLengthM: 0.415,
        muzzleVelocityMs: 715,
        bulletMassG: 8.0,
        suppressed: false,
        subsonic: false,
        rpm: 640,
        adsFov: 46,
        recoilImpulseNs: 7.4,
        baseSway: 0.0038,
        spreadRad: 0.0026,
        scopeType: 'red_dot',
      },
    },
    {
      code: 'wpn_hunting_bow',
      name: 'Highline Compound Hunting Bow',
      category: 'weapons_ammo',
      subcategory: 'Bows & Silent Hunting',
      massKg: 1.75,
      volumeL: 3.2,
      durability: 100,
      thermalInsulationClo: 0,
      hardness: 6.2,
      acousticLossDb: 0,
      summary: 'Whisper-silent 65lb hunting bow — hold LMB to draw and loose high-penetration broadhead arrows without alerting raiders!',
      firearm: {
        action: 'bow',
        caliber: 'Broadhead Arrow',
        magCapacity: 1,
        barrelLengthM: 0.72,
        muzzleVelocityMs: 92,
        bulletMassG: 28.0,
        suppressed: true,
        subsonic: true,
        rpm: 56,
        adsFov: 52,
        recoilImpulseNs: 1.2,
        baseSway: 0.0024,
        spreadRad: 0.0016,
        scopeType: 'iron',
      },
    },
  ];
  for (const w of heroFirearms) push(w);

  // Additional 37 Firearms (Civilian/Ranch, LE, Military) -> total 50 firearms (13 + 37 = 50)
  const firearmArchetypes: Array<[string, FirearmTrait['action'], string, number, number, number, number, boolean]> = [
    ['Ridgeback 700 .270', 'bolt', '.270 Frontier', 4, 890, 8.4, 3.55, false],
    ['Creekline .243 Bolt', 'bolt', '.243 Frontier', 4, 902, 6.5, 2.95, false],
    ['Apex T3 .308 Bolt', 'bolt', '.308 Frontier', 5, 845, 9.7, 3.25, false],
    ['Summit Mk5 .300 Mag', 'bolt', '.300 Mag', 3, 930, 11.7, 3.9, false],
    ['Timber 110 6.5mm', 'bolt', '6.5mm Frontier', 4, 835, 9.1, 3.4, false],
    ['Ironwood .45-70 Lever', 'lever', '.45-70 Frontier', 4, 575, 19.4, 3.3, false],
    ['Ranch Boss .44 Mag', 'lever', '.44 Magnum', 10, 520, 15.6, 3.4, false],
    ['Drifter 1873 .357', 'lever', '.357 Magnum', 10, 510, 10.2, 3.2, false],
    ['Fieldmaster 12ga Pump', 'pump', '12ga Buckshot', 5, 400, 3.5, 3.3, false],
    ['Upland 20ga Pump', 'pump', '20ga #4 Buck', 4, 385, 2.5, 3.0, false],
    ['Stage Coach 12ga SxS', 'pump', '12ga Slug', 2, 475, 28.4, 2.95, false],
    ['Timberline .22 LR Ranch', 'semi', '.22 LR', 10, 330, 2.6, 2.25, false],
    ['Ranch Carbine .223', 'semi', '.223 Frontier', 20, 920, 3.6, 3.05, false],
    ['Scout M14 .308', 'semi', '.308 Frontier', 10, 810, 9.7, 4.05, false],
    ['Marshal 12ga Riot', 'pump', '12ga 00 Buck', 7, 410, 3.5, 3.5, false],
    ['Deputy P17 9mm', 'semi', '9×19mm Parabellum', 17, 360, 8.0, 0.91, false],
    ['Sheriff P22 .40 Cal', 'semi', '.40 Frontier', 12, 335, 11.7, 0.96, false],
    ['Trailhawk .44 Mag', 'revolver', '.44 Magnum', 6, 430, 15.6, 1.32, false],
    ['Frontier Wheelgun .45', 'revolver', '.45 Frontier', 6, 290, 16.2, 1.05, false],
    ['Trail Kit .22 Revolver', 'revolver', '.22 LR Subsonic', 10, 305, 2.6, 1.12, true],
    ['Guard DMR 7.62', 'semi', '7.62×51mm NATO', 20, 830, 11.3, 4.7, true],
    ['Guard Sidearm 9mm', 'semi', '9×19mm NATO', 17, 375, 8.0, 0.84, false],
  ];
  const variants = ['Field Standard', 'Weathered Ranch'];
  let extraFirearms = 0;
  for (const [baseName, action, cal, cap, vel, bMass, wMass, sub] of firearmArchetypes) {
    for (const v of variants) {
      if (extraFirearms >= 37) break;
      extraFirearms++;
      push({
        code: `wpn_${baseName.toLowerCase().replace(/[^a-z0-9]+/g, '_')}_${v === 'Field Standard' ? 'std' : 'wrn'}`,
        name: `${baseName} (${v})`,
        category: 'weapons_ammo',
        subcategory: 'Regional Firearms',
        massKg: wMass,
        volumeL: Number((wMass * 1.35).toFixed(2)),
        durability: v === 'Field Standard' ? 100 : 72,
        thermalInsulationClo: 0,
        hardness: 7.4,
        acousticLossDb: 0,
        summary: `${cal} ${action}-action firearm calibrated to frontier civilian/LE distribution.`,
        firearm: {
          action,
          caliber: cal,
          magCapacity: cap,
          barrelLengthM: action === 'revolver' || wMass < 1.5 ? 0.14 : 0.54,
          muzzleVelocityMs: vel,
          bulletMassG: bMass,
          suppressed: false,
          subsonic: sub,
          rpm: action === 'semi' ? 400 : action === 'revolver' ? 185 : 68,
          adsFov: wMass < 1.5 ? 58 : 42,
          recoilImpulseNs: Number(((bMass / 1000) * vel * 1.35).toFixed(2)),
          baseSway: 0.004,
          spreadRad: 0.0021,
        },
      });
    }
  }

  // 100 Ammunition Loads (20 calibers × 5 load types, exact kinetic energy E = 0.5*m*v^2)
  const calibers: Array<[string, number, number, number]> = [
    ['.22 LR', 2.6, 330, 0],
    ['9×19mm', 8.0, 360, 1],
    ['.38 Special', 10.2, 270, 1],
    ['.357 Magnum', 10.2, 440, 2],
    ['.40 S&W', 11.7, 335, 1],
    ['.45 ACP', 14.9, 260, 1],
    ['.44 Magnum', 15.6, 430, 2],
    ['.45 Long', 16.2, 290, 1],
    ['5.56×45mm', 4.0, 910, 3],
    ['.223 Rem', 3.6, 920, 3],
    ['.300 BLK', 14.3, 312, 2],
    ['.243 Win', 6.5, 902, 3],
    ['.270 Win', 8.4, 890, 3],
    ['6.5 Creedmoor', 9.1, 835, 3],
    ['.30-30 Win', 9.7, 728, 3],
    ['7.62×39mm', 8.0, 715, 3],
    ['.308 Win', 9.7, 845, 3],
    ['.30-06 Sprg', 10.7, 853, 4],
    ['.300 Win Mag', 11.7, 930, 4],
    ['.45-70 Gov', 19.4, 575, 3],
  ];
  const loadTypes: Array<[string, number, number, number, boolean]> = [
    ['FMJ Ball', 1.0, 1.0, 0, false],
    ['Soft-Point Hunting', 1.04, 0.98, 0, false],
    ['Armor-Piercing Steel Core', 0.96, 1.05, 1, false],
    ['Subsonic Handload', 1.18, 0.36, -1, true],
    ['Cast-Lead Blackpowder Handload', 1.08, 0.78, -1, false],
  ];
  for (const [cal, baseG, baseV, basePen] of calibers) {
    for (const [loadName, mMult, vMult, penDelta, forceSub] of loadTypes) {
      const bMass = Number((baseG * mMult).toFixed(2));
      const vel = forceSub ? Math.min(315, Math.round(baseV * Math.max(vMult, 0.85))) : Math.round(baseV * vMult);
      const sub = vel < 340;
      const energy = keJoules(bMass, vel);
      push({
        code: `ammo_${cal.toLowerCase().replace(/[^a-z0-9]+/g, '_')}_${loadName.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`,
        name: `${cal} ${loadName} (20rd Box)`,
        category: 'weapons_ammo',
        subcategory: 'Ammunition Loads',
        massKg: Number(((bMass * 20 * 1.85) / 1000).toFixed(3)),
        volumeL: 0.28,
        durability: 100,
        thermalInsulationClo: 0,
        hardness: 4.5,
        acousticLossDb: 0,
        summary: `${bMass}g @ ${vel} m/s (${Math.round(energy)} J) — ${sub ? 'subsonic, zero N-wave crack' : 'supersonic N-wave ballistic crack'}.`,
        cartridge: {
          caliber: cal,
          variant: loadName,
          bulletMassG: bMass,
          muzzleVelocityMs: vel,
          kineticEnergyJ: energy,
          ballisticCoeffG1: Number((0.18 + (bMass / 40)).toFixed(2)),
          subsonic: sub,
          armorPenetrationClass: Math.max(0, Math.min(4, basePen + penDelta)),
        },
      });
    }
  }

  // 50 Melee Weapons + 60 Attachments/Optics/Mags/Suppressors -> 50 + 100 + 50 + 60 = 260
  const meleeBase = [
    'Felling Axe', 'Splitting Maul', 'Ranch Hatchet', 'Forged Crowbar', 'Pickaxe',
    'Sledgehammer', 'Bowie Hunting Knife', 'Skinning Knife', 'Fencing Pliers Club', 'Rebar Cudgel',
    'Baseball Bat (Ash)', 'Ice Axe', 'Shovel (Spade)', 'Entrenching Tool', 'Pitchfork',
    'Pipe Wrench', 'Machete', 'Firefighter Halligan', 'Timber Peavey', 'Ball-Peen Hammer',
    'Blacksmith Hammer', 'Branding Iron', 'Tire Iron', 'Bayonet', 'Tomahawk',
  ];
  const meleeTiers: Array<[string, number, number]> = [
    ['Carbon Steel', 1.0, 1.0],
    ['Hardened Alloy', 1.15, 1.25],
  ];
  for (const mName of meleeBase) {
    for (const [tier, dmgMult, durMult] of meleeTiers) {
      push({
        code: `melee_${mName.toLowerCase().replace(/[^a-z0-9]+/g, '_')}_${tier.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`,
        name: `${tier} ${mName}`,
        category: 'weapons_ammo',
        subcategory: 'Melee & Breaching',
        massKg: Number((1.4 + (mName.length % 4) * 0.45).toFixed(2)),
        volumeL: 2.2,
        durability: Math.round(140 * durMult),
        thermalInsulationClo: 0,
        hardness: 7.2,
        acousticLossDb: 0,
        summary: `Physical melee & 0.5m voxel harvesting tool with inertia-weighted swing.`,
        tool: {
          harvestPower: Math.round(28 * dmgMult),
          meleeDamage: Math.round(36 * dmgMult),
          reachM: 2.1,
          staminaCost: 11,
          role: mName.includes('Axe') || mName.includes('Maul') || mName.includes('Hatchet') ? 'axe' : 'crowbar',
        },
      });
    }
  }

  const attachNames = [
    '3-9x40 Hunting Scope', '1-6x24 LPVO Optic', '4x32 ACOG Prism', 'Reflex Red Dot Sight', 'Iron Peep Aperture',
    'Direct-Thread Titanium Suppressor', 'Oil-Filter Improvised Suppressor', 'Linear Muzzle Compensator', '3-Port Muzzle Brake', 'Flash Hider',
    '10rd Detachable Mag', '20rd Steel Mag', '30rd Polymer Mag', 'Leather Rifle Sling', 'Harris Folding Bipod',
    'Weapon-Mounted LED Light', 'Cold-Weather Bolt Handle', 'Cheek Riser Pad', 'Rubber Recoil Pad', 'Extended Tube Mag',
  ];
  const attachFinishes = ['Blued Steel', 'Matte Coyote', 'Weathered Field'];
  for (const aName of attachNames) {
    for (const fin of attachFinishes) {
      push({
        code: `att_${aName.toLowerCase().replace(/[^a-z0-9]+/g, '_')}_${fin.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`,
        name: `${aName} (${fin})`,
        category: 'weapons_ammo',
        subcategory: 'Optics, Mags & Suppressors',
        massKg: aName.includes('Scope') || aName.includes('Suppressor') ? 0.48 : 0.24,
        volumeL: 0.45,
        durability: 110,
        thermalInsulationClo: 0,
        hardness: 6.5,
        acousticLossDb: aName.includes('Suppressor') ? 26 : 0,
        summary: `Modular firearm ergonomics & ballistic hardware (${fin.toLowerCase()}).`,
      });
    }
  }

  // =========================================================================
  // 4. CLOTHING, COLD-WEATHER GEAR, ARMOR & RIGS (EXACTLY 260)
  // =========================================================================
  // 2 Hero specialized survival outfits + 258 procedural gear entries = 260
  push({
    code: 'eq_hazmat_suit',
    name: 'NBC Lead-Lined Hazmat Suit',
    category: 'clothing_armor',
    subcategory: 'HAZMAT Gear',
    massKg: 4.4,
    volumeL: 7.8,
    durability: 180,
    thermalInsulationClo: 1.35,
    hardness: 4.5,
    acousticLossDb: 0,
    summary: 'Sealed CBRN radiation suit blocking 92% of underground uranium & nuclear sludge flux.',
    armor: {
      slot: 'torso',
      nijClass: 2,
      cloInsulation: 1.35,
      waterproof: 1.0,
      windproof: 1.0,
      noiseDb: 10,
    },
  });
  push({
    code: 'eq_hemp_tunic',
    name: 'Woven Hemp Field Tunic',
    category: 'clothing_armor',
    subcategory: 'TORSO Gear',
    massKg: 1.1,
    volumeL: 2.2,
    durability: 130,
    thermalInsulationClo: 0.92,
    hardness: 2.6,
    acousticLossDb: 0,
    summary: 'Breathable hand-loomed frontier hemp coat — quiet brush movement & natural warmth.',
    armor: {
      slot: 'torso',
      nijClass: 1,
      cloInsulation: 0.92,
      waterproof: 0.42,
      windproof: 0.65,
      noiseDb: 2,
    },
  });

  const clothingArchetypes: Array<[string, ArmorTrait['slot'], ArmorTrait['nijClass'], number, number, number, number]> = [
    ['Merino Thermal Base Layer', 'torso', 0, 0.55, 0.1, 0.15, 0.35],
    ['Heavy Flannel Ranch Shirt', 'torso', 0, 0.48, 0.15, 0.25, 0.52],
    ['Waxed Canvas Ranch Coat', 'torso', 1, 1.15, 0.78, 0.82, 1.85],
    ['Goose-Down Trapper Parka', 'torso', 1, 2.15, 0.65, 0.9, 1.65],
    ['Shearling Sheepskin Duster', 'torso', 1, 1.75, 0.55, 0.85, 2.4],
    ['Soft Kevlar NIJ IIIA Sheriff Vest', 'torso', 3, 0.35, 0.4, 0.7, 2.6],
    ['National Guard Level IV Plate Carrier', 'torso', 4, 0.42, 0.5, 0.75, 8.8],
    ['Miner Hi-Vis Coveralls', 'torso', 1, 0.62, 0.45, 0.6, 1.3],
    ['Fleece-Lined Denim Jeans', 'legs', 0, 0.68, 0.25, 0.45, 0.88],
    ['Leather Ranch Chaps', 'legs', 1, 0.52, 0.72, 0.8, 1.45],
    ['Insulated Snow Bib Overalls', 'legs', 1, 1.65, 0.85, 0.92, 1.55],
    ['Wool Knit Beanie', 'head', 0, 0.35, 0.15, 0.3, 0.14],
    ['Fur Trapper Ushanka', 'head', 1, 0.78, 0.5, 0.82, 0.32],
    ['Industrial Hard Hat (ANSI)', 'head', 2, 0.12, 0.95, 0.9, 0.44],
    ['Guard ACH Ballistic Helmet', 'head', 4, 0.18, 0.95, 0.9, 1.48],
    ['Elk-Hide Work Gloves', 'hands', 1, 0.32, 0.48, 0.65, 0.24],
    ['Insulated Pac Snow Boots', 'feet', 1, 0.95, 0.92, 0.95, 1.95],
    ['Steel-Toe Miner Boots', 'feet', 2, 0.55, 0.78, 0.85, 2.2],
    ['Canvas Hunting Rucksack (45L)', 'rig', 0, 0.1, 0.55, 0.5, 1.4],
    ['MOLLE Tactical Chest Rig', 'rig', 1, 0.12, 0.6, 0.6, 1.15],
  ];
  const clothingVariants = [
    'Weathered Sage', 'Charcoal Slate', 'Rust Clay', 'Timber Brown', 'Alkali Tan',
    'Winter White', 'Deputy Navy', 'Ranger Olive', 'Patched Field', 'Heavy-Duty',
    'Insulated Pro', 'Worn Surplus', 'Hand-Stitched',
  ]; // capped at 258 (+2 hero = 260)
  let clothingCount = 0;
  for (const [cName, slot, nij, clo, water, wind, mass] of clothingArchetypes) {
    for (const v of clothingVariants) {
      if (clothingCount >= 258) break;
      clothingCount++;
      push({
        code: `gear_${cName.toLowerCase().replace(/[^a-z0-9]+/g, '_')}_${v.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`,
        name: `${cName} — ${v}`,
        category: 'clothing_armor',
        subcategory: slot.toUpperCase() + ' Gear',
        massKg: mass,
        volumeL: Number((mass * 1.9).toFixed(2)),
        durability: 100 + nij * 35,
        thermalInsulationClo: clo,
        hardness: 1.5 + nij * 1.4,
        acousticLossDb: 0,
        summary: `${clo.toFixed(2)} clo insulation · ${Math.round(water * 100)}% waterproof · NIJ Class ${nij} protection.`,
        armor: {
          slot,
          nijClass: nij,
          cloInsulation: clo,
          waterproof: water,
          windproof: wind,
          noiseDb: nij >= 3 ? 16 : slot === 'feet' ? 12 : 4,
          carryBonusKg: slot === 'rig' ? 18 : undefined,
        },
      });
    }
  }

  // =========================================================================
  // 5. RAW MATERIALS, INGOTS, ALLOYS, CHEMICALS & NUCLEAR (EXACTLY 240)
  // =========================================================================
  const rawBases = [
    'Wrought Iron', 'High-Carbon Steel', 'Chrome-Moly Alloy', 'Copper', 'Tin', 'Bronze',
    'Cartridge Brass', 'Cast Lead', 'Antimonial Bullet Lead', 'Fine Silver', 'Refined Gold',
    'Aluminum Billet', 'Bituminous Coal Coke', 'Refined Sulfur', 'Potassium Nitrate', 'Trona Soda Ash',
    'Quicklime', 'Portland Cement', 'Bentonite Sealant', 'Pine Pitch Resin',
    'Smokeless Rifle Powder', 'Black Powder', 'Lead Styphnate Primer', 'Uranium Yellowcake',
  ];
  const rawForms = [
    'Raw Crushed Ore', 'Washed Concentrate', 'Smelted Ingot', 'Drawn Rod/Bar', 'Rolled Sheet',
    'Powdered Reagent', 'Spool / Wire', 'Cast Billet', 'Salvaged Scrap', 'Lab-Grade Batch',
  ]; // 24 × 10 = 240
  for (const rMat of rawBases) {
    for (const form of rawForms) {
      push({
        code: `raw_${rMat.toLowerCase().replace(/[^a-z0-9]+/g, '_')}_${form.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`,
        name: `${rMat} (${form})`,
        category: 'raw_materials',
        subcategory: rMat.includes('Uranium') ? 'Nuclear & Radiochemical' : 'Metallurgy & Chemicals',
        massKg: rMat.includes('Lead') ? 2.8 : rMat.includes('Powder') ? 0.45 : 1.25,
        volumeL: 0.4,
        durability: 100,
        thermalInsulationClo: 0,
        hardness: 4.5,
        acousticLossDb: 0,
        summary: `Industrial & handloading material stock: ${rMat.toLowerCase()} in ${form.toLowerCase()} form.`,
      });
    }
  }

  // =========================================================================
  // 6. TOOLS, HARDWARE, SMITHING/RELOADING, ELECTRONICS & CAMP (EXACTLY 220)
  // =========================================================================
  const toolBases = [
    'Framing Hammer', 'Hand Wood Saw', 'Crosscut Two-Man Saw', 'Mining Pickaxe', 'Coal Shovel',
    'Blacksmith Tongs', 'Anvil Hardy Cutter', 'Single-Stage Reloading Press', 'Powder Trickler Scale', 'Bullet Casting Mold',
    'Primer Seater Tool', 'Case Trimmer', 'Geiger-Mueller Dosimeter', 'VHF Ranch Handset Radio', 'Hand-Crank Flashlight',
    'Kerosene Storm Lantern', 'Ferrocerium Firesteel', 'Cast-Iron Dutch Oven', 'Water Filtration Pump', 'Bivy Thermal Tarp',
    'Snowshoe Pair', 'Barbed Wire Stretcher',
  ];
  const toolGrades = [
    'Standard', 'Heavy-Duty', 'Forged Ranch', 'Precision', 'Cold-Weather',
    'Compact Trail', 'Surplus', 'Weathered', 'Masterwork', 'Field-Repaired',
  ]; // 22 × 10 = 220
  for (const tBase of toolBases) {
    for (const grade of toolGrades) {
      push({
        code: `tool_${tBase.toLowerCase().replace(/[^a-z0-9]+/g, '_')}_${grade.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`,
        name: `${grade} ${tBase}`,
        category: 'tools_utilities',
        subcategory: tBase.includes('Reloading') || tBase.includes('Powder') ? 'Reloading & Smithing' : 'Field & Camp Gear',
        massKg: tBase.includes('Press') || tBase.includes('Oven') ? 4.2 : 0.85,
        volumeL: 1.4,
        durability: 120,
        thermalInsulationClo: tBase.includes('Tarp') ? 0.65 : 0,
        hardness: 6.5,
        acousticLossDb: 0,
        summary: `Functional ${grade.toLowerCase()} ${tBase.toLowerCase()} for Highline fieldcraft and maintenance.`,
        tool: {
          harvestPower: tBase.includes('Pickaxe') || tBase.includes('Saw') ? 32 : 16,
          meleeDamage: 18,
          reachM: 1.9,
          staminaCost: 9,
          role: tBase.includes('Geiger') ? 'geiger' : tBase.includes('Reloading') ? 'reloading' : 'utility',
        },
      });
    }
  }

  // =========================================================================
  // 7. FOOD, POTABLE/SNOWMELT WATER, GAME CUTS, HERBS & CROPS (EXACTLY 220)
  // =========================================================================
  const foodBases: Array<[string, number, number, number]> = [
    ['Rocky Mountain Elk Steak', 620, 40, 4],
    ['Mule Deer Venison Loin', 540, 35, 4],
    ['Pronghorn Antelope Cut', 510, 30, 4],
    ['Bison Pemmican Bar', 780, 0, 180],
    ['Cutthroat Trout Fillet', 420, 50, 2],
    ['Sage Grouse Breast', 380, 25, 3],
    ['Snowmelt Canteen Water', 0, 750, 30],
    ['Boiled Creek Water', 0, 750, 14],
    ['Pine-Needle Vitamin Tea', 35, 450, 5],
    ['Yarrow Herbal Infusion', 20, 400, 4],
    ['Wild Bergamot Broth', 90, 450, 4],
    ['Fireweed Shoots Bundle', 140, 90, 5],
    ['Canned Ranch Chili', 560, 180, 720],
    ['Canned Pinto Beans', 440, 140, 720],
    ['Rolled Oats Tin', 680, 0, 365],
    ['Sourdough Hardtack', 490, 0, 240],
    ['Salted Pork Side', 720, 0, 90],
    ['National Guard MRE Entree', 1150, 120, 1095],
    ['Wild Chokecherry Leather', 320, 20, 120],
    ['Root-Cellar Potato', 260, 60, 60],
    ['Winter Squash Wedge', 290, 70, 55],
    ['Honeycomb Jar', 640, 15, 1825],
  ];
  const foodPreps = [
    'Raw / Fresh', 'Campfire Roasted', 'Hickory Smoked', 'Salt-Cured', 'Freeze-Dried',
    'Boiled Stew', 'Pan-Seared', 'Vacuum-Sealed', 'Trail Ration Pack', 'Foraged Batch',
  ]; // 22 × 10 = 220
  for (const [fName, cal, hyd, spoil] of foodBases) {
    for (const prep of foodPreps) {
      push({
        code: `food_${fName.toLowerCase().replace(/[^a-z0-9]+/g, '_')}_${prep.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`,
        name: `${fName} (${prep})`,
        category: 'food_water',
        subcategory: hyd > 300 ? 'Hydration & Teas' : 'Game, Rations & Foraging',
        massKg: hyd > 300 ? 0.82 : 0.42,
        volumeL: hyd > 300 ? 0.85 : 0.45,
        durability: 100,
        thermalInsulationClo: 0,
        hardness: 1.5,
        acousticLossDb: 0,
        summary: `${cal} kcal · ${hyd} mL hydration · ${spoil}d shelf stability.`,
        food: {
          calories: cal,
          hydrationMl: hyd,
          warmthC: prep.includes('Roasted') || prep.includes('Boiled') || fName.includes('Tea') ? 0.45 : 0,
          spoilageDays: spoil,
        },
      });
    }
  }

  // =========================================================================
  // 8. VEHICLE, GENERATOR & MACHINERY PARTS (EXACTLY 180)
  // =========================================================================
  const vehParts = [
    '4x4 Diesel Alternator', 'Heavy-Duty 12V Battery', 'Cold-Crank Starter Motor', 'Fuel Injection Pump',
    'All-Terrain Mud Tire', 'Steel Snow Tire Chains', 'Transfer Case Gearset', 'Radiator Core',
    'Leaf Spring Pack', 'Hydraulic Brake Caliper', '5kW Portable Generator Head', 'Small-Engine Carburetor',
    'Spark Plug Set', 'V-Belt Drive Pulley', 'Winch Steel Cable Spool', 'Jerrycan (20L Diesel)',
    'Motor Oil (5W-40 Cold)', 'Solar Charge Controller',
  ];
  const vehTiers = [
    'OEM New', 'Heavy Ranch', 'Military Spec', 'Rebuilt', 'Salvaged 80%',
    'Salvaged 50%', 'Arctic-Rated', 'Reinforced', 'Field-Patched', 'Surplus Crate',
  ]; // 18 × 10 = 180
  for (const vp of vehParts) {
    for (const vt of vehTiers) {
      push({
        code: `veh_${vp.toLowerCase().replace(/[^a-z0-9]+/g, '_')}_${vt.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`,
        name: `${vp} — ${vt}`,
        category: 'vehicle_parts',
        subcategory: vp.includes('Generator') || vp.includes('Solar') ? 'Power & Generators' : '4x4 & Machinery',
        massKg: vp.includes('Battery') || vp.includes('Tire') || vp.includes('Generator') ? 16.5 : 4.2,
        volumeL: 9.5,
        durability: vt.includes('50%') ? 50 : 110,
        thermalInsulationClo: 0,
        hardness: 7.0,
        acousticLossDb: 0,
        summary: `Mechanical component (${vt.toLowerCase()}) subject to cold-weather wear & fluid load.`,
      });
    }
  }

  // =========================================================================
  // 9. MEDICAL, TRAUMA & RADIATION TREATMENT SUPPLIES (EXACTLY 120)
  // =========================================================================
  const medBases: Array<[string, number, number, boolean, number, number]> = [
    ['CAT Gen-7 Tourniquet', 1.0, 8, false, 0, 0],
    ['QuikClot Hemostatic Gauze', 0.9, 18, false, 0, 0],
    ['Sterile Compression Bandage', 0.72, 14, false, 0, 0],
    ['Yarrow Field Poultice', 0.45, 10, false, 0, 0],
    ['SAM Aluminum Limb Splint', 0.0, 12, true, 0, 0],
    ['Pine-Board Improvised Splint', 0.0, 8, true, 0, 0],
    ['Nylon Trauma Suture Kit', 0.85, 24, false, 0, 0],
    ['Potassium Iodide (KI) Tablets', 0.0, 4, false, 18, 0],
    ['Prussian Blue Chelation Pack', 0.0, 6, false, 35, 0],
    ['Chemical Hand & Core Warmer', 0.0, 0, false, 0, 1.4],
    ['Isotonic Saline IV Bag (500mL)', 0.1, 32, false, 0, 0.2],
    ['Povidone-Iodine Antiseptic', 0.0, 16, false, 0, 0],
  ];
  const medGrades = [
    'Hospital Sterile', 'National Guard IFAK', 'Ranch First-Aid', 'Wilderness Trauma',
    'Cold-Weather Sealed', 'Bulk Pack', 'Field-Prepared', 'Clinic Surplus', 'Emergency Kit', 'Expedition Grade',
  ]; // 12 × 10 = 120
  for (const [mName, bleed, heal, splint, radClear, warmC] of medBases) {
    for (const mg of medGrades) {
      push({
        code: `med_${mName.toLowerCase().replace(/[^a-z0-9]+/g, '_')}_${mg.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`,
        name: `${mName} (${mg})`,
        category: 'medical_supplies',
        subcategory: radClear > 0 ? 'Radiation Countermeasures' : 'Trauma & Hypothermia',
        massKg: mName.includes('IV') ? 0.56 : 0.18,
        volumeL: 0.25,
        durability: 100,
        thermalInsulationClo: 0,
        hardness: 1.5,
        acousticLossDb: 0,
        summary: `${bleed > 0 ? `Stops ${Math.round(bleed * 100)}% bleeding` : ''}${splint ? 'Stabilizes limb fractures' : ''}${radClear > 0 ? `Clears ${radClear} mSv` : ''}${warmC > 0 ? `+${warmC}°C core recovery` : ''}${!bleed && !splint && !radClear && !warmC ? `Treats +${heal} tissue trauma` : ''}.`,
        medical: {
          stopsBleeding: bleed,
          healsTrauma: heal,
          splintsFracture: splint || undefined,
          clearsRadiationMsv: radClear || undefined,
          warmsCoreC: warmC || undefined,
          sterility: mg.includes('Sterile') || mg.includes('IFAK') ? 0.98 : 0.78,
        },
      });
    }
  }

  // =========================================================================
  // 10. WORKSTATIONS, FORGES, CONTAINERS & FURNITURE (EXACTLY 100)
  // =========================================================================
  const stationBases = [
    'Coal-Fired Blacksmith Forge', 'Brass & Lead Smelting Furnace', 'Ammunition Reloading Bench',
    'Cast-Iron Wood-Burning Stove', 'Copper Snowmelt Water Still', 'Heavy Timber Workbench',
    'Fireproof Steel Gun Safe', 'Ranch Tool Chest', 'Insulated Root Storage Bin', 'Field Medical Cot',
  ];
  const stationTiers = [
    'Standard', 'Reinforced', 'Industrial', 'Ranch-Built', 'Surplus',
    'Insulated', 'Heavy-Gauge', 'Portable', 'Masterwork', 'Weatherproof',
  ]; // 10 × 10 = 100
  for (const sb of stationBases) {
    for (const st of stationTiers) {
      push({
        code: `stn_${sb.toLowerCase().replace(/[^a-z0-9]+/g, '_')}_${st.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`,
        name: `${st} ${sb}`,
        category: 'workstations_furniture',
        subcategory: sb.includes('Forge') || sb.includes('Furnace') || sb.includes('Bench') ? 'Crafting & Thermal Chambers' : 'Storage & Shelter',
        massKg: sb.includes('Safe') || sb.includes('Forge') || sb.includes('Stove') ? 82 : 28,
        volumeL: 250,
        durability: 240,
        thermalInsulationClo: 0.3,
        hardness: 7.2,
        acousticLossDb: 18,
        summary: `0.5m multi-block shelter utility (${st.toLowerCase()}) supporting systemic crafting & thermal storage.`,
      });
    }
  }

  return items;
}

export const MASTER_CATALOG: readonly CatalogItem[] = Object.freeze(buildMasterCatalog());

// Fast lookup maps
const blockByBlockId = new Map<number, CatalogItem>();
const itemByCode = new Map<string, CatalogItem>();
for (const item of MASTER_CATALOG) {
  itemByCode.set(item.code, item);
  if (item.voxelBlock && item.id < 400) {
    blockByBlockId.set(item.id + 1, item);
  }
}

function makeLogSlabTrait(wytexTileId: number, tintHex?: number): VoxelBlockTrait {
  return {
    densityKgM3: 520,
    compressiveLimitKpa: 18000,
    shearLimitKpa: 4400,
    tensileTransferRatio: 0.45,
    frictionMu: 0.78,
    thermalConductivity: 0.14,
    ignitionTempK: 560,
    fuelEnergyKj: 9500,
    radiationMu: 0.08,
    isSolid: true,
    isSlab: true,
    isTreeLog: true,
    tintHex,
    wytexTileId,
    maxHp: 90,
    penetrationResistanceJ: 420,
    ricochetFactor: 0.05,
  };
}

function makeHouseSidingTrait(wytexTileId: number, tintHex: number): VoxelBlockTrait {
  return {
    densityKgM3: 590,
    compressiveLimitKpa: 21000,
    shearLimitKpa: 4800,
    tensileTransferRatio: 0.48,
    frictionMu: 0.74,
    thermalConductivity: 0.15,
    ignitionTempK: 580,
    fuelEnergyKj: 10500,
    radiationMu: 0.11,
    isSolid: true,
    tintHex,
    wytexTileId,
    maxHp: 145,
    penetrationResistanceJ: 720,
    ricochetFactor: 0.08,
  };
}

const EXTRA_BLOCK_TRAITS = new Map<number, VoxelBlockTrait>([
  [BLOCK_IDS.LODGEPOLE_LOG_SLAB, makeLogSlabTrait(WYTEX_TILES.LODGEPOLE_BARK)],
  [BLOCK_IDS.PONDEROSA_LOG_SLAB, makeLogSlabTrait(WYTEX_TILES.LODGEPOLE_BARK, 0xc8a98e)],
  [BLOCK_IDS.QUAKING_ASPEN_LOG_SLAB, makeLogSlabTrait(WYTEX_TILES.ASPEN_BARK)],
  [BLOCK_IDS.SILVER_BIRCH_LOG_SLAB, makeLogSlabTrait(WYTEX_TILES.SILVER_BIRCH_BARK)],
  [BLOCK_IDS.RED_CEDAR_LOG_SLAB, makeLogSlabTrait(WYTEX_TILES.RED_CEDAR_BARK)],
  [BLOCK_IDS.COTTONWOOD_LOG_SLAB, makeLogSlabTrait(WYTEX_TILES.LODGEPOLE_BARK, 0xbab09f)],
  [BLOCK_IDS.ENGELMANN_SPRUCE_LOG_SLAB, makeLogSlabTrait(WYTEX_TILES.LODGEPOLE_BARK, 0x9c8e82)],
  [BLOCK_IDS.HOUSE_SIDING_SAGE, makeHouseSidingTrait(WYTEX_TILES.SHIPLAP, 0x8ea38b)],
  [BLOCK_IDS.HOUSE_SIDING_SLATE, makeHouseSidingTrait(WYTEX_TILES.SHIPLAP, 0x7e92a6)],
  [BLOCK_IDS.HOUSE_SIDING_CREAM, makeHouseSidingTrait(WYTEX_TILES.SHIPLAP, 0xdfd5bc)],
  [BLOCK_IDS.HOUSE_SIDING_BARN_RED, makeHouseSidingTrait(WYTEX_TILES.BARN_SIDING, 0x9d4e42)],
  [BLOCK_IDS.HOUSE_SIDING_SAND, makeHouseSidingTrait(WYTEX_TILES.SHIPLAP, 0xcbb592)],
  [BLOCK_IDS.HOUSE_SIDING_CHARCOAL, makeHouseSidingTrait(WYTEX_TILES.SHIPLAP, 0x6b7075)],
]);

const EXTRA_BLOCK_NAMES = new Map<number, string>([
  [BLOCK_IDS.LODGEPOLE_LOG_SLAB, 'Lodgepole Root Slab'],
  [BLOCK_IDS.PONDEROSA_LOG_SLAB, 'Ponderosa Root Slab'],
  [BLOCK_IDS.QUAKING_ASPEN_LOG_SLAB, 'Aspen Root Slab'],
  [BLOCK_IDS.SILVER_BIRCH_LOG_SLAB, 'Birch Root Slab'],
  [BLOCK_IDS.RED_CEDAR_LOG_SLAB, 'Red Cedar Root Slab'],
  [BLOCK_IDS.COTTONWOOD_LOG_SLAB, 'Cottonwood Root Slab'],
  [BLOCK_IDS.ENGELMANN_SPRUCE_LOG_SLAB, 'Spruce Root Slab'],
  [BLOCK_IDS.HOUSE_SIDING_SAGE, 'Sage Painted Siding'],
  [BLOCK_IDS.HOUSE_SIDING_SLATE, 'Slate Blue Siding'],
  [BLOCK_IDS.HOUSE_SIDING_CREAM, 'Cream Clapboard Siding'],
  [BLOCK_IDS.HOUSE_SIDING_BARN_RED, 'Barn Red Wood Siding'],
  [BLOCK_IDS.HOUSE_SIDING_SAND, 'Sandstone Painted Siding'],
  [BLOCK_IDS.HOUSE_SIDING_CHARCOAL, 'Charcoal Timber Siding'],
]);

export function getBlockCatalogItem(blockId: number): CatalogItem | undefined {
  const existing = blockByBlockId.get(blockId);
  if (existing) return existing;
  const extraTrait = EXTRA_BLOCK_TRAITS.get(blockId);
  const extraName = EXTRA_BLOCK_NAMES.get(blockId);
  if (!extraTrait || !extraName) return undefined;
  return {
    id: 10000 + blockId,
    code: `ext_blk_${blockId}`,
    name: extraName,
    category: 'architectural_blocks',
    subcategory: extraTrait.isSlab ? 'Log Slabs & Trim' : 'Painted House Siding',
    massKg: extraTrait.isSlab ? 32 : 74,
    volumeL: extraTrait.isSlab ? 62 : 125,
    durability: extraTrait.maxHp,
    thermalInsulationClo: 0.42,
    hardness: 3.4,
    acousticLossDb: extraTrait.radiationMu * 20,
    summary: extraName,
    voxelBlock: extraTrait,
  };
}

export function getBlockTrait(blockId: number): VoxelBlockTrait | undefined {
  return blockByBlockId.get(blockId)?.voxelBlock ?? EXTRA_BLOCK_TRAITS.get(blockId);
}

export function getCatalogItemByCode(code: string): CatalogItem | undefined {
  return itemByCode.get(code);
}

export interface CatalogValidationReport {
  valid: boolean;
  totalCount: number;
  countsByCategory: Record<CatalogCategory, number>;
  errors: string[];
}

export function validateMasterCatalog(catalog: readonly CatalogItem[] = MASTER_CATALOG): CatalogValidationReport {
  const errors: string[] = [];
  const counts: Record<CatalogCategory, number> = {
    natural_blocks: 0,
    architectural_blocks: 0,
    weapons_ammo: 0,
    clothing_armor: 0,
    raw_materials: 0,
    tools_utilities: 0,
    food_water: 0,
    vehicle_parts: 0,
    medical_supplies: 0,
    workstations_furniture: 0,
  };

  if (catalog.length !== 2000) {
    errors.push(`Expected 2000 catalog entries, got ${catalog.length}`);
  }

  const seenCodes = new Set<string>();
  for (let i = 0; i < catalog.length; i++) {
    const item = catalog[i];
    if (item.id !== i) errors.push(`Item at index ${i} has non-contiguous ID ${item.id}`);
    if (seenCodes.has(item.code)) errors.push(`Duplicate code ${item.code}`);
    seenCodes.add(item.code);
    counts[item.category]++;

    if (item.massKg <= 0 || item.volumeL <= 0 || item.durability <= 0) {
      errors.push(`Invalid physical bounds on item ${item.id} (${item.code})`);
    }
    if (item.cartridge) {
      const expectedKe = 0.5 * (item.cartridge.bulletMassG / 1000) * item.cartridge.muzzleVelocityMs ** 2;
      if (Math.abs(expectedKe - item.cartridge.kineticEnergyJ) > Math.max(1.0, expectedKe * 0.015)) {
        errors.push(`Ballistic KE mismatch on ${item.code}: ${item.cartridge.kineticEnergyJ} vs ${expectedKe}`);
      }
    }
  }

  for (const [cat, expected] of Object.entries(EXPECTED_CATEGORY_COUNTS) as Array<[CatalogCategory, number]>) {
    if (counts[cat] !== expected) {
      errors.push(`Category ${cat} expected ${expected}, got ${counts[cat]}`);
    }
  }

  return {
    valid: errors.length === 0,
    totalCount: catalog.length,
    countsByCategory: counts,
    errors,
  };
}

/**
 * Progressive block toughness curve:
 * - Distinct toughness by material class (foliage/glass < dirt/sand/snow < wood/logs < stone/brick/concrete < steel/vault)
 * - Right tool breaks dramatically faster; Crowbar is the universal starter faster than bare Empty Hands;
 *   Handsaw is slower than an axe on trees but yields milled lumber planks directly!
 */
export function getBlockBreakTimeSec(
  blockId: number,
  toolId: MeleeWeaponId,
  woodcuttingLevel = 0,
): number {
  const tr = getBlockTrait(blockId);
  if (!tr) return 0.6;
  if (tr.isFoliage || tr.isPickupNode || tr.isCrop || tr.isBurntCrop) return 0.14;
  if (tr.isGlass) return 0.18;
  if (tr.isExplosive) return 0.35;

  const isSoil =
    (blockId >= BLOCK_IDS.HIGH_PLAINS_LOAM && blockId <= BLOCK_IDS.SHALE_TALUS) ||
    blockId === BLOCK_IDS.SANDBAG_BARRICADE ||
    blockId === BLOCK_IDS.RUBBLE_DEBRIS;
  const isWood =
    Boolean(tr.isTreeLog) ||
    blockId === BLOCK_IDS.PINE_LUMBER_WALL ||
    blockId === BLOCK_IDS.PINE_TIMBER_POST ||
    blockId === BLOCK_IDS.PINE_FLOOR_PLANK ||
    blockId === BLOCK_IDS.CEDAR_SHINGLE_ROOF ||
    blockId === BLOCK_IDS.BARN_WOOD_WALL ||
    blockId === BLOCK_IDS.WEATHERED_SHIPLAP ||
    blockId === BLOCK_IDS.BOARDED_WINDOW ||
    blockId === BLOCK_IDS.PINE_STAIRS ||
    blockId === BLOCK_IDS.WOOD_LADDER ||
    blockId === BLOCK_IDS.WOOD_TRAPDOOR_CLOSED ||
    blockId === BLOCK_IDS.STORE_COUNTER ||
    blockId === BLOCK_IDS.BOOKSHELF_CABINET ||
    blockId === BLOCK_IDS.MILITARY_SUPPLY_CRATE ||
    blockId === BLOCK_IDS.MINE_CRIBBING_TIMBER ||
    blockId === BLOCK_IDS.PINE_DOOR_PANEL;
  const isHeavyMetal =
    blockId === BLOCK_IDS.VAULT_STEEL_WALL ||
    blockId === BLOCK_IDS.VAULT_BLAST_DOOR_CLOSED ||
    blockId === BLOCK_IDS.VAULT_TRAPDOOR_CLOSED ||
    blockId === BLOCK_IDS.IRON_DOOR_CLOSED ||
    blockId === BLOCK_IDS.STRUCTURAL_STEEL_BEAM ||
    blockId === BLOCK_IDS.LEAD_SHIELDING_BLOCK;
  const isStoneOrOre =
    (blockId >= BLOCK_IDS.WIND_RIVER_GRANITE && blockId <= BLOCK_IDS.ROLL_FRONT_URANIUM_ORE) ||
    blockId === BLOCK_IDS.POURED_CONCRETE ||
    blockId === BLOCK_IDS.REINFORCED_CONCRETE ||
    blockId === BLOCK_IDS.TOWN_BRICK_WALL ||
    blockId === BLOCK_IDS.CRACKED_BRICK_WALL ||
    blockId === BLOCK_IDS.COBBLESTONE_WALL ||
    blockId === BLOCK_IDS.MOSSY_COBBLESTONE ||
    blockId === BLOCK_IDS.CINDERBLOCK_WALL ||
    blockId === BLOCK_IDS.ASPHALT_HIGHWAY ||
    blockId === BLOCK_IDS.CRACKED_ASPHALT ||
    blockId === BLOCK_IDS.COBBLESTONE_STAIRS ||
    blockId === BLOCK_IDS.BRICK_STAIRS ||
    blockId === BLOCK_IDS.CONCRETE_STAIRS;

  let baseSec = 0.72;
  if (isSoil) baseSec = 0.55;
  else if (isWood) baseSec = tr.isTreeLog ? 1.15 : 0.85;
  else if (isHeavyMetal) baseSec = 3.2;
  else if (isStoneOrOre) baseSec = 1.95;

  let mult = 1.0;
  if (toolId === 'empty_hand') {
    mult = isSoil ? 1.35 : isWood ? 2.1 : isStoneOrOre ? 2.85 : isHeavyMetal ? 3.5 : 1.75;
  } else if (toolId === 'crowbar') {
    // Universal starter breaker: noticeably faster than Empty Hand on everything
    mult = isSoil ? 0.92 : isWood ? 0.95 : isStoneOrOre ? 1.25 : isHeavyMetal ? 1.35 : 0.85;
  } else if (toolId === 'fire_axe') {
    mult = isWood ? 0.36 : 1.1;
  } else if (toolId === 'hatchet') {
    mult = isWood ? 0.48 : 1.15;
  } else if (toolId === 'handsaw') {
    // Slower than axe on trees, still cleanly faster than bare hands & yields milled lumber
    mult = isWood ? 0.76 : 1.7;
  } else if (toolId === 'pickaxe') {
    mult = isStoneOrOre ? 0.38 : isHeavyMetal ? 0.52 : 1.05;
  } else if (toolId === 'shovel') {
    mult = isSoil ? 0.34 : 1.3;
  } else if (toolId === 'machete') {
    mult = isWood ? 0.82 : 1.15;
  } else if (toolId === 'stone_knife') {
    mult = isWood ? 1.05 : isSoil ? 1.1 : 1.55;
  } else if (toolId === 'stone_hatchet') {
    mult = isWood ? 0.68 : 1.25;
  } else if (toolId === 'stone_pickaxe') {
    mult = isStoneOrOre ? 0.62 : isHeavyMetal ? 0.85 : 1.2;
  } else if (toolId === 'wooden_spear') {
    mult = isSoil ? 1.05 : 1.35;
  } else {
    mult = 1.05;
  }

  const skillSpeed = isWood ? Math.max(0.55, 1 - woodcuttingLevel * 0.04) : 1.0;
  return Number(Math.max(0.14, baseSec * mult * skillSpeed).toFixed(3));
}

