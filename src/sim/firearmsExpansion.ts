/**
 * Highline Basin — "Iron & Ashfall" Phase G:
 * Firearms, Ammo Variants, Attachments, Suppressor Wear, Jamming/Cleaning & Brass Recovery
 *
 * Strictly additive pure simulation module backed by `EXPANSION_ITEM_REGISTRY`:
 * - Tracks per-weapon chambered round, mag ammo variant, condition %, wetness %,
 *   attached mods (suppressor shots remaining, optics, lights, grip, ext mag, comp), and jam state
 * - Computes effective acoustic loudness (dB), muzzle velocity, recoil kick, ADS sway,
 *   armor penetration class (0..6), bleed multiplier, door-breach mult, and flare ignition
 * - Handles realistic failure-to-feed/extract jamming (`.357 Wheel Revolver` never jams!),
 *   tap-rack jam clearing, Gun Cleaning Kit maintenance, and physical brass casing recovery
 */

import {
  EXPANSION_ITEM_REGISTRY,
  ExpansionAmmoStats,
  ExpansionFirearmStats,
} from './ironAshfallRegistry';

export interface FirearmAttachmentState {
  itemId: string;
  shotsRemaining?: number; // e.g., 18 for Oil-Can Suppressor, 180 for Machined Suppressor
}

export interface FirearmInstanceState {
  itemId: string;
  ammoItemId: string;
  magRounds: number;
  chamberedRound: boolean;
  conditionPct: number; // 0..100
  wetnessPct: number; // 0..100
  jammed: boolean;
  attachments: FirearmAttachmentState[];
  totalBrassEjected: number;
}

export interface EffectiveFirearmStats {
  caliber: ExpansionFirearmStats['caliber'];
  maxMagCapacity: number;
  effectiveLoudnessDb: number;
  muzzleVelocityMs: number;
  effectiveDamageMult: number;
  effectiveRecoilKick: number;
  effectiveAdsSway: number;
  armorPenClass: number;
  bleedMult: number;
  doorBreachMult: number;
  ignitesFire: boolean;
  magnification: number;
  hasActiveLight: boolean;
  jamChance: number;
}

export interface FirearmShotOutcome {
  fired: boolean;
  jammedOnCycle: boolean;
  clickedEmpty: boolean;
  loudnessDb: number;
  muzzleVelocityMs: number;
  damageMult: number;
  armorPenClass: number;
  bleedMult: number;
  doorBreachMult: number;
  ignitesFire: boolean;
  brassEjectedItemId: string | null;
  suppressorBroke: boolean;
  heavySmokeCloud: boolean;
  reason?: string;
}

export function createFirearmState(itemId: string, loadedFull = true): FirearmInstanceState | null {
  const def = EXPANSION_ITEM_REGISTRY[itemId];
  const f = def?.firearmStats;
  if (!f) return null;
  return {
    itemId,
    ammoItemId: f.supportedAmmoIds[0],
    magRounds: loadedFull ? f.magCapacity : 0,
    chamberedRound: loadedFull,
    conditionPct: 100,
    wetnessPct: 0,
    jammed: false,
    attachments: [],
    totalBrassEjected: 0,
  };
}

export function attachFirearmMod(
  state: FirearmInstanceState,
  attachmentItemId: string,
): { ok: boolean; reason?: string } {
  const f = EXPANSION_ITEM_REGISTRY[state.itemId]?.firearmStats;
  const att = EXPANSION_ITEM_REGISTRY[attachmentItemId]?.attachmentStats;
  if (!f || !att) return { ok: false, reason: 'Invalid weapon or attachment' };
  if (!f.supportedAttachmentIds.includes(attachmentItemId)) {
    return { ok: false, reason: 'Attachment incompatible with this firearm' };
  }
  // Replace any existing mod in the same slot cleanly
  state.attachments = state.attachments.filter((existing) => {
    const es = EXPANSION_ITEM_REGISTRY[existing.itemId]?.attachmentStats;
    return es?.slot !== att.slot;
  });
  state.attachments.push({
    itemId: attachmentItemId,
    shotsRemaining: att.durabilityShots,
  });
  return { ok: true };
}

