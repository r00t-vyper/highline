/**
 * Wyoming Biome Wildlife & Sky Bird Ecosystem
 *
 * - 6 Biome-Matched Huntable Land Animals:
 *   - Rocky Mountain Elk (conifer_forest, river_meadow)
 *   - Mule Deer (conifer_forest, sage_plains, river_meadow)
 *   - Pronghorn Antelope (sage_plains, red_badlands)
 *   - Bighorn Sheep (alpine_ridge, red_badlands)
 *   - Snowshoe Hare (conifer_forest, alpine_ridge, river_meadow)
 *   - Prairie Coyote (sage_plains, red_badlands, frontier_town outskirts — stalks hares, flees loud gunshots)
 * - 3 Huntable Sky Birds (soaring/flocking overhead, shootable mid-air, tumble to ground to gather!):
 *   - Red-Tailed Hawk (soaring high thermals)
 *   - Mountain Raven (patrolling forests & towns, circles infected/corpses)
 *   - River Mallard (flocking over Wind River corridor)
 * - Ecosystem Blending:
 *   - Stealth concealment lets players stalk within close bow/rifle range
 *   - Gunshots & sprinting spook nearby herds & scatter low birds
 *   - Infected chase/spook wildlife; harvested venison/poultry/hide/feathers feed Cooking & Crafting benches
 */

import { BLOCK_IDS } from './catalog';
import { applyPlayerTrauma, CharacterState, HitZoneId } from './character';
import { InfectedEntity } from './infected';
import { InventorySlotItem } from './inventory';
import { HalfVoxelWorld, VOXEL_SIZE } from './voxelWorld';
import { BiomeId, getBiomeAt } from './worldGen';

export type AnimalSpecies =
  | 'elk'
  | 'mule_deer'
  | 'deer'
  | 'pronghorn'
  | 'bighorn_sheep'
  | 'snowshoe_hare'
  | 'rabbit'
  | 'squirrel'
  | 'coyote'
  | 'cow'
  | 'timber_wolf'
  | 'giant_spider'
  | 'bark_scorpion'
  | 'darkling_beetle'
  | 'dragonfly';

export type BirdSpecies = 'hawk' | 'raven' | 'mallard';

export interface AnimalSpec {
  species: AnimalSpecies;
  label: string;
  biomes: BiomeId[];
  maxHp: number;
  walkSpeedMs: number;
  fleeSpeedMs: number;
  bodyRadius: number;
  bodyHeight: number;
  bodyLength: number;
  hasAntlers: boolean;
  hasCurvedHorns: boolean;
  coatColor: number;
  accentColor: number;
  yieldVenison: number;
  yieldHide: number;
  spookRangeM: number;
}

