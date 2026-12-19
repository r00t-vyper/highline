/**
 * Data-Driven Layered Gear, Armor, Backpack, Watch & Trinket Registry
 *
 * Single source of truth for EVERY equipable wearable & accessory in Highline.
 * Adding a new armor piece, clothing layer, backpack, watch, or trinket requires ONLY
 * adding one object entry to `GEAR_REGISTRY` below — the Equipment UI, stats aggregator,
 * inventory bridge, loot drops, multiplayer sync, and 3D layered PlayerRig all read it directly!
 */

import { ArmorTierId, BackpackTierId, EquipablesState } from './progression';

export type GearSlot =
  | 'head'
  | 'face'
  | 'vest'
  | 'jacket'
  | 'undersuit'
  | 'pants'
  | 'boots'
  | 'backpack'
  | 'watch'
  | 'trinket';

export type EquipmentPaneSlot =
  | 'head'
  | 'face'
  | 'vest'
  | 'jacket'
  | 'undersuit'
  | 'pants'
  | 'boots'
  | 'backpack'
  | 'watch'
  | 'trinket1'
  | 'trinket2'
  | 'trinket3'
  | 'trinket4';

export type RigBodyPart =
  | 'head'
  | 'torso'
  | 'armL'
  | 'armR'
  | 'legL'
  | 'legR'
  | 'wristL'
  | 'back';

export type GearTexturePattern =
  | 'flannel_plaid'
  | 'denim_jeans'
  | 'work_boots'
  | 'tattered_shirt'
  | 'hemp_weave'
  | 'leather_duster'
  | 'kevlar_rig'
  | 'plate_carrier'
  | 'hazmat_suit'
  | 'helmet_shell'
  | 'knit_beanie'
  | 'face_mask'
  | 'cargo_pants'
  | 'combat_boots'
  | 'backpack_shell'
  | 'wristwatch'
  | 'trinket_charm';

export interface GearModifiers {
  speedMult?: number;
  staminaRegenMult?: number;
  bleedResist?: number;
  radResist?: number;
  coldResist?: number;
  stealthMult?: number;
}

export interface GearTextureSpec {
  pattern: GearTexturePattern;
  baseHex: string;
  accentHex: string;
  detailHex?: string;
  trimHex?: string;
}

export interface GearItemDef {
  id: string;
  name: string;
  shortTag: string;
  slot: GearSlot;
  layer: 0 | 1 | 2;
  offset: number;
  affectedParts: readonly RigBodyPart[];
  texture: GearTextureSpec;
  tintColor: string;
  armor: number; // additive protection contribution, capped cleanly at 0.78 total
  radProtection: number; // 0..0.95
  cloBonus: number;
  durability: number;
  maxDurability: number;
  weight: number; // kg
  storageBonus: number; // additional inventory slots above base 12 pockets
  modifiers: GearModifiers;
  summary: string;
  legacyArmorTier?: ArmorTierId;
  legacyBackpackTier?: BackpackTierId;
  backpackVisualTier?: 'daypack' | 'hemp_rucksack' | 'tactical_pack' | 'alpine_pack';
  armorClass?: 0 | 1 | 2 | 3 | 4 | 5 | 6;
  waterproof?: boolean;
  noisePenaltyDb?: number;
  zoneCoverage?: readonly ('head' | 'thorax' | 'abdomen' | 'arms' | 'legs')[];
  requiresFilter?: boolean;
}

export interface GearInstance {
  gearId: string;
  durability: number;
  maxDurability: number;
  wetnessPct?: number;
  filterChargePct?: number;
}

export interface EquippedGearLoadout {
  head: GearInstance | null;
  face: GearInstance | null;
  vest: GearInstance | null;
  jacket: GearInstance | null;
  undersuit?: GearInstance | null;
  pants: GearInstance | null;
  boots: GearInstance | null;
  backpack: GearInstance | null;
  watch: GearInstance | null;
  trinket1: GearInstance | null;
  trinket2: GearInstance | null;
  trinket3: GearInstance | null;
  trinket4: GearInstance | null;
}

