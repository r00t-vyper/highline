/**
 * Highline Basin — "Iron & Ashfall" Phase B: Biomes, Terrain/Ore Strata & Hazard Rules
 *
 * Strictly additive pure simulation module integrating the 6 expanded biomes from
 * `EXPANSION_BIOME_REGISTRY`:
 * - Deterministic continuous world-space biome sampler (zero seam jumps, allocation-free)
 * - Terrain elevation modulation & strata block selector (surface / subsoil / bedrock ore)
 * - Diurnal ambient temperature curve, weather roll, visibility, AI sight, gunshot echo,
 *   dehydration, food spoilage, wood drying, and forage growth multipliers
 * - Hazard evaluator: radiation pockets (wind-drifted Geiger click rate Hz + hazmat/filter check),
 *   toxic runoff pools, boot wetness & infection risk, thin-air stamina drain, dust tracks
 * - Exclusive resource chain lookup per biome
 */

import {
  EXPANSION_BIOME_REGISTRY,
  EXPANSION_BLOCK_REGISTRY,
  ExpansionBiomeDef,
  ExpansionBiomeId,
} from './ironAshfallRegistry';

export const EXPANSION_BIOME_ORDER: readonly ExpansionBiomeId[] = [
  'scorched_timber_burn',
  'alkali_salt_flats',
  'peat_bog_mire',
  'alpine_talus_ridge',
  'ashfall_exclusion_zone',
  'flooded_quarry_flats',
];

export type ExpansionWeatherKind = 'clear' | 'fog' | 'windy' | 'rain' | 'snow' | 'ashfall';

export interface BiomeHazardEval {
  biomeId: ExpansionBiomeId;
  ambientTempC: number;
  effectiveVisibilityM: number;
  aiSightMult: number;
  gunshotEchoMult: number;
  dehydrationMult: number;
  spoilageRateMult: number;
  woodDryingMult: number;
  forageGrowthMult: number;
  radiationMsvH: number;
  geigerClickHz: number;
  inRadPocket: boolean;
  inToxicRunoff: boolean;
  hazmatProtected: boolean;
  netRadDoseMsvPerSec: number;
  filterDrainPctPerSec: number;
  bootWetnessDeltaPerSec: number;
  wetInfectionRiskPerSec: number;
  thinAirStaminaMult: number;
  footstepVisibilityMult: number;
}

export interface HazardGearSnapshot {
  hasHazmatUndersuit: boolean;
  undersuitRadProtection: number; // 0..0.98
  outerRadProtection: number; // 0..0.6
  hasRespirator: boolean;
  filterChargePct: number; // 0..100
  hasWaterproofBoots: boolean;
  hasRainPoncho: boolean;
  potassiumIodideBufferMsv: number;
}

