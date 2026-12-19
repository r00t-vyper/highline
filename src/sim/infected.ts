/**
 * Grounded Infected System — All 10 Realistic DayZ-Style Types (Zero Sci-Fi Specials)
 *
 * Every infected uses the same human skeletal hitboxes (Head / Torso / Limbs) & worn catalog armor,
 * differentiated strictly by biomechanics, physical mass, cold stiffness, and worn clothing/armor.
 * Perception is strictly physical: line-of-sight occluded by 0.5m cover, voxel-occluded sound
 * propagation, and downwind blood scent trails.
 */

import { BLOCK_IDS, getBlockCatalogItem, getBlockTrait } from './catalog';
import { CharacterState, HitZoneId, applyPlayerTrauma } from './character';
import { InventorySlotItem } from './inventory';
import { HalfVoxelWorld, VOXEL_SIZE } from './voxelWorld';
import { ClimateState } from './worldGen';
import { sharedInfectedTrappedRegister } from './aiTrappedRegister';

export type InfectedArchetypeId =
  | 'fresh_sprinter'
  | 'shambler'
  | 'brisk_jogger'
  | 'crawler'
  | 'frail_exposed'
  | 'ranch_heavy'
  | 'winter_trapper'
  | 'miner_industrial'
  | 'county_sheriff'
  | 'national_guard'
  | 'uranium_ghoul';

export interface InfectedArchetypeSpec {
  id: InfectedArchetypeId;
  label: string;
  bodyMassKg: number;
  baseSpeedMs: number;
  chaseSpeedMs: number;
  maxHp: number;
  headArmorClass: number; // 0=none, 2=hard hat, 4=ACH ballistic helmet
  torsoArmorClass: number; // 0=none, 1=heavy parka/leather, 3=IIIA Kevlar, 4=Level IV ceramic plate
  bluntMitigation: number; // 0..0.6
  staggerResistance: number; // 0..1
  coldSensitivity: number; // 0=immune (trapper), 1.0=frail exposed stiffens sharply in cold
  breachesWood: boolean; // Ranch Hand Heavy breaches 0.5m wooden doors/walls
  gearNoiseDb: number;
  meleeDamage: number;
  bleedChance: number;
  // Grounded Wyoming palette hex colors (no neon)
  shirtColor: number;
  pantsColor: number;
  gearAccentColor: number;
  hasHelmet?: 'hardhat' | 'ballistic';
  hasVest?: 'hivis' | 'kevlar' | 'plate' | 'parka';
  notes: string;
}

export type ZombieOutfitId =
  | 'red_flannel'
  | 'forest_flannel'
  | 'work_tunic'
  | 'ranch_duster'
  | 'trapper_parka'
  | 'miner_jacket'
  | 'sheriff_kevlar'
  | 'guard_plate'
  | 'vault_hazmat';

export interface ZombieOutfitSpec {
  id: ZombieOutfitId;
  label: string;
  summary: string;
  armorTier: 'flannel' | 'hemp_tunic' | 'leather_duster' | 'kevlar_vest' | 'plate_carrier' | 'hazmat_suit';
  shirtColor: number;
  pantsColor: number;
  gearAccentColor: number;
  pattern: 'flannel' | 'plain' | 'coat' | 'hivis' | 'uniform' | 'camo';
}

export const ZOMBIE_OUTFITS: Record<ZombieOutfitId, ZombieOutfitSpec> = {
  red_flannel: {
    id: 'red_flannel',
    label: 'Red Plaid Flannel Shirt',
    summary: 'Heavy frontier wool flannel salvaged from an infected traveler.',
    armorTier: 'flannel',
    shirtColor: 0x8a3d34,
    pantsColor: 0x3b495c,
    gearAccentColor: 0x6b2f28,
    pattern: 'flannel',
  },
  forest_flannel: {
    id: 'forest_flannel',
    label: 'Timberline Green Flannel',
    summary: 'Warm checkered woodsman flannel offering light scratch protection.',
    armorTier: 'flannel',
    shirtColor: 0x3f5e42,
    pantsColor: 0x453e34,
    gearAccentColor: 0x304732,
    pattern: 'flannel',
  },
  work_tunic: {
    id: 'work_tunic',
    label: 'Woven Frontier Work Tunic',
    summary: 'Sturdy hand-stitched utility tunic worn across Wyoming ranches.',
    armorTier: 'hemp_tunic',
    shirtColor: 0x7c7058,
    pantsColor: 0x3f3c36,
    gearAccentColor: 0x91846b,
    pattern: 'plain',
  },
  ranch_duster: {
    id: 'ranch_duster',
    label: 'Highline Leather Duster',
    summary: 'Tough oiled saddle-leather coat that resists bites and cold wind.',
    armorTier: 'leather_duster',
    shirtColor: 0x6b472d,
    pantsColor: 0x354354,
    gearAccentColor: 0x523520,
    pattern: 'coat',
  },
  trapper_parka: {
    id: 'trapper_parka',
    label: 'Insulated Trapper Parka',
    summary: 'Thick alpine down coat lined with shearling for blizzard survival.',
    armorTier: 'leather_duster',
    shirtColor: 0x584d3f,
    pantsColor: 0x383631,
    gearAccentColor: 0xa69b86,
    pattern: 'coat',
  },
  miner_jacket: {
    id: 'miner_jacket',
    label: 'Hi-Vis Mine Work Jacket',
    summary: 'Reinforced industrial canvas jacket with reflective safety stripes.',
    armorTier: 'flannel',
    shirtColor: 0x46525e,
    pantsColor: 0x34383d,
    gearAccentColor: 0xb88b2e,
    pattern: 'hivis',
  },
  sheriff_kevlar: {
    id: 'sheriff_kevlar',
    label: 'County Sheriff Kevlar Vest',
    summary: 'NIJ IIIA soft ballistic vest stripped from a fallen deputy.',
    armorTier: 'kevlar_vest',
    shirtColor: 0x6d614c,
    pantsColor: 0x2c3036,
    gearAccentColor: 0x2b3036,
    pattern: 'uniform',
  },
  guard_plate: {
    id: 'guard_plate',
    label: 'National Guard Plate Carrier',
    summary: 'Level IV ceramic plate carrier & camo fatigues built for rifle fire.',
    armorTier: 'plate_carrier',
    shirtColor: 0x525846,
    pantsColor: 0x454a3b,
    gearAccentColor: 0x3f4437,
    pattern: 'camo',
  },
  vault_hazmat: {
    id: 'vault_hazmat',
    label: 'NBC Lead-Lined Hazmat Suit',
    summary: 'Lead-lined protective suit blocking Vault Reactor radiation.',
    armorTier: 'hazmat_suit',
    shirtColor: 0x586b4a,
    pantsColor: 0x394234,
    gearAccentColor: 0x79d858,
    pattern: 'plain',
  },
};

