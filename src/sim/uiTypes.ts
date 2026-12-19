/**
 * Shared UI Snapshot, Settings, Hotbar, Loot, Map & Dialogue Types
 * Keeps React UI components and the Three.js GameEngine cleanly decoupled with zero circular imports.
 */

import { CharacterBiometrics } from './character';
import { WorkstationKind, ResourcePouch } from './crafting';
import { AggregatedGearStats, EquippedGearLoadout } from './gearRegistry';
import { InventorySlotItem } from './inventory';
import { FrontierQuest } from './npcs';
import { EquipablesState, MoonPhaseInfo, SkillsState } from './progression';
import { BiomeId, WeatherPreset, WorldPoiMetadata } from './worldGen';
import { MeleeWeaponId, ScopeType } from './catalog';
import type { ControllerSettings, InputDeviceMode } from '../engine/controllerInput';

export type { ControllerSettings, InputDeviceMode };

export interface ChatLogEntry {
  id: number;
  kind: 'world' | 'chat';
  sender?: string;
  text: string;
  timestampMs: number;
}

export type GameMode = 'title' | 'playing' | 'paused' | 'dead';
export type PlayMode = 'survival' | 'creative';
export type DifficultyMode = 'scavenger' | 'frontier' | 'hardcore';

export type GraphicsPreset = 'low' | 'medium' | 'high' | 'ultra';

export interface LoadingProgress {
  stage: string;
  detail: string;
  progress: number; // 0..100
  done: boolean;
}

export interface PerfStats {
  fps: number;
  frameMs: number;
  drawCalls: number;
  triangles: number;
  chunkRebuilds: number;
  dirtyChunks: number;
  loadedChunks: number;
  activeLights: number;
  preset: GraphicsPreset;
  pingMs?: number;
}

export interface GameSettings {
  fov: number; // 65..105
  renderDistanceChunks: number; // 4..10 active LOD0 chunks (LOD rings radiate beyond!)
  graphicsPreset: GraphicsPreset;
  mouseSensitivity: number; // 0.35..2.4
  masterVolume: number; // 0..1
  shadowsEnabled: boolean;
  normalDofEnabled: boolean;
  fullscreen: boolean;
  hudScale: number; // 0.8..1.25
  hudOpacity: number; // 0.35..1.0
  autoHideVitals: boolean;
  showWorldMessages?: boolean; // Show automated world/combat feed in left-side chat box
  controllerSettings?: ControllerSettings;
}

export const DEFAULT_GAME_SETTINGS: GameSettings = {
  fov: 76,
  renderDistanceChunks: 6,
  graphicsPreset: 'high',
  mouseSensitivity: 1.0,
  masterVolume: 0.88,
  shadowsEnabled: true,
  normalDofEnabled: true,
  fullscreen: false,
  hudScale: 1.0,
  hudOpacity: 0.92,
  autoHideVitals: true,
  showWorldMessages: true,
};

export interface HotbarWheelItem {
  id: string;
  label: string;
  shortLabel: string;
  kind: 'empty_hand' | 'melee' | 'weapon' | 'block' | 'medkit';
  weaponCode?: string;
  meleeId?: MeleeWeaponId;
  blockId?: number;
  wytexTileId?: number;
  count?: number;
  durability?: number;
  maxDurability?: number;
  accentColor: string;
}

export interface OpenLootTarget {
  targetId: string;
  kind: 'container' | 'corpse';
  title: string;
  subtitle: string;
  slots: Array<InventorySlotItem | null>;
}

export interface MapPoiEntry {
  id: string;
  name: string;
  role: string;
  kind: WorldPoiMetadata['kind'];
  x: number;
  z: number;
  discovered: boolean;
  canFastTravel: boolean;
}

export interface MapWaypoint {
  x: number;
  z: number;
  label: string;
}

export interface WorldMapSnapshot {
  playerX: number;
  playerZ: number;
  playerYaw: number;
  discoveredCells: string[]; // "cx,cz" in 16m map cells
  pois: MapPoiEntry[];
  npcs: Array<{ id: string; name: string; role: string; x: number; z: number; hasQuest: boolean }>;
  waypoint: MapWaypoint | null;
}

export interface NpcDialogueState {
  npcId: string;
  npcName: string;
  npcRole: string;
  text: string;
  quests: FrontierQuest[];
}

export interface DirectionalDetectionArc {
  id: number;
  bearingRad: number; // relative to player forward (0 = ahead, +PI/2 = right, -PI/2 = left, PI = behind)
  intensity: number; // 0..1 detection fill
  alerted: boolean;
}

