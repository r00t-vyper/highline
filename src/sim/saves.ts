/**
 * Separate Character Save/Load and World Save/Load Persistence
 *
 * - Players can save & load Character Profiles (skills, equipables, inventory, biometrics,
 *   unlocked weapons, ammo reserves, resource pouch) independently from World Saves
 *   (seed, biome, climate/weather, dayCount, timeOfDay, placed/broken block deltas,
 *   discovered map cells/POIs, quest progress).
 */

import { CharacterBiometrics } from './character';
import { ResourcePouch } from './crafting';
import { createInitialEquippedGear, EquippedGearLoadout } from './gearRegistry';
import { InventoryState } from './inventory';
import { EquipablesState, SkillsState } from './progression';
import { BiomeId, WeatherPreset } from './worldGen';
import type { ExpansionSaveState } from './ironAshfallRegistry';

export const CHARACTER_SAVES_KEY = 'highline_character_saves_v2';
export const WORLD_SAVES_KEY = 'highline_world_saves_v2';

export interface SavedCharacterProfile {
  id: string;
  name: string;
  savedAtIso: string;
  bio: CharacterBiometrics;
  skills: SkillsState;
  equipables: EquipablesState;
  equippedGear?: EquippedGearLoadout;
  outfitHex?: number;
  inventory: InventoryState;
  pouch: ResourcePouch;
  ownedWeaponCodes: string[];
  ammoReserves: Record<string, number>;
  psilocybinPermanentBonus: number;
  expansion?: ExpansionSaveState;
}

export interface WorldVoxelDelta {
  vx: number;
  vy: number;
  vz: number;
  blockId: number;
}

export interface SavedWorldSlot {
  id: string;
  name: string;
  savedAtIso: string;
  seed: number;
  startingBiome: BiomeId;
  weatherPreset: WeatherPreset;
  dayCount: number;
  timeOfDay: number;
  playerX: number;
  playerY: number;
  playerZ: number;
  playerYaw: number;
  discoveredChunks: string[];
  discoveredPoiIds: string[];
  completedQuestIds: string[];
  activeQuestIds: string[];
  voxelDeltas: WorldVoxelDelta[];
  expansion?: ExpansionSaveState;
}

function readJsonList<T>(key: string): T[] {
  try {
    if (typeof localStorage === 'undefined') return [];
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

function writeJsonList<T>(key: string, items: T[]): boolean {
  try {
    if (typeof localStorage === 'undefined') return false;
    localStorage.setItem(key, JSON.stringify(items));
    return true;
  } catch {
    return false;
  }
}

export function loadCharacterProfiles(): SavedCharacterProfile[] {
  const list = readJsonList<SavedCharacterProfile>(CHARACTER_SAVES_KEY);
  for (const p of list) {
    if (p.pouch) {
      if (p.pouch.sticks === undefined) p.pouch.sticks = 6;
      if (p.pouch.thatch === undefined) p.pouch.thatch = 4;
      if (p.pouch.flint === undefined) p.pouch.flint = 2;
      if (p.pouch.fat === undefined) p.pouch.fat = 0;
      if (p.pouch.bone === undefined) p.pouch.bone = 0;
      if (p.pouch.seasonedWood === undefined) p.pouch.seasonedWood = 2;
    }
    if (!p.equippedGear) {
      p.equippedGear = createInitialEquippedGear();
    }
  }
  return list;
}

export function saveCharacterProfile(profile: SavedCharacterProfile): SavedCharacterProfile[] {
  const list = loadCharacterProfiles().filter((p) => p.id !== profile.id);
  const next = [profile, ...list].slice(0, 12);
  writeJsonList(CHARACTER_SAVES_KEY, next);
  return next;
}

export function deleteCharacterProfile(id: string): SavedCharacterProfile[] {
  const next = loadCharacterProfiles().filter((p) => p.id !== id);
  writeJsonList(CHARACTER_SAVES_KEY, next);
  return next;
}

export function loadWorldSlots(): SavedWorldSlot[] {
  return readJsonList<SavedWorldSlot>(WORLD_SAVES_KEY);
}

export function saveWorldSlot(slot: SavedWorldSlot): SavedWorldSlot[] {
  const list = loadWorldSlots().filter((w) => w.id !== slot.id);
  const capped: SavedWorldSlot = {
    ...slot,
    // Cap deltas to keep localStorage fast & reliable
    voxelDeltas: slot.voxelDeltas.slice(-4000),
  };
  const next = [capped, ...list].slice(0, 10);
  writeJsonList(WORLD_SAVES_KEY, next);
  return next;
}

export function deleteWorldSlot(id: string): SavedWorldSlot[] {
  const next = loadWorldSlots().filter((w) => w.id !== id);
  writeJsonList(WORLD_SAVES_KEY, next);
  return next;
}
