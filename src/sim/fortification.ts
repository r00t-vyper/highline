/**
 * Highline Basin — "Iron & Ashfall" Phase C: Multi-Tier Fortification, Traps & Utility Stations
 *
 * Pure simulation module (throttled to 0.5–2.0s ticks in engine loops, allocation-free):
 * - In-place structural upgrades (Frame/Scaffold -> Tier 0 -> Tier 1 -> Tier 2 -> Tier 3)
 * - Acoustic dampening across walls (`acousticLossDb` sums for indoor crafting & gunfire)
 * - Tactical trap evaluation (Punji cripples sprinters into crawlers, Barbed Wire,
 *   Broken Glass Sill, Tin Can Tripwire 82 dB alarm)
 * - Diagonal Log Doorframe Brace (2x adjacent 1×1×4 door breach resistance)
 * - Utility Station simulation: Rain Collection Barrels, Lit-Only Cast-Iron Wood Stoves +
 *   Brick Chimney smoke, Drying/Smoking Racks, Salting Casks, Composter, Power Network
 *   (Battery Bank -> Junction Box -> Floodlight Pole), and Concealed Loose Dirt Caches
 */

import {
  EXPANSION_BLOCK_REGISTRY,
  ExpansionBlockDef,
  ToolClass,
} from './ironAshfallRegistry';

export interface BlockUpgradeOption {
  fromBlockId: string;
  toBlockId: string;
  name: string;
  tier: number;
  requiredToolClass: ToolClass;
  cost: ReadonlyArray<{ itemId: string; count: number }>;
}

/**
 * Returns every valid in-place upgrade block originating from `currentBlockId`.
 */
export function getNextUpgradeOptions(currentBlockId: string): BlockUpgradeOption[] {
  const out: BlockUpgradeOption[] = [];
  for (const def of Object.values(EXPANSION_BLOCK_REGISTRY)) {
    if (def.upgradeFromId === currentBlockId && def.upgradeCost && def.upgradeCost.length > 0) {
      out.push({
        fromBlockId: currentBlockId,
        toBlockId: def.id,
        name: def.name,
        tier: def.tier,
        requiredToolClass: def.requiredToolClass,
        cost: def.upgradeCost,
      });
    }
  }
  return out;
}

export function canUpgradeBlock(
  currentBlockId: string,
  targetBlockId: string,
  inventoryCounts: Record<string, number>,
  equippedToolClass: ToolClass,
): { ok: boolean; reason?: string } {
  const target = EXPANSION_BLOCK_REGISTRY[targetBlockId];
  if (!target) return { ok: false, reason: 'Unknown target block' };
  if (target.upgradeFromId !== currentBlockId) {
    return { ok: false, reason: `${target.name} cannot upgrade directly from ${currentBlockId}` };
  }
  if (
    target.requiredToolClass !== 'hand' &&
    equippedToolClass !== target.requiredToolClass &&
    equippedToolClass !== 'hammer'
  ) {
    return { ok: false, reason: `Requires ${target.requiredToolClass} or hammer` };
  }
  for (const c of target.upgradeCost ?? []) {
    if ((inventoryCounts[c.itemId] ?? 0) < c.count) {
      return { ok: false, reason: `Missing ${c.count}× ${c.itemId}` };
    }
  }
  return { ok: true };
}

/**
 * Computes total dB acoustic dampening across a list of intervening 0.5m wall blocks
 * (e.g., Composite Insulated Wall = 28 dB loss, Welded Steel = 32 dB loss).
 */
export function computeWallAcousticLossDb(wallBlockIds: readonly string[]): number {
  let loss = 0;
  for (let i = 0; i < wallBlockIds.length; i++) {
    const def = EXPANSION_BLOCK_REGISTRY[wallBlockIds[i]];
    if (def) loss += def.acousticLossDb;
  }
  return loss;
}

export function computeMutedLoudnessDb(baseLoudnessDb: number, interveningWallIds: readonly string[]): number {
  return Math.max(0, baseLoudnessDb - computeWallAcousticLossDb(interveningWallIds));
}