export const ANIMAL_SPECS: Record<AnimalSpecies, AnimalSpec> = {
  elk: {
    species: 'elk',
    label: 'Rocky Mountain Elk',
    biomes: ['conifer_forest', 'river_meadow'],
    maxHp: 170,
    walkSpeedMs: 1.5,
    fleeSpeedMs: 6.4,
    bodyRadius: 0.52,
    bodyHeight: 1.55,
    bodyLength: 1.75,
    hasAntlers: true,
    hasCurvedHorns: false,
    coatColor: 0x8f7354,
    accentColor: 0x4b3828,
    yieldVenison: 4,
    yieldHide: 3,
    spookRangeM: 22,
  },
  mule_deer: {
    species: 'mule_deer',
    label: 'Mule Deer',
    biomes: ['conifer_forest', 'sage_plains', 'river_meadow'],
    maxHp: 110,
    walkSpeedMs: 1.35,
    fleeSpeedMs: 6.8,
    bodyRadius: 0.38,
    bodyHeight: 1.18,
    bodyLength: 1.25,
    hasAntlers: true,
    hasCurvedHorns: false,
    coatColor: 0x8a755e,
    accentColor: 0xd8d0c0,
    yieldVenison: 3,
    yieldHide: 2,
    spookRangeM: 20,
  },
  deer: {
    species: 'deer',
    label: 'Whitetail Deer',
    biomes: ['conifer_forest', 'river_meadow', 'sage_plains'],
    maxHp: 105,
    walkSpeedMs: 1.45,
    fleeSpeedMs: 7.2,
    bodyRadius: 0.36,
    bodyHeight: 1.14,
    bodyLength: 1.24,
    hasAntlers: true,
    hasCurvedHorns: false,
    coatColor: 0x9c7b57,
    accentColor: 0xe6e0d2,
    yieldVenison: 3,
    yieldHide: 2,
    spookRangeM: 21,
  },
  pronghorn: {
    species: 'pronghorn',
    label: 'Highline Pronghorn',
    biomes: ['sage_plains', 'red_badlands'],
    maxHp: 95,
    walkSpeedMs: 1.6,
    fleeSpeedMs: 8.2,
    bodyRadius: 0.35,
    bodyHeight: 1.1,
    bodyLength: 1.18,
    hasAntlers: false,
    hasCurvedHorns: false,
    coatColor: 0xb68150,
    accentColor: 0xebe4d6,
    yieldVenison: 2,
    yieldHide: 2,
    spookRangeM: 26,
  },
  bighorn_sheep: {
    species: 'bighorn_sheep',
    label: 'Cragback Ram',
    biomes: ['alpine_ridge', 'red_badlands'],
    maxHp: 135,
    walkSpeedMs: 1.25,
    fleeSpeedMs: 5.5,
    bodyRadius: 0.4,
    bodyHeight: 1.12,
    bodyLength: 1.2,
    hasAntlers: false,
    hasCurvedHorns: true,
    coatColor: 0x9b8c7c,
    accentColor: 0xd6cfc2,
    yieldVenison: 3,
    yieldHide: 2,
    spookRangeM: 18,
  },
  snowshoe_hare: {
    species: 'snowshoe_hare',
    label: 'Snowshoe Hare',
    biomes: ['conifer_forest', 'alpine_ridge', 'river_meadow'],
    maxHp: 28,
    walkSpeedMs: 1.1,
    fleeSpeedMs: 5.8,
    bodyRadius: 0.22,
    bodyHeight: 0.38,
    bodyLength: 0.46,
    hasAntlers: false,
    hasCurvedHorns: false,
    coatColor: 0xb5aaa0,
    accentColor: 0xe6e3dc,
    yieldVenison: 1,
    yieldHide: 1,
    spookRangeM: 12,
  },
  rabbit: {
    species: 'rabbit',
    label: 'Cottontail Rabbit',
    biomes: ['conifer_forest', 'river_meadow', 'sage_plains'],
    maxHp: 24,
    walkSpeedMs: 1.25,
    fleeSpeedMs: 6.2,
    bodyRadius: 0.18,
    bodyHeight: 0.34,
    bodyLength: 0.42,
    hasAntlers: false,
    hasCurvedHorns: false,
    coatColor: 0x9b8369,
    accentColor: 0xe8e2d5,
    yieldVenison: 1,
    yieldHide: 1,
    spookRangeM: 13,
  },
  squirrel: {
    species: 'squirrel',
    label: 'Wyoming Pine Squirrel',
    biomes: ['conifer_forest', 'river_meadow', 'alpine_ridge'],
    maxHp: 16,
    walkSpeedMs: 1.4,
    fleeSpeedMs: 5.6,
    bodyRadius: 0.14,
    bodyHeight: 0.24,
    bodyLength: 0.34,
    hasAntlers: false,
    hasCurvedHorns: false,
    coatColor: 0x8f5d38,
    accentColor: 0xc2976e,
    yieldVenison: 1,
    yieldHide: 1,
    spookRangeM: 10,
  },
  coyote: {
    species: 'coyote',
    label: 'Prairie Coyote',
    biomes: ['sage_plains', 'red_badlands', 'frontier_town'],
    maxHp: 80,
    walkSpeedMs: 1.8,
    fleeSpeedMs: 7.0,
    bodyRadius: 0.32,
    bodyHeight: 0.78,
    bodyLength: 1.05,
    hasAntlers: false,
    hasCurvedHorns: false,
    coatColor: 0x8d7d67,
    accentColor: 0x4e4338,
    yieldVenison: 1,
    yieldHide: 2,
    spookRangeM: 19,
  },
  cow: {
    species: 'cow',
    label: 'Highline Pasture Cow',
    biomes: ['river_meadow', 'sage_plains'],
    maxHp: 185,
    walkSpeedMs: 1.05,
    fleeSpeedMs: 3.4,
    bodyRadius: 0.56,
    bodyHeight: 1.42,
    bodyLength: 1.85,
    hasAntlers: false,
    hasCurvedHorns: true,
    coatColor: 0xded9ce,
    accentColor: 0x2b2824,
    yieldVenison: 4,
    yieldHide: 3,
    spookRangeM: 9,
  },
  timber_wolf: {
    species: 'timber_wolf',
    label: 'Timberline Wolf',
    biomes: ['conifer_forest', 'alpine_ridge', 'river_meadow'],
    maxHp: 115,
    walkSpeedMs: 2.1,
    fleeSpeedMs: 5.2,
    bodyRadius: 0.36,
    bodyHeight: 0.88,
    bodyLength: 1.24,
    hasAntlers: false,
    hasCurvedHorns: false,
    coatColor: 0x5c6066,
    accentColor: 0x2a2d32,
    yieldVenison: 2,
    yieldHide: 2,
    spookRangeM: 14,
  },
  giant_spider: {
    species: 'giant_spider',
    label: 'Timber Wolf Spider',
    biomes: ['conifer_forest', 'alpine_ridge'],
    maxHp: 24,
    walkSpeedMs: 1.55,
    fleeSpeedMs: 3.2,
    bodyRadius: 0.16,
    bodyHeight: 0.14,
    bodyLength: 0.28,
    hasAntlers: false,
    hasCurvedHorns: false,
    coatColor: 0x2f2823,
    accentColor: 0x5a2b22,
    yieldVenison: 0,
    yieldHide: 0,
    spookRangeM: 6,
  },
  bark_scorpion: {
    species: 'bark_scorpion',
    label: 'Mesa Bark Scorpion',
    biomes: ['red_badlands', 'sage_plains'],
    maxHp: 18,
    walkSpeedMs: 1.25,
    fleeSpeedMs: 2.6,
    bodyRadius: 0.14,
    bodyHeight: 0.12,
    bodyLength: 0.26,
    hasAntlers: false,
    hasCurvedHorns: false,
    coatColor: 0xb68a4c,
    accentColor: 0x6e4d23,
    yieldVenison: 0,
    yieldHide: 0,
    spookRangeM: 5,
  },
  darkling_beetle: {
    species: 'darkling_beetle',
    label: 'Darkling Beetle',
    biomes: ['conifer_forest', 'sage_plains', 'red_badlands'],
    maxHp: 12,
    walkSpeedMs: 0.9,
    fleeSpeedMs: 1.8,
    bodyRadius: 0.1,
    bodyHeight: 0.08,
    bodyLength: 0.18,
    hasAntlers: false,
    hasCurvedHorns: false,
    coatColor: 0x26282e,
    accentColor: 0x484d56,
    yieldVenison: 0,
    yieldHide: 0,
    spookRangeM: 4,
  },
  dragonfly: {
    species: 'dragonfly',
    label: 'Creek Dragonfly',
    biomes: ['river_meadow'],
    maxHp: 8,
    walkSpeedMs: 2.4,
    fleeSpeedMs: 4.8,
    bodyRadius: 0.1,
    bodyHeight: 0.1,
    bodyLength: 0.24,
    hasAntlers: false,
    hasCurvedHorns: false,
    coatColor: 0x2e7d8c,
    accentColor: 0x7cb8c2,
    yieldVenison: 0,
    yieldHide: 0,
    spookRangeM: 6,
  },
};

export interface BirdSpec {
  species: BirdSpecies;
  label: string;
  cruiseSpeedMs: number;
  cruiseAltAboveGround: number;
  wingSpanM: number;
  plumageColor: number;
  accentColor: number;
  yieldPoultry: number;
  yieldFeathers: number;
}