export const GEAR_REGISTRY: Record<string, GearItemDef> = {
  // ---- JACKET / SHIRT LAYER (Layer 1 clothing) ----
  torn_flight_shirt: {
    id: 'torn_flight_shirt',
    name: 'Torn Flight Shirt',
    shortTag: 'SHRT',
    slot: 'jacket',
    layer: 1,
    offset: 0.026,
    affectedParts: ['torso', 'armL', 'armR'],
    texture: {
      pattern: 'tattered_shirt',
      baseHex: '#7e7363',
      accentHex: '#594e40',
      detailHex: '#b49e84',
    },
    tintColor: '#7e7363',
    armor: 0.02,
    radProtection: 0,
    cloBonus: 0.15,
    durability: 60,
    maxDurability: 60,
    weight: 0.5,
    storageBonus: 0,
    modifiers: {},
    summary: 'Frayed bush-plane flight shirt salvaged from the wreck.',
    legacyArmorTier: 'none',
  },
  red_flannel: {
    id: 'red_flannel',
    name: 'Heavy Wool Flannel',
    shortTag: 'FLNL',
    slot: 'jacket',
    layer: 1,
    offset: 0.028,
    affectedParts: ['torso', 'armL', 'armR'],
    texture: {
      pattern: 'flannel_plaid',
      baseHex: '#8d2f2b',
      accentHex: '#251c1d',
      detailHex: '#d3b27e',
    },
    tintColor: '#8d2f2b',
    armor: 0.08,
    radProtection: 0.04,
    cloBonus: 0.55,
    durability: 100,
    maxDurability: 100,
    weight: 0.9,
    storageBonus: 0,
    modifiers: { coldResist: 0.14 },
    summary: 'Warm high-country ranch wool plaid; mild scratch resistance & cold buffer.',
    legacyArmorTier: 'flannel',
  },
  forest_flannel: {
    id: 'forest_flannel',
    name: 'Pinewood Wool Overshirt',
    shortTag: 'PINE',
    slot: 'jacket',
    layer: 1,
    offset: 0.028,
    affectedParts: ['torso', 'armL', 'armR'],
    texture: {
      pattern: 'flannel_plaid',
      baseHex: '#355640',
      accentHex: '#1d2420',
      detailHex: '#92a884',
    },
    tintColor: '#355640',
    armor: 0.09,
    radProtection: 0.04,
    cloBonus: 0.55,
    durability: 105,
    maxDurability: 105,
    weight: 0.9,
    storageBonus: 0,
    modifiers: { coldResist: 0.14, stealthMult: 0.92 },
    summary: 'Muted timberline plaid blending neatly into conifer brush.',
    legacyArmorTier: 'flannel',
  },
  hemp_tunic: {
    id: 'hemp_tunic',
    name: 'Woven Hemp Field Tunic',
    shortTag: 'HEMP',
    slot: 'jacket',
    layer: 1,
    offset: 0.03,
    affectedParts: ['torso', 'armL', 'armR'],
    texture: {
      pattern: 'hemp_weave',
      baseHex: '#6c7a4d',
      accentHex: '#4f5a37',
      detailHex: '#a3a87b',
    },
    tintColor: '#6c7a4d',
    armor: 0.16,
    radProtection: 0.08,
    cloBonus: 0.65,
    durability: 120,
    maxDurability: 120,
    weight: 1.2,
    storageBonus: 0,
    modifiers: { bleedResist: 0.1, coldResist: 0.15 },
    summary: 'Tough multi-ply hand-loomed hemp coat crafted at Carpentry.',
    legacyArmorTier: 'hemp_tunic',
  },
  leather_duster: {
    id: 'leather_duster',
    name: 'Highline Saddle Duster',
    shortTag: 'DUST',
    slot: 'jacket',
    layer: 1,
    offset: 0.032,
    affectedParts: ['torso', 'armL', 'armR'],
    texture: {
      pattern: 'leather_duster',
      baseHex: '#593b27',
      accentHex: '#3c2618',
      detailHex: '#b28749',
      trimHex: '#765035',
    },
    tintColor: '#593b27',
    armor: 0.24,
    radProtection: 0.12,
    cloBonus: 0.95,
    durability: 150,
    maxDurability: 150,
    weight: 1.9,
    storageBonus: 0,
    modifiers: { bleedResist: 0.22, coldResist: 0.22 },
    summary: 'Thick oiled saddle leather repelling bites, wind chill, and brush.',
    legacyArmorTier: 'leather_duster',
  },
  vault_hazmat: {
    id: 'vault_hazmat',
    name: 'NBC Lead-Lined Hazmat Suit',
    shortTag: 'HZMT',
    slot: 'jacket',
    layer: 2,
    offset: 0.058,
    affectedParts: ['head', 'torso', 'armL', 'armR', 'legL', 'legR'],
    texture: {
      pattern: 'hazmat_suit',
      baseHex: '#d4aa38',
      accentHex: '#2a2e33',
      detailHex: '#79b8d4',
      trimHex: '#9c7822',
    },
    tintColor: '#d4aa38',
    armor: 0.34,
    radProtection: 0.94,
    cloBonus: 0.85,
    durability: 160,
    maxDurability: 160,
    weight: 3.4,
    storageBonus: 0,
    modifiers: { radResist: 0.94, coldResist: 0.18, speedMult: 0.96 },
    summary: 'Sealed yellow lead-lined shell blocking 94% of Continuity Vault radiation.',
    legacyArmorTier: 'hazmat_suit',
  },
  hazmat_undersuit: {
    id: 'hazmat_undersuit',
    name: 'Lead-Lined Hazmat Undersuit',
    shortTag: 'HZUN',
    slot: 'undersuit',
    layer: 0,
    offset: 0.014,
    affectedParts: ['torso', 'armL', 'armR', 'legL', 'legR'],
    texture: {
      pattern: 'hazmat_suit',
      baseHex: '#c8a23e',
      accentHex: '#2c3036',
      detailHex: '#6cb0cf',
      trimHex: '#8d6c1e',
    },
    tintColor: '#c8a23e',
    armor: 0.1,
    radProtection: 0.92,
    cloBonus: 0.45,
    durability: 145,
    maxDurability: 145,
    weight: 2.1,
    storageBonus: 0,
    modifiers: { radResist: 0.92, coldResist: 0.14, speedMult: 0.99 },
    summary: 'Form-fitting sealed hazmat liner worn under jackets & armor plates (92% radiation protection).',
    legacyArmorTier: 'hazmat_suit',
  },

  // ---- OUTER ARMOR / VEST LAYER (Layer 2 armor) ----
  sheriff_kevlar: {
    id: 'sheriff_kevlar',
    name: 'County Sheriff Kevlar Vest',
    shortTag: 'KVLR',
    slot: 'vest',
    layer: 2,
    offset: 0.062,
    affectedParts: ['torso'],
    texture: {
      pattern: 'kevlar_rig',
      baseHex: '#283447',
      accentHex: '#1a2230',
      detailHex: '#d4b45e',
      trimHex: '#42526b',
    },
    tintColor: '#283447',
    armor: 0.34,
    radProtection: 0.12,
    cloBonus: 0.35,
    durability: 180,
    maxDurability: 180,
    weight: 3.2,
    storageBonus: 2,
    modifiers: { bleedResist: 0.25 },
    summary: 'Ballistic sheriff vest with brass badge & front mag pouches (+2 slots).',
    legacyArmorTier: 'kevlar_vest',
  },
  guard_plate: {
    id: 'guard_plate',
    name: 'Vault Ceramic Plate Carrier',
    shortTag: 'PLTE',
    slot: 'vest',
    layer: 2,
    offset: 0.068,
    affectedParts: ['torso'],
    texture: {
      pattern: 'plate_carrier',
      baseHex: '#475240',
      accentHex: '#293024',
      detailHex: '#8d9276',
      trimHex: '#63705a',
    },
    tintColor: '#475240',
    armor: 0.48,
    radProtection: 0.22,
    cloBonus: 0.45,
    durability: 240,
    maxDurability: 240,
    weight: 5.1,
    storageBonus: 2,
    modifiers: { bleedResist: 0.38, speedMult: 0.96 },
    summary: 'Heavy military ceramic plate rig from doomsday bunkers (+2 chest rig slots).',
    legacyArmorTier: 'plate_carrier',
  },

  // ---- HEAD & FACE ----
  wool_beanie: {
    id: 'wool_beanie',
    name: 'Alpine Knit Beanie',
    shortTag: 'BNIE',
    slot: 'head',
    layer: 1,
    offset: 0.032,
    affectedParts: ['head'],
    texture: {
      pattern: 'knit_beanie',
      baseHex: '#7d4935',
      accentHex: '#5a3324',
      detailHex: '#a3684c',
    },
    tintColor: '#7d4935',
    armor: 0.03,
    radProtection: 0,
    cloBonus: 0.35,
    durability: 80,
    maxDurability: 80,
    weight: 0.2,
    storageBonus: 0,
    modifiers: { coldResist: 0.2 },
    summary: 'Thick ribbed winter watch cap keeping head heat locked in blizzards.',
  },
  hard_hat: {
    id: 'hard_hat',
    name: 'Miner Safety Helmet',
    shortTag: 'HLMT',
    slot: 'head',
    layer: 2,
    offset: 0.068,
    affectedParts: ['head'],
    texture: {
      pattern: 'helmet_shell',
      baseHex: '#d49a2a',
      accentHex: '#946515',
      detailHex: '#e6ecf2',
    },
    tintColor: '#d49a2a',
    armor: 0.14,
    radProtection: 0.04,
    cloBonus: 0.15,
    durability: 140,
    maxDurability: 140,
    weight: 0.8,
    storageBonus: 0,
    modifiers: {},
    summary: 'High-impact yellow mine helmet protecting cranium from cave falls & blows.',
  },
  ballistic_helmet: {
    id: 'ballistic_helmet',
    name: 'Guardline PASGT Helmet',
    shortTag: 'KVLH',
    slot: 'head',
    layer: 2,
    offset: 0.072,
    affectedParts: ['head'],
    texture: {
      pattern: 'helmet_shell',
      baseHex: '#3e4a38',
      accentHex: '#252e22',
      detailHex: '#63725a',
    },
    tintColor: '#3e4a38',
    armor: 0.22,
    radProtection: 0.1,
    cloBonus: 0.2,
    durability: 190,
    maxDurability: 190,
    weight: 1.3,
    storageBonus: 0,
    modifiers: { bleedResist: 0.12 },
    summary: 'Kevlar combat helmet worn by National Guard containment patrols.',
  },
  bandana_mask: {
    id: 'bandana_mask',
    name: 'Sagebrush Face Bandana',
    shortTag: 'BNDA',
    slot: 'face',
    layer: 1,
    offset: 0.025,
    affectedParts: ['head'],
    texture: {
      pattern: 'face_mask',
      baseHex: '#82342e',
      accentHex: '#dcd3c0',
      detailHex: '#59201c',
    },
    tintColor: '#82342e',
    armor: 0.02,
    radProtection: 0.06,
    cloBonus: 0.18,
    durability: 70,
    maxDurability: 70,
    weight: 0.15,
    storageBonus: 0,
    modifiers: { stealthMult: 0.92, coldResist: 0.08 },
    summary: 'Folded cotton kerchief cutting ash, dust, and wind chill.',
  },
  respirator_mask: {
    id: 'respirator_mask',
    name: 'Continuity Filter Respirator',
    shortTag: 'RESP',
    slot: 'face',
    layer: 2,
    offset: 0.056,
    affectedParts: ['head'],
    texture: {
      pattern: 'face_mask',
      baseHex: '#2c3138',
      accentHex: '#7da864',
      detailHex: '#87939e',
    },
    tintColor: '#2c3138',
    armor: 0.06,
    radProtection: 0.42,
    cloBonus: 0.22,
    durability: 140,
    maxDurability: 140,
    weight: 0.65,
    storageBonus: 0,
    modifiers: { radResist: 0.42 },
    summary: 'Dual-cartridge half-mask scrubbing uranium spore & reactor particulate.',
  },

  // ---- PANTS & BOOTS (Layer 1 clothing) ----
  worn_jeans: {
    id: 'worn_jeans',
    name: 'Worn Ranch Jeans',
    shortTag: 'JEAN',
    slot: 'pants',
    layer: 1,
    offset: 0.024,
    affectedParts: ['legL', 'legR'],
    texture: {
      pattern: 'denim_jeans',
      baseHex: '#3c526e',
      accentHex: '#2b3b52',
      detailHex: '#b48f5a',
    },
    tintColor: '#3c526e',
    armor: 0.03,
    radProtection: 0,
    cloBonus: 0.25,
    durability: 90,
    maxDurability: 90,
    weight: 0.7,
    storageBonus: 0,
    modifiers: {},
    summary: 'Sturdy faded indigo denim worn through mountain brush.',
  },
  cargo_pants: {
    id: 'cargo_pants',
    name: 'Frontier Cargo Trousers',
    shortTag: 'CRGO',
    slot: 'pants',
    layer: 1,
    offset: 0.028,
    affectedParts: ['legL', 'legR'],
    texture: {
      pattern: 'cargo_pants',
      baseHex: '#525946',
      accentHex: '#393f30',
      detailHex: '#79826a',
    },
    tintColor: '#525946',
    armor: 0.09,
    radProtection: 0.06,
    cloBonus: 0.4,
    durability: 140,
    maxDurability: 140,
    weight: 0.95,
    storageBonus: 2,
    modifiers: { bleedResist: 0.08, coldResist: 0.1 },
    summary: 'Ripstop field trousers with bellows thigh pockets (+2 grid slots).',
  },
  trail_boots: {
    id: 'trail_boots',
    name: 'Laced Trail Boots',
    shortTag: 'BOOT',
    slot: 'boots',
    layer: 1,
    offset: 0.028,
    affectedParts: ['legL', 'legR'],
    texture: {
      pattern: 'work_boots',
      baseHex: '#573d29',
      accentHex: '#312115',
      detailHex: '#a38057',
    },
    tintColor: '#573d29',
    armor: 0.03,
    radProtection: 0,
    cloBonus: 0.25,
    durability: 110,
    maxDurability: 110,
    weight: 1.1,
    storageBonus: 0,
    modifiers: { speedMult: 1.02 },
    summary: 'Scuffed leather hiking boots built for loose scree & creek crossings.',
  },
  combat_boots: {
    id: 'combat_boots',
    name: 'Reinforced Combat Boots',
    shortTag: 'CMBT',
    slot: 'boots',
    layer: 2,
    offset: 0.038,
    affectedParts: ['legL', 'legR'],
    texture: {
      pattern: 'combat_boots',
      baseHex: '#232629',
      accentHex: '#131517',
      detailHex: '#5d6369',
    },
    tintColor: '#232629',
    armor: 0.08,
    radProtection: 0.04,
    cloBonus: 0.35,
    durability: 180,
    maxDurability: 180,
    weight: 1.5,
    storageBonus: 0,
    modifiers: { speedMult: 1.05, staminaRegenMult: 1.06 },
    summary: 'Steel-shank tactical boots improving stride stability and sprint efficiency.',
  },

  // ---- BACKPACKS (3D torso-back prop) ----
  daypack: {
    id: 'daypack',
    name: 'Canvas Trail Daypack',
    shortTag: 'DYPK',
    slot: 'backpack',
    layer: 0,
    offset: 0,
    affectedParts: ['back'],
    texture: {
      pattern: 'backpack_shell',
      baseHex: '#7d6847',
      accentHex: '#4f3f29',
      detailHex: '#b39562',
    },
    tintColor: '#7d6847',
    armor: 0.02,
    radProtection: 0,
    cloBonus: 0.05,
    durability: 120,
    maxDurability: 120,
    weight: 0.9,
    storageBonus: 6,
    modifiers: {},
    summary: 'Waxed Highline canvas pack adding +6 grid slots (18 base total).',
    legacyBackpackTier: 'daypack',
    backpackVisualTier: 'daypack',
  },
  hemp_rucksack: {
    id: 'hemp_rucksack',
    name: 'Woven Hemp Rucksack',
    shortTag: 'RUCK',
    slot: 'backpack',
    layer: 0,
    offset: 0,
    affectedParts: ['back'],
    texture: {
      pattern: 'backpack_shell',
      baseHex: '#6c794c',
      accentHex: '#485231',
      detailHex: '#a19d70',
    },
    tintColor: '#6c794c',
    armor: 0.03,
    radProtection: 0,
    cloBonus: 0.08,
    durability: 135,
    maxDurability: 135,
    weight: 1.1,
    storageBonus: 8,
    modifiers: {},
    summary: 'Hand-stitched hemp frame sack expanding backpack storage by +8 slots.',
    legacyBackpackTier: 'hemp_rucksack',
    backpackVisualTier: 'hemp_rucksack',
  },
  tactical_pack: {
    id: 'tactical_pack',
    name: 'Guard Tactical Pack',
    shortTag: 'TACT',
    slot: 'backpack',
    layer: 0,
    offset: 0,
    affectedParts: ['back'],
    texture: {
      pattern: 'backpack_shell',
      baseHex: '#48543d',
      accentHex: '#283021',
      detailHex: '#8a9276',
    },
    tintColor: '#48543d',
    armor: 0.05,
    radProtection: 0.04,
    cloBonus: 0.1,
    durability: 180,
    maxDurability: 180,
    weight: 1.5,
    storageBonus: 12,
    modifiers: { staminaRegenMult: 1.04 },
    summary: 'Modular olive drab patrol pack with padded hip belt (+12 slots).',
    legacyBackpackTier: 'tactical_pack',
    backpackVisualTier: 'tactical_pack',
  },
  alpine_pack: {
    id: 'alpine_pack',
    name: 'Expedition Alpine Pack',
    shortTag: 'ALPN',
    slot: 'backpack',
    layer: 0,
    offset: 0,
    affectedParts: ['back'],
    texture: {
      pattern: 'backpack_shell',
      baseHex: '#a34a2d',
      accentHex: '#40342e',
      detailHex: '#d4a652',
    },
    tintColor: '#a34a2d',
    armor: 0.06,
    radProtection: 0.05,
    cloBonus: 0.15,
    durability: 220,
    maxDurability: 220,
    weight: 2.0,
    storageBonus: 20,
    modifiers: { staminaRegenMult: 1.06 },
    summary: 'High-capacity ridge frame pack salvaged from vaults (+20 slots!).',
    legacyBackpackTier: 'alpine_pack',
    backpackVisualTier: 'alpine_pack',
  },

  // ---- WATCH (3D wristwatch + HUD clock unlock) ----
  field_wristwatch: {
    id: 'field_wristwatch',
    name: 'Field Wristwatch',
    shortTag: 'WTCH',
    slot: 'watch',
    layer: 0,
    offset: 0,
    affectedParts: ['wristL'],
    texture: {
      pattern: 'wristwatch',
      baseHex: '#2e2b26',
      accentHex: '#d4b262',
      detailHex: '#f2e8cf',
    },
    tintColor: '#d4b262',
    armor: 0,
    radProtection: 0,
    cloBonus: 0,
    durability: 200,
    maxDurability: 200,
    weight: 0.1,
    storageBonus: 0,
    modifiers: {},
    summary: 'Luminous tritium frontier watch — shows exact time, day & moon phase on your HUD & wrist.',
  },

  // ---- TERRARIA-STYLE TRINKETS (3-4 equipable accessory slots) ----
  brass_compass: {
    id: 'brass_compass',
    name: 'Surveyor Brass Compass',
    shortTag: 'CMPS',
    slot: 'trinket',
    layer: 0,
    offset: 0,
    affectedParts: [],
    texture: {
      pattern: 'trinket_charm',
      baseHex: '#c89b44',
      accentHex: '#7c5c20',
      detailHex: '#e66348',
    },
    tintColor: '#c89b44',
    armor: 0,
    radProtection: 0,
    cloBonus: 0,
    durability: 100,
    maxDurability: 100,
    weight: 0.15,
    storageBonus: 0,
    modifiers: { speedMult: 1.05, staminaRegenMult: 1.08 },
    summary: 'Pocket brass transit boosting trail pace (+5% speed, +8% stamina regen).',
  },
  elk_talisman: {
    id: 'elk_talisman',
    name: 'Carved Elk Antler Charm',
    shortTag: 'ELK',
    slot: 'trinket',
    layer: 0,
    offset: 0,
    affectedParts: [],
    texture: {
      pattern: 'trinket_charm',
      baseHex: '#cfc3ad',
      accentHex: '#6b533b',
      detailHex: '#7ea86e',
    },
    tintColor: '#cfc3ad',
    armor: 0.02,
    radProtection: 0,
    cloBonus: 0.2,
    durability: 100,
    maxDurability: 100,
    weight: 0.1,
    storageBonus: 0,
    modifiers: { bleedResist: 0.18, stealthMult: 0.88, coldResist: 0.1 },
    summary: 'Hand-carved antler talisman quieting footsteps & reducing bleed rate.',
  },
  miners_charm: {
    id: 'miners_charm',
    name: 'Silver Belt Pouch',
    shortTag: 'POCH',
    slot: 'trinket',
    layer: 0,
    offset: 0,
    affectedParts: [],
    texture: {
      pattern: 'trinket_charm',
      baseHex: '#73654e',
      accentHex: '#b2b8c0',
      detailHex: '#d4b464',
    },
    tintColor: '#98a1ab',
    armor: 0,
    radProtection: 0,
    cloBonus: 0,
    durability: 100,
    maxDurability: 100,
    weight: 0.25,
    storageBonus: 2,
    modifiers: { staminaRegenMult: 1.1 },
    summary: 'Clip-on canvas utility pouch adding +2 inventory slots & +10% stamina regen.',
  },
  lead_locket: {
    id: 'lead_locket',
    name: 'Lead-Lined Dosimeter Locket',
    shortTag: 'DOSI',
    slot: 'trinket',
    layer: 0,
    offset: 0,
    affectedParts: [],
    texture: {
      pattern: 'trinket_charm',
      baseHex: '#5c6670',
      accentHex: '#92c96b',
      detailHex: '#d4d8dc',
    },
    tintColor: '#769182',
    armor: 0.02,
    radProtection: 0.18,
    cloBonus: 0.1,
    durability: 100,
    maxDurability: 100,
    weight: 0.25,
    storageBonus: 0,
    modifiers: { radResist: 0.18, coldResist: 0.08 },
    summary: 'Continuity Vault shield locket attenuating ambient reactor radiation (-18% rad).',
  },
};

