/**
 * Highline Basin — "Iron & Ashfall" Phase E: Layered Armor, Ballistic Class 1–6 & Wetness/Noise
 *
 * Strictly additive pure simulation module consuming `EXPANSION_ITEM_REGISTRY` armor definitions:
 * - Aggregates multi-layer loadout (undersuit + clothing + outer_armor + helmet + facewear +
 *   gloves + boots + rig + backpack)
 * - Dynamic per-piece condition %, wetness %, warmth (Clo), noise (dB), weight, rad/infection
 *   protection, FOV narrowing, filter drain, storage slots, and stomp damage bonus
 * - Real Armor Class 1–6 penetration vs blunt-trauma hit resolution per body zone
 *   (`head`, `thorax`, `abdomen`, `arms`, `legs`)
 * - Rain Poncho / waterproof layer drying & wetness shelter rules
 */

import {
  BodyZoneId,
  EXPANSION_ITEM_REGISTRY,
} from './ironAshfallRegistry';

export type ArmorLayerKey =
  | 'undersuit'
  | 'clothing'
  | 'outer_armor'
  | 'helmet'
  | 'facewear'
  | 'gloves'
  | 'boots'
  | 'rig'
  | 'backpack';

export interface ArmorSlotState {
  itemId: string;
  conditionPct: number; // 0..100
  wetnessPct: number; // 0..100
  filterChargePct?: number; // 0..100 for Dual-Filter Respirator
}

export type LayeredArmorLoadout = Partial<Record<ArmorLayerKey, ArmorSlotState | null>>;

export interface AggregatedArmorStats {
  totalWeightKg: number;
  totalCloWarmth: number;
  totalNoisePenaltyDb: number;
  combinedRadProtection: number; // 0..0.985
  combinedInfectionResist: number; // 0..0.95
  stealthSightMult: number;
  staminaDrainMult: number;
  bonusStorageSlots: number;
  fovNarrowDeg: number;
  stompDamageBonus: number;
  hasHazmatUndersuit: boolean;
  undersuitRadProtection: number;
  hasWaterproofBoots: boolean;
  hasRainPoncho: boolean;
  hasRespirator: boolean;
  filterChargePct: number;
  maxArmorClassByZone: Record<BodyZoneId, number>;
}

const ALL_ZONES: readonly BodyZoneId[] = ['head', 'thorax', 'abdomen', 'arms', 'legs'];
const LAYER_KEYS: readonly ArmorLayerKey[] = [
  'undersuit',
  'clothing',
  'outer_armor',
  'helmet',
  'facewear',
  'gloves',
  'boots',
  'rig',
  'backpack',
];

/**
 * Aggregates every equipped armor/clothing/pack layer into live survival & tactical modifiers.
 */
