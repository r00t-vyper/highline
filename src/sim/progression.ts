/**
 * Skills, Terraria-Style Equipables, Low-Start Endurance & 8-Phase Moon Cycle
 *
 * - 7 skills improved through play: hunting, zombies, cooking, crafting, woodcutting, endurance, perception.
 * - Low-start Endurance: fresh survivors start sluggish with short sprint & 12s underwater breath,
 *   scaling steadily up to 1.24x run speed, 1.18x jump, 1.35x swim speed, and 36s underwater breath.
 * - Equipables: Field Wristwatch (unlocks clock + moon phase on HUD), Backpacks (12/18/20/24/32 slots),
 *   Armor/Clothing (Flannel, Hemp Tunic, Leather Duster, Kevlar Vest, Plate Carrier, NBC Hazmat Suit),
 *   and Handheld Lights ([L] toggle: Flashlight, Hand Torch, Green Glowstick, Amber Glowstick).
 * - 8-Phase Lunar Cycle: Full Moon (phase 4) boosts infected HP by 1.5x and wolf howls by 2.2x.
 */

export type SkillId =
  | 'hunting'
  | 'zombies'
  | 'cooking'
  | 'crafting'
  | 'woodcutting'
  | 'endurance'
  | 'perception';

export interface SkillProgress {
  level: number; // 0..10
  xp: number;
  nextLevelXp: number;
}

export type SkillsState = Record<SkillId, SkillProgress>;

export const SKILL_META: Record<
  SkillId,
  { label: string; shortLabel: string; description: string; color: string }
> = {
  hunting: {
    label: 'Hunting & Tracking',
    shortLabel: 'HUNT',
    description: 'More venison, hides, and cleaner vitals hits on Highline game.',
    color: '#d99a4a',
  },
  zombies: {
    label: 'Infected Combat',
    shortLabel: 'CMBT',
    description: 'Higher melee/firearm damage & faster reload against infected and raiders.',
    color: '#d65c4a',
  },
  cooking: {
    label: 'Field Cooking',
    shortLabel: 'COOK',
    description: 'Higher calorie, warmth, and healing restoration from cooked meals & brews.',
    color: '#e28848',
  },
  crafting: {
    label: 'Frontier Crafting',
    shortLabel: 'CRFT',
    description: 'Bonus ammo yield, sturdier traps, and faster bench assembly.',
    color: '#c4a870',
  },
  woodcutting: {
    label: 'Woodcutting & Milling',
    shortLabel: 'WOOD',
    description: 'Faster axe chopping and handsaw milling with bonus timber & lumber.',
    color: '#7da868',
  },
  endurance: {
    label: 'Endurance & Lungs',
    shortLabel: 'ENDR',
    description: 'Increases run speed, jump height, swim speed, stamina, and underwater breathhold.',
    color: '#5fa4cc',
  },
  perception: {
    label: 'Perception & Focus',
    shortLabel: 'PERC',
    description: 'Tighter weapon recoil control, steadier sway, and sharper frontier awareness.',
    color: '#a97cd8',
  },
};

export type BackpackTierId =
  | 'pockets'
  | 'daypack'
  | 'hemp_rucksack'
  | 'tactical_pack'
  | 'alpine_pack';

export interface BackpackTierDef {
  id: BackpackTierId;
  name: string;
  slots: number;
  carryBonusKg: number;
  summary: string;
}

export const BACKPACK_TIERS: Record<BackpackTierId, BackpackTierDef> = {
  pockets: {
    id: 'pockets',
    name: 'Jacket Pockets',
    slots: 12,
    carryBonusKg: 0,
    summary: '12 grid slots — basic plane-crash coat pockets.',
  },
  daypack: {
    id: 'daypack',
    name: 'Canvas Trail Daypack',
    slots: 18,
    carryBonusKg: 8,
    summary: '18 grid slots — waxed Highline canvas hiking pack.',
  },
  hemp_rucksack: {
    id: 'hemp_rucksack',
    name: 'Woven Hemp Rucksack',
    slots: 20,
    carryBonusKg: 11,
    summary: '20 grid slots — hand-stitched heavy hemp cloth pack.',
  },
  tactical_pack: {
    id: 'tactical_pack',
    name: 'Guard Tactical Pack',
    slots: 24,
    carryBonusKg: 16,
    summary: '24 grid slots — olive drab modular field assault pack.',
  },
  alpine_pack: {
    id: 'alpine_pack',
    name: 'Expedition Alpine Pack',
    slots: 32,
    carryBonusKg: 24,
    summary: '32 grid slots — high-capacity Alpine ridge frame pack from vaults.',
  },
};

export type ArmorTierId =
  | 'none'
  | 'flannel'
  | 'hemp_tunic'
  | 'leather_duster'
  | 'kevlar_vest'
  | 'plate_carrier'
  | 'hazmat_suit';

export interface ArmorTierDef {
  id: ArmorTierId;
  name: string;
  damageReduction: number; // 0..0.68
  radProtection: number; // 0..0.95
  cloBonus: number;
  summary: string;
}

