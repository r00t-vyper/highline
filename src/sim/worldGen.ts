/**
 * Infinite Unlimited Multi-Biome Procedural Frontier World Generator
 *
 * - 100% UNLIMITED streaming X/Z coordinates (-∞ to +∞), 32m vertical relief (64 half-voxels).
 * - Domain-warped FBM topography: rolling sage valleys, meandering snowmelt rivers,
 *   terraced Red Desert sandstone mesas, dense conifer slopes, and alpine granite ridges.
 * - Deterministic Infinite Macro-Grid Landmarks (every 112m × 112m sector generates unique
 *   grounded Watch Towers, Frontier Towns, Timber Ranches, Red Barn Farms, Ranger Cabins,
 *   or Badlands Uranium Mines with zero floating/hanging blocks!).
 * - Framed 2-voxel-wide Double Doors, stained/clear glass windows, 4 specialized crafting
 *   workbenches, and readable nailed wall notes/posters/paintings.
 * - On-demand streaming via `world.ensureColumn(cx, cz)` + dynamic POI & wall decal callbacks.
 */

import { BLOCK_IDS, getBlockTrait } from './catalog';
import {
  WorldContainer,
  WorldPropPlacement,
  clearDoorApproach,
  makeContainer,
  makeProp,
  resetPrefabIds,
  stampBackyardShed,
} from './prefabs';
import {
  StructureContext,
  stampCampsite,
  stampGrainSilo,
  stampPlaneCrashSite,
  stampRoadsideAmbulance,
  stampSuburbNeighborhood,
  stampTrailerPark,
  stampUraniumSludgeCave,
  stampVaultBunker,
  stampWeedFarm,
} from './structures';
import {
  CHUNKS_Y,
  DEFAULT_TEMP_K,
  HalfVoxelWorld,
  SUBCHUNK_SIZE,
  VOXEL_SIZE,
  WORLD_VY,
  packEnvField,
} from './voxelWorld';
import {
  EXPANSION_BIOME_REGISTRY,
  EXPANSION_ITEM_REGISTRY,
  type ExpansionBiomeId,
} from './ironAshfallRegistry';
import {
  FIREARM_DISPLAY_LABELS,
  WorldLootItem,
  createWorldLootItem,
  rollExpansionLootForContainer,
} from './worldLoot';

export type WeatherPreset =
  | 'clear'
  | 'dawn'
  | 'noon'
  | 'fog'
  | 'chinook'
  | 'squall'
  | 'blizzard'
  | 'night'
  | 'full_moon';

export type BiomeId =
  | 'conifer_forest'
  | 'sage_plains'
  | 'river_meadow'
  | 'red_badlands'
  | 'alpine_ridge'
  | 'frontier_town'
  | ExpansionBiomeId;

export const BIOME_LABELS: Record<BiomeId, string> = {
  conifer_forest: 'Timberline Conifer Forest',
  sage_plains: 'Sagebrush High Plains',
  river_meadow: 'Snowmelt River Meadow',
  red_badlands: 'Red Mesa Badlands',
  alpine_ridge: 'Highline Alpine Ridge',
  frontier_town: 'Highline Frontier Town',
  scorched_timber_burn: EXPANSION_BIOME_REGISTRY.scorched_timber_burn.name,
  alkali_salt_flats: EXPANSION_BIOME_REGISTRY.alkali_salt_flats.name,
  peat_bog_mire: EXPANSION_BIOME_REGISTRY.peat_bog_mire.name,
  alpine_talus_ridge: EXPANSION_BIOME_REGISTRY.alpine_talus_ridge.name,
  ashfall_exclusion_zone: EXPANSION_BIOME_REGISTRY.ashfall_exclusion_zone.name,
  flooded_quarry_flats: EXPANSION_BIOME_REGISTRY.flooded_quarry_flats.name,
};

export interface ClimateState {
  preset: WeatherPreset;
  timeOfDayHours: number; // 0..24
  dayCount: number; // 1-indexed survival day (drives 8-phase moon cycle!)
  ambientTempC: number;
  windSpeedMs: number;
  windDirRad: number;
  windX: number;
  windZ: number;
  rainIntensity: number; // 0..1
  snowIntensity: number; // 0..1
  visibilityM: number;
  surfaceWetness: number; // 0..1
  surfaceSnowDust: number; // 0..1
}

export interface WorldPoiMetadata {
  name: string;
  x: number;
  y: number;
  z: number;
  role: string;
  kind:
    | 'ranch'
    | 'watchtower'
    | 'town'
    | 'mine'
    | 'farm'
    | 'checkpoint'
    | 'crash'
    | 'weed_farm'
    | 'campsite'
    | 'silo'
    | 'trailer_park'
    | 'suburb'
    | 'vault'
    | 'ambulance';
}

export interface WallDecalPlacement {
  id: string;
  x: number;
  y: number;
  z: number;
  nx: number;
  nz: number;
  kind: 'note' | 'poster' | 'painting' | 'map' | 'warning';
  title: string;
  body: string;
}

export interface GeneratedWyomingWorld {
  seed: number;
  world: HalfVoxelWorld;
  spawn: { x: number; y: number; z: number; yaw: number };
  crashBeacon: { x: number; y: number; z: number };
  pois: WorldPoiMetadata[];
  wallDecals: WallDecalPlacement[];
  worldLoot: WorldLootItem[];
  containers: WorldContainer[];
  props: WorldPropPlacement[];
  raiderCamps: Array<{ x: number; y: number; z: number; label: string }>;
  suburbZones: Array<{ x: number; y: number; z: number }>;
  ghoulCaves: Array<{ x: number; y: number; z: number }>;
  climate: ClimateState;
  /** Samples deterministic terrain surface height (in half-voxels) at ANY (vx, vz) in the infinite world */
  sampleTerrainHeightVy: (vx: number, vz: number) => number;
  /** Samples deterministic biome at ANY (vx, vz) in the infinite world */
  sampleBiome: (vx: number, vz: number) => BiomeId;
  /** Streams chunks around (worldX, worldZ) prioritized along optional look direction (lookDirX, lookDirZ) */
  streamAround: (
    worldX: number,
    worldZ: number,
    loadRadiusChunks: number,
    unloadRadiusChunks: number,
    maxColsPerTick?: number,
    lookDirX?: number,
    lookDirZ?: number,
  ) => {
    generatedCols: number;
    newWallDecals: WallDecalPlacement[];
    newLoot: WorldLootItem[];
    newContainers: WorldContainer[];
    newProps: WorldPropPlacement[];
    evictedChunkKeys: number[];
  };
}

export const WATER_LEVEL_VY = 38; // 19.0m sea/river plane (gives 19m deep underground caves + 45m peaks/sky!)
const MACRO_CELL_VX = 256; // 128m × 128m vast frontier landmark grid cells