export function aggregateLayeredArmorStats(loadout: LayeredArmorLoadout): AggregatedArmorStats {
  let totalWeightKg = 0;
  let totalCloWarmth = 0;
  let totalNoisePenaltyDb = 0;
  let radPass = 1.0;
  let infPass = 1.0;
  let stealthSightMult = 1.0;
  let staminaDrainMult = 1.0;
  let bonusStorageSlots = 0;
  let fovNarrowDeg = 0;
  let stompDamageBonus = 0;
  let hasHazmatUndersuit = false;
  let undersuitRadProtection = 0;
  let hasWaterproofBoots = false;
  let hasRainPoncho = false;
  let hasRespirator = false;
  let filterChargePct = 0;

  const maxArmorClassByZone: Record<BodyZoneId, number> = {
    head: 0,
    thorax: 0,
    abdomen: 0,
    arms: 0,
    legs: 0,
  };

  for (let i = 0; i < LAYER_KEYS.length; i++) {
    const key = LAYER_KEYS[i];
    const slot = loadout[key];
    if (!slot) continue;
    const def = EXPANSION_ITEM_REGISTRY[slot.itemId];
    const a = def?.armorStats;
    if (!def || !a) continue;

    const condMult = 0.35 + Math.max(0, Math.min(100, slot.conditionPct)) * 0.0065;
    const wetPenalty = a.waterproof ? 0 : Math.max(0, Math.min(100, slot.wetnessPct)) * 0.0055;

    totalWeightKg += def.weightKg;
    totalCloWarmth += a.cloWarmth * Math.max(0.25, 1 - wetPenalty);
    totalNoisePenaltyDb += a.noisePenaltyDb;
    stealthSightMult *= a.stealthSightMult;
    if (a.staminaDrainMult) staminaDrainMult *= a.staminaDrainMult;
    if (a.storageSlots) bonusStorageSlots += a.storageSlots;
    if (a.fovNarrowDeg && a.fovNarrowDeg > fovNarrowDeg) fovNarrowDeg = a.fovNarrowDeg;
    if (a.stompDamageBonus) stompDamageBonus += a.stompDamageBonus;

    radPass *= 1 - a.radProtection * condMult;
    infPass *= 1 - a.infectionResist * condMult;

    if (key === 'undersuit' && a.radProtection >= 0.8) {
      hasHazmatUndersuit = true;
      undersuitRadProtection = a.radProtection * condMult;
    }
    if (key === 'boots' && a.waterproof) hasWaterproofBoots = true;
    if (slot.itemId === 'item_rain_poncho') hasRainPoncho = true;
    if (a.requiresFilter) {
      hasRespirator = true;
      filterChargePct = Math.max(0, Math.min(100, slot.filterChargePct ?? 0));
    }

    const effClass = a.armorClass > 0 ? Math.max(1, Math.round(a.armorClass * condMult)) : 0;
    for (const z of a.zoneCoverage) {
      if (effClass > maxArmorClassByZone[z]) maxArmorClassByZone[z] = effClass;
    }
  }

  return {
    totalWeightKg: Math.round(totalWeightKg * 100) / 100,
    totalCloWarmth: Math.round(totalCloWarmth * 100) / 100,
    totalNoisePenaltyDb: Math.round(totalNoisePenaltyDb * 10) / 10,
    combinedRadProtection: Math.min(0.985, Math.round((1 - radPass) * 1000) / 1000),
    combinedInfectionResist: Math.min(0.95, Math.round((1 - infPass) * 1000) / 1000),
    stealthSightMult: Math.round(Math.max(0.45, stealthSightMult) * 100) / 100,
    staminaDrainMult: Math.round(Math.max(0.85, staminaDrainMult) * 100) / 100,
    bonusStorageSlots,
    fovNarrowDeg,
    stompDamageBonus,
    hasHazmatUndersuit,
    undersuitRadProtection,
    hasWaterproofBoots,
    hasRainPoncho,
    hasRespirator,
    filterChargePct,
    maxArmorClassByZone,
  };
}

export interface LayeredHitResult {
  zone: BodyZoneId;
  penetrated: boolean;
  stoppedByLayer: ArmorLayerKey | null;
  finalHpDamage: number;
  bluntTraumaDamage: number;
  bleedChance: number;
  armorConditionLost: Record<string, number>;
}

/**
 * Resolves ballistic or melee puncture impact against all armor layers covering `zone`.
 * - Compares projectile `penClass` (0..6) against effective layer Armor Class scaled by condition.
 * - Stopped shots still transfer realistic blunt trauma (bruising/knockback) and degrade plates.
 */