export const INFECTED_ARCHETYPES: Record<InfectedArchetypeId, InfectedArchetypeSpec> = {
  fresh_sprinter: {
    id: 'fresh_sprinter',
    label: 'Fresh Sprinter',
    bodyMassKg: 74,
    baseSpeedMs: 1.08,
    chaseSpeedMs: 3.35,
    maxHp: 90,
    headArmorClass: 0,
    torsoArmorClass: 0,
    bluntMitigation: 0.05,
    staggerResistance: 0.15,
    coldSensitivity: 0.35,
    breachesWood: false,
    gearNoiseDb: 38,
    meleeDamage: 15,
    bleedChance: 0.35,
    shirtColor: 0x6e5d4f,
    pantsColor: 0x3b444f,
    gearAccentColor: 0x8f7a66,
    notes: 'Urgent erratic pursuit; agile over 0.5m steps; zero ballistic protection.',
  },
  shambler: {
    id: 'shambler',
    label: 'Shambler',
    bodyMassKg: 78,
    baseSpeedMs: 0.68,
    chaseSpeedMs: 1.46,
    maxHp: 115,
    headArmorClass: 0,
    torsoArmorClass: 0,
    bluntMitigation: 0.1,
    staggerResistance: 0.3,
    coldSensitivity: 0.25,
    breachesWood: false,
    gearNoiseDb: 34,
    meleeDamage: 16,
    bleedChance: 0.3,
    shirtColor: 0x5c584e,
    pantsColor: 0x3d3b37,
    gearAccentColor: 0x736b5e,
    notes: 'High joint stiffness, heavy gait, relentless endurance.',
  },
  brisk_jogger: {
    id: 'brisk_jogger',
    label: 'Brisk Walker / Jogger',
    bodyMassKg: 76,
    baseSpeedMs: 0.96,
    chaseSpeedMs: 2.55,
    maxHp: 100,
    headArmorClass: 0,
    torsoArmorClass: 0,
    bluntMitigation: 0.1,
    staggerResistance: 0.25,
    coldSensitivity: 0.3,
    breachesWood: false,
    gearNoiseDb: 40,
    meleeDamage: 16,
    bleedChance: 0.32,
    shirtColor: 0x4e5c4a,
    pantsColor: 0x3f434a,
    gearAccentColor: 0x7c674f,
    notes: 'Steady patrol pace; breaks into lunging jog on direct line-of-sight.',
  },
  crawler: {
    id: 'crawler',
    label: 'Crawler / Crippled',
    bodyMassKg: 68,
    baseSpeedMs: 0.56,
    chaseSpeedMs: 1.18,
    maxHp: 85,
    headArmorClass: 0,
    torsoArmorClass: 0,
    bluntMitigation: 0.08,
    staggerResistance: 0.2,
    coldSensitivity: 0.45,
    breachesWood: false,
    gearNoiseDb: 26,
    meleeDamage: 14,
    bleedChance: 0.4,
    shirtColor: 0x6b6154,
    pantsColor: 0x423a33,
    gearAccentColor: 0x5c4f43,
    notes: 'Lower-limb trauma; 0.5m low silhouette hides inside tall grass & sagebrush.',
  },
  frail_exposed: {
    id: 'frail_exposed',
    label: 'Frail / Exposed',
    bodyMassKg: 54,
    baseSpeedMs: 0.88,
    chaseSpeedMs: 2.15,
    maxHp: 65,
    headArmorClass: 0,
    torsoArmorClass: 0,
    bluntMitigation: 0.0,
    staggerResistance: 0.05,
    coldSensitivity: 1.0,
    breachesWood: false,
    gearNoiseDb: 22,
    meleeDamage: 11,
    bleedChance: 0.25,
    shirtColor: 0x877f72,
    pantsColor: 0x524c44,
    gearAccentColor: 0x9c9284,
    notes: 'Lightweight, nearly silent steps; easily staggered and slowed sharply by freezing weather.',
  },
  ranch_heavy: {
    id: 'ranch_heavy',
    label: 'Ranch Hand / Heavy',
    bodyMassKg: 118,
    baseSpeedMs: 0.94,
    chaseSpeedMs: 2.32,
    maxHp: 160,
    headArmorClass: 0,
    torsoArmorClass: 1,
    bluntMitigation: 0.28,
    staggerResistance: 0.78,
    coldSensitivity: 0.15,
    breachesWood: true,
    gearNoiseDb: 48,
    meleeDamage: 24,
    bleedChance: 0.35,
    shirtColor: 0x7a4b36,
    pantsColor: 0x3a4759,
    gearAccentColor: 0x6b4b2c,
    notes: 'High mass (118 kg); stagger-resistant; slowly batters down wooden doors & barricades.',
  },
  winter_trapper: {
    id: 'winter_trapper',
    label: 'Winter-Clad / Trapper',
    bodyMassKg: 94,
    baseSpeedMs: 0.86,
    chaseSpeedMs: 2.15,
    maxHp: 135,
    headArmorClass: 1,
    torsoArmorClass: 1,
    bluntMitigation: 0.45,
    staggerResistance: 0.48,
    coldSensitivity: 0.0,
    breachesWood: false,
    gearNoiseDb: 44,
    meleeDamage: 18,
    bleedChance: 0.28,
    shirtColor: 0x594d3f,
    pantsColor: 0x3b3833,
    gearAccentColor: 0xa69b86,
    hasVest: 'parka',
    notes: 'Heavy down parka & wool layers absorb birdshot, blunt strikes, and blizzard cold.',
  },
  miner_industrial: {
    id: 'miner_industrial',
    label: 'Miner / Industrial',
    bodyMassKg: 92,
    baseSpeedMs: 0.92,
    chaseSpeedMs: 2.26,
    maxHp: 130,
    headArmorClass: 2,
    torsoArmorClass: 1,
    bluntMitigation: 0.3,
    staggerResistance: 0.5,
    coldSensitivity: 0.2,
    breachesWood: false,
    gearNoiseDb: 58,
    meleeDamage: 20,
    bleedChance: 0.3,
    shirtColor: 0x454f59,
    pantsColor: 0x373c42,
    gearAccentColor: 0xb88b2e,
    hasHelmet: 'hardhat',
    hasVest: 'hivis',
    notes: 'ANSI hard hat deflects weak head hits; loud steel-toe boots & weathered reflective vest.',
  },
  county_sheriff: {
    id: 'county_sheriff',
    label: 'County Sheriff / Deputy',
    bodyMassKg: 88,
    baseSpeedMs: 1.02,
    chaseSpeedMs: 2.58,
    maxHp: 125,
    headArmorClass: 0,
    torsoArmorClass: 3,
    bluntMitigation: 0.32,
    staggerResistance: 0.45,
    coldSensitivity: 0.2,
    breachesWood: false,
    gearNoiseDb: 54,
    meleeDamage: 19,
    bleedChance: 0.32,
    shirtColor: 0x70634e,
    pantsColor: 0x2f3338,
    gearAccentColor: 0x2b3036,
    hasVest: 'kevlar',
    notes: 'Soft Kevlar NIJ IIIA vest stops handgun & buckshot torso hits; head & limbs exposed.',
  },
  national_guard: {
    id: 'national_guard',
    label: 'National Guard / Military',
    bodyMassKg: 102,
    baseSpeedMs: 0.98,
    chaseSpeedMs: 2.48,
    maxHp: 150,
    headArmorClass: 4,
    torsoArmorClass: 4,
    bluntMitigation: 0.42,
    staggerResistance: 0.65,
    coldSensitivity: 0.1,
    breachesWood: true,
    gearNoiseDb: 66,
    meleeDamage: 22,
    bleedChance: 0.35,
    shirtColor: 0x575b49,
    pantsColor: 0x4b4f40,
    gearAccentColor: 0x3f4437,
    hasHelmet: 'ballistic',
    hasVest: 'plate',
    notes: 'Level IV ceramic plates & ACH helmet stop standard rifle rounds on protected zones; loud gear rattle.',
  },
  uranium_ghoul: {
    id: 'uranium_ghoul',
    label: 'Vault Security Ghoul',
    bodyMassKg: 80,
    baseSpeedMs: 1.04,
    chaseSpeedMs: 2.98,
    maxHp: 145,
    headArmorClass: 0,
    torsoArmorClass: 1,
    bluntMitigation: 0.22,
    staggerResistance: 0.45,
    coldSensitivity: 0.0,
    breachesWood: false,
    gearNoiseDb: 30,
    meleeDamage: 21,
    bleedChance: 0.42,
    shirtColor: 0x4b5c44,
    pantsColor: 0x353b32,
    gearAccentColor: 0x79d858,
    notes: 'Irradiated subterranean ghoul dwelling exclusively inside Continuity Vault Reactor Shelters.',
  },
};

export const SURFACE_INFECTED_ARCHETYPES: readonly InfectedArchetypeId[] = (
  Object.keys(INFECTED_ARCHETYPES) as InfectedArchetypeId[]
).filter((id) => id !== 'uranium_ghoul');

export const ALL_INFECTED_ARCHETYPES: readonly InfectedArchetypeId[] = Object.keys(
  INFECTED_ARCHETYPES,
) as InfectedArchetypeId[];

export interface SoundStimulus {
  x: number;
  y: number;
  z: number;
  db: number;
  age: number;
}

export interface ScentNode {
  x: number;
  z: number;
  intensity: number; // 0..1
  age: number;
}

export interface InfectedEntity {
  id: number;
  archetype: InfectedArchetypeId;
  outfitId: ZombieOutfitId;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy?: number;
  vz: number;
  yaw: number;
  hp: number;
  maxHp: number;
  alive: boolean;
  koTimer: number; // 0..0.55s KO topple transition before settling
  hitFlashTimer: number;
  staggerTimer: number;
  state: 'idle' | 'investigate' | 'chase' | 'windup' | 'recover' | 'eat';
  targetX: number;
  targetZ: number;
  alertTimer: number;
  attackWindupTimer: number;
  attackCooldown: number;
  breachCooldown: number;
  stridePhase: number;
  homeX: number;
  homeZ: number;
  wanderTimer: number;
  groundPitch: number;
  steerBias: number; // +1 or -1 obstacle-avoidance hysteresis so zombies never oscillate left/right!
  steerHoldTimer: number;
  looted: boolean;
  lootGrid?: Array<InventorySlotItem | null>;
  isSubterranean?: boolean;
  baseMaxHp: number;
  hordeId?: number;
  eatTimer?: number;
  eatTargetX?: number;
  eatTargetZ?: number;
}

let nextInfectedId = 1;
let nextHordeId = 1;
let infectedAiTick = 0;
const lastLosRaider = new Map<number, boolean>();
const lastLosRaiderId = new Map<number, number>();
const lastLosNpc = new Map<number, boolean>();
const lastLosNpcId = new Map<number, string>();
const lastLosPlayer = new Map<number, boolean>();

function isNaturalGroundBlock(id: number): boolean {
  if (id === BLOCK_IDS.AIR || id === BLOCK_IDS.SNOWMELT_WATER) return false;
  if (
    id === BLOCK_IDS.CEDAR_SHINGLE_ROOF ||
    id === BLOCK_IDS.CORRUGATED_TIN_SHEET ||
    id === BLOCK_IDS.PINE_LUMBER_WALL ||
    id === BLOCK_IDS.BARN_WOOD_WALL ||
    id === BLOCK_IDS.TOWN_BRICK_WALL ||
    id === BLOCK_IDS.PINE_FLOOR_PLANK ||
    id === BLOCK_IDS.PINE_TIMBER_POST
  ) {
    return false;
  }
  const tr = getBlockTrait(id);
  return Boolean(tr && tr.isSolid && !tr.isLiquid && !tr.isDoor && !tr.isTreeLog && !tr.isGlass && !tr.isFoliage);
}

