/**
 * Highline Basin — "Iron & Ashfall" Expansion Data Registries (Phase A)
 *
 * Strictly additive, zero-dependency pure TypeScript module defining:
 * - 6 new/expanded biomes with terrain, strata, temp/weather, rad, ecology & ore tables
 * - Multi-tier 0.5m³ building, defense, trap, utility, station & ore strata block specs
 * - Complete interconnected item registry (raw salvage, medical, food/spoilage, tools,
 *   layered armor classes 1–6, melee weapons, firearms, ammo variants, attachments)
 * - Dismantle recipes (40–60% recovery scaled by tool quality) & biome loot pools
 * - Optional save-safe metadata interfaces for existing Inventory, Gear & Save schemas
 * - Automated integrity auditor (`auditIronAshfallRegistry`)
 *
 * Zero third-party titles or real-world location names: grounded solely in Highline Basin lore.
 */

export type ExpansionBiomeId =
  | 'scorched_timber_burn'
  | 'alkali_salt_flats'
  | 'peat_bog_mire'
  | 'alpine_talus_ridge'
  | 'ashfall_exclusion_zone'
  | 'flooded_quarry_flats';

export type ExpansionBlockCategory =
  | 'frame_scaffold'
  | 'tier0_primitive'
  | 'tier1_carpentry'
  | 'tier2_masonry_scrap'
  | 'tier3_fortified'
  | 'tactical_defense'
  | 'utility_station'
  | 'ore_strata';

export type ToolClass =
  | 'hand'
  | 'knife'
  | 'axe'
  | 'pickaxe'
  | 'shovel'
  | 'crowbar'
  | 'wrench'
  | 'wire_cutters'
  | 'hammer';

export type ExpansionItemCategory =
  | 'raw_material'
  | 'medical'
  | 'food_water'
  | 'tool_utility'
  | 'armor_clothing'
  | 'melee_weapon'
  | 'firearm'
  | 'ammo_variant'
  | 'attachment';

export type BodyZoneId = 'head' | 'thorax' | 'abdomen' | 'arms' | 'legs';
export type WoundProfile = 'blunt' | 'slash' | 'pierce' | 'ballistic' | 'chemical' | 'radiation';
export type FreshnessState = 'fresh' | 'aging' | 'spoiled';
export type TexturePatternId =
  | 'charred_bark'
  | 'ash_crust'
  | 'salt_crust'
  | 'gypsum_band'
  | 'peat_mud'
  | 'bog_iron'
  | 'lattice_wood'
  | 'rebar_mesh'
  | 'scrap_scaffold'
  | 'adobe_brick'
  | 'packed_clay'
  | 'wattle_daub'
  | 'fieldstone'
  | 'log_palisade'
  | 'pine_plank'
  | 'stud_wall'
  | 'plywood'
  | 'cedar_shingle'
  | 'corrugated_tin'
  | 'riveted_plate'
  | 'cinderblock'
  | 'brick_bond'
  | 'composite_insul'
  | 'rebar_concrete'
  | 'welded_steel'
  | 'sandbag_wall'
  | 'blast_door'
  | 'window_slats'
  | 'firing_slit'
  | 'steel_grate'
  | 'spike_trap'
  | 'barbed_wire'
  | 'broken_glass'
  | 'tripwire_can'
  | 'rain_gutter'
  | 'disturbed_soil'
  | 'cast_iron'
  | 'chimney_brick'
  | 'forge_stone'
  | 'bench_timber'
  | 'ore_vein'
  | 'copper_conduit'
  | 'sulfur_crust'
  | 'limestone'
  | 'cracked_rebar';

export interface ProceduralTextureSpec {
  pattern: TexturePatternId;
  baseHex: string;
  accentHex: string;
  detailHex: string;
  seed: number;
  resolutionPx?: 16 | 32; // 16px per 0.5m voxel = exact 32 px/m world scale
  cutout?: boolean;
  emissiveHex?: string;
}

export interface PixelIconSpec {
  shape:
    | 'stick'
    | 'log'
    | 'stone'
    | 'ore'
    | 'ingot'
    | 'wire'
    | 'powder'
    | 'crystal'
    | 'fiber'
    | 'rope'
    | 'hide'
    | 'fat'
    | 'bone'
    | 'tape'
    | 'spring'
    | 'gear'
    | 'nails'
    | 'circuit'
    | 'ceramic'
    | 'rubber'
    | 'bottle'
    | 'can'
    | 'fuel'
    | 'bandage'
    | 'poultice'
    | 'splint'
    | 'suture'
    | 'tea'
    | 'pill'
    | 'injector'
    | 'salve'
    | 'meat'
    | 'jerky'
    | 'soup'
    | 'bread'
    | 'berries'
    | 'ration'
    | 'drill'
    | 'lantern'
    | 'headlamp'
    | 'crowbar'
    | 'cutters'
    | 'lockpick'
    | 'wrench'
    | 'shovel'
    | 'whetstone'
    | 'oil_kit'
    | 'respirator'
    | 'filter'
    | 'geiger'
    | 'binoculars'
    | 'compass'
    | 'undersuit'
    | 'shirt'
    | 'coat'
    | 'pants'
    | 'vest'
    | 'helmet'
    | 'gloves'
    | 'boots'
    | 'pack'
    | 'knife'
    | 'spear'
    | 'club'
    | 'axe'
    | 'hammer'
    | 'pickaxe'
    | 'pistol'
    | 'revolver'
    | 'shotgun'
    | 'rifle'
    | 'smg'
    | 'ammo'
    | 'suppressor'
    | 'optic'
    | 'grip'
    | 'mag';
  primaryHex: string;
  secondaryHex: string;
  accentHex?: string;
}

export interface ItemDropEntry {
  itemId: string;
  min: number;
  max: number;
  chance?: number; // 0..1, defaults to 1
}

export interface BiomeWeatherWeights {
  clear: number;
  fog: number;
  windy: number;
  rain: number;
  snow: number;
  ashfall: number;
}

export interface ExpansionBiomeDef {
  id: ExpansionBiomeId;
  name: string;
  summary: string;
  terrain: {
    baseElevationM: number;
    reliefM: number;
    ridgeFactor: number; // 0..1 steepness
    basinWaterChance: number; // 0..1 shallow pool frequency
    surfaceBlockId: string;
    subsoilBlockId: string;
    bedrockStrataBlockId: string;
  };
  climate: {
    dayTempC: number;
    nightTempC: number;
    windMult: number;
    visibilityMult: number;
    aiSightMult: number;
    gunshotEchoMult: number;
    dehydrationMult: number;
    spoilageRateMult: number;
    woodDryingMult: number;
    forageGrowthMult: number;
    weatherWeights: BiomeWeatherWeights;
  };
  hazards: {
    baselineRadMsvH: number;
    radPocketChance: number;
    toxicPoolChance: number;
    bootWetnessRate: number;
    footstepVisibilityMult: number;
    thinAirStaminaMult: number;
    infectionRiskOnWet: number;
    requiresHazmatUndersuit: boolean;
  };
  flora: readonly string[];
  exclusiveChains: readonly string[];
  oreWeights: Record<string, number>;
  wildlifeSpawns: readonly string[];
  infectedArchetypes: readonly string[];
  landmarkTags: readonly string[];
}

export interface ExpansionBlockDef {
  id: string;
  name: string;
  category: ExpansionBlockCategory;
  tier: 0 | 1 | 2 | 3 | 4 | 5;
  hardnessHp: number;
  requiredToolClass: ToolClass;
  acousticMiningDb: number;
  acousticLossDb: number; // sound dampening through 0.5m voxel
  thermalInsulation: number; // 0..1
  combustibility: number; // 0..1
  moisturePermeability: number; // 0..1
  climbable?: boolean;
  walkable?: boolean;
  isDoor1x1x4?: boolean;
  isTrap?: boolean;
  trapBleedChance?: number;
  trapCrippleChance?: number;
  trapAlarmDb?: number;
  isWindowSlit?: boolean;
  blocksFootTraffic?: boolean;
  passesHeatAndSight?: boolean;
  doorBraceMultiplier?: number;
  isRainCollector?: boolean;
  requiresBoiling?: boolean;
  isConcealedCache?: boolean;
  emitsSmokeWhenLit?: boolean;
  stationRole?:
    | 'carpentry'
    | 'forge'
    | 'anvil'
    | 'reloading'
    | 'chemistry'
    | 'drying_rack'
    | 'salting_cask'
    | 'composter'
    | 'battery_bank'
    | 'junction_box'
    | 'floodlight'
    | 'cairn'
    | 'stove'
    | 'chimney';
  upgradeFromId?: string;
  upgradeCost?: ReadonlyArray<{ itemId: string; count: number }>;
  breakDrops: readonly ItemDropEntry[];
  textureSpec: ProceduralTextureSpec;
  description: string;
}

export interface SpoilageModel {
  freshHours: number;
  agingHours: number;
  saltExtendedMult: number;
  tempScalePer10C: number;
}

export interface FunctionalItemEffect {
  hp?: number;
  calories?: number;
  hydration?: number;
  warmthC?: number;
  stopBleedSeverity?: 1 | 2 | 3;
  infectionDelta?: number; // negative reduces infection
  infectionRisk?: number; // 0..1 chance to introduce infection
  stabilizeFracture?: boolean;
  cureFoodPoisoning?: boolean;
  radBufferMsv?: number;
  radDeltaMsv?: number;
  painReliefSec?: number;
  staminaBoostSec?: number;
  crashPenaltySec?: number;
  edgeRestorePct?: number;
  jamClear?: boolean;
  conditionRestorePct?: number;
  fuelMinutes?: number;
  filterMinutes?: number;
  yieldsEmptyItemId?: string;
}

export interface ExpansionArmorStats {
  layer: 'undersuit' | 'clothing' | 'outer_armor' | 'helmet' | 'facewear' | 'gloves' | 'boots' | 'rig' | 'backpack';
  armorClass: 0 | 1 | 2 | 3 | 4 | 5 | 6;
  zoneCoverage: readonly BodyZoneId[];
  punctureResist: number; // 0..1
  bluntMitigation: number; // 0..1
  radProtection: number; // 0..0.98
  infectionResist: number; // 0..1
  cloWarmth: number;
  waterproof: boolean;
  noisePenaltyDb: number;
  stealthSightMult: number; // <1 reduces AI detection
  storageSlots?: number;
  staminaDrainMult?: number;
  fovNarrowDeg?: number;
  requiresFilter?: boolean;
  stompDamageBonus?: number;
}

export interface ExpansionMeleeStats {
  reachM: number;
  swingArcDeg: number;
  lightDamage: number;
  heavyDamage: number;
  lightStamina: number;
  heavyStamina: number;
  woundProfile: WoundProfile;
  noiseDb: number;
  maxDurability: number;
  toolClass: ToolClass;
  windowSlatThrust: boolean;
  blocksLungers?: boolean;
  skinningSpeedMult?: number;
  skinningYieldBonus?: number;
  cratePryQuiet?: boolean;
  crippleChance?: number;
  armorBreakPct?: number;
  maxTargets?: number;
}

export interface ExpansionFirearmStats {
  caliber: '22lr' | '9mm' | '357mag' | '12ga' | '3030' | '308' | '762x39' | '556' | 'black_powder';
  magCapacity: number;
  fireMode: 'single' | 'bolt' | 'pump' | 'lever' | 'semi' | 'auto';
  reloadSec: number;
  muzzleVelocityMs: number;
  loudnessDb: number;
  baseJamChance: number; // 0..1 when dirty/scrap ammo
  recoilKick: number;
  adsSway: number;
  ejectsBrassItemId?: string;
  supportedAmmoIds: readonly string[];
  supportedAttachmentIds: readonly string[];
  neverJams?: boolean;
  smokeCloudHeavy?: boolean;
}

export interface ExpansionAmmoStats {
  caliber: ExpansionFirearmStats['caliber'];
  variant: 'subsonic' | 'fmj_lead' | 'hollow_point' | 'armor_piercing' | 'buckshot' | 'slug' | 'flare';
  damageMult: number;
  velocityMult: number;
  noiseMult: number;
  armorPenClass: 0 | 1 | 2 | 3 | 4 | 5 | 6;
  bleedMult: number;
  ignitesFire?: boolean;
  doorBreachMult?: number;
  knockbackMult?: number;
}

export interface ExpansionAttachmentStats {
  slot: 'muzzle' | 'optic' | 'grip' | 'mag' | 'light';
  noiseMult?: number;
  durabilityShots?: number;
  magnification?: number;
  swayMult?: number;
  recoilMult?: number;
  magBonusRounds?: number;
  batteryDrainPerMin?: number;
  lightRangeM?: number;
}

export interface ExpansionItemDef {
  id: string;
  name: string;
  shortTag: string;
  category: ExpansionItemCategory;
  stackSize: number;
  weightKg: number;
  description: string;
  uses: readonly string[]; // 2–4 systemic gameplay links (no dead-end items!)
  sources: readonly string[]; // loot / harvest / craft source tags
  dismantleYield: readonly ItemDropEntry[];
  iconSpec: PixelIconSpec;
  textureSpec?: ProceduralTextureSpec;
  craftTier?: 0 | 1 | 2 | 3 | 4 | 5;
  spoilageModel?: SpoilageModel;
  functionalEffect?: FunctionalItemEffect;
  armorStats?: ExpansionArmorStats;
  meleeStats?: ExpansionMeleeStats;
  firearmStats?: ExpansionFirearmStats;
  ammoStats?: ExpansionAmmoStats;
  attachmentStats?: ExpansionAttachmentStats;
}

export interface ModularToolBuild {
  headItemId: string;
  handleItemId: string;
  bindingItemId: string;
}

export interface ItemConditionMeta {
  durability?: number;
  maxDurability?: number;
  edgeSharpness?: number; // 0..1 for blades/axes
  wetness?: number; // 0..1
  freshnessState?: FreshnessState;
  ageHours?: number;
  saltPreserved?: boolean;
  jammed?: boolean;
  chamberedRound?: boolean;
  attachments?: readonly string[];
  filterChargePct?: number; // 0..100 for respirator canisters
}

export interface ExpansionSaveState {
  schemaVersion: 1;
  discoveredExpansionBiomes?: ExpansionBiomeId[];
  activeTraps?: Array<{ x: number; y: number; z: number; blockId: string; armed: boolean }>;
  rainBarrels?: Array<{ x: number; y: number; z: number; fillPct: number; boiled: boolean }>;
  stoveLitStates?: Array<{ x: number; y: number; z: number; lit: boolean; fuelMin: number }>;
  dryingRacks?: Array<{ x: number; y: number; z: number; itemId: string; progressPct: number }>;
  recoveredBrassCount?: number;
}

// ---------------------------------------------------------------------------
// 1. SIX NEW / EXPANDED BIOMES
// ---------------------------------------------------------------------------

export const EXPANSION_BIOME_REGISTRY: Record<ExpansionBiomeId, ExpansionBiomeDef> = {
  scorched_timber_burn: {
    id: 'scorched_timber_burn',
    name: 'Scorched Timber Burn',
    summary: 'Charred lodgepole snags, wind-blown ash crust, rich morel flushes, and open sightlines.',
    terrain: {
      baseElevationM: 12,
      reliefM: 14,
      ridgeFactor: 0.45,
      basinWaterChance: 0.04,
      surfaceBlockId: 'blk_ash_crust_soil',
      subsoilBlockId: 'blk_packed_clay',
      bedrockStrataBlockId: 'blk_coal_seam',
    },
    climate: {
      dayTempC: 21,
      nightTempC: 3,
      windMult: 1.55,
      visibilityMult: 0.78,
      aiSightMult: 1.15,
      gunshotEchoMult: 1.2,
      dehydrationMult: 1.25,
      spoilageRateMult: 1.15,
      woodDryingMult: 1.6,
      forageGrowthMult: 0.75,
      weatherWeights: { clear: 0.35, fog: 0.1, windy: 0.3, rain: 0.05, snow: 0.0, ashfall: 0.2 },
    },
    hazards: {
      baselineRadMsvH: 0.01,
      radPocketChance: 0.04,
      toxicPoolChance: 0.0,
      bootWetnessRate: 0.05,
      footstepVisibilityMult: 1.45,
      thinAirStaminaMult: 1.05,
      infectionRiskOnWet: 0.05,
      requiresHazmatUndersuit: false,
    },
    flora: ['charred_snag', 'fireweed', 'ash_morel', 'dried_fern'],
    exclusiveChains: ['charred_snag -> charcoal + pitchwood -> hot firestarter & black powder'],
    oreWeights: { coal_seam: 0.45, deep_iron_vein: 0.3, sulfur_saltpeter_crust: 0.25 },
    wildlifeSpawns: ['wolf_pack', 'elk_lone', 'ravens', 'boar'],
    infectedArchetypes: ['scorched_sprinter', 'ash_shambler', 'fire_crew_heavy'],
    landmarkTags: ['lookout_burn_scar', 'fallen_smokejumper_crate', 'charred_cabin'],
  },
  alkali_salt_flats: {
    id: 'alkali_salt_flats',
    name: 'Alkali Salt Flats & Badlands',
    summary: 'Sun-baked salt crust, gypsum ledges, limestone seams, brutal day/night swings, and rusted rail spurs.',
    terrain: {
      baseElevationM: 4,
      reliefM: 18,
      ridgeFactor: 0.62,
      basinWaterChance: 0.02,
      surfaceBlockId: 'blk_gypsum_salt',
      subsoilBlockId: 'blk_limestone_outcrop',
      bedrockStrataBlockId: 'blk_sulfur_saltpeter_crust',
    },
    climate: {
      dayTempC: 32,
      nightTempC: -2,
      windMult: 1.35,
      visibilityMult: 1.05,
      aiSightMult: 1.25,
      gunshotEchoMult: 1.3,
      dehydrationMult: 1.65,
      spoilageRateMult: 1.4,
      woodDryingMult: 2.0,
      forageGrowthMult: 0.35,
      weatherWeights: { clear: 0.55, fog: 0.05, windy: 0.3, rain: 0.03, snow: 0.02, ashfall: 0.05 },
    },
    hazards: {
      baselineRadMsvH: 0,
      radPocketChance: 0.02,
      toxicPoolChance: 0.08,
      bootWetnessRate: 0.02,
      footstepVisibilityMult: 1.35,
      thinAirStaminaMult: 1.0,
      infectionRiskOnWet: 0.02,
      requiresHazmatUndersuit: false,
    },
    flora: ['saltbush', 'dry_sage', 'prickly_scrub'],
    exclusiveChains: ['rock_salt -> preserves Smoked Jerky', 'limestone -> blade sharpening & tanner lime'],
    oreWeights: { gypsum_salt: 0.42, limestone_outcrop: 0.38, sulfur_saltpeter_crust: 0.2 },
    wildlifeSpawns: ['rabbit', 'coyote', 'bighorn', 'vulture'],
    infectedArchetypes: ['desiccated_runner', 'raider_scout', 'rail_worker'],
    landmarkTags: ['rusted_freight_car', 'abandoned_rail_spur', 'salt_derrick'],
  },
  peat_bog_mire: {
    id: 'peat_bog_mire',
    name: 'Peat Bog & Mire Marsh',
    summary: 'Waterlogged basins, bog iron nodules, dense cattails, antiseptic sphagnum moss, and thick morning fog.',
    terrain: {
      baseElevationM: 1,
      reliefM: 4,
      ridgeFactor: 0.12,
      basinWaterChance: 0.55,
      surfaceBlockId: 'blk_peat_mud',
      subsoilBlockId: 'blk_packed_clay',
      bedrockStrataBlockId: 'blk_bog_iron_ore',
    },
    climate: {
      dayTempC: 15,
      nightTempC: 5,
      windMult: 0.65,
      visibilityMult: 0.52,
      aiSightMult: 0.62,
      gunshotEchoMult: 0.78,
      dehydrationMult: 0.8,
      spoilageRateMult: 1.25,
      woodDryingMult: 0.38,
      forageGrowthMult: 1.5,
      weatherWeights: { clear: 0.18, fog: 0.46, windy: 0.08, rain: 0.26, snow: 0.0, ashfall: 0.02 },
    },
    hazards: {
      baselineRadMsvH: 0,
      radPocketChance: 0.0,
      toxicPoolChance: 0.12,
      bootWetnessRate: 0.75,
      footstepVisibilityMult: 0.7,
      thinAirStaminaMult: 1.12,
      infectionRiskOnWet: 0.28,
      requiresHazmatUndersuit: false,
    },
    flora: ['cattail', 'sphagnum_moss', 'marsh_willow', 'bog_cranberry'],
    exclusiveChains: ['bog_iron -> smeltable iron ingots', 'sphagnum_moss -> antiseptic poultice & salve'],
    oreWeights: { bog_iron_ore: 0.75, limestone_outcrop: 0.15, coal_seam: 0.1 },
    wildlifeSpawns: ['fish', 'duck_fowl', 'boar', 'deer'],
    infectedArchetypes: ['mire_walker', 'mud_crawler', 'trapper_infected'],
    landmarkTags: ['sunken_boardwalk', 'peat_ditch_camp', 'drowned_skiff'],
  },
  alpine_talus_ridge: {
    id: 'alpine_talus_ridge',
    name: 'High Alpine Talus & Shale Ridge',
    summary: 'Steep terraced shale ledges, rich mineral seams, stunted bristlecone pine, thin air, and sudden snow squalls.',
    terrain: {
      baseElevationM: 28,
      reliefM: 26,
      ridgeFactor: 0.9,
      basinWaterChance: 0.03,
      surfaceBlockId: 'blk_stacked_fieldstone',
      subsoilBlockId: 'blk_deep_iron_vein',
      bedrockStrataBlockId: 'blk_lead_galena_seam',
    },
    climate: {
      dayTempC: 7,
      nightTempC: -9,
      windMult: 1.85,
      visibilityMult: 0.68,
      aiSightMult: 0.95,
      gunshotEchoMult: 1.4,
      dehydrationMult: 1.05,
      spoilageRateMult: 0.45,
      woodDryingMult: 0.85,
      forageGrowthMult: 0.4,
      weatherWeights: { clear: 0.28, fog: 0.16, windy: 0.28, rain: 0.04, snow: 0.24, ashfall: 0.0 },
    },
    hazards: {
      baselineRadMsvH: 0,
      radPocketChance: 0.0,
      toxicPoolChance: 0.0,
      bootWetnessRate: 0.22,
      footstepVisibilityMult: 0.95,
      thinAirStaminaMult: 1.32,
      infectionRiskOnWet: 0.04,
      requiresHazmatUndersuit: false,
    },
    flora: ['bristlecone_pine', 'alpine_lichen', 'mountain_yarrow'],
    exclusiveChains: ['quartz/lead/iron seams -> optics, heavy plates & rifle projectiles'],
    oreWeights: { deep_iron_vein: 0.35, coal_seam: 0.25, lead_galena_seam: 0.25, limestone_outcrop: 0.15 },
    wildlifeSpawns: ['bighorn', 'elk', 'mountain_lion', 'hawk'],
    infectedArchetypes: ['frost_stalker', 'climber_infected', 'survey_crew'],
    landmarkTags: ['relay_tower_perch', 'avalanche_supply_cache', 'stone_cairn_pass'],
  },
  ashfall_exclusion_zone: {
    id: 'ashfall_exclusion_zone',
    name: 'Ashfall Exclusion Zone',
    summary: 'Irradiated amber basin, glassed pines, highway craters, high-tier military/lab crates, and lethal rad pockets.',
    terrain: {
      baseElevationM: 8,
      reliefM: 12,
      ridgeFactor: 0.48,
      basinWaterChance: 0.08,
      surfaceBlockId: 'blk_ash_crust_soil',
      subsoilBlockId: 'blk_cracked_concrete_rebar',
      bedrockStrataBlockId: 'blk_lead_galena_seam',
    },
    climate: {
      dayTempC: 17,
      nightTempC: 1,
      windMult: 1.4,
      visibilityMult: 0.56,
      aiSightMult: 0.76,
      gunshotEchoMult: 1.15,
      dehydrationMult: 1.35,
      spoilageRateMult: 0.85,
      woodDryingMult: 1.2,
      forageGrowthMult: 0.15,
      weatherWeights: { clear: 0.12, fog: 0.2, windy: 0.25, rain: 0.08, snow: 0.0, ashfall: 0.35 },
    },
    hazards: {
      baselineRadMsvH: 0.45,
      radPocketChance: 0.65,
      toxicPoolChance: 0.22,
      bootWetnessRate: 0.12,
      footstepVisibilityMult: 1.1,
      thinAirStaminaMult: 1.15,
      infectionRiskOnWet: 0.18,
      requiresHazmatUndersuit: true,
    },
    flora: ['glassed_pine', 'blighted_scrub'],
    exclusiveChains: ['hazmat_undersuit + filter_canister -> safe high-tier lab/military crate raids'],
    oreWeights: { lead_galena_seam: 0.4, cracked_concrete_rebar: 0.35, sulfur_saltpeter_crust: 0.25 },
    wildlifeSpawns: ['crow', 'blighted_hound'],
    infectedArchetypes: ['rad_ghoul', 'containment_heavy', 'lab_hazmat_infected'],
    landmarkTags: ['cratered_highway', 'decon_checkpoint', 'basin_lab_bunker'],
  },
  flooded_quarry_flats: {
    id: 'flooded_quarry_flats',
    name: 'Flooded Quarry & Industrial Silt Flats',
    summary: 'Terraced concrete cuts, chemical runoff pools, rebar rubble, copper conduits, and armored raider squads.',
    terrain: {
      baseElevationM: 2,
      reliefM: 16,
      ridgeFactor: 0.74,
      basinWaterChance: 0.42,
      surfaceBlockId: 'blk_cracked_concrete_rebar',
      subsoilBlockId: 'blk_packed_clay',
      bedrockStrataBlockId: 'blk_copper_wire_conduit',
    },
    climate: {
      dayTempC: 19,
      nightTempC: 6,
      windMult: 1.1,
      visibilityMult: 0.82,
      aiSightMult: 1.0,
      gunshotEchoMult: 1.38,
      dehydrationMult: 1.15,
      spoilageRateMult: 1.1,
      woodDryingMult: 0.9,
      forageGrowthMult: 0.25,
      weatherWeights: { clear: 0.38, fog: 0.24, windy: 0.16, rain: 0.18, snow: 0.0, ashfall: 0.04 },
    },
    hazards: {
      baselineRadMsvH: 0.04,
      radPocketChance: 0.12,
      toxicPoolChance: 0.42,
      bootWetnessRate: 0.38,
      footstepVisibilityMult: 1.25,
      thinAirStaminaMult: 1.0,
      infectionRiskOnWet: 0.22,
      requiresHazmatUndersuit: false,
    },
    flora: ['rust_reed', 'crack_weed'],
    exclusiveChains: ['cracked_concrete_rebar -> stone + rebar', 'copper_conduit -> wiring & batteries'],
    oreWeights: { cracked_concrete_rebar: 0.42, copper_wire_conduit: 0.32, deep_iron_vein: 0.16, coal_seam: 0.1 },
    wildlifeSpawns: ['rat_pack', 'crows'],
    infectedArchetypes: ['quarry_brute', 'welder_heavy', 'raider_armored_squad'],
    landmarkTags: ['crusher_pit', 'sunken_excavator', 'chemical_runoff_basin'],
  },
};