export function resolveLayeredArmorHit(
  loadout: LayeredArmorLoadout,
  zone: BodyZoneId,
  rawDamage: number,
  penClass: number,
  isBallistic: boolean,
  isPiercingOrSlash = true,
): LayeredHitResult {
  const armorConditionLost: Record<string, number> = {};
  const checkOrder: ArmorLayerKey[] =
    zone === 'head'
      ? ['helmet', 'facewear', 'clothing', 'undersuit']
      : zone === 'legs'
        ? ['boots', 'clothing', 'undersuit']
        : ['outer_armor', 'rig', 'clothing', 'undersuit'];

  let remDmg = Math.max(0, rawDamage);
  let bluntAccum = 0;
  let stoppedByLayer: ArmorLayerKey | null = null;
  let penetrated = true;

  for (let i = 0; i < checkOrder.length; i++) {
    const key = checkOrder[i];
    const slot = loadout[key];
    if (!slot || slot.conditionPct <= 0) continue;
    const def = EXPANSION_ITEM_REGISTRY[slot.itemId];
    const a = def?.armorStats;
    if (!a || !a.zoneCoverage.includes(zone)) continue;

    const condMult = 0.35 + (slot.conditionPct / 100) * 0.65;
    const effClass = a.armorClass * condMult;

    if (isBallistic && effClass >= penClass + 0.5 && a.armorClass > 0) {
      // Plate/vest STOPPED the projectile!
      stoppedByLayer = key;
      penetrated = false;
      const wear = Math.max(3, (penClass + 1) * 4.2);
      slot.conditionPct = Math.max(0, Math.round((slot.conditionPct - wear) * 10) / 10);
      armorConditionLost[key] = wear;
      bluntAccum += remDmg * (1 - a.bluntMitigation) * 0.42;
      remDmg = 0;
      break;
    }

    // Partial mitigation (over-match or melee slash/blunt)
    const resist = isPiercingOrSlash ? a.punctureResist * condMult : a.bluntMitigation * condMult;
    const absorbed = remDmg * Math.min(0.85, resist);
    remDmg = Math.max(0, remDmg - absorbed);
    const wear = Math.max(1, (absorbed / Math.max(1, rawDamage)) * 6.5);
    slot.conditionPct = Math.max(0, Math.round((slot.conditionPct - wear) * 10) / 10);
    armorConditionLost[key] = wear;
    if (isBallistic) bluntAccum += absorbed * 0.14;
  }

  const finalHpDamage = Math.round((remDmg + bluntAccum) * 10) / 10;
  const bleedChance = penetrated
    ? isPiercingOrSlash
      ? Math.min(0.95, 0.25 + (remDmg / 45) * 0.6)
      : 0.1
    : 0.04;

  return {
    zone,
    penetrated,
    stoppedByLayer,
    finalHpDamage,
    bluntTraumaDamage: Math.round(bluntAccum * 10) / 10,
    bleedChance,
    armorConditionLost,
  };
}

/**
 * Throttled wetness & drying update across worn armor layers.
 * A worn Rain Poncho shields inner clothing & outer rigs from rain buildup.
 */
export function stepArmorWetness(
  loadout: LayeredArmorLoadout,
  dtSec: number,
  rainIntensity: number,
  nearLitHeat: boolean,
  ambientTempC: number,
): void {
  const hasPoncho = loadout.clothing?.itemId === 'item_rain_poncho';
  for (const key of LAYER_KEYS) {
    const slot = loadout[key];
    if (!slot) continue;
    const def = EXPANSION_ITEM_REGISTRY[slot.itemId];
    const a = def?.armorStats;
    if (!a) continue;

    if (a.waterproof) {
      slot.wetnessPct = Math.max(0, slot.wetnessPct - dtSec * 1.4);
      continue;
    }

    const shieldedByPoncho = hasPoncho && (key === 'outer_armor' || key === 'undersuit' || key === 'rig');
    if (rainIntensity > 0.05 && !shieldedByPoncho) {
      slot.wetnessPct = Math.min(100, slot.wetnessPct + rainIntensity * dtSec * 2.2);
    } else {
      const dryRate = nearLitHeat ? 3.8 : ambientTempC >= 18 ? 0.85 : 0.25;
      slot.wetnessPct = Math.max(0, slot.wetnessPct - dryRate * dtSec);
    }
  }
}

/**
 * Repairs an armor piece using matching core material yield (`item_tanned_leather`,
 * `item_ceramic_shard`, `item_kevlar_weave`, `item_scrap_steel`, `item_iron_ingot`).
 */
export function repairArmorPiece(
  slot: ArmorSlotState,
  repairItemId: string,
): { ok: boolean; newConditionPct: number; reason?: string } {
  const def = EXPANSION_ITEM_REGISTRY[slot.itemId];
  if (!def?.armorStats) return { ok: false, newConditionPct: slot.conditionPct, reason: 'Not armor' };
  const restore =
    repairItemId === 'item_ceramic_shard'
      ? 45
      : repairItemId === 'item_iron_ingot' || repairItemId === 'item_kevlar_weave'
        ? 40
        : repairItemId === 'item_tanned_leather' || repairItemId === 'item_scrap_steel'
          ? 32
          : repairItemId === 'item_dirty_rags' || repairItemId === 'item_rubber_sheet'
            ? 24
            : 0;
  if (restore <= 0) {
    return { ok: false, newConditionPct: slot.conditionPct, reason: 'Incompatible repair material' };
  }
  slot.conditionPct = Math.min(100, Math.round((slot.conditionPct + restore) * 10) / 10);
  return { ok: true, newConditionPct: slot.conditionPct };
}

export function getCoveredArmorZones(): readonly BodyZoneId[] {
  return ALL_ZONES;
}
