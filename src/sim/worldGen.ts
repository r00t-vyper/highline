/**
 * Infinite Unlimited Multi-Biome Procedural Wyoming World Generator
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
import { FIREARM_DISPLAY_LABELS, WorldLootItem, createWorldLootItem } from './worldLoot';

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
  | 'frontier_town';

export const BIOME_LABELS: Record<BiomeId, string> = {
  conifer_forest: 'Wind River Conifer Forest',
  sage_plains: 'Sagebrush High Plains',
  river_meadow: 'Snowmelt River Meadow',
  red_badlands: 'Red Desert Badlands',
  alpine_ridge: 'Timberline Alpine Ridge',
  frontier_town: 'Highline Frontier Town',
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
  /** Streams chunks around (worldX, worldZ) and returns any newly spawned decals, loot, containers, props & evicted chunk keys */
  streamAround: (
    worldX: number,
    worldZ: number,
    loadRadiusChunks: number,
    unloadRadiusChunks: number,
    maxColsPerTick?: number,
  ) => {
    generatedCols: number;
    newWallDecals: WallDecalPlacement[];
    newLoot: WorldLootItem[];
    newContainers: WorldContainer[];
    newProps: WorldPropPlacement[];
    evictedChunkKeys: string[];
  };
}

export const WATER_LEVEL_VY = 10; // 5.0m sea/river plane
const MACRO_CELL_VX = 192; // 96m × 96m infinite landmark grid cells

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
  const warpX = (fbm2D(vx * 0.0045, vz * 0.0045, seed + 51, 3) - 0.5) * 48;
  const warpZ = (fbm2D(vx * 0.0045 + 19.2, vz * 0.0045 - 7.4, seed + 89, 3) - 0.5) * 48;
  const r = fbm2D((vx + warpX) * 0.0038, (vz + warpZ) * 0.0038, seed + 211, 3);
  return Math.abs(r - 0.5) * 2; // 0 along meandering riverbeds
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
    if (Math.hypot(vx - (128 + jx), vz - (176 + jz)) < 26) return 'frontier_town';
  } else {
    const roll = hashInt(cellX, cellZ, seed + 701);
    if (roll > 0.84) {
      const cx = cellX * MACRO_CELL_VX + 96 + Math.floor((hashInt(cellX, cellZ, seed + 709) - 0.5) * 64);
      const cz = cellZ * MACRO_CELL_VX + 96 + Math.floor((hashInt(cellX, cellZ, seed + 719) - 0.5) * 64);
      if (Math.hypot(vx - cx, vz - cz) < 24) return 'frontier_town';
    }
  }

  const riverDist = sampleRiverFactor(vx, vz, seed);
  if (riverDist < 0.068) return 'river_meadow';

  const warpX = (fbm2D(vx * 0.0032, vz * 0.0032, seed + 307, 2) - 0.5) * 42;
  const warpZ = (fbm2D(vx * 0.0032 + 11.7, vz * 0.0032 + 3.1, seed + 331, 2) - 0.5) * 42;
  const wx = vx + warpX;
  const wz = vz + warpZ;

  const elevField = fbm2D(wx * 0.0034, wz * 0.0034, seed + 401, 3);
  const tempField = fbm2D(wx * 0.0029 + 41.3, wz * 0.0029 - 22.1, seed + 467, 3);
  const moistField = fbm2D(wx * 0.0036 - 17.4, wz * 0.0036 + 53.8, seed + 521, 3);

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
  const warpX = (fbm2D(vx * 0.006, vz * 0.006, seed + 13, 3) - 0.5) * 30;
  const warpZ = (fbm2D(vx * 0.006 + 8.3, vz * 0.006 - 14.1, seed + 29, 3) - 0.5) * 30;
  const wx = vx + warpX;
  const wz = vz + warpZ;

  const macro = fbm2D(wx * 0.0042, wz * 0.0042, seed + 101, 4);
  const hills = fbm2D(wx * 0.0115, wz * 0.0115, seed + 157, 3);
  const detail = fbm2D(vx * 0.032, vz * 0.032, seed + 193, 2);
  const ridge = ridgedNoise2D(wx * 0.0048, wz * 0.0048, seed + 229);

  // Base elevation around y = 11..24 half-voxels with stronger volatile hills & ridges!
  let h = 11.0 + macro * 13.5 + (hills - 0.5) * 6.8 + (detail - 0.5) * 1.9 + ridge * 3.2;

  // Dramatic alpine mountain ridges where elevation field peaks
  const elevField = fbm2D(wx * 0.0034, wz * 0.0034, seed + 401, 3);
  if (elevField > 0.56) {
    const alpineT = Math.min(1, (elevField - 0.56) / 0.28);
    h += alpineT * alpineT * (16.5 + ridge * 12.0);
  }

  // Terraced Red Desert sandstone mesas & canyons
  const biome = getBiomeAt(vx, vz, seed);
  if (biome === 'red_badlands') {
    const mesa = fbm2D(vx * 0.009, vz * 0.009, seed + 613, 2);
    if (mesa > 0.6) {
      h += Math.floor((mesa - 0.6) * 26) * 1.35; // natural stratified mesa steps!
    }
  }

  // Gentle valley clearing around starting crash & ranch plaza (vx ~95..140, vz ~95..145)
  const startDist = Math.hypot(vx - 118, vz - 122);
  if (startDist < 36) {
    const flatT = 1 - Math.max(0, (startDist - 16) / 20);
    h = h * (1 - flatT * 0.78) + 13.5 * (flatT * 0.78);
  }

  // Carve smooth meandering snowmelt river channel
  const riverFactor = sampleRiverFactor(vx, vz, seed);
  if (riverFactor < 0.072) {
    const t = Math.max(0, 1 - riverFactor / 0.072);
    const smoothT = t * t * (3 - 2 * t);
    const bedY = WATER_LEVEL_VY - 3.6;
    h = h * (1 - smoothT) + bedY * smoothT;
  }

  return Math.max(4, Math.min(WORLD_VY - 16, Math.round(h)));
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
  'Lander Crossing',
  'Bighorn Flats',
  'Cinder Ridge',
  'Red Butte',
  'Pine Hollow',
  'Windfall',
];
const TOWER_NAMES = [
  'Bridger Lookout',
  'Timberline Watchtower',
  'Red Canyon Tower',
  'Teton Vista Lookout',
  'Crowsnest Fire Tower',
  'Rattlesnake Ridge Tower',
  'Shoshone Lookout',
];
const RANCH_NAMES = [
  'Wind River Ranch',
  'Lazy Spur Homestead',
  'Broken Wheel Farm',
  'Cottonwood Ranch',
  'Elkhorn Outfitters',
  'Split Rail Barn',
];

