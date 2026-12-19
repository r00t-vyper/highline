/**
 * Highline Basin — "Iron & Ashfall" Phase F: Melee Weapon Expansion, Window-Slat Thrust & Edge Wear
 *
 * Strictly additive pure simulation module integrating every melee weapon in
 * `EXPANSION_ITEM_REGISTRY`:
 * - Distinct reach, swing arc, stamina cost, wound profile (`blunt`/`slash`/`pierce`),
 *   acoustic signature (dB), durability, and tool utility
 * - Heavy power swings (hold attack): stun/cripple/armor-break chance + louder grunt + stamina cost
 * - Thrust/poke attacks through 0.5m window barricade slats (spears & pitchforks!)
 * - Lunge blocking (`blocksLungers`) against leaping infected and wolves
 * - Edge sharpness wear (dull blades drop damage/skinning speed and burn extra stamina
 *   until sharpened via Limestone or Whetstone)
 */

import {
  EXPANSION_BLOCK_REGISTRY,
  EXPANSION_ITEM_REGISTRY,
  ExpansionMeleeStats,
  WoundProfile,
} from './ironAshfallRegistry';
import { getEdgePerformanceMults } from './survivalLoops';

export interface MeleeAttackInput {
  itemId: string;
  heavyPowerSwing: boolean;
  edgeSharpness01: number; // 0..1
  durabilityPct: number; // 0..100
  targetDistanceM: number;
  throughWindowSlatBlockId?: string;
  targetIsLunging?: boolean;
  roll01?: number;
}

export interface MeleeAttackOutcome {
  connected: boolean;
  blockedByWindow: boolean;
  lungeStopped: boolean;
  damage: number;
  woundProfile: WoundProfile;
  staminaCost: number;
  noiseDb: number;
  bleedChance: number;
  crippleChance: number;
  armorBreakPct: number;
  maxTargets: number;
  durabilityWear: number;
  edgeWear: number;
  reason?: string;
}

export function getExpansionMeleeStats(itemId: string): ExpansionMeleeStats | null {
  return EXPANSION_ITEM_REGISTRY[itemId]?.meleeStats ?? null;
}

export function canThrustThroughWindowSlat(itemId: string, blockId: string): boolean {
  const m = getExpansionMeleeStats(itemId);
  const b = EXPANSION_BLOCK_REGISTRY[blockId];
  if (!m || !b) return false;
  return Boolean(m.windowSlatThrust && b.isWindowSlit);
}

/**
 * Resolves a single light or heavy melee swing (including window-slat thrusting,
 * edge sharpness scaling, power-swing stagger/cripple, and lunge blocking).
 */
export function resolveMeleeAttack(input: MeleeAttackInput): MeleeAttackOutcome {
  const stats = getExpansionMeleeStats(input.itemId);
  if (!stats) {
    return {
      connected: false,
      blockedByWindow: false,
      lungeStopped: false,
      damage: 0,
      woundProfile: 'blunt',
      staminaCost: 0,
      noiseDb: 0,
      bleedChance: 0,
      crippleChance: 0,
      armorBreakPct: 0,
      maxTargets: 0,
      durabilityWear: 0,
      edgeWear: 0,
      reason: 'Item is not a melee weapon',
    };
  }

  const edge = getEdgePerformanceMults(input.edgeSharpness01);
  const condMult = input.durabilityPct <= 0 ? 0.45 : 0.72 + (Math.min(100, input.durabilityPct) / 100) * 0.28;
  const staminaCost = Math.round(
    (input.heavyPowerSwing ? stats.heavyStamina : stats.lightStamina) *
      (stats.woundProfile === 'slash' || stats.woundProfile === 'pierce' ? edge.staminaMult : 1.0) *
      10,
  ) / 10;

  // Heavy grunt raises acoustic signature noticeably
  const noiseDb = stats.noiseDb + (input.heavyPowerSwing ? 14 : 0);

  if (input.throughWindowSlatBlockId) {
    const slatOk = canThrustThroughWindowSlat(input.itemId, input.throughWindowSlatBlockId);
    if (!slatOk) {
      return {
        connected: false,
        blockedByWindow: true,
        lungeStopped: false,
        damage: 0,
        woundProfile: stats.woundProfile,
        staminaCost,
        noiseDb: noiseDb + 8, // clanging weapon off wood/brick slats
        bleedChance: 0,
        crippleChance: 0,
        armorBreakPct: 0,
        maxTargets: 0,
        durabilityWear: 1.5,
        edgeWear: 0.02,
        reason: 'Only polearms and spears can thrust through 0.5m window slats',
      };
    }
  }

  const reachOk = input.targetDistanceM <= stats.reachM;
  if (!reachOk) {
    return {
      connected: false,
      blockedByWindow: false,
      lungeStopped: false,
      damage: 0,
      woundProfile: stats.woundProfile,
      staminaCost,
      noiseDb,
      bleedChance: 0,
      crippleChance: 0,
      armorBreakPct: 0,
      maxTargets: stats.maxTargets ?? 1,
      durabilityWear: 0.1,
      edgeWear: 0,
      reason: 'Target out of melee reach',
    };
  }

  const rawBase = input.heavyPowerSwing ? stats.heavyDamage : stats.lightDamage;
  const edgeDmgMult = stats.woundProfile === 'blunt' ? 1.0 : edge.damageMult;
  const damage = Math.round(rawBase * edgeDmgMult * condMult * 10) / 10;

  const bleedChance =
    stats.woundProfile === 'slash'
      ? input.heavyPowerSwing ? 0.72 : 0.42
      : stats.woundProfile === 'pierce'
        ? input.heavyPowerSwing ? 0.65 : 0.35
        : input.heavyPowerSwing ? 0.18 : 0.06;

  const crippleChance = Math.min(
    0.92,
    (stats.crippleChance ?? 0.08) * (input.heavyPowerSwing ? 1.85 : 0.65),
  );
  const armorBreakPct = Math.min(
    0.8,
    (stats.armorBreakPct ?? 0.05) * (input.heavyPowerSwing ? 1.75 : 0.7),
  );
  const lungeStopped = Boolean(input.targetIsLunging && stats.blocksLungers);

  return {
    connected: true,
    blockedByWindow: false,
    lungeStopped,
    damage,
    woundProfile: stats.woundProfile,
    staminaCost,
    noiseDb,
    bleedChance,
    crippleChance,
    armorBreakPct,
    maxTargets: input.heavyPowerSwing ? Math.max(1, stats.maxTargets ?? 1) : stats.maxTargets ?? 1,
    durabilityWear: input.heavyPowerSwing ? 2.4 : 1.0,
    edgeWear: stats.woundProfile === 'blunt' ? 0 : input.heavyPowerSwing ? 0.035 : 0.015,
  };
}

/**
 * Computes effective field skinning speed & bonus meat yield using blade sharpness & weapon class.
 */
export function getSkinningBonuses(itemId: string, edgeSharpness01: number): {
  isBlade: boolean;
  speedMult: number;
  bonusMeatYield: number;
} {
  const stats = getExpansionMeleeStats(itemId);
  if (!stats || stats.toolClass !== 'knife') {
    return { isBlade: false, speedMult: 0, bonusMeatYield: 0 };
  }
  const edge = getEdgePerformanceMults(edgeSharpness01);
  return {
    isBlade: true,
    speedMult: Math.round((stats.skinningSpeedMult ?? 1.0) * edge.skinningSpeedMult * 100) / 100,
    bonusMeatYield: stats.skinningYieldBonus ?? 0,
  };
}