// ---------------------------------------------------------------------------
// 2. MULTI-TIER 0.5m³ BLOCK, DEFENSE, UTILITY, STATION & ORE REGISTRY
// ---------------------------------------------------------------------------

export const EXPANSION_BLOCK_REGISTRY: Record<string, ExpansionBlockDef> = {
  // Surface strata referenced by biomes
  blk_ash_crust_soil: {
    id: 'blk_ash_crust_soil',
    name: 'Ash-Crusted Soil',
    category: 'ore_strata',
    tier: 0,
    hardnessHp: 32,
    requiredToolClass: 'shovel',
    acousticMiningDb: 38,
    acousticLossDb: 6,
    thermalInsulation: 0.3,
    combustibility: 0.05,
    moisturePermeability: 0.65,
    breakDrops: [
      { itemId: 'item_charcoal', min: 1, max: 2, chance: 0.45 },
      { itemId: 'item_river_stone', min: 1, max: 1, chance: 0.3 },
    ],
    textureSpec: { pattern: 'ash_crust', baseHex: '#4f4c49', accentHex: '#2f2d2b', detailHex: '#7d7770', seed: 101 },
    description: 'Fine gray ash baked over basin soil; kicks up visible dust when sprinted across.',
  },
  blk_peat_mud: {
    id: 'blk_peat_mud',
    name: 'Waterlogged Peat Mud',
    category: 'ore_strata',
    tier: 0,
    hardnessHp: 28,
    requiredToolClass: 'shovel',
    acousticMiningDb: 32,
    acousticLossDb: 8,
    thermalInsulation: 0.45,
    combustibility: 0.22,
    moisturePermeability: 0.92,
    breakDrops: [
      { itemId: 'item_thatch_fiber', min: 1, max: 2, chance: 0.55 },
      { itemId: 'item_bog_iron_nugget', min: 1, max: 1, chance: 0.2 },
    ],
    textureSpec: { pattern: 'peat_mud', baseHex: '#3c342a', accentHex: '#252019', detailHex: '#4e4835', seed: 102 },
    description: 'Saturated organic mire that chills boots and speeds rot unless waterproofed.',
  },

  // Frame & Scaffolding Blocks
  blk_wood_lattice_frame: {
    id: 'blk_wood_lattice_frame',
    name: 'Wood Lattice Frame',
    category: 'frame_scaffold',
    tier: 0,
    hardnessHp: 45,
    requiredToolClass: 'axe',
    acousticMiningDb: 46,
    acousticLossDb: 2,
    thermalInsulation: 0.08,
    combustibility: 0.85,
    moisturePermeability: 0.9,
    climbable: true,
    walkable: true,
    passesHeatAndSight: true,
    breakDrops: [{ itemId: 'item_green_stick', min: 2, max: 3 }],
    textureSpec: { pattern: 'lattice_wood', baseHex: '#8d6c49', accentHex: '#59422b', detailHex: '#b28e64', seed: 201, cutout: true },
    description: 'Lightweight climbable scaffolding frame; upgrades directly into pine plank or stud walls.',
  },
  blk_rebar_mesh_frame: {
    id: 'blk_rebar_mesh_frame',
    name: 'Rebar Mesh Frame',
    category: 'frame_scaffold',
    tier: 2,
    hardnessHp: 140,
    requiredToolClass: 'pickaxe',
    acousticMiningDb: 68,
    acousticLossDb: 3,
    thermalInsulation: 0.04,
    combustibility: 0.0,
    moisturePermeability: 1.0,
    climbable: true,
    walkable: true,
    passesHeatAndSight: true,
    upgradeFromId: 'blk_wood_lattice_frame',
    upgradeCost: [{ itemId: 'item_scrap_steel', count: 2 }, { itemId: 'item_nails', count: 4 }],
    breakDrops: [{ itemId: 'item_scrap_steel', min: 1, max: 2 }],
    textureSpec: { pattern: 'rebar_mesh', baseHex: '#63534b', accentHex: '#3c302b', detailHex: '#8c6958', seed: 202, cutout: true },
    description: 'Welded reinforcing cage; pour concrete into it to create Tier 3 bunker walls.',
  },
  blk_scrap_scaffold: {
    id: 'blk_scrap_scaffold',
    name: 'Scrap Scaffold',
    category: 'frame_scaffold',
    tier: 1,
    hardnessHp: 85,
    requiredToolClass: 'wrench',
    acousticMiningDb: 58,
    acousticLossDb: 2,
    thermalInsulation: 0.05,
    combustibility: 0.05,
    moisturePermeability: 0.95,
    climbable: true,
    walkable: true,
    passesHeatAndSight: true,
    breakDrops: [{ itemId: 'item_scrap_steel', min: 1, max: 1 }, { itemId: 'item_bolts', min: 1, max: 2 }],
    textureSpec: { pattern: 'scrap_scaffold', baseHex: '#5b646b', accentHex: '#353c40', detailHex: '#8f694e', seed: 203, cutout: true },
    description: 'Fast bolted service gantry for fortifying upper stories and shooting decks.',
  },

  // Tier 0 Primitive
  blk_mudbrick_adobe: {
    id: 'blk_mudbrick_adobe',
    name: 'Mudbrick / Adobe Block',
    category: 'tier0_primitive',
    tier: 0,
    hardnessHp: 90,
    requiredToolClass: 'pickaxe',
    acousticMiningDb: 48,
    acousticLossDb: 11,
    thermalInsulation: 0.62,
    combustibility: 0.0,
    moisturePermeability: 0.48,
    breakDrops: [{ itemId: 'item_thatch_fiber', min: 1, max: 2 }, { itemId: 'item_river_stone', min: 1, max: 1 }],
    textureSpec: { pattern: 'adobe_brick', baseHex: '#9c7d5c', accentHex: '#6b533b', detailHex: '#bda17f', seed: 210 },
    description: 'Sun-dried clay and fiber masonry; cheap thermal mass that slows cold snaps.',
  },
  blk_packed_clay: {
    id: 'blk_packed_clay',
    name: 'Packed Clay Block',
    category: 'tier0_primitive',
    tier: 0,
    hardnessHp: 75,
    requiredToolClass: 'shovel',
    acousticMiningDb: 40,
    acousticLossDb: 10,
    thermalInsulation: 0.55,
    combustibility: 0.0,
    moisturePermeability: 0.25,
    breakDrops: [{ itemId: 'item_river_stone', min: 1, max: 1 }],
    textureSpec: { pattern: 'packed_clay', baseHex: '#7d5f47', accentHex: '#563e2c', detailHex: '#9e7c5f', seed: 211 },
    description: 'Dense tamped earth liner for cellars, adobe kilns, and primitive foundations.',
  },
  blk_wattle_daub: {
    id: 'blk_wattle_daub',
    name: 'Wattle-and-Daub Wall',
    category: 'tier0_primitive',
    tier: 0,
    hardnessHp: 80,
    requiredToolClass: 'axe',
    acousticMiningDb: 44,
    acousticLossDb: 9,
    thermalInsulation: 0.58,
    combustibility: 0.35,
    moisturePermeability: 0.4,
    upgradeFromId: 'blk_wood_lattice_frame',
    upgradeCost: [{ itemId: 'item_thatch_fiber', count: 3 }, { itemId: 'item_green_stick', count: 2 }],
    breakDrops: [{ itemId: 'item_thatch_fiber', min: 1, max: 2 }, { itemId: 'item_green_stick', min: 1, max: 2 }],
    textureSpec: { pattern: 'wattle_daub', baseHex: '#8d7a5e', accentHex: '#5d4d38', detailHex: '#b39e7a', seed: 212 },
    description: 'Woven twig lattice daubed with mud and thatch for fast shelter enclosure.',
  },
  blk_stacked_fieldstone: {
    id: 'blk_stacked_fieldstone',
    name: 'Stacked Fieldstone',
    category: 'tier0_primitive',
    tier: 0,
    hardnessHp: 135,
    requiredToolClass: 'pickaxe',
    acousticMiningDb: 62,
    acousticLossDb: 13,
    thermalInsulation: 0.5,
    combustibility: 0.0,
    moisturePermeability: 0.35,
    breakDrops: [{ itemId: 'item_river_stone', min: 2, max: 3 }],
    textureSpec: { pattern: 'fieldstone', baseHex: '#737675', accentHex: '#464948', detailHex: '#9c9e99', seed: 213 },
    description: 'Dry-stacked basin rock; fireproof and solid against early infected surges.',
  },
  blk_log_palisade: {
    id: 'blk_log_palisade',
    name: 'Log Palisade Wall',
    category: 'tier0_primitive',
    tier: 0,
    hardnessHp: 120,
    requiredToolClass: 'axe',
    acousticMiningDb: 54,
    acousticLossDb: 10,
    thermalInsulation: 0.6,
    combustibility: 0.72,
    moisturePermeability: 0.3,
    breakDrops: [{ itemId: 'item_seasoned_pine', min: 1, max: 2 }],
    textureSpec: { pattern: 'log_palisade', baseHex: '#6c4d34', accentHex: '#422d1c', detailHex: '#8e6b4c', seed: 214 },
    description: 'Sharpened vertical timber posts forming an affordable perimeter barricade.',
  },

  // Tier 1 Carpentry
  blk_rough_pine_plank: {
    id: 'blk_rough_pine_plank',
    name: 'Rough Pine Plank Wall',
    category: 'tier1_carpentry',
    tier: 1,
    hardnessHp: 115,
    requiredToolClass: 'axe',
    acousticMiningDb: 52,
    acousticLossDb: 9,
    thermalInsulation: 0.64,
    combustibility: 0.8,
    moisturePermeability: 0.28,
    upgradeFromId: 'blk_wood_lattice_frame',
    upgradeCost: [{ itemId: 'item_seasoned_pine', count: 2 }, { itemId: 'item_nails', count: 2 }],
    breakDrops: [{ itemId: 'item_seasoned_pine', min: 1, max: 2 }, { itemId: 'item_nails', min: 1, max: 1, chance: 0.6 }],
    textureSpec: { pattern: 'pine_plank', baseHex: '#946e47', accentHex: '#5c4128', detailHex: '#b88f62', seed: 220 },
    description: 'Milled horizontal pine siding with snug joints and reliable warmth.',
  },
  blk_reinforced_stud_wall: {
    id: 'blk_reinforced_stud_wall',
    name: 'Reinforced Stud Wall',
    category: 'tier1_carpentry',
    tier: 1,
    hardnessHp: 165,
    requiredToolClass: 'axe',
    acousticMiningDb: 56,
    acousticLossDb: 12,
    thermalInsulation: 0.72,
    combustibility: 0.62,
    moisturePermeability: 0.22,
    upgradeFromId: 'blk_rough_pine_plank',
    upgradeCost: [{ itemId: 'item_seasoned_pine', count: 2 }, { itemId: 'item_nails', count: 4 }],
    breakDrops: [{ itemId: 'item_seasoned_pine', min: 2, max: 3 }, { itemId: 'item_nails', min: 1, max: 3 }],
    textureSpec: { pattern: 'stud_wall', baseHex: '#846442', accentHex: '#4f3a25', detailHex: '#a38764', seed: 221 },
    description: 'Cross-braced timber framing nailed tight against ramming infected.',
  },
  blk_plywood_shutter: {
    id: 'blk_plywood_shutter',
    name: 'Plywood Window Shutter',
    category: 'tier1_carpentry',
    tier: 1,
    hardnessHp: 85,
    requiredToolClass: 'crowbar',
    acousticMiningDb: 50,
    acousticLossDb: 8,
    thermalInsulation: 0.45,
    combustibility: 0.85,
    moisturePermeability: 0.35,
    breakDrops: [{ itemId: 'item_seasoned_pine', min: 1, max: 1 }, { itemId: 'item_nails', min: 1, max: 2 }],
    textureSpec: { pattern: 'plywood', baseHex: '#b3956e', accentHex: '#806546', detailHex: '#cfb38c', seed: 222 },
    description: 'Quick board-up panel blocking line of sight into ground-floor rooms.',
  },
  blk_cedar_shingle_roof: {
    id: 'blk_cedar_shingle_roof',
    name: 'Cedar Shingle Roof',
    category: 'tier1_carpentry',
    tier: 1,
    hardnessHp: 110,
    requiredToolClass: 'axe',
    acousticMiningDb: 50,
    acousticLossDb: 10,
    thermalInsulation: 0.78,
    combustibility: 0.68,
    moisturePermeability: 0.04,
    breakDrops: [{ itemId: 'item_seasoned_pine', min: 1, max: 2 }],
    textureSpec: { pattern: 'cedar_shingle', baseHex: '#634836', accentHex: '#3a291e', detailHex: '#8a664d', seed: 223 },
    description: 'Overlapping rain-shedding roof shakes that keep indoor fires and beds dry.',
  },

  // Tier 2 Masonry & Scrap
  blk_corrugated_tin: {
    id: 'blk_corrugated_tin',
    name: 'Corrugated Tin Sheeting',
    category: 'tier2_masonry_scrap',
    tier: 2,
    hardnessHp: 195,
    requiredToolClass: 'wrench',
    acousticMiningDb: 74,
    acousticLossDb: 11,
    thermalInsulation: 0.25,
    combustibility: 0.0,
    moisturePermeability: 0.02,
    breakDrops: [{ itemId: 'item_scrap_steel', min: 1, max: 2 }, { itemId: 'item_bolts', min: 1, max: 2 }],
    textureSpec: { pattern: 'corrugated_tin', baseHex: '#737d84', accentHex: '#434b52', detailHex: '#9c785f', seed: 230 },
    description: 'Weatherproof ribbed metal cladding; loud when struck or shot.',
  },
  blk_riveted_scrap_plate: {
    id: 'blk_riveted_scrap_plate',
    name: 'Riveted Scrap Plate',
    category: 'tier2_masonry_scrap',
    tier: 2,
    hardnessHp: 280,
    requiredToolClass: 'pickaxe',
    acousticMiningDb: 78,
    acousticLossDb: 16,
    thermalInsulation: 0.22,
    combustibility: 0.0,
    moisturePermeability: 0.0,
    upgradeFromId: 'blk_corrugated_tin',
    upgradeCost: [{ itemId: 'item_scrap_steel', count: 3 }, { itemId: 'item_bolts', count: 4 }],
    breakDrops: [{ itemId: 'item_scrap_steel', min: 2, max: 3 }, { itemId: 'item_bolts', min: 1, max: 2 }],
    textureSpec: { pattern: 'riveted_plate', baseHex: '#5c6266', accentHex: '#33383b', detailHex: '#8d6447', seed: 231 },
    description: 'Overlapped salvaged sheet armor welded and riveted over timber frames.',
  },
  blk_cinderblock: {
    id: 'blk_cinderblock',
    name: 'Cinderblock Wall',
    category: 'tier2_masonry_scrap',
    tier: 2,
    hardnessHp: 260,
    requiredToolClass: 'pickaxe',
    acousticMiningDb: 68,
    acousticLossDb: 18,
    thermalInsulation: 0.66,
    combustibility: 0.0,
    moisturePermeability: 0.14,
    breakDrops: [{ itemId: 'item_river_stone', min: 2, max: 3 }],
    textureSpec: { pattern: 'cinderblock', baseHex: '#828584', accentHex: '#525554', detailHex: '#a3a6a4', seed: 232 },
    description: 'Hollow concrete masonry blocks offering reliable fireproof cover.',
  },
  blk_mortared_fieldstone: {
    id: 'blk_mortared_fieldstone',
    name: 'Mortared Fieldstone',
    category: 'tier2_masonry_scrap',
    tier: 2,
    hardnessHp: 300,
    requiredToolClass: 'pickaxe',
    acousticMiningDb: 70,
    acousticLossDb: 20,
    thermalInsulation: 0.72,
    combustibility: 0.0,
    moisturePermeability: 0.06,
    upgradeFromId: 'blk_stacked_fieldstone',
    upgradeCost: [{ itemId: 'item_limestone_shard', count: 2 }, { itemId: 'item_river_stone', count: 1 }],
    breakDrops: [{ itemId: 'item_river_stone', min: 2, max: 4 }],
    textureSpec: { pattern: 'fieldstone', baseHex: '#7d7f7a', accentHex: '#4f514d', detailHex: '#c2bdb0', seed: 233 },
    description: 'Lime-mortared stone wall capable of weathering heavy rifle bursts.',
  },
  blk_brick_bond_wall: {
    id: 'blk_brick_bond_wall',
    name: 'Brick Bond Wall',
    category: 'tier2_masonry_scrap',
    tier: 2,
    hardnessHp: 285,
    requiredToolClass: 'pickaxe',
    acousticMiningDb: 66,
    acousticLossDb: 19,
    thermalInsulation: 0.7,
    combustibility: 0.0,
    moisturePermeability: 0.08,
    breakDrops: [{ itemId: 'item_river_stone', min: 2, max: 3 }],
    textureSpec: { pattern: 'brick_bond', baseHex: '#8b4d3e', accentHex: '#572f25', detailHex: '#b3aa9c', seed: 234 },
    description: 'Kiln-fired clay bricks laid in running bond for high acoustic dampening.',
  },
  blk_composite_insulated_wall: {
    id: 'blk_composite_insulated_wall',
    name: 'Composite Insulated Wall',
    category: 'tier2_masonry_scrap',
    tier: 2,
    hardnessHp: 330,
    requiredToolClass: 'pickaxe',
    acousticMiningDb: 58,
    acousticLossDb: 28,
    thermalInsulation: 0.94,
    combustibility: 0.08,
    moisturePermeability: 0.02,
    upgradeFromId: 'blk_reinforced_stud_wall',
    upgradeCost: [{ itemId: 'item_river_stone', count: 2 }, { itemId: 'item_scrap_steel', count: 2 }],
    breakDrops: [{ itemId: 'item_seasoned_pine', min: 1, max: 2 }, { itemId: 'item_scrap_steel', min: 1, max: 2 }],
    textureSpec: { pattern: 'composite_insul', baseHex: '#6c685e', accentHex: '#3e3b35', detailHex: '#9c8364', seed: 235 },
    description: 'Double-skin wood/earth/tin acoustic barrier that drastically mutes indoor crafting & gunfire.',
  },

  // Tier 3 Fortified Industrial
  blk_rebar_poured_concrete: {
    id: 'blk_rebar_poured_concrete',
    name: 'Rebar-Poured Concrete',
    category: 'tier3_fortified',
    tier: 3,
    hardnessHp: 560,
    requiredToolClass: 'pickaxe',
    acousticMiningDb: 82,
    acousticLossDb: 30,
    thermalInsulation: 0.8,
    combustibility: 0.0,
    moisturePermeability: 0.0,
    upgradeFromId: 'blk_rebar_mesh_frame',
    upgradeCost: [{ itemId: 'item_river_stone', count: 4 }, { itemId: 'item_limestone_shard', count: 2 }],
    breakDrops: [{ itemId: 'item_river_stone', min: 2, max: 4 }, { itemId: 'item_scrap_steel', min: 1, max: 2 }],
    textureSpec: { pattern: 'rebar_concrete', baseHex: '#848682', accentHex: '#525450', detailHex: '#a5a7a0', seed: 240 },
    description: 'Steel-reinforced bunker concrete resisting high-velocity rounds and heavy breachers.',
  },
  blk_welded_steel_plate: {
    id: 'blk_welded_steel_plate',
    name: 'Welded Steel Plate Wall',
    category: 'tier3_fortified',
    tier: 3,
    hardnessHp: 720,
    requiredToolClass: 'pickaxe',
    acousticMiningDb: 88,
    acousticLossDb: 32,
    thermalInsulation: 0.35,
    combustibility: 0.0,
    moisturePermeability: 0.0,
    upgradeFromId: 'blk_riveted_scrap_plate',
    upgradeCost: [{ itemId: 'item_iron_ingot', count: 3 }, { itemId: 'item_scrap_steel', count: 2 }],
    breakDrops: [{ itemId: 'item_scrap_steel', min: 3, max: 4 }, { itemId: 'item_iron_ingot', min: 1, max: 1, chance: 0.6 }],
    textureSpec: { pattern: 'welded_steel', baseHex: '#4f5860', accentHex: '#2b3136', detailHex: '#7d8a94', seed: 241 },
    description: 'Quarter-inch welded armor bulkheads built for vault rooms and choke points.',
  },
  blk_ballistic_sandbag: {
    id: 'blk_ballistic_sandbag',
    name: 'Ballistic Sandbag Wall',
    category: 'tier3_fortified',
    tier: 3,
    hardnessHp: 390,
    requiredToolClass: 'shovel',
    acousticMiningDb: 36,
    acousticLossDb: 26,
    thermalInsulation: 0.72,
    combustibility: 0.04,
    moisturePermeability: 0.3,
    breakDrops: [{ itemId: 'item_thatch_fiber', min: 2, max: 3 }, { itemId: 'item_river_stone', min: 1, max: 2 }],
    textureSpec: { pattern: 'sandbag_wall', baseHex: '#9d8c6a', accentHex: '#685b42', detailHex: '#bcae8e', seed: 242 },
    description: 'Stacked earth-filled burlap bags that absorb bullets silently with zero ricochet.',
  },
  blk_reinforced_blast_door: {
    id: 'blk_reinforced_blast_door',
    name: 'Reinforced Blast Door (1×1×4)',
    category: 'tier3_fortified',
    tier: 3,
    hardnessHp: 900,
    requiredToolClass: 'pickaxe',
    acousticMiningDb: 90,
    acousticLossDb: 34,
    thermalInsulation: 0.82,
    combustibility: 0.0,
    moisturePermeability: 0.0,
    isDoor1x1x4: true,
    breakDrops: [{ itemId: 'item_iron_ingot', min: 2, max: 3 }, { itemId: 'item_scrap_steel', min: 2, max: 3 }, { itemId: 'item_bolts', min: 2, max: 4 }],
    textureSpec: { pattern: 'blast_door', baseHex: '#434a50', accentHex: '#252a2e', detailHex: '#b8823c', seed: 243 },
    description: 'Complete 1×1×4 hinged vault door assembly with heavy deadbolt bar.',
  },

  // Tactical Defense, Traps, Utility & Hazard Blocks
  blk_window_barricade_slats: {
    id: 'blk_window_barricade_slats',
    name: 'Window Barricade Slats',
    category: 'tactical_defense',
    tier: 1,
    hardnessHp: 130,
    requiredToolClass: 'axe',
    acousticMiningDb: 50,
    acousticLossDb: 4,
    thermalInsulation: 0.25,
    combustibility: 0.72,
    moisturePermeability: 0.7,
    isWindowSlit: true,
    blocksFootTraffic: true,
    passesHeatAndSight: true,
    breakDrops: [{ itemId: 'item_seasoned_pine', min: 1, max: 2 }, { itemId: 'item_nails', min: 1, max: 2 }],
    textureSpec: { pattern: 'window_slats', baseHex: '#876643', accentHex: '#4a3520', detailHex: '#b08b63', seed: 250, cutout: true },
    description: '0.5m horizontal slats allowing spear/rifle fire while blocking climbers.',
  },
  blk_firing_slit: {
    id: 'blk_firing_slit',
    name: 'Single-Brick Firing Slit',
    category: 'tactical_defense',
    tier: 2,
    hardnessHp: 240,
    requiredToolClass: 'pickaxe',
    acousticMiningDb: 64,
    acousticLossDb: 12,
    thermalInsulation: 0.4,
    combustibility: 0.0,
    moisturePermeability: 0.5,
    isWindowSlit: true,
    blocksFootTraffic: true,
    passesHeatAndSight: true,
    breakDrops: [{ itemId: 'item_river_stone', min: 2, max: 2 }],
    textureSpec: { pattern: 'firing_slit', baseHex: '#7d7870', accentHex: '#46433f', detailHex: '#1e1f20', seed: 251, cutout: true },
    description: 'Narrow masonry loophole protecting head & torso while covering choke lanes.',
  },
  blk_murder_hole_grate: {
    id: 'blk_murder_hole_grate',
    name: 'Angled Murder-Hole Floor Grate',
    category: 'tactical_defense',
    tier: 2,
    hardnessHp: 260,
    requiredToolClass: 'wrench',
    acousticMiningDb: 66,
    acousticLossDb: 3,
    thermalInsulation: 0.06,
    combustibility: 0.0,
    moisturePermeability: 1.0,
    walkable: true,
    blocksFootTraffic: true,
    passesHeatAndSight: true,
    breakDrops: [{ itemId: 'item_scrap_steel', min: 2, max: 2 }],
    textureSpec: { pattern: 'steel_grate', baseHex: '#4d5357', accentHex: '#25292b', detailHex: '#747d82', seed: 252, cutout: true },
    description: 'Perforated catwalk panel permitting downward pokes, smoke venting, and sightlines.',
  },
  blk_crawler_vent: {
    id: 'blk_crawler_vent',
    name: '0.5m Crawler Vent',
    category: 'tactical_defense',
    tier: 2,
    hardnessHp: 170,
    requiredToolClass: 'crowbar',
    acousticMiningDb: 60,
    acousticLossDb: 6,
    thermalInsulation: 0.12,
    combustibility: 0.0,
    moisturePermeability: 0.85,
    passesHeatAndSight: true,
    breakDrops: [{ itemId: 'item_scrap_steel', min: 1, max: 2 }],
    textureSpec: { pattern: 'steel_grate', baseHex: '#5e6569', accentHex: '#2d3236', detailHex: '#8d969c', seed: 253, cutout: true },
    description: 'Slotted ductwork hatch that vents stove heat and smoke while blocking standing threats.',
  },
  blk_doorframe_brace: {
    id: 'blk_doorframe_brace',
    name: 'Diagonal Log Doorframe Brace',
    category: 'tactical_defense',
    tier: 1,
    hardnessHp: 190,
    requiredToolClass: 'axe',
    acousticMiningDb: 52,
    acousticLossDb: 8,
    thermalInsulation: 0.5,
    combustibility: 0.6,
    moisturePermeability: 0.2,
    doorBraceMultiplier: 2.0,
    breakDrops: [{ itemId: 'item_seasoned_pine', min: 2, max: 2 }, { itemId: 'item_nails', min: 2, max: 2 }],
    textureSpec: { pattern: 'stud_wall', baseHex: '#755336', accentHex: '#3f2b1b', detailHex: '#a17a54', seed: 254 },
    description: 'Doubles adjacent 1×1×4 door breach resistance against heavy rams.',
  },
  blk_punji_spikes: {
    id: 'blk_punji_spikes',
    name: 'Punji Spike Block',
    category: 'tactical_defense',
    tier: 0,
    hardnessHp: 60,
    requiredToolClass: 'axe',
    acousticMiningDb: 42,
    acousticLossDb: 1,
    thermalInsulation: 0.05,
    combustibility: 0.8,
    moisturePermeability: 0.9,
    isTrap: true,
    trapBleedChance: 0.78,
    trapCrippleChance: 0.55,
    breakDrops: [{ itemId: 'item_green_stick', min: 2, max: 4 }],
    textureSpec: { pattern: 'spike_trap', baseHex: '#785a3b', accentHex: '#3d2c1c', detailHex: '#b38f68', seed: 255, cutout: true },
    description: 'Fire-hardened timber stakes that bleed and cripple sprinters into crawlers.',
  },
  blk_barbed_wire_coil: {
    id: 'blk_barbed_wire_coil',
    name: 'Barbed Wire Coil',
    category: 'tactical_defense',
    tier: 2,
    hardnessHp: 110,
    requiredToolClass: 'wire_cutters',
    acousticMiningDb: 54,
    acousticLossDb: 1,
    thermalInsulation: 0.02,
    combustibility: 0.0,
    moisturePermeability: 1.0,
    isTrap: true,
    trapBleedChance: 0.9,
    trapCrippleChance: 0.4,
    trapAlarmDb: 48,
    breakDrops: [{ itemId: 'item_scrap_steel', min: 1, max: 2 }],
    textureSpec: { pattern: 'barbed_wire', baseHex: '#63686b', accentHex: '#2f3233', detailHex: '#946552', seed: 256, cutout: true },
    description: 'Tangled wire snare that shreds limbs, slows rushes, and rattles loudly.',
  },
  blk_broken_glass_sill: {
    id: 'blk_broken_glass_sill',
    name: 'Broken Glass Sill',
    category: 'tactical_defense',
    tier: 0,
    hardnessHp: 25,
    requiredToolClass: 'hand',
    acousticMiningDb: 56,
    acousticLossDb: 0,
    thermalInsulation: 0.02,
    combustibility: 0.0,
    moisturePermeability: 1.0,
    isTrap: true,
    trapBleedChance: 0.65,
    trapCrippleChance: 0.15,
    trapAlarmDb: 58,
    breakDrops: [{ itemId: 'item_empty_glass_bottle', min: 1, max: 1, chance: 0.4 }],
    textureSpec: { pattern: 'broken_glass', baseHex: '#9fb3b5', accentHex: '#506466', detailHex: '#d9ecef', seed: 257, cutout: true },
    description: 'Jagged glass shards along windowsills that crunch loudly and cut intruders.',
  },
  blk_tin_can_tripwire: {
    id: 'blk_tin_can_tripwire',
    name: 'Tin Can Tripwire Alarm',
    category: 'tactical_defense',
    tier: 0,
    hardnessHp: 20,
    requiredToolClass: 'wire_cutters',
    acousticMiningDb: 30,
    acousticLossDb: 0,
    thermalInsulation: 0.0,
    combustibility: 0.1,
    moisturePermeability: 1.0,
    isTrap: true,
    trapAlarmDb: 82,
    passesHeatAndSight: true,
    breakDrops: [{ itemId: 'item_empty_tin_can', min: 1, max: 2 }, { itemId: 'item_rope_cordage', min: 1, max: 1 }],
    textureSpec: { pattern: 'tripwire_can', baseHex: '#969c9e', accentHex: '#4f5457', detailHex: '#b8945e', seed: 258, cutout: true },
    description: 'Spans 0.5–2.0m doorways; clatters sharply when tripped to warn you (and draw nearby threats).',
  },
  blk_rain_runoff_gutter: {
    id: 'blk_rain_runoff_gutter',
    name: 'Sloped Tin Rain Gutter',
    category: 'tactical_defense',
    tier: 1,
    hardnessHp: 75,
    requiredToolClass: 'wrench',
    acousticMiningDb: 48,
    acousticLossDb: 1,
    thermalInsulation: 0.04,
    combustibility: 0.0,
    moisturePermeability: 0.0,
    isRainCollector: true,
    breakDrops: [{ itemId: 'item_scrap_steel', min: 1, max: 1 }],
    textureSpec: { pattern: 'rain_gutter', baseHex: '#7d868c', accentHex: '#494f54', detailHex: '#5a7f96', seed: 259 },
    description: 'Channels roof rainfall into an adjacent collection barrel.',
  },
  blk_rain_collection_barrel: {
    id: 'blk_rain_collection_barrel',
    name: 'Rain Collection Barrel',
    category: 'utility_station',
    tier: 1,
    hardnessHp: 90,
    requiredToolClass: 'axe',
    acousticMiningDb: 46,
    acousticLossDb: 4,
    thermalInsulation: 0.3,
    combustibility: 0.45,
    moisturePermeability: 0.0,
    isRainCollector: true,
    requiresBoiling: true,
    breakDrops: [{ itemId: 'item_seasoned_pine', min: 2, max: 3 }, { itemId: 'item_scrap_steel', min: 1, max: 1 }],
    textureSpec: { pattern: 'log_palisade', baseHex: '#594230', accentHex: '#2f2218', detailHex: '#537388', seed: 260 },
    description: 'Fills passively during rain squalls; boil collected water before drinking.',
  },
  blk_loose_dirt_cache: {
    id: 'blk_loose_dirt_cache',
    name: 'Loose Dirt Cache',
    category: 'tactical_defense',
    tier: 0,
    hardnessHp: 22,
    requiredToolClass: 'shovel',
    acousticMiningDb: 34,
    acousticLossDb: 7,
    thermalInsulation: 0.5,
    combustibility: 0.0,
    moisturePermeability: 0.78,
    isConcealedCache: true,
    breakDrops: [{ itemId: 'item_river_stone', min: 1, max: 1, chance: 0.4 }],
    textureSpec: { pattern: 'disturbed_soil', baseHex: '#5c4b3a', accentHex: '#382c21', detailHex: '#7d6850', seed: 261 },
    description: 'Subtly disturbed earth hiding a buried stash; excavate cleanly with a shovel.',
  },

  // Utility & Station Blocks
  blk_wood_fired_stove: {
    id: 'blk_wood_fired_stove',
    name: 'Cast-Iron Wood Stove',
    category: 'utility_station',
    tier: 1,
    hardnessHp: 260,
    requiredToolClass: 'pickaxe',
    acousticMiningDb: 68,
    acousticLossDb: 12,
    thermalInsulation: 0.25,
    combustibility: 0.0,
    moisturePermeability: 0.0,
    stationRole: 'stove',
    emitsSmokeWhenLit: true,
    breakDrops: [{ itemId: 'item_iron_ingot', min: 2, max: 3 }, { itemId: 'item_scrap_steel', min: 1, max: 2 }],
    textureSpec: { pattern: 'cast_iron', baseHex: '#303438', accentHex: '#17191c', detailHex: '#b85b2c', seed: 270, emissiveHex: '#e07a34' },
    description: 'Radiates indoor warmth, cooks/boils rations, and vents smoke only while lit.',
  },
  blk_brick_chimney_flue: {
    id: 'blk_brick_chimney_flue',
    name: 'Brick Chimney Flue',
    category: 'utility_station',
    tier: 1,
    hardnessHp: 240,
    requiredToolClass: 'pickaxe',
    acousticMiningDb: 62,
    acousticLossDb: 16,
    thermalInsulation: 0.7,
    combustibility: 0.0,
    moisturePermeability: 0.05,
    stationRole: 'chimney',
    emitsSmokeWhenLit: true,
    breakDrops: [{ itemId: 'item_river_stone', min: 2, max: 3 }],
    textureSpec: { pattern: 'chimney_brick', baseHex: '#7d4638', accentHex: '#42251d', detailHex: '#9e958a', seed: 271 },
    description: 'Vertical masonry stack venting wood-stove smoke safely above the roofline.',
  },
  blk_stone_smelting_forge: {
    id: 'blk_stone_smelting_forge',
    name: 'Stone Smelting Forge',
    category: 'utility_station',
    tier: 3,
    hardnessHp: 380,
    requiredToolClass: 'pickaxe',
    acousticMiningDb: 72,
    acousticLossDb: 18,
    thermalInsulation: 0.85,
    combustibility: 0.0,
    moisturePermeability: 0.0,
    stationRole: 'forge',
    emitsSmokeWhenLit: true,
    breakDrops: [{ itemId: 'item_river_stone', min: 4, max: 6 }, { itemId: 'item_iron_ingot', min: 1, max: 1 }],
    textureSpec: { pattern: 'forge_stone', baseHex: '#5c5a57', accentHex: '#2f2e2c', detailHex: '#d6742b', seed: 272, emissiveHex: '#e67d2e' },
    description: 'High-heat kiln for smelting bog iron, lead/galena, scrap steel, and forging nails.',
  },
  blk_anvil_block: {
    id: 'blk_anvil_block',
    name: 'Blacksmith Anvil',
    category: 'utility_station',
    tier: 3,
    hardnessHp: 620,
    requiredToolClass: 'pickaxe',
    acousticMiningDb: 92,
    acousticLossDb: 10,
    thermalInsulation: 0.1,
    combustibility: 0.0,
    moisturePermeability: 0.0,
    stationRole: 'anvil',
    breakDrops: [{ itemId: 'item_iron_ingot', min: 3, max: 4 }],
    textureSpec: { pattern: 'cast_iron', baseHex: '#40454a', accentHex: '#1f2326', detailHex: '#7d858c', seed: 273 },
    description: 'Rings loudly during smithing; crafts steel blades, armor plates, hinges, and tools.',
  },
  blk_woodworking_bench: {
    id: 'blk_woodworking_bench',
    name: 'Woodworking Bench',
    category: 'utility_station',
    tier: 2,
    hardnessHp: 140,
    requiredToolClass: 'axe',
    acousticMiningDb: 54,
    acousticLossDb: 6,
    thermalInsulation: 0.4,
    combustibility: 0.72,
    moisturePermeability: 0.25,
    stationRole: 'carpentry',
    breakDrops: [{ itemId: 'item_seasoned_pine', min: 3, max: 4 }, { itemId: 'item_nails', min: 2, max: 3 }],
    textureSpec: { pattern: 'bench_timber', baseHex: '#8d6842', accentHex: '#523b24', detailHex: '#7a8085', seed: 274 },
    description: 'Vise-fitted joinery bench for 1×1×4 hinged doors, shutters, bows, and stud walls.',
  },
  blk_reloading_press: {
    id: 'blk_reloading_press',
    name: 'Gunsmith / Reloading Press',
    category: 'utility_station',
    tier: 4,
    hardnessHp: 190,
    requiredToolClass: 'wrench',
    acousticMiningDb: 58,
    acousticLossDb: 5,
    thermalInsulation: 0.2,
    combustibility: 0.25,
    moisturePermeability: 0.1,
    stationRole: 'reloading',
    breakDrops: [{ itemId: 'item_iron_ingot', min: 1, max: 2 }, { itemId: 'item_springs', min: 1, max: 2 }],
    textureSpec: { pattern: 'bench_timber', baseHex: '#634c38', accentHex: '#332920', detailHex: '#b38b4a', seed: 275 },
    description: 'Resizes brass casings and loads subsonic, FMJ, HP, or armor-piercing cartridges.',
  },
  blk_chemistry_bench: {
    id: 'blk_chemistry_bench',
    name: 'Chemistry & Distillation Station',
    category: 'utility_station',
    tier: 3,
    hardnessHp: 160,
    requiredToolClass: 'wrench',
    acousticMiningDb: 52,
    acousticLossDb: 5,
    thermalInsulation: 0.25,
    combustibility: 0.35,
    moisturePermeability: 0.1,
    stationRole: 'chemistry',
    breakDrops: [{ itemId: 'item_empty_glass_bottle', min: 2, max: 3 }, { itemId: 'item_copper_wire', min: 1, max: 2 }],
    textureSpec: { pattern: 'bench_timber', baseHex: '#525b61', accentHex: '#2b3136', detailHex: '#6fa89c', seed: 276 },
    description: 'Synthesizes black powder, antiseptic alcohol, wound salve, lime, and filter charcoal.',
  },
  blk_drying_smoking_rack: {
    id: 'blk_drying_smoking_rack',
    name: 'Drying / Smoking Rack',
    category: 'utility_station',
    tier: 1,
    hardnessHp: 75,
    requiredToolClass: 'axe',
    acousticMiningDb: 40,
    acousticLossDb: 2,
    thermalInsulation: 0.08,
    combustibility: 0.85,
    moisturePermeability: 0.9,
    stationRole: 'drying_rack',
    passesHeatAndSight: true,
    breakDrops: [{ itemId: 'item_green_stick', min: 3, max: 4 }, { itemId: 'item_rope_cordage', min: 1, max: 1 }],
    textureSpec: { pattern: 'lattice_wood', baseHex: '#7d5b3b', accentHex: '#4a3420', detailHex: '#9e7a56', seed: 277, cutout: true },
    description: 'Seasons green sticks and smokes raw cuts into long-lasting jerky over hearth smoke.',
  },
  blk_salting_cask: {
    id: 'blk_salting_cask',
    name: 'Salting Cask',
    category: 'utility_station',
    tier: 1,
    hardnessHp: 95,
    requiredToolClass: 'axe',
    acousticMiningDb: 44,
    acousticLossDb: 5,
    thermalInsulation: 0.4,
    combustibility: 0.55,
    moisturePermeability: 0.0,
    stationRole: 'salting_cask',
    breakDrops: [{ itemId: 'item_seasoned_pine', min: 2, max: 3 }, { itemId: 'item_rock_salt', min: 1, max: 2, chance: 0.5 }],
    textureSpec: { pattern: 'log_palisade', baseHex: '#785a40', accentHex: '#423020', detailHex: '#cfc9bc', seed: 278 },
    description: 'Brines fresh meat with alkali rock salt to multiply shelf life dramatically.',
  },
  blk_composter: {
    id: 'blk_composter',
    name: 'Composter Bin',
    category: 'utility_station',
    tier: 0,
    hardnessHp: 65,
    requiredToolClass: 'axe',
    acousticMiningDb: 38,
    acousticLossDb: 5,
    thermalInsulation: 0.45,
    combustibility: 0.65,
    moisturePermeability: 0.55,
    stationRole: 'composter',
    breakDrops: [{ itemId: 'item_green_stick', min: 2, max: 3 }],
    textureSpec: { pattern: 'pine_plank', baseHex: '#5b4b38', accentHex: '#33291e', detailHex: '#465432', seed: 279 },
    description: 'Converts spoiled food and plant waste into rich soil & usable fertilizer.',
  },
  blk_battery_bank: {
    id: 'blk_battery_bank',
    name: 'Battery Bank',
    category: 'utility_station',
    tier: 2,
    hardnessHp: 180,
    requiredToolClass: 'wrench',
    acousticMiningDb: 62,
    acousticLossDb: 10,
    thermalInsulation: 0.25,
    combustibility: 0.25,
    moisturePermeability: 0.0,
    stationRole: 'battery_bank',
    breakDrops: [{ itemId: 'item_lead_ingot', min: 1, max: 2 }, { itemId: 'item_electronics_scrap', min: 1, max: 2 }],
    textureSpec: { pattern: 'riveted_plate', baseHex: '#3c454a', accentHex: '#1f2529', detailHex: '#b38b2f', seed: 280 },
    description: 'Stores DC power for floodlights, headlamps, and perimeter sensors.',
  },
  blk_junction_box: {
    id: 'blk_junction_box',
    name: 'Power Junction Box',
    category: 'utility_station',
    tier: 2,
    hardnessHp: 100,
    requiredToolClass: 'wrench',
    acousticMiningDb: 52,
    acousticLossDb: 4,
    thermalInsulation: 0.1,
    combustibility: 0.2,
    moisturePermeability: 0.0,
    stationRole: 'junction_box',
    breakDrops: [{ itemId: 'item_copper_wire', min: 1, max: 2 }, { itemId: 'item_electronics_scrap', min: 1, max: 1 }],
    textureSpec: { pattern: 'corrugated_tin', baseHex: '#5e666b', accentHex: '#303638', detailHex: '#c97e38', seed: 281 },
    description: 'Routes copper conduit lines between battery banks and base floodlights.',
  },
  blk_floodlight_pole: {
    id: 'blk_floodlight_pole',
    name: 'Floodlight Pole',
    category: 'utility_station',
    tier: 2,
    hardnessHp: 120,
    requiredToolClass: 'wrench',
    acousticMiningDb: 58,
    acousticLossDb: 2,
    thermalInsulation: 0.05,
    combustibility: 0.0,
    moisturePermeability: 0.9,
    stationRole: 'floodlight',
    breakDrops: [{ itemId: 'item_scrap_steel', min: 1, max: 2 }, { itemId: 'item_copper_wire', min: 1, max: 1 }],
    textureSpec: { pattern: 'scrap_scaffold', baseHex: '#4f565c', accentHex: '#25292d', detailHex: '#f0df9e', seed: 282, cutout: true, emissiveHex: '#f5e6a8' },
    description: 'Illuminates kill-zones during fog or midnight sieges; powered from a junction box.',
  },
  blk_trail_cairn: {
    id: 'blk_trail_cairn',
    name: 'Roadside Trail Cairn',
    category: 'utility_station',
    tier: 0,
    hardnessHp: 55,
    requiredToolClass: 'hand',
    acousticMiningDb: 30,
    acousticLossDb: 2,
    thermalInsulation: 0.1,
    combustibility: 0.0,
    moisturePermeability: 0.8,
    stationRole: 'cairn',
    breakDrops: [{ itemId: 'item_river_stone', min: 2, max: 3 }],
    textureSpec: { pattern: 'fieldstone', baseHex: '#8d8c84', accentHex: '#575650', detailHex: '#c77a38', seed: 283 },
    description: 'Stacked stone landmark marker aiding orientation in fog, ashfall, and blizzards.',
  },

  // Ore & Resource Strata Blocks
  blk_bog_iron_ore: {
    id: 'blk_bog_iron_ore',
    name: 'Bog Iron Ore',
    category: 'ore_strata',
    tier: 0,
    hardnessHp: 110,
    requiredToolClass: 'pickaxe',
    acousticMiningDb: 62,
    acousticLossDb: 14,
    thermalInsulation: 0.35,
    combustibility: 0.0,
    moisturePermeability: 0.45,
    breakDrops: [{ itemId: 'item_bog_iron_nugget', min: 2, max: 3 }, { itemId: 'item_river_stone', min: 1, max: 1 }],
    textureSpec: { pattern: 'bog_iron', baseHex: '#5c4230', accentHex: '#38251a', detailHex: '#a35d3b', seed: 290 },
    description: 'Rust-rich marsh concretions smeltable into low-tier iron ingots.',
  },
  blk_deep_iron_vein: {
    id: 'blk_deep_iron_vein',
    name: 'Deep Iron Vein',
    category: 'ore_strata',
    tier: 2,
    hardnessHp: 210,
    requiredToolClass: 'pickaxe',
    acousticMiningDb: 74,
    acousticLossDb: 22,
    thermalInsulation: 0.4,
    combustibility: 0.0,
    moisturePermeability: 0.02,
    breakDrops: [{ itemId: 'item_bog_iron_nugget', min: 2, max: 4 }, { itemId: 'item_river_stone', min: 1, max: 2 }],
    textureSpec: { pattern: 'ore_vein', baseHex: '#5e6063', accentHex: '#383a3d', detailHex: '#9e6248', seed: 291 },
    description: 'Dense alpine ironstone seam yielding high quantities of smeltable ore.',
  },
  blk_coal_seam: {
    id: 'blk_coal_seam',
    name: 'Coal Seam',
    category: 'ore_strata',
    tier: 1,
    hardnessHp: 145,
    requiredToolClass: 'pickaxe',
    acousticMiningDb: 64,
    acousticLossDb: 16,
    thermalInsulation: 0.45,
    combustibility: 0.4,
    moisturePermeability: 0.05,
    breakDrops: [{ itemId: 'item_coal_lump', min: 2, max: 4 }],
    textureSpec: { pattern: 'ore_vein', baseHex: '#2b2d30', accentHex: '#151618', detailHex: '#4f545c', seed: 292 },
    description: 'High-calorie bituminous seam fueling smelting forges and cast-iron stoves.',
  },
  blk_lead_galena_seam: {
    id: 'blk_lead_galena_seam',
    name: 'Lead / Galena Seam',
    category: 'ore_strata',
    tier: 2,
    hardnessHp: 195,
    requiredToolClass: 'pickaxe',
    acousticMiningDb: 70,
    acousticLossDb: 28,
    thermalInsulation: 0.3,
    combustibility: 0.0,
    moisturePermeability: 0.0,
    breakDrops: [{ itemId: 'item_lead_ingot', min: 1, max: 2 }, { itemId: 'item_river_stone', min: 1, max: 1 }],
    textureSpec: { pattern: 'ore_vein', baseHex: '#54575e', accentHex: '#2f3136', detailHex: '#8d96a6', seed: 293 },
    description: 'Heavy metallic sulfide used for bullet casting, batteries, and rad shielding.',
  },
  blk_copper_wire_conduit: {
    id: 'blk_copper_wire_conduit',
    name: 'Copper Wire Conduit',
    category: 'ore_strata',
    tier: 2,
    hardnessHp: 150,
    requiredToolClass: 'wire_cutters',
    acousticMiningDb: 60,
    acousticLossDb: 12,
    thermalInsulation: 0.15,
    combustibility: 0.05,
    moisturePermeability: 0.1,
    breakDrops: [{ itemId: 'item_copper_wire', min: 2, max: 4 }, { itemId: 'item_electronics_scrap', min: 1, max: 1, chance: 0.5 }],
    textureSpec: { pattern: 'copper_conduit', baseHex: '#56595c', accentHex: '#333638', detailHex: '#b86c43', seed: 294 },
    description: 'Strippable industrial power conduit yielding clean copper wire.',
  },
  blk_sulfur_saltpeter_crust: {
    id: 'blk_sulfur_saltpeter_crust',
    name: 'Sulfur / Saltpeter Crust',
    category: 'ore_strata',
    tier: 1,
    hardnessHp: 115,
    requiredToolClass: 'pickaxe',
    acousticMiningDb: 56,
    acousticLossDb: 10,
    thermalInsulation: 0.35,
    combustibility: 0.25,
    moisturePermeability: 0.2,
    breakDrops: [
      { itemId: 'item_sulfur', min: 1, max: 3 },
      { itemId: 'item_saltpeter', min: 1, max: 2 },
    ],
    textureSpec: { pattern: 'sulfur_crust', baseHex: '#8d8356', accentHex: '#544e32', detailHex: '#c7bd69', seed: 295 },
    description: 'Crystalline mineral crust essential for chemistry-bench black powder.',
  },
  blk_limestone_outcrop: {
    id: 'blk_limestone_outcrop',
    name: 'Limestone Outcrop',
    category: 'ore_strata',
    tier: 1,
    hardnessHp: 155,
    requiredToolClass: 'pickaxe',
    acousticMiningDb: 66,
    acousticLossDb: 18,
    thermalInsulation: 0.45,
    combustibility: 0.0,
    moisturePermeability: 0.15,
    breakDrops: [{ itemId: 'item_limestone_shard', min: 2, max: 4 }],
    textureSpec: { pattern: 'limestone', baseHex: '#aba698', accentHex: '#736f64', detailHex: '#cfc9bc', seed: 296 },
    description: 'Fine-grained sedimentary stone for mortar, blade sharpening, and tanning lime.',
  },
  blk_gypsum_salt: {
    id: 'blk_gypsum_salt',
    name: 'Gypsum / Salt Block',
    category: 'ore_strata',
    tier: 0,
    hardnessHp: 95,
    requiredToolClass: 'pickaxe',
    acousticMiningDb: 52,
    acousticLossDb: 12,
    thermalInsulation: 0.38,
    combustibility: 0.0,
    moisturePermeability: 0.35,
    breakDrops: [{ itemId: 'item_rock_salt', min: 2, max: 4 }],
    textureSpec: { pattern: 'salt_crust', baseHex: '#d4cfc4', accentHex: '#9e998e', detailHex: '#eae6dc', seed: 297 },
    description: 'Alkali basin evaporate harvested for meat preservation and curing brines.',
  },
  blk_cracked_concrete_rebar: {
    id: 'blk_cracked_concrete_rebar',
    name: 'Cracked Concrete w/ Rebar',
    category: 'ore_strata',
    tier: 2,
    hardnessHp: 245,
    requiredToolClass: 'pickaxe',
    acousticMiningDb: 78,
    acousticLossDb: 22,
    thermalInsulation: 0.52,
    combustibility: 0.0,
    moisturePermeability: 0.12,
    breakDrops: [
      { itemId: 'item_river_stone', min: 2, max: 3 },
      { itemId: 'item_scrap_steel', min: 1, max: 2 },
    ],
    textureSpec: { pattern: 'cracked_rebar', baseHex: '#7c7e7a', accentHex: '#474945', detailHex: '#8d5d47', seed: 298 },
    description: 'Fractured quarry concrete exposing salvageable steel rebar beneath rubble.',
  },
};