export function loadAmmoVariant(
  state: FirearmInstanceState,
  ammoItemId: string,
  availableRounds: number,
): { ok: boolean; loaded: number; reason?: string } {
  const f = EXPANSION_ITEM_REGISTRY[state.itemId]?.firearmStats;
  const a = EXPANSION_ITEM_REGISTRY[ammoItemId]?.ammoStats;
  if (!f || !a) return { ok: false, loaded: 0, reason: 'Invalid weapon or ammo' };
  if (!f.supportedAmmoIds.includes(ammoItemId)) {
    return { ok: false, loaded: 0, reason: 'Ammo caliber/variant incompatible' };
  }
  const eff = getEffectiveFirearmStats(state);
  if (state.ammoItemId !== ammoItemId && availableRounds > 0) {
    state.ammoItemId = ammoItemId;
    state.magRounds = Math.min(eff.maxMagCapacity, availableRounds);
    state.chamberedRound = state.magRounds > 0;
    return { ok: true, loaded: state.magRounds };
  }
  const need = Math.max(0, eff.maxMagCapacity - state.magRounds);
  const loaded = Math.min(need, Math.max(0, availableRounds));
  if (loaded > 0 || state.magRounds === 0) {
    state.ammoItemId = ammoItemId;
    state.magRounds += loaded;
    if (!state.chamberedRound && state.magRounds > 0) {
      state.chamberedRound = true;
    }
  }
  return { ok: true, loaded };
}

export function getEffectiveFirearmStats(state: FirearmInstanceState): EffectiveFirearmStats {
  const f = EXPANSION_ITEM_REGISTRY[state.itemId]?.firearmStats;
  const a: ExpansionAmmoStats | undefined = EXPANSION_ITEM_REGISTRY[state.ammoItemId]?.ammoStats;
  if (!f) {
    return {
      caliber: '9mm',
      maxMagCapacity: 1,
      effectiveLoudnessDb: 120,
      muzzleVelocityMs: 300,
      effectiveDamageMult: 1,
      effectiveRecoilKick: 1,
      effectiveAdsSway: 1,
      armorPenClass: 0,
      bleedMult: 1,
      doorBreachMult: 1,
      ignitesFire: false,
      magnification: 1,
      hasActiveLight: false,
      jamChance: 0,
    };
  }

  let noiseMult = a?.noiseMult ?? 1.0;
  let recoilMult = 1.0;
  let swayMult = 1.0;
  let magBonus = 0;
  let magnification = 1.0;
  let hasActiveLight = false;

  for (const inst of state.attachments) {
    const mod = EXPANSION_ITEM_REGISTRY[inst.itemId]?.attachmentStats;
    if (!mod) continue;
    const active = inst.shotsRemaining === undefined || inst.shotsRemaining > 0;
    if (!active) continue;
    if (mod.noiseMult !== undefined) noiseMult *= mod.noiseMult;
    if (mod.recoilMult !== undefined) recoilMult *= mod.recoilMult;
    if (mod.swayMult !== undefined) swayMult *= mod.swayMult;
    if (mod.magBonusRounds !== undefined) magBonus += mod.magBonusRounds;
    if (mod.magnification !== undefined && mod.magnification > magnification) magnification = mod.magnification;
    if (mod.slot === 'light') hasActiveLight = true;
  }

  // dB scales logarithmically in real acoustics; approximate tactile game scale cleanly
  const effectiveLoudnessDb = Math.max(48, Math.round(f.loudnessDb * Math.max(0.32, Math.min(1.25, noiseMult))));
  const dirtFactor = (100 - Math.max(0, Math.min(100, state.conditionPct))) / 100;
  const wetFactor = Math.max(0, Math.min(100, state.wetnessPct)) / 100;
  const jamChance = f.neverJams
    ? 0
    : Math.min(0.65, f.baseJamChance + dirtFactor * 0.24 + wetFactor * 0.14);

  return {
    caliber: f.caliber,
    maxMagCapacity: f.magCapacity + magBonus,
    effectiveLoudnessDb,
    muzzleVelocityMs: Math.round(f.muzzleVelocityMs * (a?.velocityMult ?? 1.0)),
    effectiveDamageMult: a?.damageMult ?? 1.0,
    effectiveRecoilKick: Math.round(f.recoilKick * recoilMult * 100) / 100,
    effectiveAdsSway: Math.round(f.adsSway * swayMult * 100) / 100,
    armorPenClass: a?.armorPenClass ?? 0,
    bleedMult: a?.bleedMult ?? 1.0,
    doorBreachMult: a?.doorBreachMult ?? 1.0,
    ignitesFire: Boolean(a?.ignitesFire),
    magnification,
    hasActiveLight,
    jamChance: Math.round(jamChance * 1000) / 1000,
  };
}

/**
 * Fires one round, checking jam state, chambered round, suppressor durability wear,
 * weapon fouling/condition degradation, and physical brass casing ejection.
 */