// Fast deterministic integer hash (works cleanly for negative & positive coords!)
export function hashInt(x: number, z: number, seed: number): number {
  let n = Math.imul(x | 0, 374761393) + Math.imul(z | 0, 668265263) + Math.imul(seed | 0, 1442695041);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

function smoothNoise(x: number, z: number, seed: number): number {
  const xi = Math.floor(x);
  const zi = Math.floor(z);
  const xf = x - xi;
  const zf = z - zi;
  const u = xf * xf * (3 - 2 * xf);
  const v = zf * zf * (3 - 2 * zf);
  const a = hashInt(xi, zi, seed);
  const b = hashInt(xi + 1, zi, seed);
  const c = hashInt(xi, zi + 1, seed);
  const d = hashInt(xi + 1, zi + 1, seed);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

function fbm2D(x: number, z: number, seed: number, octaves = 4): number {
  let sum = 0;
  let amp = 0.5;
  let freq = 1;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += smoothNoise(x * freq, z * freq, seed + i * 131) * amp;
    norm += amp;
    amp *= 0.5;
    freq *= 2.03;
  }
  return sum / norm;
}

function ridgedNoise2D(x: number, z: number, seed: number): number {
  const n = fbm2D(x, z, seed, 3);
  return 1 - Math.abs(n * 2 - 1);
}

// Active world seed for stateless helper `getBiomeAt(vx, vz)`
let activeWorldSeed = 430720;

export function createInitialClimate(preset: WeatherPreset = 'clear'): ClimateState {
  const state: ClimateState = {
    preset,
    timeOfDayHours: 14.5, // Bright Wyoming Afternoon daylight on start!
    dayCount: preset === 'full_moon' ? 4 : 1,
    ambientTempC: 15.5,
    windSpeedMs: 4.8,
    windDirRad: 0.42,
    windX: 4.3,
    windZ: 2.0,
    rainIntensity: 0,
    snowIntensity: 0,
    visibilityM: 240,
    surfaceWetness: 0.04,
    surfaceSnowDust: 0.0,
  };
  applyWeatherPreset(state, preset, true);
  return state;
}

export function applyWeatherPreset(climate: ClimateState, preset: WeatherPreset, immediate = false): void {
  climate.preset = preset;
  if (preset === 'clear') {
    climate.timeOfDayHours = 14.5;
    climate.ambientTempC = 15.5;
    climate.windSpeedMs = 4.6;
    climate.rainIntensity = 0;
    climate.snowIntensity = 0;
    climate.visibilityM = 240;
    if (immediate) {
      climate.surfaceWetness = 0.04;
      climate.surfaceSnowDust = 0;
    }
  } else if (preset === 'dawn') {
    climate.timeOfDayHours = 6.2;
    climate.ambientTempC = 3.5;
    climate.windSpeedMs = 3.8;
    climate.rainIntensity = 0;
    climate.snowIntensity = 0;
    climate.visibilityM = 165;
    if (immediate) {
      climate.surfaceWetness = 0.12;
      climate.surfaceSnowDust = 0.04;
    }
  } else if (preset === 'noon') {
    climate.timeOfDayHours = 12.6;
    climate.ambientTempC = 17.5;
    climate.windSpeedMs = 4.2;
    climate.rainIntensity = 0;
    climate.snowIntensity = 0;
    climate.visibilityM = 240;
    if (immediate) {
      climate.surfaceWetness = 0.02;
      climate.surfaceSnowDust = 0;
    }
  } else if (preset === 'fog') {
    climate.timeOfDayHours = 7.4;
    climate.ambientTempC = 5.0;
    climate.windSpeedMs = 2.4;
    climate.rainIntensity = 0.08;
    climate.snowIntensity = 0;
    climate.visibilityM = 62;
    if (immediate) {
      climate.surfaceWetness = 0.34;
      climate.surfaceSnowDust = 0;
    }
  } else if (preset === 'chinook') {
    climate.timeOfDayHours = 15.2;
    climate.ambientTempC = 8.5;
    climate.windSpeedMs = 15.8;
    climate.rainIntensity = 0.06;
    climate.snowIntensity = 0;
    climate.visibilityM = 150;
    if (immediate) {
      climate.surfaceWetness = 0.14;
      climate.surfaceSnowDust = 0.02;
    }
  } else if (preset === 'squall') {
    climate.timeOfDayHours = 14.2;
    climate.ambientTempC = 4.5;
    climate.windSpeedMs = 11.4;
    climate.rainIntensity = 0.88;
    climate.snowIntensity = 0;
    climate.visibilityM = 90;
    if (immediate) {
      climate.surfaceWetness = 0.86;
      climate.surfaceSnowDust = 0;
    }
  } else if (preset === 'blizzard') {
    climate.timeOfDayHours = 13.5;
    climate.ambientTempC = -14.5;
    climate.windSpeedMs = 19.6;
    climate.rainIntensity = 0;
    climate.snowIntensity = 0.96;
    climate.visibilityM = 58;
    if (immediate) {
      climate.surfaceWetness = 0.25;
      climate.surfaceSnowDust = 0.88;
    }
  } else if (preset === 'night') {
    climate.timeOfDayHours = 22.8;
    climate.ambientTempC = -1.5;
    climate.windSpeedMs = 4.2;
    climate.rainIntensity = 0;
    climate.snowIntensity = 0;
    climate.visibilityM = 115;
    if (immediate) {
      climate.surfaceWetness = 0.08;
      climate.surfaceSnowDust = 0.04;
    }
  } else if (preset === 'full_moon') {
    climate.timeOfDayHours = 23.4;
    climate.dayCount = 4; // Index 4 = Full Moon in 8-phase cycle!
    climate.ambientTempC = -3.0;
    climate.windSpeedMs = 5.6;
    climate.rainIntensity = 0;
    climate.snowIntensity = 0;
    climate.visibilityM = 145;
    if (immediate) {
      climate.surfaceWetness = 0.08;
      climate.surfaceSnowDust = 0.06;
    }
  }
  climate.windX = Math.cos(climate.windDirRad) * climate.windSpeedMs;
  climate.windZ = Math.sin(climate.windDirRad) * climate.windSpeedMs;
}

export function stepClimate(climate: ClimateState, dt: number): void {
  const prevHour = climate.timeOfDayHours;
  climate.timeOfDayHours = (climate.timeOfDayHours + dt * 0.012) % 24;
  if (climate.timeOfDayHours < prevHour) {
    climate.dayCount += 1;
  }
  const gust = Math.sin(climate.timeOfDayHours * 18) * 1.4;
  const effWind = Math.max(1.2, climate.windSpeedMs + gust);
  climate.windX = Math.cos(climate.windDirRad) * effWind;
  climate.windZ = Math.sin(climate.windDirRad) * effWind;

  const targetWet = climate.rainIntensity > 0.1 ? 0.92 : climate.snowIntensity > 0.1 ? 0.25 : 0.04;
  climate.surfaceWetness += (targetWet - climate.surfaceWetness) * Math.min(1, dt * 0.12);

  const targetSnow = climate.snowIntensity > 0.1 ? 0.9 : climate.ambientTempC < -2 ? 0.45 : 0;
  climate.surfaceSnowDust += (targetSnow - climate.surfaceSnowDust) * Math.min(1, dt * 0.08);
}

/**
 * Computes continuous infinite meandering river factor (0 = river center, 1 = far from river).
 */
export function sampleRiverFactor(vx: number, vz: number, seed = activeWorldSeed): number {
  const warpX = (fbm2D(vx * 0.0042, vz * 0.0042, seed + 51, 3) - 0.5) * 58;
  const warpZ = (fbm2D(vx * 0.0042 + 19.2, vz * 0.0042 - 7.4, seed + 89, 3) - 0.5) * 58;
  const r = fbm2D((vx + warpX) * 0.0034, (vz + warpZ) * 0.0034, seed + 211, 3);
  return Math.abs(r - 0.5) * 2; // 0 along meandering broad riverbeds
}

/**
 * Computes secondary woodland & meadow creek factor (0 = creek center, 1 = far from creek).
 */
export function sampleCreekFactor(vx: number, vz: number, seed = activeWorldSeed): number {
  const warpX = (fbm2D(vx * 0.0078, vz * 0.0078, seed + 163, 2) - 0.5) * 32;
  const warpZ = (fbm2D(vx * 0.0078 - 11.4, vz * 0.0078 + 23.1, seed + 199, 2) - 0.5) * 32;
  const c = fbm2D((vx + warpX) * 0.0068, (vz + warpZ) * 0.0068, seed + 349, 3);
  return Math.abs(c - 0.5) * 2;
}

/**
 * Legacy helper retained for audio river proximity: returns approximate river proximity in meters.
 */
export function riverCenterVx(vz: number): number {
  return 162 + Math.sin(vz * 0.028) * 14 + Math.cos(vz * 0.013) * 6;
}

/**
 * Classifies ANY infinite voxel coordinate (vx, vz) into one of 6 organic Wyoming biomes
 * using continuous domain-warped temperature, moisture, elevation, and river fields.
 */
export function getBiomeAt(vx: number, vz: number, seed = activeWorldSeed): BiomeId {
  // Keep town plaza biome label crisp around frontier town macro-cells
  const cellX = Math.floor(vx / MACRO_CELL_VX);
  const cellZ = Math.floor(vz / MACRO_CELL_VX);
  if (cellX === 0 && cellZ === 0) {
    // Rich starting valley layout while still domain-warped and randomized by seed
    const jx = (hashInt(0, 0, seed + 17) - 0.5) * 18;
    const jz = (hashInt(0, 0, seed + 29) - 0.5) * 18;
    if (Math.hypot(vx - (128 + jx), vz - (176 + jz)) < 34) return 'frontier_town';
  } else {
    const roll = hashInt(cellX, cellZ, seed + 701);
    if (roll > 0.86) {
      const halfCell = Math.floor(MACRO_CELL_VX * 0.5);
      const cx = cellX * MACRO_CELL_VX + halfCell + Math.floor((hashInt(cellX, cellZ, seed + 709) - 0.5) * 96);
      const cz = cellZ * MACRO_CELL_VX + halfCell + Math.floor((hashInt(cellX, cellZ, seed + 719) - 0.5) * 96);
      if (Math.hypot(vx - cx, vz - cz) < 32) return 'frontier_town';
    }
  }

  const riverDist = sampleRiverFactor(vx, vz, seed);
  const creekDist = sampleCreekFactor(vx, vz, seed);
  if (riverDist < 0.105 || creekDist < 0.044) return 'river_meadow';

  const warpX = (fbm2D(vx * 0.0032, vz * 0.0032, seed + 307, 2) - 0.5) * 42;
  const warpZ = (fbm2D(vx * 0.0032 + 11.7, vz * 0.0032 + 3.1, seed + 331, 2) - 0.5) * 42;
  const wx = vx + warpX;
  const wz = vz + warpZ;

  const elevField = fbm2D(wx * 0.0034, wz * 0.0034, seed + 401, 3);
  const tempField = fbm2D(wx * 0.0029 + 41.3, wz * 0.0029 - 22.1, seed + 467, 3);
  const moistField = fbm2D(wx * 0.0036 - 17.4, wz * 0.0036 + 53.8, seed + 521, 3);
  const anomField = fbm2D(wx * 0.0027 - 83.2, wz * 0.0027 + 29.7, seed + 613, 3);

  // Outer Iron & Ashfall expansion biomes (keep starter plane crash clearing gentle & natural!)
  const distFromOrigin = Math.hypot(vx - 120, vz - 120);
  if (distFromOrigin > 140) {
    if (anomField > 0.72 && tempField > 0.50) return 'ashfall_exclusion_zone';
    if (anomField > 0.63 && elevField > 0.54) return 'alpine_talus_ridge';
    if (anomField > 0.61 && moistField < 0.42 && tempField > 0.52) return 'scorched_timber_burn';
    if (anomField < 0.30 && moistField > 0.58) return 'peat_bog_mire';
    if (anomField < 0.33 && tempField > 0.54 && moistField < 0.43) return 'alkali_salt_flats';
    if (anomField < 0.34 && elevField < 0.45 && moistField > 0.46) return 'flooded_quarry_flats';
  }

  if (elevField > 0.67) return 'alpine_ridge';
  if (tempField > 0.59 && moistField < 0.45) return 'red_badlands';
  if (moistField > 0.49) return 'conifer_forest';
  return 'sage_plains';
}

/**
 * Continuous infinite terrain height sampler (in 0.5m voxels) at ANY (vx, vz) ∈ (-∞, +∞).
 * Creates realistic gently rolling Wyoming basins, terraced red-desert mesas, carved riverbeds,
 * forested hillsides, and dramatic snowline alpine peaks up to 24m!
 */
export function sampleInfiniteTerrainHeightVy(vx: number, vz: number, seed = activeWorldSeed): number {
  const warpX = (fbm2D(vx * 0.0058, vz * 0.0058, seed + 13, 3) - 0.5) * 34;
  const warpZ = (fbm2D(vx * 0.0058 + 8.3, vz * 0.0058 - 14.1, seed + 29, 3) - 0.5) * 34;
  const wx = vx + warpX;
  const wz = vz + warpZ;

  const macro = fbm2D(wx * 0.004, wz * 0.004, seed + 101, 4);
  const hills = fbm2D(wx * 0.012, wz * 0.012, seed + 157, 3);
  const detail = fbm2D(vx * 0.034, vz * 0.034, seed + 193, 2);
  const ridge = ridgedNoise2D(wx * 0.0052, wz * 0.0052, seed + 229);
  const crag = ridgedNoise2D(vx * 0.014, vz * 0.014, seed + 271);

  // Versatile volatile topography: sweeping valleys, sculpted hillcrests, and crisp ridgelines
  let h = WATER_LEVEL_VY + 0.6 + macro * 14.8 + (hills - 0.5) * 7.8 + (detail - 0.5) * 2.2 + ridge * 4.2;

  // Dramatic alpine mountain ranges & rocky escarpments where elevation field peaks
  const elevField = fbm2D(wx * 0.0034, wz * 0.0034, seed + 401, 3);
  if (elevField > 0.54) {
    const alpineT = Math.min(1, (elevField - 0.54) / 0.28);
    h += alpineT * alpineT * (26.0 + ridge * 18.0 + crag * 4.5);
  }

  // Smoothly blended biome elevation features (zero sudden step-jumps across biome boundaries!)
  const tempField = fbm2D(wx * 0.0029 + 31.4, wz * 0.0029 - 19.7, seed + 419, 3);
  const moistField = fbm2D(wx * 0.0031 - 44.2, wz * 0.0031 + 27.1, seed + 433, 3);
  const smoothstep01 = (e0: number, e1: number, x: number): number => {
    const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
    return t * t * (3 - 2 * t);
  };
  const badlandsWeight = smoothstep01(0.50, 0.66, tempField) * (1 - smoothstep01(0.36, 0.54, moistField));
  if (badlandsWeight > 0.001) {
    const mesa = fbm2D(wx * 0.0088, wz * 0.0088, seed + 613, 3);
    let mesaDelta = 0;
    if (mesa > 0.56) {
      const scaled = (mesa - 0.56) * 28;
      const stepBase = Math.floor(scaled);
      const stepFrac = scaled - stepBase;
      const softFrac = stepFrac * stepFrac * (3 - 2 * stepFrac);
      mesaDelta = (stepBase + softFrac) * 1.45;
    } else if (mesa < 0.34) {
      const canyonT = Math.min(1, (0.34 - mesa) / 0.22);
      mesaDelta = -canyonT * canyonT * 4.4;
    }
    h += mesaDelta * badlandsWeight;
  }
  const coniferWeight = smoothstep01(0.41, 0.58, moistField);
  if (coniferWeight > 0.001) {
    h += (crag - 0.5) * 2.4 * coniferWeight;
  }

  // Gentle valley clearing around starting crash & ranch plaza (vx ~95..140, vz ~95..145)
  const startDist = Math.hypot(vx - 118, vz - 122);
  if (startDist < 36) {
    const flatT = 1 - Math.max(0, (startDist - 16) / 20);
    h = h * (1 - flatT * 0.8) + (WATER_LEVEL_VY + 3.5) * (flatT * 0.8);
  }

  // Carve broad meandering snowmelt river channel & deeper water beds
  const riverFactor = sampleRiverFactor(vx, vz, seed);
  if (riverFactor < 0.115) {
    const t = Math.max(0, 1 - riverFactor / 0.115);
    const smoothT = t * t * (3 - 2 * t);
    const bedY = WATER_LEVEL_VY - 5.4;
    h = h * (1 - smoothT) + bedY * smoothT;
  }

  // Carve secondary woodland & meadow creeks feeding into the valley
  const creekFactor = sampleCreekFactor(vx, vz, seed);
  if (creekFactor < 0.048 && startDist > 26 && h < WATER_LEVEL_VY + 9.5) {
    const ct = Math.max(0, 1 - creekFactor / 0.048);
    const smoothCt = ct * ct * (3 - 2 * ct);
    const creekBedY = WATER_LEVEL_VY - 2.4;
    h = h * (1 - smoothCt * 0.88) + creekBedY * (smoothCt * 0.88);
  }

  return Math.max(8, Math.min(WORLD_VY - 22, Math.round(h)));
}

/**
 * Deterministic LOD tree canopy hint matching exact ecological grove distribution so distant LOD rings
 * render conifers & aspens seamlessly aligned with real LOD0 trees!
 */
export function sampleLodTreeHint(
  vx: number,
  vz: number,
  seed = activeWorldSeed,
): { kind: 'conifer' | 'aspen' | 'pine'; heightVox: number; crownR: number } | null {
  const gy = sampleInfiniteTerrainHeightVy(vx, vz, seed);
  if (gy <= WATER_LEVEL_VY || gy >= WATER_LEVEL_VY + 18) return null;
  if (Math.hypot(vx - 120, vz - 120) < 28) return null;
  const biome = getBiomeAt(vx, vz, seed);
  if (biome === 'red_badlands') return null;
  const groveField =
    smoothNoise(vx * 0.032, vz * 0.032, seed + 6203) * 0.65 +
    smoothNoise(vx * 0.095, vz * 0.095, seed + 6217) * 0.35;
  const r = hashInt(vx, vz, seed + 911);
  if (biome === 'conifer_forest' && groveField > 0.34 && r > 0.30) {
    return r > 0.82
      ? { kind: 'pine', heightVox: 16, crownR: 3.0 }
      : { kind: 'conifer', heightVox: 12, crownR: 2.3 };
  }
  if (biome === 'river_meadow' && groveField > 0.45 && r > 0.56) {
    return { kind: 'aspen', heightVox: 10, crownR: 2.2 };
  }
  if (biome === 'sage_plains' && groveField > 0.52 && r > 0.72) {
    return { kind: 'conifer', heightVox: 10, crownR: 2.0 };
  }
  if (biome === 'alpine_ridge' && gy < WATER_LEVEL_VY + 13 && groveField > 0.40 && r > 0.58) {
    return { kind: 'conifer', heightVox: 11, crownR: 2.1 };
  }
  return null;
}

export interface LodStructureHint {
  key: string;
  kind: LandmarkPlacement['kind'];
  vx: number;
  vy: number;
  vz: number;
  radiusVx: number;
}

/**
 * Returns deterministic distant landmark sites around (centerVx, centerVz) for LOD building silhouettes.
 */
export function sampleLandmarksForLod(
  centerVx: number,
  centerVz: number,
  maxRadiusVx: number,
  seed = activeWorldSeed,
): LodStructureHint[] {
  const minCellX = Math.floor((centerVx - maxRadiusVx) / MACRO_CELL_VX);
  const maxCellX = Math.floor((centerVx + maxRadiusVx) / MACRO_CELL_VX);
  const minCellZ = Math.floor((centerVz - maxRadiusVx) / MACRO_CELL_VX);
  const maxCellZ = Math.floor((centerVz + maxRadiusVx) / MACRO_CELL_VX);
  const out: LodStructureHint[] = [];
  for (let cz = minCellZ; cz <= maxCellZ; cz++) {
    for (let cx = minCellX; cx <= maxCellX; cx++) {
      for (const lm of computeCellLandmarks(cx, cz, seed)) {
        const d = Math.hypot(lm.vx - centerVx, lm.vz - centerVz);
        if (d <= maxRadiusVx) {
          out.push({
            key: lm.key,
            kind: lm.kind,
            vx: lm.vx,
            vy: sampleInfiniteTerrainHeightVy(lm.vx, lm.vz, seed),
            vz: lm.vz,
            radiusVx: lm.radiusVx,
          });
        }
      }
    }
  }
  return out;
}

interface LandmarkPlacement {
  key: string;
  kind:
    | 'ranch_farm'
    | 'frontier_town'
    | 'watchtower'
    | 'uranium_mine'
    | 'ranger_cabin'
    | 'weed_farm'
    | 'campsite'
    | 'grain_silo'
    | 'trailer_park'
    | 'suburb'
    | 'vault_bunker'
    | 'ambulance';
  vx: number;
  vz: number;
  radiusVx: number;
  cellX: number;
  cellZ: number;
  title: string;
  variant?: number;
}

const TOWN_NAMES = [
  'Highline',
  'Dry Creek',
  'Timber Crossing',
  'Redrock Flats',
  'Cinder Ridge',
  'Red Butte',
  'Pine Hollow',
  'Windfall',
];
const TOWER_NAMES = [
  'Ironwood Lookout',
  'Timberline Watchtower',
  'Red Canyon Tower',
  'Eagle Vista Lookout',
  'Crowsnest Fire Tower',
  'Rattlesnake Ridge Tower',
  'Greyback Lookout',
];
const RANCH_NAMES = [
  'Highline Ranch',
  'Lazy Spur Homestead',
  'Broken Wheel Farm',
  'Cottonwood Ranch',
  'Elkhorn Outfitters',
  'Split Rail Barn',
];

export type StructureSiteKind = LandmarkPlacement['kind'] | 'crash';

export const STRUCTURE_SHORE_BUFFER_VX = 12; // 6.0m dry shoreline bank beyond every pad + 4-voxel apron
export const DRY_RIVER_FACTOR_MIN = 0.145; // generous bank outside carved river channel (0.115)
export const DRY_CREEK_FACTOR_MIN = 0.062; // generous bank outside carved creek channel (0.048)
export const DRY_HEIGHT_MIN_VY = WATER_LEVEL_VY + 2; // >= 1.0m dry elevation above WATER_LEVEL_VY

/**
 * Authoritative voxel footprint bounds relative to (vx, vz) for every structure spawner,
 * INCLUDING leveled pads, side sheds, underground reactor halls, and the 4-voxel feathered apron.
 */
export function getStructureFootprintBounds(kind: StructureSiteKind): {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
} {
  switch (kind) {
    case 'crash':
      return { minX: -24, maxX: 18, minZ: -16, maxZ: 16 };
    case 'watchtower':
      return { minX: -9, maxX: 9, minZ: -9, maxZ: 9 };
    case 'ranch_farm':
      // Red barn pad [vx-38..vx-21], ranch cabin + shed [vx+2..vx+26], apron +4
      return { minX: -42, maxX: 30, minZ: -18, maxZ: 16 };
    case 'frontier_town':
      return { minX: -44, maxX: 44, minZ: -30, maxZ: 30 };
    case 'ranger_cabin':
      return { minX: -11, maxX: 11, minZ: -11, maxZ: 14 };
    case 'uranium_mine':
      // Adit pad [-4..4, -5..2] + subterranean Continuity Vault Reactor Hall extending to mZ-22, apron +4
      return { minX: -10, maxX: 10, minZ: -26, maxZ: 6 };
    case 'weed_farm':
      return { minX: -16, maxX: 16, minZ: -14, maxZ: 14 };
    case 'campsite':
      return { minX: -11, maxX: 11, minZ: -11, maxZ: 11 };
    case 'grain_silo':
      return { minX: -11, maxX: 11, minZ: -11, maxZ: 11 };
    case 'trailer_park':
      return { minX: -24, maxX: 24, minZ: -20, maxZ: 20 };
    case 'suburb':
      return { minX: -36, maxX: 36, minZ: -30, maxZ: 30 };
    case 'vault_bunker':
      // Surface hatch/shed + underground steel chamber [hatchVx-6..hatchVx+7, hatchVz-5..hatchVz+7], apron +4
      return { minX: -10, maxX: 11, minZ: -9, maxZ: 11 };
    case 'ambulance':
      return { minX: -9, maxX: 9, minZ: -9, maxZ: 9 };
  }
}

export function isDryTerrainPoint(px: number, pz: number, seed = activeWorldSeed): boolean {
  if (sampleRiverFactor(px, pz, seed) < DRY_RIVER_FACTOR_MIN) return false;
  const h = sampleInfiniteTerrainHeightVy(px, pz, seed);
  if (h < DRY_HEIGHT_MIN_VY) return false;
  // Creeks carve only when h < WATER_LEVEL_VY + 9.5; guard generously below WATER_LEVEL_VY + 10.5
  if (h < WATER_LEVEL_VY + 10.5 && sampleCreekFactor(px, pz, seed) < DRY_CREEK_FACTOR_MIN) return false;
  return true;
}

/**
 * Densely checks a structure's true padded footprint plus a generous shoreline buffer against
 * WATER_LEVEL_VY, lakes/low basins, rivers, and carved creeks.
 */
export function isStructureFootprintDry(
  vx: number,
  vz: number,
  kind: StructureSiteKind,
  seed = activeWorldSeed,
  shoreBufferVx = STRUCTURE_SHORE_BUFFER_VX,
): boolean {
  const b = getStructureFootprintBounds(kind);
  const minX = vx + b.minX - shoreBufferVx;
  const maxX = vx + b.maxX + shoreBufferVx;
  const minZ = vz + b.minZ - shoreBufferVx;
  const maxZ = vz + b.maxZ + shoreBufferVx;
  const step = 2;
  if (!isDryTerrainPoint(vx, vz, seed)) return false;
  for (let z = minZ; z <= maxZ; z += step) {
    for (let x = minX; x <= maxX; x += step) {
      if (!isDryTerrainPoint(x, z, seed)) return false;
    }
    if (!isDryTerrainPoint(maxX, z, seed)) return false;
  }
  for (let x = minX; x <= maxX; x += step) {
    if (!isDryTerrainPoint(x, maxZ, seed)) return false;
  }
  if (!isDryTerrainPoint(maxX, maxZ, seed)) return false;
  return true;
}

const cell0LandmarkCache = new Map<number, LandmarkPlacement[]>();
function getCachedCoreLandmarks(seed: number): LandmarkPlacement[] {
  let cached = cell0LandmarkCache.get(seed);
  if (!cached) {
    if (cell0LandmarkCache.size > 16) cell0LandmarkCache.clear();
    cached = computeCellLandmarks(0, 0, seed);
    cell0LandmarkCache.set(seed, cached);
  }
  return cached;
}

function computeCellLandmarks(cellX: number, cellZ: number, seed: number): LandmarkPlacement[] {
  const out: LandmarkPlacement[] = [];

  const isDrySite = (vx: number, vz: number, kind: LandmarkPlacement['kind']): boolean =>
    isStructureFootprintDry(vx, vz, kind, seed, STRUCTURE_SHORE_BUFFER_VX);

  // Fixed isolated wilderness anchor for the opening Plane Crash clearing
  const CRASH_BASE_VX = 120;
  const CRASH_BASE_VZ = 120;
  const MIN_CRASH_SEPARATION_VX = 196; // >= 98m from anchor (>= 82m even after dry-clearing shift) around the Plane Crash!

  if (cellX === 0 && cellZ === 0) {
    // Place all 11 iconic Frontier landmarks in a wide exploratory ring (>= 83m..190m from Crash)
    // with strict river/creek avoidance AND pairwise footprint separation (ZERO overlapping towns/ambulances!).
    const candidates: Array<{
      key: string;
      kind: LandmarkPlacement['kind'];
      vx: number;
      vz: number;
      radiusVx: number;
      title: string;
      variant?: number;
    }> = [
      {
        key: '0,0:ranch',
        kind: 'ranch_farm',
        vx: CRASH_BASE_VX - 216 + Math.round((hashInt(1, 0, seed) - 0.5) * 14),
        vz: CRASH_BASE_VZ - 58 + Math.round((hashInt(0, 1, seed) - 0.5) * 14),
        radiusVx: 38,
        title: 'Highline Timber Ranch',
      },
      {
        key: '0,0:town',
        kind: 'frontier_town',
        vx: CRASH_BASE_VX + 52 + Math.round((hashInt(3, 1, seed) - 0.5) * 14),
        vz: CRASH_BASE_VZ + 228 + Math.round((hashInt(1, 3, seed) - 0.5) * 14),
        radiusVx: 42,
        title: 'Highline Frontier Town',
      },
      {
        key: '0,0:tower_nw',
        kind: 'watchtower',
        vx: CRASH_BASE_VX - 166 + Math.round((hashInt(2, 1, seed) - 0.5) * 14),
        vz: CRASH_BASE_VZ - 182 + Math.round((hashInt(1, 2, seed) - 0.5) * 14),
        radiusVx: 12,
        title: 'Ironwood Forest Watchtower',
      },
      {
        key: '0,0:ambulance',
        kind: 'ambulance',
        vx: CRASH_BASE_VX - 88,
        vz: CRASH_BASE_VZ + 206,
        radiusVx: 10,
        title: 'Wrecked County Ambulance #4',
      },
      {
        key: '0,0:weed_farm',
        kind: 'weed_farm',
        vx: CRASH_BASE_VX - 218,
        vz: CRASH_BASE_VZ + 124,
        radiusVx: 16,
        title: 'Backcountry Hemp & Weed Farm',
      },
      {
        key: '0,0:campsite',
        kind: 'campsite',
        vx: CRASH_BASE_VX + 204,
        vz: CRASH_BASE_VZ - 102,
        radiusVx: 10,
        title: 'Elk Creek Abandoned Campsite',
      },
      {
        key: '0,0:silo',
        kind: 'grain_silo',
        vx: CRASH_BASE_VX + 216,
        vz: CRASH_BASE_VZ + 96,
        radiusVx: 12,
        title: 'Highline Grain Silo',
      },
      {
        key: '0,0:trailer_park',
        kind: 'trailer_park',
        vx: CRASH_BASE_VX - 208,
        vz: CRASH_BASE_VZ + 226,
        radiusVx: 24,
        title: 'Sagebrush Trailer Park',
      },
      {
        key: '0,0:suburb',
        kind: 'suburb',
        vx: CRASH_BASE_VX + 224,
        vz: CRASH_BASE_VZ + 220,
        radiusVx: 36,
        title: 'Pineview Run-Down Suburbs',
      },
      {
        key: '0,0:vault',
        kind: 'vault_bunker',
        vx: CRASH_BASE_VX + 22,
        vz: CRASH_BASE_VZ - 224,
        radiusVx: 14,
        title: 'Site-19 Doomsday Vault Bunker',
        variant: seed % 2,
      },
      {
        key: '0,0:mine',
        kind: 'uranium_mine',
        vx: CRASH_BASE_VX + 232 + Math.round((hashInt(5, 3, seed) - 0.5) * 10),
        vz: CRASH_BASE_VZ - 10 + Math.round((hashInt(3, 5, seed) - 0.5) * 10),
        radiusVx: 18,
        title: 'Continuity Vault Reactor Shelter',
      },
    ];

    const fitsCleanly = (vx: number, vz: number, radiusVx: number, kind: LandmarkPlacement['kind']): boolean => {
      if (Math.hypot(vx - CRASH_BASE_VX, vz - CRASH_BASE_VZ) < MIN_CRASH_SEPARATION_VX) return false;
      for (const prev of out) {
        if (Math.hypot(vx - prev.vx, vz - prev.vz) < radiusVx + prev.radiusVx + 28) return false;
      }
      return isDrySite(vx, vz, kind);
    };

    for (const c of candidates) {
      let chosenVx = c.vx;
      let chosenVz = c.vz;
      let found = fitsCleanly(chosenVx, chosenVz, c.radiusVx, c.kind);
      if (!found) {
        // Wide spiral search outward for a strictly dry, non-overlapping site
        for (let ring = 14; ring <= 520 && !found; ring += 14) {
          for (let a = 0; a < 24; a++) {
            const ang = (a / 24) * Math.PI * 2;
            const tx = Math.round(c.vx + Math.cos(ang) * ring);
            const tz = Math.round(c.vz + Math.sin(ang) * ring);
            if (fitsCleanly(tx, tz, c.radiusVx, c.kind)) {
              chosenVx = tx;
              chosenVz = tz;
              found = true;
              break;
            }
          }
        }
      }
      if (!found) continue; // Never fall back to placing a landmark on or over water!
      out.push({
        key: c.key,
        kind: c.kind,
        vx: chosenVx,
        vz: chosenVz,
        radiusVx: c.radiusVx,
        cellX,
        cellZ,
        title: c.title,
        variant: c.variant,
      });
    }
    return out;
  }

  // Infinite procedural sectors beyond (0, 0): sparser, vast, and dynamically matched to biome
  const roll = hashInt(cellX, cellZ, seed + 701);
  // Leave ~26% of vast outer sectors as untamed wilderness with zero structures
  if (roll < 0.26) return out;

  const halfCell = Math.floor(MACRO_CELL_VX * 0.5);
  const baseVx = cellX * MACRO_CELL_VX + halfCell + Math.floor((hashInt(cellX, cellZ, seed + 709) - 0.5) * 112);
  const baseVz = cellZ * MACRO_CELL_VX + halfCell + Math.floor((hashInt(cellX, cellZ, seed + 719) - 0.5) * 112);

  // Never let an outer-cell landmark encroach upon the opening Plane Crash clearing or any cell (0,0) landmark!
  if (Math.hypot(baseVx - CRASH_BASE_VX, baseVz - CRASH_BASE_VZ) < MIN_CRASH_SEPARATION_VX + 24) return out;
  const nearCore = Math.abs(cellX) <= 2 && Math.abs(cellZ) <= 2;
  const coreLandmarks = nearCore ? getCachedCoreLandmarks(seed) : [];
  const clearsCoreLandmarks = (vx: number, vz: number, radiusVx: number): boolean => {
    if (!nearCore) return true;
    for (const lm of coreLandmarks) {
      if (Math.hypot(vx - lm.vx, vz - lm.vz) < radiusVx + lm.radiusVx + 28) return false;
    }
    return true;
  };

  const findOuterDrySite = (
    startVx: number,
    startVz: number,
    radiusVx: number,
    kind: LandmarkPlacement['kind'],
  ): { vx: number; vz: number } | null => {
    if (
      Math.hypot(startVx - CRASH_BASE_VX, startVz - CRASH_BASE_VZ) >= MIN_CRASH_SEPARATION_VX + 24 &&
      clearsCoreLandmarks(startVx, startVz, radiusVx) &&
      isDrySite(startVx, startVz, kind)
    ) {
      return { vx: startVx, vz: startVz };
    }
    for (let ring = 18; ring <= 252; ring += 18) {
      for (let a = 0; a < 16; a++) {
        const ang = (a / 16) * Math.PI * 2;
        const tx = Math.round(startVx + Math.cos(ang) * ring);
        const tz = Math.round(startVz + Math.sin(ang) * ring);
        if (
          Math.hypot(tx - CRASH_BASE_VX, tz - CRASH_BASE_VZ) >= MIN_CRASH_SEPARATION_VX + 24 &&
          clearsCoreLandmarks(tx, tz, radiusVx) &&
          isDrySite(tx, tz, kind)
        ) {
          return { vx: tx, vz: tz };
        }
      }
    }
    return null;
  };

  const biome = getBiomeAt(baseVx, baseVz, seed);
  const subRoll = hashInt(cellX, cellZ, seed + 743);

  let chosen: Omit<LandmarkPlacement, 'vx' | 'vz' | 'cellX' | 'cellZ'>;
  if (roll > 0.95) {
    chosen = {
      key: `${cellX},${cellZ}:vault`,
      kind: 'vault_bunker',
      radiusVx: 12,
      title: `Sector ${cellX},${cellZ} Doomsday Vault`,
      variant: Math.abs(cellX + cellZ) % 2,
    };
  } else if (roll > 0.86 && (biome === 'sage_plains' || biome === 'river_meadow' || biome === 'frontier_town')) {
    const idx = Math.floor(hashInt(cellX, cellZ, seed + 823) * TOWN_NAMES.length);
    chosen = {
      key: `${cellX},${cellZ}:town`,
      kind: 'frontier_town',
      radiusVx: 40,
      title: `${TOWN_NAMES[idx]} Settlement`,
    };
  } else if (biome === 'red_badlands') {
    if (subRoll > 0.62) {
      chosen = {
        key: `${cellX},${cellZ}:mine`,
        kind: 'uranium_mine',
        radiusVx: 18,
        title: `Sector ${cellX},${cellZ} Reactor Shelter`,
      };
    } else if (subRoll > 0.34) {
      chosen = {
        key: `${cellX},${cellZ}:trailer`,
        kind: 'trailer_park',
        radiusVx: 22,
        title: `Badlands Trailer Park #${Math.abs(cellX * 5 + cellZ) + 1}`,
      };
    } else {
      chosen = {
        key: `${cellX},${cellZ}:camp`,
        kind: 'campsite',
        radiusVx: 9,
        title: `Red Desert Campsite`,
      };
    }
  } else if (biome === 'alpine_ridge') {
    if (subRoll > 0.48) {
      const idx = Math.floor(hashInt(cellX, cellZ, seed + 829) * TOWER_NAMES.length);
      chosen = {
        key: `${cellX},${cellZ}:tower`,
        kind: 'watchtower',
        radiusVx: 10,
        title: `${TOWER_NAMES[idx]}`,
      };
    } else if (subRoll > 0.22) {
      chosen = {
        key: `${cellX},${cellZ}:cabin`,
        kind: 'ranger_cabin',
        radiusVx: 10,
        title: `Highline Timber Cabin`,
      };
    } else {
      chosen = {
        key: `${cellX},${cellZ}:camp`,
        kind: 'campsite',
        radiusVx: 9,
        title: `Alpine Ridge Basecamp`,
      };
    }
  } else if (biome === 'conifer_forest') {
    if (subRoll > 0.72) {
      chosen = {
        key: `${cellX},${cellZ}:cabin`,
        kind: 'ranger_cabin',
        radiusVx: 10,
        title: `Timberline Ranger Cabin`,
      };
    } else if (subRoll > 0.48) {
      chosen = {
        key: `${cellX},${cellZ}:weed`,
        kind: 'weed_farm',
        radiusVx: 14,
        title: `Hidden Valley Hemp Farm`,
      };
    } else if (subRoll > 0.28) {
      const idx = Math.floor(hashInt(cellX, cellZ, seed + 829) * TOWER_NAMES.length);
      chosen = {
        key: `${cellX},${cellZ}:tower`,
        kind: 'watchtower',
        radiusVx: 10,
        title: `${TOWER_NAMES[idx]}`,
      };
    } else {
      chosen = {
        key: `${cellX},${cellZ}:camp`,
        kind: 'campsite',
        radiusVx: 9,
        title: `Pinewood Campsite`,
      };
    }
  } else {
    // sage_plains & river_meadow: sprawling ranches, suburbs, grain silos, trailer parks
    if (subRoll > 0.78) {
      chosen = {
        key: `${cellX},${cellZ}:suburb`,
        kind: 'suburb',
        radiusVx: 34,
        title: `Abandoned Suburb Block ${Math.abs(cellX + cellZ * 3) + 1}`,
      };
    } else if (subRoll > 0.56) {
      const idx = Math.floor(hashInt(cellX, cellZ, seed + 839) * RANCH_NAMES.length);
      chosen = {
        key: `${cellX},${cellZ}:ranch`,
        kind: 'ranch_farm',
        radiusVx: 40,
        title: RANCH_NAMES[idx],
      };
    } else if (subRoll > 0.36) {
      chosen = {
        key: `${cellX},${cellZ}:silo`,
        kind: 'grain_silo',
        radiusVx: 10,
        title: `Plains Grain Silo`,
      };
    } else if (subRoll > 0.18) {
      chosen = {
        key: `${cellX},${cellZ}:trailer`,
        kind: 'trailer_park',
        radiusVx: 22,
        title: `Highline Trailer Park #${Math.abs(cellX * 5 + cellZ) + 1}`,
      };
    } else {
      chosen = {
        key: `${cellX},${cellZ}:camp`,
        kind: 'campsite',
        radiusVx: 9,
        title: `Prairie Campsite`,
      };
    }
  }

  // Validate using the chosen landmark's TRUE footprint + generous shoreline buffer against lakes, rivers, and creeks!
  const drySpot = findOuterDrySite(baseVx, baseVz, chosen.radiusVx, chosen.kind);
  if (drySpot) {
    out.push({
      ...chosen,
      vx: drySpot.vx,
      vz: drySpot.vz,
      cellX,
      cellZ,
    });
  } else if (chosen.kind !== 'campsite') {
    const campSpot = findOuterDrySite(baseVx + 44, baseVz + 30, 9, 'campsite');
    if (campSpot) {
      out.push({
        key: `${cellX},${cellZ}:camp`,
        kind: 'campsite',
        vx: campSpot.vx,
        vz: campSpot.vz,
        radiusVx: 9,
        cellX,
        cellZ,
        title: `Riverbank Backcountry Camp`,
      });
    }
  }

  return out;
}

/**
 * Generates an unlimited infinite streaming Wyoming world around a Plane Crash opening clearing.
 */
export function generateWyomingWorld(
  seed = 430720,
  weather: WeatherPreset = 'clear',
  startingBiome?: BiomeId,
): GeneratedWyomingWorld {
  // Subtle biome seed offset when the player chooses a specific starting biome in Singleplayer
  const biomeSeedOffset =
    startingBiome === 'red_badlands'
      ? 1103
      : startingBiome === 'alpine_ridge'
        ? 2207
        : startingBiome === 'conifer_forest'
          ? 3313
          : startingBiome === 'river_meadow'
            ? 4421
            : startingBiome === 'scorched_timber_burn'
              ? 5527
              : startingBiome === 'alkali_salt_flats'
                ? 6637
                : startingBiome === 'peat_bog_mire'
                  ? 7741
                  : startingBiome === 'alpine_talus_ridge'
                    ? 8849
                    : startingBiome === 'ashfall_exclusion_zone'
                      ? 9967
                      : startingBiome === 'flooded_quarry_flats'
                        ? 11083
                        : 0;
  const effSeed = seed + biomeSeedOffset;
  activeWorldSeed = effSeed;
  resetPrefabIds();

  const world = new HalfVoxelWorld();
  const pois: WorldPoiMetadata[] = [];
  const wallDecals: WallDecalPlacement[] = [];
  const worldLoot: WorldLootItem[] = [];
  const containers: WorldContainer[] = [];
  const props: WorldPropPlacement[] = [];
  const raiderCamps: Array<{ x: number; y: number; z: number; label: string }> = [];
  const suburbZones: Array<{ x: number; y: number; z: number }> = [];
  const ghoulCaves: Array<{ x: number; y: number; z: number }> = [];

  const placedLandmarks = new Set<string>();
  const reservedFootprints: Array<{ x0: number; z0: number; x1: number; z1: number; key: string }> = [];
  const pendingNewDecals: WallDecalPlacement[] = [];
  const pendingNewLoot: WorldLootItem[] = [];
  const pendingNewContainers: WorldContainer[] = [];
  const pendingNewProps: WorldPropPlacement[] = [];
  const landmarkCache = new Map<string, LandmarkPlacement[]>();

  const registerPoiUnique = (poi: WorldPoiMetadata): void => {
    const idx = pois.findIndex((p) => p.name === poi.name && p.kind === poi.kind);
    if (idx >= 0) {
      pois[idx] = poi;
    } else {
      pois.push(poi);
    }
  };

  const registerLoot = (item: WorldLootItem): void => {
    worldLoot.push(item);
    pendingNewLoot.push(item);
  };

  const registerContainer = (c: WorldContainer): void => {
    containers.push(c);
    pendingNewContainers.push(c);
  };

  const registerProp = (p: WorldPropPlacement): void => {
    props.push(p);
    pendingNewProps.push(p);
  };

  const getLandmarksForCell = (cx: number, cz: number): LandmarkPlacement[] => {
    const k = `${cx},${cz}`;
    let list = landmarkCache.get(k);
    if (!list) {
      if (landmarkCache.size > 64) {
        for (const oldKey of landmarkCache.keys()) {
          if (landmarkCache.size <= 48) break;
          landmarkCache.delete(oldKey);
        }
      }
      list = computeCellLandmarks(cx, cz, effSeed);
      landmarkCache.set(k, list);
    }
    return list;
  };

  const getNearbyLandmarks = (vx: number, vz: number): LandmarkPlacement[] => {
    const cX = Math.floor(vx / MACRO_CELL_VX);
    const cZ = Math.floor(vz / MACRO_CELL_VX);
    const res: LandmarkPlacement[] = [];
    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        res.push(...getLandmarksForCell(cX + dx, cZ + dz));
      }
    }
    return res;
  };

  // Plane Crash opening clearing sits isolated on guaranteed dry high ground with full shoreline buffer!
  let crashClearVx = 120;
  let crashClearVz = 120;
  if (!isStructureFootprintDry(crashClearVx, crashClearVz, 'crash', effSeed, STRUCTURE_SHORE_BUFFER_VX)) {
    let foundDry = false;
    for (let r = 8; r <= 440 && !foundDry; r += 8) {
      for (let a = 0; a < 16; a++) {
        const tx = Math.round(120 + Math.cos((a / 16) * Math.PI * 2) * r);
        const tz = Math.round(120 + Math.sin((a / 16) * Math.PI * 2) * r);
        if (isStructureFootprintDry(tx, tz, 'crash', effSeed, STRUCTURE_SHORE_BUFFER_VX)) {
          crashClearVx = tx;
          crashClearVz = tz;
          foundDry = true;
          break;
        }
      }
    }
    if (!foundDry) {
      // Wide deterministic fallback grid search — NEVER place the plane crash on or near water!
      for (let ring = 460; ring <= 1200 && !foundDry; ring += 20) {
        for (let a = 0; a < 24; a++) {
          const tx = Math.round(120 + Math.cos((a / 24) * Math.PI * 2) * ring);
          const tz = Math.round(120 + Math.sin((a / 24) * Math.PI * 2) * ring);
          if (isStructureFootprintDry(tx, tz, 'crash', effSeed, STRUCTURE_SHORE_BUFFER_VX)) {
            crashClearVx = tx;
            crashClearVz = tz;
            foundDry = true;
            break;
          }
        }
      }
    }
  }
  reservedFootprints.push({
    x0: crashClearVx - 24,
    z0: crashClearVz - 16,
    x1: crashClearVx + 18,
    z1: crashClearVz + 16,
    key: 'crash_clearing',
  });

  // Exact padded exclusion footprints for EVERY landmark (+7 voxel buffer so ZERO tree trunks or canopies EVER touch a house or float!)
  const isInsideAnyLandmarkClearZone = (vx: number, vz: number, extraPad = 0): boolean => {
    if (
      vx >= crashClearVx - 26 - extraPad &&
      vx <= crashClearVx + 20 + extraPad &&
      vz >= crashClearVz - 18 - extraPad &&
      vz <= crashClearVz + 18 + extraPad
    ) {
      return true;
    }
    const list = getNearbyLandmarks(vx, vz);
    for (const lm of list) {
      if (lm.kind === 'ranch_farm') {
        // Ranch cabin spans [vx+2..vx+16, vz-8..vz+4], Red Barn spans [vx-34..vx-21, vz-12..vz+2]
        const pad = 7 + extraPad;
        if (vx >= lm.vx - 34 - pad && vx <= lm.vx + 18 + pad && vz >= lm.vz - 12 - pad && vz <= lm.vz + 10 + pad) {
          return true;
        }
      } else if (lm.kind === 'frontier_town') {
        const pad = 36 + extraPad;
        if (Math.abs(vx - lm.vx) <= pad && Math.abs(vz - lm.vz) <= 28 + extraPad) return true;
      } else if (lm.kind === 'watchtower') {
        const pad = 12 + extraPad;
        if (Math.abs(vx - lm.vx) <= pad && Math.abs(vz - lm.vz) <= pad) return true;
      } else if (lm.kind === 'ranger_cabin') {
        const pad = 13 + extraPad;
        if (Math.abs(vx - lm.vx) <= pad && Math.abs(vz - lm.vz) <= pad) return true;
      } else {
        const pad = lm.radiusVx + 6 + extraPad;
        if (Math.abs(vx - lm.vx) <= pad && Math.abs(vz - lm.vz) <= pad) return true;
      }
    }
    return false;
  };

  // Solid-wall-validated decal placement: NEVER places a floating note/poster/map!
  const registerDecal = (d: WallDecalPlacement): void => {
    const backVx = Math.floor((d.x - d.nx * 0.35) / VOXEL_SIZE);
    const backVy = Math.floor(d.y / VOXEL_SIZE);
    const backVz = Math.floor((d.z - d.nz * 0.35) / VOXEL_SIZE);
    const backingId = world.getBlock(backVx, backVy, backVz);
    const backingTr = getBlockTrait(backingId);
    if (!backingTr || !backingTr.isSolid || backingTr.isGlass || backingTr.isDoor) {
      return; // Reject floating or glass-mounted decals cleanly!
    }
    wallDecals.push(d);
    pendingNewDecals.push(d);
  };

  // Samples an optimal level pad elevation across a building footprint so structures sit naturally on volatile hills and NEVER flood!
  const samplePadBaseY = (x0: number, z0: number, x1: number, z1: number): number => {
    const mx = Math.round((x0 + x1) * 0.5);
    const mz = Math.round((z0 + z1) * 0.5);
    const samples = [
      sampleInfiniteTerrainHeightVy(mx, mz, effSeed),
      sampleInfiniteTerrainHeightVy(x0, z0, effSeed),
      sampleInfiniteTerrainHeightVy(x1, z0, effSeed),
      sampleInfiniteTerrainHeightVy(x0, z1, effSeed),
      sampleInfiniteTerrainHeightVy(x1, z1, effSeed),
    ];
    const avg = (samples[0] * 2 + samples[1] + samples[2] + samples[3] + samples[4]) / 6;
    return Math.max(WATER_LEVEL_VY + 2, Math.min(WORLD_VY - 24, Math.round(avg) + 1));
  };

  // Biome-matched natural top cover for smooth foundation slope aprons
  const getApronTopBlock = (x: number, z: number, targetY: number): number => {
    if (targetY >= 23) return BLOCK_IDS.SNOW_DRIFT;
    const b = getBiomeAt(x, z, effSeed);
    if (b === 'red_badlands') return BLOCK_IDS.RED_DESERT_SAND;
    if (b === 'conifer_forest') return BLOCK_IDS.PINE_DUFF;
    if (b === 'river_meadow') return BLOCK_IDS.MEADOW_SOD;
    if (b === 'alpine_ridge') return targetY >= 19 ? BLOCK_IDS.SNOW_DRIFT : BLOCK_IDS.ALPINE_SCREE;
    return BLOCK_IDS.HIGH_PLAINS_LOAM;
  };

  // Solid grounded foundation pad: deep subsurface earth/stone fill + biome-natural yard surface
  // (NEVER spills bare concrete outside building stairs!) + 4-voxel feathered slope apron.
  const levelFoundationPad = (
    x0: number,
    z0: number,
    x1: number,
    z1: number,
    floorY: number,
    clearHeight = 22,
    surfaceBlock?: number,
  ): void => {
    const subFillBlock =
      surfaceBlock === BLOCK_IDS.RED_DESERT_SANDSTONE || surfaceBlock === BLOCK_IDS.RED_DESERT_SAND
        ? BLOCK_IDS.RED_DESERT_SANDSTONE
        : BLOCK_IDS.DRY_BENTONITE_CLAY;
    for (let z = z0; z <= z1; z++) {
      for (let x = x0; x <= x1; x++) {
        const gy = sampleInfiniteTerrainHeightVy(x, z, effSeed);
        const startY = Math.max(2, Math.min(gy - 3, floorY - 16));
        const topYardBlock = surfaceBlock ?? getApronTopBlock(x, z, floorY - 1);
        for (let y = startY; y < floorY; y++) {
          world.setBlock(x, y, z, y === floorY - 1 ? topYardBlock : subFillBlock, false);
        }
        const maxClearY = Math.min(WORLD_VY - 2, Math.max(floorY + Math.max(clearHeight, 22), gy + 6));
        for (let y = floorY; y <= maxClearY; y++) {
          world.setBlock(x, y, z, BLOCK_IDS.AIR, false);
        }
      }
    }
    // Feathered 4-voxel slope transition apron around perimeter (natural biome ramps & clean clearance)
    const apron = 4;
    for (let z = z0 - apron; z <= z1 + apron; z++) {
      for (let x = x0 - apron; x <= x1 + apron; x++) {
        if (x >= x0 && x <= x1 && z >= z0 && z <= z1) continue;
        const dx = x < x0 ? x0 - x : x > x1 ? x - x1 : 0;
        const dz = z < z0 ? z0 - z : z > z1 ? z - z1 : 0;
        const dist = Math.max(dx, dz);
        const gy = sampleInfiniteTerrainHeightVy(x, z, effSeed);
        const t = dist / (apron + 1);
        const smoothT = t * t * (3 - 2 * t);
        const targetY = Math.round(floorY - 1 + (gy - (floorY - 1)) * smoothT);
        const topBlock = getApronTopBlock(x, z, targetY);
        const apronClearTop = Math.min(WORLD_VY - 2, Math.max(floorY + clearHeight, gy + 26));
        if (targetY > gy) {
          for (let y = Math.max(2, gy - 1); y <= targetY; y++) {
            world.setBlock(x, y, z, y === targetY ? topBlock : subFillBlock, false);
          }
          for (let y = targetY + 1; y <= apronClearTop; y++) {
            world.setBlock(x, y, z, BLOCK_IDS.AIR, false);
          }
        } else if (targetY < gy) {
          world.setBlock(x, targetY, z, topBlock, false);
          for (let y = targetY + 1; y <= apronClearTop; y++) {
            world.setBlock(x, y, z, BLOCK_IDS.AIR, false);
          }
        }
      }
    }
  };

  // Pours structural concrete/stone footing strictly UNDER a building's walls & interior (ZERO exterior concrete!)
  const pourBuildingFooting = (
    x0: number,
    z0: number,
    x1: number,
    z1: number,
    floorY: number,
    footingBlock: number = BLOCK_IDS.POURED_CONCRETE,
  ): void => {
    for (let z = z0; z <= z1; z++) {
      for (let x = x0; x <= x1; x++) {
        for (let y = Math.max(2, floorY - 4); y < floorY; y++) {
          world.setBlock(x, y, z, footingBlock, false);
        }
      }
    }
  };

  // Builds a realistic 2-voxel-wide × 4-voxel-tall (1.0m × 2.0m) Double Door framed cleanly!
  const buildDoubleDoor = (
    dx0: number,
    floorY: number,
    z: number,
    doorId: number,
    frameId: number = BLOCK_IDS.PINE_TIMBER_POST,
  ): void => {
    for (let y = 0; y <= 3; y++) {
      world.setBlock(dx0, floorY + y, z, doorId, false);
      world.setBlock(dx0 + 1, floorY + y, z, doorId, false);
      world.setBlock(dx0 - 1, floorY + y, z, frameId, false);
      world.setBlock(dx0 + 2, floorY + y, z, frameId, false);
    }
    // Solid lintel above double doorway
    for (let x = dx0 - 1; x <= dx0 + 2; x++) {
      world.setBlock(x, floorY + 4, z, frameId, false);
    }
  };

  // Helper: Builds a tall, grounded Wyoming Fire Watch Tower with a WIDE 2-BLOCK CLIMBABLE LADDER + 2×2 HATCH!
  const stampWatchTower = (lm: LandmarkPlacement): void => {
    const cx = lm.vx;
    const cz = lm.vz;
    const baseY = samplePadBaseY(cx - 4, cz - 4, cx + 4, cz + 4);
    levelFoundationPad(cx - 5, cz - 5, cx + 5, cz + 5, baseY, 26);
    pourBuildingFooting(cx - 3, cz - 3, cx + 3, cz + 3, baseY, BLOCK_IDS.COBBLESTONE_WALL);

    const towerH = 14; // 7m tall timber lookout!
    const corners: Array<[number, number]> = [
      [cx - 3, cz - 3],
      [cx + 3, cz - 3],
      [cx - 3, cz + 3],
      [cx + 3, cz + 3],
    ];
    for (const [px, pz] of corners) {
      for (let y = 0; y <= towerH; y++) {
        world.setBlock(px, baseY + y, pz, BLOCK_IDS.PINE_TIMBER_POST, false);
      }
    }
    // Cross-bracing rings
    for (const braceY of [4, 9]) {
      for (let x = cx - 3; x <= cx + 3; x++) {
        world.setBlock(x, baseY + braceY, cz - 3, BLOCK_IDS.PINE_LUMBER_WALL, false);
        world.setBlock(x, baseY + braceY, cz + 3, BLOCK_IDS.PINE_LUMBER_WALL, false);
      }
      for (let z = cz - 3; z <= cz + 3; z++) {
        world.setBlock(cx - 3, baseY + braceY, z, BLOCK_IDS.PINE_LUMBER_WALL, false);
        world.setBlock(cx + 3, baseY + braceY, z, BLOCK_IDS.PINE_LUMBER_WALL, false);
      }
    }
    // Clean CENTRAL 2-WIDE VERTICAL LADDER shaft straight up into a spacious 2×2 deck hatch!
    const deckY = baseY + towerH;
    for (let y = 0; y < towerH; y++) {
      world.setBlock(cx, baseY + y, cz - 1, BLOCK_IDS.PINE_TIMBER_POST, false); // twin support spine
      world.setBlock(cx + 1, baseY + y, cz - 1, BLOCK_IDS.PINE_TIMBER_POST, false);
      world.setBlock(cx, baseY + y, cz, BLOCK_IDS.WOOD_LADDER, false);
      world.setBlockFacing(cx, baseY + y, cz, 0);
      world.setBlock(cx + 1, baseY + y, cz, BLOCK_IDS.WOOD_LADDER, false);
      world.setBlockFacing(cx + 1, baseY + y, cz, 0);
      // Guarantee unobstructed climbing shaft in front of the ladder
      world.setBlock(cx, baseY + y, cz + 1, BLOCK_IDS.AIR, false);
      world.setBlock(cx + 1, baseY + y, cz + 1, BLOCK_IDS.AIR, false);
    }

    // Lookout catwalk & panoramic clear glass cab with a full 2×2 (1m × 1m) climb-through hatch!
    for (let x = cx - 4; x <= cx + 4; x++) {
      for (let z = cz - 4; z <= cz + 4; z++) {
        const inHatch = (x === cx || x === cx + 1) && (z === cz || z === cz + 1);
        if (inHatch) {
          // 2×2 hinged wooden trapdoor opening directly atop the twin ladder!
          world.setBlock(x, deckY, z, BLOCK_IDS.WOOD_TRAPDOOR_CLOSED, false);
        } else {
          world.setBlock(x, deckY, z, BLOCK_IDS.PINE_FLOOR_PLANK, false);
        }
      }
    }
    for (let x = cx - 4; x <= cx + 4; x++) {
      world.setBlock(x, deckY + 1, cz - 4, BLOCK_IDS.SPLIT_RAIL_FENCE, false);
      world.setBlock(x, deckY + 1, cz + 4, BLOCK_IDS.SPLIT_RAIL_FENCE, false);
    }
    for (let z = cz - 4; z <= cz + 4; z++) {
      world.setBlock(cx - 4, deckY + 1, z, BLOCK_IDS.SPLIT_RAIL_FENCE, false);
      world.setBlock(cx + 4, deckY + 1, z, BLOCK_IDS.SPLIT_RAIL_FENCE, false);
    }
    for (let y = 1; y <= 4; y++) {
      for (let x = cx - 3; x <= cx + 3; x++) {
        for (let z = cz - 3; z <= cz + 3; z++) {
          const onEdge = x === cx - 3 || x === cx + 3 || z === cz - 3 || z === cz + 3;
          if (!onEdge) continue;
          const isCorner = (x === cx - 3 || x === cx + 3) && (z === cz - 3 || z === cz + 3);
          const isDoor = z === cz + 3 && (x === cx || x === cx + 1) && y <= 4;
          if (isDoor) {
            world.setBlock(x, deckY + y, z, BLOCK_IDS.PINE_DOOR_PANEL, false);
          } else if (isCorner) {
            world.setBlock(x, deckY + y, z, BLOCK_IDS.PINE_TIMBER_POST, false);
          } else if (y === 2 || y === 3) {
            world.setBlock(x, deckY + y, z, BLOCK_IDS.GLASS_CLEAR, false);
          } else {
            world.setBlock(x, deckY + y, z, BLOCK_IDS.WEATHERED_SHIPLAP, false);
          }
        }
      }
    }
    // Pitched directional slate roof: SLATE_ROOF_STAIRS strictly on outer slants, solid SLATE_ROOF_TILE in middle!
    for (let ry = 0; ry < 3; ry++) {
      const r = 4 - ry;
      for (let x = cx - r; x <= cx + r; x++) {
        for (let z = cz - r; z <= cz + r; z++) {
          const onRim = Math.abs(x - cx) === r || Math.abs(z - cz) === r;
          if (onRim && ry < 2) {
            world.setBlock(x, deckY + 5 + ry, z, BLOCK_IDS.SLATE_ROOF_STAIRS, false);
            if (Math.abs(z - cz) >= Math.abs(x - cx)) {
              world.setBlockFacing(x, deckY + 5 + ry, z, z < cz ? 1 : 0);
            } else {
              world.setBlockFacing(x, deckY + 5 + ry, z, x < cx ? 2 : 3);
            }
          } else {
            world.setBlock(x, deckY + 5 + ry, z, BLOCK_IDS.SLATE_ROOF_TILE, false);
          }
        }
      }
    }
    world.setBlock(cx - 2, deckY + 1, cz - 2, BLOCK_IDS.RELOADING_BENCH, false);
    world.setBlock(cx + 2, deckY + 1, cz - 2, BLOCK_IDS.COOKING_HERBAL_BENCH, false);
    world.setBlock(cx - 2, deckY + 1, cz + 1, BLOCK_IDS.BOOKSHELF_CABINET, false);

    registerContainer(
      makeContainer('footlocker', 'USFS Lookout Locker', (cx + 2.3) * VOXEL_SIZE, (deckY + 1) * VOXEL_SIZE, (cz + 2.0) * VOXEL_SIZE, 0.3, 'military'),
    );

    // Solidly backed onto the central timber support post at (cx, baseY+2, cz-1)!
    registerDecal({
      id: `tower_map_${lm.key}`,
      x: (cx + 0.5) * VOXEL_SIZE,
      y: (baseY + 2.5) * VOXEL_SIZE,
      z: (cz - 1.04) * VOXEL_SIZE,
      nx: 0,
      nz: -1,
      kind: 'map',
      title: `${lm.title} Survey`,
      body: 'USFS Lookout Log: Climb the central ladder to the observation deck. Check the footlocker for binoculars, watch & cold gear.',
    });

    // Lookout tower ground loot: Suppressed .300 BLK or Bolt Rifle + Ammo Can + Medkit!
    const towerGun = lm.key.includes('ne') ? 'wpn_ar15_556' : 'wpn_300blk_suppressed';
    registerLoot(
      createWorldLootItem({
        kind: 'gun',
        x: (cx + 1.2) * VOXEL_SIZE,
        y: deckY * VOXEL_SIZE,
        z: (cz - 1.2) * VOXEL_SIZE,
        yaw: 0.7,
        label: FIREARM_DISPLAY_LABELS[towerGun],
        weaponCode: towerGun,
      }),
    );
    registerLoot(
      createWorldLootItem({
        kind: 'ammo',
        x: (cx - 1.4) * VOXEL_SIZE,
        y: deckY * VOXEL_SIZE,
        z: (cz + 1.2) * VOXEL_SIZE,
        yaw: 0.2,
        label: 'Military Ammo Can (+18)',
        ammoAmount: 18,
      }),
    );

    clearDoorApproach(world, cx, baseY, cz + 1, 0, 1, 2, 5);
    registerPoiUnique({
      name: lm.title,
      x: cx * VOXEL_SIZE,
      y: deckY * VOXEL_SIZE,
      z: cz * VOXEL_SIZE,
      role: 'Fire Lookout Watchtower & Ammo Bench',
      kind: 'watchtower',
    });
  };

  // Helper: Grounded Timber Ranch + Red Barn Farm complex with Double Doors!
  const stampRanchAndBarn = (lm: LandmarkPlacement): void => {
    const rx0 = lm.vx + 2;
    const rz0 = lm.vz - 8;
    const rx1 = rx0 + 14;
    const rz1 = rz0 + 12;
    const rY = samplePadBaseY(rx0, rz0, rx1, rz1);
    // Natural biome yard pad (ZERO bare concrete spilling outside the house stairs!)
    levelFoundationPad(rx0 - 3, rz0 - 2, rx1 + 4, rz1 + 8, rY, 18);
    // Concrete footing strictly beneath the ranch cabin walls & interior!
    pourBuildingFooting(rx0, rz0, rx1, rz1, rY, BLOCK_IDS.POURED_CONCRETE);

    for (let x = rx0; x <= rx1; x++) {
      for (let z = rz0; z <= rz1; z++) {
        world.setBlock(x, rY - 1, z, BLOCK_IDS.PINE_FLOOR_PLANK, false);
      }
    }
    const ranchWallPalette = [
      BLOCK_IDS.HOUSE_SIDING_CREAM,
      BLOCK_IDS.HOUSE_SIDING_SAGE,
      BLOCK_IDS.HOUSE_SIDING_SAND,
      BLOCK_IDS.PINE_LUMBER_WALL,
    ];
    const ranchWallBlock = ranchWallPalette[((rx0 * 11 + rz0 * 17) >>> 0) % ranchWallPalette.length];
    const rDoorX = rx0 + 6;
    for (let y = 0; y <= 5; y++) {
      for (let x = rx0; x <= rx1; x++) {
        for (let z = rz0; z <= rz1; z++) {
          const onWall = x === rx0 || x === rx1 || z === rz0 || z === rz1;
          if (!onWall) continue;
          const isCorner = (x === rx0 || x === rx1) && (z === rz0 || z === rz1);
          const isDoor = z === rz1 && (x === rDoorX || x === rDoorX + 1) && y <= 3;
          const isWin =
            y >= 2 &&
            y <= 3 &&
            ((z === rz1 && (x === rx0 + 3 || x === rx0 + 4 || x === rx1 - 4 || x === rx1 - 3)) ||
              (z === rz0 && (x === rx0 + 4 || x === rx1 - 4)) ||
              ((x === rx0 || x === rx1) && (z === rz0 + 5 || z === rz0 + 6)));

          if (isDoor) continue;
          if (isCorner) world.setBlock(x, rY + y, z, BLOCK_IDS.PINE_TIMBER_POST, false);
          else if (isWin) world.setBlock(x, rY + y, z, BLOCK_IDS.PINE_WINDOW_FRAME, false);
          else world.setBlock(x, rY + y, z, ranchWallBlock, false);
        }
      }
    }
    buildDoubleDoor(rDoorX, rY, rz1, BLOCK_IDS.PINE_DOOR_PANEL);
    // Flat 2-voxel porch landing at rY - 1 before exterior steps so player never clips the doorway!
    for (let lx = rDoorX - 1; lx <= rDoorX + 2; lx++) {
      world.setBlock(lx, rY - 1, rz1 + 1, BLOCK_IDS.PINE_FLOOR_PLANK, false);
      world.setBlock(lx, rY - 1, rz1 + 2, BLOCK_IDS.PINE_FLOOR_PLANK, false);
      for (let hy = 0; hy <= 5; hy++) {
        world.setBlock(lx, rY + hy, rz1 + 1, BLOCK_IDS.AIR, false);
        world.setBlock(lx, rY + hy, rz1 + 2, BLOCK_IDS.AIR, false);
      }
    }
    world.setBlock(rDoorX, rY - 1, rz1 + 3, BLOCK_IDS.PINE_STAIRS, false);
    world.setBlockFacing(rDoorX, rY - 1, rz1 + 3, 0);
    world.setBlock(rDoorX + 1, rY - 1, rz1 + 3, BLOCK_IDS.PINE_STAIRS, false);
    world.setBlockFacing(rDoorX + 1, rY - 1, rz1 + 3, 0);
    clearDoorApproach(world, rDoorX, rY, rz1, 0, 1, 2, 6, getApronTopBlock(rDoorX, rz1 + 4, rY - 1));
    world.setBlock(rx1 - 1, rY, rz0 + 4, BLOCK_IDS.BOOKSHELF_CABINET, false);
    world.setBlock(rx0 - 2, rY, rz0 + 2, BLOCK_IDS.EXPLOSIVE_FUEL_BARREL, false);

    // Solid pitched cedar gable roof with slanted stair eaves only on outer edges
    const rRidgeZ = Math.floor((rz0 + rz1) * 0.5);
    for (let ry = 0; ry < 4; ry++) {
      const zMin = rz0 - 1 + ry;
      const zMax = rz1 + 1 - ry;
      for (let x = rx0 - 1; x <= rx1 + 1; x++) {
        for (let z = zMin; z <= zMax; z++) {
          if (z === zMin && z < rRidgeZ && ry < 3) {
            world.setBlock(x, rY + 6 + ry, z, BLOCK_IDS.CEDAR_ROOF_STAIRS, false);
            world.setBlockFacing(x, rY + 6 + ry, z, 1);
          } else if (z === zMax && z > rRidgeZ && ry < 3) {
            world.setBlock(x, rY + 6 + ry, z, BLOCK_IDS.CEDAR_ROOF_STAIRS, false);
            world.setBlockFacing(x, rY + 6 + ry, z, 0);
          } else {
            world.setBlock(x, rY + 6 + ry, z, BLOCK_IDS.CEDAR_SHINGLE_ROOF, false);
          }
        }
      }
    }
    // White picket fence framing ranch front yard
    for (let fx = rx0 - 2; fx <= rx1 + 2; fx++) {
      if (Math.abs(fx - rDoorX) <= 2) continue;
      world.setBlock(fx, rY, rz1 + 3, BLOCK_IDS.WHITE_PICKET_FENCE, false);
    }

    // Interior ceiling lights (turn ON at night) + wall-flush ranch furniture
    world.setBlock(rx0 + 4, rY + 5, rz0 + 5, BLOCK_IDS.FLUORESCENT_LIGHT_BLOCK, false);
    world.setBlock(rx1 - 4, rY + 5, rz0 + 5, BLOCK_IDS.FLUORESCENT_LIGHT_BLOCK, false);
    // Workbenches moved OUTSIDE and lined up cleanly along the west side wall, facing outward (-X / West = 3)
    const benchOutX = rx0 - 2;
    const ranchBenches: Array<[number, number]> = [
      [rz0 + 2, BLOCK_IDS.CARPENTRY_BENCH],
      [rz0 + 6, BLOCK_IDS.COOKING_HERBAL_BENCH],
      [rz0 + 10, BLOCK_IDS.RELOADING_BENCH],
    ];
    for (const [bz, bId] of ranchBenches) {
      for (let bx = benchOutX - 1; bx <= benchOutX + 1; bx++) {
        for (let dz = -1; dz <= 1; dz++) {
          world.setBlock(bx, rY - 1, bz + dz, BLOCK_IDS.PACKED_RANCH_DIRT, false);
          for (let hy = 0; hy <= 3; hy++) world.setBlock(bx, rY + hy, bz + dz, BLOCK_IDS.AIR, false);
        }
      }
      world.setBlock(benchOutX, rY, bz, bId, false);
      world.setBlockFacing(benchOutX, rY, bz, 3);
    }
    registerContainer(
      makeContainer('dresser', 'Ranch Bedroom Dresser', (rx1 - 0.55) * VOXEL_SIZE, rY * VOXEL_SIZE, (rz0 + 5.5) * VOXEL_SIZE, -Math.PI * 0.5, 'civilian'),
    );
    registerContainer(
      makeContainer('bed', 'Ranch Timber Bed', (rx1 - 2.1) * VOXEL_SIZE, rY * VOXEL_SIZE, (rz0 + 2.1) * VOXEL_SIZE, 0, 'civilian', false),
    );
    registerContainer(
      makeContainer('couch', 'Leather Ranch Sofa', (rx0 + 7.2) * VOXEL_SIZE, rY * VOXEL_SIZE, (rz0 + 5.2) * VOXEL_SIZE, 0, 'civilian', false),
    );
    registerContainer(
      makeContainer('coffee_table', 'Log Coffee Table', (rx0 + 7.2) * VOXEL_SIZE, rY * VOXEL_SIZE, (rz0 + 6.9) * VOXEL_SIZE, 0, 'civilian', false),
    );
    registerContainer(
      makeContainer('footlocker', 'Rancher Gear Footlocker', (rx0 + 5.0) * VOXEL_SIZE, rY * VOXEL_SIZE, (rz0 + 1.45) * VOXEL_SIZE, 0, 'military'),
    );
    stampBackyardShed(world, rx1 + 3, rz0 + 2, rY, { registerContainer, registerProp }, false);
    const fireX = rx1 - 2;
    const fireZ = rz1 + 5;
    world.setBlock(fireX, rY - 1, fireZ, BLOCK_IDS.WIND_RIVER_GRANITE, false);
    world.setBlock(fireX, rY, fireZ, BLOCK_IDS.CAMPFIRE_HEARTH, false);

    registerDecal({
      id: `ranch_note_${lm.key}`,
      x: (rDoorX - 1.5) * VOXEL_SIZE,
      y: (rY + 2.5) * VOXEL_SIZE,
      z: (rz1 + 1.04) * VOXEL_SIZE,
      nx: 0,
      nz: 1,
      kind: 'note',
      title: 'Ranch Ledger & Supply Note',
      body: 'Double doors bolt tight against standard infected. Craft iron doors at the Forge in town, harvest wild chokecherries along the trails, and hunt elk downwind.',
    });

    registerPoiUnique({
      name: lm.title,
      x: ((rx0 + rx1) / 2) * VOXEL_SIZE,
      y: rY * VOXEL_SIZE,
      z: ((rz0 + rz1) / 2) * VOXEL_SIZE,
      role: 'Double-Door Timber Cabin, Workbenches & Campfire',
      kind: 'ranch',
    });

    // Scenic Red Barn spaced cleanly across the ranch yard (~20m west) with wide double barn doors
    const bx0 = lm.vx - 36;
    const bz0 = lm.vz - 12;
    const bx1 = bx0 + 13;
    const bz1 = bz0 + 14;
    const bY = samplePadBaseY(bx0, bz0, bx1, bz1);
    levelFoundationPad(bx0 - 2, bz0 - 2, bx1 + 2, bz1 + 4, bY, 18);
    pourBuildingFooting(bx0, bz0, bx1, bz1, bY, BLOCK_IDS.POURED_CONCRETE);

    for (let x = bx0; x <= bx1; x++) {
      for (let z = bz0; z <= bz1; z++) {
        world.setBlock(x, bY - 1, z, BLOCK_IDS.PACKED_RANCH_DIRT, false);
      }
    }
    const bDoorX = bx0 + 6;
    for (let y = 0; y <= 6; y++) {
      for (let x = bx0; x <= bx1; x++) {
        for (let z = bz0; z <= bz1; z++) {
          const onWall = x === bx0 || x === bx1 || z === bz0 || z === bz1;
          if (!onWall) continue;
          const isCorner = (x === bx0 || x === bx1) && (z === bz0 || z === bz1);
          const isDoor = z === bz1 && (x === bDoorX || x === bDoorX + 1) && y <= 3;
          const isWin = y >= 2 && y <= 3 && (x === bx0 || x === bx1) && (z === bz0 + 6 || z === bz0 + 7);
          if (isDoor) continue;
          if (isCorner) world.setBlock(x, bY + y, z, BLOCK_IDS.PINE_TIMBER_POST, false);
          else if (isWin) world.setBlock(x, bY + y, z, BLOCK_IDS.GLASS_AMBER, false);
          else world.setBlock(x, bY + y, z, BLOCK_IDS.BARN_WOOD_WALL, false);
        }
      }
    }
    buildDoubleDoor(bDoorX, bY, bz1, BLOCK_IDS.PINE_DOOR_PANEL);
    clearDoorApproach(world, bDoorX, bY, bz1, 0, 1, 2, 6, BLOCK_IDS.PACKED_RANCH_DIRT);

    // Solid pitched barn roof: directional SLATE_ROOF_STAIRS strictly on outer slants, solid CORRUGATED_TIN_SHEET in middle!
    const bRidgeX = Math.floor((bx0 + bx1) * 0.5);
    for (let ry = 0; ry < 4; ry++) {
      const xMin = bx0 - 1 + ry;
      const xMax = bx1 + 1 - ry;
      for (let x = xMin; x <= xMax; x++) {
        for (let z = bz0 - 1; z <= bz1 + 1; z++) {
          if (x === xMin && x < bRidgeX && ry < 3) {
            world.setBlock(x, bY + 7 + ry, z, BLOCK_IDS.SLATE_ROOF_STAIRS, false);
            world.setBlockFacing(x, bY + 7 + ry, z, 2);
          } else if (x === xMax && x > bRidgeX && ry < 3) {
            world.setBlock(x, bY + 7 + ry, z, BLOCK_IDS.SLATE_ROOF_STAIRS, false);
            world.setBlockFacing(x, bY + 7 + ry, z, 3);
          } else {
            world.setBlock(x, bY + 7 + ry, z, BLOCK_IDS.CORRUGATED_TIN_SHEET, false);
          }
        }
      }
    }
    // Place barn forge neatly outside along the east side wall facing outward (+X / East = 2)
    for (let bx = bx1 + 1; bx <= bx1 + 3; bx++) {
      for (let dz = -1; dz <= 1; dz++) {
        world.setBlock(bx, bY - 1, bz0 + 3 + dz, getApronTopBlock(bx, bz0 + 3 + dz, bY - 1), false);
        for (let hy = 0; hy <= 3; hy++) world.setBlock(bx, bY + hy, bz0 + 3 + dz, BLOCK_IDS.AIR, false);
      }
    }
    world.setBlock(bx1 + 2, bY, bz0 + 3, BLOCK_IDS.SMITHING_FORGE, false);
    world.setBlockFacing(bx1 + 2, bY, bz0 + 3, 2);

    // Ground guns & survival supplies at the Ranch porch, interior & Red Barn!
    registerLoot(
      createWorldLootItem({
        kind: 'gun',
        x: (rDoorX + 3.4) * VOXEL_SIZE,
        y: rY * VOXEL_SIZE,
        z: (rz1 + 1.8) * VOXEL_SIZE,
        yaw: 0.45,
        label: FIREARM_DISPLAY_LABELS.wpn_3030_lever,
        weaponCode: 'wpn_3030_lever',
      }),
    );
    registerLoot(
      createWorldLootItem({
        kind: 'ammo',
        x: (rDoorX - 2.6) * VOXEL_SIZE,
        y: rY * VOXEL_SIZE,
        z: (rz1 + 1.7) * VOXEL_SIZE,
        yaw: -0.3,
        label: 'Frontier Ammo Box (+16)',
        ammoAmount: 16,
      }),
    );
    registerLoot(
      createWorldLootItem({
        kind: 'gun',
        x: (rx1 - 2.5) * VOXEL_SIZE,
        y: rY * VOXEL_SIZE,
        z: (rz1 - 3.0) * VOXEL_SIZE,
        yaw: 1.1,
        label: FIREARM_DISPLAY_LABELS.wpn_357_revolver,
        weaponCode: 'wpn_357_revolver',
      }),
    );
    registerLoot(
      createWorldLootItem({
        kind: 'medkit',
        x: (rx0 + 5.0) * VOXEL_SIZE,
        y: rY * VOXEL_SIZE,
        z: (rz0 + 4.5) * VOXEL_SIZE,
        yaw: 0.2,
        label: 'Field Trauma IFAK',
      }),
    );
    registerLoot(
      createWorldLootItem({
        kind: 'gun',
        x: (bx0 + 6.5) * VOXEL_SIZE,
        y: bY * VOXEL_SIZE,
        z: (bz0 + 6.5) * VOXEL_SIZE,
        yaw: 0.85,
        label: FIREARM_DISPLAY_LABELS.wpn_12ga_pump,
        weaponCode: 'wpn_12ga_pump',
      }),
    );
    registerLoot(
      createWorldLootItem({
        kind: 'ration',
        x: (bx1 - 3.0) * VOXEL_SIZE,
        y: bY * VOXEL_SIZE,
        z: (bz1 - 3.5) * VOXEL_SIZE,
        yaw: 0.4,
        label: 'Smoked Ranch Rations',
      }),
    );

    registerPoiUnique({
      name: `${lm.title} Red Barn`,
      x: ((bx0 + bx1) / 2) * VOXEL_SIZE,
      y: bY * VOXEL_SIZE,
      z: ((bz0 + bz1) / 2) * VOXEL_SIZE,
      role: 'Red Barn with Double Doors & Smithing Forge',
      kind: 'farm',
    });
  };

  // Helper: Expanded Frontier Town (Sheriff + General Store + Gun Shop + Clinic & Inn + Mechanic Garage + Streetlights!)
  const stampFrontierTown = (lm: LandmarkPlacement): void => {
    const cx = lm.vx;
    const cz = lm.vz;
    const townY = samplePadBaseY(cx - 34, cz - 22, cx + 36, cz + 22);
    // Natural biome soil yard with Asphalt Main Street & under-building concrete ONLY (zero bare concrete lawns!)
    levelFoundationPad(cx - 40, cz - 26, cx + 40, cz + 26, townY, 18);

    // Broad Asphalt main street plaza separating north and south blocks cleanly
    for (let x = cx - 39; x <= cx + 39; x++) {
      for (let z = cz - 5; z <= cz + 5; z++) {
        world.setBlock(x, townY - 1, z, BLOCK_IDS.ASPHALT_HIGHWAY, false);
      }
    }

    // 1. Brick Sheriff Office (North-West, spaced cleanly away from plaza, Iron Double Doors + Solid-Core Slate Roof)
    const sx0 = cx - 28;
    const sz0 = cz - 20;
    const sx1 = cx - 12;
    const sz1 = cz - 8;
    for (let x = sx0; x <= sx1; x++) {
      for (let z = sz0; z <= sz1; z++) {
        world.setBlock(x, townY - 1, z, BLOCK_IDS.POURED_CONCRETE, false);
      }
    }
    for (let y = 0; y <= 5; y++) {
      for (let x = sx0; x <= sx1; x++) {
        for (let z = sz0; z <= sz1; z++) {
          const onWall = x === sx0 || x === sx1 || z === sz0 || z === sz1;
          if (!onWall) continue;
          if (z === sz1 && (x === sx0 + 7 || x === sx0 + 8) && y <= 3) continue;
          const isWin = y >= 2 && y <= 3 && z === sz1 && (x === sx0 + 3 || x === sx1 - 3);
          world.setBlock(x, townY + y, z, isWin ? BLOCK_IDS.GLASS_SMOKED : BLOCK_IDS.TOWN_BRICK_WALL, false);
        }
      }
    }
    buildDoubleDoor(sx0 + 7, townY, sz1, BLOCK_IDS.IRON_DOOR_CLOSED, BLOCK_IDS.POURED_CONCRETE);
    const sRidgeZ = Math.floor((sz0 + sz1) * 0.5);
    for (let ry = 0; ry < 3; ry++) {
      const zMin = sz0 - 1 + ry;
      const zMax = sz1 + 1 - ry;
      for (let x = sx0 - 1; x <= sx1 + 1; x++) {
        for (let z = zMin; z <= zMax; z++) {
          if (z === zMin && z < sRidgeZ && ry < 2) {
            world.setBlock(x, townY + 6 + ry, z, BLOCK_IDS.SLATE_ROOF_STAIRS, false);
            world.setBlockFacing(x, townY + 6 + ry, z, 1);
          } else if (z === zMax && z > sRidgeZ && ry < 2) {
            world.setBlock(x, townY + 6 + ry, z, BLOCK_IDS.SLATE_ROOF_STAIRS, false);
            world.setBlockFacing(x, townY + 6 + ry, z, 0);
          } else {
            world.setBlock(x, townY + 6 + ry, z, BLOCK_IDS.SLATE_ROOF_TILE, false);
          }
        }
      }
    }
    // Sheriff ceiling lights + workbenches lined up outside west wall facing outward (-X / 3)
    world.setBlock(sx0 + 7, townY + 5, sz0 + 6, BLOCK_IDS.FLUORESCENT_LIGHT_BLOCK, false);
    world.setBlock(sx0 - 2, townY, sz0 + 3, BLOCK_IDS.RELOADING_BENCH, false);
    world.setBlockFacing(sx0 - 2, townY, sz0 + 3, 3);
    world.setBlock(sx0 - 2, townY, sz0 + 7, BLOCK_IDS.SMITHING_FORGE, false);
    world.setBlockFacing(sx0 - 2, townY, sz0 + 7, 3);

    registerDecal({
      id: `sheriff_poster_${lm.key}`,
      x: (sx0 + 5.0) * VOXEL_SIZE,
      y: (townY + 2.5) * VOXEL_SIZE,
      z: (sz1 + 1.04) * VOXEL_SIZE,
      nx: 0,
      nz: 1,
      kind: 'poster',
      title: `${lm.title} Quarantine Bulletin`,
      body: 'Iron bunker double doors hold against ALL infected classes. Keep voices low near broken windows and conserve .300 BLK subsonic rounds.',
    });

    // 2. Frontier General Store (North-East, wide avenue separation, Picket Yard + Slate Stair Roof)
    const gx0 = cx + 8;
    const gz0 = cz - 20;
    const gx1 = cx + 25;
    const gz1 = cz - 8;
    for (let x = gx0; x <= gx1; x++) {
      for (let z = gz0; z <= gz1; z++) {
        world.setBlock(x, townY - 1, z, BLOCK_IDS.PINE_FLOOR_PLANK, false);
      }
    }
    for (let y = 0; y <= 5; y++) {
      for (let x = gx0; x <= gx1; x++) {
        for (let z = gz0; z <= gz1; z++) {
          const onWall = x === gx0 || x === gx1 || z === gz0 || z === gz1;
          if (!onWall) continue;
          if (z === gz1 && (x === gx0 + 7 || x === gx0 + 8) && y <= 3) continue;
          const isWin = y >= 2 && y <= 3 && z === gz1 && (x === gx0 + 3 || x === gx0 + 4 || x === gx1 - 4 || x === gx1 - 3);
          world.setBlock(
            x,
            townY + y,
            z,
            isWin ? (x < gx0 + 7 ? BLOCK_IDS.GLASS_COBALT : BLOCK_IDS.GLASS_AMBER) : BLOCK_IDS.PINE_LUMBER_WALL,
            false,
          );
        }
      }
    }
    buildDoubleDoor(gx0 + 7, townY, gz1, BLOCK_IDS.PINE_DOOR_PANEL);
    world.setBlock(gx0 + 7, townY - 1, gz1 + 1, BLOCK_IDS.PINE_STAIRS, false);
    world.setBlockFacing(gx0 + 7, townY - 1, gz1 + 1, 0);
    world.setBlock(gx0 + 8, townY - 1, gz1 + 1, BLOCK_IDS.PINE_STAIRS, false);
    world.setBlockFacing(gx0 + 8, townY - 1, gz1 + 1, 0);
    world.setBlock(sx0 + 7, townY - 1, sz1 + 1, BLOCK_IDS.BRICK_STAIRS, false);
    world.setBlockFacing(sx0 + 7, townY - 1, sz1 + 1, 0);
    world.setBlock(sx0 + 8, townY - 1, sz1 + 1, BLOCK_IDS.BRICK_STAIRS, false);
    world.setBlockFacing(sx0 + 8, townY - 1, sz1 + 1, 0);

    const gRidgeZ = Math.floor((gz0 + gz1) * 0.5);
    for (let ry = 0; ry < 4; ry++) {
      const zMin = gz0 - 1 + ry;
      const zMax = gz1 + 1 - ry;
      for (let x = gx0 - 1; x <= gx1 + 1; x++) {
        for (let z = zMin; z <= zMax; z++) {
          if (z === zMin && z < gRidgeZ && ry < 3) {
            world.setBlock(x, townY + 6 + ry, z, BLOCK_IDS.SLATE_ROOF_STAIRS, false);
            world.setBlockFacing(x, townY + 6 + ry, z, 1);
          } else if (z === zMax && z > gRidgeZ && ry < 3) {
            world.setBlock(x, townY + 6 + ry, z, BLOCK_IDS.SLATE_ROOF_STAIRS, false);
            world.setBlockFacing(x, townY + 6 + ry, z, 0);
          } else {
            world.setBlock(x, townY + 6 + ry, z, BLOCK_IDS.SLATE_ROOF_TILE, false);
          }
        }
      }
    }
    // Furnished Grocery Store interior counters & wall shelves
    for (let x = gx0 + 4; x <= gx1 - 4; x++) {
      world.setBlock(x, townY, gz0 + 4, BLOCK_IDS.STORE_COUNTER, false);
    }
    // General store ceiling light + workbenches lined up outside north wall facing outward (-Z / 0)
    world.setBlock(gx0 + 8, townY + 5, gz0 + 6, BLOCK_IDS.FLUORESCENT_LIGHT_BLOCK, false);
    world.setBlock(gx0 + 4, townY, gz0 - 2, BLOCK_IDS.CARPENTRY_BENCH, false);
    world.setBlockFacing(gx0 + 4, townY, gz0 - 2, 0);
    world.setBlock(gx0 + 9, townY, gz0 - 2, BLOCK_IDS.COOKING_HERBAL_BENCH, false);
    world.setBlockFacing(gx0 + 9, townY, gz0 - 2, 0);
    registerContainer(
      makeContainer('grocery_shelf', 'Frontier Grocery Shelf (Canned Goods)', (gx0 + 2.5) * VOXEL_SIZE, townY * VOXEL_SIZE, (gz0 + 6.5) * VOXEL_SIZE, 0, 'grocery'),
    );
    registerContainer(
      makeContainer('grocery_shelf', 'Dry Goods & Rations Shelf', (gx1 - 2.5) * VOXEL_SIZE, townY * VOXEL_SIZE, (gz0 + 6.5) * VOXEL_SIZE, 0, 'grocery'),
    );

    // 3. Frontier Gun & Outfitter Shop (South-East across Main Street with Cedar Stair Roof!)
    const ax0 = cx + 8;
    const az0 = cz + 8;
    const ax1 = cx + 25;
    const az1 = cz + 19;
    for (let x = ax0; x <= ax1; x++) {
      for (let z = az0; z <= az1; z++) {
        world.setBlock(x, townY - 1, z, BLOCK_IDS.PINE_FLOOR_PLANK, false);
      }
    }
    for (let y = 0; y <= 5; y++) {
      for (let x = ax0; x <= ax1; x++) {
        for (let z = az0; z <= az1; z++) {
          const onWall = x === ax0 || x === ax1 || z === az0 || z === az1;
          if (!onWall) continue;
          if (z === az0 && (x === ax0 + 7 || x === ax0 + 8) && y <= 3) continue;
          const isWin = y >= 2 && y <= 3 && z === az0 && (x === ax0 + 3 || x === ax1 - 3);
          world.setBlock(x, townY + y, z, isWin ? BLOCK_IDS.GLASS_AMBER : BLOCK_IDS.WEATHERED_SHIPLAP, false);
        }
      }
    }
    buildDoubleDoor(ax0 + 7, townY, az0, BLOCK_IDS.PINE_DOOR_PANEL);
    world.setBlock(ax0 + 7, townY - 1, az0 - 1, BLOCK_IDS.PINE_STAIRS, false);
    world.setBlockFacing(ax0 + 7, townY - 1, az0 - 1, 1);
    world.setBlock(ax0 + 8, townY - 1, az0 - 1, BLOCK_IDS.PINE_STAIRS, false);
    world.setBlockFacing(ax0 + 8, townY - 1, az0 - 1, 1);
    const aRidgeZ = Math.floor((az0 + az1) * 0.5);
    for (let ry = 0; ry < 4; ry++) {
      const zMin = az0 - 1 + ry;
      const zMax = az1 + 1 - ry;
      for (let x = ax0 - 1; x <= ax1 + 1; x++) {
        for (let z = zMin; z <= zMax; z++) {
          if (z === zMin && z < aRidgeZ && ry < 3) {
            world.setBlock(x, townY + 6 + ry, z, BLOCK_IDS.CEDAR_ROOF_STAIRS, false);
            world.setBlockFacing(x, townY + 6 + ry, z, 1);
          } else if (z === zMax && z > aRidgeZ && ry < 3) {
            world.setBlock(x, townY + 6 + ry, z, BLOCK_IDS.CEDAR_ROOF_STAIRS, false);
            world.setBlockFacing(x, townY + 6 + ry, z, 0);
          } else {
            world.setBlock(x, townY + 6 + ry, z, BLOCK_IDS.CEDAR_SHINGLE_ROOF, false);
          }
        }
      }
    }
    for (let x = ax0 + 3; x <= ax1 - 3; x++) {
      world.setBlock(x, townY, az1 - 3, BLOCK_IDS.STORE_COUNTER, false);
    }
    registerContainer(
      makeContainer('gun_case', 'Gun Shop Rifle Display Case', (ax0 + 4.5) * VOXEL_SIZE, townY * VOXEL_SIZE, (az1 - 2.0) * VOXEL_SIZE, 0, 'gunshop'),
    );
    registerContainer(
      makeContainer('gun_case', 'Gun Shop Sidearm & Ammo Case', (ax1 - 4.5) * VOXEL_SIZE, townY * VOXEL_SIZE, (az1 - 2.0) * VOXEL_SIZE, 0, 'gunshop'),
    );

    // 4. Frontier Clinic & Inn (South-West across Main Street — Brick + Timber, Medical Cabinet & 2 Sleepable Beds)
    const cx0 = cx - 28;
    const cz0 = cz + 8;
    const cx1 = cx - 10;
    const cz1 = cz + 20;
    for (let x = cx0; x <= cx1; x++) {
      for (let z = cz0; z <= cz1; z++) {
        world.setBlock(x, townY - 1, z, BLOCK_IDS.PINE_FLOOR_PLANK, false);
      }
    }
    for (let y = 0; y <= 5; y++) {
      for (let x = cx0; x <= cx1; x++) {
        for (let z = cz0; z <= cz1; z++) {
          const onWall = x === cx0 || x === cx1 || z === cz0 || z === cz1;
          if (!onWall) continue;
          if (z === cz0 && (x === cx0 + 8 || x === cx0 + 9) && y <= 3) continue;
          const isWin = y >= 2 && y <= 3 && z === cz0 && (x === cx0 + 3 || x === cx0 + 4 || x === cx1 - 4 || x === cx1 - 3);
          world.setBlock(
            x,
            townY + y,
            z,
            isWin ? BLOCK_IDS.GLASS_SAGE : y === 0 ? BLOCK_IDS.TOWN_BRICK_WALL : BLOCK_IDS.PINE_LUMBER_WALL,
            false,
          );
        }
      }
    }
    buildDoubleDoor(cx0 + 8, townY, cz0, BLOCK_IDS.PINE_DOOR_PANEL);
    world.setBlock(cx0 + 8, townY - 1, cz0 - 1, BLOCK_IDS.BRICK_STAIRS, false);
    world.setBlockFacing(cx0 + 8, townY - 1, cz0 - 1, 1);
    world.setBlock(cx0 + 9, townY - 1, cz0 - 1, BLOCK_IDS.BRICK_STAIRS, false);
    world.setBlockFacing(cx0 + 9, townY - 1, cz0 - 1, 1);
    const cRidgeZ = Math.floor((cz0 + cz1) * 0.5);
    for (let ry = 0; ry < 4; ry++) {
      const zMin = cz0 - 1 + ry;
      const zMax = cz1 + 1 - ry;
      for (let x = cx0 - 1; x <= cx1 + 1; x++) {
        for (let z = zMin; z <= zMax; z++) {
          if (z === zMin && z < cRidgeZ && ry < 3) {
            world.setBlock(x, townY + 6 + ry, z, BLOCK_IDS.SLATE_ROOF_STAIRS, false);
            world.setBlockFacing(x, townY + 6 + ry, z, 1);
          } else if (z === zMax && z > cRidgeZ && ry < 3) {
            world.setBlock(x, townY + 6 + ry, z, BLOCK_IDS.SLATE_ROOF_STAIRS, false);
            world.setBlockFacing(x, townY + 6 + ry, z, 0);
          } else {
            world.setBlock(x, townY + 6 + ry, z, BLOCK_IDS.SLATE_ROOF_TILE, false);
          }
        }
      }
    }
    registerContainer(
      makeContainer('ambulance_med', 'Frontier Clinic Supply Cabinet', (cx0 + 3.0) * VOXEL_SIZE, townY * VOXEL_SIZE, (cz1 - 2.0) * VOXEL_SIZE, 0, 'medical'),
    );
    registerContainer(
      makeContainer('bed', 'Inn Bunk Bed (West)', (cx1 - 3.5) * VOXEL_SIZE, townY * VOXEL_SIZE, (cz1 - 2.5) * VOXEL_SIZE, 0, 'civilian'),
    );
    registerContainer(
      makeContainer('bed', 'Inn Bunk Bed (East)', (cx1 - 7.5) * VOXEL_SIZE, townY * VOXEL_SIZE, (cz1 - 2.5) * VOXEL_SIZE, 0, 'civilian'),
    );

    // 5. Town Mechanic Garage (East End — Cinderblock Shop, Corrugated Tin Roof, Forge & Supply Crate)
    const mx0 = cx + 28;
    const mz0 = cz - 18;
    const mx1 = cx + 38;
    const mz1 = cz - 8;
    for (let x = mx0; x <= mx1; x++) {
      for (let z = mz0; z <= mz1; z++) {
        world.setBlock(x, townY - 1, z, BLOCK_IDS.POURED_CONCRETE, false);
      }
    }
    for (let y = 0; y <= 5; y++) {
      for (let x = mx0; x <= mx1; x++) {
        for (let z = mz0; z <= mz1; z++) {
          const onWall = x === mx0 || x === mx1 || z === mz0 || z === mz1;
          if (!onWall) continue;
          if (z === mz1 && x >= mx0 + 3 && x <= mx1 - 3 && y <= 4) continue; // Open garage bay
          world.setBlock(x, townY + y, z, BLOCK_IDS.CINDERBLOCK_WALL, false);
        }
      }
    }
    for (let x = mx0 - 1; x <= mx1 + 1; x++) {
      for (let z = mz0 - 1; z <= mz1 + 1; z++) {
        world.setBlock(x, townY + 6, z, BLOCK_IDS.CORRUGATED_TIN_SHEET, false);
      }
    }
    world.setBlock(mx1 + 2, townY, mz0 + 4, BLOCK_IDS.SMITHING_FORGE, false);
    world.setBlockFacing(mx1 + 2, townY, mz0 + 4, 2);
    world.setBlock(mx1 - 2, townY, mz0 + 2, BLOCK_IDS.EXPLOSIVE_FUEL_BARREL, false);
    // Interior ceiling lights for Gun Shop, Clinic & Mechanic Garage
    world.setBlock(ax0 + 8, townY + 5, az0 + 5, BLOCK_IDS.FLUORESCENT_LIGHT_BLOCK, false);
    world.setBlock(cx0 + 8, townY + 5, cz0 + 6, BLOCK_IDS.FLUORESCENT_LIGHT_BLOCK, false);
    world.setBlock(mx0 + 5, townY + 5, mz0 + 5, BLOCK_IDS.FLUORESCENT_LIGHT_BLOCK, false);
    registerContainer(
      makeContainer('crate', 'Mechanic Tool & Parts Crate', (mx0 + 5.5) * VOXEL_SIZE, townY * VOXEL_SIZE, (mz0 + 2.5) * VOXEL_SIZE, 0, 'military'),
    );

    // Town plaza picket fences + 6 warm streetlights flanking Main Street (NPC-lived town ONLY -> ON at night!)
    for (let fx = cx - 32; fx <= cx + 32; fx++) {
      if (Math.abs(fx - (cx - 12)) <= 3 || Math.abs(fx - (cx + 15)) <= 3) continue;
      if (fx >= cx - 8 && fx <= cx + 6) {
        world.setBlock(fx, townY, cz - 7, BLOCK_IDS.WHITE_PICKET_FENCE, false);
      }
    }
    registerProp(makeProp('street_lamp', (cx - 32) * VOXEL_SIZE, townY * VOXEL_SIZE, (cz - 6) * VOXEL_SIZE, Math.PI * 0.5, undefined, 'npc_town'));
    registerProp(makeProp('street_lamp', (cx - 16) * VOXEL_SIZE, townY * VOXEL_SIZE, (cz + 6) * VOXEL_SIZE, -Math.PI * 0.5, undefined, 'npc_town'));
    registerProp(makeProp('street_lamp', (cx - 2) * VOXEL_SIZE, townY * VOXEL_SIZE, (cz - 6) * VOXEL_SIZE, Math.PI * 0.5, undefined, 'npc_town'));
    registerProp(makeProp('street_lamp', (cx + 12) * VOXEL_SIZE, townY * VOXEL_SIZE, (cz + 6) * VOXEL_SIZE, -Math.PI * 0.5, undefined, 'npc_town'));
    registerProp(makeProp('street_lamp', (cx + 26) * VOXEL_SIZE, townY * VOXEL_SIZE, (cz - 6) * VOXEL_SIZE, Math.PI * 0.5, undefined, 'npc_town'));
    registerProp(makeProp('street_lamp', (cx + 34) * VOXEL_SIZE, townY * VOXEL_SIZE, (cz + 6) * VOXEL_SIZE, -Math.PI * 0.5, undefined, 'npc_town'));

    registerProp(makeProp('broken_pickup', (cx - 34) * VOXEL_SIZE, townY * VOXEL_SIZE, (cz + 10) * VOXEL_SIZE, 0.2, 'Town Utility Truck'));
    registerProp(makeProp('street_sign', (cx - 36) * VOXEL_SIZE, townY * VOXEL_SIZE, (cz - 6) * VOXEL_SIZE, 0, 'MAIN ST'));
    world.setBlock(cx - 35, townY, cz + 14, BLOCK_IDS.EXPLOSIVE_FUEL_BARREL, false);

    registerLoot(
      createWorldLootItem({
        kind: 'gun',
        x: (ax0 + 7.5) * VOXEL_SIZE,
        y: (townY + 1) * VOXEL_SIZE,
        z: (az1 - 3.0) * VOXEL_SIZE,
        yaw: 0.6,
        label: FIREARM_DISPLAY_LABELS.wpn_9mm_pistol,
        weaponCode: 'wpn_9mm_pistol',
      }),
    );
    registerLoot(
      createWorldLootItem({
        kind: 'gun',
        x: (gx0 + 5.5) * VOXEL_SIZE,
        y: townY * VOXEL_SIZE,
        z: (gz0 + 5.5) * VOXEL_SIZE,
        yaw: 0.6,
        label: FIREARM_DISPLAY_LABELS.wpn_ar15_556,
        weaponCode: 'wpn_ar15_556',
      }),
    );
    registerLoot(
      createWorldLootItem({
        kind: 'ammo',
        x: (gx1 - 3.5) * VOXEL_SIZE,
        y: townY * VOXEL_SIZE,
        z: (gz1 - 3.0) * VOXEL_SIZE,
        yaw: -0.4,
        label: 'Sheriff Munitions Box (+24)',
        ammoAmount: 24,
      }),
    );

    // Guarantee every Frontier Town doorway opens cleanly onto Main Street
    clearDoorApproach(world, sx0 + 7, townY, sz1, 0, 1, 2, 5, BLOCK_IDS.ASPHALT_HIGHWAY);
    clearDoorApproach(world, gx0 + 7, townY, gz1, 0, 1, 2, 5, BLOCK_IDS.ASPHALT_HIGHWAY);
    clearDoorApproach(world, ax0 + 7, townY, az0, 0, -1, 2, 5, BLOCK_IDS.ASPHALT_HIGHWAY);
    clearDoorApproach(world, cx0 + 8, townY, cz0, 0, -1, 2, 5, BLOCK_IDS.ASPHALT_HIGHWAY);
    clearDoorApproach(world, mx0 + 5, townY, mz1, 0, 1, 2, 5, BLOCK_IDS.ASPHALT_HIGHWAY);

    registerPoiUnique({
      name: lm.title,
      x: cx * VOXEL_SIZE,
      y: townY * VOXEL_SIZE,
      z: cz * VOXEL_SIZE,
      role: 'Frontier Town: Sheriff, Grocery, Gun Shop & NPCs',
      kind: 'town',
    });
  };

  // Helper: Backcountry Ranger Cabin (Slanted Roof, Grounded Campfire & Oriented Steps)
  const stampRangerCabin = (lm: LandmarkPlacement): void => {
    const x0 = lm.vx - 5;
    const z0 = lm.vz - 5;
    const x1 = lm.vx + 5;
    const z1 = lm.vz + 5;
    const y0 = samplePadBaseY(x0, z0, x1, z1);
    levelFoundationPad(x0 - 2, z0 - 2, x1 + 2, z1 + 5, y0, 16);
    pourBuildingFooting(x0, z0, x1, z1, y0, BLOCK_IDS.WIND_RIVER_GRANITE);
    for (let x = x0; x <= x1; x++) {
      for (let z = z0; z <= z1; z++) {
        world.setBlock(x, y0 - 1, z, BLOCK_IDS.PINE_FLOOR_PLANK, false);
      }
    }
    for (let y = 0; y <= 4; y++) {
      for (let x = x0; x <= x1; x++) {
        for (let z = z0; z <= z1; z++) {
          const onWall = x === x0 || x === x1 || z === z0 || z === z1;
          if (!onWall) continue;
          if (z === z1 && (x === lm.vx || x === lm.vx + 1) && y <= 3) continue;
          const isWin = y === 2 && ((x === x0 || x === x1) && z === lm.vz);
          world.setBlock(x, y0 + y, z, isWin ? BLOCK_IDS.GLASS_SAGE : BLOCK_IDS.LODGEPOLE_LOG, false);
        }
      }
    }
    buildDoubleDoor(lm.vx, y0, z1, BLOCK_IDS.PINE_DOOR_PANEL);
    world.setBlock(lm.vx, y0 - 1, z1 + 1, BLOCK_IDS.PINE_STAIRS, false);
    world.setBlockFacing(lm.vx, y0 - 1, z1 + 1, 0);
    world.setBlock(lm.vx + 1, y0 - 1, z1 + 1, BLOCK_IDS.PINE_STAIRS, false);
    world.setBlockFacing(lm.vx + 1, y0 - 1, z1 + 1, 0);
    clearDoorApproach(world, lm.vx, y0, z1, 0, 1, 2, 5, getApronTopBlock(lm.vx, z1 + 3, y0 - 1));

    for (let ry = 0; ry < 3; ry++) {
      const xMin = x0 - 1 + ry;
      const xMax = x1 + 1 - ry;
      for (let x = xMin; x <= xMax; x++) {
        for (let z = z0 - 1; z <= z1 + 1; z++) {
          if (x === xMin && x < lm.vx && ry < 2) {
            world.setBlock(x, y0 + 5 + ry, z, BLOCK_IDS.CEDAR_ROOF_STAIRS, false);
            world.setBlockFacing(x, y0 + 5 + ry, z, 2);
          } else if (x === xMax && x > lm.vx && ry < 2) {
            world.setBlock(x, y0 + 5 + ry, z, BLOCK_IDS.CEDAR_ROOF_STAIRS, false);
            world.setBlockFacing(x, y0 + 5 + ry, z, 3);
          } else {
            world.setBlock(x, y0 + 5 + ry, z, BLOCK_IDS.CEDAR_SHINGLE_ROOF, false);
          }
        }
      }
    }
    // Ranger cabin ceiling light + cooking bench lined up outside east side wall facing outward (+X / 2)
    world.setBlock(lm.vx, y0 + 4, lm.vz, BLOCK_IDS.FLUORESCENT_LIGHT_BLOCK, false);
    world.setBlock(x1 + 2, y0, z0 + 4, BLOCK_IDS.COOKING_HERBAL_BENCH, false);
    world.setBlockFacing(x1 + 2, y0, z0 + 4, 2);
    world.setBlock(x0 + 2, y0, z1 + 2, BLOCK_IDS.CAMPFIRE_HEARTH, false);

    registerLoot(
      createWorldLootItem({
        kind: 'gun',
        x: (lm.vx + 1.5) * VOXEL_SIZE,
        y: y0 * VOXEL_SIZE,
        z: (lm.vz - 1.5) * VOXEL_SIZE,
        yaw: 0.9,
        label: FIREARM_DISPLAY_LABELS.wpn_300blk_suppressed,
        weaponCode: 'wpn_300blk_suppressed',
      }),
    );
    registerLoot(
      createWorldLootItem({
        kind: 'bandage',
        x: (lm.vx - 1.5) * VOXEL_SIZE,
        y: y0 * VOXEL_SIZE,
        z: (lm.vz + 1.2) * VOXEL_SIZE,
        yaw: 0.1,
        label: 'Field Hemostatic Gauze',
      }),
    );

    registerPoiUnique({
      name: lm.title,
      x: lm.vx * VOXEL_SIZE,
      y: y0 * VOXEL_SIZE,
      z: lm.vz * VOXEL_SIZE,
      role: 'Backcountry Timber Cabin & Campfire',
      kind: 'ranch',
    });
  };

  const sampleNaturalSurfaceBlock = (vx: number, vz: number): number => {
    const gy = sampleInfiniteTerrainHeightVy(vx, vz, effSeed);
    const biome = getBiomeAt(vx, vz, effSeed);
    if (gy <= WATER_LEVEL_VY - 1) return BLOCK_IDS.CREEK_GRAVEL;
    if (gy >= WATER_LEVEL_VY + 24) return BLOCK_IDS.SNOW_DRIFT;
    if (biome === 'alpine_ridge') return gy >= WATER_LEVEL_VY + 18 ? BLOCK_IDS.SNOW_DRIFT : BLOCK_IDS.ALPINE_SCREE;
    if (biome === 'red_badlands') return gy > WATER_LEVEL_VY + 6 ? BLOCK_IDS.RED_DESERT_SANDSTONE : BLOCK_IDS.RED_DESERT_SAND;
    if (biome === 'conifer_forest') return BLOCK_IDS.PINE_DUFF;
    if (biome === 'river_meadow') return BLOCK_IDS.MEADOW_SOD;
    return hashInt(vx, vz, effSeed + 303) > 0.45 ? BLOCK_IDS.HIGH_PLAINS_LOAM : BLOCK_IDS.SANDY_SAGE_SOIL;
  };

  const structCtx: StructureContext = {
    world,
    seed: effSeed,
    sampleHeight: (vx, vz) => Math.max(WATER_LEVEL_VY + 1, sampleInfiniteTerrainHeightVy(vx, vz, effSeed)),
    sampleSurfaceBlock: sampleNaturalSurfaceBlock,
    levelPad: levelFoundationPad,
    registerContainer,
    registerProp,
    registerLoot,
    registerPoi: registerPoiUnique,
    registerRaiderCamp: (x, y, z, label) => raiderCamps.push({ x, y, z, label }),
    registerSuburbZone: (x, y, z) => suburbZones.push({ x, y, z }),
    registerGhoulCave: (x, y, z) => ghoulCaves.push({ x, y, z }),
  };

  // Helper: Red Desert Uranium Adit + Subterranean Continuity Vault Reactor Shelter!
  const stampUraniumMine = (lm: LandmarkPlacement): void => {
    const mX = lm.vx;
    const mZ = lm.vz;
    const mY = Math.max(WATER_LEVEL_VY + 2, sampleInfiniteTerrainHeightVy(mX, mZ, effSeed) + 1);
    levelFoundationPad(mX - 4, mZ - 5, mX + 4, mZ + 2, mY, 10, BLOCK_IDS.RED_DESERT_SANDSTONE);
    for (let y = 0; y <= 5; y++) {
      world.setBlock(mX - 2, mY + y, mZ, BLOCK_IDS.MINE_CRIBBING_TIMBER, false);
      world.setBlock(mX + 3, mY + y, mZ, BLOCK_IDS.MINE_CRIBBING_TIMBER, false);
      world.setBlock(mX - 2, mY + y, mZ - 3, BLOCK_IDS.MINE_CRIBBING_TIMBER, false);
      world.setBlock(mX + 3, mY + y, mZ - 3, BLOCK_IDS.MINE_CRIBBING_TIMBER, false);
    }
    for (let x = mX - 2; x <= mX + 3; x++) {
      for (let z = mZ - 4; z <= mZ; z++) {
        world.setBlock(x, mY + 6, z, BLOCK_IDS.RED_DESERT_SANDSTONE, false);
        world.setBlock(x, mY + 7, z, BLOCK_IDS.RED_DESERT_SANDSTONE, false);
      }
    }
    world.setBlock(mX + 2, mY, mZ - 3, BLOCK_IDS.URANIUM_WASTE_DRUM, false);
    world.setBlock(mX - 1, mY, mZ - 2, BLOCK_IDS.BITUMINOUS_COAL_SEAM, false);
    world.setBlock(mX + 2, mY, mZ - 1, BLOCK_IDS.GALENA_LEAD_ORE, false);

    // Carve the deep subterranean Continuity Vault Reactor Shelter where mutated Vault Security Ghouls dwell!
    stampUraniumSludgeCave(structCtx, mX, mZ, mY);

    registerDecal({
      id: `mine_warn_${lm.key}`,
      x: (mX - 1.5) * VOXEL_SIZE,
      y: (mY + 2.5) * VOXEL_SIZE,
      z: (mZ + 1.04) * VOXEL_SIZE,
      nx: 0,
      nz: 1,
      kind: 'warning',
      title: 'Continuity Vault Reactor Wing',
      body: 'Subterranean Continuity Reactor Shelter below. Equip an NBC Hazmat Suit before unsealing the coolant containment hall — mutated Vault Ghouls patrol the lower wing.',
    });

    clearDoorApproach(world, mX, mY, mZ + 1, 0, 1, 2, 5, BLOCK_IDS.RED_DESERT_SAND);
    registerPoiUnique({
      name: lm.title,
      x: mX * VOXEL_SIZE,
      y: mY * VOXEL_SIZE,
      z: mZ * VOXEL_SIZE,
      role: 'Subterranean Continuity Vault Reactor Shelter',
      kind: 'mine',
    });
  };

  const ensureLandmarksNearColumn = (cx: number, cz: number): void => {
    const centerVx = cx * SUBCHUNK_SIZE + 8;
    const centerVz = cz * SUBCHUNK_SIZE + 8;
    const nearby = getNearbyLandmarks(centerVx, centerVz);
    for (const lm of nearby) {
      if (placedLandmarks.has(lm.key)) continue;
      const lmDx = centerVx - lm.vx;
      const lmDz = centerVz - lm.vz;
      const lmMaxDist = lm.radiusVx + 28;
      if (lmDx * lmDx + lmDz * lmDz <= lmMaxDist * lmMaxDist) {
        const b = getStructureFootprintBounds(lm.kind);
        // Authoritative 2D Reserved Footprint Registry check — prevents ANY overlapping structures or ambulances inside buildings!
        const fpX0 = lm.vx + b.minX - 2;
        const fpZ0 = lm.vz + b.minZ - 2;
        const fpX1 = lm.vx + b.maxX + 2;
        const fpZ1 = lm.vz + b.maxZ + 2;
        let collides = false;
        for (const fp of reservedFootprints) {
          if (fpX0 <= fp.x1 && fpX1 >= fp.x0 && fpZ0 <= fp.z1 && fpZ1 >= fp.z0) {
            collides = true;
            break;
          }
        }
        placedLandmarks.add(lm.key);
        if (collides) continue;
        // Defense-in-depth stamp-time dry check: never stamp a structure onto or near water!
        if (!isStructureFootprintDry(lm.vx, lm.vz, lm.kind, effSeed, STRUCTURE_SHORE_BUFFER_VX)) continue;
        reservedFootprints.push({ x0: fpX0, z0: fpZ0, x1: fpX1, z1: fpZ1, key: lm.key });

        // Pre-generate EVERY chunk column overlapping this landmark's true footprint + apron BEFORE stamping,
        // guaranteeing later streaming chunks NEVER backfill dirt/clay inside house interiors!
        const minCx = Math.floor((lm.vx + b.minX - 4) / SUBCHUNK_SIZE);
        const maxCx = Math.floor((lm.vx + b.maxX + 4) / SUBCHUNK_SIZE);
        const minCz = Math.floor((lm.vz + b.minZ - 4) / SUBCHUNK_SIZE);
        const maxCz = Math.floor((lm.vz + b.maxZ + 4) / SUBCHUNK_SIZE);
        for (let tcz = minCz; tcz <= maxCz; tcz++) {
          for (let tcx = minCx; tcx <= maxCx; tcx++) {
            if (!world.isColumnGenerated(tcx, tcz)) {
              world.ensureColumn(tcx, tcz);
            }
          }
        }

        if (lm.kind === 'watchtower') stampWatchTower(lm);
        else if (lm.kind === 'ranch_farm') stampRanchAndBarn(lm);
        else if (lm.kind === 'frontier_town') stampFrontierTown(lm);
        else if (lm.kind === 'ranger_cabin') stampRangerCabin(lm);
        else if (lm.kind === 'uranium_mine') stampUraniumMine(lm);
        else if (lm.kind === 'weed_farm') stampWeedFarm(structCtx, lm.vx, lm.vz, lm.title);
        else if (lm.kind === 'campsite') stampCampsite(structCtx, lm.vx, lm.vz, lm.title);
        else if (lm.kind === 'grain_silo') stampGrainSilo(structCtx, lm.vx, lm.vz, lm.title);
        else if (lm.kind === 'trailer_park') stampTrailerPark(structCtx, lm.vx, lm.vz, lm.title);
        else if (lm.kind === 'suburb') stampSuburbNeighborhood(structCtx, lm.vx, lm.vz, lm.title);
        else if (lm.kind === 'ambulance') stampRoadsideAmbulance(structCtx, lm.vx, lm.vz);
        else if (lm.kind === 'vault_bunker') {
          stampVaultBunker(structCtx, lm.vx, lm.vz, lm.title, (lm.variant ?? 0) === 0 ? 'hidden_shed' : 'surface_hatch');
        }

        // CRITICAL FIX: Pin every column overlapping the stamped landmark so distant chunk eviction
        // NEVER wipes buildings back to bare dirt while leaving furniture, NPCs & streetlamps behind!
        for (let tcz = minCz; tcz <= maxCz; tcz++) {
          for (let tcx = minCx; tcx <= maxCx; tcx++) {
            world.pinColumn(tcx, tcz);
          }
        }

        // Re-mark EVERY subchunk overlapping the newly stamped landmark (+1 border chunk)
        // dirty so already-meshed chunks rebuild immediately — eliminates half-loaded barns & missing cabin walls!
        for (let tcz = minCz - 1; tcz <= maxCz + 1; tcz++) {
          for (let tcx = minCx - 1; tcx <= maxCx + 1; tcx++) {
            for (let cy = 0; cy < CHUNKS_Y; cy++) {
              world.markDirtyIfLoaded(tcx, cy, tcz);
            }
          }
        }
      }
    }
  };

  // Dynamic, organic multi-species procedural tree generator:
  // flared root buttresses, gentle natural trunk bends, forked hardwood limbs, layered asymmetric crowns & deadwood snags!
  const placeTreeAt = (
    vx: number,
    vz: number,
    gy: number,
    species: 'lodgepole' | 'ponderosa' | 'giant_pine' | 'aspen' | 'cottonwood' | 'birch' | 'cedar' | 'blue_spruce',
  ): void => {
    if (gy <= WATER_LEVEL_VY || gy >= WORLD_VY - 24) return;
    if (isInsideAnyLandmarkClearZone(vx, vz, species === 'giant_pine' ? 6 : 4)) return;
    const baseSurface = world.getBlock(vx, gy, vz);
    if (!world.isNaturalTerrainBlock(baseSurface)) return;

    const placeLeafSafe = (lx: number, ly: number, lz: number, leafId: number): void => {
      if (ly <= 1 || ly >= WORLD_VY - 2) return;
      if (isInsideAnyLandmarkClearZone(lx, lz, 0)) return;
      if (world.getBlock(lx, ly, lz) === BLOCK_IDS.AIR) {
        world.setBlock(lx, ly, lz, leafId, false);
      }
    };
    const placeLogSafe = (lx: number, ly: number, lz: number, logId: number): void => {
      if (ly <= 1 || ly >= WORLD_VY - 2) return;
      if (isInsideAnyLandmarkClearZone(lx, lz, 0)) return;
      const cur = world.getBlock(lx, ly, lz);
      if (cur === BLOCK_IDS.AIR || getBlockTrait(cur)?.isTreeLeaf || getBlockTrait(cur)?.isFoliage) {
        world.setBlock(lx, ly, lz, logId, false);
      }
    };

    const sideDirs: readonly [number, number][] = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ];

    if (species === 'giant_pine') {
      // Towering 2×2 Old-Growth Ponderosa Pine (22..29 half-voxels) with flared roots & tiered boughs!
      const h = Math.min(WORLD_VY - gy - 5, 22 + Math.floor(hashInt(vx, vz, effSeed + 2099) * 8));
      if (h < 18) return;
      // Subtle flush root flare SLABS gripping the ground (trunk stock stays full blocks!)
      const rootOffsets: readonly [number, number][] = [
        [-1, 0],
        [-1, 1],
        [2, 0],
        [2, 1],
        [0, -1],
        [1, -1],
        [0, 2],
        [1, 2],
      ];
      for (let i = 0; i < rootOffsets.length; i++) {
        if (hashInt(vx + i * 11, vz - i * 7, effSeed + 2141) > 0.45) {
          const [rx, rz] = rootOffsets[i];
          const rGy = sampleInfiniteTerrainHeightVy(vx + rx, vz + rz, effSeed);
          if (Math.abs(rGy - gy) <= 1 && rGy > WATER_LEVEL_VY) {
            placeLogSafe(vx + rx, rGy + 1, vz + rz, BLOCK_IDS.PONDEROSA_LOG_SLAB);
          }
        }
      }
      // Core 2×2 trunk tapering to 1×1 spire near top
      for (let y = 1; y <= h; y++) {
        const taper = y > h - 4;
        for (let dx = 0; dx <= (taper ? 0 : 1); dx++) {
          for (let dz = 0; dz <= (taper ? 0 : 1); dz++) {
            placeLogSafe(vx + dx, gy + y, vz + dz, BLOCK_IDS.PONDEROSA_LOG);
          }
        }
      }
      // Jutting heavy lower boughs & breakable side branches
      for (let b = 0; b < 4; b++) {
        const by = 6 + b * 3 + Math.floor(hashInt(vx + b, vz, effSeed + 2207) * 2);
        const [bdx, bdz] = sideDirs[(Math.floor(hashInt(vx, vz + b, effSeed + 2213) * 4) + b) % 4];
        const bx = vx + (bdx > 0 ? 2 : bdx < 0 ? -1 : b % 2);
        const bz = vz + (bdz > 0 ? 2 : bdz < 0 ? -1 : (b + 1) % 2);
        if (by < 10) {
          if (!isInsideAnyLandmarkClearZone(bx, bz, 0) && world.getBlock(bx, gy + by, bz) === BLOCK_IDS.AIR) {
            world.setBlock(bx, gy + by, bz, BLOCK_IDS.TREE_SIDE_BRANCH, false);
          }
        } else if (by < h - 3) {
          placeLogSafe(bx, gy + by, bz, BLOCK_IDS.PONDEROSA_LOG);
          placeLogSafe(bx + bdx, gy + by + 1, bz + bdz, BLOCK_IDS.PONDEROSA_LOG);
        }
      }
      // Asymmetric layered conifer skirts
      const windX = hashInt(vx, vz, effSeed + 2243) > 0.5 ? 0.45 : -0.45;
      const windZ = hashInt(vx, vz, effSeed + 2251) > 0.5 ? 0.35 : -0.35;
      for (let ly = 9; ly <= h + 3; ly++) {
        const rel = (ly - 9) / Math.max(1, h - 7);
        const tierWave = (ly - 9) % 3 === 0 ? 1.0 : (ly - 9) % 3 === 1 ? 0.55 : -0.25;
        const r = ly >= h + 1 ? 1.1 : Math.max(1.2, 4.1 - rel * 2.8 + tierWave * 0.75);
        const ri = Math.ceil(r) + 1;
        for (let dx = -ri; dx <= ri + 1; dx++) {
          for (let dz = -ri; dz <= ri + 1; dz++) {
            const dist = Math.hypot(dx - 0.5 - windX * rel, dz - 0.5 - windZ * rel);
            if (dist > r + (hashInt(vx + dx, vz + dz, effSeed + ly * 31) - 0.5) * 0.65) continue;
            if (dx >= 0 && dx <= 1 && dz >= 0 && dz <= 1 && ly <= h) continue;
            placeLeafSafe(vx + dx, gy + ly, vz + dz, BLOCK_IDS.PONDEROSA_NEEDLES);
          }
        }
      }
      return;
    }

    const logId =
      species === 'aspen'
        ? BLOCK_IDS.QUAKING_ASPEN_LOG
        : species === 'birch'
          ? BLOCK_IDS.SILVER_BIRCH_LOG
          : species === 'cedar'
            ? BLOCK_IDS.RED_CEDAR_LOG
            : species === 'cottonwood'
              ? BLOCK_IDS.PLAINS_COTTONWOOD_LOG
              : species === 'ponderosa'
                ? BLOCK_IDS.PONDEROSA_LOG
                : species === 'blue_spruce'
                  ? BLOCK_IDS.ENGELMANN_SPRUCE_LOG
                  : BLOCK_IDS.LODGEPOLE_LOG;
    const logSlabId =
      species === 'aspen'
        ? BLOCK_IDS.QUAKING_ASPEN_LOG_SLAB
        : species === 'birch'
          ? BLOCK_IDS.SILVER_BIRCH_LOG_SLAB
          : species === 'cedar'
            ? BLOCK_IDS.RED_CEDAR_LOG_SLAB
            : species === 'cottonwood'
              ? BLOCK_IDS.COTTONWOOD_LOG_SLAB
              : species === 'ponderosa'
                ? BLOCK_IDS.PONDEROSA_LOG_SLAB
                : species === 'blue_spruce'
                  ? BLOCK_IDS.ENGELMANN_SPRUCE_LOG_SLAB
                  : BLOCK_IDS.LODGEPOLE_LOG_SLAB;
    const leafId =
      species === 'aspen' || species === 'birch'
        ? BLOCK_IDS.QUAKING_ASPEN_LEAVES
        : species === 'cottonwood'
          ? BLOCK_IDS.PLAINS_COTTONWOOD_LEAVES
          : species === 'ponderosa'
            ? BLOCK_IDS.PONDEROSA_NEEDLES
            : species === 'cedar'
              ? BLOCK_IDS.DOUGLAS_FIR_NEEDLES
              : species === 'blue_spruce'
                ? BLOCK_IDS.BLUE_SPRUCE_NEEDLES
                : BLOCK_IDS.LODGEPOLE_NEEDLES;

    const treeHash = hashInt(vx, vz, effSeed + 2011);
    const jitterH = Math.floor(treeHash * 5);
    const h =
      (species === 'ponderosa' || species === 'cedar'
        ? 13
        : species === 'blue_spruce'
          ? 12
          : species === 'lodgepole'
            ? 10
            : species === 'cottonwood'
              ? 9
              : 9) + jitterH;

    // Occasional lightning-struck deadwood conifer snag (~7%) with jutting branches for stark frontier silhouette
    const isSnag = (species === 'lodgepole' || species === 'ponderosa') && hashInt(vx, vz, effSeed + 2909) > 0.93;

    // Ground-hugging matching-species root flare SLABS around trunk base (trunk stock remains full blocks!)
    const rootThreshold = species === 'ponderosa' || species === 'cedar' || species === 'cottonwood' ? 0.36 : 0.58;
    for (let i = 0; i < 4; i++) {
      if (hashInt(vx + i * 13, vz, effSeed + 2917) > rootThreshold) {
        const [rdx, rdz] = sideDirs[i];
        const rx = vx + rdx;
        const rz = vz + rdz;
        const rGy = sampleInfiniteTerrainHeightVy(rx, rz, effSeed);
        if (Math.abs(rGy - gy) <= 1 && rGy > WATER_LEVEL_VY) {
          placeLogSafe(rx, rGy + 1, rz, logSlabId); // Flush half-height root slab!
        }
      }
    }

    // Gentle organic trunk lean/bend mid-way up (~45% of trees drift 1 voxel smoothly)
    const leanRoll = hashInt(vx, vz, effSeed + 2953);
    const leanDir = leanRoll > 0.55 ? sideDirs[Math.floor(leanRoll * 19) % 4] : ([0, 0] as const);
    const bendY = Math.max(4, Math.floor(h * 0.55));
    let topX = vx;
    let topZ = vz;
    for (let y = 1; y <= h; y++) {
      const curX = y >= bendY ? vx + leanDir[0] : vx;
      const curZ = y >= bendY ? vz + leanDir[1] : vz;
      if (y === bendY && (leanDir[0] !== 0 || leanDir[1] !== 0)) {
        // Connect bend cleanly so trunk never looks detached
        placeLogSafe(vx, gy + y, vz, logId);
      }
      placeLogSafe(curX, gy + y, curZ, logId);
      topX = curX;
      topZ = curZ;
    }

    // Breakable deadwood side branches + higher upper-crown angled branches!
    const branchRoll = hashInt(vx, vz, effSeed + 3191);
    if ((branchRoll > 0.28 || isSnag) && h >= 7) {
      const bCount = isSnag ? 3 : branchRoll > 0.68 ? 2 : 1;
      for (let b = 0; b < bCount; b++) {
        const by = 2 + Math.floor(hashInt(vx + b * 7, vz, effSeed + 3307) * Math.max(3, h - 4));
        const trunkX = by >= bendY ? vx + leanDir[0] : vx;
        const trunkZ = by >= bendY ? vz + leanDir[1] : vz;
        const [bdx, bdz] = sideDirs[(Math.floor(branchRoll * 17) + b * 2) % 4];
        if (
          !isInsideAnyLandmarkClearZone(trunkX + bdx, trunkZ + bdz, 0) &&
          world.getBlock(trunkX + bdx, gy + by, trunkZ + bdz) === BLOCK_IDS.AIR
        ) {
          world.setBlock(trunkX + bdx, gy + by, trunkZ + bdz, BLOCK_IDS.TREE_SIDE_BRANCH, false);
        }
      }
    }
    if (!isSnag && h >= 9) {
      // High structural branches extending outward into the upper crown for fuller natural silhouettes
      const hiCount = 2 + (branchRoll > 0.55 ? 1 : 0);
      for (let hb = 0; hb < hiCount; hb++) {
        const by = Math.max(5, Math.floor(h * (0.62 + hb * 0.11)));
        const trunkX = by >= bendY ? vx + leanDir[0] : vx;
        const trunkZ = by >= bendY ? vz + leanDir[1] : vz;
        const [bdx, bdz] = sideDirs[(Math.floor(hashInt(vx, vz + hb * 19, effSeed + 3343) * 4) + hb) % 4];
        placeLogSafe(trunkX + bdx, gy + by, trunkZ + bdz, logId);
        if (hb < 2 && by + 1 < h) {
          placeLogSafe(trunkX + bdx * 2, gy + by + 1, trunkZ + bdz * 2, logId);
        }
      }
    }
    if (isSnag) return;

    const isConifer =
      species === 'lodgepole' || species === 'ponderosa' || species === 'cedar' || species === 'blue_spruce';
    if (isConifer) {
      // Multi-tiered asymmetric conifer crown with hanging needle tips & crisp spire
      const crownStart = Math.max(4, Math.floor(h * 0.34));
      const asymX = (hashInt(vx, vz, effSeed + 3407) - 0.5) * 0.65;
      const asymZ = (hashInt(vx, vz, effSeed + 3413) - 0.5) * 0.65;
      for (let ly = crownStart; ly <= h + 2; ly++) {
        const cx = ly >= bendY ? topX : vx;
        const cz = ly >= bendY ? topZ : vz;
        const frac = (ly - crownStart) / Math.max(1, h + 1 - crownStart);
        const tierBoost = (ly - crownStart) % 3 === 0 ? 0.55 : (ly - crownStart) % 3 === 1 ? 0.15 : -0.35;
        const baseR = species === 'cedar' || species === 'ponderosa' ? 2.75 : 2.35;
        const r = ly >= h + 1 ? 0.45 : Math.max(0.85, baseR * (1 - frac * 0.72) + tierBoost);
        const ri = Math.ceil(r);
        for (let dx = -ri; dx <= ri; dx++) {
          for (let dz = -ri; dz <= ri; dz++) {
            if (dx === 0 && dz === 0 && ly <= h) continue;
            const d = Math.hypot(dx - asymX, dz - asymZ);
            const jitter = (hashInt(cx + dx, cz + dz, effSeed + ly * 43) - 0.5) * 0.48;
            if (d > r + jitter) continue;
            placeLeafSafe(cx + dx, gy + ly, cz + dz, leafId);
          }
        }
      }
      placeLeafSafe(topX, gy + h + 2, topZ, leafId);
    } else {
      // Broadleaf Cottonwood, Aspen & Birch: forked upper boughs + layered airy canopy puffs!
      const forkCount = species === 'cottonwood' ? 3 : 2;
      const crownCenters: Array<{ x: number; y: number; z: number; r: number }> = [
        { x: topX, y: gy + h, z: topZ, r: species === 'cottonwood' ? 2.8 : 2.3 },
      ];
      for (let f = 0; f < forkCount; f++) {
        const [fdx, fdz] = sideDirs[(Math.floor(treeHash * 13) + f * 2 + (f === 2 ? 1 : 0)) % 4];
        const fy = Math.max(4, h - 3 + (f % 2));
        const bx = (fy >= bendY ? topX : vx) + fdx;
        const bz = (fy >= bendY ? topZ : vz) + fdz;
        placeLogSafe(bx, gy + fy, bz, logId);
        if (species === 'cottonwood') {
          placeLogSafe(bx + fdx, gy + fy + 1, bz + fdz, logId);
          crownCenters.push({ x: bx + fdx, y: gy + fy + 2, z: bz + fdz, r: 2.1 });
        } else {
          crownCenters.push({ x: bx, y: gy + fy + 1, z: bz, r: 1.75 });
        }
      }
      for (const puff of crownCenters) {
        const ri = Math.ceil(puff.r);
        for (let dy = -1; dy <= 2; dy++) {
          const yr = dy === 2 ? puff.r * 0.55 : dy === -1 ? puff.r * 0.78 : puff.r;
          for (let dx = -ri; dx <= ri; dx++) {
            for (let dz = -ri; dz <= ri; dz++) {
              const d = Math.hypot(dx, dz, dy * 0.9);
              const jitter = (hashInt(puff.x + dx, puff.z + dz, effSeed + (puff.y + dy) * 29) - 0.5) * 0.55;
              if (d > yr + jitter) continue;
              placeLeafSafe(puff.x + dx, puff.y + dy, puff.z + dz, leafId);
            }
          }
        }
      }
    }

    // Scatter natural fallen sticks on the ground directly underneath tree canopies
    const stickCount = hashInt(vx, vz, effSeed + 3571) > 0.42 ? 2 : 1;
    for (let s = 0; s < stickCount; s++) {
      const sHash = hashInt(vx + s * 17, vz - s * 11, effSeed + 3593);
      if (sHash < 0.35) continue;
      const [sdx, sdz] = sideDirs[Math.floor(sHash * 19) % 4];
      const dist = 2 + (s % 2);
      const sx = vx + sdx * dist + (s === 1 ? sdz : 0);
      const sz = vz + sdz * dist - (s === 1 ? sdx : 0);
      if (isInsideAnyLandmarkClearZone(sx, sz, 1)) continue;
      const sGy = sampleInfiniteTerrainHeightVy(sx, sz, effSeed);
      if (sGy <= WATER_LEVEL_VY || sGy >= WATER_LEVEL_VY + 15) continue;
      if (
        world.isNaturalTerrainBlock(world.getBlock(sx, sGy, sz)) &&
        world.getBlock(sx, sGy + 1, sz) === BLOCK_IDS.AIR
      ) {
        world.setBlock(sx, sGy + 1, sz, BLOCK_IDS.FALLEN_BRANCH_NODE, false);
      }
    }
  };

  // Bind the infinite on-demand column generator directly to HalfVoxelWorld!
  world.columnGenerator = (cx: number, cz: number) => {
    const startVx = cx * SUBCHUNK_SIZE;
    const startVz = cz * SUBCHUNK_SIZE;

    // 1. Stratified Geology, Rivers & Surface Soils (strictly using effSeed so biomes & landmarks match 100%!)
    const colGy = new Int16Array(256);
    const colBiome = new Array<BiomeId>(256);
    for (let lz = 0; lz < SUBCHUNK_SIZE; lz++) {
      const vz = startVz + lz;
      for (let lx = 0; lx < SUBCHUNK_SIZE; lx++) {
        const vx = startVx + lx;
        const colIdx = (lz << 4) | lx;
        const gy = sampleInfiniteTerrainHeightVy(vx, vz, effSeed);
        const biome = getBiomeAt(vx, vz, effSeed);
        colGy[colIdx] = gy;
        colBiome[colIdx] = biome;

        world.setBlock(vx, 0, vz, BLOCK_IDS.WIND_RIVER_GRANITE, false);
        world.setBlock(vx, 1, vz, BLOCK_IDS.WIND_RIVER_GRANITE, false);

        for (let y = 2; y <= gy; y++) {
          let bId: number;
          if (y < gy - 2) {
            if (biome === 'red_badlands') {
              bId = BLOCK_IDS.RED_DESERT_SANDSTONE;
            } else if (biome === 'alkali_salt_flats') {
              bId = BLOCK_IDS.TRONA_SODA_ASH_ORE;
            } else if (biome === 'flooded_quarry_flats') {
              bId = (y & 3) === 0 ? BLOCK_IDS.COLUMBIA_BASALT : BLOCK_IDS.MADISON_LIMESTONE;
            } else if (biome === 'ashfall_exclusion_zone' || biome === 'scorched_timber_burn') {
              bId = BLOCK_IDS.COLUMBIA_BASALT;
            } else {
              bId = BLOCK_IDS.WIND_RIVER_GRANITE;
            }
            // Subsurface mineral veins tailored per biome
            if (y === gy - 3) {
              const oreRoll = hashInt(vx, vz, effSeed + y * 97);
              if (biome === 'ashfall_exclusion_zone' && oreRoll > 0.945) bId = BLOCK_IDS.ROLL_FRONT_URANIUM_ORE;
              else if (biome === 'alpine_talus_ridge' && oreRoll > 0.95) bId = oreRoll > 0.975 ? BLOCK_IDS.HEMATITE_IRON_ORE : BLOCK_IDS.GALENA_LEAD_ORE;
              else if (biome === 'flooded_quarry_flats' && oreRoll > 0.955) bId = BLOCK_IDS.MAGNETITE_IRON_ORE;
              else if (biome === 'scorched_timber_burn' && oreRoll > 0.935) bId = BLOCK_IDS.BITUMINOUS_COAL_SEAM;
              else if (biome === 'alkali_salt_flats' && oreRoll > 0.94) bId = BLOCK_IDS.TRONA_SODA_ASH_ORE;
              else if (oreRoll > 0.985) bId = BLOCK_IDS.HEMATITE_IRON_ORE;
              else if (oreRoll > 0.972) bId = BLOCK_IDS.BITUMINOUS_COAL_SEAM;
            }
          } else if (y < gy) {
            bId =
              biome === 'red_badlands'
                ? BLOCK_IDS.RED_DESERT_SAND
                : biome === 'scorched_timber_burn'
                  ? BLOCK_IDS.COAL_CLASTIC
                  : biome === 'ashfall_exclusion_zone'
                    ? BLOCK_IDS.VOLCANIC_ASH
                    : biome === 'alkali_salt_flats'
                      ? BLOCK_IDS.ALKALINE_CRUST
                      : biome === 'peat_bog_mire'
                        ? BLOCK_IDS.WET_BENTONITE_CLAY
                        : biome === 'flooded_quarry_flats'
                          ? BLOCK_IDS.MADISON_LIMESTONE
                          : BLOCK_IDS.DRY_BENTONITE_CLAY;
          } else {
            // Surface material matched to elevation & biome
            if (gy <= WATER_LEVEL_VY - 1) {
              bId = biome === 'ashfall_exclusion_zone' ? BLOCK_IDS.NUCLEAR_SLUDGE : BLOCK_IDS.CREEK_GRAVEL;
            } else if (gy === WATER_LEVEL_VY && (biome === 'river_meadow' || biome === 'peat_bog_mire')) {
              bId = biome === 'peat_bog_mire' ? BLOCK_IDS.PEAT_MOSS : BLOCK_IDS.WET_BENTONITE_CLAY;
            } else if (gy >= WATER_LEVEL_VY + 24) {
              bId = BLOCK_IDS.SNOW_DRIFT;
            } else if (biome === 'alpine_ridge' || biome === 'alpine_talus_ridge') {
              bId = gy >= WATER_LEVEL_VY + 18 ? BLOCK_IDS.SNOW_DRIFT : BLOCK_IDS.ALPINE_SCREE;
            } else if (biome === 'red_badlands') {
              bId = gy > WATER_LEVEL_VY + 6 ? BLOCK_IDS.RED_DESERT_SANDSTONE : BLOCK_IDS.RED_DESERT_SAND;
            } else if (biome === 'conifer_forest') {
              bId = BLOCK_IDS.PINE_DUFF;
            } else if (biome === 'river_meadow') {
              bId = BLOCK_IDS.MEADOW_SOD;
            } else if (biome === 'scorched_timber_burn') {
              bId = hashInt(vx, vz, effSeed + 303) > 0.35 ? BLOCK_IDS.CHARRED_DUFF : BLOCK_IDS.VOLCANIC_ASH;
            } else if (biome === 'alkali_salt_flats') {
              bId = BLOCK_IDS.ALKALINE_CRUST;
            } else if (biome === 'peat_bog_mire') {
              bId = hashInt(vx, vz, effSeed + 303) > 0.32 ? BLOCK_IDS.PEAT_MOSS : BLOCK_IDS.WET_BENTONITE_CLAY;
            } else if (biome === 'ashfall_exclusion_zone') {
              const ar = hashInt(vx, vz, effSeed + 303);
              bId = ar > 0.42 ? BLOCK_IDS.VOLCANIC_ASH : ar > 0.14 ? BLOCK_IDS.CHARRED_DUFF : BLOCK_IDS.COLUMBIA_BASALT;
            } else if (biome === 'flooded_quarry_flats') {
              bId = hashInt(vx, vz, effSeed + 303) > 0.48 ? BLOCK_IDS.CREEK_GRAVEL : BLOCK_IDS.MADISON_LIMESTONE;
            } else {
              bId = hashInt(vx, vz, effSeed + 303) > 0.45 ? BLOCK_IDS.HIGH_PLAINS_LOAM : BLOCK_IDS.SANDY_SAGE_SOIL;
            }
          }
          // Avoid overwriting already-stamped landmark foundation/blocks
          if (world.getBlock(vx, y, vz) === BLOCK_IDS.AIR) {
            world.setBlock(vx, y, vz, bId, false);
          }
        }

        // Fill meandering snowmelt river up to WATER_LEVEL_VY
        if (gy < WATER_LEVEL_VY) {
          for (let y = gy + 1; y <= WATER_LEVEL_VY; y++) {
            if (world.getBlock(vx, y, vz) === BLOCK_IDS.AIR) {
              world.setBlock(vx, y, vz, BLOCK_IDS.SNOWMELT_WATER, false);
              world.setEnvPacked(vx, y, vz, packEnvField(DEFAULT_TEMP_K - 3, 1.0, 0, 0, 0));
            }
          }
        }

        // Deep 3D Winding Karst Tunnel Network + Surface Hillside Cave Entrances + Stalactites/Stalagmites/Quartz!
        if (!isInsideAnyLandmarkClearZone(vx, vz, 8)) {
          const dripSeed = hashInt(vx, vz, effSeed + 5113);
          const wx = vx + Math.sin(vz * 0.024 + effSeed * 0.11) * 14.0;
          const wz = vz + Math.cos(vx * 0.024 - effSeed * 0.17) * 14.0;

          // Tunnel network A: winding upper/mid arterial cave tunnels (connects to surface cave mouths on hillsides!)
          const wormA = Math.abs(Math.sin(wx * 0.038 + Math.cos(wz * 0.031 + effSeed * 0.19) * 1.45));
          // Tunnel network B: deep cross-cutting subterranean tunnels & vaulted limestone caverns (vy = 5..24)
          const wormB = Math.abs(Math.cos(wz * 0.041 + Math.sin(wx * 0.033 - effSeed * 0.23) * 1.5));
          // Surface entrance modulator: periodically lifts Tunnel A cleanly through hillsides to form real walk-in cave mouths!
          const mouthWave =
            Math.sin(vx * 0.017 + effSeed * 0.07) * Math.cos(vz * 0.017 - effSeed * 0.09) +
            Math.sin((vx - vz) * 0.011 + effSeed * 0.13) * 0.45;
          const isSurfaceMouth =
            gy >= WATER_LEVEL_VY + 4 &&
            Math.hypot(vx - 120, vz - 120) > 22 &&
            wormA < 0.21 &&
            mouthWave > 0.72;

          // Center elevation of Tunnel A smoothly descends from surface mouths down to deep galleries!
          const mouthLift = mouthWave > 0.42 ? Math.min(1, (mouthWave - 0.42) / 0.46) : 0;
          const tunnelAY = Math.round(
            (18 + Math.sin(wx * 0.022 - wz * 0.019 + effSeed * 0.05) * 6.5) * (1 - mouthLift) +
              (gy - 1.5) * mouthLift,
          );
          const tunnelBY = Math.round(11 + Math.cos(wx * 0.027 + wz * 0.025 + effSeed * 0.15) * 5.2);

          // Vaulted cathedral chamber pockets deep underground
          const chamberNoise =
            Math.sin(vx * 0.048 + effSeed * 0.13) * Math.cos(vz * 0.048 - effSeed * 0.17) +
            Math.sin((vx + vz) * 0.095 + effSeed * 0.31) * 0.32;

          const maxCarveTop = isSurfaceMouth ? gy + 1 : Math.min(gy - 4, WATER_LEVEL_VY - 2);
          const carveColumnRanges: Array<{ floorY: number; ceilY: number; isWetPool: boolean; isEntrance: boolean }> = [];

          if (wormA < 0.19 && maxCarveTop >= 5) {
            const rad = Math.max(2, Math.round((1 - wormA / 0.19) * 4.4));
            const fY = Math.max(4, tunnelAY - Math.max(2, rad - 1));
            const cY = Math.min(maxCarveTop, tunnelAY + rad);
            if (cY - fY >= 3) {
              carveColumnRanges.push({ floorY: fY, ceilY: cY, isWetPool: fY <= 11 && wormA < 0.08, isEntrance: isSurfaceMouth });
            }
          }
          if (wormB < 0.18 && gy >= WATER_LEVEL_VY - 1) {
            const rad = Math.max(2, Math.round((1 - wormB / 0.18) * 4.6));
            const fY = Math.max(3, tunnelBY - Math.max(2, rad - 1));
            const cY = Math.min(Math.min(gy - 5, WATER_LEVEL_VY - 4), tunnelBY + rad);
            if (cY - fY >= 3) {
              carveColumnRanges.push({ floorY: fY, ceilY: cY, isWetPool: fY <= 10 && wormB < 0.09, isEntrance: false });
            }
          }
          if (chamberNoise > 0.74 && gy >= WATER_LEVEL_VY) {
            const fY = 5;
            const cY = Math.min(gy - 6, 17 + Math.round((chamberNoise - 0.74) * 18));
            if (cY - fY >= 4) {
              carveColumnRanges.push({ floorY: fY, ceilY: cY, isWetPool: chamberNoise > 0.88, isEntrance: false });
            }
          }

          for (const seg of carveColumnRanges) {
            for (let y = seg.floorY; y <= seg.ceilY; y++) {
              const cur = world.getBlock(vx, y, vz);
              if (cur === BLOCK_IDS.AIR) continue;
              if (y === seg.floorY && seg.isWetPool && !seg.isEntrance) {
                world.setBlock(vx, y, vz, BLOCK_IDS.SNOWMELT_WATER, false);
              } else if (cur !== BLOCK_IDS.SNOWMELT_WATER) {
                world.setBlock(vx, y, vz, BLOCK_IDS.AIR, false);
              }
            }
            // Line cavern ceilings & floors with crisp cave stone / wet limestone / mossy cave stone
            if (seg.ceilY + 1 <= gy - 1) {
              world.setBlock(
                vx,
                seg.ceilY + 1,
                vz,
                dripSeed > 0.58 ? BLOCK_IDS.WET_LIMESTONE : BLOCK_IDS.CAVE_STONE,
                false,
              );
            }
            if (seg.floorY - 1 >= 2) {
              world.setBlock(
                vx,
                seg.floorY - 1,
                vz,
                dripSeed < 0.32 ? BLOCK_IDS.MOSSY_CAVE_STONE : BLOCK_IDS.CAVE_STONE,
                false,
              );
            }
            // Non-block 3D hanging stalactites, rising stalagmites & glowing quartz crystals (waterlogged in cave streams!)
            if (dripSeed > 0.86 && seg.ceilY < gy && world.getBlock(vx, seg.ceilY, vz) === BLOCK_IDS.AIR) {
              world.setBlock(vx, seg.ceilY, vz, BLOCK_IDS.STALACTITE, false);
            }
            const floorCur = world.getBlock(vx, seg.floorY, vz);
            if (!seg.isEntrance && (floorCur === BLOCK_IDS.AIR || floorCur === BLOCK_IDS.SNOWMELT_WATER)) {
              const isFlooded = floorCur === BLOCK_IDS.SNOWMELT_WATER;
              if (dripSeed < 0.11) {
                world.setBlock(vx, seg.floorY, vz, BLOCK_IDS.STALAGMITE, false);
                if (isFlooded) world.setFlowingWater(vx, seg.floorY, vz, 7);
              } else if (dripSeed > 0.47 && dripSeed < 0.505) {
                world.setBlock(vx, seg.floorY, vz, BLOCK_IDS.CAVE_CRYSTAL, false);
                if (isFlooded) world.setFlowingWater(vx, seg.floorY, vz, 7);
              }
            }
          }
        }
      }
    }

    // 2. Stamp any procedural Landmarks overlapping this column
    ensureLandmarksNearColumn(cx, cz);

    // 3. Organic Multi-Octave Ecological Groves, Fallen Logs & Rocky Outcrops (ZERO linear grids!)
    // Uses jittered 4x4 Poisson-like micro-cells modulated by macro grove density + creek moisture noise
    for (let cellZ = 0; cellZ < SUBCHUNK_SIZE; cellZ += 4) {
      for (let cellX = 0; cellX < SUBCHUNK_SIZE; cellX += 4) {
        const jx = Math.floor(hashInt(startVx + cellX, startVz + cellZ, effSeed + 6101) * 4);
        const jz = Math.floor(hashInt(startVx + cellX, startVz + cellZ, effSeed + 6113) * 4);
        const vx = startVx + cellX + jx;
        const vz = startVz + cellZ + jz;
        if (isInsideAnyLandmarkClearZone(vx, vz)) continue;
        const localLx = vx - startVx;
        const localLz = vz - startVz;
        const inCol = localLx >= 0 && localLx < SUBCHUNK_SIZE && localLz >= 0 && localLz < SUBCHUNK_SIZE;
        const colIdx = inCol ? (localLz << 4) | localLx : -1;
        const gy = inCol ? colGy[colIdx] : sampleInfiniteTerrainHeightVy(vx, vz, effSeed);
        if (gy <= WATER_LEVEL_VY || gy >= WATER_LEVEL_VY + 18) continue;
        if (world.getBlock(vx, gy + 1, vz) !== BLOCK_IDS.AIR) continue;
        // Never spawn a tree floating over a surface cave entrance!
        if (!world.isNaturalTerrainBlock(world.getBlock(vx, gy, vz))) continue;

        const biome = inCol ? colBiome[colIdx] : getBiomeAt(vx, vz, effSeed);
        // Macro ecological grove/clearing field creates organic wooded pockets & open sunny meadows!
        const groveField =
          smoothNoise(vx * 0.032, vz * 0.032, effSeed + 6203) * 0.65 +
          smoothNoise(vx * 0.095, vz * 0.095, effSeed + 6217) * 0.35;
        const moistureBoost =
          sampleCreekFactor(vx, vz, effSeed) < 0.16 || sampleRiverFactor(vx, vz, effSeed) < 0.28 ? 0.18 : 0;
        const r = hashInt(vx, vz, effSeed + 911);
        const density = groveField + moistureBoost;

        if (biome === 'conifer_forest' && density > 0.36 && r > 0.34 - (density - 0.45) * 0.4) {
          if (r > 0.91 && density > 0.56) placeTreeAt(vx, vz, gy, 'giant_pine');
          else if (r > 0.8) placeTreeAt(vx, vz, gy, 'cedar');
          else if (r > 0.69) placeTreeAt(vx, vz, gy, 'birch');
          else if (r > 0.52) placeTreeAt(vx, vz, gy, 'ponderosa');
          else placeTreeAt(vx, vz, gy, 'lodgepole');
        } else if (biome === 'river_meadow' && density > 0.48 && r > 0.58) {
          placeTreeAt(vx, vz, gy, r > 0.82 ? 'cottonwood' : r > 0.72 ? 'birch' : 'aspen');
        } else if (biome === 'sage_plains' && density > 0.54 && r > 0.76) {
          placeTreeAt(vx, vz, gy, r > 0.92 ? 'giant_pine' : r > 0.86 ? 'aspen' : 'lodgepole');
        } else if (biome === 'alpine_ridge' && gy < WATER_LEVEL_VY + 13 && density > 0.42 && r > 0.62) {
          placeTreeAt(vx, vz, gy, r > 0.78 ? 'blue_spruce' : 'lodgepole');
        } else if ((biome === 'alpine_ridge' || biome === 'red_badlands') && r < 0.065) {
          const rock = biome === 'red_badlands' ? BLOCK_IDS.RED_DESERT_SANDSTONE : BLOCK_IDS.WIND_RIVER_GRANITE;
          world.setBlock(vx, gy + 1, vz, rock, false);
          if (r < 0.045) world.setBlock(vx + 1, gy + 1, vz, rock, false);
          if (r < 0.028) world.setBlock(vx, gy + 2, vz, rock, false);
        } else if (biome === 'conifer_forest' && r < 0.032) {
          // Fallen mossy frontier log on the forest floor!
          const dirX = hashInt(vx, vz, effSeed + 6301) > 0.5 ? 1 : 0;
          const dirZ = dirX === 0 ? 1 : 0;
          for (let l = 0; l < 3; l++) {
            const lx = vx + dirX * l;
            const lz = vz + dirZ * l;
            const lGy = sampleInfiniteTerrainHeightVy(lx, lz, effSeed);
            if (Math.abs(lGy - gy) <= 1 && !isInsideAnyLandmarkClearZone(lx, lz, 1) && world.getBlock(lx, lGy + 1, lz) === BLOCK_IDS.AIR) {
              world.setBlock(lx, lGy + 1, lz, BLOCK_IDS.LODGEPOLE_LOG, false);
            }
          }
        }
      }
    }

    // 4. Organic Non-Linear Ground Flora, Meadows, Shrubs, Rocks & Fallen Branches (per-voxel ecological patch noise!)
    for (let lz = 0; lz < SUBCHUNK_SIZE; lz++) {
      const vz = startVz + lz;
      for (let lx = 0; lx < SUBCHUNK_SIZE; lx++) {
        const vx = startVx + lx;
        if (isInsideAnyLandmarkClearZone(vx, vz)) continue;
        const colIdx = (lz << 4) | lx;
        const gy = colGy[colIdx];
        if (gy <= WATER_LEVEL_VY || gy >= WATER_LEVEL_VY + 15) continue;
        if (!world.isNaturalTerrainBlock(world.getBlock(vx, gy, vz))) continue;
        if (world.getBlock(vx, gy + 1, vz) !== BLOCK_IDS.AIR) continue;

        const biome = colBiome[colIdx];
        // Organic patch waves create sweeping grass meadows, wildflower clusters, fern pockets & bare rocky glades!
        const patchMacro = smoothNoise(vx * 0.068, vz * 0.068, effSeed + 7103);
        const patchMicro = smoothNoise(vx * 0.21, vz * 0.21, effSeed + 7121);
        const lushness = patchMacro * 0.65 + patchMicro * 0.35;
        const nearWater =
          sampleCreekFactor(vx, vz, effSeed) < 0.13 || sampleRiverFactor(vx, vz, effSeed) < 0.24;
        const r = hashInt(vx, vz, effSeed + 1337);
        const pRoll = hashInt(vx, vz, effSeed + 4127);

        if (pRoll > 0.986) {
          world.setBlock(vx, gy + 1, vz, BLOCK_IDS.GROUND_ROCK_NODE, false);
          continue;
        } else if (pRoll > 0.974 && (biome === 'conifer_forest' || biome === 'river_meadow')) {
          world.setBlock(vx, gy + 1, vz, BLOCK_IDS.FALLEN_BRANCH_NODE, false);
          continue;
        }

        // Skip sparse open dirt/rocky glades naturally so grass forms living clumps instead of a uniform carpet!
        if (lushness < (nearWater ? 0.22 : 0.36)) continue;

        if (biome === 'river_meadow') {
          if (r > 0.982 && lushness > 0.56) world.setBlock(vx, gy + 1, vz, BLOCK_IDS.HUCKLEBERRY_BUSH_RIPE, false);
          else if (r > 0.964 && lushness > 0.5) world.setBlock(vx, gy + 1, vz, BLOCK_IDS.BERRY_BUSH_RIPE, false);
          else if (r > 0.954) world.setBlock(vx, gy + 1, vz, BLOCK_IDS.COW_PATTY, false);
          else if (r > 0.946 && nearWater) world.setBlock(vx, gy + 1, vz, BLOCK_IDS.PSILOCYBIN_MUSHROOM, false);
          else if (r > 0.86 && patchMicro > 0.58) world.setBlock(vx, gy + 1, vz, BLOCK_IDS.YARROW, false);
          else if (r > 0.78 && nearWater) world.setBlock(vx, gy + 1, vz, BLOCK_IDS.BRACKEN_FERN, false);
          else if (r > 0.64 - lushness * 0.35) world.setBlock(vx, gy + 1, vz, BLOCK_IDS.BUFFALO_GRASS, false);
        } else if (biome === 'conifer_forest') {
          if (r > 0.98 && lushness > 0.55) world.setBlock(vx, gy + 1, vz, BLOCK_IDS.HUCKLEBERRY_BUSH_RIPE, false);
          else if (r > 0.965) world.setBlock(vx, gy + 1, vz, BLOCK_IDS.BERRY_BUSH_RIPE, false);
          else if (r > 0.72 - lushness * 0.25 && patchMacro > 0.48) world.setBlock(vx, gy + 1, vz, BLOCK_IDS.BRACKEN_FERN, false);
          else if (r > 0.78 - lushness * 0.28) world.setBlock(vx, gy + 1, vz, BLOCK_IDS.BUFFALO_GRASS, false);
        } else if (biome === 'sage_plains') {
          if (r > 0.984) world.setBlock(vx, gy + 1, vz, BLOCK_IDS.BERRY_BUSH_RIPE, false);
          else if (r > 0.86 && patchMacro > 0.52) world.setBlock(vx, gy + 1, vz, BLOCK_IDS.BIG_SAGEBRUSH, false);
          else if (r > 0.84 && patchMicro > 0.65) world.setBlock(vx, gy + 1, vz, BLOCK_IDS.YARROW, false);
          else if (r > 0.74 - lushness * 0.3) world.setBlock(vx, gy + 1, vz, BLOCK_IDS.BUFFALO_GRASS, false);
        } else if (biome === 'red_badlands' && r > 0.965 && patchMicro > 0.5) {
          world.setBlock(vx, gy + 1, vz, BLOCK_IDS.PRICKLY_PEAR, false);
        } else if (biome === 'peat_bog_mire') {
          if (r > 0.955) world.setBlock(vx, gy + 1, vz, BLOCK_IDS.PSILOCYBIN_MUSHROOM, false);
          else if (r > 0.80) world.setBlock(vx, gy + 1, vz, BLOCK_IDS.BRACKEN_FERN, false);
          else if (r > 0.68) world.setBlock(vx, gy + 1, vz, BLOCK_IDS.BUFFALO_GRASS, false);
        } else if (biome === 'scorched_timber_burn' && r > 0.978) {
          world.setBlock(vx, gy + 1, vz, BLOCK_IDS.LODGEPOLE_LOG, false);
        } else if (biome === 'ashfall_exclusion_zone' && r > 0.992) {
          world.setBlock(vx, gy + 1, vz, BLOCK_IDS.URANIUM_WASTE_DRUM, false);
        } else if (biome === 'alkali_salt_flats' && r > 0.985) {
          world.setBlock(vx, gy + 1, vz, BLOCK_IDS.BIG_SAGEBRUSH, false);
        } else if (biome === 'alpine_talus_ridge' && r > 0.98) {
          world.setBlock(vx, gy + 1, vz, BLOCK_IDS.WIND_RIVER_GRANITE, false);
        } else if (biome === 'flooded_quarry_flats' && r > 0.982) {
          world.setBlock(vx, gy + 1, vz, BLOCK_IDS.MOSSY_COBBLESTONE, false);
        }
      }
    }

    // 5. Iron & Ashfall Biome Supply Crates & Ground Pickups (covers ALL new expansion items!)
    const colCenterVx = startVx + 8;
    const colCenterVz = startVz + 8;
    const centerBiome = colBiome[(8 << 4) | 8];
    const isExpBiome = centerBiome in EXPANSION_BIOME_REGISTRY;
    const spawnRoll = hashInt(cx, cz, effSeed + 8821);
    const centerGy = colGy[(8 << 4) | 8];
    if (centerGy > WATER_LEVEL_VY && !isInsideAnyLandmarkClearZone(colCenterVx, colCenterVz, 3)) {
      const worldX = colCenterVx * VOXEL_SIZE;
      const worldY = (centerGy + 1) * VOXEL_SIZE;
      const worldZ = colCenterVz * VOXEL_SIZE;
      const expKeys = Object.keys(EXPANSION_ITEM_REGISTRY);
      if (isExpBiome && spawnRoll > 0.86) {
        const expBiomeId = centerBiome as ExpansionBiomeId;
        const expDef = EXPANSION_BIOME_REGISTRY[expBiomeId];
        const crate = makeContainer(
          'crate',
          `${expDef.name} Supply Crate`,
          worldX,
          worldY,
          worldZ,
          hashInt(cx, cz, effSeed + 8831) * Math.PI * 2,
          'military',
        );
        const rolled = rollExpansionLootForContainer(expBiomeId, Math.abs((cx * 73856093) ^ (cz * 19349663) ^ effSeed), 5);
        const slots: Array<import('./inventory').InventorySlotItem | null> = Array.from({ length: 12 }, () => null);
        for (let i = 0; i < rolled.length && i < slots.length; i++) {
          slots[i] = rolled[i];
        }
        crate.slots = slots;
        registerContainer(crate);
      } else if (spawnRoll > 0.90 && expKeys.length > 0) {
        // Deterministic ground pickup cycling cleanly through EVERY expansion item across the world
        const idx = Math.abs(Math.floor(hashInt(cx, cz, effSeed + 8863) * expKeys.length)) % expKeys.length;
        const expId = expKeys[idx];
        const def = EXPANSION_ITEM_REGISTRY[expId];
        registerLoot(
          createWorldLootItem({
            kind:
              def.category === 'firearm'
                ? 'gun'
                : def.category === 'ammo_variant'
                  ? 'ammo'
                  : def.category === 'medical'
                    ? 'medkit'
                    : def.category === 'food_water'
                      ? 'ration'
                      : 'scrap',
            x: worldX + 0.3,
            y: worldY + 0.04,
            z: worldZ + 0.3,
            yaw: hashInt(cx, cz, effSeed + 8891) * Math.PI * 2,
            label: def.name,
            expansionItemId: def.id,
            expansionQty: def.stackSize > 1 ? Math.min(3, def.stackSize) : 1,
          }),
        );
      }
    }
  };

  // Pre-register cell (0,0) distant exploration POIs so map/compass & tests know where landmarks lie before streaming!
  for (const lm of getLandmarksForCell(0, 0)) {
    if (lm.kind === 'ranch_farm') {
      const rx0 = lm.vx + 2;
      const rz0 = lm.vz - 8;
      const rx1 = rx0 + 14;
      const rz1 = rz0 + 12;
      const rY = samplePadBaseY(rx0, rz0, rx1, rz1);
      registerPoiUnique({
        name: lm.title,
        x: ((rx0 + rx1) / 2) * VOXEL_SIZE,
        y: rY * VOXEL_SIZE,
        z: ((rz0 + rz1) / 2) * VOXEL_SIZE,
        role: 'Double-Door Timber Cabin, Workbenches & Campfire',
        kind: 'ranch',
      });
      const bx0 = lm.vx - 36;
      const bz0 = lm.vz - 12;
      const bx1 = bx0 + 13;
      const bz1 = bz0 + 14;
      const bY = samplePadBaseY(bx0, bz0, bx1, bz1);
      registerPoiUnique({
        name: `${lm.title} Red Barn`,
        x: ((bx0 + bx1) / 2) * VOXEL_SIZE,
        y: bY * VOXEL_SIZE,
        z: ((bz0 + bz1) / 2) * VOXEL_SIZE,
        role: 'Red Barn with Double Doors & Smithing Forge',
        kind: 'farm',
      });
    } else if (lm.kind === 'watchtower') {
      const baseY = samplePadBaseY(lm.vx - 4, lm.vz - 4, lm.vx + 4, lm.vz + 4);
      registerPoiUnique({
        name: lm.title,
        x: lm.vx * VOXEL_SIZE,
        y: (baseY + 14) * VOXEL_SIZE,
        z: lm.vz * VOXEL_SIZE,
        role: 'Fire Lookout Watchtower & Ammo Bench',
        kind: 'watchtower',
      });
    } else if (lm.kind === 'frontier_town') {
      const townY = samplePadBaseY(lm.vx - 34, lm.vz - 22, lm.vx + 36, lm.vz + 22);
      registerPoiUnique({
        name: lm.title,
        x: lm.vx * VOXEL_SIZE,
        y: townY * VOXEL_SIZE,
        z: lm.vz * VOXEL_SIZE,
        role: 'Frontier Town: Sheriff, Grocery, Gun Shop & NPCs',
        kind: 'town',
      });
    } else if (lm.kind === 'uranium_mine') {
      const mY = sampleInfiniteTerrainHeightVy(lm.vx, lm.vz, effSeed) + 1;
      registerPoiUnique({
        name: lm.title,
        x: lm.vx * VOXEL_SIZE,
        y: mY * VOXEL_SIZE,
        z: lm.vz * VOXEL_SIZE,
        role: 'Subterranean Continuity Vault Reactor Shelter',
        kind: 'mine',
      });
    } else if (lm.kind === 'ambulance') {
      const aY = sampleInfiniteTerrainHeightVy(lm.vx, lm.vz, effSeed) + 1;
      registerPoiUnique({
        name: lm.title,
        x: lm.vx * VOXEL_SIZE,
        y: aY * VOXEL_SIZE,
        z: lm.vz * VOXEL_SIZE,
        role: 'Roadside Emergency Medical Supplies',
        kind: 'ambulance',
      });
    }
  }

  // Stream initial 13×13 chunk window around the isolated Plane Crash clearing (zero structures inside!)
  const crashVx = crashClearVx;
  const crashVz = crashClearVz;
  const spawnCx = Math.floor(crashVx / SUBCHUNK_SIZE);
  const spawnCz = Math.floor(crashVz / SUBCHUNK_SIZE);

  const initRadius = 6;
  for (let dz = -initRadius; dz <= initRadius; dz++) {
    for (let dx = -initRadius; dx <= initRadius; dx++) {
      world.ensureColumn(spawnCx + dx, spawnCz + dz);
    }
  }

  // Stamp the Smoking Plane Crash Site, Skeletons & Crackable Luggage right at the player's opening spawn!
  const crashInfo = stampPlaneCrashSite(structCtx, crashVx, crashVz);
  // Pin crash clearing columns so distant streaming never wipes the spawn crater/camp on revisit
  for (let dz = -4; dz <= 4; dz++) {
    for (let dx = -4; dx <= 4; dx++) {
      world.pinColumn(spawnCx + dx, spawnCz + dz);
    }
  }

  const spawnY = world.getGroundHeightAt(crashInfo.wakeX, crashInfo.wakeZ);
  world.markAllDirty();
  pendingNewDecals.length = 0;
  pendingNewLoot.length = 0;
  pendingNewContainers.length = 0;
  pendingNewProps.length = 0;

  const streamAround = (
    worldX: number,
    worldZ: number,
    loadRadiusChunks: number,
    unloadRadiusChunks: number,
    maxColsPerTick = 3,
    lookDirX = 0,
    lookDirZ = 0,
  ) => {
    const centerCx = Math.floor(worldX / (SUBCHUNK_SIZE * VOXEL_SIZE));
    const centerCz = Math.floor(worldZ / (SUBCHUNK_SIZE * VOXEL_SIZE));
    const lookLenSq = lookDirX * lookDirX + lookDirZ * lookDirZ;
    const hasLook = lookLenSq > 0.01;
    const invLook = hasLook ? 1 / Math.sqrt(lookLenSq) : 0;
    const lx = lookDirX * invLook;
    const lz = lookDirZ * invLook;

    // Collect missing chunk candidates within radius and prioritize chunks directly in front of the player's view!
    const candidates: Array<{ cx: number; cz: number; score: number }> = [];
    const rSqMax = loadRadiusChunks * loadRadiusChunks + 2;
    for (let dz = -loadRadiusChunks; dz <= loadRadiusChunks; dz++) {
      for (let dx = -loadRadiusChunks; dx <= loadRadiusChunks; dx++) {
        const dSq = dx * dx + dz * dz;
        if (dSq > rSqMax) continue;
        const cx = centerCx + dx;
        const cz = centerCz + dz;
        if (world.isColumnGenerated(cx, cz)) continue;
        const dist = Math.sqrt(dSq);
        let score = dist;
        if (hasLook && dist > 0.5) {
          const dot = (dx * lx + dz * lz) / dist;
          // Strongly prioritize chunks ahead of camera view frustum!
          score -= dot * 2.6;
        }
        candidates.push({ cx, cz, score });
      }
    }
    candidates.sort((a, b) => a.score - b.score);

    let generatedCols = 0;
    const limit = Math.min(maxColsPerTick, candidates.length);
    for (let i = 0; i < limit; i++) {
      const c = candidates[i];
      if (!world.isColumnGenerated(c.cx, c.cz)) {
        world.ensureColumn(c.cx, c.cz);
        generatedCols++;
      }
    }

    const evictedChunkKeys = world.evictDistantColumns(centerCx, centerCz, unloadRadiusChunks);
    const newWallDecals = pendingNewDecals.splice(0, pendingNewDecals.length);
    const newLoot = pendingNewLoot.splice(0, pendingNewLoot.length);
    const newContainers = pendingNewContainers.splice(0, pendingNewContainers.length);
    const newProps = pendingNewProps.splice(0, pendingNewProps.length);
    return { generatedCols, newWallDecals, newLoot, newContainers, newProps, evictedChunkKeys };
  };

  return {
    seed: effSeed,
    world,
    spawn: { x: crashInfo.wakeX, y: spawnY, z: crashInfo.wakeZ, yaw: -0.65 },
    crashBeacon: { x: crashInfo.beaconX, y: crashInfo.beaconY, z: crashInfo.beaconZ },
    pois,
    wallDecals,
    worldLoot,
    containers,
    props,
    raiderCamps,
    suburbZones,
    ghoulCaves,
    climate: createInitialClimate(weather),
    sampleTerrainHeightVy: (vx, vz) => sampleInfiniteTerrainHeightVy(vx, vz, effSeed),
    sampleBiome: (vx, vz) => getBiomeAt(vx, vz, effSeed),
    streamAround,
  };
}