// ---------------------------------------------------------------------------
// 3. INTERCONNECTED ITEM REGISTRY (ZERO STUBS, ZERO DEAD-END ITEMS)
// ---------------------------------------------------------------------------

const std = (
  id: string,
  name: string,
  shortTag: string,
  category: ExpansionItemCategory,
  stackSize: number,
  weightKg: number,
  description: string,
  uses: readonly string[],
  sources: readonly string[],
  dismantleYield: readonly ItemDropEntry[],
  iconSpec: PixelIconSpec,
  extra?: Partial<ExpansionItemDef>,
): ExpansionItemDef => ({
  id,
  name,
  shortTag,
  category,
  stackSize,
  weightKg,
  description,
  uses,
  sources,
  dismantleYield,
  iconSpec,
  ...extra,
});

export const EXPANSION_ITEM_REGISTRY: Record<string, ExpansionItemDef> = {
  // === RAW MATERIALS & SALVAGE ===
  item_green_stick: std('item_green_stick', 'Green Stick', 'STK', 'raw_material', 32, 0.18, 'Fresh supple branch; dries near fires into seasoned pine.', ['craft_tier0_tools', 'dry_to_seasoned_wood', 'craft_punji_trap'], ['forage_shrub', 'harvest_tree'], [], { shape: 'stick', primaryHex: '#6c5a38', secondaryHex: '#4c6638' }),
  item_seasoned_pine: std('item_seasoned_pine', 'Seasoned Pine Wood', 'WOD', 'raw_material', 24, 0.55, 'Kiln- or hearth-dried timber burning cleanly with high strength.', ['build_tier1_walls', 'craft_handles', 'stove_fuel'], ['drying_rack', 'harvest_pine', 'dismantle_wood'], [{ itemId: 'item_green_stick', min: 1, max: 1 }], { shape: 'log', primaryHex: '#946c43', secondaryHex: '#5e4024' }),
  item_pitchwood: std('item_pitchwood', 'Pitchwood', 'PTW', 'raw_material', 16, 0.4, 'Resin-soaked snag heartwood; ignites fast and burns hot and smoky.', ['firestarter', 'distill_pitch_resin', 'craft_torch'], ['harvest_charred_snag', 'scorched_timber_burn'], [{ itemId: 'item_charcoal', min: 1, max: 1 }], { shape: 'log', primaryHex: '#6b4228', secondaryHex: '#c9883c' }),
  item_hardwood_billet: std('item_hardwood_billet', 'Hardwood Billet', 'HWD', 'raw_material', 16, 0.9, 'Dense straight-grained billet ideal for heavy axe and sledge hafts.', ['craft_heavy_handles', 'long_burn_fuel', 'craft_spear_shaft'], ['harvest_hardwood', 'shed_toolbox'], [{ itemId: 'item_seasoned_pine', min: 1, max: 1 }], { shape: 'log', primaryHex: '#63432f', secondaryHex: '#3d281b' }),
  item_charcoal: std('item_charcoal', 'Charcoal', 'CHR', 'raw_material', 32, 0.2, 'Light pyrolyzed wood fuel; essential for black powder and filters.', ['craft_black_powder', 'craft_filter_charcoal', 'forge_fuel'], ['campfire_burn', 'scorched_timber_burn'], [], { shape: 'ore', primaryHex: '#2b2d30', secondaryHex: '#4f5257' }),
  item_coal_lump: std('item_coal_lump', 'Coal Lump', 'COL', 'raw_material', 32, 0.35, 'High-BTU mineral coal powering smelting forges.', ['forge_fuel', 'stove_fuel'], ['blk_coal_seam', 'alpine_talus_ridge'], [], { shape: 'ore', primaryHex: '#1f2226', secondaryHex: '#3d444d' }),
  item_sharp_flint: std('item_sharp_flint', 'Sharp Flint', 'FLT', 'raw_material', 24, 0.16, 'Knapped glassy stone holding a keen primitive cutting edge.', ['craft_stone_knife', 'firestarter_striker', 'craft_arrows'], ['forage_riverbank', 'knap_stone'], [], { shape: 'stone', primaryHex: '#4a5054', secondaryHex: '#8d969c' }),
  item_river_stone: std('item_river_stone', 'River Stone', 'STN', 'raw_material', 32, 0.45, 'Dense cobble used for masonry, cairns, and throwing.', ['build_fieldstone', 'throwing_rock', 'craft_hearth'], ['forage_ground', 'mine_rubble'], [], { shape: 'stone', primaryHex: '#7d807e', secondaryHex: '#4f5250' }),
  item_limestone_shard: std('item_limestone_shard', 'Limestone Shard', 'LMS', 'raw_material', 24, 0.32, 'Fine carbonate stone for mortar, tanning lime, and rough honing.', ['craft_mortar', 'sharpen_blades', 'craft_tanners_lime'], ['blk_limestone_outcrop', 'alkali_salt_flats'], [], { shape: 'stone', primaryHex: '#b3ada0', secondaryHex: '#7d786c' }),
  item_bog_iron_nugget: std('item_bog_iron_nugget', 'Bog Iron Nugget', 'BGI', 'raw_material', 24, 0.4, 'Nodular marsh iron ready for smelting in a stone forge.', ['smelt_iron_ingot'], ['blk_bog_iron_ore', 'blk_deep_iron_vein'], [], { shape: 'ore', primaryHex: '#7a4730', secondaryHex: '#422518' }),
  item_iron_ingot: std('item_iron_ingot', 'Iron Ingot', 'IRN', 'raw_material', 16, 1.2, 'Forged bar stock for heavy tools, hardware, and armor plates.', ['craft_tier3_tools', 'build_blast_door', 'repair_steel_armor'], ['stone_smelting_forge', 'dismantle_heavy_metal'], [{ itemId: 'item_scrap_steel', min: 1, max: 2 }], { shape: 'ingot', primaryHex: '#636c73', secondaryHex: '#353b40' }),
  item_scrap_steel: std('item_scrap_steel', 'Scrap Steel', 'STL', 'raw_material', 24, 0.55, 'Salvaged sheet and rebar steel for repairs, plates, and fasteners.', ['craft_nails', 'build_riveted_plate', 'repair_gear'], ['blk_cracked_concrete_rebar', 'dismantle_items'], [], { shape: 'ingot', primaryHex: '#596166', secondaryHex: '#8d644a' }),
  item_lead_ingot: std('item_lead_ingot', 'Lead Ingot', 'LED', 'raw_material', 16, 1.6, 'Dense soft metal for casting bullets, batteries, and rad lining.', ['cast_bullets', 'craft_battery_bank', 'craft_lead_hazmat'], ['blk_lead_galena_seam', 'dismantle_battery'], [], { shape: 'ingot', primaryHex: '#4c515c', secondaryHex: '#7e8696' }),
  item_copper_wire: std('item_copper_wire', 'Copper Wire', 'CPR', 'raw_material', 24, 0.14, 'Conductive insulated strand for wiring, traps, and electronics.', ['build_junction_box', 'craft_suture_wire', 'repair_headlamp'], ['blk_copper_wire_conduit', 'dismantle_electronics'], [], { shape: 'wire', primaryHex: '#b86c43', secondaryHex: '#3b3e40' }),
  item_brass_casings: std('item_brass_casings', 'Brass Casings', 'BRS', 'raw_material', 64, 0.02, 'Recovered fired cartridge cases ready to be resized and reloaded.', ['reload_ammunition', 'smelt_hardware'], ['eject_from_firearm', 'gun_shop_loot'], [], { shape: 'ammo', primaryHex: '#c49d4b', secondaryHex: '#785e29' }),
  item_gunpowder: std('item_gunpowder', 'Gunpowder / Black Powder', 'GNP', 'raw_material', 64, 0.02, 'Propellant blend for reloading press cartridges and musket loads.', ['reload_ammunition', 'load_musket'], ['chemistry_bench', 'raider_cache'], [], { shape: 'powder', primaryHex: '#2f3133', secondaryHex: '#5c5f63' }),
  item_sulfur: std('item_sulfur', 'Sulfur', 'SLF', 'raw_material', 24, 0.2, 'Pale yellow brimstone crystal for black powder synthesis.', ['craft_black_powder'], ['blk_sulfur_saltpeter_crust'], [], { shape: 'crystal', primaryHex: '#bfb652', secondaryHex: '#7d752e' }),
  item_saltpeter: std('item_saltpeter', 'Saltpeter', 'STP', 'raw_material', 24, 0.2, 'Oxidizing nitrate salt required for black powder and curing meat.', ['craft_black_powder', 'preserve_meat'], ['blk_sulfur_saltpeter_crust'], [], { shape: 'crystal', primaryHex: '#cfc9bc', secondaryHex: '#969083' }),
  item_rock_salt: std('item_rock_salt', 'Rock Salt', 'SLT', 'raw_material', 32, 0.22, 'Coarse alkali mineral salt; drastically extends jerky and meat life.', ['preserve_salted_meat', 'electrolyte_mix', 'tan_hide'], ['blk_gypsum_salt', 'alkali_salt_flats'], [], { shape: 'crystal', primaryHex: '#e0dcd2', secondaryHex: '#a8a397' }),
  item_thatch_fiber: std('item_thatch_fiber', 'Thatch / Plant Fiber', 'THB', 'raw_material', 48, 0.06, 'Dried grass and cattail bast woven into rope, wattle, and bindings.', ['craft_rope_cordage', 'build_wattle_daub', 'tinder'], ['harvest_grass', 'harvest_cattail'], [], { shape: 'fiber', primaryHex: '#9e8d58', secondaryHex: '#6b5e36' }),
  item_rope_cordage: std('item_rope_cordage', 'Rope / Cordage', 'ROP', 'raw_material', 24, 0.14, 'Twisted plant-fiber line binding tools, splints, bows, and tripwires.', ['bind_modular_tool', 'craft_splint', 'craft_tripwire'], ['craft_from_thatch', 'dismantle_pack'], [{ itemId: 'item_thatch_fiber', min: 2, max: 2 }], { shape: 'rope', primaryHex: '#a68f63', secondaryHex: '#6e5b3a' }),
  item_rawhide: std('item_rawhide', 'Rawhide', 'RHD', 'raw_material', 16, 0.6, 'Fresh skinned pelt; cures with lime into tough leather.', ['tan_into_leather', 'craft_raw_bindings'], ['skin_carcass_with_knife'], [], { shape: 'hide', primaryHex: '#8d6c56', secondaryHex: '#5c4333' }),
  item_tanned_leather: std('item_tanned_leather', 'Tanned Leather', 'LTH', 'raw_material', 16, 0.45, 'Supple weatherproof leather for armor lining, straps, and sheaths.', ['craft_leather_armor', 'repair_leather_rig', 'craft_satchel'], ['chemistry_tan_hide', 'dismantle_armor'], [{ itemId: 'item_rope_cordage', min: 1, max: 1 }], { shape: 'hide', primaryHex: '#6e452b', secondaryHex: '#422717' }),
  item_animal_fat: std('item_animal_fat', 'Animal Fat / Tallow', 'FAT', 'raw_material', 24, 0.25, 'Rendered grease powering lanterns, weapon oil, salve, and soap.', ['lantern_fuel', 'craft_wound_salve', 'craft_gun_oil'], ['skin_carcass_with_knife'], [], { shape: 'fat', primaryHex: '#d4be8e', secondaryHex: '#9e885a' }),
  item_bone: std('item_bone', 'Bone', 'BON', 'raw_material', 24, 0.22, 'Dense carcass bone carved into shivs, needles, or boiled for broth.', ['cook_bone_broth', 'craft_bone_shiv', 'craft_suture_kit'], ['skin_carcass_with_knife'], [], { shape: 'bone', primaryHex: '#dfd9cb', secondaryHex: '#a8a090' }),
  item_duct_tape: std('item_duct_tape', 'Duct Tape', 'DTP', 'raw_material', 12, 0.18, 'Reinforced cloth adhesive vital for scrap bindings and attachments.', ['bind_modular_tool', 'craft_improvised_suppressor', 'repair_gear'], ['shed_toolbox', 'car_loot'], [], { shape: 'tape', primaryHex: '#7e8387', secondaryHex: '#4a4e52' }),
  item_pitch_resin: std('item_pitch_resin', 'Glue / Pitch Resin', 'RSN', 'raw_material', 16, 0.15, 'Sticky distilled pine tar waterproofing bindings and repairs.', ['waterproof_gear', 'bind_modular_tool', 'repair_bow'], ['distill_pitchwood'], [], { shape: 'bottle', primaryHex: '#5c3c22', secondaryHex: '#9e6c38' }),
  item_springs: std('item_springs', 'Springs', 'SPR', 'raw_material', 24, 0.08, 'Coiled steel hardware for gunsmithing, traps, and magazines.', ['craft_firearms', 'craft_extended_mag', 'repair_weapon'], ['dismantle_weapon', 'shed_toolbox'], [], { shape: 'spring', primaryHex: '#73797e', secondaryHex: '#42474a' }),
  item_gears: std('item_gears', 'Gears', 'GER', 'raw_material', 24, 0.14, 'Machined toothed wheels for reloading presses and machinery.', ['build_reloading_press', 'repair_vehicle'], ['dismantle_appliances', 'flooded_quarry_flats'], [], { shape: 'gear', primaryHex: '#6c7278', secondaryHex: '#3f444a' }),
  item_nails: std('item_nails', 'Forged Nails', 'NLS', 'raw_material', 64, 0.02, 'Iron fasteners for walls, shutters, crates, and nail-studded bats.', ['build_tier1_walls', 'craft_spiked_bat', 'build_doorframe_brace'], ['stone_smelting_forge', 'dismantle_wood'], [], { shape: 'nails', primaryHex: '#63686c', secondaryHex: '#3d4145' }),
  item_bolts: std('item_bolts', 'Steel Bolts', 'BLT', 'raw_material', 48, 0.04, 'Threaded hex fasteners securing scrap armor and steel plates.', ['build_tier2_walls', 'build_blast_door', 'repair_plate'], ['stone_smelting_forge', 'dismantle_metal'], [], { shape: 'nails', primaryHex: '#788087', secondaryHex: '#444b52' }),
  item_electronics_scrap: std('item_electronics_scrap', 'Electronics Scrap', 'ELC', 'raw_material', 24, 0.18, 'Salvaged boards, relays, and switches for lamps and geiger rigs.', ['craft_headlamp', 'craft_geiger_counter', 'build_battery_bank'], ['flooded_quarry_flats', 'dismantle_optics'], [{ itemId: 'item_copper_wire', min: 1, max: 1 }], { shape: 'circuit', primaryHex: '#3c6e4e', secondaryHex: '#b89444' }),
  item_ceramic_shard: std('item_ceramic_shard', 'Ceramic Shard', 'CER', 'raw_material', 16, 0.35, 'Hard fractured ballistic tile used to patch Class 4+ plate carriers.', ['craft_plate_carrier', 'repair_ceramic_armor'], ['dismantle_plate_armor', 'ashfall_exclusion_zone'], [], { shape: 'ceramic', primaryHex: '#bdbbb5', secondaryHex: '#6c6a66' }),
  item_kevlar_weave: std('item_kevlar_weave', 'Kevlar Weave', 'KVL', 'raw_material', 16, 0.25, 'Ballistic aramid fabric lining tactical vests and helmets.', ['craft_ballistic_armor', 'repair_kevlar'], ['dismantle_vest', 'military_crate'], [], { shape: 'fiber', primaryHex: '#b5a256', secondaryHex: '#6b5e2e' }),
  item_rubber_sheet: std('item_rubber_sheet', 'Rubber Sheet', 'RBR', 'raw_material', 16, 0.3, 'Flexible waterproof gasket material for marsh boots and hazmat seams.', ['craft_marsh_boots', 'craft_hazmat_undersuit', 'repair_respirator'], ['dismantle_tires', 'flooded_quarry_flats'], [], { shape: 'hide', primaryHex: '#2f3236', secondaryHex: '#565a61' }),
  item_filter_charcoal: std('item_filter_charcoal', 'Filter Charcoal', 'FLT', 'raw_material', 24, 0.14, 'Activated porous carbon core refilling respirator filter canisters.', ['craft_filter_canister', 'craft_charcoal_tabs'], ['chemistry_bench'], [], { shape: 'powder', primaryHex: '#262a2e', secondaryHex: '#525b63' }),
  item_empty_glass_bottle: std('item_empty_glass_bottle', 'Empty Glass Bottle', 'BTL', 'raw_material', 12, 0.22, 'Clear container for boiled water, alcohol, or broken-glass sills.', ['fill_water', 'craft_bottle_shank', 'build_glass_sill'], ['house_kitchen', 'drink_bottle'], [], { shape: 'bottle', primaryHex: '#92b0b5', secondaryHex: '#597075' }),
  item_empty_tin_can: std('item_empty_tin_can', 'Empty Tin Can', 'CAN', 'raw_material', 16, 0.12, 'Multi-use steel tin: boil water, tripwire alarm, oil-can suppressor, or scrap.', ['boil_water', 'craft_tripwire_alarm', 'craft_oil_can_suppressor', 'scrap_to_steel'], ['eat_canned_goods', 'kitchen_loot'], [{ itemId: 'item_scrap_steel', min: 1, max: 1 }], { shape: 'can', primaryHex: '#9c9ea0', secondaryHex: '#5d6063' }),
  item_motor_oil: std('item_motor_oil', 'Motor Oil', 'OIL', 'raw_material', 12, 0.45, 'Lubricating mineral oil for weapon maintenance and lantern blends.', ['craft_gun_cleaning_kit', 'lantern_fuel'], ['car_loot', 'shed_toolbox'], [], { shape: 'fuel', primaryHex: '#5e4624', secondaryHex: '#b38b40' }),
  item_fuel_canister: std('item_fuel_canister', 'Fuel Canister', 'FUL', 'raw_material', 4, 2.2, 'Sealed hydrocarbon fuel feeding stoves, lanterns, and generators.', ['lantern_fuel', 'ignite_fire'], ['car_loot', 'industrial_quarry'], [{ itemId: 'item_scrap_steel', min: 1, max: 2 }], { shape: 'fuel', primaryHex: '#8d362c', secondaryHex: '#4f1e18' }),

  // === FIELD MEDICINE & CHEM-CARE ===
  item_dirty_rags: std('item_dirty_rags', 'Dirty Rags', 'RAG', 'medical', 16, 0.05, 'Torn cloth strips; stops light bleed but carries infection risk until boiled.', ['stop_light_bleed', 'boil_into_sterile_bandage', 'clean_weapon_rag'], ['tear_clothing', 'zombie_loot'], [{ itemId: 'item_thatch_fiber', min: 1, max: 1 }], { shape: 'bandage', primaryHex: '#8f8678', secondaryHex: '#5e564a' }, { functionalEffect: { stopBleedSeverity: 1, infectionRisk: 0.25 } }),
  item_sterile_bandage: std('item_sterile_bandage', 'Sterile Bandage', 'BND', 'medical', 12, 0.06, 'Boiled clean dressing halting moderate bleeding safely.', ['stop_bleed_safe', 'heal_wound'], ['cook_boil_dirty_rags', 'ambulance_med'], [{ itemId: 'item_dirty_rags', min: 1, max: 1 }], { shape: 'bandage', primaryHex: '#e0dcd2', secondaryHex: '#9e4038' }, { functionalEffect: { hp: 26, stopBleedSeverity: 2, infectionDelta: -0.05 } }),
  item_sphagnum_poultice: std('item_sphagnum_poultice', 'Sphagnum Poultice', 'PLT', 'medical', 10, 0.08, 'Antiseptic peat-moss compress fighting marsh wound infection.', ['treat_infection', 'stop_light_bleed'], ['harvest_peat_bog', 'craft_herbal'], [{ itemId: 'item_thatch_fiber', min: 1, max: 1 }], { shape: 'poultice', primaryHex: '#5e7848', secondaryHex: '#3c4f2c' }, { functionalEffect: { hp: 18, stopBleedSeverity: 1, infectionDelta: -0.35 } }),
  item_splint: std('item_splint', 'Field Splint', 'SPL', 'medical', 6, 0.35, 'Corded wooden brace stabilizing fractured legs for steady walking.', ['stabilize_fracture'], ['craft_sticks_rope', 'ambulance_med'], [{ itemId: 'item_green_stick', min: 1, max: 2 }], { shape: 'splint', primaryHex: '#9e7a52', secondaryHex: '#c7b89c' }, { functionalEffect: { stabilizeFracture: true, hp: 5 } }),
  item_suture_kit: std('item_suture_kit', 'Suture Kit', 'SUT', 'medical', 6, 0.1, 'Bone needle and wire/thread closing severe arterial bleeds.', ['stop_heavy_bleed', 'heal_trauma'], ['craft_bone_needle_wire', 'ambulance_med'], [{ itemId: 'item_bone', min: 1, max: 1 }], { shape: 'suture', primaryHex: '#d4d0c5', secondaryHex: '#8d332c' }, { functionalEffect: { hp: 38, stopBleedSeverity: 3, infectionDelta: -0.1 } }),
  item_herbal_pain_tea: std('item_herbal_pain_tea', 'Herbal Pain Tea', 'TEA', 'medical', 6, 0.3, 'Warm birch-bark and yarrow infusion easing pain and chill.', ['warmth_recovery', 'mild_pain_relief'], ['cook_herbal_brew'], [{ itemId: 'item_empty_glass_bottle', min: 1, max: 1 }], { shape: 'tea', primaryHex: '#9c6e3b', secondaryHex: '#5c3c1e' }, { functionalEffect: { hp: 10, hydration: 28, warmthC: 1.4, painReliefSec: 90, yieldsEmptyItemId: 'item_empty_glass_bottle' } }),
  item_antiseptic_alcohol: std('item_antiseptic_alcohol', 'Antiseptic Alcohol', 'ALC', 'medical', 6, 0.25, 'Distilled spirit sanitizing deep wounds and surgical tools.', ['cure_infection', 'sterilize_rag'], ['chemistry_bench', 'lab_crate'], [{ itemId: 'item_empty_glass_bottle', min: 1, max: 1 }], { shape: 'bottle', primaryHex: '#c9e0e5', secondaryHex: '#3c7382' }, { functionalEffect: { infectionDelta: -0.65, painReliefSec: 30, yieldsEmptyItemId: 'item_empty_glass_bottle' } }),
  item_wound_salve: std('item_wound_salve', 'Wound Salve', 'SLV', 'medical', 8, 0.14, 'Rendered fat, moss, and charcoal balm soothing burns and cuts.', ['heal_slow_regen', 'reduce_infection'], ['craft_fat_moss_charcoal'], [{ itemId: 'item_empty_tin_can', min: 1, max: 1, chance: 0.4 }], { shape: 'salve', primaryHex: '#6b7048', secondaryHex: '#3d4226' }, { functionalEffect: { hp: 22, infectionDelta: -0.28, warmthC: 0.3 } }),
  item_electrolyte_packet: std('item_electrolyte_packet', 'Electrolyte Salt Packet', 'ELX', 'medical', 12, 0.04, 'Balanced salt drink mix countering salt-flat dehydration quickly.', ['restore_hydration', 'boost_stamina'], ['craft_salt_mix', 'ambulance_med'], [], { shape: 'pill', primaryHex: '#c9d4e0', secondaryHex: '#3c6e9e' }, { functionalEffect: { hydration: 35, staminaBoostSec: 45 } }),
  item_activated_charcoal_tabs: std('item_activated_charcoal_tabs', 'Activated Charcoal Tabs', 'ACH', 'medical', 12, 0.05, 'Porous carbon tablets purging food poisoning and toxic runoff.', ['cure_food_poisoning'], ['chemistry_bench', 'ambulance_med'], [], { shape: 'pill', primaryHex: '#2f3236', secondaryHex: '#6c737a' }, { functionalEffect: { cureFoodPoisoning: true, infectionDelta: -0.1 } }),
  item_potassium_iodide_tabs: std('item_potassium_iodide_tabs', 'Potassium Iodide Tabs', 'KI', 'medical', 12, 0.05, 'Thyroid radiation buffer required for extended Ashfall raids.', ['radiation_buffer'], ['lab_crate', 'ambulance_med'], [], { shape: 'pill', primaryHex: '#d9d5c9', secondaryHex: '#b88b32' }, { functionalEffect: { radBufferMsv: 120, radDeltaMsv: -15 } }),
  item_combat_stim_injector: std('item_combat_stim_injector', 'Combat Stim Injector', 'STM', 'medical', 4, 0.12, 'Rare autoinjector overriding pain and fatigue before a harsh crash.', ['pain_override', 'stamina_surge'], ['military_crate', 'ashfall_exclusion_zone'], [], { shape: 'injector', primaryHex: '#b83c32', secondaryHex: '#d4d0c5' }, { functionalEffect: { hp: 20, painReliefSec: 120, staminaBoostSec: 60, crashPenaltySec: 45 } }),

  // === FOOD, HYDRATION & PRESERVATION ===
  item_raw_deer_cut: std('item_raw_deer_cut', 'Raw Venison Cut', 'RVD', 'food_water', 8, 0.45, 'Fresh lean deer steak; cook or smoke soon to prevent spoilage.', ['cook_seared', 'smoke_jerky', 'salt_preserve'], ['skin_deer'], [], { shape: 'meat', primaryHex: '#8d3a36', secondaryHex: '#d9b5a6' }, { spoilageModel: { freshHours: 16, agingHours: 12, saltExtendedMult: 4.5, tempScalePer10C: 1.5 }, functionalEffect: { calories: 140, infectionRisk: 0.35 } }),
  item_seared_deer_cut: std('item_seared_deer_cut', 'Seared Venison', 'CVD', 'food_water', 8, 0.4, 'Hot flame-seared steak restoring strong calories and warmth.', ['eat_meal'], ['cook_raw_deer'], [], { shape: 'meat', primaryHex: '#6c3e26', secondaryHex: '#9e623d' }, { spoilageModel: { freshHours: 36, agingHours: 24, saltExtendedMult: 3.0, tempScalePer10C: 1.35 }, functionalEffect: { hp: 16, calories: 380, warmthC: 0.8 } }),
  item_charred_meat: std('item_charred_meat', 'Charred Meat Scrap', 'CMT', 'food_water', 12, 0.28, 'Overcooked blackened meat; low nutrition yet safe from parasites.', ['eat_emergency'], ['overcook_meat'], [], { shape: 'meat', primaryHex: '#2b2522', secondaryHex: '#4f4038' }, { spoilageModel: { freshHours: 72, agingHours: 48, saltExtendedMult: 2.0, tempScalePer10C: 1.1 }, functionalEffect: { hp: 2, calories: 130, hydration: -8 } }),
  item_raw_elk_cut: std('item_raw_elk_cut', 'Raw Elk Haunch', 'REL', 'food_water', 6, 0.7, 'Dense high-calorie alpine game cut.', ['cook_seared', 'smoke_jerky', 'salt_preserve'], ['skin_elk'], [], { shape: 'meat', primaryHex: '#7d2f2b', secondaryHex: '#cca89c' }, { spoilageModel: { freshHours: 16, agingHours: 12, saltExtendedMult: 4.5, tempScalePer10C: 1.5 }, functionalEffect: { calories: 190, infectionRisk: 0.35 } }),
  item_raw_rabbit_cut: std('item_raw_rabbit_cut', 'Raw Rabbit Meat', 'RRB', 'food_water', 10, 0.25, 'Lean small-game cut; quick cook over any camp ring.', ['cook_seared', 'cook_stew'], ['skin_rabbit'], [], { shape: 'meat', primaryHex: '#a65c56', secondaryHex: '#e0cbc5' }, { spoilageModel: { freshHours: 14, agingHours: 10, saltExtendedMult: 4.0, tempScalePer10C: 1.55 }, functionalEffect: { calories: 95, infectionRisk: 0.3 } }),
  item_raw_boar_cut: std('item_raw_boar_cut', 'Raw Boar Shoulder', 'RBR', 'food_water', 8, 0.55, 'Fatty wild pork ideal for rendering tallow or smoking.', ['cook_seared', 'smoke_jerky', 'render_fat'], ['skin_boar'], [], { shape: 'meat', primaryHex: '#8a3e38', secondaryHex: '#d9c5b2' }, { spoilageModel: { freshHours: 14, agingHours: 10, saltExtendedMult: 4.5, tempScalePer10C: 1.55 }, functionalEffect: { calories: 165, infectionRisk: 0.4 } }),
  item_raw_fish_fillet: std('item_raw_fish_fillet', 'Raw Fish Fillet', 'RFS', 'food_water', 10, 0.3, 'Fresh creek/marsh catch; spoils rapidly in warm flats.', ['cook_seared', 'salt_preserve'], ['fishing_marsh'], [], { shape: 'meat', primaryHex: '#94a6a8', secondaryHex: '#d4b5a8' }, { spoilageModel: { freshHours: 10, agingHours: 8, saltExtendedMult: 5.0, tempScalePer10C: 1.7 }, functionalEffect: { calories: 105, hydration: 10, infectionRisk: 0.3 } }),
  item_raw_fowl_cut: std('item_raw_fowl_cut', 'Raw Fowl Breast', 'RFW', 'food_water', 10, 0.28, 'Wild duck or grouse meat; pair with herbs for stew.', ['cook_seared', 'cook_stew'], ['skin_fowl'], [], { shape: 'meat', primaryHex: '#a86b60', secondaryHex: '#d9c0b5' }, { spoilageModel: { freshHours: 12, agingHours: 8, saltExtendedMult: 4.0, tempScalePer10C: 1.6 }, functionalEffect: { calories: 100, infectionRisk: 0.35 } }),
  item_smoked_jerky: std('item_smoked_jerky', 'Smoked Jerky', 'JRK', 'food_water', 16, 0.14, 'Slow-smoked lightweight travel strips resisting weeks of travel.', ['eat_trail_food'], ['drying_smoking_rack'], [], { shape: 'jerky', primaryHex: '#5e3222', secondaryHex: '#8d533b' }, { spoilageModel: { freshHours: 240, agingHours: 120, saltExtendedMult: 2.0, tempScalePer10C: 1.15 }, functionalEffect: { hp: 8, calories: 220, hydration: -4 } }),
  item_salted_meat: std('item_salted_meat', 'Salted Meat', 'SLM', 'food_water', 12, 0.35, 'Alkali-cured meat lasting dramatically longer inside cold cellars.', ['eat_ration', 'cook_stew'], ['salting_cask'], [], { shape: 'jerky', primaryHex: '#7d4c42', secondaryHex: '#d9d2c5' }, { spoilageModel: { freshHours: 480, agingHours: 180, saltExtendedMult: 1.5, tempScalePer10C: 1.1 }, functionalEffect: { hp: 10, calories: 260, hydration: -10 } }),
  item_bone_broth: std('item_bone_broth', 'Bone Broth', 'BRT', 'food_water', 6, 0.35, 'Simmered marrow cup boosting hydration, warmth, and recovery.', ['eat_meal', 'warmth_recovery'], ['cook_bone_water'], [{ itemId: 'item_empty_glass_bottle', min: 1, max: 1 }], { shape: 'soup', primaryHex: '#a87d45', secondaryHex: '#e0cfa6' }, { spoilageModel: { freshHours: 28, agingHours: 18, saltExtendedMult: 2.0, tempScalePer10C: 1.35 }, functionalEffect: { hp: 20, calories: 160, hydration: 36, warmthC: 1.6, yieldsEmptyItemId: 'item_empty_glass_bottle' } }),
  item_frontier_stew: std('item_frontier_stew', 'Hearty Frontier Stew', 'STW', 'food_water', 4, 0.5, 'Thick meat, root, and herb potmeal powering long winter treks.', ['eat_feast'], ['wood_fired_stove'], [{ itemId: 'item_empty_tin_can', min: 1, max: 1 }], { shape: 'soup', primaryHex: '#78482c', secondaryHex: '#b38b4e' }, { spoilageModel: { freshHours: 32, agingHours: 20, saltExtendedMult: 2.0, tempScalePer10C: 1.3 }, functionalEffect: { hp: 28, calories: 480, hydration: 32, warmthC: 2.2, yieldsEmptyItemId: 'item_empty_tin_can' } }),
  item_dried_berries_roots: std('item_dried_berries_roots', 'Dried Berries & Roots', 'DBR', 'food_water', 20, 0.12, 'Lightweight dehydrated wild forage ideal for pack pockets.', ['eat_trail_food'], ['drying_smoking_rack', 'forage_bog'], [], { shape: 'berries', primaryHex: '#59344f', secondaryHex: '#8d6c49' }, { spoilageModel: { freshHours: 320, agingHours: 140, saltExtendedMult: 1.2, tempScalePer10C: 1.1 }, functionalEffect: { hp: 5, calories: 110, hydration: 6 } }),
  item_boiled_water: std('item_boiled_water', 'Boiled Water', 'H2O', 'food_water', 8, 0.4, 'Purified drinking water safe from marsh microbes and parasites.', ['drink_safe', 'boil_dirty_rags', 'brew_tea'], ['boil_dirty_water'], [{ itemId: 'item_empty_glass_bottle', min: 1, max: 1 }], { shape: 'bottle', primaryHex: '#6ea3bd', secondaryHex: '#c2dfe8' }, { functionalEffect: { hydration: 46, warmthC: 0.4, yieldsEmptyItemId: 'item_empty_glass_bottle' } }),
  item_filtered_marsh_water: std('item_filtered_marsh_water', 'Filtered Marsh Water', 'MW2', 'food_water', 8, 0.4, 'Charcoal-strained bog water; minor mineral taste yet safe.', ['drink_safe', 'cook_stew'], ['filter_marsh_water'], [{ itemId: 'item_empty_glass_bottle', min: 1, max: 1 }], { shape: 'bottle', primaryHex: '#6b948f', secondaryHex: '#a3c9c2' }, { functionalEffect: { hydration: 38, yieldsEmptyItemId: 'item_empty_glass_bottle' } }),
  item_cattail_flatbread: std('item_cattail_flatbread', 'Cattail Flour Flatbread', 'CFB', 'food_water', 12, 0.18, 'Dense hearth-baked marsh root cake with long travel stability.', ['eat_trail_food'], ['cook_cattail_flour'], [], { shape: 'bread', primaryHex: '#a68253', secondaryHex: '#6e4e2d' }, { spoilageModel: { freshHours: 168, agingHours: 72, saltExtendedMult: 1.8, tempScalePer10C: 1.15 }, functionalEffect: { hp: 4, calories: 250, hydration: -6 } }),
  item_canned_goods: std('item_canned_goods', 'Sealed Canned Goods', 'CNG', 'food_water', 8, 0.48, 'Pre-quarantine tin ration; yields an Empty Tin Can once opened.', ['eat_ration', 'yield_empty_tin_can'], ['house_kitchen', 'grocery_shelf'], [{ itemId: 'item_empty_tin_can', min: 1, max: 1 }], { shape: 'can', primaryHex: '#8d5240', secondaryHex: '#bdbab2' }, { functionalEffect: { hp: 8, calories: 340, hydration: 22, yieldsEmptyItemId: 'item_empty_tin_can' } }),
  item_emergency_ration_brick: std('item_emergency_ration_brick', 'Emergency Ration Brick', 'ERB', 'food_water', 8, 0.4, 'High-density vacuum-packed survival block with multi-year shelf life.', ['eat_emergency'], ['crash_luggage', 'military_crate'], [], { shape: 'ration', primaryHex: '#8d7b52', secondaryHex: '#4f442d' }, { functionalEffect: { hp: 10, calories: 520, hydration: -8 } }),

  // === UTILITY, TOOLS & LIGHTING ===
  item_bow_drill: std('item_bow_drill', 'Bow Drill', 'BDR', 'tool_utility', 1, 0.45, 'Friction firestarter crafted from sticks and cordage.', ['ignite_campfire'], ['craft_tier0'], [{ itemId: 'item_green_stick', min: 1, max: 2 }], { shape: 'drill', primaryHex: '#8d6c49', secondaryHex: '#a68f63' }, { functionalEffect: { fuelMinutes: 2 } }),
  item_flint_and_steel: std('item_flint_and_steel', 'Flint & Steel', 'FNS', 'tool_utility', 1, 0.16, 'Reliable spark striker lasting dozens of wet-weather ignitions.', ['ignite_campfire', 'ignite_stove'], ['craft_flint_steel', 'campsite_loot'], [{ itemId: 'item_sharp_flint', min: 1, max: 1 }], { shape: 'stone', primaryHex: '#4a5054', secondaryHex: '#d48d3b' }),
  item_stormproof_matches: std('item_stormproof_matches', 'Stormproof Matches', 'MTC', 'tool_utility', 12, 0.04, 'Wax-dipped windproof matches lighting fires even in rain squalls.', ['ignite_in_storm'], ['crash_luggage', 'campsite_loot'], [], { shape: 'stick', primaryHex: '#9c7852', secondaryHex: '#b83e32' }),
  item_oil_lantern: std('item_oil_lantern', 'Oil Lantern', 'LNT', 'tool_utility', 1, 0.75, 'Warm fat- or fuel-burning lamp radiating slight heat and attracting night threats.', ['walk_light_warmth', 'signal_beacon'], ['craft_tier1', 'house_loot'], [{ itemId: 'item_scrap_steel', min: 1, max: 1 }, { itemId: 'item_empty_glass_bottle', min: 1, max: 1 }], { shape: 'lantern', primaryHex: '#5c5e5a', secondaryHex: '#f0b856' }, { functionalEffect: { warmthC: 0.9, fuelMinutes: 45 } }),
  item_headlamp: std('item_headlamp', 'Battery Headlamp', 'HDL', 'tool_utility', 1, 0.22, 'Hands-free beam leaving both hands free for rifles or breaching tools.', ['hands_free_light'], ['military_crate', 'quarry_loot'], [{ itemId: 'item_electronics_scrap', min: 1, max: 1 }, { itemId: 'item_copper_wire', min: 1, max: 1 }], { shape: 'headlamp', primaryHex: '#3b4247', secondaryHex: '#e6f0c9' }),
  item_wire_cutters: std('item_wire_cutters', 'Wire Cutters', 'WCT', 'tool_utility', 1, 0.42, 'Insulated jaws disarming tripwires and stripping copper cleanly.', ['disarm_tripwire', 'harvest_copper_conduit'], ['shed_toolbox', 'quarry_loot'], [{ itemId: 'item_scrap_steel', min: 1, max: 1 }], { shape: 'cutters', primaryHex: '#73787d', secondaryHex: '#a34a38' }),
  item_lockpick_set: std('item_lockpick_set', 'Lockpick Set', 'LCK', 'tool_utility', 1, 0.12, 'Tension wrench & rakes bypassing padlocks quietly.', ['bypass_padlock_quiet'], ['raider_cache', 'town_loot'], [{ itemId: 'item_springs', min: 1, max: 1 }], { shape: 'lockpick', primaryHex: '#8d969c', secondaryHex: '#3b3e42' }),
  item_wrench: std('item_wrench', 'Heavy Pipe Wrench', 'WRN', 'tool_utility', 1, 1.35, 'Dismantles vehicle parts, scrap scaffolds, and junction boxes.', ['dismantle_vehicles', 'melee_blunt'], ['shed_toolbox', 'car_loot'], [{ itemId: 'item_scrap_steel', min: 1, max: 2 }], { shape: 'wrench', primaryHex: '#63686c', secondaryHex: '#9e3e34' }, { meleeStats: { reachM: 1.8, swingArcDeg: 75, lightDamage: 22, heavyDamage: 40, lightStamina: 11, heavyStamina: 22, woundProfile: 'blunt', noiseDb: 58, maxDurability: 140, toolClass: 'wrench', windowSlatThrust: false, armorBreakPct: 0.15 } }),
  item_limestone_whetstone: std('item_limestone_whetstone', 'Limestone Whetstone', 'WHK', 'tool_utility', 1, 0.35, 'Dressed stone block restoring dull blade edges and cutting stamina cost.', ['sharpen_blades'], ['craft_from_limestone', 'shed_toolbox'], [{ itemId: 'item_limestone_shard', min: 1, max: 1 }], { shape: 'whetstone', primaryHex: '#aba698', secondaryHex: '#6e6a60' }, { functionalEffect: { edgeRestorePct: 45 } }),
  item_gun_cleaning_kit: std('item_gun_cleaning_kit', 'Gun Cleaning Kit', 'GCK', 'tool_utility', 1, 0.38, 'Oil, bore brush, and cloth rags restoring firearm reliability.', ['clear_jam', 'restore_weapon_condition'], ['gun_shop', 'craft_oil_rag'], [{ itemId: 'item_dirty_rags', min: 1, max: 1 }], { shape: 'oil_kit', primaryHex: '#596348', secondaryHex: '#b88e42' }, { functionalEffect: { jamClear: true, conditionRestorePct: 40 } }),
  item_filter_canister: std('item_filter_canister', 'Respirator Filter Canister', 'FLC', 'tool_utility', 4, 0.28, 'Swappable carbon cartridge filtering Ashfall radiation dust and fumes.', ['refill_respirator'], ['chemistry_bench', 'lab_crate'], [{ itemId: 'item_filter_charcoal', min: 1, max: 1 }, { itemId: 'item_empty_tin_can', min: 1, max: 1 }], { shape: 'filter', primaryHex: '#3c454a', secondaryHex: '#8d969c' }, { functionalEffect: { filterMinutes: 30 } }),
  item_geiger_counter: std('item_geiger_counter', 'Geiger Counter', 'GGR', 'tool_utility', 1, 0.55, 'Portable dosimeter producing dynamic clicks and exact mSv/h HUD readout.', ['measure_radiation'], ['lab_crate', 'ashfall_exclusion_zone'], [{ itemId: 'item_electronics_scrap', min: 1, max: 2 }, { itemId: 'item_copper_wire', min: 1, max: 1 }], { shape: 'geiger', primaryHex: '#b8943c', secondaryHex: '#2f3236' }),
  item_binoculars: std('item_binoculars', 'Field Binoculars', 'BNC', 'tool_utility', 1, 0.62, 'Optic glasses spotting raider patrols and safe routes from afar.', ['scout_distance'], ['watchtower', 'military_crate'], [{ itemId: 'item_empty_glass_bottle', min: 1, max: 1 }], { shape: 'binoculars', primaryHex: '#353a3e', secondaryHex: '#6c8a96' }),
  item_field_compass: std('item_field_compass', 'Field Compass', 'CMP', 'tool_utility', 1, 0.14, 'Liquid-damped brass bezel pinning exact bearings during whiteouts.', ['navigation_bearing'], ['crash_luggage', 'watchtower'], [{ itemId: 'item_brass_casings', min: 1, max: 1 }], { shape: 'compass', primaryHex: '#b38b42', secondaryHex: '#2b3033' }),

  // === LAYERED ARMOR, CLOTHING & EQUIPMENT ===
  item_thermal_longjohns: std('item_thermal_longjohns', 'Thermal Long-Johns', 'THL', 'armor_clothing', 1, 0.5, 'Warm knit base layer fitting beneath jackets and outer armor.', ['insulation_undersuit'], ['house_dresser', 'alpine_cache'], [{ itemId: 'item_dirty_rags', min: 2, max: 3 }], { shape: 'undersuit', primaryHex: '#6c5a4a', secondaryHex: '#42362b' }, { armorStats: { layer: 'undersuit', armorClass: 0, zoneCoverage: ['thorax', 'abdomen', 'arms', 'legs'], punctureResist: 0.05, bluntMitigation: 0.04, radProtection: 0.05, infectionResist: 0.05, cloWarmth: 1.15, waterproof: false, noisePenaltyDb: 0, stealthSightMult: 1.0 } }),
  item_hazmat_undersuit_std: std('item_hazmat_undersuit_std', 'Standard Hazmat Undersuit', 'HZU', 'armor_clothing', 1, 1.4, 'Sealed membrane undersuit (85% rad resistance) worn under outer vests.', ['rad_protection_layer'], ['lab_crate', 'craft_rubber_seam'], [{ itemId: 'item_rubber_sheet', min: 2, max: 3 }], { shape: 'undersuit', primaryHex: '#b89432', secondaryHex: '#3c4247' }, { armorStats: { layer: 'undersuit', armorClass: 1, zoneCoverage: ['thorax', 'abdomen', 'arms', 'legs'], punctureResist: 0.12, bluntMitigation: 0.05, radProtection: 0.85, infectionResist: 0.7, cloWarmth: 0.35, waterproof: true, noisePenaltyDb: 4, stealthSightMult: 1.18 } }),
  item_hazmat_undersuit_lead: std('item_hazmat_undersuit_lead', 'Heavy Lead-Lined Hazmat Suit', 'LZU', 'armor_clothing', 1, 4.8, 'Lead-foil inner containment layer blocking 96% radiation at high weight.', ['extreme_rad_protection'], ['ashfall_exclusion_zone', 'vault_locker'], [{ itemId: 'item_lead_ingot', min: 2, max: 2 }, { itemId: 'item_rubber_sheet', min: 2, max: 2 }], { shape: 'undersuit', primaryHex: '#7d6e42', secondaryHex: '#3b3e42' }, { armorStats: { layer: 'undersuit', armorClass: 2, zoneCoverage: ['thorax', 'abdomen', 'arms', 'legs'], punctureResist: 0.22, bluntMitigation: 0.16, radProtection: 0.96, infectionResist: 0.85, cloWarmth: 0.8, waterproof: true, noisePenaltyDb: 9, stealthSightMult: 1.25, staminaDrainMult: 1.18 } }),
  item_biomesh_liner: std('item_biomesh_liner', 'Bio-Mesh Liner', 'BML', 'armor_clothing', 1, 0.9, 'Breathable anti-spore undersuit guarding against marsh infections & splashes.', ['infection_protection'], ['lab_crate', 'ambulance_med'], [{ itemId: 'item_rubber_sheet', min: 1, max: 2 }], { shape: 'undersuit', primaryHex: '#4f736e', secondaryHex: '#2c423f' }, { armorStats: { layer: 'undersuit', armorClass: 1, zoneCoverage: ['thorax', 'abdomen', 'arms', 'legs'], punctureResist: 0.18, bluntMitigation: 0.08, radProtection: 0.3, infectionResist: 0.9, cloWarmth: 0.4, waterproof: true, noisePenaltyDb: 2, stealthSightMult: 0.98 } }),

  item_work_shirt: std('item_work_shirt', 'Canvas Work Shirt', 'WSH', 'armor_clothing', 1, 0.55, 'Breathable cotton shirt with modest scratch defense.', ['clothing_layer', 'tear_to_rags'], ['house_dresser'], [{ itemId: 'item_dirty_rags', min: 2, max: 3 }], { shape: 'shirt', primaryHex: '#5c6b78', secondaryHex: '#38424a' }, { armorStats: { layer: 'clothing', armorClass: 0, zoneCoverage: ['thorax', 'arms'], punctureResist: 0.08, bluntMitigation: 0.05, radProtection: 0.02, infectionResist: 0.05, cloWarmth: 0.35, waterproof: false, noisePenaltyDb: 0, stealthSightMult: 1.0 } }),
  item_quilted_jacket: std('item_quilted_jacket', 'Quilted Jacket', 'QJK', 'armor_clothing', 1, 1.1, 'Insulated diamond-stitched coat balancing mobility and warmth.', ['cold_protection', 'tear_to_rags'], ['house_dresser', 'town_loot'], [{ itemId: 'item_dirty_rags', min: 3, max: 4 }], { shape: 'coat', primaryHex: '#4c5942', secondaryHex: '#2e3628' }, { armorStats: { layer: 'clothing', armorClass: 1, zoneCoverage: ['thorax', 'abdomen', 'arms'], punctureResist: 0.16, bluntMitigation: 0.14, radProtection: 0.05, infectionResist: 0.08, cloWarmth: 0.95, waterproof: false, noisePenaltyDb: 1, stealthSightMult: 0.95 } }),
  item_insulated_parka: std('item_insulated_parka', 'Insulated Alpine Parka', 'PRK', 'armor_clothing', 1, 1.9, 'Down-filled expedition coat built for sub-zero ridge squalls.', ['extreme_cold_protection'], ['alpine_cache', 'watchtower'], [{ itemId: 'item_dirty_rags', min: 3, max: 5 }], { shape: 'coat', primaryHex: '#7d3a2c', secondaryHex: '#422018' }, { armorStats: { layer: 'clothing', armorClass: 1, zoneCoverage: ['head', 'thorax', 'abdomen', 'arms'], punctureResist: 0.18, bluntMitigation: 0.18, radProtection: 0.06, infectionResist: 0.1, cloWarmth: 1.75, waterproof: true, noisePenaltyDb: 3, stealthSightMult: 1.05 } }),
  item_rain_poncho: std('item_rain_poncho', 'Waterproof Rain Poncho', 'PNC', 'armor_clothing', 1, 0.35, 'Sealed outer slicker keeping layered wool and vests dry in downpours.', ['waterproof_outer_layers'], ['campsite_pack', 'crash_luggage'], [{ itemId: 'item_rubber_sheet', min: 1, max: 1 }], { shape: 'coat', primaryHex: '#596b59', secondaryHex: '#333d33' }, { armorStats: { layer: 'clothing', armorClass: 0, zoneCoverage: ['thorax', 'abdomen', 'arms'], punctureResist: 0.06, bluntMitigation: 0.02, radProtection: 0.08, infectionResist: 0.2, cloWarmth: 0.2, waterproof: true, noisePenaltyDb: 3, stealthSightMult: 0.96 } }),
  item_canvas_cargo_pants: std('item_canvas_cargo_pants', 'Canvas Cargo Pants', 'CRG', 'armor_clothing', 1, 0.75, 'Pocketed utility trousers with mild brush protection.', ['clothing_legs', 'storage_pockets'], ['house_dresser'], [{ itemId: 'item_dirty_rags', min: 2, max: 3 }], { shape: 'pants', primaryHex: '#635948', secondaryHex: '#3d372c' }, { armorStats: { layer: 'clothing', armorClass: 0, zoneCoverage: ['legs'], punctureResist: 0.12, bluntMitigation: 0.06, radProtection: 0.02, infectionResist: 0.05, cloWarmth: 0.45, waterproof: false, noisePenaltyDb: 0, stealthSightMult: 0.98, storageSlots: 2 } }),
  item_leather_chaps: std('item_leather_chaps', 'Reinforced Leather Chaps', 'CHP', 'armor_clothing', 1, 1.35, 'Heavy hide leg armor blunting thorns, bites, and low slashes.', ['leg_bleed_protection'], ['craft_leather', 'ranch_loot'], [{ itemId: 'item_tanned_leather', min: 2, max: 2 }], { shape: 'pants', primaryHex: '#6e452b', secondaryHex: '#3f2718' }, { armorStats: { layer: 'clothing', armorClass: 2, zoneCoverage: ['legs'], punctureResist: 0.38, bluntMitigation: 0.22, radProtection: 0.06, infectionResist: 0.2, cloWarmth: 0.55, waterproof: true, noisePenaltyDb: 2, stealthSightMult: 0.98 } }),
  item_ghillie_brush_wrap: std('item_ghillie_brush_wrap', 'Ghillie Brush Wrap', 'GHL', 'armor_clothing', 1, 1.2, 'Woven fiber camouflage slashing AI detection range inside forests & bogs.', ['stealth_camouflage'], ['craft_thatch_rope', 'sniper_cache'], [{ itemId: 'item_thatch_fiber', min: 4, max: 6 }], { shape: 'coat', primaryHex: '#4f5e3e', secondaryHex: '#303b25' }, { armorStats: { layer: 'clothing', armorClass: 0, zoneCoverage: ['head', 'thorax', 'arms'], punctureResist: 0.08, bluntMitigation: 0.05, radProtection: 0.02, infectionResist: 0.05, cloWarmth: 0.45, waterproof: false, noisePenaltyDb: -2, stealthSightMult: 0.55 } }),

  item_padded_rawhide_vest: std('item_padded_rawhide_vest', 'Padded Rawhide Vest', 'RHV', 'armor_clothing', 1, 1.8, 'Class 1 cured-hide jerkin shrugging off infected scratches.', ['outer_armor_c1'], ['craft_tier1'], [{ itemId: 'item_rawhide', min: 2, max: 2 }], { shape: 'vest', primaryHex: '#8d6448', secondaryHex: '#4f3726' }, { armorStats: { layer: 'outer_armor', armorClass: 1, zoneCoverage: ['thorax', 'abdomen'], punctureResist: 0.28, bluntMitigation: 0.22, radProtection: 0.04, infectionResist: 0.12, cloWarmth: 0.5, waterproof: false, noisePenaltyDb: 1, stealthSightMult: 0.98 } }),
  item_quilted_gambeson: std('item_quilted_gambeson', 'Quilted Gambeson', 'GMB', 'armor_clothing', 1, 2.2, 'Layered dense padding soaking blunt blows and winter chill.', ['outer_armor_c2'], ['craft_cloth_padding'], [{ itemId: 'item_dirty_rags', min: 3, max: 4 }], { shape: 'vest', primaryHex: '#635c4d', secondaryHex: '#38342b' }, { armorStats: { layer: 'outer_armor', armorClass: 2, zoneCoverage: ['thorax', 'abdomen', 'arms'], punctureResist: 0.34, bluntMitigation: 0.42, radProtection: 0.06, infectionResist: 0.15, cloWarmth: 1.0, waterproof: false, noisePenaltyDb: 1, stealthSightMult: 0.96 } }),
  item_scrap_tire_cuirass: std('item_scrap_tire_cuirass', 'Scrap Tire Cuirass', 'STC', 'armor_clothing', 1, 3.0, 'Vulcanized tread plates stopping claws and small-caliber fragments.', ['outer_armor_c2'], ['craft_rubber_rope'], [{ itemId: 'item_rubber_sheet', min: 2, max: 2 }], { shape: 'vest', primaryHex: '#33363b', secondaryHex: '#595f66' }, { armorStats: { layer: 'outer_armor', armorClass: 2, zoneCoverage: ['thorax', 'abdomen'], punctureResist: 0.45, bluntMitigation: 0.48, radProtection: 0.14, infectionResist: 0.35, cloWarmth: 0.35, waterproof: true, noisePenaltyDb: 3, stealthSightMult: 1.0 } }),
  item_leather_brigandine: std('item_leather_brigandine', 'Riveted Leather Brigandine', 'BRG', 'armor_clothing', 1, 3.8, 'Class 3 steel-studded leather torso rig popular with Basin raiders.', ['outer_armor_c3'], ['forge_leather_craft', 'raider_cache'], [{ itemId: 'item_tanned_leather', min: 2, max: 2 }, { itemId: 'item_scrap_steel', min: 2, max: 2 }], { shape: 'vest', primaryHex: '#5c3c28', secondaryHex: '#73797e' }, { armorStats: { layer: 'outer_armor', armorClass: 3, zoneCoverage: ['thorax', 'abdomen'], punctureResist: 0.62, bluntMitigation: 0.48, radProtection: 0.1, infectionResist: 0.25, cloWarmth: 0.55, waterproof: true, noisePenaltyDb: 5, stealthSightMult: 1.02 } }),
  item_riot_vest: std('item_riot_vest', 'Riot Control Vest', 'ROT', 'armor_clothing', 1, 4.1, 'Class 3 rigid polycarbonate torso shell tuned against melee mobs.', ['outer_armor_c3'], ['checkpoint_loot', 'town_police'], [{ itemId: 'item_rubber_sheet', min: 1, max: 2 }, { itemId: 'item_kevlar_weave', min: 1, max: 1 }], { shape: 'vest', primaryHex: '#2c3238', secondaryHex: '#59636c' }, { armorStats: { layer: 'outer_armor', armorClass: 3, zoneCoverage: ['thorax', 'abdomen', 'arms'], punctureResist: 0.68, bluntMitigation: 0.65, radProtection: 0.08, infectionResist: 0.4, cloWarmth: 0.25, waterproof: true, noisePenaltyDb: 6, stealthSightMult: 1.05 } }),
  item_boiler_plate_rig: std('item_boiler_plate_rig', 'Boiler-Plate Rig', 'BPR', 'armor_clothing', 1, 5.8, 'Heavy riveted scrap armor turning pistol and shotgun pellets aside.', ['outer_armor_c3'], ['forge_scrap_plate'], [{ itemId: 'item_scrap_steel', min: 3, max: 4 }], { shape: 'vest', primaryHex: '#524f4c', secondaryHex: '#8d6447' }, { armorStats: { layer: 'outer_armor', armorClass: 3, zoneCoverage: ['thorax', 'abdomen'], punctureResist: 0.66, bluntMitigation: 0.54, radProtection: 0.22, infectionResist: 0.2, cloWarmth: 0.15, waterproof: true, noisePenaltyDb: 11, stealthSightMult: 1.12, staminaDrainMult: 1.12 } }),
  item_ceramic_plate_carrier: std('item_ceramic_plate_carrier', 'Ceramic Plate Carrier', 'CPC', 'armor_clothing', 1, 6.2, 'Class 4 rifle-rated carrier stopping intermediate FMJ rounds cleanly.', ['outer_armor_c4'], ['military_crate', 'craft_ceramic_kevlar'], [{ itemId: 'item_ceramic_shard', min: 2, max: 2 }, { itemId: 'item_kevlar_weave', min: 2, max: 2 }], { shape: 'vest', primaryHex: '#565c48', secondaryHex: '#2e3326' }, { armorStats: { layer: 'outer_armor', armorClass: 4, zoneCoverage: ['thorax', 'abdomen'], punctureResist: 0.82, bluntMitigation: 0.62, radProtection: 0.14, infectionResist: 0.2, cloWarmth: 0.3, waterproof: false, noisePenaltyDb: 6, stealthSightMult: 1.06, staminaDrainMult: 1.12 } }),
  item_welded_steel_breastplate: std('item_welded_steel_breastplate', 'Welded Steel Breastplate', 'WSB', 'armor_clothing', 1, 8.4, 'Heavy Class 4 forge cuirass; loud and tiring yet shrugs off bursts.', ['outer_armor_c4'], ['forge_anvil_craft'], [{ itemId: 'item_iron_ingot', min: 2, max: 3 }, { itemId: 'item_scrap_steel', min: 2, max: 2 }], { shape: 'vest', primaryHex: '#464d54', secondaryHex: '#737d85' }, { armorStats: { layer: 'outer_armor', armorClass: 4, zoneCoverage: ['thorax', 'abdomen'], punctureResist: 0.84, bluntMitigation: 0.72, radProtection: 0.28, infectionResist: 0.3, cloWarmth: 0.15, waterproof: true, noisePenaltyDb: 15, stealthSightMult: 1.18, staminaDrainMult: 1.24 } }),
  item_composite_patrol_armor: std('item_composite_patrol_armor', 'Composite Patrol Armor', 'CPA', 'armor_clothing', 1, 7.6, 'Class 5 laminate patrol carrier protecting vitals from heavy rifles.', ['outer_armor_c5'], ['military_crate', 'vault_locker'], [{ itemId: 'item_ceramic_shard', min: 2, max: 3 }, { itemId: 'item_kevlar_weave', min: 2, max: 3 }], { shape: 'vest', primaryHex: '#3f474d', secondaryHex: '#6c757d' }, { armorStats: { layer: 'outer_armor', armorClass: 5, zoneCoverage: ['thorax', 'abdomen'], punctureResist: 0.9, bluntMitigation: 0.74, radProtection: 0.2, infectionResist: 0.28, cloWarmth: 0.4, waterproof: true, noisePenaltyDb: 8, stealthSightMult: 1.08, staminaDrainMult: 1.18 } }),
  item_exclusion_hardplate_rig: std('item_exclusion_hardplate_rig', 'Exclusion Hard-Plate Rig', 'EHP', 'armor_clothing', 1, 10.2, 'Rare Class 6 containment assault armor with maximum ballistic stopping power.', ['outer_armor_c6'], ['ashfall_exclusion_zone', 'basin_lab_bunker'], [{ itemId: 'item_ceramic_shard', min: 3, max: 4 }, { itemId: 'item_iron_ingot', min: 2, max: 2 }], { shape: 'vest', primaryHex: '#3b3d38', secondaryHex: '#b89438' }, { armorStats: { layer: 'outer_armor', armorClass: 6, zoneCoverage: ['thorax', 'abdomen', 'arms'], punctureResist: 0.95, bluntMitigation: 0.84, radProtection: 0.42, infectionResist: 0.55, cloWarmth: 0.55, waterproof: true, noisePenaltyDb: 13, stealthSightMult: 1.2, staminaDrainMult: 1.28 } }),

  item_cloth_cap: std('item_cloth_cap', 'Cloth Cap', 'CAP', 'armor_clothing', 1, 0.14, 'Simple wool brim blocking wind and light rain.', ['warmth_head'], ['house_dresser'], [{ itemId: 'item_dirty_rags', min: 1, max: 1 }], { shape: 'helmet', primaryHex: '#5c584f', secondaryHex: '#38352f' }, { armorStats: { layer: 'helmet', armorClass: 0, zoneCoverage: ['head'], punctureResist: 0.04, bluntMitigation: 0.04, radProtection: 0.02, infectionResist: 0.02, cloWarmth: 0.22, waterproof: false, noisePenaltyDb: 0, stealthSightMult: 0.98 } }),
  item_hard_hat: std('item_hard_hat', 'Industrial Hard Hat', 'HHT', 'armor_clothing', 1, 0.45, 'Ribbed fiberglass shell blunting falling rubble and clubs.', ['head_blunt_protection'], ['quarry_loot', 'miner_infected'], [{ itemId: 'item_scrap_steel', min: 1, max: 1 }], { shape: 'helmet', primaryHex: '#c7a438', secondaryHex: '#595035' }, { armorStats: { layer: 'helmet', armorClass: 1, zoneCoverage: ['head'], punctureResist: 0.18, bluntMitigation: 0.46, radProtection: 0.04, infectionResist: 0.08, cloWarmth: 0.1, waterproof: true, noisePenaltyDb: 1, stealthSightMult: 1.06 } }),
  item_welding_mask: std('item_welding_mask', 'Welding Mask', 'WLM', 'armor_clothing', 1, 0.95, 'Shields face from sparks & debris; narrows peripheral vision.', ['face_spark_shield'], ['quarry_loot', 'shed_toolbox'], [{ itemId: 'item_scrap_steel', min: 1, max: 2 }], { shape: 'helmet', primaryHex: '#383c40', secondaryHex: '#1f2326' }, { armorStats: { layer: 'facewear', armorClass: 2, zoneCoverage: ['head'], punctureResist: 0.35, bluntMitigation: 0.4, radProtection: 0.12, infectionResist: 0.25, cloWarmth: 0.15, waterproof: true, noisePenaltyDb: 2, stealthSightMult: 1.04, fovNarrowDeg: 18 } }),
  item_motorcycle_helmet: std('item_motorcycle_helmet', 'Motorcycle Helmet', 'MCH', 'armor_clothing', 1, 1.45, 'Full-face composite shell dampening head impacts strongly.', ['head_full_protection'], ['town_loot', 'raider_cache'], [{ itemId: 'item_rubber_sheet', min: 1, max: 1 }], { shape: 'helmet', primaryHex: '#3b4248', secondaryHex: '#8d362c' }, { armorStats: { layer: 'helmet', armorClass: 2, zoneCoverage: ['head'], punctureResist: 0.42, bluntMitigation: 0.58, radProtection: 0.08, infectionResist: 0.25, cloWarmth: 0.35, waterproof: true, noisePenaltyDb: 2, stealthSightMult: 1.02, fovNarrowDeg: 10 } }),
  item_steel_kettle_helm: std('item_steel_kettle_helm', 'Steel Kettle Helm', 'KTH', 'armor_clothing', 1, 1.65, 'Wide-brimmed forged dome turning shrapnel and overhead blows.', ['head_armor_c3'], ['forge_anvil_craft'], [{ itemId: 'item_iron_ingot', min: 1, max: 2 }], { shape: 'helmet', primaryHex: '#596066', secondaryHex: '#33383d' }, { armorStats: { layer: 'helmet', armorClass: 3, zoneCoverage: ['head'], punctureResist: 0.65, bluntMitigation: 0.55, radProtection: 0.1, infectionResist: 0.08, cloWarmth: 0.08, waterproof: true, noisePenaltyDb: 4, stealthSightMult: 1.04 } }),
  item_ballistic_highcut_helmet: std('item_ballistic_highcut_helmet', 'Ballistic High-Cut Helmet', 'BHC', 'armor_clothing', 1, 1.4, 'Class 4 tactical helmet with headset clearance and crisp FOV.', ['head_armor_c4'], ['military_crate', 'vault_locker'], [{ itemId: 'item_kevlar_weave', min: 1, max: 2 }], { shape: 'helmet', primaryHex: '#4f5646', secondaryHex: '#2c3027' }, { armorStats: { layer: 'helmet', armorClass: 4, zoneCoverage: ['head'], punctureResist: 0.78, bluntMitigation: 0.6, radProtection: 0.1, infectionResist: 0.12, cloWarmth: 0.25, waterproof: true, noisePenaltyDb: 1, stealthSightMult: 1.0 } }),
  item_dual_filter_respirator: std('item_dual_filter_respirator', 'Dual-Filter Respirator', 'RSP', 'armor_clothing', 1, 0.75, 'Sealed gas mask consuming swappable Filter Canisters in Ashfall & toxic pools.', ['blocks_toxic_ash_rad_dust'], ['lab_crate', 'ashfall_exclusion_zone'], [{ itemId: 'item_rubber_sheet', min: 1, max: 2 }], { shape: 'respirator', primaryHex: '#353a3e', secondaryHex: '#737d85' }, { armorStats: { layer: 'facewear', armorClass: 1, zoneCoverage: ['head'], punctureResist: 0.18, bluntMitigation: 0.15, radProtection: 0.55, infectionResist: 0.9, cloWarmth: 0.2, waterproof: true, noisePenaltyDb: 3, stealthSightMult: 1.02, fovNarrowDeg: 14, requiresFilter: true } }),

  item_work_gloves: std('item_work_gloves', 'Leather Work Gloves', 'WGL', 'armor_clothing', 1, 0.22, 'Prevents splinters/flint cuts and speeds outdoor gathering.', ['prevent_harvest_cuts', 'gather_speed_bonus'], ['house_dresser', 'shed_toolbox'], [{ itemId: 'item_tanned_leather', min: 1, max: 1 }], { shape: 'gloves', primaryHex: '#9e7a4c', secondaryHex: '#634828' }, { armorStats: { layer: 'gloves', armorClass: 0, zoneCoverage: ['arms'], punctureResist: 0.15, bluntMitigation: 0.08, radProtection: 0.02, infectionResist: 0.15, cloWarmth: 0.22, waterproof: false, noisePenaltyDb: 0, stealthSightMult: 1.0 } }),
  item_leather_gauntlets: std('item_leather_gauntlets', 'Leather Gauntlets', 'LGT', 'armor_clothing', 1, 0.5, 'Heavy forearm bracers deflecting slashes and wolf bites.', ['arm_bleed_protection'], ['craft_leather'], [{ itemId: 'item_tanned_leather', min: 1, max: 2 }], { shape: 'gloves', primaryHex: '#633e26', secondaryHex: '#382315' }, { armorStats: { layer: 'gloves', armorClass: 2, zoneCoverage: ['arms'], punctureResist: 0.4, bluntMitigation: 0.28, radProtection: 0.05, infectionResist: 0.22, cloWarmth: 0.35, waterproof: true, noisePenaltyDb: 1, stealthSightMult: 1.0 } }),
  item_insulated_mittens: std('item_insulated_mittens', 'Insulated Mittens', 'MTN', 'armor_clothing', 1, 0.34, 'Thick wool-lined mitts fighting frostbite on high ridges.', ['extreme_hand_warmth'], ['alpine_cache'], [{ itemId: 'item_dirty_rags', min: 2, max: 2 }], { shape: 'gloves', primaryHex: '#785046', secondaryHex: '#cfc9bc' }, { armorStats: { layer: 'gloves', armorClass: 0, zoneCoverage: ['arms'], punctureResist: 0.06, bluntMitigation: 0.1, radProtection: 0.02, infectionResist: 0.05, cloWarmth: 0.65, waterproof: false, noisePenaltyDb: 0, stealthSightMult: 1.0 } }),
  item_hiking_boots: std('item_hiking_boots', 'Hiking Boots', 'HKB', 'armor_clothing', 1, 1.1, 'Balanced ankle-support boots ideal for talus ridges and long roads.', ['foot_protection'], ['crash_luggage', 'house_dresser'], [{ itemId: 'item_tanned_leather', min: 1, max: 1 }], { shape: 'boots', primaryHex: '#6e4e35', secondaryHex: '#38291d' }, { armorStats: { layer: 'boots', armorClass: 1, zoneCoverage: ['legs'], punctureResist: 0.22, bluntMitigation: 0.18, radProtection: 0.04, infectionResist: 0.15, cloWarmth: 0.35, waterproof: false, noisePenaltyDb: 2, stealthSightMult: 1.0 } }),
  item_steel_toe_boots: std('item_steel_toe_boots', 'Steel-Toe Industrial Boots', 'STB', 'armor_clothing', 1, 1.75, 'Hard stomp damage bonus; loud clack on concrete & metal.', ['stomp_damage_bonus', 'foot_armor'], ['quarry_loot', 'miner_infected'], [{ itemId: 'item_rubber_sheet', min: 1, max: 1 }, { itemId: 'item_scrap_steel', min: 1, max: 1 }], { shape: 'boots', primaryHex: '#3b3835', secondaryHex: '#73797e' }, { armorStats: { layer: 'boots', armorClass: 2, zoneCoverage: ['legs'], punctureResist: 0.38, bluntMitigation: 0.42, radProtection: 0.08, infectionResist: 0.3, cloWarmth: 0.3, waterproof: true, noisePenaltyDb: 6, stealthSightMult: 1.06, stompDamageBonus: 14 } }),
  item_rubber_marsh_boots: std('item_rubber_marsh_boots', 'Rubber Marsh Boots', 'RMB', 'armor_clothing', 1, 1.45, 'Knee-high waterproof boots eliminating boot rot in Peat Bog & Mire.', ['waterproof_feet', 'bog_infection_resist'], ['peat_bog_mire', 'craft_rubber'], [{ itemId: 'item_rubber_sheet', min: 2, max: 2 }], { shape: 'boots', primaryHex: '#424d3e', secondaryHex: '#252b23' }, { armorStats: { layer: 'boots', armorClass: 1, zoneCoverage: ['legs'], punctureResist: 0.25, bluntMitigation: 0.18, radProtection: 0.14, infectionResist: 0.85, cloWarmth: 0.28, waterproof: true, noisePenaltyDb: 3, stealthSightMult: 0.98 } }),

  item_bandolier: std('item_bandolier', 'Leather Bandolier', 'BND', 'armor_clothing', 1, 0.55, 'Cross-chest ammo sling adding 4 quick slots with zero stamina penalty.', ['storage_slots_4'], ['gun_shop', 'raider_cache'], [{ itemId: 'item_tanned_leather', min: 1, max: 1 }], { shape: 'pack', primaryHex: '#6c482e', secondaryHex: '#c49d4b' }, { armorStats: { layer: 'rig', armorClass: 0, zoneCoverage: ['thorax'], punctureResist: 0.06, bluntMitigation: 0.04, radProtection: 0, infectionResist: 0, cloWarmth: 0.08, waterproof: false, noisePenaltyDb: 1, stealthSightMult: 1.0, storageSlots: 4 } }),
  item_scrap_chest_rig: std('item_scrap_chest_rig', 'Scrap Chest Rig', 'SCR', 'armor_clothing', 1, 1.2, 'Stitched canvas & strap rig holding +6 slots for field scavengers.', ['storage_slots_6'], ['craft_cloth_rope'], [{ itemId: 'item_dirty_rags', min: 2, max: 2 }], { shape: 'pack', primaryHex: '#595e4c', secondaryHex: '#33362b' }, { armorStats: { layer: 'rig', armorClass: 1, zoneCoverage: ['thorax'], punctureResist: 0.12, bluntMitigation: 0.1, radProtection: 0.02, infectionResist: 0.05, cloWarmth: 0.15, waterproof: false, noisePenaltyDb: 2, stealthSightMult: 1.0, storageSlots: 6 } }),
  item_leather_satchel: std('item_leather_satchel', 'Leather Satchel', 'STC', 'armor_clothing', 1, 0.9, 'Weather-resistant courier bag adding +8 inventory slots.', ['storage_slots_8'], ['craft_leather', 'town_loot'], [{ itemId: 'item_tanned_leather', min: 2, max: 2 }], { shape: 'pack', primaryHex: '#7d4f30', secondaryHex: '#4a2e1c' }, { armorStats: { layer: 'backpack', armorClass: 0, zoneCoverage: ['thorax'], punctureResist: 0.05, bluntMitigation: 0.05, radProtection: 0, infectionResist: 0, cloWarmth: 0.1, waterproof: true, noisePenaltyDb: 1, stealthSightMult: 1.0, storageSlots: 8 } }),
  item_hiking_pack: std('item_hiking_pack', 'Trail Hiking Pack', 'HPK', 'armor_clothing', 1, 1.7, 'Internal-frame expedition pack adding +12 inventory slots.', ['storage_slots_12'], ['campsite_pack', 'watchtower'], [{ itemId: 'item_dirty_rags', min: 3, max: 3 }], { shape: 'pack', primaryHex: '#4c6659', secondaryHex: '#2c3d35' }, { armorStats: { layer: 'backpack', armorClass: 0, zoneCoverage: ['thorax'], punctureResist: 0.06, bluntMitigation: 0.08, radProtection: 0, infectionResist: 0, cloWarmth: 0.15, waterproof: true, noisePenaltyDb: 2, stealthSightMult: 1.04, storageSlots: 12, staminaDrainMult: 1.06 } }),
  item_military_frame_pack: std('item_military_frame_pack', 'Military Frame Pack', 'MFP', 'armor_clothing', 1, 2.8, 'Heavy external-frame ruck adding +20 slots at clear stamina/profile cost.', ['storage_slots_20'], ['military_crate', 'vault_locker'], [{ itemId: 'item_scrap_steel', min: 1, max: 2 }, { itemId: 'item_kevlar_weave', min: 1, max: 1 }], { shape: 'pack', primaryHex: '#4a5242', secondaryHex: '#292e25' }, { armorStats: { layer: 'backpack', armorClass: 1, zoneCoverage: ['thorax'], punctureResist: 0.14, bluntMitigation: 0.12, radProtection: 0.04, infectionResist: 0.08, cloWarmth: 0.2, waterproof: true, noisePenaltyDb: 4, stealthSightMult: 1.15, storageSlots: 20, staminaDrainMult: 1.16 } }),

  // === MELEE WEAPONS ===
  item_bone_shiv: std('item_bone_shiv', 'Bone Shiv', 'BSH', 'melee_weapon', 1, 0.25, 'Quick carved femur blade for close stabs and emergency skinning.', ['melee_pierce', 'skin_carcass'], ['craft_bone'], [{ itemId: 'item_bone', min: 1, max: 1 }], { shape: 'knife', primaryHex: '#dfd9cb', secondaryHex: '#6c5238' }, { meleeStats: { reachM: 1.55, swingArcDeg: 55, lightDamage: 18, heavyDamage: 32, lightStamina: 7, heavyStamina: 15, woundProfile: 'pierce', noiseDb: 30, maxDurability: 55, toolClass: 'knife', windowSlatThrust: false, skinningSpeedMult: 1.0 } }),
  item_heavy_club: std('item_heavy_club', 'Heavy Club', 'CLB', 'melee_weapon', 1, 1.8, 'Knotted hardwood bludgeon delivering bruising early stun.', ['melee_blunt', 'high_stagger'], ['craft_tier0'], [{ itemId: 'item_green_stick', min: 1, max: 2 }], { shape: 'club', primaryHex: '#735032', secondaryHex: '#422c1b' }, { meleeStats: { reachM: 1.85, swingArcDeg: 85, lightDamage: 24, heavyDamage: 46, lightStamina: 12, heavyStamina: 26, woundProfile: 'blunt', noiseDb: 48, maxDurability: 85, toolClass: 'hammer', windowSlatThrust: false, crippleChance: 0.22 } }),
  item_rebar_pipe: std('item_rebar_pipe', 'Rebar Pipe', 'RBP', 'melee_weapon', 1, 2.2, 'Deformed concrete reinforcement bar crushing armor and skulls.', ['melee_blunt', 'armor_break'], ['quarry_loot', 'forge_craft'], [{ itemId: 'item_scrap_steel', min: 1, max: 2 }], { shape: 'club', primaryHex: '#6c564a', secondaryHex: '#3d3029' }, { meleeStats: { reachM: 2.0, swingArcDeg: 78, lightDamage: 28, heavyDamage: 52, lightStamina: 13, heavyStamina: 26, woundProfile: 'blunt', noiseDb: 56, maxDurability: 180, toolClass: 'crowbar', windowSlatThrust: false, armorBreakPct: 0.2 } }),
  item_broken_bottle_shank: std('item_broken_bottle_shank', 'Broken Bottle Shank', 'BBS', 'melee_weapon', 1, 0.28, 'Jagged taped neck causing nasty bleed with fragile lifespan.', ['melee_slash_bleed'], ['craft_glass_tape'], [], { shape: 'knife', primaryHex: '#92b0b5', secondaryHex: '#7e8387' }, { meleeStats: { reachM: 1.5, swingArcDeg: 60, lightDamage: 20, heavyDamage: 30, lightStamina: 6, heavyStamina: 13, woundProfile: 'slash', noiseDb: 36, maxDurability: 22, toolClass: 'knife', windowSlatThrust: false } }),
  item_nail_studded_bat: std('item_nail_studded_bat', 'Nail-Studded Bat', 'NSB', 'melee_weapon', 1, 2.1, 'Hardwood bat driven with forged nails for bleed and stagger.', ['melee_blunt_pierce'], ['craft_carpentry'], [{ itemId: 'item_seasoned_pine', min: 1, max: 1 }, { itemId: 'item_nails', min: 2, max: 4 }], { shape: 'club', primaryHex: '#946c43', secondaryHex: '#6c7278' }, { meleeStats: { reachM: 2.0, swingArcDeg: 90, lightDamage: 32, heavyDamage: 58, lightStamina: 13, heavyStamina: 27, woundProfile: 'pierce', noiseDb: 54, maxDurability: 110, toolClass: 'hammer', windowSlatThrust: false, crippleChance: 0.28 } }),
  item_pocket_knife: std('item_pocket_knife', 'Pocket Knife', 'PKN', 'melee_weapon', 1, 0.14, 'Compact folding blade great for cordage, light carving, and skinning.', ['skin_carcass', 'quiet_cut'], ['house_dresser'], [{ itemId: 'item_scrap_steel', min: 1, max: 1 }], { shape: 'knife', primaryHex: '#9c9ea0', secondaryHex: '#6c422c' }, { meleeStats: { reachM: 1.45, swingArcDeg: 55, lightDamage: 16, heavyDamage: 28, lightStamina: 5, heavyStamina: 11, woundProfile: 'slash', noiseDb: 26, maxDurability: 90, toolClass: 'knife', windowSlatThrust: false, skinningSpeedMult: 1.15 } }),
  item_hunting_knife: std('item_hunting_knife', 'Hunting Knife', 'HKN', 'melee_weapon', 1, 0.34, 'Drop-point steel blade optimized for clean field dressing.', ['skin_carcass_fast', 'melee_slash'], ['gun_shop', 'forge_craft'], [{ itemId: 'item_iron_ingot', min: 1, max: 1 }], { shape: 'knife', primaryHex: '#b3b8bd', secondaryHex: '#593c28' }, { meleeStats: { reachM: 1.65, swingArcDeg: 68, lightDamage: 24, heavyDamage: 42, lightStamina: 7, heavyStamina: 15, woundProfile: 'slash', noiseDb: 30, maxDurability: 135, toolClass: 'knife', windowSlatThrust: false, skinningSpeedMult: 1.45, skinningYieldBonus: 1 } }),
  item_butcher_knife: std('item_butcher_knife', 'Butcher Knife', 'BKN', 'melee_weapon', 1, 0.42, 'Wide curved blade delivering top skinning speed and bonus meat yield.', ['skin_carcass_bonus', 'melee_slash'], ['house_kitchen', 'grocery_shelf'], [{ itemId: 'item_scrap_steel', min: 1, max: 1 }], { shape: 'knife', primaryHex: '#c2c7cc', secondaryHex: '#6e4e35' }, { meleeStats: { reachM: 1.7, swingArcDeg: 78, lightDamage: 26, heavyDamage: 44, lightStamina: 8, heavyStamina: 16, woundProfile: 'slash', noiseDb: 32, maxDurability: 120, toolClass: 'knife', windowSlatThrust: false, skinningSpeedMult: 1.75, skinningYieldBonus: 2 } }),
  item_survival_machete: std('item_survival_machete', 'Survival Machete', 'MCH', 'melee_weapon', 1, 0.72, 'Broad cleaving blade tearing brush, hemp, and unarmored rushes.', ['harvest_foliage', 'melee_cleave'], ['forge_craft', 'raider_cache'], [{ itemId: 'item_iron_ingot', min: 1, max: 1 }], { shape: 'knife', primaryHex: '#7d858c', secondaryHex: '#353a3e' }, { meleeStats: { reachM: 2.05, swingArcDeg: 105, lightDamage: 32, heavyDamage: 56, lightStamina: 10, heavyStamina: 21, woundProfile: 'slash', noiseDb: 42, maxDurability: 160, toolClass: 'knife', windowSlatThrust: false, maxTargets: 2, skinningSpeedMult: 1.3 } }),
  item_combat_trench_knife: std('item_combat_trench_knife', 'Combat Trench Knife', 'CTK', 'melee_weapon', 1, 0.46, 'Knuckle-guarded steel dagger punching cleanly through leather rigs.', ['melee_pierce_fast', 'skin_carcass'], ['military_crate'], [{ itemId: 'item_iron_ingot', min: 1, max: 1 }], { shape: 'knife', primaryHex: '#596066', secondaryHex: '#2f3236' }, { meleeStats: { reachM: 1.65, swingArcDeg: 62, lightDamage: 28, heavyDamage: 48, lightStamina: 7, heavyStamina: 15, woundProfile: 'pierce', noiseDb: 28, maxDurability: 170, toolClass: 'knife', windowSlatThrust: false, armorBreakPct: 0.15, skinningSpeedMult: 1.3 } }),
  item_framing_hammer: std('item_framing_hammer', 'Framing Hammer', 'FHM', 'melee_weapon', 1, 0.85, 'Essential carpentry hammer for upgrading walls and driving nails.', ['upgrade_walls', 'melee_blunt'], ['shed_toolbox', 'craft_carpentry'], [{ itemId: 'item_iron_ingot', min: 1, max: 1 }], { shape: 'hammer', primaryHex: '#6c7278', secondaryHex: '#9c734b' }, { meleeStats: { reachM: 1.75, swingArcDeg: 70, lightDamage: 22, heavyDamage: 40, lightStamina: 10, heavyStamina: 19, woundProfile: 'blunt', noiseDb: 62, maxDurability: 160, toolClass: 'hammer', windowSlatThrust: false } }),
  item_wood_splitting_axe: std('item_wood_splitting_axe', 'Wood Splitting Axe', 'WSA', 'melee_weapon', 1, 2.3, 'Heavy wedge-head axe felling logs quickly with deep timber cleave.', ['fell_trees_fast', 'breach_doors'], ['forge_craft', 'ranch_loot'], [{ itemId: 'item_iron_ingot', min: 1, max: 2 }], { shape: 'axe', primaryHex: '#63686c', secondaryHex: '#8d643f' }, { meleeStats: { reachM: 2.1, swingArcDeg: 88, lightDamage: 38, heavyDamage: 72, lightStamina: 16, heavyStamina: 32, woundProfile: 'slash', noiseDb: 62, maxDurability: 190, toolClass: 'axe', windowSlatThrust: false, armorBreakPct: 0.25 } }),
  item_sledgehammer: std('item_sledgehammer', 'Sledgehammer', 'SLD', 'melee_weapon', 1, 4.6, 'Massive demolition maul crushing concrete, locks, and armor legs.', ['demolish_concrete', 'cripple_legs', 'break_armor'], ['forge_anvil_craft', 'quarry_loot'], [{ itemId: 'item_iron_ingot', min: 2, max: 3 }, { itemId: 'item_hardwood_billet', min: 1, max: 1 }], { shape: 'hammer', primaryHex: '#464b52', secondaryHex: '#7d5634' }, { meleeStats: { reachM: 2.25, swingArcDeg: 95, lightDamage: 46, heavyDamage: 92, lightStamina: 22, heavyStamina: 44, woundProfile: 'blunt', noiseDb: 78, maxDurability: 240, toolClass: 'hammer', windowSlatThrust: false, crippleChance: 0.65, armorBreakPct: 0.45 } }),
  item_miners_pickaxe: std('item_miners_pickaxe', "Miner's Pickaxe", 'MPK', 'melee_weapon', 1, 2.9, 'Forged twin-point pick yielding peak ore and punching steel vests.', ['mine_ores_fast', 'armor_pierce'], ['forge_anvil_craft', 'alpine_cache'], [{ itemId: 'item_iron_ingot', min: 2, max: 2 }], { shape: 'pickaxe', primaryHex: '#596066', secondaryHex: '#8d643f' }, { meleeStats: { reachM: 2.05, swingArcDeg: 72, lightDamage: 34, heavyDamage: 66, lightStamina: 16, heavyStamina: 30, woundProfile: 'pierce', noiseDb: 72, maxDurability: 210, toolClass: 'pickaxe', windowSlatThrust: false, armorBreakPct: 0.4 } }),
  item_pitchfork: std('item_pitchfork', 'Ranch Pitchfork', 'PFK', 'melee_weapon', 1, 2.0, 'Long multi-tine polearm ideal for poking hordes through window slats.', ['window_slat_thrust', 'crowd_control'], ['ranch_loot', 'forge_craft'], [{ itemId: 'item_iron_ingot', min: 1, max: 1 }, { itemId: 'item_hardwood_billet', min: 1, max: 1 }], { shape: 'spear', primaryHex: '#6c7278', secondaryHex: '#946e47' }, { meleeStats: { reachM: 2.85, swingArcDeg: 45, lightDamage: 26, heavyDamage: 48, lightStamina: 11, heavyStamina: 22, woundProfile: 'pierce', noiseDb: 44, maxDurability: 145, toolClass: 'hand', windowSlatThrust: true, maxTargets: 2, blocksLungers: true } }),
  item_scrap_halberd: std('item_scrap_halberd', 'Forged Scrap Halberd', 'HLB', 'melee_weapon', 1, 3.1, 'Reach polearm uniting spear thrust through slats with chopping sweep.', ['window_slat_thrust', 'melee_cleave'], ['forge_anvil_craft'], [{ itemId: 'item_iron_ingot', min: 2, max: 2 }, { itemId: 'item_hardwood_billet', min: 1, max: 1 }], { shape: 'spear', primaryHex: '#5e646b', secondaryHex: '#5c4128' }, { meleeStats: { reachM: 3.05, swingArcDeg: 85, lightDamage: 38, heavyDamage: 74, lightStamina: 15, heavyStamina: 30, woundProfile: 'slash', noiseDb: 52, maxDurability: 190, toolClass: 'axe', windowSlatThrust: true, maxTargets: 2, blocksLungers: true, armorBreakPct: 0.25 } }),
  item_boar_spear: std('item_boar_spear', 'Winged Boar Spear', 'BSP', 'melee_weapon', 1, 2.3, 'Cross-lugged spear stopping lunging infected and wolves at arm’s length.', ['window_slat_thrust', 'block_lungers'], ['forge_anvil_craft'], [{ itemId: 'item_iron_ingot', min: 1, max: 2 }, { itemId: 'item_hardwood_billet', min: 1, max: 1 }], { shape: 'spear', primaryHex: '#8d969c', secondaryHex: '#6e4e35' }, { meleeStats: { reachM: 2.8, swingArcDeg: 38, lightDamage: 32, heavyDamage: 58, lightStamina: 11, heavyStamina: 23, woundProfile: 'pierce', noiseDb: 38, maxDurability: 175, toolClass: 'hand', windowSlatThrust: true, blocksLungers: true } }),

  // === FIREARMS ===
  item_pipe_pistol: std('item_pipe_pistol', 'Scrap Pipe Pistol', 'PPP', 'firearm', 1, 1.35, 'Crude bolt-locked tube gun; cheap to forge but prone to jams.', ['ranged_sidearm'], ['reloading_press_craft'], [{ itemId: 'item_scrap_steel', min: 1, max: 2 }, { itemId: 'item_springs', min: 1, max: 1 }], { shape: 'pistol', primaryHex: '#5c5852', secondaryHex: '#8d6447' }, { firearmStats: { caliber: '9mm', magCapacity: 1, fireMode: 'single', reloadSec: 2.3, muzzleVelocityMs: 280, loudnessDb: 132, baseJamChance: 0.14, recoilKick: 1.4, adsSway: 1.3, ejectsBrassItemId: 'item_brass_casings', supportedAmmoIds: ['item_ammo_9mm_subsonic', 'item_ammo_9mm_fmj', 'item_ammo_9mm_hp'], supportedAttachmentIds: ['item_att_oil_can_suppressor', 'item_att_foregrip_wrap'] } }),
  item_pipe_shotgun: std('item_pipe_shotgun', 'Break-Action Pipe Shotgun', 'PSG', 'firearm', 1, 2.4, 'Single-shot slam-fire 12ga tube with devastating close bark.', ['ranged_close_breach'], ['reloading_press_craft'], [{ itemId: 'item_scrap_steel', min: 2, max: 2 }], { shape: 'shotgun', primaryHex: '#524f4c', secondaryHex: '#6c4d34' }, { firearmStats: { caliber: '12ga', magCapacity: 1, fireMode: 'single', reloadSec: 2.6, muzzleVelocityMs: 340, loudnessDb: 148, baseJamChance: 0.12, recoilKick: 2.6, adsSway: 1.35, ejectsBrassItemId: 'item_brass_casings', supportedAmmoIds: ['item_ammo_12ga_buck', 'item_ammo_12ga_slug', 'item_ammo_12ga_flare'], supportedAttachmentIds: ['item_att_foregrip_wrap'] } }),
  item_black_powder_musket: std('item_black_powder_musket', 'Black-Powder Musket', 'MSK', 'firearm', 1, 4.1, 'Long smoothbore fouling gun firing cast lead balls with thunderous smoke.', ['ranged_primitive_heavy'], ['forge_reloading_craft'], [{ itemId: 'item_iron_ingot', min: 2, max: 2 }, { itemId: 'item_hardwood_billet', min: 1, max: 1 }], { shape: 'rifle', primaryHex: '#4f5457', secondaryHex: '#785032' }, { firearmStats: { caliber: 'black_powder', magCapacity: 1, fireMode: 'single', reloadSec: 5.5, muzzleVelocityMs: 390, loudnessDb: 154, baseJamChance: 0.1, recoilKick: 2.4, adsSway: 1.4, supportedAmmoIds: ['item_ammo_musket_ball'], supportedAttachmentIds: [], smokeCloudHeavy: true } }),
  item_22lr_plinking_pistol: std('item_22lr_plinking_pistol', '.22 LR Plinking Pistol', '22P', 'firearm', 1, 0.72, 'Whisper-quiet rimfire sidearm suited for rabbits, fowl, and stealth.', ['quiet_small_game_hunter'], ['house_dresser', 'gun_shop'], [{ itemId: 'item_scrap_steel', min: 1, max: 1 }, { itemId: 'item_springs', min: 1, max: 1 }], { shape: 'pistol', primaryHex: '#3f454a', secondaryHex: '#6c4e35' }, { firearmStats: { caliber: '22lr', magCapacity: 10, fireMode: 'semi', reloadSec: 1.5, muzzleVelocityMs: 320, loudnessDb: 108, baseJamChance: 0.04, recoilKick: 0.35, adsSway: 0.7, ejectsBrassItemId: 'item_brass_casings', supportedAmmoIds: ['item_ammo_22lr_subsonic', 'item_ammo_22lr_fmj'], supportedAttachmentIds: ['item_att_oil_can_suppressor', 'item_att_machined_suppressor', 'item_att_red_dot'] } }),
  item_357_wheel_revolver: std('item_357_wheel_revolver', '.357 Wheel Revolver', '357', 'firearm', 1, 1.15, 'Heavy cylinder revolver that never jams; loud mountain bark.', ['reliable_sidearm'], ['gun_shop', 'sheriff_corpse'], [{ itemId: 'item_iron_ingot', min: 1, max: 2 }], { shape: 'revolver', primaryHex: '#7d858c', secondaryHex: '#5c3c24' }, { firearmStats: { caliber: '357mag', magCapacity: 6, fireMode: 'semi', reloadSec: 3.1, muzzleVelocityMs: 420, loudnessDb: 146, baseJamChance: 0.0, neverJams: true, recoilKick: 1.8, adsSway: 0.9, supportedAmmoIds: ['item_ammo_357_fmj', 'item_ammo_357_hp'], supportedAttachmentIds: ['item_att_foregrip_wrap'] } }),
  item_semi_field_shotgun: std('item_semi_field_shotgun', 'Semi-Auto Field Shotgun', 'SFS', 'firearm', 1, 3.4, 'Gas-cycled 5-shell shotgun delivering fast buckshot follow-ups.', ['ranged_heavy_close'], ['gun_shop', 'raider_cache'], [{ itemId: 'item_scrap_steel', min: 2, max: 3 }, { itemId: 'item_springs', min: 1, max: 2 }], { shape: 'shotgun', primaryHex: '#353a3e', secondaryHex: '#6c4d34' }, { firearmStats: { caliber: '12ga', magCapacity: 5, fireMode: 'semi', reloadSec: 2.9, muzzleVelocityMs: 400, loudnessDb: 149, baseJamChance: 0.04, recoilKick: 2.2, adsSway: 1.0, ejectsBrassItemId: 'item_brass_casings', supportedAmmoIds: ['item_ammo_12ga_buck', 'item_ammo_12ga_slug', 'item_ammo_12ga_flare'], supportedAttachmentIds: ['item_att_red_dot', 'item_att_weapon_light', 'item_att_foregrip_wrap'] } }),
  item_bolt_308_rifle: std('item_bolt_308_rifle', 'Bolt-Action .308 Rifle', '308', 'firearm', 1, 3.9, 'Precision Basin rifle punching straight through Class 4 armor plates.', ['long_range_ap'], ['watchtower', 'gun_shop'], [{ itemId: 'item_iron_ingot', min: 2, max: 2 }, { itemId: 'item_springs', min: 1, max: 1 }], { shape: 'rifle', primaryHex: '#464d52', secondaryHex: '#755033' }, { firearmStats: { caliber: '308', magCapacity: 5, fireMode: 'bolt', reloadSec: 2.7, muzzleVelocityMs: 840, loudnessDb: 152, baseJamChance: 0.01, recoilKick: 2.1, adsSway: 0.85, ejectsBrassItemId: 'item_brass_casings', supportedAmmoIds: ['item_ammo_308_fmj', 'item_ammo_308_ap'], supportedAttachmentIds: ['item_att_machined_suppressor', 'item_att_scope_4x', 'item_att_recoil_comp'] } }),
  item_dmr_marksman_rifle: std('item_dmr_marksman_rifle', 'DMR Marksman Rifle', 'DMR', 'firearm', 1, 4.4, 'Semi-auto precision rifle with rapid sight recovery and high AP potential.', ['tactical_marksman'], ['military_crate', 'ashfall_exclusion_zone'], [{ itemId: 'item_iron_ingot', min: 2, max: 3 }, { itemId: 'item_springs', min: 2, max: 2 }], { shape: 'rifle', primaryHex: '#3b423c', secondaryHex: '#252925' }, { firearmStats: { caliber: '308', magCapacity: 10, fireMode: 'semi', reloadSec: 2.5, muzzleVelocityMs: 820, loudnessDb: 150, baseJamChance: 0.025, recoilKick: 1.65, adsSway: 0.8, ejectsBrassItemId: 'item_brass_casings', supportedAmmoIds: ['item_ammo_308_fmj', 'item_ammo_308_ap'], supportedAttachmentIds: ['item_att_machined_suppressor', 'item_att_scope_4x', 'item_att_red_dot', 'item_att_extended_mag', 'item_att_weapon_light', 'item_att_recoil_comp'] } }),

  // === AMMO VARIANTS ===
  item_ammo_22lr_subsonic: std('item_ammo_22lr_subsonic', '.22 LR Subsonic (×20)', '22S', 'ammo_variant', 60, 0.004, 'Ultra-quiet rimfire round with tiny acoustic radius.', ['ammo_stealth'], ['reloading_press_craft'], [{ itemId: 'item_lead_ingot', min: 1, max: 1, chance: 0.25 }], { shape: 'ammo', primaryHex: '#b89444', secondaryHex: '#5c6166' }, { ammoStats: { caliber: '22lr', variant: 'subsonic', damageMult: 0.9, velocityMult: 0.78, noiseMult: 0.42, armorPenClass: 0, bleedMult: 0.9 } }),
  item_ammo_22lr_fmj: std('item_ammo_22lr_fmj', '.22 LR Copper-Plated (×20)', '22F', 'ammo_variant', 60, 0.004, 'Standard hunting rimfire load.', ['ammo_hunting'], ['house_dresser', 'gun_shop'], [{ itemId: 'item_brass_casings', min: 1, max: 1, chance: 0.4 }], { shape: 'ammo', primaryHex: '#c49d4b', secondaryHex: '#b86c43' }, { ammoStats: { caliber: '22lr', variant: 'fmj_lead', damageMult: 1.0, velocityMult: 1.0, noiseMult: 1.0, armorPenClass: 0, bleedMult: 1.0 } }),
  item_ammo_9mm_subsonic: std('item_ammo_9mm_subsonic', '9mm Subsonic (×16)', '9SB', 'ammo_variant', 48, 0.012, 'Heavy slow bullet staying quiet behind a suppressor.', ['ammo_stealth'], ['reloading_press_craft'], [{ itemId: 'item_brass_casings', min: 1, max: 1, chance: 0.5 }], { shape: 'ammo', primaryHex: '#b89444', secondaryHex: '#4f5a63' }, { ammoStats: { caliber: '9mm', variant: 'subsonic', damageMult: 0.92, velocityMult: 0.76, noiseMult: 0.48, armorPenClass: 1, bleedMult: 1.0 } }),
  item_ammo_9mm_fmj: std('item_ammo_9mm_fmj', '9mm FMJ (×16)', '9FM', 'ammo_variant', 48, 0.012, 'Jacketed ball ammunition balanced for reliability.', ['ammo_standard'], ['gun_shop', 'raider_cache'], [{ itemId: 'item_brass_casings', min: 1, max: 1, chance: 0.5 }], { shape: 'ammo', primaryHex: '#c49d4b', secondaryHex: '#a36442' }, { ammoStats: { caliber: '9mm', variant: 'fmj_lead', damageMult: 1.0, velocityMult: 1.0, noiseMult: 1.0, armorPenClass: 2, bleedMult: 1.0 } }),
  item_ammo_9mm_hp: std('item_ammo_9mm_hp', '9mm Hollow-Point (×16)', '9HP', 'ammo_variant', 48, 0.012, 'Expanding cavity load devastating unarmored flesh and bleeds.', ['ammo_bleed'], ['reloading_press_craft', 'gun_shop'], [{ itemId: 'item_brass_casings', min: 1, max: 1, chance: 0.5 }], { shape: 'ammo', primaryHex: '#c49d4b', secondaryHex: '#a33c36' }, { ammoStats: { caliber: '9mm', variant: 'hollow_point', damageMult: 1.32, velocityMult: 0.95, noiseMult: 1.02, armorPenClass: 1, bleedMult: 1.65 } }),
  item_ammo_357_fmj: std('item_ammo_357_fmj', '.357 Magnum FMJ (×12)', '35F', 'ammo_variant', 36, 0.016, 'High-velocity magnum round cracking riot shells.', ['ammo_heavy_pistol'], ['gun_shop', 'sheriff_corpse'], [{ itemId: 'item_brass_casings', min: 1, max: 1, chance: 0.5 }], { shape: 'ammo', primaryHex: '#c9a652', secondaryHex: '#b3754a' }, { ammoStats: { caliber: '357mag', variant: 'fmj_lead', damageMult: 1.0, velocityMult: 1.0, noiseMult: 1.0, armorPenClass: 3, bleedMult: 1.1 } }),
  item_ammo_357_hp: std('item_ammo_357_hp', '.357 Magnum HP (×12)', '35H', 'ammo_variant', 36, 0.016, 'Heavy hollow-point stopping charging wolves and brutes.', ['ammo_stop_power'], ['reloading_press_craft'], [{ itemId: 'item_brass_casings', min: 1, max: 1, chance: 0.5 }], { shape: 'ammo', primaryHex: '#c9a652', secondaryHex: '#b83c32' }, { ammoStats: { caliber: '357mag', variant: 'hollow_point', damageMult: 1.36, velocityMult: 0.94, noiseMult: 1.04, armorPenClass: 2, bleedMult: 1.7 } }),
  item_ammo_12ga_buck: std('item_ammo_12ga_buck', '12ga Buckshot (×8)', '12B', 'ammo_variant', 24, 0.045, 'Nine-pellet spread clearing hallways and brush.', ['ammo_close_crowd'], ['gun_shop', 'raider_cache'], [{ itemId: 'item_brass_casings', min: 1, max: 1, chance: 0.4 }], { shape: 'ammo', primaryHex: '#9e3832', secondaryHex: '#c49d4b' }, { ammoStats: { caliber: '12ga', variant: 'buckshot', damageMult: 1.15, velocityMult: 0.92, noiseMult: 1.0, armorPenClass: 1, bleedMult: 1.4, knockbackMult: 1.35 } }),
  item_ammo_12ga_slug: std('item_ammo_12ga_slug', '12ga Solid Slug (×8)', '12S', 'ammo_variant', 24, 0.048, 'Heavy breaching slug smashing wooden doors and knocking back heavies.', ['ammo_door_breach'], ['reloading_press_craft', 'military_crate'], [{ itemId: 'item_brass_casings', min: 1, max: 1, chance: 0.4 }], { shape: 'ammo', primaryHex: '#3c5e46', secondaryHex: '#c49d4b' }, { ammoStats: { caliber: '12ga', variant: 'slug', damageMult: 1.28, velocityMult: 1.08, noiseMult: 1.05, armorPenClass: 3, bleedMult: 1.15, doorBreachMult: 2.4, knockbackMult: 1.8 } }),
  item_ammo_12ga_flare: std('item_ammo_12ga_flare', '12ga Flare Round (×4)', '12F', 'ammo_variant', 16, 0.038, 'Incendiary star igniting campfires and distracting midnight hordes.', ['ignite_fire', 'distract_horde'], ['watchtower', 'crash_luggage'], [], { shape: 'ammo', primaryHex: '#c7682c', secondaryHex: '#e6b84c' }, { ammoStats: { caliber: '12ga', variant: 'flare', damageMult: 0.45, velocityMult: 0.65, noiseMult: 0.8, armorPenClass: 0, bleedMult: 0.3, ignitesFire: true } }),
  item_ammo_308_fmj: std('item_ammo_308_fmj', '.308 FMJ (×10)', '30F', 'ammo_variant', 30, 0.025, 'Full-power hunting and service load defeating Class 3–4 vests.', ['ammo_long_range'], ['gun_shop', 'watchtower'], [{ itemId: 'item_brass_casings', min: 1, max: 1, chance: 0.5 }], { shape: 'ammo', primaryHex: '#c49d4b', secondaryHex: '#a36442' }, { ammoStats: { caliber: '308', variant: 'fmj_lead', damageMult: 1.0, velocityMult: 1.0, noiseMult: 1.0, armorPenClass: 4, bleedMult: 1.15 } }),
  item_ammo_308_ap: std('item_ammo_308_ap', '.308 Steel-Core AP (×10)', '30A', 'ammo_variant', 30, 0.027, 'Hardened penetrator piercing Class 5–6 containment plates.', ['ammo_armor_piercing'], ['reloading_press_craft', 'ashfall_exclusion_zone'], [{ itemId: 'item_brass_casings', min: 1, max: 1, chance: 0.5 }], { shape: 'ammo', primaryHex: '#c49d4b', secondaryHex: '#2f3236' }, { ammoStats: { caliber: '308', variant: 'armor_piercing', damageMult: 1.08, velocityMult: 1.08, noiseMult: 1.1, armorPenClass: 6, bleedMult: 1.0 } }),
  item_ammo_musket_ball: std('item_ammo_musket_ball', 'Cast Lead Musket Ball (×8)', 'MBL', 'ammo_variant', 32, 0.032, 'Round cast projectile loaded with black powder into smoothbore muskets.', ['ammo_primitive_heavy'], ['reloading_press_craft'], [{ itemId: 'item_lead_ingot', min: 1, max: 1, chance: 0.35 }], { shape: 'ammo', primaryHex: '#596066', secondaryHex: '#353a3e' }, { ammoStats: { caliber: 'black_powder', variant: 'fmj_lead', damageMult: 1.0, velocityMult: 1.0, noiseMult: 1.0, armorPenClass: 2, bleedMult: 1.35 } }),

  // === ATTACHMENTS ===
  item_att_oil_can_suppressor: std('item_att_oil_can_suppressor', 'Oil-Can Suppressor', 'OCS', 'attachment', 1, 0.36, 'Improvised tin-can baffle cutting muzzle bark until worn out (~18 shots).', ['muzzle_suppress_limited'], ['craft_tin_tape'], [{ itemId: 'item_empty_tin_can', min: 1, max: 1 }], { shape: 'suppressor', primaryHex: '#7d8287', secondaryHex: '#3f444a' }, { attachmentStats: { slot: 'muzzle', noiseMult: 0.55, durabilityShots: 18 } }),
  item_att_machined_suppressor: std('item_att_machined_suppressor', 'Machined Suppressor', 'MSP', 'attachment', 1, 0.44, 'Threaded steel baffle stack with durable acoustic suppression.', ['muzzle_suppress_durable'], ['military_crate', 'ashfall_exclusion_zone'], [{ itemId: 'item_iron_ingot', min: 1, max: 1 }], { shape: 'suppressor', primaryHex: '#2f3236', secondaryHex: '#596066' }, { attachmentStats: { slot: 'muzzle', noiseMult: 0.42, durabilityShots: 180 } }),
  item_att_red_dot: std('item_att_red_dot', 'Red-Dot Optic', 'RDT', 'attachment', 1, 0.22, 'Low-profile reflex sight accelerating target acquisition.', ['fast_ads_optic'], ['gun_shop', 'military_crate'], [{ itemId: 'item_electronics_scrap', min: 1, max: 1 }], { shape: 'optic', primaryHex: '#2c3033', secondaryHex: '#c9382e' }, { attachmentStats: { slot: 'optic', magnification: 1.25, swayMult: 0.86 } }),
  item_att_scope_4x: std('item_att_scope_4x', 'Hunting Scope (4×)', 'SC4', 'attachment', 1, 0.52, 'Magnified Basin optics for alpine and flatland precision shots.', ['magnified_optic_4x'], ['watchtower', 'gun_shop'], [{ itemId: 'item_empty_glass_bottle', min: 1, max: 1 }], { shape: 'optic', primaryHex: '#2c3033', secondaryHex: '#6c8a96' }, { attachmentStats: { slot: 'optic', magnification: 4.0, swayMult: 0.78 } }),
  item_att_weapon_light: std('item_att_weapon_light', 'Tape-Mount Weapon Light', 'WLT', 'attachment', 1, 0.26, 'Battery-fed rail beam cutting night interiors and fog.', ['weapon_mounted_light'], ['craft_tape_light', 'military_crate'], [{ itemId: 'item_electronics_scrap', min: 1, max: 1 }], { shape: 'headlamp', primaryHex: '#353a3e', secondaryHex: '#f0e6a8' }, { attachmentStats: { slot: 'light', batteryDrainPerMin: 2.0, lightRangeM: 22 } }),
  item_att_foregrip_wrap: std('item_att_foregrip_wrap', 'Foregrip / Leather Wrap', 'GRP', 'attachment', 1, 0.14, 'Tactile stock wrap reducing muzzle climb and wet-hand sway.', ['reduce_recoil_sway'], ['craft_leather_rope'], [{ itemId: 'item_tanned_leather', min: 1, max: 1, chance: 0.5 }], { shape: 'grip', primaryHex: '#6e452b', secondaryHex: '#3d2517' }, { attachmentStats: { slot: 'grip', recoilMult: 0.84, swayMult: 0.88 } }),
  item_att_extended_mag: std('item_att_extended_mag', 'Extended Magazine', 'EMG', 'attachment', 1, 0.3, 'Longer spring-fed box magazine adding extra rounds per reload.', ['increase_mag_capacity'], ['military_crate', 'reloading_press_craft'], [{ itemId: 'item_scrap_steel', min: 1, max: 1 }, { itemId: 'item_springs', min: 1, max: 1 }], { shape: 'mag', primaryHex: '#3b4045', secondaryHex: '#596066' }, { attachmentStats: { slot: 'mag', magBonusRounds: 5 } }),
  item_att_recoil_comp: std('item_att_recoil_comp', 'Recoil Compensator', 'RCM', 'attachment', 1, 0.24, 'Ported muzzle brake taming kick at slight loudness increase.', ['reduce_recoil_loud'], ['forge_reloading_craft', 'gun_shop'], [{ itemId: 'item_scrap_steel', min: 1, max: 1 }], { shape: 'suppressor', primaryHex: '#4f5459', secondaryHex: '#2b2e30' }, { attachmentStats: { slot: 'muzzle', recoilMult: 0.72, noiseMult: 1.16 } }),
};