export const ARMOR_TIERS: Record<ArmorTierId, ArmorTierDef> = {
  none: {
    id: 'none',
    name: 'Torn Flight Shirt',
    damageReduction: 0,
    radProtection: 0,
    cloBonus: 0,
    summary: 'Minimal protection after the bush-plane crash.',
  },
  flannel: {
    id: 'flannel',
    name: 'Heavy Wool Flannel',
    damageReduction: 0.08,
    radProtection: 0.04,
    cloBonus: 0.45,
    summary: 'Warm ranch wool; slight scratch resistance.',
  },
  hemp_tunic: {
    id: 'hemp_tunic',
    name: 'Woven Hemp Field Tunic',
    damageReduction: 0.16,
    radProtection: 0.08,
    cloBonus: 0.65,
    summary: 'Tough multi-ply hemp cloth coat crafted at Carpentry.',
  },
  leather_duster: {
    id: 'leather_duster',
    name: 'Highline Saddle Duster',
    damageReduction: 0.28,
    radProtection: 0.12,
    cloBonus: 0.95,
    summary: 'Thick oiled leather blocks bites, wind chill, and brush.',
  },
  kevlar_vest: {
    id: 'kevlar_vest',
    name: 'County Sheriff Kevlar Vest',
    damageReduction: 0.44,
    radProtection: 0.15,
    cloBonus: 0.55,
    summary: 'Ballistic vest protecting thorax & abdomen from raiders.',
  },
  plate_carrier: {
    id: 'plate_carrier',
    name: 'Vault Ceramic Plate Carrier',
    damageReduction: 0.62,
    radProtection: 0.25,
    cloBonus: 0.75,
    summary: 'High-grade military armor salvaged from doomsday bunkers.',
  },
  hazmat_suit: {
    id: 'hazmat_suit',
    name: 'NBC Lead-Lined Hazmat Suit',
    damageReduction: 0.34,
    radProtection: 0.94,
    cloBonus: 0.85,
    summary: 'Blocks 94% of Continuity Vault reactor & ghoul radiation.',
  },
};

export type HandheldLightId =
  | 'none'
  | 'flashlight'
  | 'hand_torch'
  | 'glowstick_green'
  | 'glowstick_amber';

export interface HandheldLightDef {
  id: HandheldLightId;
  name: string;
  colorHex: number;
  intensity: number;
  distance: number;
  warmthC: number;
  ignitesCrops: boolean;
}

export const HANDHELD_LIGHTS: Record<HandheldLightId, HandheldLightDef> = {
  none: {
    id: 'none',
    name: 'No Light Equipped',
    colorHex: 0xffffff,
    intensity: 0,
    distance: 0,
    warmthC: 0,
    ignitesCrops: false,
  },
  flashlight: {
    id: 'flashlight',
    name: 'Field Flashlight',
    colorHex: 0xfff5dc,
    intensity: 2.8,
    distance: 22,
    warmthC: 0,
    ignitesCrops: false,
  },
  hand_torch: {
    id: 'hand_torch',
    name: 'Pitch Pine Hand Torch',
    colorHex: 0xffa64a,
    intensity: 2.35,
    distance: 14,
    warmthC: 3.2,
    ignitesCrops: true,
  },
  glowstick_green: {
    id: 'glowstick_green',
    name: 'Chem-Light Glowstick (Green)',
    colorHex: 0x6dff8c,
    intensity: 1.75,
    distance: 10.5,
    warmthC: 0,
    ignitesCrops: false,
  },
  glowstick_amber: {
    id: 'glowstick_amber',
    name: 'Chem-Light Glowstick (Amber)',
    colorHex: 0xffc65c,
    intensity: 1.8,
    distance: 11,
    warmthC: 0,
    ignitesCrops: false,
  },
};

export interface EquipablesState {
  watchEquipped: boolean;
  backpackTier: BackpackTierId;
  armorTier: ArmorTierId;
  activeLight: HandheldLightId;
  ownedLights: HandheldLightId[];
  lightOn: boolean;
}

export function createInitialSkills(): SkillsState {
  const mk = (): SkillProgress => ({ level: 0, xp: 0, nextLevelXp: 100 });
  return {
    hunting: mk(),
    zombies: mk(),
    cooking: mk(),
    crafting: mk(),
    woodcutting: mk(),
    endurance: mk(),
    perception: mk(),
  };
}

export function createInitialEquipables(): EquipablesState {
  return {
    watchEquipped: false,
    backpackTier: 'pockets',
    armorTier: 'none',
    activeLight: 'none',
    ownedLights: [],
    lightOn: false,
  };
}

export function addSkillXp(
  skills: SkillsState,
  skillId: SkillId,
  amount: number,
): { leveledUp: boolean; newLevel: number; skillLabel: string } {
  const entry = skills[skillId];
  if (amount <= 0 || entry.level >= 10) {
    return { leveledUp: false, newLevel: entry.level, skillLabel: SKILL_META[skillId].label };
  }
  entry.xp += amount;
  let leveledUp = false;
  while (entry.xp >= entry.nextLevelXp && entry.level < 10) {
    entry.xp -= entry.nextLevelXp;
    entry.level += 1;
    entry.nextLevelXp = Math.round(100 * Math.pow(1.38, entry.level));
    leveledUp = true;
  }
  if (entry.level >= 10) entry.xp = entry.nextLevelXp;
  return { leveledUp, newLevel: entry.level, skillLabel: SKILL_META[skillId].label };
}