/**
 * Returns breach HP multiplier for a 1×1×4 door based on adjacent bracing blocks
 * (Diagonal Log Doorframe Brace doubles adjacent door breach resistance!).
 */
export function computeAdjacentDoorBraceMult(adjacentBlockIds: readonly string[]): number {
  let mult = 1.0;
  for (let i = 0; i < adjacentBlockIds.length; i++) {
    const def = EXPANSION_BLOCK_REGISTRY[adjacentBlockIds[i]];
    if (def?.doorBraceMultiplier && def.doorBraceMultiplier > mult) {
      mult = def.doorBraceMultiplier;
    }
  }
  return mult;
}

export interface TrapTriggerResult {
  triggered: boolean;
  damageHp: number;
  applyBleed: boolean;
  crippledToCrawler: boolean;
  alarmDb: number;
  shouldDisarmTripwire: boolean;
  slowMult: number;
  message: string;
}

/**
 * Evaluates entity stepping across a tactical trap/alarm block (`blk_punji_spikes`,
 * `blk_barbed_wire_coil`, `blk_broken_glass_sill`, `blk_tin_can_tripwire`).
 */
export function evaluateTrapTrigger(
  trapBlockId: string,
  entitySpeedMs: number,
  roll01: number,
): TrapTriggerResult {
  const def = EXPANSION_BLOCK_REGISTRY[trapBlockId];
  if (!def || !def.isTrap) {
    return {
      triggered: false,
      damageHp: 0,
      applyBleed: false,
      crippledToCrawler: false,
      alarmDb: 0,
      shouldDisarmTripwire: false,
      slowMult: 1.0,
      message: '',
    };
  }

  const isTripwire = trapBlockId === 'blk_tin_can_tripwire';
  const applyBleed = (def.trapBleedChance ?? 0) > roll01;
  const crippledToCrawler =
    (def.trapCrippleChance ?? 0) > roll01 * 0.9 && (entitySpeedMs > 2.2 || trapBlockId === 'blk_punji_spikes');
  const alarmDb = def.trapAlarmDb ?? 0;
  const damageHp =
    trapBlockId === 'blk_punji_spikes'
      ? 24
      : trapBlockId === 'blk_barbed_wire_coil'
        ? 14
        : trapBlockId === 'blk_broken_glass_sill'
          ? 10
          : 0;
  const slowMult =
    trapBlockId === 'blk_barbed_wire_coil' ? 0.42 : trapBlockId === 'blk_punji_spikes' ? 0.55 : 1.0;

  const message = isTripwire
    ? 'CLATTER! Tin can tripwire triggered — alert sent nearby!'
    : crippledToCrawler
      ? `${def.name} crippled the target into a crawler!`
      : `${def.name} inflicted laceration damage.`;

  return {
    triggered: true,
    damageHp,
    applyBleed,
    crippledToCrawler,
    alarmDb,
    shouldDisarmTripwire: isTripwire,
    slowMult,
    message,
  };
}

export interface StoveState {
  x: number;
  y: number;
  z: number;
  lit: boolean;
  fuelMin: number;
  hasChimneyAbove: boolean;
}

export interface RainBarrelState {
  x: number;
  y: number;
  z: number;
  fillPct: number; // 0..100
  hasGutterFeed: boolean;
  boiled: boolean;
}

export interface DryingRackJob {
  x: number;
  y: number;
  z: number;
  inputItemId: string;
  outputItemId: string;
  progressPct: number; // 0..100
}

export interface StationTickResult {
  smokeEmitters: Array<{ x: number; y: number; z: number; intensity: number }>;
  completedRackJobs: Array<{ x: number; y: number; z: number; outputItemId: string }>;
  warmthZones: Array<{ x: number; y: number; z: number; bonusC: number; radiusM: number }>;
}

/**
 * Throttled utility station updater (call every 0.5–2.0 seconds).
 * Crucially emits chimney smoke ONLY while a stove/forge is actively lit with fuel > 0.
 */