export function getGearItem(id: string | null | undefined): GearItemDef | null {
  if (!id) return null;
  return GEAR_REGISTRY[id] ?? null;
}

export function getAllGearItems(): GearItemDef[] {
  return Object.values(GEAR_REGISTRY);
}

export function makeGearInstance(gearId: string, durabilityOverride?: number): GearInstance | null {
  const def = getGearItem(gearId);
  if (!def) return null;
  const maxD = def.maxDurability;
  const dur =
    typeof durabilityOverride === 'number'
      ? Math.max(1, Math.min(maxD, Math.round(durabilityOverride)))
      : def.durability;
  return {
    gearId: def.id,
    durability: dur,
    maxDurability: maxD,
  };
}

export function createInitialEquippedGear(): EquippedGearLoadout {
  return {
    head: null,
    face: null,
    vest: null,
    jacket: makeGearInstance('torn_flight_shirt'),
    undersuit: null,
    pants: makeGearInstance('worn_jeans'),
    boots: makeGearInstance('trail_boots'),
    backpack: null,
    watch: null,
    trinket1: null,
    trinket2: null,
    trinket3: null,
    trinket4: null,
  };
}

export function cloneEquippedGear(eq: EquippedGearLoadout): EquippedGearLoadout {
  return {
    head: eq.head ? { ...eq.head } : null,
    face: eq.face ? { ...eq.face } : null,
    vest: eq.vest ? { ...eq.vest } : null,
    jacket: eq.jacket ? { ...eq.jacket } : null,
    undersuit: eq.undersuit ? { ...eq.undersuit } : null,
    pants: eq.pants ? { ...eq.pants } : null,
    boots: eq.boots ? { ...eq.boots } : null,
    backpack: eq.backpack ? { ...eq.backpack } : null,
    watch: eq.watch ? { ...eq.watch } : null,
    trinket1: eq.trinket1 ? { ...eq.trinket1 } : null,
    trinket2: eq.trinket2 ? { ...eq.trinket2 } : null,
    trinket3: eq.trinket3 ? { ...eq.trinket3 } : null,
    trinket4: eq.trinket4 ? { ...eq.trinket4 } : null,
  };
}