function computeCellLandmarks(cellX: number, cellZ: number, seed: number): LandmarkPlacement[] {
  const out: LandmarkPlacement[] = [];

  if (cellX === 0 && cellZ === 0) {
    const j1x = Math.round((hashInt(1, 0, seed) - 0.5) * 12);
    const j1z = Math.round((hashInt(0, 1, seed) - 0.5) * 12);
    out.push({
      key: '0,0:ranch',
      kind: 'ranch_farm',
      vx: 112 + j1x,
      vz: 112 + j1z,
      radiusVx: 36,
      cellX,
      cellZ,
      title: 'Wind River Timber Ranch',
    });
    out.push({
      key: '0,0:tower_nw',
      kind: 'watchtower',
      vx: 62 + Math.round((hashInt(2, 1, seed) - 0.5) * 14),
      vz: 66 + Math.round((hashInt(1, 2, seed) - 0.5) * 14),
      radiusVx: 10,
      cellX,
      cellZ,
      title: 'Bridger Forest Watchtower',
    });
    out.push({
      key: '0,0:town',
      kind: 'frontier_town',
      vx: 128 + Math.round((hashInt(3, 1, seed) - 0.5) * 14),
      vz: 176 + Math.round((hashInt(1, 3, seed) - 0.5) * 12),
      radiusVx: 36,
      cellX,
      cellZ,
      title: 'Highline Frontier Town',
    });
    out.push({
      key: '0,0:ambulance',
      kind: 'ambulance',
      vx: 108,
      vz: 152,
      radiusVx: 8,
      cellX,
      cellZ,
      title: 'Wrecked County Ambulance #4',
    });
    out.push({
      key: '0,0:weed_farm',
      kind: 'weed_farm',
      vx: 56,
      vz: 146,
      radiusVx: 14,
      cellX,
      cellZ,
      title: 'Backcountry Hemp & Weed Farm',
    });
    out.push({
      key: '0,0:campsite',
      kind: 'campsite',
      vx: 156,
      vz: 94,
      radiusVx: 9,
      cellX,
      cellZ,
      title: 'Elk Creek Abandoned Campsite',
    });
    out.push({
      key: '0,0:silo',
      kind: 'grain_silo',
      vx: 168,
      vz: 148,
      radiusVx: 10,
      cellX,
      cellZ,
      title: 'Bighorn Grain Silo',
    });
    out.push({
      key: '0,0:trailer_park',
      kind: 'trailer_park',
      vx: 44,
      vz: 186,
      radiusVx: 22,
      cellX,
      cellZ,
      title: 'Sagebrush Trailer Park',
    });
    out.push({
      key: '0,0:suburb',
      kind: 'suburb',
      vx: 196,
      vz: 196,
      radiusVx: 34,
      cellX,
      cellZ,
      title: 'Pineview Run-Down Suburbs',
    });
    out.push({
      key: '0,0:vault',
      kind: 'vault_bunker',
      vx: 66,
      vz: 28,
      radiusVx: 12,
      cellX,
      cellZ,
      title: 'Site-19 Doomsday Vault Bunker',
      variant: seed % 2,
    });
    out.push({
      key: '0,0:mine',
      kind: 'uranium_mine',
      vx: 184 + Math.round((hashInt(5, 3, seed) - 0.5) * 10),
      vz: 116 + Math.round((hashInt(3, 5, seed) - 0.5) * 12),
      radiusVx: 18,
      cellX,
      cellZ,
      title: 'Continuity Vault Reactor Shelter',
    });
    return out;
  }

  // Infinite procedural sectors beyond (0, 0)
  const roll = hashInt(cellX, cellZ, seed + 701);
  const baseVx = cellX * MACRO_CELL_VX + 96 + Math.floor((hashInt(cellX, cellZ, seed + 709) - 0.5) * 86);
  const baseVz = cellZ * MACRO_CELL_VX + 96 + Math.floor((hashInt(cellX, cellZ, seed + 719) - 0.5) * 86);

  if (sampleRiverFactor(baseVx, baseVz, seed) < 0.085) {
    const tvx = baseVx + 36;
    const tvz = baseVz + 24;
    if (sampleRiverFactor(tvx, tvz, seed) >= 0.09) {
      const idx = Math.floor(hashInt(cellX, cellZ, seed + 811) * TOWER_NAMES.length);
      out.push({
        key: `${cellX},${cellZ}:tower`,
        kind: 'watchtower',
        vx: tvx,
        vz: tvz,
        radiusVx: 10,
        cellX,
        cellZ,
        title: `${TOWER_NAMES[idx]} #${Math.abs(cellX * 7 + cellZ * 3) + 1}`,
      });
    }
    return out;
  }

  const biome = getBiomeAt(baseVx, baseVz, seed);
  if (roll > 0.94) {
    out.push({
      key: `${cellX},${cellZ}:vault`,
      kind: 'vault_bunker',
      vx: baseVx,
      vz: baseVz,
      radiusVx: 12,
      cellX,
      cellZ,
      title: `Sector ${cellX},${cellZ} Doomsday Vault`,
      variant: Math.abs(cellX + cellZ) % 2,
    });
  } else if (roll > 0.84) {
    const idx = Math.floor(hashInt(cellX, cellZ, seed + 823) * TOWN_NAMES.length);
    out.push({
      key: `${cellX},${cellZ}:town`,
      kind: 'frontier_town',
      vx: baseVx,
      vz: baseVz,
      radiusVx: 36,
      cellX,
      cellZ,
      title: `${TOWN_NAMES[idx]} Settlement`,
    });
  } else if (roll > 0.74) {
    out.push({
      key: `${cellX},${cellZ}:suburb`,
      kind: 'suburb',
      vx: baseVx,
      vz: baseVz,
      radiusVx: 34,
      cellX,
      cellZ,
      title: `Abandoned Suburb Block ${Math.abs(cellX + cellZ * 3) + 1}`,
    });
  } else if (roll > 0.64) {
    out.push({
      key: `${cellX},${cellZ}:trailer`,
      kind: 'trailer_park',
      vx: baseVx,
      vz: baseVz,
      radiusVx: 22,
      cellX,
      cellZ,
      title: `Highline Trailer Park #${Math.abs(cellX * 5 + cellZ) + 1}`,
    });
  } else if (roll > 0.54) {
    out.push({
      key: `${cellX},${cellZ}:weed`,
      kind: 'weed_farm',
      vx: baseVx,
      vz: baseVz,
      radiusVx: 14,
      cellX,
      cellZ,
      title: `Hidden Valley Hemp Farm`,
    });
  } else if (roll > 0.44 || biome === 'alpine_ridge') {
    const idx = Math.floor(hashInt(cellX, cellZ, seed + 829) * TOWER_NAMES.length);
    out.push({
      key: `${cellX},${cellZ}:tower`,
      kind: 'watchtower',
      vx: baseVx,
      vz: baseVz,
      radiusVx: 10,
      cellX,
      cellZ,
      title: `${TOWER_NAMES[idx]}`,
    });
  } else if (roll > 0.35) {
    out.push({
      key: `${cellX},${cellZ}:silo`,
      kind: 'grain_silo',
      vx: baseVx,
      vz: baseVz,
      radiusVx: 10,
      cellX,
      cellZ,
      title: `Plains Grain Silo`,
    });
  } else if (biome === 'red_badlands' && roll < 0.28) {
    out.push({
      key: `${cellX},${cellZ}:mine`,
      kind: 'uranium_mine',
      vx: baseVx,
      vz: baseVz,
      radiusVx: 18,
      cellX,
      cellZ,
      title: `Sector ${cellX},${cellZ} Reactor Shelter`,
    });
  } else if (roll > 0.16) {
    const idx = Math.floor(hashInt(cellX, cellZ, seed + 839) * RANCH_NAMES.length);
    out.push({
      key: `${cellX},${cellZ}:ranch`,
      kind: 'ranch_farm',
      vx: baseVx,
      vz: baseVz,
      radiusVx: 40,
      cellX,
      cellZ,
      title: RANCH_NAMES[idx],
    });
  } else {
    out.push({
      key: `${cellX},${cellZ}:camp`,
      kind: 'campsite',
      vx: baseVx,
      vz: baseVz,
      radiusVx: 9,
      cellX,
      cellZ,
      title: `Backcountry Campsite`,
    });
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
  const pendingNewDecals: WallDecalPlacement[] = [];
  const pendingNewLoot: WorldLootItem[] = [];
  const pendingNewContainers: WorldContainer[] = [];
  const pendingNewProps: WorldPropPlacement[] = [];
  const landmarkCache = new Map<string, LandmarkPlacement[]>();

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

  // Exact padded exclusion footprints for EVERY landmark (+7 voxel buffer so ZERO tree trunks or canopies EVER touch a house!)
  const isInsideAnyLandmarkClearZone = (vx: number, vz: number, extraPad = 0): boolean => {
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

  // Solid grounded foundation pad: fills footings down to underlying terrain & clears interior air up to 20 voxels!
  const levelFoundationPad = (
    x0: number,
    z0: number,
    x1: number,
    z1: number,
    floorY: number,
    clearHeight = 20,
    footingBlock: number = BLOCK_IDS.POURED_CONCRETE,
  ): void => {
    for (let z = z0; z <= z1; z++) {
      for (let x = x0; x <= x1; x++) {
        const gy = sampleInfiniteTerrainHeightVy(x, z, seed);
        const startY = Math.max(2, Math.min(gy - 1, floorY - 4));
        for (let y = startY; y < floorY; y++) {
          world.setBlock(x, y, z, footingBlock, false);
        }
        for (let y = floorY; y <= Math.min(WORLD_VY - 2, floorY + Math.max(clearHeight, 20)); y++) {
          world.setBlock(x, y, z, BLOCK_IDS.AIR, false);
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

  // Helper: Builds a tall, grounded Wyoming Fire Watch Tower with a CLEAN CENTRAL VERTICAL LADDER + HATCH!
  const stampWatchTower = (lm: LandmarkPlacement): void => {
    const cx = lm.vx;
    const cz = lm.vz;
    const baseY = sampleInfiniteTerrainHeightVy(cx, cz, effSeed) + 1;
    levelFoundationPad(cx - 4, cz - 4, cx + 4, cz + 4, baseY, 24, BLOCK_IDS.COBBLESTONE_WALL);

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
    // Clean CENTRAL VERTICAL LADDER shaft straight up the middle (spiral stairs completely removed!)
    for (let y = 0; y <= towerH; y++) {
      world.setBlock(cx, baseY + y, cz - 1, BLOCK_IDS.PINE_TIMBER_POST, false); // central support spine
      world.setBlock(cx, baseY + y, cz, BLOCK_IDS.WOOD_LADDER, false);
    }

    // Lookout catwalk & panoramic clear glass cab
    const deckY = baseY + towerH;
    for (let x = cx - 4; x <= cx + 4; x++) {
      for (let z = cz - 4; z <= cz + 4; z++) {
        if (x === cx && z === cz) {
          // Hinged wooden trapdoor directly atop the central vertical ladder!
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
          const isDoor = z === cz + 3 && (x === cx || x === cx + 1) && y <= 3;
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
    // Pitched directional slate roof using 3D SLATE_ROOF_STAIRS on perimeter slopes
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
      makeContainer('footlocker', 'USFS Lookout Locker', (cx + 1.8) * VOXEL_SIZE, (deckY + 1) * VOXEL_SIZE, (cz + 1.4) * VOXEL_SIZE, 0.3, 'military'),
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

    pois.push({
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
    const rY = sampleInfiniteTerrainHeightVy(rx0 + 7, rz0 + 6, seed) + 1;
    // Extend leveled pad south to cover porch stairs, white picket yard & outdoor campfire!
    levelFoundationPad(rx0 - 3, rz0 - 2, rx1 + 4, rz1 + 8, rY, 16, BLOCK_IDS.POURED_CONCRETE);

    for (let x = rx0; x <= rx1; x++) {
      for (let z = rz0; z <= rz1; z++) {
        world.setBlock(x, rY - 1, z, BLOCK_IDS.PINE_FLOOR_PLANK, false);
      }
    }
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
          else world.setBlock(x, rY + y, z, BLOCK_IDS.PINE_LUMBER_WALL, false);
        }
      }
    }
    buildDoubleDoor(rDoorX, rY, rz1, BLOCK_IDS.PINE_DOOR_PANEL);
    // Front porch 3D stairs facing doorway (-Z) + interior bookshelves & furniture
    world.setBlock(rDoorX, rY - 1, rz1 + 1, BLOCK_IDS.PINE_STAIRS, false);
    world.setBlockFacing(rDoorX, rY - 1, rz1 + 1, 0);
    world.setBlock(rDoorX + 1, rY - 1, rz1 + 1, BLOCK_IDS.PINE_STAIRS, false);
    world.setBlockFacing(rDoorX + 1, rY - 1, rz1 + 1, 0);
    world.setBlock(rx1 - 1, rY, rz0 + 4, BLOCK_IDS.BOOKSHELF_CABINET, false);
    world.setBlock(rx0 - 2, rY, rz0 + 2, BLOCK_IDS.EXPLOSIVE_FUEL_BARREL, false);

    // Slanted cedar shingle roof using directional CEDAR_ROOF_STAIRS
    const rRidgeZ = Math.floor((rz0 + rz1) * 0.5);
    for (let ry = 0; ry < 4; ry++) {
      for (let x = rx0 - 1; x <= rx1 + 1; x++) {
        for (let z = rz0 - 1 + ry; z <= rz1 + 1 - ry; z++) {
          if (z < rRidgeZ && ry < 3) {
            world.setBlock(x, rY + 6 + ry, z, BLOCK_IDS.CEDAR_ROOF_STAIRS, false);
            world.setBlockFacing(x, rY + 6 + ry, z, 1);
          } else if (z > rRidgeZ && ry < 3) {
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

    // Interior workbenches, wall-flush ranch furniture, living room couch + coffee table & grounded yard campfire!
    world.setBlock(rx0 + 2, rY, rz0 + 2, BLOCK_IDS.CARPENTRY_BENCH, false);
    world.setBlock(rx1 - 2, rY, rz0 + 2, BLOCK_IDS.COOKING_HERBAL_BENCH, false);
    world.setBlock(rx0 + 2, rY, rz1 - 2, BLOCK_IDS.RELOADING_BENCH, false);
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

    pois.push({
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
    const bY = sampleInfiniteTerrainHeightVy(bx0 + 6, bz0 + 7, seed) + 1;
    levelFoundationPad(bx0 - 1, bz0 - 1, bx1 + 1, bz1 + 1, bY, 16, BLOCK_IDS.POURED_CONCRETE);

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

    // Slanted pitched barn roof with directional SLATE_ROOF_STAIRS & corrugated cap
    const bRidgeX = Math.floor((bx0 + bx1) * 0.5);
    for (let ry = 0; ry < 4; ry++) {
      for (let x = bx0 - 1 + ry; x <= bx1 + 1 - ry; x++) {
        for (let z = bz0 - 1; z <= bz1 + 1; z++) {
          if (x < bRidgeX && ry < 3) {
            world.setBlock(x, bY + 7 + ry, z, BLOCK_IDS.SLATE_ROOF_STAIRS, false);
            world.setBlockFacing(x, bY + 7 + ry, z, 2);
          } else if (x > bRidgeX && ry < 3) {
            world.setBlock(x, bY + 7 + ry, z, BLOCK_IDS.SLATE_ROOF_STAIRS, false);
            world.setBlockFacing(x, bY + 7 + ry, z, 3);
          } else {
            world.setBlock(x, bY + 7 + ry, z, BLOCK_IDS.CORRUGATED_TIN_SHEET, false);
          }
        }
      }
    }
    world.setBlock(bx0 + 2, bY, bz0 + 2, BLOCK_IDS.SMITHING_FORGE, false);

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

    pois.push({
      name: `${lm.title} Red Barn`,
      x: ((bx0 + bx1) / 2) * VOXEL_SIZE,
      y: bY * VOXEL_SIZE,
      z: ((bz0 + bz1) / 2) * VOXEL_SIZE,
      role: 'Red Barn with Double Doors & Smithing Forge',
      kind: 'farm',
    });
  };

  // Helper: Frontier Small Town (Well-Spaced Sheriff + General Store + Gun Shop + Streetlights + Slanted Roofs!)
  const stampFrontierTown = (lm: LandmarkPlacement): void => {
    const cx = lm.vx;
    const cz = lm.vz;
    const townY = sampleInfiniteTerrainHeightVy(cx, cz, seed) + 1;
    levelFoundationPad(cx - 34, cz - 24, cx + 34, cz + 24, townY, 16, BLOCK_IDS.POURED_CONCRETE);

    // Broad Asphalt main street plaza separating north and south blocks cleanly
    for (let x = cx - 33; x <= cx + 33; x++) {
      for (let z = cz - 5; z <= cz + 5; z++) {
        world.setBlock(x, townY - 1, z, BLOCK_IDS.ASPHALT_HIGHWAY, false);
      }
    }

    // 1. Brick Sheriff Office (North-West, spaced cleanly away from plaza, Iron Double Doors + Slate Stair Roof)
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
      for (let x = sx0 - 1; x <= sx1 + 1; x++) {
        for (let z = sz0 - 1 + ry; z <= sz1 + 1 - ry; z++) {
          if (z < sRidgeZ && ry < 2) {
            world.setBlock(x, townY + 6 + ry, z, BLOCK_IDS.SLATE_ROOF_STAIRS, false);
            world.setBlockFacing(x, townY + 6 + ry, z, 1);
          } else if (z > sRidgeZ && ry < 2) {
            world.setBlock(x, townY + 6 + ry, z, BLOCK_IDS.SLATE_ROOF_STAIRS, false);
            world.setBlockFacing(x, townY + 6 + ry, z, 0);
          } else {
            world.setBlock(x, townY + 6 + ry, z, BLOCK_IDS.POURED_CONCRETE, false);
          }
        }
      }
    }
    world.setBlock(sx0 + 2, townY, sz0 + 2, BLOCK_IDS.RELOADING_BENCH, false);
    world.setBlock(sx1 - 2, townY, sz0 + 2, BLOCK_IDS.SMITHING_FORGE, false);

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
      for (let x = gx0 - 1; x <= gx1 + 1; x++) {
        for (let z = gz0 - 1 + ry; z <= gz1 + 1 - ry; z++) {
          if (z < gRidgeZ && ry < 3) {
            world.setBlock(x, townY + 6 + ry, z, BLOCK_IDS.SLATE_ROOF_STAIRS, false);
            world.setBlockFacing(x, townY + 6 + ry, z, 1);
          } else if (z > gRidgeZ && ry < 3) {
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
    world.setBlock(gx0 + 2, townY, gz0 + 2, BLOCK_IDS.CARPENTRY_BENCH, false);
    world.setBlock(gx1 - 2, townY, gz0 + 2, BLOCK_IDS.COOKING_HERBAL_BENCH, false);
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
      for (let x = ax0 - 1; x <= ax1 + 1; x++) {
        for (let z = az0 - 1 + ry; z <= az1 + 1 - ry; z++) {
          if (z < aRidgeZ && ry < 3) {
            world.setBlock(x, townY + 6 + ry, z, BLOCK_IDS.CEDAR_ROOF_STAIRS, false);
            world.setBlockFacing(x, townY + 6 + ry, z, 1);
          } else if (z > aRidgeZ && ry < 3) {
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

    // Town plaza picket fences + 4 warm streetlights flanking Main Street!
    for (let fx = cx - 28; fx <= cx + 24; fx++) {
      if (Math.abs(fx - (cx - 12)) <= 3 || Math.abs(fx - (cx + 15)) <= 3) continue;
      if ((fx + cz) % 1 === 0 && fx >= cx - 8 && fx <= cx + 6) {
        world.setBlock(fx, townY, cz - 7, BLOCK_IDS.WHITE_PICKET_FENCE, false);
      }
    }
    registerProp(makeProp('street_lamp', (cx - 22) * VOXEL_SIZE, townY * VOXEL_SIZE, (cz - 6) * VOXEL_SIZE, Math.PI * 0.5));
    registerProp(makeProp('street_lamp', (cx - 4) * VOXEL_SIZE, townY * VOXEL_SIZE, (cz + 6) * VOXEL_SIZE, -Math.PI * 0.5));
    registerProp(makeProp('street_lamp', (cx + 12) * VOXEL_SIZE, townY * VOXEL_SIZE, (cz - 6) * VOXEL_SIZE, Math.PI * 0.5));
    registerProp(makeProp('street_lamp', (cx + 26) * VOXEL_SIZE, townY * VOXEL_SIZE, (cz + 6) * VOXEL_SIZE, -Math.PI * 0.5));

    registerProp(makeProp('broken_pickup', (cx - 18) * VOXEL_SIZE, townY * VOXEL_SIZE, (cz + 10) * VOXEL_SIZE, 0.2, 'Town Utility Truck'));
    registerProp(makeProp('street_sign', (cx - 30) * VOXEL_SIZE, townY * VOXEL_SIZE, (cz - 6) * VOXEL_SIZE, 0, 'MAIN ST'));
    world.setBlock(cx - 24, townY, cz + 12, BLOCK_IDS.EXPLOSIVE_FUEL_BARREL, false);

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

    pois.push({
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
    const y0 = sampleInfiniteTerrainHeightVy(lm.vx, lm.vz, seed) + 1;
    levelFoundationPad(x0 - 2, z0 - 2, x1 + 2, z1 + 5, y0, 14, BLOCK_IDS.WIND_RIVER_GRANITE);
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

    for (let ry = 0; ry < 3; ry++) {
      for (let x = x0 - 1 + ry; x <= x1 + 1 - ry; x++) {
        for (let z = z0 - 1; z <= z1 + 1; z++) {
          if (x < lm.vx && ry < 2) {
            world.setBlock(x, y0 + 5 + ry, z, BLOCK_IDS.CEDAR_ROOF_STAIRS, false);
            world.setBlockFacing(x, y0 + 5 + ry, z, 2);
          } else if (x > lm.vx && ry < 2) {
            world.setBlock(x, y0 + 5 + ry, z, BLOCK_IDS.CEDAR_ROOF_STAIRS, false);
            world.setBlockFacing(x, y0 + 5 + ry, z, 3);
          } else {
            world.setBlock(x, y0 + 5 + ry, z, BLOCK_IDS.CEDAR_SHINGLE_ROOF, false);
          }
        }
      }
    }
    world.setBlock(x0 + 2, y0, z0 + 2, BLOCK_IDS.COOKING_HERBAL_BENCH, false);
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

    pois.push({
      name: lm.title,
      x: lm.vx * VOXEL_SIZE,
      y: y0 * VOXEL_SIZE,
      z: lm.vz * VOXEL_SIZE,
      role: 'Backcountry Timber Cabin & Campfire',
      kind: 'ranch',
    });
  };

  const structCtx: StructureContext = {
    world,
    seed: effSeed,
    sampleHeight: (vx, vz) => sampleInfiniteTerrainHeightVy(vx, vz, effSeed),
    levelPad: levelFoundationPad,
    registerContainer,
    registerProp,
    registerLoot,
    registerPoi: (poi) => pois.push(poi),
    registerRaiderCamp: (x, y, z, label) => raiderCamps.push({ x, y, z, label }),
    registerSuburbZone: (x, y, z) => suburbZones.push({ x, y, z }),
    registerGhoulCave: (x, y, z) => ghoulCaves.push({ x, y, z }),
  };

  // Helper: Red Desert Uranium Adit + Subterranean Continuity Vault Reactor Shelter!
  const stampUraniumMine = (lm: LandmarkPlacement): void => {
    const mX = lm.vx;
    const mZ = lm.vz;
    const mY = sampleInfiniteTerrainHeightVy(mX, mZ, effSeed) + 1;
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

    pois.push({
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
      if (Math.hypot(centerVx - lm.vx, centerVz - lm.vz) <= lm.radiusVx + 28) {
        placedLandmarks.add(lm.key);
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
      }
    }
  };

  // Organic multi-height procedural tree generator (including Giant 2×2 Old-Growth Ponderosa Pines, Birch, Red Cedar, Blue Spruce!)
  const placeTreeAt = (
    vx: number,
    vz: number,
    gy: number,
    species: 'lodgepole' | 'ponderosa' | 'giant_pine' | 'aspen' | 'cottonwood' | 'birch' | 'cedar' | 'blue_spruce',
  ): void => {
    if (gy <= WATER_LEVEL_VY || gy >= WORLD_VY - 24) return;
    if (isInsideAnyLandmarkClearZone(vx, vz, species === 'giant_pine' ? 5 : 3)) return;
    const baseSurface = world.getBlock(vx, gy, vz);
    if (!world.isNaturalTerrainBlock(baseSurface)) return;

    if (species === 'giant_pine') {
      // Towering 2×2 Old-Growth Ponderosa Pine (24..30 half-voxels = 12m..15m tall!)
      const h = Math.min(WORLD_VY - gy - 4, 22 + Math.floor(hashInt(vx, vz, effSeed + 2099) * 7));
      if (h < 18) return;
      for (let y = 1; y <= h; y++) {
        for (let dx = 0; dx <= 1; dx++) {
          for (let dz = 0; dz <= 1; dz++) {
            world.setBlock(vx + dx, gy + y, vz + dz, BLOCK_IDS.PONDEROSA_LOG, false);
          }
        }
      }
      for (let ly = 8; ly <= h + 2; ly++) {
        const tier = Math.floor((ly - 8) / 4);
        const r = ly >= h ? 1 : Math.max(1, 3 - Math.floor(tier * 0.55));
        for (let dx = -r; dx <= r + 1; dx++) {
          for (let dz = -r; dz <= r + 1; dz++) {
            const dist = Math.hypot(dx - 0.5, dz - 0.5);
            if (dist > r + 0.85) continue;
            if (dx >= 0 && dx <= 1 && dz >= 0 && dz <= 1 && ly <= h) continue;
            if (isInsideAnyLandmarkClearZone(vx + dx, vz + dz, 0)) continue;
            if (world.getBlock(vx + dx, gy + ly, vz + dz) === BLOCK_IDS.AIR) {
              world.setBlock(vx + dx, gy + ly, vz + dz, BLOCK_IDS.PONDEROSA_NEEDLES, false);
            }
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

    const jitterH = Math.floor(hashInt(vx, vz, effSeed + 2011) * 4);
    const h =
      (species === 'ponderosa' || species === 'cedar'
        ? 13
        : species === 'blue_spruce'
          ? 12
          : species === 'lodgepole'
            ? 10
            : species === 'birch' || species === 'aspen'
              ? 9
              : 8) + jitterH;

    for (let y = 1; y <= h; y++) {
      if (world.getBlock(vx, gy + y, vz) === BLOCK_IDS.AIR) {
        world.setBlock(vx, gy + y, vz, logId, false);
      }
    }
    const isConifer =
      species === 'lodgepole' || species === 'ponderosa' || species === 'cedar' || species === 'blue_spruce';
    if (isConifer) {
      for (let ly = 4; ly <= h + 2; ly++) {
        const r = ly < 7 ? 2 : ly < h ? 1 : 0;
        for (let dx = -r; dx <= r; dx++) {
          for (let dz = -r; dz <= r; dz++) {
            if (Math.abs(dx) + Math.abs(dz) > r + 1) continue;
            if (dx === 0 && dz === 0 && ly <= h) continue;
            if (isInsideAnyLandmarkClearZone(vx + dx, vz + dz, 0)) continue;
            if (world.getBlock(vx + dx, gy + ly, vz + dz) === BLOCK_IDS.AIR) {
              world.setBlock(vx + dx, gy + ly, vz + dz, leafId, false);
            }
          }
        }
      }
    } else {
      for (let ly = h - 3; ly <= h + 1; ly++) {
        const r = ly === h + 1 ? 1 : 2;
        for (let dx = -r; dx <= r; dx++) {
          for (let dz = -r; dz <= r; dz++) {
            if (Math.abs(dx) === r && Math.abs(dz) === r) continue;
            if (dx === 0 && dz === 0 && ly <= h) continue;
            if (isInsideAnyLandmarkClearZone(vx + dx, vz + dz, 0)) continue;
            if (world.getBlock(vx + dx, gy + ly, vz + dz) === BLOCK_IDS.AIR) {
              world.setBlock(vx + dx, gy + ly, vz + dz, leafId, false);
            }
          }
        }
      }
    }
  };

  // Bind the infinite on-demand column generator directly to HalfVoxelWorld!
  world.columnGenerator = (cx: number, cz: number) => {
    const startVx = cx * SUBCHUNK_SIZE;
    const startVz = cz * SUBCHUNK_SIZE;

    // 1. Stratified Geology, Rivers & Surface Soils
    for (let lz = 0; lz < SUBCHUNK_SIZE; lz++) {
      const vz = startVz + lz;
      for (let lx = 0; lx < SUBCHUNK_SIZE; lx++) {
        const vx = startVx + lx;
        const gy = sampleInfiniteTerrainHeightVy(vx, vz, seed);
        const biome = getBiomeAt(vx, vz, seed);

        world.setBlock(vx, 0, vz, BLOCK_IDS.WIND_RIVER_GRANITE, false);
        world.setBlock(vx, 1, vz, BLOCK_IDS.WIND_RIVER_GRANITE, false);

        for (let y = 2; y <= gy; y++) {
          let bId: number;
          if (y < gy - 2) {
            if (biome === 'red_badlands') {
              bId = BLOCK_IDS.RED_DESERT_SANDSTONE;
            } else {
              bId = BLOCK_IDS.WIND_RIVER_GRANITE;
            }
            // Occasional subsurface mineral veins
            if (y === gy - 3) {
              const oreRoll = hashInt(vx, vz, seed + y * 97);
              if (oreRoll > 0.985) bId = BLOCK_IDS.HEMATITE_IRON_ORE;
              else if (oreRoll > 0.972) bId = BLOCK_IDS.BITUMINOUS_COAL_SEAM;
            }
          } else if (y < gy) {
            bId = biome === 'red_badlands' ? BLOCK_IDS.RED_DESERT_SAND : BLOCK_IDS.DRY_BENTONITE_CLAY;
          } else {
            // Surface material matched to elevation & biome
            if (gy <= WATER_LEVEL_VY - 1) {
              bId = BLOCK_IDS.CREEK_GRAVEL;
            } else if (gy === WATER_LEVEL_VY && biome === 'river_meadow') {
              bId = BLOCK_IDS.WET_BENTONITE_CLAY;
            } else if (gy >= 23) {
              bId = BLOCK_IDS.SNOW_DRIFT;
            } else if (biome === 'alpine_ridge') {
              bId = gy >= 19 ? BLOCK_IDS.SNOW_DRIFT : BLOCK_IDS.ALPINE_SCREE;
            } else if (biome === 'red_badlands') {
              bId = gy > 16 ? BLOCK_IDS.RED_DESERT_SANDSTONE : BLOCK_IDS.RED_DESERT_SAND;
            } else if (biome === 'conifer_forest') {
              bId = BLOCK_IDS.PINE_DUFF;
            } else if (biome === 'river_meadow') {
              bId = BLOCK_IDS.MEADOW_SOD;
            } else {
              bId = hashInt(vx, vz, seed + 303) > 0.45 ? BLOCK_IDS.HIGH_PLAINS_LOAM : BLOCK_IDS.SANDY_SAGE_SOIL;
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
      }
    }

    // 2. Stamp any procedural Landmarks overlapping this column
    ensureLandmarksNearColumn(cx, cz);

    // 3. Natural Granite Boulders, Dense Multi-Species Forests, Tall Grass & Regrowing Berry Bushes
    for (let lz = 1; lz < SUBCHUNK_SIZE - 1; lz += 3) {
      const vz = startVz + lz;
      for (let lx = 1; lx < SUBCHUNK_SIZE - 1; lx += 3) {
        const vx = startVx + lx;
        if (isInsideAnyLandmarkClearZone(vx, vz)) continue;
        const gy = sampleInfiniteTerrainHeightVy(vx, vz, seed);
        if (gy <= WATER_LEVEL_VY || gy >= 25) continue;
        if (world.getBlock(vx, gy + 1, vz) !== BLOCK_IDS.AIR) continue;

        const biome = getBiomeAt(vx, vz, seed);
        const r = hashInt(vx, vz, seed + 911);

        if (biome === 'conifer_forest' && r > 0.42) {
          if (r > 0.92) placeTreeAt(vx, vz, gy, 'giant_pine');
          else if (r > 0.82) placeTreeAt(vx, vz, gy, 'cedar');
          else if (r > 0.72) placeTreeAt(vx, vz, gy, 'birch');
          else if (r > 0.58) placeTreeAt(vx, vz, gy, 'ponderosa');
          else placeTreeAt(vx, vz, gy, 'lodgepole');
        } else if (biome === 'river_meadow' && r > 0.68) {
          placeTreeAt(vx, vz, gy, r > 0.84 ? 'cottonwood' : r > 0.76 ? 'birch' : 'aspen');
        } else if (biome === 'sage_plains' && r > 0.85) {
          placeTreeAt(vx, vz, gy, r > 0.94 ? 'giant_pine' : r > 0.9 ? 'aspen' : 'lodgepole');
        } else if (biome === 'alpine_ridge' && gy < 20 && r > 0.7) {
          placeTreeAt(vx, vz, gy, r > 0.82 ? 'blue_spruce' : 'lodgepole');
        } else if ((biome === 'alpine_ridge' || biome === 'red_badlands') && r < 0.05) {
          const rock = biome === 'red_badlands' ? BLOCK_IDS.RED_DESERT_SANDSTONE : BLOCK_IDS.WIND_RIVER_GRANITE;
          world.setBlock(vx, gy + 1, vz, rock, false);
          world.setBlock(vx + 1, gy + 1, vz, rock, false);
          world.setBlock(vx, gy + 2, vz, rock, false);
        }
      }
    }

    // Ground flora, pickupable rocks/branches, huckleberries, cow patties & psilocybin mushrooms!
    for (let lz = 0; lz < SUBCHUNK_SIZE; lz += 2) {
      const vz = startVz + lz;
      for (let lx = 0; lx < SUBCHUNK_SIZE; lx += 2) {
        const vx = startVx + lx;
        if (isInsideAnyLandmarkClearZone(vx, vz)) continue;
        const gy = sampleInfiniteTerrainHeightVy(vx, vz, effSeed);
        if (gy <= WATER_LEVEL_VY || gy >= 22) continue;
        if (!world.isNaturalTerrainBlock(world.getBlock(vx, gy, vz))) continue;
        if (world.getBlock(vx, gy + 1, vz) !== BLOCK_IDS.AIR) continue;
        const biome = getBiomeAt(vx, vz, effSeed);
        const r = hashInt(vx, vz, effSeed + 1337);
        const pRoll = hashInt(vx, vz, effSeed + 4127);

        if (pRoll > 0.975) {
          world.setBlock(vx, gy + 1, vz, BLOCK_IDS.GROUND_ROCK_NODE, false);
          continue;
        } else if (pRoll > 0.955 && (biome === 'conifer_forest' || biome === 'river_meadow')) {
          world.setBlock(vx, gy + 1, vz, BLOCK_IDS.FALLEN_BRANCH_NODE, false);
          continue;
        }

        if (biome === 'river_meadow') {
          if (r > 0.955) world.setBlock(vx, gy + 1, vz, BLOCK_IDS.HUCKLEBERRY_BUSH_RIPE, false);
          else if (r > 0.91) world.setBlock(vx, gy + 1, vz, BLOCK_IDS.BERRY_BUSH_RIPE, false);
          else if (r > 0.885) world.setBlock(vx, gy + 1, vz, BLOCK_IDS.COW_PATTY, false);
          else if (r > 0.87) world.setBlock(vx, gy + 1, vz, BLOCK_IDS.PSILOCYBIN_MUSHROOM, false);
          else if (r > 0.72) world.setBlock(vx, gy + 1, vz, BLOCK_IDS.BUFFALO_GRASS, false);
          else if (r > 0.67) world.setBlock(vx, gy + 1, vz, BLOCK_IDS.YARROW, false);
        } else if (biome === 'conifer_forest') {
          if (r > 0.945) world.setBlock(vx, gy + 1, vz, BLOCK_IDS.HUCKLEBERRY_BUSH_RIPE, false);
          else if (r > 0.91) world.setBlock(vx, gy + 1, vz, BLOCK_IDS.BERRY_BUSH_RIPE, false);
          else if (r > 0.74) world.setBlock(vx, gy + 1, vz, BLOCK_IDS.BRACKEN_FERN, false);
        } else if (biome === 'sage_plains') {
          if (r > 0.96) world.setBlock(vx, gy + 1, vz, BLOCK_IDS.BERRY_BUSH_RIPE, false);
          else if (r > 0.76) world.setBlock(vx, gy + 1, vz, r > 0.87 ? BLOCK_IDS.BIG_SAGEBRUSH : BLOCK_IDS.BUFFALO_GRASS, false);
          else if (r > 0.72) world.setBlock(vx, gy + 1, vz, BLOCK_IDS.YARROW, false);
        } else if (biome === 'red_badlands' && r > 0.93) {
          world.setBlock(vx, gy + 1, vz, BLOCK_IDS.PRICKLY_PEAR, false);
        }
      }
    }
  };

  // Compute Plane Crash opening clearing right beside the starting Wind River Ranch valley!
  const startRanch = getLandmarksForCell(0, 0)[0];
  const crashVx = startRanch.vx + 10;
  const crashVz = startRanch.vz + 24;
  const spawnCx = Math.floor(crashVx / SUBCHUNK_SIZE);
  const spawnCz = Math.floor(crashVz / SUBCHUNK_SIZE);

  // Pre-stream initial 13×13 chunk window (104m × 104m) immediately around the crash clearing!
  const initRadius = 6;
  for (let dz = -initRadius; dz <= initRadius; dz++) {
    for (let dx = -initRadius; dx <= initRadius; dx++) {
      world.ensureColumn(spawnCx + dx, spawnCz + dz);
    }
  }

  // Stamp the Smoking Plane Crash Site, Skeletons & Crackable Luggage right at the player's opening spawn!
  const crashInfo = stampPlaneCrashSite(structCtx, crashVx, crashVz);

  // Carve a worn dirt trail connecting the Plane Crash clearing north to the Ranch and south toward the Ambulance & Town!
  for (let z = startRanch.vz + 4; z <= 170; z++) {
    const wiggle = Math.round(Math.sin(z * 0.11) * 2.4);
    const tx = startRanch.vx + 8 + wiggle;
    const ty = sampleInfiniteTerrainHeightVy(tx, z, effSeed);
    if (ty > WATER_LEVEL_VY && world.isNaturalTerrainBlock(world.getBlock(tx, ty, z))) {
      world.setBlock(tx, ty, z, BLOCK_IDS.PACKED_RANCH_DIRT, false);
      world.setBlock(tx + 1, ty, z, BLOCK_IDS.PACKED_RANCH_DIRT, false);
      // Clear grass/foliage atop packed trail so zero floating grass occurs
      world.setBlock(tx, ty + 1, z, BLOCK_IDS.AIR, false);
      world.setBlock(tx + 1, ty + 1, z, BLOCK_IDS.AIR, false);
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
  ) => {
    const centerCx = Math.floor(worldX / (SUBCHUNK_SIZE * VOXEL_SIZE));
    const centerCz = Math.floor(worldZ / (SUBCHUNK_SIZE * VOXEL_SIZE));

    let generatedCols = 0;
    outer: for (let r = 0; r <= loadRadiusChunks; r++) {
      for (let dz = -r; dz <= r; dz++) {
        for (let dx = -r; dx <= r; dx++) {
          if (Math.abs(dx) !== r && Math.abs(dz) !== r) continue;
          if (dx * dx + dz * dz > loadRadiusChunks * loadRadiusChunks + 2) continue;
          const cx = centerCx + dx;
          const cz = centerCz + dz;
          if (!world.isColumnGenerated(cx, cz)) {
            world.ensureColumn(cx, cz);
            generatedCols++;
            if (generatedCols >= maxColsPerTick) break outer;
          }
        }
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