function findGroundedNpcSpot(
  world: HalfVoxelWorld,
  baseX: number,
  baseZ: number,
  radius: number,
  height: number,
  allowEnsure = false,
): { x: number; y: number; z: number } | null {
  // Support bare unit-test worlds without a procedural column generator
  if (!world.columnGenerator) {
    const gy = world.getGroundHeightAt(baseX, baseZ);
    return { x: baseX, y: gy, z: baseZ };
  }

  for (let r = 0; r <= 10; r += 2.0) {
    const steps = r === 0 ? 1 : 8;
    for (let k = 0; k < steps; k++) {
      const ang = (k / steps) * Math.PI * 2;
      const tx = baseX + Math.cos(ang) * r;
      const tz = baseZ + Math.sin(ang) * r;
      const cx = Math.floor(tx / 8);
      const cz = Math.floor(tz / 8);
      if (allowEnsure) {
        world.ensureColumn(cx, cz);
      } else if (!world.isColumnGenerated(cx, cz)) {
        continue;
      }
      const gy = world.getGroundHeightAt(tx, tz);
      const vx = Math.floor(tx / VOXEL_SIZE);
      const vy = Math.max(0, Math.floor((gy - 0.1) / VOXEL_SIZE));
      const vz = Math.floor(tz / VOXEL_SIZE);
      const floorId = world.getBlock(vx, vy, vz);
      if (!isNaturalGroundBlock(floorId)) continue;
      if (world.getBlock(vx, vy + 1, vz) === BLOCK_IDS.SNOWMELT_WATER) continue;
      if (!world.collidesBox(tx, gy + 0.06, tz, Math.min(0.24, radius), height)) {
        return { x: tx, y: gy, z: tz };
      }
    }
  }
  return null;
}

function pickArchetypeForCoord(vx: number, vz: number, r: number): InfectedArchetypeId {
  // Deterministic biome-flavored archetype mix
  if (r < 0.16) return 'shambler';
  if (r < 0.28) return 'brisk_jogger';
  if (r < 0.39) return 'crawler';
  if (r < 0.50) return 'ranch_heavy';
  if (r < 0.60) return 'fresh_sprinter';
  if (r < 0.70) return 'frail_exposed';
  if (r < 0.80) return 'winter_trapper';
  if (r < 0.88) return 'miner_industrial';
  if (r < 0.94) return 'county_sheriff';
  return 'national_guard';
}

function pickOutfitForArchetype(arch: InfectedArchetypeId, id: number): ZombieOutfitId {
  if (arch === 'county_sheriff') return 'sheriff_kevlar';
  if (arch === 'national_guard') return 'guard_plate';
  if (arch === 'miner_industrial') return 'miner_jacket';
  if (arch === 'winter_trapper') return 'trapper_parka';
  if (arch === 'ranch_heavy') return id % 2 === 0 ? 'ranch_duster' : 'red_flannel';
  if (arch === 'uranium_ghoul') return 'vault_hazmat';
  const civilianPool: ZombieOutfitId[] = ['red_flannel', 'forest_flannel', 'work_tunic', 'ranch_duster'];
  return civilianPool[Math.abs(id) % civilianPool.length];
}

function makeInfectedEntity(
  arch: InfectedArchetypeId,
  x: number,
  y: number,
  z: number,
  yaw: number,
  hpMult = 1.0,
  isSubterranean = false,
): InfectedEntity {
  const spec = INFECTED_ARCHETYPES[arch];
  const scaledHp = Math.round(spec.maxHp * hpMult);
  const id = nextInfectedId++;
  return {
    id,
    archetype: arch,
    outfitId: pickOutfitForArchetype(arch, id),
    x,
    y,
    z,
    vx: 0,
    vy: 0,
    vz: 0,
    yaw,
    hp: scaledHp,
    maxHp: scaledHp,
    baseMaxHp: spec.maxHp,
    alive: true,
    koTimer: 0,
    hitFlashTimer: 0,
    staggerTimer: 0,
    state: 'idle',
    targetX: x,
    targetZ: z,
    alertTimer: 0,
    attackWindupTimer: 0,
    attackCooldown: 0,
    breachCooldown: 0,
    stridePhase: Math.random() * Math.PI * 2,
    homeX: x,
    homeZ: z,
    wanderTimer: 2 + Math.random() * 5,
    groundPitch: 0,
    steerBias: Math.random() < 0.5 ? 1 : -1,
    steerHoldTimer: 0,
    looted: false,
    isSubterranean,
  };
}

/**
 * Scales living infected HP cleanly when entering or leaving a Full Moon (1.5x HP on Full Moon!).
 */
export function applyMoonPhaseHpScaling(infectedList: InfectedEntity[], hpMult: number): void {
  for (const inf of infectedList) {
    if (!inf.alive) continue;
    const ratio = inf.maxHp > 0 ? inf.hp / inf.maxHp : 1;
    const nextMax = Math.round(inf.baseMaxHp * hpMult);
    if (nextMax !== inf.maxHp) {
      inf.maxHp = nextMax;
      inf.hp = Math.max(1, Math.round(nextMax * ratio));
    }
  }
}

/**
 * Spawns well-spaced Wyoming infected strictly outside a 65m safe buffer around player crash spawn,
 * spaced >= 22m apart on verified natural terrain with full mesh clearance (never on roofs or in walls!).
 */
export function spawnWyomingInfected(
  world: HalfVoxelWorld,
  spawnX = 60,
  spawnZ = 60,
  seed = 430720,
  hpMult = 1.0,
): InfectedEntity[] {
  const list: InfectedEntity[] = [];
  const targetCount = 18; // Increased frontier infected density with safe crash buffer

  // Deterministic pseudo-random generator
  let s = (seed ^ 0x9e3779b9) >>> 0;
  const rand = () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };

  // Spawn 1 cohesive roaming 3-zombie mini-horde outside the 68m crash safe buffer
  const hordeAng = rand() * Math.PI * 2;
  const hordeDist = 78 + rand() * 24;
  const hordeCenterX = spawnX + Math.cos(hordeAng) * hordeDist;
  const hordeCenterZ = spawnZ + Math.sin(hordeAng) * hordeDist;
  const hordeGroupId = nextHordeId++;
  for (let m = 0; m < 3; m++) {
    const ox = (m - 1) * 2.3 + (rand() - 0.5) * 1.4;
    const oz = ((m % 2) - 0.5) * 2.4 + (rand() - 0.5) * 1.4;
    const arch: InfectedArchetypeId = m === 0 ? 'ranch_heavy' : m === 1 ? 'shambler' : 'brisk_jogger';
    const spot = findGroundedNpcSpot(world, hordeCenterX + ox, hordeCenterZ + oz, 0.3, 1.68, true);
    if (spot && Math.hypot(spot.x - spawnX, spot.z - spawnZ) >= 66) {
      const z = makeInfectedEntity(arch, spot.x, spot.y, spot.z, hordeAng + 0.6, hpMult, false);
      z.hordeId = hordeGroupId;
      z.homeX = hordeCenterX;
      z.homeZ = hordeCenterZ;
      list.push(z);
    }
  }

  for (let attempt = 0; attempt < 420 && list.length < targetCount; attempt++) {
    const angle = (list.length / targetCount) * Math.PI * 2 + (rand() - 0.5) * 0.65;
    const dist = 68 + rand() * 48; // Strictly outside 65m crash safe buffer with higher outer frontier density
    const candX = spawnX + Math.cos(angle) * dist;
    const candZ = spawnZ + Math.sin(angle) * dist;

    // Enforce >= 18m spacing for solo roamers so exploration feels tense & natural
    if (list.some((other) => Math.hypot(other.x - candX, other.z - candZ) < 18)) continue;

    const arch =
      list.length < SURFACE_INFECTED_ARCHETYPES.length
        ? SURFACE_INFECTED_ARCHETYPES[(list.length * 2) % SURFACE_INFECTED_ARCHETYPES.length]
        : pickArchetypeForCoord(Math.floor(candX / VOXEL_SIZE), Math.floor(candZ / VOXEL_SIZE), rand());
    const height = arch === 'crawler' ? 0.55 : 1.68;
    const spot = findGroundedNpcSpot(world, candX, candZ, 0.3, height, true);
    if (!spot) continue;
    if (Math.hypot(spot.x - spawnX, spot.z - spawnZ) < 66) continue;
    if (list.some((other) => Math.hypot(other.x - spot.x, other.z - spot.z) < 18)) continue;

    // Face them naturally away/perpendicular to spawn on start so player can observe & use stealth!
    const awayYaw = Math.atan2(spot.x - spawnX, spot.z - spawnZ) + (rand() - 0.5) * 1.4;
    list.push(makeInfectedEntity(arch, spot.x, spot.y, spot.z, awayYaw, hpMult, false));
  }

  return list;
}

/**
 * Spawns Uranium Sludge Ghouls strictly underground inside nuclear sludge caves.
 */
export function spawnUndergroundGhouls(
  ghoulCaves: Array<{ x: number; y: number; z: number }>,
  hpMult = 1.0,
): InfectedEntity[] {
  const ghouls: InfectedEntity[] = [];
  for (let i = 0; i < ghoulCaves.length; i++) {
    const c = ghoulCaves[i];
    for (let k = 0; k < 2; k++) {
      const ox = (k === 0 ? -1.4 : 1.5);
      const oz = (k === 0 ? 1.0 : -1.2);
      ghouls.push(makeInfectedEntity('uranium_ghoul', c.x + ox, c.y, c.z + oz, k * 2.4, hpMult, true));
    }
  }
  return ghouls;
}

/**
 * Spawns setting-matched denser infected inside run-down suburb neighborhoods.
 */