export const EQUIPMENT_PANE_SLOT_META: Record<
  EquipmentPaneSlot,
  { label: string; acceptSlot: GearSlot }
> = {
  head: { label: 'Head', acceptSlot: 'head' },
  face: { label: 'Face', acceptSlot: 'face' },
  vest: { label: 'Vest', acceptSlot: 'vest' },
  jacket: { label: 'Jacket', acceptSlot: 'jacket' },
  undersuit: { label: 'Undersuit', acceptSlot: 'undersuit' },
  pants: { label: 'Pants', acceptSlot: 'pants' },
  boots: { label: 'Boots', acceptSlot: 'boots' },
  backpack: { label: 'Pack', acceptSlot: 'backpack' },
  watch: { label: 'Watch', acceptSlot: 'watch' },
  trinket1: { label: 'Trinket I', acceptSlot: 'trinket' },
  trinket2: { label: 'Trinket II', acceptSlot: 'trinket' },
  trinket3: { label: 'Trinket III', acceptSlot: 'trinket' },
  trinket4: { label: 'Trinket IV', acceptSlot: 'trinket' },
};

export interface AggregatedGearStats {
  totalArmor: number; // 0..0.78
  totalRadProtection: number; // 0..0.95
  totalCloBonus: number;
  totalWeightKg: number;
  inventoryCapacity: number; // base 12 + storageBonus (clamped 12..40)
  carryCapacityKg: number; // base 24 + storageBonus * 1.15
  speedMult: number;
  staminaRegenMult: number;
  bleedResist: number;
  coldResist: number;
  stealthMult: number;
  watchEquipped: boolean;
  effectiveArmorTier: ArmorTierId;
  effectiveBackpackTier: BackpackTierId;
}

