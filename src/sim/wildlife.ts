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
  | 'pronghorn'
  | 'bighorn_sheep'
  | 'snowshoe_hare'
  | 'coyote'
  | 'cow'
  | 'timber_wolf'
  | 'giant_spider';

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
  pronghorn: {
    species: 'pronghorn',
    label: 'Wyoming Pronghorn',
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
    label: 'Bighorn Sheep',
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
    label: 'Wyoming Pasture Cow',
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
    label: 'Wyoming Timber Wolf',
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
    label: 'Giant Cave & Timber Spider',
    biomes: ['conifer_forest', 'alpine_ridge'],
    maxHp: 95,
    walkSpeedMs: 2.0,
    fleeSpeedMs: 4.5,
    bodyRadius: 0.52,
    bodyHeight: 0.56,
    bodyLength: 1.15,
    hasAntlers: false,
    hasCurvedHorns: false,
    coatColor: 0x292522,
    accentColor: 0x6b221e,
    yieldVenison: 0,
    yieldHide: 0,
    spookRangeM: 10,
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
    label: 'Wind River Mallard',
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
  conifer_forest: ['elk', 'mule_deer', 'snowshoe_hare', 'timber_wolf', 'giant_spider'],
  sage_plains: ['pronghorn', 'mule_deer', 'cow', 'coyote'],
  river_meadow: ['cow', 'elk', 'mule_deer', 'snowshoe_hare'],
  red_badlands: ['bighorn_sheep', 'pronghorn', 'coyote'],
  alpine_ridge: ['bighorn_sheep', 'snowshoe_hare', 'timber_wolf'],
  frontier_town: ['cow', 'coyote', 'mule_deer'],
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

  // Spawn 20 biome-authentic land animals across an 18m..78m exploration ring (infinite world!)
  for (let attempt = 0; attempt < 260 && animals.length < 20; attempt++) {
    const angle = rng() * Math.PI * 2;
    const dist = 18 + rng() * 60;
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
    });
  }

  // Ensure 3 scenic animals (Mule Deer, Elk, and Pasture Cow) spawn within valley exploration range
  const nearOffsets: Array<[number, number, AnimalSpecies]> = [
    [22, 16, 'mule_deer'],
    [-24, 19, 'elk'],
    [16, -22, 'cow'],
  ];
  for (const [ox, oz, sp] of nearOffsets) {
    const nx = playerSpawnX + ox;
    const nz = playerSpawnZ + oz;
    world.ensureColumn(Math.floor(nx / (16 * VOXEL_SIZE)), Math.floor(nz / (16 * VOXEL_SIZE)));
    const spec = ANIMAL_SPECS[sp];
    const groundY = world.getGroundHeightAt(nx, nz);
    if (!world.collidesBox(nx, groundY + 0.05, nz, spec.bodyRadius, spec.bodyHeight)) {
      animals.push({
        id: wildlifeNextId++,
        species: sp,
        x: nx,
        y: groundY,
        z: nz,
        yaw: rng() * Math.PI * 2,
        vx: 0,
        vz: 0,
        hp: spec.maxHp,
        maxHp: spec.maxHp,
        alive: true,
        harvested: false,
        state: 'graze',
        stateTimer: 4,
        stridePhase: 0,
        hitFlashTimer: 0,
        fallTimer: 0,
        targetX: nx,
        targetZ: nz,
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
    if (Math.hypot(a.x - playerX, a.z - playerZ) > 96) {
      animals.splice(i, 1);
    }
  }

  const targetCount = 20;
  let attempts = 0;
  while (animals.length < targetCount && attempts < 14) {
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
    const distCenter = Math.hypot(b.orbitCenterX - playerX, b.orbitCenterZ - playerZ);
    if (distCenter > 78) {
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
  for (const a of animals) {
    if (!a.alive) continue;
    const dx = a.x - originX;
    const dz = a.z - originZ;
    const dist = Math.hypot(dx, dz);
    if (dist < radiusM) {
      a.state = 'flee';
      a.stateTimer = 7 + Math.random() * 4;
      const len = Math.max(0.1, dist);
      a.targetX = a.x + (dx / len) * 26;
      a.targetZ = a.z + (dz / len) * 26;
    }
  }
  for (const b of birds) {
    if (!b.alive) continue;
    const dist = Math.hypot(b.x - originX, b.z - originZ);
    if (dist < radiusM * 1.15) {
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
} {
  let predatorHit: { label: string; damage: number; zone: HitZoneId } | undefined;
  let pattyDropped: { vx: number; vy: number; vz: number; sproutedMushroom: boolean } | undefined;

  // 1. Land wildlife AI: grazing, cow-patty & psilocybin sprouting, nocturnal wolves, rare giant spiders, stealth spooking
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

    // Player detection scaled dynamically by stealthVisibility!
    const toPlayerX = player.x - a.x;
    const toPlayerZ = player.z - a.z;
    const playerDist = Math.hypot(toPlayerX, toPlayerZ);
    const isPredator =
      (a.species === 'timber_wolf' && (isNight || isFullMoon || playerDist < 10)) ||
      a.species === 'giant_spider';

    if (isPredator && playerVulnerable && player.bio.alive) {
      const detectDist = a.species === 'timber_wolf' ? (isFullMoon ? 32 : isNight ? 24 : 10) : 14;
      if (playerDist < detectDist * (0.45 + player.stealthVisibility * 0.65)) {
        a.state = 'hunt';
        a.stateTimer = 8.0;
        a.targetX = player.x;
        a.targetZ = player.z;
        if (playerDist < 1.85 && Math.abs(player.y - a.y) < 1.3 && (a.attackCooldown ?? 0) <= 0) {
          a.attackCooldown = a.species === 'giant_spider' ? 1.35 : 1.15;
          const baseDmg = a.species === 'giant_spider' ? 14 : isFullMoon ? 22 : 16;
          const finalDmg = Math.max(3, Math.round(baseDmg * damageMult * (1 - Math.min(0.65, armorDamageReduction))));
          const zone: HitZoneId = Math.random() < 0.5 ? 'leftLeg' : 'rightLeg';
          applyPlayerTrauma(player, zone, finalDmg, a.species === 'giant_spider' ? 0.35 : 0.25, 0);
          predatorHit = { label: spec.label, damage: finalDmg, zone };
        }
      }
    } else {
      const effectiveSpookRange = spec.spookRangeM * (0.28 + player.stealthVisibility * 0.85);
      const playerSprintNoise = player.bio.stamina < 95 && Math.hypot(player.vx, player.vz) > 4.2 ? 1.35 : 1.0;

      if (playerDist < effectiveSpookRange * playerSprintNoise) {
        a.state = 'flee';
        a.stateTimer = 5.5;
        const len = Math.max(0.1, playerDist);
        a.targetX = a.x - (toPlayerX / len) * 26;
        a.targetZ = a.z - (toPlayerZ / len) * 26;
      }
    }

    // Ecosystem interaction: infected roaming near non-predator wildlife spook animals away
    if (!isPredator && a.state !== 'flee') {
      for (let i = 0; i < infected.length; i++) {
        const inf = infected[i];
        if (!inf.alive) continue;
        const idx = a.x - inf.x;
        const idz = a.z - inf.z;
        const idist = Math.hypot(idx, idz);
        if (idist < 10) {
          a.state = 'flee';
          a.stateTimer = 4.5;
          const len = Math.max(0.1, idist);
          a.targetX = a.x + (idx / len) * 22;
          a.targetZ = a.z + (idz / len) * 22;
          break;
        }
      }
    }

    if (a.stateTimer <= 0) {
      if (a.state === 'flee' || a.state === 'wander' || a.state === 'hunt') {
        a.state = 'graze';
        a.stateTimer = 3.2 + Math.random() * 5.0;
      } else {
        a.state = 'wander';
        a.stateTimer = 3.5 + Math.random() * 4.5;
        const angle = Math.random() * Math.PI * 2;
        const dist = 6 + Math.random() * 14;
        a.targetX = a.x + Math.cos(angle) * dist;
        a.targetZ = a.z + Math.sin(angle) * dist;
      }
    }

    let speed = 0;
    if (a.state === 'wander') speed = spec.walkSpeedMs;
    else if (a.state === 'flee') speed = spec.fleeSpeedMs;
    else if (a.state === 'hunt') speed = a.species === 'timber_wolf' ? (isFullMoon ? 4.4 : 3.8) : 3.15;

    if (speed > 0.05) {
      const dx = a.targetX - a.x;
      const dz = a.targetZ - a.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 0.6) {
        const baseYaw = Math.atan2(dx, dz);
        let moved = false;
        const steerOffsets = [0, 0.58, -0.58, 1.18, -1.18, 1.8, -1.8];
        for (const off of steerOffsets) {
          const tryYaw = baseYaw + off;
          const stepX = Math.sin(tryYaw) * speed * dt;
          const stepZ = Math.cos(tryYaw) * speed * dt;
          const candX = a.x + stepX;
          const candZ = a.z + stepZ;
          world.ensureColumn(Math.floor(candX / (16 * VOXEL_SIZE)), Math.floor(candZ / (16 * VOXEL_SIZE)));
          const floorY = world.getLocalFloorHeight(candX, a.y, candZ, VOXEL_SIZE * 1.4);
          if (Math.abs(floorY - a.y) <= VOXEL_SIZE * 1.5 && !world.collidesBox(candX, floorY + 0.05, candZ, spec.bodyRadius, spec.bodyHeight)) {
            a.x = candX;
            a.z = candZ;
            a.y += (floorY - a.y) * Math.min(1, dt * 12);
            let dyaw = tryYaw - a.yaw;
            while (dyaw > Math.PI) dyaw -= Math.PI * 2;
            while (dyaw < -Math.PI) dyaw += Math.PI * 2;
            a.yaw += dyaw * Math.min(1, dt * 8);
            a.vx = stepX / Math.max(0.001, dt);
            a.vz = stepZ / Math.max(0.001, dt);
            a.stridePhase += speed * dt * 2.6;
            moved = true;
            break;
          }
        }
        if (!moved) {
          a.state = 'graze';
          a.stateTimer = 2.0;
        }
      } else {
        a.state = 'graze';
        a.stateTimer = 3.0;
      }
    } else {
      a.vx = 0;
      a.vz = 0;
      const floorY = world.getLocalFloorHeight(a.x, a.y, a.z, VOXEL_SIZE * 1.2);
      a.y += (floorY - a.y) * Math.min(1, dt * 10);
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

  return { predatorHit, pattyDropped };
}