export const BIRD_SPECS: Record<BirdSpecies, BirdSpec> = {
  hawk: {
    species: 'hawk',
    label: 'Red-Tailed Hawk',
    cruiseSpeedMs: 7.8,
    cruiseAltAboveGround: 18,
    wingSpanM: 1.15,
    plumageColor: 0x6b4b34,
    accentColor: 0x9b4b2c,
    yieldPoultry: 1,
    yieldFeathers: 4,
  },
  raven: {
    species: 'raven',
    label: 'Mountain Raven',
    cruiseSpeedMs: 6.4,
    cruiseAltAboveGround: 13.5,
    wingSpanM: 0.92,
    plumageColor: 0x222428,
    accentColor: 0x353b45,
    yieldPoultry: 1,
    yieldFeathers: 3,
  },
  mallard: {
    species: 'mallard',
    label: 'Creek Mallard',
    cruiseSpeedMs: 6.9,
    cruiseAltAboveGround: 10.5,
    wingSpanM: 0.84,
    plumageColor: 0x5c5348,
    accentColor: 0x285642,
    yieldPoultry: 2,
    yieldFeathers: 3,
  },
};

export interface WildlifeEntity {
  id: number;
  species: AnimalSpecies;
  x: number;
  y: number;
  z: number;
  yaw: number;
  vx: number;
  vz: number;
  hp: number;
  maxHp: number;
  alive: boolean;
  harvested: boolean;
  state: 'graze' | 'wander' | 'alert' | 'flee' | 'hunt';
  stateTimer: number;
  stridePhase: number;
  hitFlashTimer: number;
  fallTimer: number;
  targetX: number;
  targetZ: number;
  vy?: number;
  howlTimer?: number;
  attackCooldown?: number;
  pattyTimer?: number;
  lootGrid?: Array<InventorySlotItem | null>;
}