export function computeGearStats(
  equipped: EquippedGearLoadout,
  enduranceLevel = 0,
): AggregatedGearStats {
  let rawArmor = 0;
  let radSum = 0;
  let cloSum = 0;
  let weightKg = 0;
  let storageBonus = 0;
  let speedMult = 1;
  let staminaRegenMult = 1;
  let bleedResist = 0;
  let coldResist = 0;
  let stealthMult = 1;

  const entries: Array<GearInstance | null> = [
    equipped.head,
    equipped.face,
    equipped.vest,
    equipped.jacket,
    equipped.undersuit ?? null,
    equipped.pants,
    equipped.boots,
    equipped.backpack,
    equipped.watch,
    equipped.trinket1,
    equipped.trinket2,
    equipped.trinket3,
    equipped.trinket4,
  ];

  let bestArmorTier: ArmorTierId = 'none';
  let bestArmorScore = -1;
  const armorTierRank: Record<ArmorTierId, number> = {
    none: 0,
    flannel: 1,
    hemp_tunic: 2,
    leather_duster: 3,
    kevlar_vest: 4,
    hazmat_suit: 5,
    plate_carrier: 6,
  };

  for (const inst of entries) {
    if (!inst) continue;
    const def = getGearItem(inst.gearId);
    if (!def) continue;
    const durFactor = inst.maxDurability > 0 ? Math.max(0.25, inst.durability / inst.maxDurability) : 1;
    rawArmor += def.armor * (0.55 + 0.45 * durFactor);
    radSum = 1 - (1 - radSum) * (1 - Math.min(0.95, def.radProtection));
    cloSum += def.cloBonus;
    weightKg += def.weight;
    storageBonus += def.storageBonus;

    if (def.modifiers.speedMult) speedMult *= def.modifiers.speedMult;
    if (def.modifiers.staminaRegenMult) staminaRegenMult *= def.modifiers.staminaRegenMult;
    if (def.modifiers.bleedResist) bleedResist += def.modifiers.bleedResist;
    if (def.modifiers.radResist) radSum = Math.max(radSum, 1 - (1 - radSum) * (1 - def.modifiers.radResist));
    if (def.modifiers.coldResist) coldResist += def.modifiers.coldResist;
    if (def.modifiers.stealthMult) stealthMult *= def.modifiers.stealthMult;

    if (def.legacyArmorTier && armorTierRank[def.legacyArmorTier] > bestArmorScore) {
      bestArmorScore = armorTierRank[def.legacyArmorTier];
      bestArmorTier = def.legacyArmorTier;
    }
  }

  const invCap = Math.max(12, Math.min(40, 12 + storageBonus));
  const packDef = equipped.backpack ? getGearItem(equipped.backpack.gearId) : null;
  const bpTier: BackpackTierId = packDef?.legacyBackpackTier ?? 'pockets';

  return {
    totalArmor: Math.min(0.78, rawArmor),
    totalRadProtection: Math.min(0.96, radSum),
    totalCloBonus: cloSum,
    totalWeightKg: Math.round(weightKg * 10) / 10,
    inventoryCapacity: invCap,
    carryCapacityKg: Math.round((24 + storageBonus * 1.15 + Math.max(0, enduranceLevel) * 1.2) * 10) / 10,
    speedMult: Math.max(0.78, Math.min(1.25, speedMult)),
    staminaRegenMult: Math.max(0.75, Math.min(1.4, staminaRegenMult)),
    bleedResist: Math.min(0.75, bleedResist),
    coldResist: Math.min(0.75, coldResist),
    stealthMult: Math.max(0.65, Math.min(1.15, stealthMult)),
    watchEquipped: Boolean(equipped.watch),
    effectiveArmorTier: bestArmorTier,
    effectiveBackpackTier: bpTier,
  };
}