// Fast deterministic integer hash (allocation-free)
function hash2i(x: number, z: number, seed: number): number {
  let h = (Math.imul(x, 374761393) + Math.imul(z, 668265263) + Math.imul(seed, 1442695041)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function smoothstep(t: number): number {
  return t * t * (3 - 2 * t);
}

function valueNoise2d(x: number, z: number, seed: number): number {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = smoothstep(x - ix);
  const fz = smoothstep(z - iz);
  const v00 = hash2i(ix, iz, seed);
  const v10 = hash2i(ix + 1, iz, seed);
  const v01 = hash2i(ix, iz + 1, seed);
  const v11 = hash2i(ix + 1, iz + 1, seed);
  const a = v00 + (v10 - v00) * fx;
  const b = v01 + (v11 - v01) * fx;
  return a + (b - a) * fz;
}

/**
 * Maps any infinite world coordinate `(worldX, worldZ)` in meters deterministically to one
 * of the 6 Iron & Ashfall biomes using multi-octave temperature/moisture/anomaly fields.
 */
export function sampleExpansionBiomeAt(worldX: number, worldZ: number, seed: number): ExpansionBiomeId {
  // Large ~280m biome macro regions
  const scale = 1 / 280;
  const warpX = (valueNoise2d(worldX * scale, worldZ * scale, seed + 11) - 0.5) * 0.45;
  const warpZ = (valueNoise2d(worldX * scale, worldZ * scale, seed + 29) - 0.5) * 0.45;
  const sx = worldX * scale + warpX;
  const sz = worldZ * scale + warpZ;

  const temp = valueNoise2d(sx, sz, seed + 101); // 0 cold .. 1 hot
  const moisture = valueNoise2d(sx, sz, seed + 207); // 0 arid .. 1 wet
  const anomaly = valueNoise2d(sx * 1.45, sz * 1.45, seed + 313); // industrial/rad/burn pockets

  if (anomaly > 0.78) return 'ashfall_exclusion_zone';
  if (anomaly < 0.19 && moisture > 0.45) return 'flooded_quarry_flats';
  if (temp < 0.34) return 'alpine_talus_ridge';
  if (moisture > 0.66) return 'peat_bog_mire';
  if (temp > 0.68 && moisture < 0.42) return 'alkali_salt_flats';
  if (anomaly > 0.58) return 'scorched_timber_burn';
  return moisture < 0.5 ? 'alkali_salt_flats' : 'peat_bog_mire';
}

export function getExpansionBiomeDef(biomeId: ExpansionBiomeId): ExpansionBiomeDef {
  return EXPANSION_BIOME_REGISTRY[biomeId];
}

/**
 * Computes continuous terrain elevation offset (meters) for an expansion biome coordinate.
 */
export function sampleExpansionElevationOffsetM(worldX: number, worldZ: number, seed: number): number {
  const biomeId = sampleExpansionBiomeAt(worldX, worldZ, seed);
  const def = EXPANSION_BIOME_REGISTRY[biomeId];
  const n1 = valueNoise2d(worldX * 0.012, worldZ * 0.012, seed + 503);
  const n2 = valueNoise2d(worldX * 0.04, worldZ * 0.04, seed + 547);
  const ridged = 1 - Math.abs(n1 * 2 - 1);
  const heightShape = n1 * (1 - def.terrain.ridgeFactor) + ridged * def.terrain.ridgeFactor;
  return def.terrain.baseElevationM + (heightShape * 0.78 + n2 * 0.22) * def.terrain.reliefM;
}

/**
 * Selects exact surface/subsoil/ore strata block ID for a given voxel depth below surface.
 */
export function selectExpansionOreStrata(
  biomeId: ExpansionBiomeId,
  depthVoxels: number,
  vx: number,
  vy: number,
  vz: number,
  seed: number,
): string {
  const def = EXPANSION_BIOME_REGISTRY[biomeId];
  if (depthVoxels <= 1) return def.terrain.surfaceBlockId;
  if (depthVoxels <= 4) return def.terrain.subsoilBlockId;

  const roll = hash2i(vx * 3 + vy, vz * 7 - vy, seed + 709);
  if (roll > 0.72) {
    let pickRoll = hash2i(vx + 13, vz + vy * 5, seed + 733);
    for (const [oreKey, weight] of Object.entries(def.oreWeights)) {
      pickRoll -= weight;
      if (pickRoll <= 0) {
        const blkId = `blk_${oreKey}`;
        if (EXPANSION_BLOCK_REGISTRY[blkId]) return blkId;
      }
    }
  }
  return def.terrain.bedrockStrataBlockId;
}

/**
 * Smooth diurnal ambient temperature curve peaking ~15:00 local time and dipping ~04:00.
 */
export function sampleBiomeAmbientTempC(
  biomeId: ExpansionBiomeId,
  timeOfDayHours: number,
  weather: ExpansionWeatherKind,
): number {
  const c = EXPANSION_BIOME_REGISTRY[biomeId].climate;
  const rad = ((timeOfDayHours - 15) / 24) * Math.PI * 2;
  const diurnal = (Math.cos(rad) + 1) * 0.5; // 1 at 15:00, 0 at 03:00
  let temp = c.nightTempC + (c.dayTempC - c.nightTempC) * diurnal;
  if (weather === 'snow') temp -= 6.5;
  else if (weather === 'rain') temp -= 2.5;
  else if (weather === 'fog') temp -= 1.2;
  else if (weather === 'windy') temp -= 2.0;
  else if (weather === 'ashfall') temp += 1.5;
  return Math.round(temp * 10) / 10;
}

/**
 * Deterministic weather state picker respecting biome `weatherWeights`.
 */
export function rollBiomeWeather(biomeId: ExpansionBiomeId, dayCount: number, seed: number): ExpansionWeatherKind {
  const w = EXPANSION_BIOME_REGISTRY[biomeId].climate.weatherWeights;
  const total = w.clear + w.fog + w.windy + w.rain + w.snow + w.ashfall;
  let r = hash2i(dayCount, biomeId.length * 31, seed + 911) * (total || 1);
  const order: ExpansionWeatherKind[] = ['clear', 'fog', 'windy', 'rain', 'snow', 'ashfall'];
  for (const kind of order) {
    r -= w[kind];
    if (r <= 0) return kind;
  }
  return 'clear';
}

/**
 * Computes proximity- and wind-scaled radiation intensity (mSv/h), Geiger click rate (Hz),
 * toxic runoff presence, boot wetness rate, and AI/acoustic modifiers at `(worldX, worldZ)`.
 */
export function evaluateBiomeHazards(
  biomeId: ExpansionBiomeId,
  worldX: number,
  worldZ: number,
  timeOfDayHours: number,
  weather: ExpansionWeatherKind,
  windX: number,
  windZ: number,
  gear: HazardGearSnapshot,
  seed: number,
  baseVisibilityM = 180,
): BiomeHazardEval {
  const def = EXPANSION_BIOME_REGISTRY[biomeId];
  const ambientTempC = sampleBiomeAmbientTempC(biomeId, timeOfDayHours, weather);

  // Wind drifts radiation plumes slightly downwind for dynamic Ashfall pockets
  const driftX = worldX - windX * 3.5;
  const driftZ = worldZ - windZ * 3.5;
  const pocketNoise = valueNoise2d(driftX * 0.028, driftZ * 0.028, seed + 1201);
  const inRadPocket = def.hazards.radPocketChance > 0 && pocketNoise > 1 - def.hazards.radPocketChance * 0.45;
  const pocketBoost = inRadPocket ? (pocketNoise - (1 - def.hazards.radPocketChance * 0.45)) * 14.0 : 0;

  const radiationMsvH = Math.max(0, def.hazards.baselineRadMsvH + pocketBoost * (weather === 'ashfall' ? 1.45 : 1.0));
  const geigerClickHz = radiationMsvH > 0.005 ? Math.min(28, 0.8 + radiationMsvH * 4.2) : 0;

  const toxicNoise = valueNoise2d(worldX * 0.045, worldZ * 0.045, seed + 1307);
  const inToxicRunoff = def.hazards.toxicPoolChance > 0 && toxicNoise > 1 - def.hazards.toxicPoolChance * 0.4;

  // Hazmat undersuit + active filter canister govern Ashfall survival
  const filterActive = gear.hasRespirator && gear.filterChargePct > 0;
  const combinedRadShield = Math.min(
    0.985,
    1 - (1 - (gear.hasHazmatUndersuit ? gear.undersuitRadProtection : 0)) * (1 - gear.outerRadProtection) * (filterActive ? 0.42 : 1.0),
  );
  const hazmatProtected =
    (!def.hazards.requiresHazmatUndersuit || gear.hasHazmatUndersuit) &&
    (!inRadPocket || !def.hazards.requiresHazmatUndersuit || filterActive);

  // Dose rate scaled to per-second mSv (with potassium iodide absorbing excess before HP damage)
  const rawDosePerSec = (radiationMsvH / 3600) * 60; // tuned for real-time game pacing
  const unblockedDose = rawDosePerSec * (1 - combinedRadShield);
  const kiMitigation = gear.potassiumIodideBufferMsv > 0 ? 0.35 : 1.0;
  const netRadDoseMsvPerSec = unblockedDose * kiMitigation;

  const filterDrainPctPerSec =
    gear.hasRespirator && (radiationMsvH > 0.08 || inToxicRunoff || weather === 'ashfall')
      ? 0.08 + radiationMsvH * 0.04 + (inToxicRunoff ? 0.06 : 0)
      : 0;

  const weatherVisMult =
    weather === 'fog' ? 0.48 : weather === 'ashfall' ? 0.52 : weather === 'snow' ? 0.55 : weather === 'rain' ? 0.78 : 1.0;
  const effectiveVisibilityM = Math.max(18, Math.round(baseVisibilityM * def.climate.visibilityMult * weatherVisMult));

  const wetMult = gear.hasRainPoncho ? 0.15 : gear.hasWaterproofBoots ? 0.25 : 1.0;
  const weatherWetBonus = weather === 'rain' ? 0.4 : weather === 'snow' ? 0.18 : -0.1;
  const bootWetnessDeltaPerSec = (def.hazards.bootWetnessRate + weatherWetBonus) * wetMult * 0.04;
  const wetInfectionRiskPerSec =
    (inToxicRunoff ? 0.015 : 0) + (def.hazards.infectionRiskOnWet * (gear.hasWaterproofBoots ? 0.12 : 1.0) * 0.008);

  return {
    biomeId,
    ambientTempC,
    effectiveVisibilityM,
    aiSightMult: def.climate.aiSightMult * weatherVisMult,
    gunshotEchoMult: def.climate.gunshotEchoMult,
    dehydrationMult: def.climate.dehydrationMult * (ambientTempC > 26 ? 1.25 : 1.0),
    spoilageRateMult: def.climate.spoilageRateMult * (ambientTempC <= 2 ? 0.35 : ambientTempC >= 24 ? 1.45 : 1.0),
    woodDryingMult: def.climate.woodDryingMult * (weather === 'rain' || weather === 'fog' ? 0.25 : 1.0),
    forageGrowthMult: def.climate.forageGrowthMult * (weather === 'rain' ? 1.4 : 1.0),
    radiationMsvH: Math.round(radiationMsvH * 1000) / 1000,
    geigerClickHz: Math.round(geigerClickHz * 10) / 10,
    inRadPocket,
    inToxicRunoff,
    hazmatProtected,
    netRadDoseMsvPerSec,
    filterDrainPctPerSec,
    bootWetnessDeltaPerSec,
    wetInfectionRiskPerSec,
    thinAirStaminaMult: def.hazards.thinAirStaminaMult,
    footstepVisibilityMult: def.hazards.footstepVisibilityMult,
  };
}

/**
 * Returns the biome-exclusive crafting/scavenging resource chains for HUD/journal display.
 */
export function getBiomeExclusiveResources(biomeId: ExpansionBiomeId): {
  chains: readonly string[];
  flora: readonly string[];
  oreIds: readonly string[];
} {
  const def = EXPANSION_BIOME_REGISTRY[biomeId];
  return {
    chains: def.exclusiveChains,
    flora: def.flora,
    oreIds: Object.keys(def.oreWeights),
  };
}