export function fireExpansionWeapon(state: FirearmInstanceState, roll01 = 0.5): FirearmShotOutcome {
  const f = EXPANSION_ITEM_REGISTRY[state.itemId]?.firearmStats;
  if (!f) {
    return {
      fired: false, jammedOnCycle: false, clickedEmpty: true, loudnessDb: 0, muzzleVelocityMs: 0,
      damageMult: 0, armorPenClass: 0, bleedMult: 0, doorBreachMult: 1, ignitesFire: false,
      brassEjectedItemId: null, suppressorBroke: false, heavySmokeCloud: false, reason: 'Invalid firearm',
    };
  }
  if (state.jammed) {
    return {
      fired: false, jammedOnCycle: false, clickedEmpty: false, loudnessDb: 28, muzzleVelocityMs: 0,
      damageMult: 0, armorPenClass: 0, bleedMult: 0, doorBreachMult: 1, ignitesFire: false,
      brassEjectedItemId: null, suppressorBroke: false, heavySmokeCloud: false,
      reason: 'Weapon jammed — tap-rack to clear!',
    };
  }
  if (!state.chamberedRound || state.magRounds <= 0) {
    return {
      fired: false, jammedOnCycle: false, clickedEmpty: true, loudnessDb: 26, muzzleVelocityMs: 0,
      damageMult: 0, armorPenClass: 0, bleedMult: 0, doorBreachMult: 1, ignitesFire: false,
      brassEjectedItemId: null, suppressorBroke: false, heavySmokeCloud: false,
      reason: 'Click — empty chamber',
    };
  }

  const eff = getEffectiveFirearmStats(state);
  // Consume round & degrade condition slightly (black powder fouls faster)
  state.magRounds = Math.max(0, state.magRounds - 1);
  state.chamberedRound = state.magRounds > 0;
  const wear = f.smokeCloudHeavy ? 2.4 : f.caliber === '22lr' ? 0.45 : 0.9;
  state.conditionPct = Math.max(0, Math.round((state.conditionPct - wear) * 10) / 10);

  let suppressorBroke = false;
  for (let i = state.attachments.length - 1; i >= 0; i--) {
    const att = state.attachments[i];
    if (att.shotsRemaining !== undefined) {
      att.shotsRemaining = Math.max(0, att.shotsRemaining - 1);
      if (att.shotsRemaining <= 0) {
        suppressorBroke = true;
        state.attachments.splice(i, 1);
      }
    }
  }

  const jammedOnCycle = !f.neverJams && roll01 < eff.jamChance;
  if (jammedOnCycle) state.jammed = true;

  let brassEjectedItemId: string | null = null;
  if (f.ejectsBrassItemId && !jammedOnCycle) {
    brassEjectedItemId = f.ejectsBrassItemId;
    state.totalBrassEjected += 1;
  }

  return {
    fired: true,
    jammedOnCycle,
    clickedEmpty: false,
    loudnessDb: eff.effectiveLoudnessDb,
    muzzleVelocityMs: eff.muzzleVelocityMs,
    damageMult: eff.effectiveDamageMult,
    armorPenClass: eff.armorPenClass,
    bleedMult: eff.bleedMult,
    doorBreachMult: eff.doorBreachMult,
    ignitesFire: eff.ignitesFire,
    brassEjectedItemId,
    suppressorBroke,
    heavySmokeCloud: Boolean(f.smokeCloudHeavy),
  };
}

/** Quick tactile tap-rack keybind clears a jammed casing/round. */
export function clearWeaponJam(state: FirearmInstanceState): { cleared: boolean; lostRound: boolean } {
  if (!state.jammed) return { cleared: false, lostRound: false };
  state.jammed = false;
  const lostRound = state.magRounds > 0;
  if (lostRound) {
    state.magRounds = Math.max(0, state.magRounds - 1);
    state.chamberedRound = state.magRounds > 0;
  }
  return { cleared: true, lostRound };
}

/** Gun Cleaning Kit maintenance (Oil + Rag): dries wetness, clears jams, restores condition. */
export function cleanWeaponWithKit(state: FirearmInstanceState): { ok: boolean; newConditionPct: number } {
  state.jammed = false;
  state.wetnessPct = 0;
  state.conditionPct = Math.min(100, Math.round((state.conditionPct + 40) * 10) / 10);
  return { ok: true, newConditionPct: state.conditionPct };
}

export function auditFirearmsExpansion(): { ok: boolean; firearmCount: number; issues: string[] } {
  const issues: string[] = [];
  let firearmCount = 0;
  for (const [id, def] of Object.entries(EXPANSION_ITEM_REGISTRY)) {
    if (!def.firearmStats) continue;
    firearmCount++;
    const st = createFirearmState(id, true);
    if (!st) {
      issues.push(`Failed to create state for firearm ${id}`);
      continue;
    }
    const eff = getEffectiveFirearmStats(st);
    if (eff.effectiveLoudnessDb <= 0 || eff.muzzleVelocityMs <= 0) {
      issues.push(`Invalid acoustic/ballistic stats for ${id}`);
    }
    if (def.firearmStats.supportedAmmoIds.length === 0) {
      issues.push(`Firearm ${id} has zero supported ammo variants`);
    }
  }
  return { ok: issues.length === 0, firearmCount, issues };
}