/**
 * Maps legacy `armorTier` / `backpackTier` / `watchEquipped` to `GEAR_REGISTRY` IDs so old crafting recipes,
 * saves, and container tiers work natively with the new Equipment slot system.
 */
export function legacyArmorTierToGearId(tier: ArmorTierId): string {
  switch (tier) {
    case 'none':
      return 'torn_flight_shirt';
    case 'flannel':
      return 'red_flannel';
    case 'hemp_tunic':
      return 'hemp_tunic';
    case 'leather_duster':
      return 'leather_duster';
    case 'kevlar_vest':
      return 'sheriff_kevlar';
    case 'plate_carrier':
      return 'guard_plate';
    case 'hazmat_suit':
      return 'vault_hazmat';
  }
}

export function legacyBackpackTierToGearId(tier: BackpackTierId): string | null {
  switch (tier) {
    case 'pockets':
      return null;
    case 'daypack':
      return 'daypack';
    case 'hemp_rucksack':
      return 'hemp_rucksack';
    case 'tactical_pack':
      return 'tactical_pack';
    case 'alpine_pack':
      return 'alpine_pack';
  }
}

export function syncLegacyEquipablesFromGear(
  eq: EquipablesState,
  equipped: EquippedGearLoadout,
  enduranceLevel = 0,
): AggregatedGearStats {
  const stats = computeGearStats(equipped, enduranceLevel);
  eq.watchEquipped = stats.watchEquipped;
  eq.armorTier = stats.effectiveArmorTier;
  eq.backpackTier = stats.effectiveBackpackTier;
  return stats;
}