export interface SkyBirdEntity {
  id: number;
  species: BirdSpecies;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  yaw: number;
  orbitCenterX: number;
  orbitCenterZ: number;
  orbitRadius: number;
  orbitAngle: number;
  orbitSpeed: number;
  targetAlt: number;
  wingPhase: number;
  alive: boolean;
  grounded: boolean;
  harvested: boolean;
  spookTimer: number;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const SPECIES_BY_BIOME: Record<BiomeId, AnimalSpecies[]> = {
  conifer_forest: ['deer', 'elk', 'mule_deer', 'rabbit', 'squirrel', 'snowshoe_hare', 'timber_wolf', 'giant_spider', 'darkling_beetle'],
  sage_plains: ['pronghorn', 'deer', 'mule_deer', 'rabbit', 'cow', 'coyote', 'bark_scorpion', 'darkling_beetle'],
  river_meadow: ['deer', 'rabbit', 'squirrel', 'cow', 'elk', 'mule_deer', 'snowshoe_hare', 'dragonfly'],
  red_badlands: ['bighorn_sheep', 'pronghorn', 'rabbit', 'coyote', 'bark_scorpion', 'darkling_beetle'],
  alpine_ridge: ['bighorn_sheep', 'squirrel', 'snowshoe_hare', 'timber_wolf'],
  frontier_town: ['cow', 'rabbit', 'coyote', 'deer'],
  scorched_timber_burn: ['coyote', 'bark_scorpion', 'darkling_beetle', 'rabbit'],
  alkali_salt_flats: ['pronghorn', 'coyote', 'bark_scorpion', 'darkling_beetle'],
  peat_bog_mire: ['deer', 'rabbit', 'dragonfly', 'giant_spider'],
  alpine_talus_ridge: ['bighorn_sheep', 'snowshoe_hare', 'timber_wolf', 'squirrel'],
  ashfall_exclusion_zone: ['coyote', 'darkling_beetle', 'giant_spider', 'bark_scorpion'],
  flooded_quarry_flats: ['deer', 'dragonfly', 'rabbit', 'coyote'],
};

let wildlifeNextId = 1;

export function spawnWyomingWildlife(
  world: HalfVoxelWorld,
  seed: number,
  playerSpawnX: number,
  playerSpawnZ: number,
): { animals: WildlifeEntity[]; birds: SkyBirdEntity[] } {
  const rng = mulberry32(seed ^ 0x51a7c3f1);
  const animals: WildlifeEntity[] = [];
  const birds: SkyBirdEntity[] = [];

  // Spawn 26 biome-authentic land animals across an 16m..80m exploration ring (infinite world!)
  for (let attempt = 0; attempt < 320 && animals.length < 26; attempt++) {
    const angle = rng() * Math.PI * 2;
    const dist = 16 + rng() * 64;
    const x = playerSpawnX + Math.cos(angle) * dist;
    const z = playerSpawnZ + Math.sin(angle) * dist;

    world.ensureColumn(Math.floor(x / (16 * VOXEL_SIZE)), Math.floor(z / (16 * VOXEL_SIZE)));
    const vx = Math.floor(x / VOXEL_SIZE);
    const vz = Math.floor(z / VOXEL_SIZE);
    const groundY = world.getGroundHeightAt(x, z);
    const vyFoot = Math.max(1, Math.floor(groundY / VOXEL_SIZE) - 1);
    const blockUnder = world.getBlock(vx, vyFoot, vz);
    if (blockUnder === BLOCK_IDS.SNOWMELT_WATER) continue;

    const biome = getBiomeAt(vx, vz);
    const pool = dist < 65
      ? SPECIES_BY_BIOME[biome].filter((sp) => sp !== 'timber_wolf' && sp !== 'giant_spider')
      : SPECIES_BY_BIOME[biome];
    const safePool = pool.length > 0 ? pool : (['mule_deer'] as AnimalSpecies[]);
    const species = safePool[Math.floor(rng() * safePool.length)];
    const spec = ANIMAL_SPECS[species];
    if (world.collidesBox(x, groundY + 0.05, z, spec.bodyRadius, spec.bodyHeight)) continue;

    animals.push({
      id: wildlifeNextId++,
      species,
      x,
      y: groundY,
      z,
      yaw: rng() * Math.PI * 2,
      vx: 0,
      vy: 0,
      vz: 0,
      hp: spec.maxHp,
      maxHp: spec.maxHp,
      alive: true,
      harvested: false,
      state: rng() < 0.55 ? 'graze' : 'wander',
      stateTimer: 2 + rng() * 6,
      stridePhase: rng() * Math.PI * 2,
      hitFlashTimer: 0,
      fallTimer: 0,
      targetX: x,
      targetZ: z,
      howlTimer: species === 'timber_wolf' ? 10 + rng() * 18 : undefined,
    });
  }

  // Ensure lively scenic frontier wildlife (Whitetail Deer, Rabbit, Pine Squirrel, Elk, Cow & outer Timber Wolves)
  const nearOffsets: Array<[number, number, AnimalSpecies]> = [
    [22, 16, 'deer'],
    [-24, 19, 'elk'],
    [16, -22, 'cow'],
    [-14, 12, 'rabbit'],
    [13, 18, 'squirrel'],
    [-54, -46, 'timber_wolf'],
    [58, -52, 'timber_wolf'],
  ];
  for (const [ox, oz, sp] of nearOffsets) {
    const nx = playerSpawnX + ox;
    const nz = playerSpawnZ + oz;
    world.ensureColumn(Math.floor(nx / (16 * VOXEL_SIZE)), Math.floor(nz / (16 * VOXEL_SIZE)));
    const spec = ANIMAL_SPECS[sp];
    const groundY = world.getGroundHeightAt(nx, nz);
    const vyFoot = Math.max(1, Math.floor(groundY / VOXEL_SIZE) - 1);
    if (world.getBlock(Math.floor(nx / VOXEL_SIZE), vyFoot, Math.floor(nz / VOXEL_SIZE)) === BLOCK_IDS.SNOWMELT_WATER) continue;
    if (!world.collidesBox(nx, groundY + 0.05, nz, spec.bodyRadius, spec.bodyHeight)) {
      animals.push({
        id: wildlifeNextId++,
        species: sp,
        x: nx,
        y: groundY,
        z: nz,
        yaw: rng() * Math.PI * 2,
        vx: 0,
        vy: 0,
        vz: 0,
        hp: spec.maxHp,
        maxHp: spec.maxHp,
        alive: true,
        harvested: false,
        state: sp === 'timber_wolf' ? 'wander' : 'graze',
        stateTimer: 4,
        stridePhase: 0,
        hitFlashTimer: 0,
        fallTimer: 0,
        targetX: nx,
        targetZ: nz,
        howlTimer: sp === 'timber_wolf' ? 12 + rng() * 16 : undefined,
        pattyTimer: sp === 'cow' ? 14 + rng() * 16 : undefined,
        attackCooldown: 0,
      });
    }
  }

  // Spawn just 4 sparse, atmospheric soaring Wyoming sky birds (2 Hawks, 1 Raven, 1 Mallard)
  const sparseSpecies: BirdSpecies[] = ['hawk', 'hawk', 'raven', 'mallard'];
  for (let i = 0; i < sparseSpecies.length; i++) {
    const species = sparseSpecies[i];
    const spec = BIRD_SPECS[species];
    const spreadAng = (i / sparseSpecies.length) * Math.PI * 2 + rng() * 0.9;
    const cx = playerSpawnX + Math.cos(spreadAng) * (18 + rng() * 24);
    const cz = playerSpawnZ + Math.sin(spreadAng) * (18 + rng() * 24);
    const orbitRadius = 26 + rng() * 22;
    const angle = rng() * Math.PI * 2;
    const bx = cx + Math.cos(angle) * orbitRadius;
    const bz = cz + Math.sin(angle) * orbitRadius;
    world.ensureColumn(Math.floor(bx / (16 * VOXEL_SIZE)), Math.floor(bz / (16 * VOXEL_SIZE)));
    const ground = world.getGroundHeightAt(bx, bz);
    const alt = ground + spec.cruiseAltAboveGround + 5 + rng() * 5;

    birds.push({
      id: wildlifeNextId++,
      species,
      x: bx,
      y: Math.min(world.sizeY * VOXEL_SIZE - 2, alt),
      z: bz,
      vx: 0,
      vy: 0,
      vz: 0,
      yaw: angle + Math.PI * 0.5,
      orbitCenterX: cx,
      orbitCenterZ: cz,
      orbitRadius,
      orbitAngle: angle,
      orbitSpeed: (rng() < 0.5 ? 1 : -1) * (spec.cruiseSpeedMs / Math.max(18, orbitRadius)),
      targetAlt: alt,
      wingPhase: rng() * Math.PI * 2,
      alive: true,
      grounded: false,
      harvested: false,
      spookTimer: 0,
    });
  }

  return { animals, birds };
}

/**
 * Infinite-world wildlife & bird maintenance:
 * Recycles distant animals (> 95m) into fresh biome-matched herds ahead of exploration,
 * and smoothly drifts the 4 sparse bird orbit centers as the player travels across the valley.
 */
export function maintainInfiniteWildlife(
  animals: WildlifeEntity[],
  birds: SkyBirdEntity[],
  world: HalfVoxelWorld,
  playerX: number,
  playerZ: number,
): void {
  // Recycle far-behind animals so infinite exploration stays populated with biome-matched game
  for (let i = animals.length - 1; i >= 0; i--) {
    const a = animals[i];
    const ax = a.x - playerX;
    const az = a.z - playerZ;
    if (ax * ax + az * az > 9216) {
      animals.splice(i, 1);
    }
  }

  const targetCount = 26;
  let attempts = 0;
  while (animals.length < targetCount && attempts < 18) {
    attempts++;
    const angle = Math.random() * Math.PI * 2;
    const dist = 42 + Math.random() * 40;
    const x = playerX + Math.cos(angle) * dist;
    const z = playerZ + Math.sin(angle) * dist;
    const cx = Math.floor(x / (16 * VOXEL_SIZE));
    const cz = Math.floor(z / (16 * VOXEL_SIZE));
    if (!world.generatedColumns.has(`${cx},${cz}`)) continue;

    const vx = Math.floor(x / VOXEL_SIZE);
    const vz = Math.floor(z / VOXEL_SIZE);
    const groundY = world.getGroundHeightAt(x, z);
    const vyFoot = Math.max(1, Math.floor(groundY / VOXEL_SIZE) - 1);
    if (world.getBlock(vx, vyFoot, vz) === BLOCK_IDS.SNOWMELT_WATER) continue;

    const biome = getBiomeAt(vx, vz);
    const pool = SPECIES_BY_BIOME[biome];
    const species = pool[Math.floor(Math.random() * pool.length)];
    const spec = ANIMAL_SPECS[species];
    if (world.collidesBox(x, groundY + 0.05, z, spec.bodyRadius, spec.bodyHeight)) continue;

    animals.push({
      id: wildlifeNextId++,
      species,
      x,
      y: groundY,
      z,
      yaw: Math.random() * Math.PI * 2,
      vx: 0,
      vz: 0,
      hp: spec.maxHp,
      maxHp: spec.maxHp,
      alive: true,
      harvested: false,
      state: Math.random() < 0.6 ? 'graze' : 'wander',
      stateTimer: 2.5 + Math.random() * 5,
      stridePhase: Math.random() * Math.PI * 2,
      hitFlashTimer: 0,
      fallTimer: 0,
      targetX: x,
      targetZ: z,
    });
  }

  // Gently migrate bird orbit centers when the player travels far from their territory
  for (const b of birds) {
    if (!b.alive) continue;
    const bcx = b.orbitCenterX - playerX;
    const bcz = b.orbitCenterZ - playerZ;
    if (bcx * bcx + bcz * bcz > 6084) {
      b.orbitCenterX += (playerX - b.orbitCenterX) * 0.25;
      b.orbitCenterZ += (playerZ - b.orbitCenterZ) * 0.25;
    }
  }
}

export function spookWildlifeByNoise(
  animals: WildlifeEntity[],
  birds: SkyBirdEntity[],
  originX: number,
  originZ: number,
  radiusM: number,
): void {
  const radiusM2 = radiusM * radiusM;
  const birdRadiusM2 = radiusM * 1.15 * (radiusM * 1.15);
  for (const a of animals) {
    if (!a.alive) continue;
    const dx = a.x - originX;
    const dz = a.z - originZ;
    const dist2 = dx * dx + dz * dz;
    if (dist2 < radiusM2) {
      a.state = 'flee';
      a.stateTimer = 7 + Math.random() * 4;
      const len = Math.max(0.1, Math.sqrt(dist2));
      a.targetX = a.x + (dx / len) * 26;
      a.targetZ = a.z + (dz / len) * 26;
    }
  }
  for (const b of birds) {
    if (!b.alive) continue;
    const bdx = b.x - originX;
    const bdz = b.z - originZ;
    if (bdx * bdx + bdz * bdz < birdRadiusM2) {
      b.spookTimer = 5.5;
    }
  }
}

export function applyAnimalHit(
  animal: WildlifeEntity,
  energyJ: number,
  hitX: number,
  hitZ: number,
): { killed: boolean } {
  if (!animal.alive) return { killed: false };
  const dmg = Math.max(18, energyJ * 0.095);
  animal.hp -= dmg;
  animal.hitFlashTimer = 0.16;
  if (animal.hp <= 0) {
    animal.hp = 0;
    animal.alive = false;
    animal.fallTimer = 0;
    return { killed: true };
  }
  // Wounded animal bolts away from shot
  animal.state = 'flee';
  animal.stateTimer = 9;
  const dx = animal.x - hitX;
  const dz = animal.z - hitZ;
  const len = Math.hypot(dx, dz) || 1;
  animal.targetX = animal.x + (dx / len) * 28;
  animal.targetZ = animal.z + (dz / len) * 28;
  return { killed: false };
}

export function applyBirdHit(bird: SkyBirdEntity): { killed: boolean } {
  if (!bird.alive) return { killed: false };
  bird.alive = false;
  bird.grounded = false;
  bird.vy = -1.2;
  return { killed: true };
}

export function stepWildlifeAndBirds(
  animals: WildlifeEntity[],
  birds: SkyBirdEntity[],
  world: HalfVoxelWorld,
  player: CharacterState,
  infected: InfectedEntity[],
  dt: number,
  isNight = false,
  isFullMoon = false,
  playerVulnerable = true,
  armorDamageReduction = 0,
  damageMult = 1.0,
): {
  predatorHit?: { label: string; damage: number; zone: HitZoneId };
  pattyDropped?: { vx: number; vy: number; vz: number; sproutedMushroom: boolean };
  wolfHowlDistM?: number;
} {
  let predatorHit: { label: string; damage: number; zone: HitZoneId } | undefined;
  let pattyDropped: { vx: number; vy: number; vz: number; sproutedMushroom: boolean } | undefined;
  let wolfHowlDistM: number | undefined;

  const isPreySpecies = (sp: AnimalSpecies): boolean =>
    sp === 'deer' ||
    sp === 'mule_deer' ||
    sp === 'elk' ||
    sp === 'pronghorn' ||
    sp === 'bighorn_sheep' ||
    sp === 'rabbit' ||
    sp === 'snowshoe_hare' ||
    sp === 'squirrel' ||
    sp === 'cow';

  // 1. Land wildlife AI: grazing, cow-patty sprouting, active wolf/coyote predator-prey chases, and 3D block traversal
  for (const a of animals) {
    if (a.hitFlashTimer > 0) a.hitFlashTimer = Math.max(0, a.hitFlashTimer - dt);
    if (a.attackCooldown && a.attackCooldown > 0) a.attackCooldown = Math.max(0, a.attackCooldown - dt);
    if (!a.alive) {
      a.fallTimer = Math.min(1, a.fallTimer + dt * 2.4);
      continue;
    }

    const spec = ANIMAL_SPECS[a.species];
    a.stateTimer -= dt;

    // Pasture Cows periodically drop Cow Patties that can sprout Psilocybin Mushrooms nearby!
    if (a.species === 'cow') {
      a.pattyTimer = (a.pattyTimer ?? 22) - dt;
      if (a.pattyTimer <= 0) {
        a.pattyTimer = 28 + Math.random() * 24;
        const pVx = Math.floor(a.x / VOXEL_SIZE);
        const pVy = Math.floor((a.y + 0.08) / VOXEL_SIZE);
        const pVz = Math.floor(a.z / VOXEL_SIZE);
        if (world.getBlock(pVx, pVy, pVz) === BLOCK_IDS.AIR && world.isSolid(pVx, pVy - 1, pVz)) {
          world.setBlock(pVx, pVy, pVz, BLOCK_IDS.COW_PATTY);
          let sprouted = false;
          if (Math.random() < 0.65) {
            const mx = pVx + (Math.random() < 0.5 ? 1 : -1);
            const mz = pVz + (Math.random() < 0.5 ? 1 : -1);
            if (world.getBlock(mx, pVy, mz) === BLOCK_IDS.AIR && world.isSolid(mx, pVy - 1, mz)) {
              world.setBlock(mx, pVy, mz, BLOCK_IDS.PSILOCYBIN_MUSHROOM);
              sprouted = true;
            }
          }
          pattyDropped = { vx: pVx, vy: pVy, vz: pVz, sproutedMushroom: sprouted };
        }
      }
    }

    const toPlayerX = player.x - a.x;
    const toPlayerZ = player.z - a.z;
    const playerDist = Math.hypot(toPlayerX, toPlayerZ);
    const isWolf = a.species === 'timber_wolf';
    const isCoyote = a.species === 'coyote';
    const isBug = a.species === 'giant_spider' || a.species === 'bark_scorpion';
    const isPredator = isWolf || isBug;

    // Wolves howl periodically in the woods and rally nearby packmates!
    if (isWolf) {
      a.howlTimer = (a.howlTimer ?? 18) - dt;
      if (a.howlTimer <= 0) {
        a.howlTimer = (isFullMoon ? 16 : isNight ? 24 : 38) + Math.random() * 20;
        if (playerDist < 72 && (wolfHowlDistM === undefined || playerDist < wolfHowlDistM)) {
          wolfHowlDistM = playerDist;
        }
      }
    }

    // Strict Creative Mode immunity: predators never hunt or attack invulnerable Creative players
    let huntingPrey = false;
    if (isPredator && !playerVulnerable && a.state === 'hunt') {
      a.state = 'wander';
      a.stateTimer = 2.0;
    }

    // Single combined animals pass per entity: prey scan (wolf/coyote), pack rally (wolf), and predator-fear scan (prey/coyote)
    const isPrey = isPreySpecies(a.species);
    let bestPrey: WildlifeEntity | null = null;
    let bestPreyDist2 = isWolf ? 576 : 196; // 24m^2 / 14m^2
    let fleePred: WildlifeEntity | null = null;
    let fleePredDx = 0;
    let fleePredDz = 0;
    let fleePredDist2 = Infinity;

    const wolfDetectPlayer =
      isWolf &&
      playerVulnerable &&
      player.bio.alive &&
      playerDist < (isFullMoon ? 34 : isNight ? 26 : 16) * (0.45 + player.stealthVisibility * 0.65);

    if (isWolf || isCoyote || isPrey) {
      for (let i = 0; i < animals.length; i++) {
        const other = animals[i];
        if (!other.alive || other.id === a.id) continue;
        const odx = other.x - a.x;
        const odz = other.z - a.z;
        const od2 = odx * odx + odz * odz;

        // Wolf pack rally when detecting player (22m -> 484)
        if (wolfDetectPlayer && other.species === 'timber_wolf' && od2 < 484) {
          other.state = 'hunt';
          other.stateTimer = Math.max(other.stateTimer, 5.0);
          other.targetX = player.x;
          other.targetZ = player.z;
          continue;
        }

        // Predator-to-prey hunt candidate (skip when wolf already chasing player)
        if ((isWolf && !wolfDetectPlayer) || isCoyote) {
          if (isPreySpecies(other.species) && (!isCoyote || other.species === 'rabbit' || other.species === 'snowshoe_hare' || other.species === 'squirrel')) {
            if (od2 < bestPreyDist2 && Math.abs(other.y - a.y) < 4.5) {
              bestPreyDist2 = od2;
              bestPrey = other;
            }
          }
        }

        // Prey predator-fear check (wolf 18m -> 324, coyote 11m -> 121)
        if (isPrey && !fleePred && (other.species === 'timber_wolf' || other.species === 'coyote')) {
          const fearDist2 = other.species === 'timber_wolf' ? 324 : 121;
          if (od2 < fearDist2) {
            fleePred = other;
            fleePredDx = -odx;
            fleePredDz = -odz;
            fleePredDist2 = od2;
          }
        }
      }
    }

    // Active Predator AI: Timber Wolves & Coyotes stalk & hunt live prey animals!
    if (isWolf || isCoyote) {
      if (wolfDetectPlayer) {
        a.state = 'hunt';
        a.stateTimer = 6.5;
        a.targetX = player.x;
        a.targetZ = player.z;
        if (playerDist < 1.9 && Math.abs(player.y - a.y) < 1.35 && (a.attackCooldown ?? 0) <= 0) {
          a.attackCooldown = 1.1;
          const baseDmg = isFullMoon ? 22 : 16;
          const finalDmg = Math.max(2, Math.round(baseDmg * damageMult * (1 - Math.min(0.65, armorDamageReduction))));
          const zone: HitZoneId = Math.random() < 0.5 ? 'leftLeg' : 'rightLeg';
          applyPlayerTrauma(player, zone, finalDmg, 0.28, 0);
          predatorHit = { label: spec.label, damage: finalDmg, zone };
        }
      } else if (bestPrey) {
        huntingPrey = true;
        a.state = 'hunt';
        a.stateTimer = 5.0;
        a.targetX = bestPrey.x;
        a.targetZ = bestPrey.z;
        if (bestPreyDist2 < 2.7225 && Math.abs(bestPrey.y - a.y) < 1.25 && (a.attackCooldown ?? 0) <= 0) {
          a.attackCooldown = 1.25;
          applyAnimalHit(bestPrey, isWolf ? 340 : 180, a.x, a.z);
        }
      }
    } else if (isBug && playerVulnerable && player.bio.alive) {
      const detectDist = 7.5 * (0.45 + player.stealthVisibility * 0.65);
      if (playerDist < detectDist) {
        a.state = 'hunt';
        a.stateTimer = 5.5;
        a.targetX = player.x;
        a.targetZ = player.z;
        if (playerDist < 1.15 && Math.abs(player.y - a.y) < 1.1 && (a.attackCooldown ?? 0) <= 0) {
          a.attackCooldown = 1.45;
          const finalDmg = Math.max(2, Math.round(4 * damageMult * (1 - Math.min(0.65, armorDamageReduction))));
          const zone: HitZoneId = Math.random() < 0.5 ? 'leftLeg' : 'rightLeg';
          applyPlayerTrauma(player, zone, finalDmg, 0.12, 0);
          predatorHit = { label: spec.label, damage: finalDmg, zone };
        }
      }
    }

    // Prey & Coyote threat awareness: flee approaching predators (wolves/coyotes), infected, and close noisy players
    if (!isWolf && !isBug && !huntingPrey) {
      // 1) Flee nearby wolves / coyotes (already located in the merged animals pass)
      if (fleePred) {
        a.state = 'flee';
        a.stateTimer = 5.5;
        const len = Math.max(0.1, Math.sqrt(fleePredDist2));
        a.targetX = a.x + (fleePredDx / len) * 24;
        a.targetZ = a.z + (fleePredDz / len) * 24;
      }

      // 2) Flee approaching Survival player scaled by stealthVisibility
      if (playerVulnerable && a.state !== 'flee') {
        const effectiveSpookRange = spec.spookRangeM * (0.28 + player.stealthVisibility * 0.85);
        const playerSpeed2 = player.vx * player.vx + player.vz * player.vz;
        const playerSprintNoise = player.bio.stamina < 95 && playerSpeed2 > 17.64 ? 1.35 : 1.0;
        if (playerDist < effectiveSpookRange * playerSprintNoise) {
          a.state = 'flee';
          a.stateTimer = 5.5;
          const len = Math.max(0.1, playerDist);
          a.targetX = a.x - (toPlayerX / len) * 26;
          a.targetZ = a.z - (toPlayerZ / len) * 26;
        }
      }

      // 3) Flee nearby roaming infected (17.5m heightened threat awareness -> 306.25)
      if (a.state !== 'flee') {
        for (let i = 0; i < infected.length; i++) {
          const inf = infected[i];
          if (!inf.alive) continue;
          const idx = a.x - inf.x;
          const idz = a.z - inf.z;
          const idist2 = idx * idx + idz * idz;
          if (idist2 < 306.25) {
            a.state = 'flee';
            a.stateTimer = 5.2;
            const len = Math.max(0.1, Math.sqrt(idist2));
            a.targetX = a.x + (idx / len) * 26;
            a.targetZ = a.z + (idz / len) * 26;
            break;
          }
        }
      }
    }

    if (a.stateTimer <= 0) {
      if (a.state === 'flee' || a.state === 'wander' || a.state === 'hunt') {
        a.state = 'graze';
        a.stateTimer = 2.8 + Math.random() * 4.5;
      } else {
        a.state = 'wander';
        a.stateTimer = 3.5 + Math.random() * 4.8;
        const angle = Math.random() * Math.PI * 2;
        const dist = 7 + Math.random() * 15;
        a.targetX = a.x + Math.cos(angle) * dist;
        a.targetZ = a.z + Math.sin(angle) * dist;
      }
    }

    let speed = 0;
    if (a.state === 'wander') speed = spec.walkSpeedMs;
    else if (a.state === 'flee') speed = spec.fleeSpeedMs;
    else if (a.state === 'hunt') {
      speed = isWolf ? (isFullMoon ? 5.2 : 4.5) : isCoyote ? 4.4 : 3.15;
    }

    // 3D vertical block traversal: consistent slab/half-meter step-up & smooth non-jittering ground tracking
    const maxStepUp = spec.bodyHeight < 0.45 ? 0.54 : 0.62;
    const probeRad = Math.min(0.24, spec.bodyRadius * 0.58);

    if (speed > 0.05) {
      const dx = a.targetX - a.x;
      const dz = a.targetZ - a.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 0.6) {
        const baseYaw = Math.atan2(dx, dz);
        let moved = false;
        const steerOffsets = [0, 0.52, -0.52, 1.05, -1.05, 1.65, -1.65, 2.35, -2.35];
        for (let pass = 0; pass < 2 && !moved; pass++) {
          for (const off of steerOffsets) {
            const tryYaw = baseYaw + off;
            const stepX = Math.sin(tryYaw) * speed * dt;
            const stepZ = Math.cos(tryYaw) * speed * dt;
            const candX = a.x + stepX;
            const candZ = a.z + stepZ;
            world.ensureColumn(Math.floor(candX / (16 * VOXEL_SIZE)), Math.floor(candZ / (16 * VOXEL_SIZE)));
            const centerFloorY = world.getSupportFloorY(candX, a.y + 0.06, candZ, 0.04, maxStepUp);
            const wideFloorY = world.getSupportFloorY(candX, a.y + 0.06, candZ, probeRad, maxStepUp);
            // Blend edge detection conservatively so wildlife doesn't pop up onto adjacent walls before reaching them
            let floorY = wideFloorY - centerFloorY > 0.28 && wideFloorY > a.y + 0.28 ? centerFloorY : Math.max(centerFloorY, wideFloorY);
            const waterY = world.getWaterSurfaceY(candX, a.y + 0.4, candZ);
            const inWater = waterY > 0;
            if (inWater) {
              const swimDepth = spec.bodyHeight * 0.55;
              const swimFloor = waterY - swimDepth;
              if (swimFloor > floorY) floorY = swimFloor;
            }
            const climb = floorY - a.y;
            const drop = a.y - floorY;

            // In pass 0 wander, prefer dry land unless fleeing or swimming
            if (inWater && (a.state === 'wander' || a.state === 'graze') && pass === 0) continue;

            if (
              climb <= maxStepUp &&
              (drop <= 2.8 || inWater) &&
              !world.collidesBox(candX, Math.max(a.y, floorY) + 0.04, candZ, Math.min(0.36, spec.bodyRadius * 0.8), spec.bodyHeight)
            ) {
              a.x = candX;
              a.z = candZ;
              if (inWater) {
                // Buoyant swimming across lakes and rivers
                a.y += (floorY - a.y) * Math.min(1, dt * 7.5);
                a.vy = 0;
              } else if (floorY > a.y + 0.015) {
                // Smooth bounded step-up speed onto slabs & half-meter blocks (zero oscillation!)
                const stepRise = Math.min(floorY - a.y, Math.max(dt * 3.8, (floorY - a.y) * Math.min(1, dt * 11)));
                a.y += stepRise;
                a.vy = 0;
              } else if (a.y > floorY + 0.08) {
                // Smooth gravity drop down ledges/hills
                a.vy = Math.max(-14, (a.vy ?? 0) - 18.0 * dt);
                a.y = Math.max(floorY, a.y + a.vy * dt);
                if (a.y <= floorY + 0.02) {
                  a.y = floorY;
                  a.vy = 0;
                }
              } else if (Math.abs(a.y - floorY) <= 0.03) {
                // Hysteresis deadband prevents micro-jitter on block edges
                a.vy = 0;
              } else {
                a.y += (floorY - a.y) * Math.min(1, dt * 14);
                a.vy = 0;
              }
              let dyaw = tryYaw - a.yaw;
              while (dyaw > Math.PI) dyaw -= Math.PI * 2;
              while (dyaw < -Math.PI) dyaw += Math.PI * 2;
              a.yaw += dyaw * Math.min(1, dt * 8.5);
              a.vx = stepX / Math.max(0.001, dt);
              a.vz = stepZ / Math.max(0.001, dt);
              a.stridePhase += speed * dt * 2.6;
              moved = true;
              break;
            }
          }
        }
        if (!moved) {
          // Pick a fresh wander direction instead of freezing permanently on an obstacle
          const randAng = Math.random() * Math.PI * 2;
          a.targetX = a.x + Math.cos(randAng) * 10;
          a.targetZ = a.z + Math.sin(randAng) * 10;
          a.state = 'wander';
          a.stateTimer = 2.0;
          a.vx = 0;
          a.vz = 0;
        }
      } else {
        a.state = 'graze';
        a.stateTimer = 2.8;
      }
    } else {
      a.vx = 0;
      a.vz = 0;
      const floorY = world.getSupportFloorY(a.x, a.y + 0.06, a.z, 0.05, 0.35);
      if (a.y > floorY + 0.07) {
        a.vy = Math.max(-14, (a.vy ?? 0) - 18.0 * dt);
        a.y = Math.max(floorY, a.y + a.vy * dt);
        if (a.y <= floorY + 0.02) {
          a.y = floorY;
          a.vy = 0;
        }
      } else if (Math.abs(floorY - a.y) > 0.03) {
        a.y += (floorY - a.y) * Math.min(1, dt * 10);
        a.vy = 0;
      }
    }
  }