export function spawnSuburbInfected(
  world: HalfVoxelWorld,
  suburbZones: Array<{ x: number; z: number; radius: number }>,
  hpMult = 1.0,
): InfectedEntity[] {
  const out: InfectedEntity[] = [];
  const suburbPool: InfectedArchetypeId[] = ['shambler', 'brisk_jogger', 'crawler', 'fresh_sprinter', 'county_sheriff'];
  for (let i = 0; i < suburbZones.length; i++) {
    const z = suburbZones[i];
    for (let k = 0; k < 6; k++) {
      const ang = (k / 6) * Math.PI * 2 + i * 0.6;
      const sx = z.x + Math.cos(ang) * (z.radius * 0.55);
      const sz = z.z + Math.sin(ang) * (z.radius * 0.55);
      const arch = suburbPool[(i + k) % suburbPool.length];
      const spot = findGroundedNpcSpot(world, sx, sz, 0.3, arch === 'crawler' ? 0.55 : 1.68, true);
      if (spot) {
        out.push(makeInfectedEntity(arch, spot.x, spot.y, spot.z, ang + 1.5, hpMult, false));
      }
    }
  }
  return out;
}

/**
 * Infinite-world infected streamer: despawns distant/stale infected beyond 112m and
 * maintains a sparse, atmospheric cap of 7 active roamers 46m..82m ahead.
 */
export function maintainInfiniteInfected(
  infectedList: InfectedEntity[],
  world: HalfVoxelWorld,
  playerX: number,
  playerZ: number,
  targetAlive = 20,
  hpMult = 1.0,
): void {
  // Despawn very distant surface zombies (preserve subterranean cave ghouls)
  for (let i = infectedList.length - 1; i >= 0; i--) {
    const inf = infectedList[i];
    if (inf.isSubterranean) continue;
    const d = Math.hypot(inf.x - playerX, inf.z - playerZ);
    if (d > 118 || (!inf.alive && inf.looted && d > 48) || (!inf.alive && d > 76)) {
      infectedList.splice(i, 1);
    }
  }

  let aliveCount = 0;
  for (const inf of infectedList) if (inf.alive && !inf.isSubterranean) aliveCount++;
  if (aliveCount >= targetAlive) return;

  // Periodically spawn a cohesive 3-4 zombie roaming mini-horde when room exists
  if (targetAlive - aliveCount >= 3 && Math.random() < 0.45) {
    const ang = Math.random() * Math.PI * 2;
    const dist = 54 + Math.random() * 28;
    const hcx = playerX + Math.cos(ang) * dist;
    const hcz = playerZ + Math.sin(ang) * dist;
    if (!infectedList.some((o) => Math.hypot(o.x - hcx, o.z - hcz) < 16)) {
      const hordeGroupId = nextHordeId++;
      const packSize = 3 + (Math.random() < 0.35 ? 1 : 0);
      const hordeYaw = Math.random() * Math.PI * 2;
      for (let m = 0; m < packSize && aliveCount < targetAlive; m++) {
        const ox = (m - 1) * 2.2 + (Math.random() - 0.5) * 1.2;
        const oz = ((m % 2) - 0.5) * 2.2 + (Math.random() - 0.5) * 1.2;
        const arch = pickArchetypeForCoord(Math.floor((hcx + ox) / VOXEL_SIZE), Math.floor((hcz + oz) / VOXEL_SIZE), Math.random());
        const spot = findGroundedNpcSpot(world, hcx + ox, hcz + oz, 0.34, arch === 'crawler' ? 0.55 : 1.68);
        if (!spot) continue;
        const z = makeInfectedEntity(arch, spot.x, spot.y, spot.z, hordeYaw, hpMult, false);
        z.hordeId = hordeGroupId;
        z.homeX = hcx;
        z.homeZ = hcz;
        infectedList.push(z);
        aliveCount++;
      }
      if (aliveCount >= targetAlive) return;
    }
  }

  for (let attempt = 0; attempt < 8 && aliveCount < targetAlive; attempt++) {
    const ang = Math.random() * Math.PI * 2;
    const dist = 42 + Math.random() * 38;
    const cx = playerX + Math.cos(ang) * dist;
    const cz = playerZ + Math.sin(ang) * dist;
    if (infectedList.some((o) => Math.hypot(o.x - cx, o.z - cz) < 16)) continue;

    const arch = pickArchetypeForCoord(Math.floor(cx / VOXEL_SIZE), Math.floor(cz / VOXEL_SIZE), Math.random());
    const height = arch === 'crawler' ? 0.55 : 1.68;
    const spot = findGroundedNpcSpot(world, cx, cz, 0.34, height);
    if (!spot) continue;
    infectedList.push(makeInfectedEntity(arch, spot.x, spot.y, spot.z, Math.random() * Math.PI * 2, hpMult, false));
    aliveCount++;
  }
}

/**
 * Computes voxel-occluded sound level arriving at listener (lx, ly, lz) from source (sx, sy, sz),
 * accounting for inverse-square attenuation, solid block acousticLossDb, and downwind carry.
 */
export function sampleOccludedSoundDb(
  world: HalfVoxelWorld,
  sx: number,
  sy: number,
  sz: number,
  sourceDb: number,
  lx: number,
  ly: number,
  lz: number,
  windX: number,
  windZ: number,
): number {
  const dx = lx - sx;
  const dy = ly - sy;
  const dz = lz - sz;
  const dist = Math.hypot(dx, dy, dz);
  if (dist < 0.8) return sourceDb;

  // Inverse-square free-field decay
  let db = sourceDb - 20 * Math.log10(dist);

  // Downwind acoustic carry bonus / upwind loss
  const windAlong = (dx * windX + dz * windZ) / dist;
  db += Math.max(-8, Math.min(10, windAlong * 0.55));

  // March through intervening 0.5m voxels subtracting each solid wall's acousticLossDb
  const steps = Math.min(32, Math.ceil(dist / 0.75));
  let wallLoss = 0;
  let lastKey = -1;
  for (let s = 1; s < steps; s++) {
    const t = s / steps;
    const vx = Math.floor((sx + dx * t) / VOXEL_SIZE);
    const vy = Math.floor((sy + dy * t) / VOXEL_SIZE);
    const vz = Math.floor((sz + dz * t) / VOXEL_SIZE);
    const k = (vy << 16) | (vz << 8) | vx;
    if (k === lastKey) continue;
    lastKey = k;
    const bId = world.getBlock(vx, vy, vz);
    if (bId === BLOCK_IDS.AIR) continue;
    const item = getBlockCatalogItem(bId);
    if (item && item.acousticLossDb > 0) {
      wallLoss += item.acousticLossDb * 0.75;
      if (wallLoss > 65) break;
    }
  }
  return db - wallLoss;
}

/**
 * Immediately triggers retaliation aggro when a zombie is shot or struck in melee,
 * locking onto the attacker's position and alerting nearby infected within 11m.
 */
export function alertInfectedOnAttack(
  inf: InfectedEntity,
  attackerX: number,
  attackerZ: number,
  allInfected?: InfectedEntity[],
): void {
  if (inf.alive) {
    inf.state = 'chase';
    inf.targetX = attackerX;
    inf.targetZ = attackerZ;
    inf.alertTimer = Math.max(inf.alertTimer, 20);
    inf.yaw = Math.atan2(attackerX - inf.x, attackerZ - inf.z);
  }
  if (allInfected) {
    for (const peer of allInfected) {
      if (!peer.alive || peer.id === inf.id) continue;
      const pdx = peer.x - inf.x;
      const pdz = peer.z - inf.z;
      if (pdx * pdx + pdz * pdz <= 132.25) {
        peer.state = 'chase';
        peer.targetX = attackerX;
        peer.targetZ = attackerZ;
        peer.alertTimer = Math.max(peer.alertTimer, 15);
      }
    }
  }
}

/**
 * Resolves a ballistic impact against an infected entity's exact anatomical zone & worn armor.
 */
export function applyInfectedBallisticHit(
  inf: InfectedEntity,
  zone: 'head' | 'torso' | 'limbs',
  kineticEnergyJ: number,
  armorPenClass: number,
  dirX: number,
  dirZ: number,
  attackerX?: number,
  attackerZ?: number,
  allInfected?: InfectedEntity[],
): { stoppedByArmor: boolean; damageDealt: number; killed: boolean; remainingEnergyJ: number } {
  const spec = INFECTED_ARCHETYPES[inf.archetype];
  const zoneArmor = zone === 'head' ? spec.headArmorClass : zone === 'torso' ? spec.torsoArmorClass : 0;

  // Compute attacker fallback direction if caller didn't pass explicit coordinates
  const aggroX = attackerX ?? inf.x - dirX * 14;
  const aggroZ = attackerZ ?? inf.z - dirZ * 14;

  // Armor check: Level IV plate/helmet stops class <= 3; IIIA Kevlar stops class <= 2; Hard hat stops class <= 1
  if (zoneArmor >= 2 && armorPenClass < zoneArmor) {
    // Stopped by ceramic plate, Kevlar vest, or hard hat! Minor blunt backface trauma only
    const bluntDmg = Math.max(4, (kineticEnergyJ * 0.008) * (1 - spec.bluntMitigation));
    inf.hp = Math.max(1, inf.hp - bluntDmg); // armor stop doesn't instantly one-shot
    inf.hitFlashTimer = 0.08;
    inf.staggerTimer = Math.max(inf.staggerTimer, 0.25 * (1 - spec.staggerResistance));
    alertInfectedOnAttack(inf, aggroX, aggroZ, allInfected);
    return {
      stoppedByArmor: true,
      damageDealt: bluntDmg,
      killed: false,
      remainingEnergyJ: 0,
    };
  }

  // Winter-Clad / Ranch heavy soft layer absorption against low-energy buckshot/pistol
  const softFactor = zone === 'torso' && zoneArmor === 1 && kineticEnergyJ < 650 ? 1 - spec.bluntMitigation : 1;
  const zoneMult = zone === 'head' ? 2.85 : zone === 'torso' ? 1.15 : 0.72;
  const dmg = Math.min(240, (kineticEnergyJ * 0.048) * zoneMult * softFactor);

  inf.hp = Math.max(0, inf.hp - dmg);
  inf.hitFlashTimer = 0.06;
  inf.staggerTimer = Math.max(inf.staggerTimer, 0.22 * (1 - spec.staggerResistance));
  inf.vx += dirX * (2.2 * (1 - spec.staggerResistance * 0.6));
  inf.vz += dirZ * (2.2 * (1 - spec.staggerResistance * 0.6));

  let killed = false;
  if (inf.hp <= 0 && inf.alive) {
    inf.alive = false;
    inf.koTimer = 0.01;
    killed = true;
    // Alert nearby peers even on kill!
    alertInfectedOnAttack(inf, aggroX, aggroZ, allInfected);
  } else {
    alertInfectedOnAttack(inf, aggroX, aggroZ, allInfected);
  }

  return {
    stoppedByArmor: false,
    damageDealt: dmg,
    killed,
    remainingEnergyJ: Math.max(0, kineticEnergyJ - 950),
  };
}