// ---------------------------------------------------------------------------
// 4. DISMANTLING & BIOME-AWARE LOOT POOLS
// ---------------------------------------------------------------------------

function seededRng(seed: number): () => number {
  let s = (seed ^ 0x85ebca6b) >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Dismantles any item registered in `EXPANSION_ITEM_REGISTRY` into ~40–60% of its core materials.
 * `toolQualityMult` scales recovery up smoothly when using proper tools (e.g., Wrench / Wire Cutters).
 */
export function computeDismantleYield(
  itemId: string,
  toolQualityMult = 1.0,
  seed = 1,
): Array<{ itemId: string; count: number }> {
  const def = EXPANSION_ITEM_REGISTRY[itemId];
  if (!def || def.dismantleYield.length === 0) return [];
  const rng = seededRng(seed);
  const clampedMult = Math.max(0.8, Math.min(1.25, toolQualityMult));
  const out: Array<{ itemId: string; count: number }> = [];
  for (const drop of def.dismantleYield) {
    const chance = drop.chance ?? 1;
    if (chance < 1 && rng() > chance) continue;
    const base = drop.min + Math.floor(rng() * (drop.max - drop.min + 1));
    const scaled = Math.max(1, Math.round(base * clampedMult));
    out.push({ itemId: drop.itemId, count: scaled });
  }
  return out;
}

export const EXPANSION_LOOT_POOLS: Record<ExpansionBiomeId, readonly ItemDropEntry[]> = {
  scorched_timber_burn: [
    { itemId: 'item_charcoal', min: 2, max: 5, chance: 0.9 },
    { itemId: 'item_pitchwood', min: 1, max: 3, chance: 0.85 },
    { itemId: 'item_stormproof_matches', min: 1, max: 2, chance: 0.35 },
    { itemId: 'item_wound_salve', min: 1, max: 1, chance: 0.25 },
    { itemId: 'item_sulfur', min: 1, max: 2, chance: 0.3 },
  ],
  alkali_salt_flats: [
    { itemId: 'item_rock_salt', min: 2, max: 5, chance: 0.95 },
    { itemId: 'item_limestone_shard', min: 2, max: 4, chance: 0.8 },
    { itemId: 'item_saltpeter', min: 1, max: 3, chance: 0.45 },
    { itemId: 'item_electrolyte_packet', min: 1, max: 2, chance: 0.4 },
    { itemId: 'item_salted_meat', min: 1, max: 2, chance: 0.3 },
  ],
  peat_bog_mire: [
    { itemId: 'item_bog_iron_nugget', min: 2, max: 4, chance: 0.8 },
    { itemId: 'item_sphagnum_poultice', min: 1, max: 2, chance: 0.65 },
    { itemId: 'item_thatch_fiber', min: 3, max: 6, chance: 0.95 },
    { itemId: 'item_rubber_marsh_boots', min: 1, max: 1, chance: 0.16 },
    { itemId: 'item_cattail_flatbread', min: 1, max: 2, chance: 0.35 },
  ],
  alpine_talus_ridge: [
    { itemId: 'item_coal_lump', min: 2, max: 4, chance: 0.8 },
    { itemId: 'item_lead_ingot', min: 1, max: 2, chance: 0.55 },
    { itemId: 'item_thermal_longjohns', min: 1, max: 1, chance: 0.22 },
    { itemId: 'item_insulated_parka', min: 1, max: 1, chance: 0.14 },
    { itemId: 'item_bolt_308_rifle', min: 1, max: 1, chance: 0.1 },
    { itemId: 'item_att_scope_4x', min: 1, max: 1, chance: 0.12 },
  ],
  ashfall_exclusion_zone: [
    { itemId: 'item_potassium_iodide_tabs', min: 1, max: 2, chance: 0.55 },
    { itemId: 'item_filter_canister', min: 1, max: 2, chance: 0.5 },
    { itemId: 'item_geiger_counter', min: 1, max: 1, chance: 0.2 },
    { itemId: 'item_hazmat_undersuit_std', min: 1, max: 1, chance: 0.18 },
    { itemId: 'item_hazmat_undersuit_lead', min: 1, max: 1, chance: 0.08 },
    { itemId: 'item_combat_stim_injector', min: 1, max: 1, chance: 0.16 },
    { itemId: 'item_ammo_308_ap', min: 5, max: 10, chance: 0.4 },
    { itemId: 'item_exclusion_hardplate_rig', min: 1, max: 1, chance: 0.05 },
  ],
  flooded_quarry_flats: [
    { itemId: 'item_copper_wire', min: 2, max: 4, chance: 0.85 },
    { itemId: 'item_scrap_steel', min: 2, max: 5, chance: 0.9 },
    { itemId: 'item_electronics_scrap', min: 1, max: 3, chance: 0.55 },
    { itemId: 'item_wire_cutters', min: 1, max: 1, chance: 0.2 },
    { itemId: 'item_steel_toe_boots', min: 1, max: 1, chance: 0.16 },
    { itemId: 'item_fuel_canister', min: 1, max: 1, chance: 0.25 },
  ],
};

export function rollExpansionBiomeLoot(
  biomeId: ExpansionBiomeId,
  seed: number,
  maxDrops = 4,
): Array<{ itemId: string; count: number }> {
  const pool = EXPANSION_LOOT_POOLS[biomeId] ?? [];
  const rng = seededRng(seed);
  const out: Array<{ itemId: string; count: number }> = [];
  for (const entry of pool) {
    if (out.length >= maxDrops) break;
    const chance = entry.chance ?? 1;
    if (rng() > chance) continue;
    const count = entry.min + Math.floor(rng() * (entry.max - entry.min + 1));
    out.push({ itemId: entry.itemId, count });
  }
  return out;
}

/**
 * Pure audit helper validating Phase A registry completeness:
 * - Zero dead-end items (every item has >=1 source AND >=1 use or functional effect or dismantle)
 * - Zero broken block drop IDs or biome surface block IDs
 * - Zero third-party game titles or real-world state names in strings
 */
export function auditIronAshfallRegistry(): {
  ok: boolean;
  biomeCount: number;
  blockCount: number;
  itemCount: number;
  issues: string[];
} {
  const issues: string[] = [];
  const forbiddenTerms = ['minecraft', 'dayz', 'tarkov', 'unturned', 'terraria', 'wyoming', 'usfs', 'half-life'];
  const checkLore = (label: string, text: string) => {
    const low = text.toLowerCase();
    for (const term of forbiddenTerms) {
      if (low.includes(term)) {
        issues.push(`Lore term "${term}" found in ${label}`);
      }
    }
  };

  const biomes = Object.values(EXPANSION_BIOME_REGISTRY);
  const blocks = Object.values(EXPANSION_BLOCK_REGISTRY);
  const items = Object.values(EXPANSION_ITEM_REGISTRY);

  for (const b of biomes) {
    checkLore(`biome:${b.id}`, `${b.name} ${b.summary}`);
    if (!EXPANSION_BLOCK_REGISTRY[b.terrain.surfaceBlockId]) {
      issues.push(`Biome ${b.id} missing surfaceBlockId ${b.terrain.surfaceBlockId}`);
    }
    if (!EXPANSION_BLOCK_REGISTRY[b.terrain.subsoilBlockId]) {
      issues.push(`Biome ${b.id} missing subsoilBlockId ${b.terrain.subsoilBlockId}`);
    }
    if (!EXPANSION_BLOCK_REGISTRY[b.terrain.bedrockStrataBlockId]) {
      issues.push(`Biome ${b.id} missing bedrockStrataBlockId ${b.terrain.bedrockStrataBlockId}`);
    }
    for (const entry of EXPANSION_LOOT_POOLS[b.id]) {
      if (!EXPANSION_ITEM_REGISTRY[entry.itemId]) {
        issues.push(`Loot pool ${b.id} references missing item ${entry.itemId}`);
      }
    }
  }

  for (const blk of blocks) {
    checkLore(`block:${blk.id}`, `${blk.name} ${blk.description}`);
    if (blk.upgradeFromId && !EXPANSION_BLOCK_REGISTRY[blk.upgradeFromId]) {
      issues.push(`Block ${blk.id} missing upgradeFromId ${blk.upgradeFromId}`);
    }
    if (blk.upgradeCost) {
      for (const c of blk.upgradeCost) {
        if (!EXPANSION_ITEM_REGISTRY[c.itemId]) {
          issues.push(`Block ${blk.id} upgradeCost references missing item ${c.itemId}`);
        }
      }
    }
    for (const d of blk.breakDrops) {
      if (!EXPANSION_ITEM_REGISTRY[d.itemId]) {
        issues.push(`Block ${blk.id} breakDrops references missing item ${d.itemId}`);
      }
    }
  }

  for (const it of items) {
    checkLore(`item:${it.id}`, `${it.name} ${it.description}`);
    if (it.sources.length === 0) {
      issues.push(`Item ${it.id} has zero sources`);
    }
    if (it.uses.length === 0 && !it.functionalEffect && it.dismantleYield.length === 0) {
      issues.push(`Item ${it.id} is a dead-end item`);
    }
    for (const d of it.dismantleYield) {
      if (!EXPANSION_ITEM_REGISTRY[d.itemId]) {
        issues.push(`Item ${it.id} dismantleYield references missing item ${d.itemId}`);
      }
    }
    if (it.firearmStats) {
      for (const aid of it.firearmStats.supportedAmmoIds) {
        if (!EXPANSION_ITEM_REGISTRY[aid]) {
          issues.push(`Firearm ${it.id} references missing ammo ${aid}`);
        }
      }
      for (const attId of it.firearmStats.supportedAttachmentIds) {
        if (!EXPANSION_ITEM_REGISTRY[attId]) {
          issues.push(`Firearm ${it.id} references missing attachment ${attId}`);
        }
      }
    }
  }

  return {
    ok: issues.length === 0,
    biomeCount: biomes.length,
    blockCount: blocks.length,
    itemCount: items.length,
    issues,
  };
}