  // 2. Sky Birds: sparse soaring/flapping orbits & ballistic tumble-to-ground when shot!
  for (const b of birds) {
    if (!b.alive) {
      if (!b.grounded) {
        b.vy -= 9.81 * dt;
        b.x += b.vx * dt;
        b.z += b.vz * dt;
        b.y += b.vy * dt;
        b.vx *= Math.exp(-1.5 * dt);
        b.vz *= Math.exp(-1.5 * dt);
        world.ensureColumn(Math.floor(b.x / (16 * VOXEL_SIZE)), Math.floor(b.z / (16 * VOXEL_SIZE)));
        const groundY = world.getLocalFloorHeight(b.x, b.y + 0.5, b.z, 2.0);
        if (b.y <= groundY + 0.12) {
          b.y = groundY + 0.12;
          b.vy = 0;
          b.vx = 0;
          b.vz = 0;
          b.grounded = true;
        }
      }
      continue;
    }

    const spec = BIRD_SPECS[b.species];
    if (b.spookTimer > 0) b.spookTimer = Math.max(0, b.spookTimer - dt);
    const speedMult = b.spookTimer > 0 ? 1.75 : 1.0;

    b.orbitAngle += b.orbitSpeed * speedMult * dt;
    const prevX = b.x;
    const prevZ = b.z;
    const wobble = Math.sin(b.orbitAngle * 2.1) * 4.5;
    const nextX = b.orbitCenterX + Math.cos(b.orbitAngle) * (b.orbitRadius + wobble);
    const nextZ = b.orbitCenterZ + Math.sin(b.orbitAngle) * (b.orbitRadius - wobble * 0.6);
    b.vx = (nextX - prevX) / Math.max(0.001, dt);
    b.vz = (nextZ - prevZ) / Math.max(0.001, dt);
    b.x = nextX;
    b.z = nextZ;
    b.yaw = Math.atan2(b.vx, b.vz);

    const groundY = world.getGroundHeightAt(b.x, b.z);
    const spookClimb = b.spookTimer > 0 ? 5.0 : 0;
    const desiredY = Math.min(
      world.sizeY * VOXEL_SIZE - 1.5,
      groundY + spec.cruiseAltAboveGround + 4.5 + spookClimb + Math.sin(b.orbitAngle * 1.5) * 1.6,
    );
    b.y += (desiredY - b.y) * Math.min(1, dt * 1.6);

    const flapRate = b.species === 'hawk' ? (b.spookTimer > 0 ? 11 : 4.6) : b.species === 'mallard' ? 12.0 : 8.0;
    b.wingPhase += dt * flapRate * (b.spookTimer > 0 ? 1.4 : 1.0);
  }

  return { predatorHit, pattyDropped, wolfHowlDistM };
}