export function stepUtilityStations(
  dtSec: number,
  rainIntensity: number,
  biomeWoodDryingMult: number,
  stoves: StoveState[],
  barrels: RainBarrelState[],
  dryingJobs: DryingRackJob[],
): StationTickResult {
  const smokeEmitters: StationTickResult['smokeEmitters'] = [];
  const warmthZones: StationTickResult['warmthZones'] = [];
  const completedRackJobs: StationTickResult['completedRackJobs'] = [];

  for (let i = 0; i < stoves.length; i++) {
    const s = stoves[i];
    if (!s.lit || s.fuelMin <= 0) {
      s.lit = false;
      s.fuelMin = 0;
      continue;
    }
    s.fuelMin = Math.max(0, s.fuelMin - dtSec / 60);
    if (s.fuelMin <= 0) {
      s.lit = false;
      continue;
    }
    warmthZones.push({ x: s.x, y: s.y, z: s.z, bonusC: 14.0, radiusM: 5.5 });
    // Emit smoke ONLY while lit — routed through brick chimney if connected above!
    smokeEmitters.push({
      x: s.x,
      y: s.hasChimneyAbove ? s.y + 3.0 : s.y + 0.8,
      z: s.z,
      intensity: Math.min(1, 0.45 + (s.fuelMin / 30) * 0.4),
    });
  }

  for (let i = 0; i < barrels.length; i++) {
    const b = barrels[i];
    if (rainIntensity > 0.05 && b.fillPct < 100) {
      const feedMult = b.hasGutterFeed ? 2.4 : 1.0;
      b.fillPct = Math.min(100, b.fillPct + rainIntensity * feedMult * dtSec * 0.85);
      b.boiled = false; // fresh rainwater requires boiling before safe drinking
    }
  }

  for (let i = dryingJobs.length - 1; i >= 0; i--) {
    const j = dryingJobs[i];
    // Speed up drying when placed near an actively lit stove
    let heatBoost = 1.0;
    for (let k = 0; k < warmthZones.length; k++) {
      const wz = warmthZones[k];
      const dx = j.x - wz.x;
      const dy = j.y - wz.y;
      const dz = j.z - wz.z;
      if (dx * dx + dy * dy + dz * dz <= wz.radiusM * wz.radiusM) {
        heatBoost = 2.6;
        break;
      }
    }
    const rainPenalty = rainIntensity > 0.35 && heatBoost === 1.0 ? 0.15 : 1.0;
    j.progressPct = Math.min(100, j.progressPct + dtSec * 1.15 * biomeWoodDryingMult * heatBoost * rainPenalty);
    if (j.progressPct >= 100) {
      completedRackJobs.push({ x: j.x, y: j.y, z: j.z, outputItemId: j.outputItemId });
      dryingJobs.splice(i, 1);
    }
  }

  return { smokeEmitters, completedRackJobs, warmthZones };
}

/**
 * Evaluates simple base electrical grid power delivery:
 * Battery Bank charge feeds Junction Boxes which energize connected Floodlight Poles.
 */
export function stepBasePowerNetwork(
  dtSec: number,
  batteryChargePct: number,
  junctionConnected: boolean,
  activeFloodlights: number,
): { nextChargePct: number; lightsPowered: boolean } {
  if (!junctionConnected || activeFloodlights <= 0) {
    return { nextChargePct: batteryChargePct, lightsPowered: false };
  }
  const drain = activeFloodlights * 0.055 * dtSec;
  const nextChargePct = Math.max(0, batteryChargePct - drain);
  return { nextChargePct, lightsPowered: nextChargePct > 0.5 };
}

/**
 * Loose dirt cache excavation: digging with a shovel yields intact buried stash loot.
 */
export function excavateConcealedCache(toolClass: ToolClass): {
  ok: boolean;
  intactCrate: boolean;
  message: string;
} {
  if (toolClass === 'shovel') {
    return { ok: true, intactCrate: true, message: 'Excavated buried stash cleanly with shovel!' };
  }
  return {
    ok: true,
    intactCrate: false,
    message: 'Dug out cache roughly by hand — some contents were damaged.',
  };
}

export function getExpansionBlockDef(blockId: string): ExpansionBlockDef | undefined {
  return EXPANSION_BLOCK_REGISTRY[blockId];
}