export interface InfectedFoeRaider {
  id: number;
  x: number;
  y: number;
  z: number;
  hp: number;
  alive: boolean;
  koTimer: number;
  hitFlashTimer: number;
  detectionMeter: number;
  state: 'patrol' | 'suspicious' | 'investigate' | 'combat';
  alertTimer: number;
}

export interface InfectedFoeNpc {
  id: string;
  x: number;
  y: number;
  z: number;
  hp?: number;
  maxHp?: number;
  alive?: boolean;
  hitFlashTimer?: number;
}

export interface InfectedFoeWildlife {
  id: number;
  species: string;
  x: number;
  y: number;
  z: number;
  hp: number;
  alive: boolean;
  hitFlashTimer: number;
  fallTimer: number;
  state: string;
}

/**
 * Steps sensory perception (LOS, voxel-occluded sound, downwind blood scent),
 * biomechanical cold stiffness, wooden barricade breaching, attack telegraphing, crowd token pool,
 * carcass feeding ('eat'), mini-horde cohesion, and combat against Raiders, Townsfolk NPCs, and Wildlife!
 */
export function stepInfectedAI(
  infectedList: InfectedEntity[],
  player: CharacterState,
  world: HalfVoxelWorld,
  climate: ClimateState,
  sounds: SoundStimulus[],
  scents: ScentNode[],
  dt: number,
  playerVulnerable = true,
  damageMult = 1.0,
  raiders: InfectedFoeRaider[] = [],
  npcs: InfectedFoeNpc[] = [],
  extraPlayers: CharacterState[] = [],
  wildlife: InfectedFoeWildlife[] = [],
): {
  playerHit?: { zone: HitZoneId; damage: number; attackerLabel: string };
  raiderKilledId?: number;
  wildlifeKilledId?: number;
  npcKilledId?: string;
  telegraphTriggered: boolean;
  eatingTriggered: boolean;
  woodBreached?: { vx: number; vy: number; vz: number };
} {
  infectedAiTick = (infectedAiTick + 1) | 0;
  let playerHit: { zone: HitZoneId; damage: number; attackerLabel: string } | undefined;
  let raiderKilledId: number | undefined;
  let wildlifeKilledId: number | undefined;
  let npcKilledId: string | undefined;
  let telegraphTriggered = false;
  let eatingTriggered = false;
  let woodBreached: { vx: number; vy: number; vz: number } | undefined;

  // Crowd attack token pool (max 3 simultaneous melee windups for fair readability)
  let activeWindups = 0;
  for (const inf of infectedList) {
    if (inf.alive && inf.state === 'windup') activeWindups++;
  }

  const allCandidatePlayers: CharacterState[] =
    extraPlayers.length > 0 ? [player, ...extraPlayers] : [player];

  for (const inf of infectedList) {
    if (inf.hitFlashTimer > 0) inf.hitFlashTimer = Math.max(0, inf.hitFlashTimer - dt);

    if (!inf.alive) {
      if (inf.koTimer < 1.0) inf.koTimer = Math.min(1.0, inf.koTimer + dt * 2.2);
      if (lastLosPlayer.has(inf.id) || lastLosRaiderId.has(inf.id) || lastLosNpcId.has(inf.id)) {
        lastLosPlayer.delete(inf.id);
        lastLosRaider.delete(inf.id);
        lastLosRaiderId.delete(inf.id);
        lastLosNpc.delete(inf.id);
        lastLosNpcId.delete(inf.id);
      }
      continue;
    }

    const spec = INFECTED_ARCHETYPES[inf.archetype];
    if (inf.staggerTimer > 0) inf.staggerTimer = Math.max(0, inf.staggerTimer - dt);
    if (inf.attackCooldown > 0) inf.attackCooldown = Math.max(0, inf.attackCooldown - dt);
    if (inf.breachCooldown > 0) inf.breachCooldown = Math.max(0, inf.breachCooldown - dt);

    // Pick nearest alive player target when multiple players exist (retargets cleanly on death/disconnect)
    let activePlayer = player;
    if (allCandidatePlayers.length > 1) {
      let bestPScore2 = Infinity;
      for (const cp of allCandidatePlayers) {
        if (!cp.bio.alive) continue;
        const cdx = cp.x - inf.x;
        const cdz = cp.z - inf.z;
        const invVis = 1 / Math.max(0.4, cp.stealthVisibility || 1);
        const eff2 = (cdx * cdx + cdz * cdz) * invVis * invVis;
        if (eff2 < bestPScore2) {
          bestPScore2 = eff2;
          activePlayer = cp;
        }
      }
    }

    const dxP = activePlayer.x - inf.x;
    const dzP = activePlayer.z - inf.z;
    const distP = Math.hypot(dxP, dzP);
    const pEyeY = activePlayer.y + activePlayer.eyeHeight;

    // Handle active carcass-feeding state unless interrupted by close threat
    if (inf.state === 'eat') {
      inf.eatTimer = (inf.eatTimer ?? 0) - dt;
      inf.vx = 0;
      inf.vz = 0;
      if (inf.eatTargetX !== undefined && inf.eatTargetZ !== undefined) {
        const eyaw = Math.atan2(inf.eatTargetX - inf.x, inf.eatTargetZ - inf.z);
        let dyaw = eyaw - inf.yaw;
        while (dyaw > Math.PI) dyaw -= Math.PI * 2;
        while (dyaw < -Math.PI) dyaw += Math.PI * 2;
        inf.yaw += dyaw * Math.min(1, dt * 6);
      }
      const interruptedByPlayer = playerVulnerable && activePlayer.bio.alive && distP < 5.5;
      if (interruptedByPlayer || (inf.eatTimer ?? 0) <= 0) {
        inf.eatTimer = 0;
        inf.state = interruptedByPlayer ? 'chase' : 'idle';
        if (interruptedByPlayer) {
          inf.targetX = activePlayer.x;
          inf.targetZ = activePlayer.z;
          inf.alertTimer = 8.0;
        }
      } else {
        continue;
      }
    }

    // Find nearest living hostile non-player targets (Raider, Frontier NPC, or Wildlife prey)
    let nearestFoeRaider: InfectedFoeRaider | null = null;
    let nearestFoeDist2 = 484; // 22m^2
    for (const r of raiders) {
      if (!r.alive) continue;
      const rdx = r.x - inf.x;
      const rdz = r.z - inf.z;
      const d2 = rdx * rdx + rdz * rdz;
      if (d2 < nearestFoeDist2) {
        nearestFoeDist2 = d2;
        nearestFoeRaider = r;
      }
    }
    const nearestFoeDist = nearestFoeRaider ? Math.sqrt(nearestFoeDist2) : Infinity;

    let nearestNpc: InfectedFoeNpc | null = null;
    let nearestNpcDist2 = 324; // 18m^2
    for (const n of npcs) {
      if (n.alive === false) continue;
      const ndx = n.x - inf.x;
      const ndz = n.z - inf.z;
      const d2 = ndx * ndx + ndz * ndz;
      if (d2 < nearestNpcDist2) {
        nearestNpcDist2 = d2;
        nearestNpc = n;
      }
    }
    const nearestNpcDist = nearestNpc ? Math.sqrt(nearestNpcDist2) : Infinity;

    let nearestWildlife: InfectedFoeWildlife | null = null;
    let nearestWildDist2 = 256; // 16m^2
    for (const w of wildlife) {
      if (!w.alive) continue;
      if (
        w.species === 'giant_spider' ||
        w.species === 'bark_scorpion' ||
        w.species === 'darkling_beetle' ||
        w.species === 'dragonfly'
      ) {
        continue;
      }
      const wdx = w.x - inf.x;
      const wdz = w.z - inf.z;
      const d2 = wdx * wdx + wdz * wdz;
      if (d2 < nearestWildDist2 && Math.abs(w.y - inf.y) < 4.0) {
        nearestWildDist2 = d2;
        nearestWildlife = w;
      }
    }
    const nearestWildDist = nearestWildlife ? Math.sqrt(nearestWildDist2) : Infinity;

    // 1. Strictly Physical Sensory Perception (Directional FOV Vision Cone + Occluded Sound + Blood Scent)
    let perceived = false;
    let chaseTargetKind: 'player' | 'raider' | 'npc' | 'wildlife' = 'player';

    // Prioritize Raiders / NPCs if closer than player
    const infEyeY = inf.y + (inf.archetype === 'crawler' ? 0.36 : 1.55);
    if (nearestFoeRaider && (!playerVulnerable || nearestFoeDist < distP * 0.9 || distP > 26)) {
      const needCastR =
        ((inf.id + infectedAiTick) & 3) === 0 ||
        nearestFoeDist < 8 ||
        lastLosRaiderId.get(inf.id) !== nearestFoeRaider.id;
      let hasLosR: boolean;
      if (needCastR) {
        const dxR = nearestFoeRaider.x - inf.x;
        const dzR = nearestFoeRaider.z - inf.z;
        const dyR = nearestFoeRaider.y + 1.4 - infEyeY;
        const lenR = Math.sqrt(dxR * dxR + dyR * dyR + dzR * dzR) || 1;
        const losR = world.raycast(inf.x, infEyeY, inf.z, dxR / lenR, dyR / lenR, dzR / lenR, Math.max(0.2, nearestFoeDist - 0.35), true);
        hasLosR = !losR;
        lastLosRaiderId.set(inf.id, nearestFoeRaider.id);
        lastLosRaider.set(inf.id, hasLosR);
      } else {
        hasLosR = lastLosRaider.get(inf.id) ?? false;
      }
      if (hasLosR || nearestFoeDist < 10) {
        perceived = true;
        chaseTargetKind = 'raider';
        inf.targetX = nearestFoeRaider.x;
        inf.targetZ = nearestFoeRaider.z;
        inf.alertTimer = 8.0;
        if (inf.state === 'idle' || inf.state === 'investigate') inf.state = 'chase';
      }
    }

    if (!perceived && nearestNpc && (!playerVulnerable || nearestNpcDist < distP * 0.85)) {
      const needCastN =
        ((inf.id + infectedAiTick) & 3) === 0 ||
        nearestNpcDist < 8 ||
        lastLosNpcId.get(inf.id) !== nearestNpc.id;
      let hasLosN: boolean;
      if (needCastN) {
        const dxN = nearestNpc.x - inf.x;
        const dzN = nearestNpc.z - inf.z;
        const dyN = nearestNpc.y + 1.4 - infEyeY;
        const lenN = Math.sqrt(dxN * dxN + dyN * dyN + dzN * dzN) || 1;
        const losN = world.raycast(inf.x, infEyeY, inf.z, dxN / lenN, dyN / lenN, dzN / lenN, Math.max(0.2, nearestNpcDist - 0.35), true);
        hasLosN = !losN;
        lastLosNpcId.set(inf.id, nearestNpc.id);
        lastLosNpc.set(inf.id, hasLosN);
      } else {
        hasLosN = lastLosNpc.get(inf.id) ?? false;
      }
      if (hasLosN) {
        perceived = true;
        chaseTargetKind = 'npc';
        inf.targetX = nearestNpc.x;
        inf.targetZ = nearestNpc.z;
        inf.alertTimer = 6.5;
        if (inf.state === 'idle' || inf.state === 'investigate') inf.state = 'chase';
      }
    }

    if (!perceived && playerVulnerable && activePlayer.bio.alive) {
      // Directional Field-of-View Check: zombies ONLY see you inside their forward FOV cone!
      const fwdX = Math.sin(inf.yaw);
      const fwdZ = Math.cos(inf.yaw);
      const cosFov = distP > 0.05 ? (dxP * fwdX + dzP * fwdZ) / distP : 1;
      const fovMult =
        inf.state === 'chase'
          ? cosFov >= -0.2 ? 1.0 : 0.45
          : cosFov >= 0.5
            ? 1.0
            : cosFov >= -0.04
              ? 0.44
              : distP < 1.65
                ? 1.0
                : 0.0;

      const baseVis = activePlayer.stance === 'prone' ? 11 : activePlayer.stance === 'crouch' ? 17 : 26;
      const visRange =
        fovMult <= 0
          ? 0
          : Math.max(2.2, Math.min(climate.visibilityM * 0.42, baseVis * activePlayer.stealthVisibility * fovMult));

      if (visRange > 0 && distP < visRange) {
        const needCastP =
          ((inf.id + infectedAiTick) & 3) === 0 ||
          distP < 8 ||
          (inf.state === 'chase' && ((inf.id + infectedAiTick) & 1) === 0) ||
          !lastLosPlayer.has(inf.id);
        let hasLosP: boolean;
        if (needCastP) {
          const dyP = pEyeY - infEyeY;
          const dirLen = Math.sqrt(dxP * dxP + dyP * dyP + dzP * dzP) || 1;
          const losHit = world.raycast(
            inf.x,
            infEyeY,
            inf.z,
            dxP / dirLen,
            dyP / dirLen,
            dzP / dirLen,
            Math.max(0.2, distP - 0.35),
            true,
          );
          hasLosP = !losHit;
          lastLosPlayer.set(inf.id, hasLosP);
        } else {
          hasLosP = lastLosPlayer.get(inf.id) ?? false;
        }
        if (hasLosP) {
          perceived = true;
          chaseTargetKind = 'player';
          inf.targetX = activePlayer.x;
          inf.targetZ = activePlayer.z;
          inf.alertTimer = 8.5;
          if (inf.state === 'idle' || inf.state === 'investigate') {
            inf.state = 'chase';
            // Cohesive horde & nearby peer alert spread
            for (const peer of infectedList) {
              if (!peer.alive || peer.id === inf.id || peer.state === 'eat' || peer.state !== 'idle') continue;
              const sameHorde = inf.hordeId !== undefined && peer.hordeId === inf.hordeId;
              const alertRange = sameHorde ? 16.5 : 8.5;
              const pdx = peer.x - inf.x;
              const pdz = peer.z - inf.z;
              if (pdx * pdx + pdz * pdz < alertRange * alertRange) {
                peer.state = sameHorde ? 'chase' : 'investigate';
                peer.targetX = activePlayer.x;
                peer.targetZ = activePlayer.z;
                peer.alertTimer = Math.max(peer.alertTimer, sameHorde ? 8.0 : 6.0);
              }
            }
          }
        }
      }

      if (!perceived) {
        for (const snd of sounds) {
          const heardDb = sampleOccludedSoundDb(
            world,
            snd.x,
            snd.y,
            snd.z,
            snd.db,
            inf.x,
            inf.y + 1.4,
            inf.z,
            climate.windX,
            climate.windZ,
          );
          if (heardDb > 36) {
            inf.targetX = snd.x;
            inf.targetZ = snd.z;
            inf.alertTimer = Math.max(inf.alertTimer, 6.0);
            if (inf.state === 'idle') inf.state = 'investigate';
            break;
          }
        }
      }

      if (!perceived && inf.state === 'idle') {
        for (const sc of scents) {
          const sdx = sc.x - inf.x;
          const sdz = sc.z - inf.z;
          if (sdx * sdx + sdz * sdz < 81 && sc.intensity > 0.15) {
            inf.targetX = sc.x;
            inf.targetZ = sc.z;
            inf.alertTimer = 4.5;
            inf.state = 'investigate';
            break;
          }
        }
      }
    }

    // Hunt nearby wildlife prey if no hostile humanoid target was perceived
    if (!perceived && nearestWildlife && (!playerVulnerable || distP > 14)) {
      perceived = true;
      chaseTargetKind = 'wildlife';
      inf.targetX = nearestWildlife.x;
      inf.targetZ = nearestWildlife.z;
      inf.alertTimer = Math.max(inf.alertTimer, 4.5);
      if (inf.state === 'idle' || inf.state === 'investigate') inf.state = 'chase';
    } else if (!perceived && !playerVulnerable) {
      // Creative mode: immediately drop any lingering player aggro
      if (inf.state === 'chase' || inf.state === 'windup' || inf.state === 'investigate') {
        inf.state = 'idle';
        inf.alertTimer = 0;
      }
    }

    if (inf.alertTimer > 0) {
      inf.alertTimer = Math.max(0, inf.alertTimer - dt);
      if (inf.alertTimer <= 0 && inf.state !== 'windup') {
        inf.state = 'idle';
      }
    }

    // 2. Attack Telegraph Windup -> Active Strike -> Recovery (or Carcass Feeding 'eat')
    if (inf.state === 'windup') {
      inf.attackWindupTimer -= dt;
      const strikeX =
        chaseTargetKind === 'raider' && nearestFoeRaider
          ? nearestFoeRaider.x
          : chaseTargetKind === 'npc' && nearestNpc
            ? nearestNpc.x
            : chaseTargetKind === 'wildlife' && nearestWildlife
              ? nearestWildlife.x
              : activePlayer.x;
      const strikeZ =
        chaseTargetKind === 'raider' && nearestFoeRaider
          ? nearestFoeRaider.z
          : chaseTargetKind === 'npc' && nearestNpc
            ? nearestNpc.z
            : chaseTargetKind === 'wildlife' && nearestWildlife
              ? nearestWildlife.z
              : activePlayer.z;
      inf.yaw = Math.atan2(strikeX - inf.x, strikeZ - inf.z);
      if (inf.attackWindupTimer <= 0) {
        let enteredEat = false;
        if (nearestFoeRaider && (nearestFoeRaider.x - inf.x) * (nearestFoeRaider.x - inf.x) + (nearestFoeRaider.z - inf.z) * (nearestFoeRaider.z - inf.z) < 4.6225) {
          nearestFoeRaider.hp = Math.max(0, nearestFoeRaider.hp - spec.meleeDamage);
          nearestFoeRaider.hitFlashTimer = 0.14;
          nearestFoeRaider.detectionMeter = 1.0;
          nearestFoeRaider.state = 'combat';
          nearestFoeRaider.alertTimer = 14;
          if (nearestFoeRaider.hp <= 0) {
            nearestFoeRaider.alive = false;
            nearestFoeRaider.koTimer = 0.01;
            raiderKilledId = nearestFoeRaider.id;
            if (!playerVulnerable || distP > 6.5) {
              inf.state = 'eat';
              inf.eatTimer = 3.5;
              inf.eatTargetX = nearestFoeRaider.x;
              inf.eatTargetZ = nearestFoeRaider.z;
              eatingTriggered = true;
              enteredEat = true;
            }
          }
        } else if (
          nearestNpc &&
          nearestNpc.alive !== false &&
          (nearestNpc.x - inf.x) * (nearestNpc.x - inf.x) + (nearestNpc.z - inf.z) * (nearestNpc.z - inf.z) < 4.2025
        ) {
          const prevHp = nearestNpc.hp ?? 120;
          nearestNpc.hp = Math.max(0, prevHp - spec.meleeDamage);
          nearestNpc.hitFlashTimer = 0.16;
          if (nearestNpc.hp <= 0) {
            nearestNpc.alive = false;
            npcKilledId = nearestNpc.id;
            if (!playerVulnerable || distP > 6.5) {
              inf.state = 'eat';
              inf.eatTimer = 3.6;
              inf.eatTargetX = nearestNpc.x;
              inf.eatTargetZ = nearestNpc.z;
              eatingTriggered = true;
              enteredEat = true;
            }
          }
        } else if (
          nearestWildlife &&
          nearestWildlife.alive &&
          Math.abs(nearestWildlife.y - inf.y) <= (inf.archetype === 'crawler' ? 0.95 : 1.35) &&
          (nearestWildlife.x - inf.x) * (nearestWildlife.x - inf.x) + (nearestWildlife.z - inf.z) * (nearestWildlife.z - inf.z) < 4.41
        ) {
          nearestWildlife.hp = Math.max(0, nearestWildlife.hp - spec.meleeDamage * 1.45);
          nearestWildlife.hitFlashTimer = 0.16;
          if (nearestWildlife.hp <= 0) {
            nearestWildlife.alive = false;
            nearestWildlife.fallTimer = 0;
            wildlifeKilledId = nearestWildlife.id;
            inf.state = 'eat';
            inf.eatTimer = 3.8;
            inf.eatTargetX = nearestWildlife.x;
            inf.eatTargetZ = nearestWildlife.z;
            eatingTriggered = true;
            enteredEat = true;
          }
        } else if (
          playerVulnerable &&
          distP < 1.95 &&
          Math.abs(activePlayer.y - inf.y) <= (inf.archetype === 'crawler' ? 0.95 : 1.35) &&
          activePlayer.bio.alive
        ) {
          const zones: HitZoneId[] =
            inf.archetype === 'crawler'
              ? ['leftLeg', 'rightLeg', 'pelvis']
              : ['thorax', 'leftArm', 'rightArm', 'abdomen', 'head'];
          const hitZone = zones[Math.floor(Math.random() * zones.length)];
          const bleed = Math.random() < spec.bleedChance ? 0.38 : 0;
          const finalDmg = Math.max(2, Math.round(spec.meleeDamage * damageMult));
          applyPlayerTrauma(activePlayer, hitZone, finalDmg, bleed, inf.archetype === 'ranch_heavy' ? 0.15 : 0);
          playerHit = { zone: hitZone, damage: finalDmg, attackerLabel: spec.label };
        }
        if (!enteredEat) {
          inf.state = 'recover';
        }
        inf.attackCooldown = 1.05;
        activeWindups = Math.max(0, activeWindups - 1);
      }
      continue;
    }

    if (inf.state === 'recover') {
      if (inf.attackCooldown <= 0.25) inf.state = 'chase';
      continue;
    }

    if (inf.staggerTimer > 0) {
      inf.x += inf.vx * dt;
      inf.z += inf.vz * dt;
      inf.vx *= Math.exp(-8 * dt);
      inf.vz *= Math.exp(-8 * dt);
      continue;
    }

    // Trigger telegraphed melee windup if in reach of Raider, NPC, Wildlife OR Player and token available
    const inRaiderReach = Boolean(
      nearestFoeRaider &&
      nearestFoeDist < 1.8 &&
      Math.abs(nearestFoeRaider.y - inf.y) < 1.5,
    );
    const inNpcReach = Boolean(
      nearestNpc &&
      nearestNpc.alive !== false &&
      nearestNpcDist < 1.75 &&
      Math.abs(nearestNpc.y - inf.y) < 1.5,
    );
    const inWildReach = Boolean(
      nearestWildlife &&
      nearestWildlife.alive &&
      nearestWildDist < 1.85 &&
      Math.abs(nearestWildlife.y - inf.y) < 1.5,
    );
    const inPlayerReach = Boolean(
      playerVulnerable &&
      activePlayer.bio.alive &&
      distP < 1.65 &&
      Math.abs(activePlayer.y - inf.y) <= (inf.archetype === 'crawler' ? 0.95 : 1.35) &&
      Math.abs(activePlayer.y - inf.y) < 1.4,
    );
    if (
      inf.state === 'chase' &&
      (inRaiderReach || inNpcReach || inWildReach || inPlayerReach) &&
      inf.attackCooldown <= 0 &&
      activeWindups < 3
    ) {
      inf.state = 'windup';
      inf.attackWindupTimer = 0.38;
      activeWindups++;
      telegraphTriggered = true;
      continue;
    }

    // 3. Biomechanical Movement
    const coldPenalty =
      climate.ambientTempC < 0
        ? Math.max(0.42, 1 - Math.abs(climate.ambientTempC) * 0.032 * spec.coldSensitivity)
        : 1.0;

    let desiredX = inf.targetX;
    let desiredZ = inf.targetZ;
    let moveSpeed = spec.baseSpeedMs * coldPenalty;

    if (inf.state === 'chase') {
      moveSpeed = spec.chaseSpeedMs * coldPenalty;
      if (inf.archetype === 'brisk_jogger' && distP < 10) moveSpeed *= 1.15;
    } else if (inf.state === 'investigate') {
      moveSpeed = (spec.baseSpeedMs * 1.25) * coldPenalty;
    } else {
      inf.wanderTimer -= dt;
      if (inf.wanderTimer <= 0) {
        inf.wanderTimer = 3.5 + Math.random() * 5;
        if (inf.hordeId !== undefined) {
          // Cohesive mini-horde drift: stay grouped near horde anchor while migrating slowly
          const leader = infectedList.find((m) => m.alive && m.hordeId === inf.hordeId);
          const anchorX = leader ? leader.x : inf.homeX;
          const anchorZ = leader ? leader.z : inf.homeZ;
          const ang = Math.random() * Math.PI * 2;
          const r = 1.8 + Math.random() * 4.0;
          inf.targetX = anchorX + Math.cos(ang) * r;
          inf.targetZ = anchorZ + Math.sin(ang) * r;
        } else {
          const ang = Math.random() * Math.PI * 2;
          const r = 2 + Math.random() * 5;
          inf.targetX = inf.homeX + Math.cos(ang) * r;
          inf.targetZ = inf.homeZ + Math.sin(ang) * r;
        }
      }
      desiredX = inf.targetX;
      desiredZ = inf.targetZ;
      moveSpeed = spec.baseSpeedMs * 0.55 * coldPenalty;
    }

    const toTx = desiredX - inf.x;
    const toTz = desiredZ - inf.z;
    const toDist = Math.hypot(toTx, toTz);

    // Subtle NPC-to-NPC separation force so infected spread around obstacles & never stack inside each other
    let sepX = 0;
    let sepZ = 0;
    for (let j = 0; j < infectedList.length; j++) {
      const other = infectedList[j];
      if (other.id === inf.id || !other.alive) continue;
      const sx = inf.x - other.x;
      const sz = inf.z - other.z;
      const sd2 = sx * sx + sz * sz;
      if (sd2 > 0.0001 && sd2 < 1.3225) {
        const sd = Math.sqrt(sd2);
        const push = (1.15 - sd) / 1.15;
        sepX += (sx / sd) * push * 0.85;
        sepZ += (sz / sd) * push * 0.85;
      }
    }

    const npcRadius = inf.archetype === 'crawler' ? 0.34 : 0.30;
    const npcHeight = inf.archetype === 'crawler' ? 0.56 : 1.72;

    if (toDist > 0.65) {
      const baseDirX = toTx / toDist + sepX * 0.45;
      const baseDirZ = toTz / toDist + sepZ * 0.45;
      const baseAngle = Math.atan2(baseDirX, baseDirZ);

      // Slow slightly in water or dense foliage
      const curVx = Math.floor(inf.x / VOXEL_SIZE);
      const curVy = Math.floor((inf.y + 0.08) / VOXEL_SIZE);
      const curVz = Math.floor(inf.z / VOXEL_SIZE);
      const curBlock = world.getBlock(curVx, curVy, curVz);
      const curTr = getBlockTrait(curBlock);
      const terrainSlow =
        curBlock === BLOCK_IDS.SNOWMELT_WATER
          ? 0.54
          : curTr?.isWalkThrough && curTr?.isFoliage
            ? 0.78
            : 1.0;

      // Hysteresis-stabilized 3D voxel steering (favors persistent steerBias side so zombies NEVER oscillate left/right!)
      const infTrap = sharedInfectedTrappedRegister.get(inf.id);
      const isRelaxingTrapped = Boolean(infTrap?.trapped && infTrap.relaxTimerSec > 0 && !(spec.breachesWood && inf.state === 'chase'));
      const activeBaseAngle = infTrap?.trapped && !(spec.breachesWood && inf.state === 'chase') ? infTrap.paceAngleRad : baseAngle;
      const effMoveSpeed = infTrap?.trapped && !(spec.breachesWood && inf.state === 'chase') ? Math.min(moveSpeed, 0.68) : moveSpeed;
      if (inf.steerHoldTimer > 0) inf.steerHoldTimer = Math.max(0, inf.steerHoldTimer - dt);
      const b = inf.steerBias >= 0 ? 1 : -1;
      const steerAngles = isRelaxingTrapped
        ? []
        : inf.steerHoldTimer > 0
          ? [0.62 * b, 1.15 * b, 0, -0.62 * b, 1.7 * b, -1.15 * b]
          : [0, 0.62 * b, -0.62 * b, 1.15 * b, -1.15 * b, 1.7 * b, -1.7 * b];
      let moved = false;
      let blockedDoorInfo: { vx: number; vy: number; vz: number; reinforced: boolean; isWood: boolean } | null = null;

      for (const offsetAng of steerAngles) {
        const ang = activeBaseAngle + offsetAng;
        const dirX = Math.sin(ang);
        const dirZ = Math.cos(ang);
        const targetSpeed = effMoveSpeed * terrainSlow;
        const stepDist = targetSpeed * dt;
        const stepX = inf.x + dirX * stepDist;
        const stepZ = inf.z + dirZ * stepDist;

        // Ensure infinite chunk column exists before probing
        world.ensureColumn(Math.floor(stepX / (16 * VOXEL_SIZE)), Math.floor(stepZ / (16 * VOXEL_SIZE)));

        // Probe slightly ahead for door/breachable detection
        const probeX = inf.x + dirX * (npcRadius + 0.32);
        const probeZ = inf.z + dirZ * (npcRadius + 0.32);
        const nextVx = Math.floor(probeX / VOXEL_SIZE);
        const nextVz = Math.floor(probeZ / VOXEL_SIZE);
        const footVy = Math.floor((inf.y + 0.08) / VOXEL_SIZE);

        if (offsetAng === 0) {
          const bLow = world.getBlock(nextVx, footVy, nextVz);
          const bMid = world.getBlock(nextVx, footVy + 1, nextVz);
          if (world.isSolid(nextVx, footVy, nextVz) || world.isSolid(nextVx, footVy + 1, nextVz)) {
            const checkVy = world.isSolid(nextVx, footVy + 1, nextVz) ? footVy + 1 : footVy;
            const checkId = world.isSolid(nextVx, footVy + 1, nextVz) ? bMid : bLow;
            const tr = getBlockTrait(checkId);
            if (tr) {
              blockedDoorInfo = {
                vx: nextVx,
                vy: checkVy,
                vz: nextVz,
                reinforced: Boolean(tr.doorReinforced),
                isWood: tr.ignitionTempK > 0 && !tr.doorReinforced,
              };
            }
          }
        }

        // Exact footprint slab-aware support floor: 0.54m step-up + 1.08m jump-up + buoyant swimming
        const maxStep = 0.54;
        const maxJump = inf.archetype === 'crawler' ? 0.54 : 1.08;
        let localFloor = world.getSupportFloorY(stepX, inf.y + 0.06, stepZ, npcRadius * 0.72, maxJump);
        const waterY = world.getWaterSurfaceY(stepX, inf.y + 0.4, stepZ);
        const inWater = waterY > 0;
        if (inWater) {
          const swimDepth = inf.archetype === 'crawler' ? 0.35 : 1.0;
          const swimFloor = waterY - swimDepth;
          if (swimFloor > localFloor) localFloor = swimFloor;
        }
        const drop = inf.y - localFloor;
        const climb = localFloor - inf.y;

        if (climb <= maxJump && (drop <= 3.6 || inWater)) {
          if (!world.collidesBox(stepX, Math.max(inf.y, localFloor) + 0.03, stepZ, npcRadius, npcHeight)) {
            // Smooth velocity integration so direction changes glide instead of snapping!
            const vBlend = 1 - Math.exp(-9.5 * dt);
            inf.vx += (dirX * targetSpeed - inf.vx) * vBlend;
            inf.vz += (dirZ * targetSpeed - inf.vz) * vBlend;
            const tryX = inf.x + inf.vx * dt;
            const tryZ = inf.z + inf.vz * dt;
            let tryFloor = world.getSupportFloorY(tryX, inf.y + 0.06, tryZ, npcRadius * 0.72, maxJump);
            const tryWaterY = world.getWaterSurfaceY(tryX, inf.y + 0.4, tryZ);
            if (tryWaterY > 0) {
              const swimDepth = inf.archetype === 'crawler' ? 0.35 : 1.0;
              const trySwimFloor = tryWaterY - swimDepth;
              if (trySwimFloor > tryFloor) tryFloor = trySwimFloor;
            }
            let activeFloor = localFloor;
            if (tryFloor - inf.y <= maxJump && !world.collidesBox(tryX, Math.max(inf.y, tryFloor) + 0.03, tryZ, npcRadius, npcHeight)) {
              inf.x = tryX;
              inf.z = tryZ;
              activeFloor = tryFloor;
            } else {
              inf.x = stepX;
              inf.z = stepZ;
              inf.vx = dirX * targetSpeed;
              inf.vz = dirZ * targetSpeed;
            }
            if (inWater) {
              // Smooth buoyant swimming float
              inf.y += (activeFloor - inf.y) * (1 - Math.exp(-7.5 * dt));
              inf.vy = 0;
            } else if (activeFloor - inf.y > maxStep && (inf.vy ?? 0) <= 0.1) {
              // AI Jump up 1.5–2 blocks (~0.92m) with character-equivalent impulse
              inf.vy = 6.2;
              inf.y = Math.min(activeFloor, inf.y + inf.vy * dt);
            } else if (activeFloor > inf.y + 0.02) {
              inf.y += (activeFloor - inf.y) * (1 - Math.exp(-13 * dt));
              inf.vy = 0;
            } else if (inf.y > activeFloor + 0.06) {
              inf.vy = Math.max(-14, (inf.vy ?? 0) - 18.0 * dt);
              inf.y = Math.max(activeFloor, inf.y + inf.vy * dt);
              if (inf.y <= activeFloor + 0.02) inf.vy = 0;
            } else {
              inf.y = activeFloor;
              inf.vy = 0;
            }
            if (Math.abs(offsetAng) > 0.35) {
              inf.steerBias = offsetAng > 0 ? 1 : -1;
              inf.steerHoldTimer = 0.75; // Commit to detour side cleanly!
            }
            // Smooth yaw interpolation aligned with actual movement velocity
            const velSpd = Math.hypot(inf.vx, inf.vz);
            const moveAng = velSpd > 0.15 ? Math.atan2(inf.vx, inf.vz) : ang;
            let dyaw = moveAng - inf.yaw;
            while (dyaw > Math.PI) dyaw -= Math.PI * 2;
            while (dyaw < -Math.PI) dyaw += Math.PI * 2;
            inf.yaw += dyaw * (1 - Math.exp(-6.5 * dt));
            inf.stridePhase += velSpd * dt * 2.4;
            moved = true;
            break;
          }
        }
      }

      if (!moved) {
        inf.vx *= Math.exp(-10 * dt);
        inf.vz *= Math.exp(-10 * dt);
        inf.steerBias *= -1;
        inf.steerHoldTimer = 0.5;
        const standFloor = world.getSupportFloorY(inf.x, inf.y + 0.06, inf.z, npcRadius * 0.72, 0.54);
        if (inf.y > standFloor + 0.05) {
          inf.vy = Math.max(-14, (inf.vy ?? 0) - 18.0 * dt);
          inf.y = Math.max(standFloor, inf.y + inf.vy * dt);
        }
      }
      const breachingWoodNow = Boolean(
        blockedDoorInfo && blockedDoorInfo.isWood && !blockedDoorInfo.reinforced && spec.breachesWood && inf.state === 'chase',
      );
      sharedInfectedTrappedRegister.update(inf.id, inf.x, inf.z, !breachingWoodNow && !isRelaxingTrapped, moved, dt, 4.1);

      // Crawler terrain-slope pitch conformance so prone limbs rest naturally on slopes
      if (inf.archetype === 'crawler') {
        const fwdX = inf.x + Math.sin(inf.yaw) * 0.45;
        const fwdZ = inf.z + Math.cos(inf.yaw) * 0.45;
        const bckX = inf.x - Math.sin(inf.yaw) * 0.45;
        const bckZ = inf.z - Math.cos(inf.yaw) * 0.45;
        const fH = world.getLocalFloorHeight(fwdX, inf.y, fwdZ, 0.5);
        const bH = world.getLocalFloorHeight(bckX, inf.y, bckZ, 0.5);
        const targetPitch = Math.max(-0.42, Math.min(0.42, Math.atan2(bH - fH, 0.9)));
        inf.groundPitch += (targetPitch - inf.groundPitch) * Math.min(1, dt * 8);
      } else {
        inf.groundPitch = 0;
      }

      // Restricted Door Mechanics:
      // - Standard infected CANNOT open closed doors at all.
      // - Only heavy breaching archetypes can slowly batter down non-reinforced wooden doors/walls.
      // - Reinforced Iron Bunker Doors stop ALL infected!
      if (!moved && blockedDoorInfo && spec.breachesWood && inf.state === 'chase' && inf.breachCooldown <= 0) {
        if (blockedDoorInfo.isWood && !blockedDoorInfo.reinforced) {
          inf.breachCooldown = 1.65;
          const res = world.damageBlock(blockedDoorInfo.vx, blockedDoorInfo.vy, blockedDoorInfo.vz, 34);
          if (res.broken) {
            woodBreached = { vx: blockedDoorInfo.vx, vy: blockedDoorInfo.vy, vz: blockedDoorInfo.vz };
          }
        }
      }
    }
  }

  return { playerHit, raiderKilledId, wildlifeKilledId, npcKilledId, telegraphTriggered, eatingTriggered, woodBreached };
}