export interface RaiderChatterSubtitle {
  id: string;
  speaker: string;
  text: string;
  distanceM: number;
  bearingDeg: number; // relative to player look
  alpha: number; // 0..1 fade
}

export interface AttackIndicator {
  id: number;
  bearingDeg: number; // clockwise relative to player forward (0 = ahead, +90 = right, -90 = left, 180 = behind)
  alpha: number; // 0..1 fade
  isNearMiss: boolean; // pale amber for bullet whiz near-miss, red-amber for hit
}

export interface HudSnapshot {
  mode: GameMode;
  playMode: PlayMode;
  difficulty: DifficultyMode;
  fps: number;
  pointerLocked: boolean;
  isFullscreen: boolean;
  bio: CharacterBiometrics;
  skills: SkillsState;
  equipables: EquipablesState;
  equippedGear: EquippedGearLoadout;
  gearStats: AggregatedGearStats;
  playerOutfitHex: number;
  moonPhase: MoonPhaseInfo;
  inventorySlots: Array<InventorySlotItem | null>;
  inventoryCapacity: number;
  inventoryUsed: number;
  hotbar: HotbarWheelItem[];
  activeHotbarIndex: number;
  weaponCode: string;
  weaponName: string;
  activeMeleeId: MeleeWeaponId;
  scopeType: ScopeType;
  ammoInMag: number;
  magCapacity: number;
  ammoReserve: number;
  reloadProgress: number; // 0..1 when reloading
  bowDrawPct: number; // 0..1 when drawing bow
  chargeCleavePct: number; // 0..1 when charging melee cleave
  isAiming: boolean;
  accuracyBloomPx: number; // live crosshair spread pixels (~2s post-sprint settle)
  miningProgress: number; // 0..1 Terraria progressive block break bar
  miningBlockName: string | null;
  searchProgress: number; // 0..1 7DTD-style timed container/vehicle search wait bar
  searchLabel: string | null;
  creativeFlying: boolean;
  creativeNoclip: boolean;
  buildMode: boolean;
  selectedBlockId: number;
  selectedBlockName: string;
  selectedBlockTileId: number;
  weatherPreset: WeatherPreset;
  weatherLabel: string;
  timeOfDayStr: string;
  dayCount: number;
  ambientTempC: number;
  windSpeedMs: number;
  biomeId: BiomeId;
  biomeLabel: string;
  nearestPoi: string;
  compassDeg: number;
  waypointBearingDeg: number | null;
  waypointDistM: number | null;
  raiderDetection: number; // 0..1 stealth meter when spotted by raiders
  raiderAlerted: boolean;
  detectionArcs: DirectionalDetectionArc[];
  attackIndicators: AttackIndicator[];
  chatterLines: RaiderChatterSubtitle[];
  inCave: boolean;
  sleepFadeAlpha: number;
  onBicycle: boolean;
  infectedAlive: number;
  infectedEliminated: number;
  raidersAlive: number;
  wildlifeAlive: number;
  playerX: number;
  playerY: number;
  playerZ: number;
  playerInWater: boolean;
  isUnderwater: boolean;
  oxygenPct: number;
  onLadder: boolean;
  isCrouching: boolean;
  isSprinting: boolean;
  stealthLevel: number; // 0 hidden .. 1 exposed
  stealthLabel: string;
  psilocybinActive: boolean;
  psilocybinSec: number;
  hempCalmSec: number;
  painkillerSec: number;
  cbdHealSec: number;
  nearCraftingBench: WorkstationKind | null;
  pouch: ResourcePouch;
  hitMarkerTimer: number;
  damageFlashTimer: number;
  interactPrompt: string | null; // STRICT crosshair-only prompt
  activeBanner: string | null;
  feedLog: string[];
  chatLog?: ChatLogEntry[];
  activeInputMode?: InputDeviceMode;
  controllerConnected?: boolean;
  leanSide?: -1 | 0 | 1;
  activeQuestsCount: number;
  quests: FrontierQuest[];
  openLootTarget: OpenLootTarget | null;
  activeNpcDialogue: NpcDialogueState | null;
  worldMap: WorldMapSnapshot;
  characterName: string;
  worldName: string;
  worldSeed: number;
  hudMinimalF1: boolean;
  compassTeammates: Array<{ id: string; name: string; colorCss: string; bearingDeg: number; distM: number }>;
  mpConnected?: boolean;
  mpPingMs?: number;
  mpPlayerCount?: number;
  mpJoinAddress?: string;
  mpSleepStatus?: { sleeping: number; total: number } | null;
}