export interface NetGearSignature {
  head?: string;
  face?: string;
  vest?: string;
  jacket?: string;
  undersuit?: string;
  pants?: string;
  boots?: string;
  backpack?: string;
  watch?: string;
}

export function serializeNetGearSignature(equipped: EquippedGearLoadout): NetGearSignature {
  const sig: NetGearSignature = {};
  if (equipped.head) sig.head = equipped.head.gearId;
  if (equipped.face) sig.face = equipped.face.gearId;
  if (equipped.vest) sig.vest = equipped.vest.gearId;
  if (equipped.jacket) sig.jacket = equipped.jacket.gearId;
  if (equipped.undersuit) sig.undersuit = equipped.undersuit.gearId;
  if (equipped.pants) sig.pants = equipped.pants.gearId;
  if (equipped.boots) sig.boots = equipped.boots.gearId;
  if (equipped.backpack) sig.backpack = equipped.backpack.gearId;
  if (equipped.watch) sig.watch = equipped.watch.gearId;
  return sig;
}

export function hydrateEquippedGearFromNetSignature(sig?: NetGearSignature): EquippedGearLoadout {
  const out: EquippedGearLoadout = {
    head: makeGearInstance(sig?.head ?? ''),
    face: makeGearInstance(sig?.face ?? ''),
    vest: makeGearInstance(sig?.vest ?? ''),
    jacket: makeGearInstance(sig?.jacket ?? 'torn_flight_shirt'),
    undersuit: makeGearInstance(sig?.undersuit ?? ''),
    pants: makeGearInstance(sig?.pants ?? 'worn_jeans'),
    boots: makeGearInstance(sig?.boots ?? 'trail_boots'),
    backpack: makeGearInstance(sig?.backpack ?? ''),
    watch: makeGearInstance(sig?.watch ?? ''),
    trinket1: null,
    trinket2: null,
    trinket3: null,
    trinket4: null,
  };
  return out;
}

export function findPreferredPaneSlotForGear(
  equipped: EquippedGearLoadout,
  gearId: string,
): EquipmentPaneSlot | null {
  const def = getGearItem(gearId);
  if (!def) return null;
  if (def.slot === 'trinket') {
    const trinketSlots: EquipmentPaneSlot[] = ['trinket1', 'trinket2', 'trinket3', 'trinket4'];
    for (const ts of trinketSlots) {
      if (!equipped[ts]) return ts;
    }
    return 'trinket1';
  }
  return def.slot as EquipmentPaneSlot;
}