export interface EnduranceModifiers {
  runSpeedMult: number; // starts low 0.82 -> scales to 1.24
  jumpMult: number; // starts 0.90 -> scales to 1.18
  swimSpeedMult: number; // starts 0.80 -> scales to 1.35
  sprintDrainMult: number; // starts 1.32 -> drops to 0.62
  maxBreathSec: number; // starts 12s -> scales to 36s
}

export function getEnduranceModifiers(enduranceLevel: number): EnduranceModifiers {
  const lv = Math.max(0, Math.min(10, enduranceLevel));
  const t = lv / 10;
  return {
    runSpeedMult: 0.82 + t * 0.42,
    jumpMult: 0.9 + t * 0.28,
    swimSpeedMult: 0.8 + t * 0.55,
    sprintDrainMult: 1.32 - t * 0.7,
    maxBreathSec: 12 + t * 24,
  };
}

export interface PerceptionModifiers {
  recoilMult: number; // lower = better recoil control
  swayMult: number; // lower = steadier aim
  lootHighlightRadius: number;
}

export function getPerceptionModifiers(
  perceptionLevel: number,
  permanentPsilocybinBonus = 0,
  psilocybinActive = false,
): PerceptionModifiers {
  const eff = Math.min(14, Math.max(0, perceptionLevel) + permanentPsilocybinBonus + (psilocybinActive ? 2.5 : 0));
  return {
    recoilMult: Math.max(0.55, 1.0 - eff * 0.03),
    swayMult: Math.max(0.45, 1.0 - eff * 0.036),
    lootHighlightRadius: 8 + eff * 1.4,
  };
}

export interface MoonPhaseInfo {
  phaseIndex: number; // 0..7 (4 = Full Moon)
  name: string;
  shortIcon: string;
  illumination: number; // 0.08..1.0
  zombieHpMult: number; // 1.0 normally, 1.5 on Full Moon!
  wolfHowlMult: number; // 1.0 normally, 2.2 on Full Moon!
  isFullMoon: boolean;
}

const MOON_PHASES: ReadonlyArray<Omit<MoonPhaseInfo, 'phaseIndex' | 'isFullMoon'>> = [
  { name: 'New Moon', shortIcon: 'NM', illumination: 0.08, zombieHpMult: 1.0, wolfHowlMult: 1.1 },
  { name: 'Waxing Crescent', shortIcon: 'WC', illumination: 0.25, zombieHpMult: 1.0, wolfHowlMult: 1.0 },
  { name: 'First Quarter', shortIcon: 'FQ', illumination: 0.48, zombieHpMult: 1.05, wolfHowlMult: 1.15 },
  { name: 'Waxing Gibbous', shortIcon: 'WG', illumination: 0.76, zombieHpMult: 1.15, wolfHowlMult: 1.35 },
  { name: 'Full Moon', shortIcon: 'FM', illumination: 1.0, zombieHpMult: 1.5, wolfHowlMult: 2.2 },
  { name: 'Waning Gibbous', shortIcon: 'NG', illumination: 0.72, zombieHpMult: 1.12, wolfHowlMult: 1.3 },
  { name: 'Last Quarter', shortIcon: 'LQ', illumination: 0.45, zombieHpMult: 1.05, wolfHowlMult: 1.1 },
  { name: 'Waning Crescent', shortIcon: 'NC', illumination: 0.22, zombieHpMult: 1.0, wolfHowlMult: 1.0 },
];

export function getMoonPhase(dayCount: number): MoonPhaseInfo {
  const safeDay = Math.max(0, Math.floor(dayCount));
  const phaseIndex = ((safeDay % 8) + 8) % 8;
  const base = MOON_PHASES[phaseIndex];
  return {
    phaseIndex,
    ...base,
    isFullMoon: phaseIndex === 4,
  };
}

export function cycleOwnedLight(eq: EquipablesState): HandheldLightId {
  if (eq.ownedLights.length === 0) {
    eq.activeLight = 'none';
    eq.lightOn = false;
    return 'none';
  }
  if (!eq.lightOn) {
    if (eq.activeLight === 'none' || !eq.ownedLights.includes(eq.activeLight)) {
      eq.activeLight = eq.ownedLights[0];
    }
    eq.lightOn = true;
    return eq.activeLight;
  }
  const idx = eq.ownedLights.indexOf(eq.activeLight);
  if (idx < eq.ownedLights.length - 1) {
    eq.activeLight = eq.ownedLights[idx + 1];
    eq.lightOn = true;
    return eq.activeLight;
  }
  eq.lightOn = false;
  return 'none';
}

export function grantOwnedLight(eq: EquipablesState, lightId: HandheldLightId): void {
  if (lightId === 'none') return;
  if (!eq.ownedLights.includes(lightId)) {
    eq.ownedLights.push(lightId);
  }
  if (eq.activeLight === 'none') {
    eq.activeLight = lightId;
  }
}
