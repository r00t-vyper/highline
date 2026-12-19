/**
 * Highline 3D Three.js Engine & Real-Time Systemic Wyoming Open-World Orchestrator
 *
 * Complete studio-grade integration:
 * - Unlimited streaming 0.5m half-voxel Wyoming terrain with Giant 2x2 Old-Growth Pines,
 *   Dynamic 0.25m Slabs, Real Stairs, Central Watchtower Ladders + Trapdoors, and Rare Vault Bunkers
 * - Plane Crash opening (ELT alarm, skeletons, luggage, starter Crowbar + Empty Hands)
 * - Unturned/EFT split-grid drag-and-drop looting, 1-slot-per-block-type stacks (up to 64),
 *   Separate Character & World saves, Terraria progressive block breaking & canopy collapse
 * - 7 Skills, Terraria Equipables (Wristwatch clock/moon gate, 5 Backpacks, 7 Armor tiers, [L] Lights)
 * - Realistic Stealth Raiders (FOV meter + 30-block gunshot hearing), Townsfolk NPCs & Quests,
 *   Fog-of-War Discoverable Map [M], Pixel-Paper Quest/Plant Notepad [J], Scoped Optics
 * - Half-Life raw zero-lerp mouse look, zero-click menu-exit Pointer Lock re-acquire,
 *   Browser Fullscreen [F11], strict crosshair-only [F] prompts, and full first-person arms on all weapons
 */

import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  ActiveProjectile,
  computeFirearmRecoil,
  computeShotAcoustics,
  spawnFirearmProjectiles,
  stepBallistics,
} from '../sim/ballistics';
import {
  BLOCK_IDS,
  CatalogItem,
  FirearmTrait,
  MASTER_CATALOG,
  MELEE_WEAPONS,
  MeleeWeaponId,
  ScopeType,
  WYTEX_TILES,
  getBlockBreakTimeSec,
  getBlockCatalogItem,
  getBlockTrait,
  getCatalogItemByCode,
} from '../sim/catalog';
import {
  BicycleEntity,
  spawnWorldBicycles,
  stepBicycle,
} from '../sim/bicycles';
import {
  CharacterState,
  Stance,
  applyCreativeInvincibility,
  applyMedicalTreatment,
  applyPlayerTrauma,
  createInitialCharacter,
  getAccuracyBloomFactor,
  getOverallHealthPercent,
  stepCharacterBiometrics,
  stepCharacterPhysics,
  stepCreativeFlightPhysics,
} from '../sim/character';
import {
  CRAFTING_RECIPES,
  ResourcePouch,
  WorkstationKind,
  createStartingPouch,
  deductRecipeCost,
} from '../sim/crafting';
import {
  InfectedEntity,
  ScentNode,
  SoundStimulus,
  applyInfectedBallisticHit,
  applyMoonPhaseHpScaling,
  maintainInfiniteInfected,
  spawnSuburbInfected,
  spawnUndergroundGhouls,
  spawnWyomingInfected,
  stepInfectedAI,
} from '../sim/infected';
import {
  AggregatedGearStats,
  EquipmentPaneSlot,
  EquippedGearLoadout,
  cloneEquippedGear,
  computeGearStats,
  createInitialEquippedGear,
  getGearItem,
  legacyArmorTierToGearId,
  legacyBackpackTierToGearId,
  makeGearInstance,
  serializeNetGearSignature,
  syncLegacyEquipablesFromGear,
} from '../sim/gearRegistry';
import {
  InventorySlotItem,
  InventoryState,
  addItemToGrid,
  blockLeavesFootprint,
  createStarterInventory,
  equipGearFromInventorySlot,
  getBlockInventoryStacks,
  makeAmmoInventoryItem,
  makeBedrollInventoryItem,
  makeBlockInventoryItem,
  makeEquipableInventoryItem,
  makeExpansionInventoryItem,
  makeGearInventoryItem,
  makeMaterialInventoryItem,
  makeMedicalInventoryItem,
  makeMeleeInventoryItem,
  makeQuestInventoryItem,
  makeWeaponInventoryItem,
  quickTransferSlot,
  removeItemCodeFromGrid,
  resizeInventoryCapacity,
  resolveItemGearId,
  transferBetweenSlotGrids,
  unequipGearSlotToInventory,
} from '../sim/inventory';
import {
  FrontierNpc,
  FrontierQuest,
  createInitialQuests,
  spawnFrontierTownNpcs,
  stepTownNpcsCombat,
} from '../sim/npcs';
import { WorldContainer, WorldPropPlacement, buildPropAndContainerColliders } from '../sim/prefabs';
import {
  ARMOR_TIERS,
  BACKPACK_TIERS,
  EquipablesState,
  HANDHELD_LIGHTS,
  MoonPhaseInfo,
  SkillId,
  SkillsState,
  addSkillXp,
  createInitialEquipables,
  createInitialSkills,
  cycleOwnedLight,
  getMoonPhase,
  getPerceptionModifiers,
  grantOwnedLight,
} from '../sim/progression';
import { VoxelPropagationSystem } from '../sim/propagation';
import {
  RaiderEntity,
  applyRaiderHit,
  notifyRaidersOfGunshot,
  spawnRaidersAtCamps,
  stepRaidersAI,
} from '../sim/raiders';
import {
  SavedCharacterProfile,
  SavedWorldSlot,
  WorldVoxelDelta,
  deleteCharacterProfile,
  deleteWorldSlot,
  loadCharacterProfiles,
  loadWorldSlots,
  saveCharacterProfile,
  saveWorldSlot,
} from '../sim/saves';
import {
  DetachedCompoundBody,
  solveStructuralCollapse,
  stepDetachedBodies,
} from '../sim/structuralPhysics';
import {
  MATERIAL_IMPACT_SPECS,
  classifyBlockMaterial,
  computeRelativeBearingDeg,
  detectBulletNearMiss,
} from '../sim/materialImpact';
import {
  AttackIndicator,
  DEFAULT_GAME_SETTINGS,
  DifficultyMode,
  DirectionalDetectionArc,
  GameMode,
  GameSettings,
  GraphicsPreset,
  HotbarWheelItem,
  HudSnapshot,
  LoadingProgress,
  MapPoiEntry,
  MapWaypoint,
  NpcDialogueState,
  OpenLootTarget,
  PerfStats,
  PlayMode,
  RaiderChatterSubtitle,
  WorldMapSnapshot,
} from '../sim/uiTypes';
import {
  CHUNKS_Y,
  HalfVoxelWorld,
  SUBCHUNK_SIZE,
  VOXEL_SIZE,
  chunkId,
  collectConnectedDoorVoxels,
  computeDoorPlacementVoxels,
  getDoorClosedItemId,
  getDoorFamily,
} from '../sim/voxelWorld';
import {
  ANIMAL_SPECS,
  BIRD_SPECS,
  SkyBirdEntity,
  WildlifeEntity,
  applyAnimalHit,
  maintainInfiniteWildlife,
  spawnWyomingWildlife,
  spookWildlifeByNoise,
  stepWildlifeAndBirds,
} from '../sim/wildlife';
import {
  BIOME_LABELS,
  BiomeId,
  ClimateState,
  GeneratedWyomingWorld,
  WATER_LEVEL_VY,
  WallDecalPlacement,
  WeatherPreset,
  applyWeatherPreset,
  generateWyomingWorld,
  getBiomeAt,
  getStructureFootprintBounds,
  riverCenterVx,
  sampleInfiniteTerrainHeightVy,
  sampleLandmarksForLod,
  sampleLodTreeHint,
  stepClimate,
} from '../sim/worldGen';
import {
  ContainerLootTier,
  CorpseLootKind,
  FIREARM_DISPLAY_LABELS,
  FIREARM_HOTBAR_LABELS,
  WorldLootItem,
  createWorldLootItem,
  generateContainerLootGrid,
  generateCorpseLootGrid,
  rollExpansionLootForContainer,
  rollInfectedCorpseLoot,
} from '../sim/worldLoot';
import { HighlineMpClient, loadMpProfile, saveMpProfile, type MpConnectionStatus } from './mpClient';
import { RemotePlayerRenderer } from './remotePlayerRenderer';
import {
  DEFAULT_OUTFIT_HEX,
  PLAYER_OUTFIT_COLORS,
  type NetDoorState,
  type NetVoxelDelta,
  type PlayerAnimState,
} from '../sim/netProtocol';
import { DecodedWytexArchive, buildWyomingWytexBinary, decodeWytexBinary } from '../sim/wytex';
import type { StartDeploymentConfig } from '../components/TitleScreen';
import { HighlineAudio } from './audio';
import { BicycleSceneRenderer } from './bicycleRenderer';
import { WorldDecalManager } from './decals';
import { sampleExpansionBiomeAt } from '../sim/biomeHazards';
import { DoorSceneRenderer } from './doorRenderer';
import { FurnitureRenderer } from './furnitureRenderer';
import { InfectedSceneRenderer } from './infectedRenderer';
import { WorldLootRenderer } from './lootRenderer';
import { NpcSceneRenderer } from './npcRenderer';
import { WorldPropsRenderer } from './propsRenderer';
import { RaiderSceneRenderer } from './raiderRenderer';
import { WyomingSkyAndClouds } from './skyAndClouds';
import { FirstPersonLegsRig, HotbarSlotMode, ViewmodelRig } from './viewmodel';
import {
  PlacedWorkbench,
  WorkbenchSceneRenderer,
  blockIdToWorkbenchKind,
  computeFacingTowardPlayer,
} from './workbenchRenderer';
import { getVehicleBoxParts } from '../sim/vehicleGeometry';
import {
  ATLAS_COLS,
  ATLAS_ROWS,
  LOD_TIER_SPECS,
  WytexGpuResources,
  buildDetachedBodyGeometry,
  buildLodFoliageAndStructures,
  buildLodTerrainRing,
  buildSubchunkGeometry,
  createWytexGpuResources,
  renderWytexTileDataUrl,
} from './voxelMesher';
import { WildlifeSceneRenderer } from './wildlifeRenderer';

export type { GameSettings, HudSnapshot };
export { DEFAULT_GAME_SETTINGS };

function compareDirtyCandidates(
  a: { key: number; distSq: number },
  b: { key: number; distSq: number },
): number {
  return a.distSq - b.distSq;
}

export interface BuildOption {
  blockId: number;
  label: string;
  role: string;
  category: 'Structure' | 'Doors & Glass' | 'Workstations' | 'Tactical' | 'Nature';
}

export const BUILD_OPTIONS: readonly BuildOption[] = [
  { blockId: BLOCK_IDS.PINE_LUMBER_WALL, label: '0.5m Pine Lumber', role: 'Light framing · flammable', category: 'Structure' },
  { blockId: BLOCK_IDS.PINE_TIMBER_POST, label: 'Timber Support Post', role: 'Load-bearing column', category: 'Structure' },
  { blockId: BLOCK_IDS.PINE_STAIRS, label: 'Stepped Pine Stairs', role: 'True 3D stepped timber stairs', category: 'Structure' },
  { blockId: BLOCK_IDS.BARN_WOOD_WALL, label: 'Weathered Barn Siding', role: 'Red frontier barn planks', category: 'Structure' },
  { blockId: BLOCK_IDS.TOWN_BRICK_WALL, label: 'Frontier Brick Masonry', role: 'Fireproof sturdy masonry', category: 'Structure' },
  { blockId: BLOCK_IDS.BRICK_STAIRS, label: 'Brick Steps', role: 'Stepped town brick stairs', category: 'Structure' },
  { blockId: BLOCK_IDS.COBBLESTONE_WALL, label: 'Mortared Cobblestone', role: 'Heavy stone frontier wall', category: 'Structure' },
  { blockId: BLOCK_IDS.COBBLESTONE_STAIRS, label: 'Cobblestone Stairs', role: 'Stepped stone steps', category: 'Structure' },
  { blockId: BLOCK_IDS.CINDERBLOCK_WALL, label: 'Cinderblock Masonry', role: 'Suburban & garage wall', category: 'Structure' },
  { blockId: BLOCK_IDS.POURED_CONCRETE, label: 'Poured Concrete', role: 'Stops pistol & buckshot', category: 'Structure' },
  { blockId: BLOCK_IDS.CONCRETE_STAIRS, label: 'Concrete Bunker Stairs', role: 'Stepped reinforced stairs', category: 'Structure' },
  { blockId: BLOCK_IDS.VAULT_STEEL_WALL, label: 'Vault Steel Plate', role: 'Heavy bunker alloy bulkhead', category: 'Structure' },
  { blockId: BLOCK_IDS.SLATE_ROOF_TILE, label: 'Slate Roof Shingles', role: 'Dark fireproof steep roof', category: 'Structure' },
  { blockId: BLOCK_IDS.WIND_RIVER_GRANITE, label: 'Laramide Granite', role: 'Heavy stone · high ricochet', category: 'Structure' },
  { blockId: BLOCK_IDS.CORRUGATED_TIN_SHEET, label: 'Corrugated Steel', role: 'Metal shed & fence plating', category: 'Structure' },
  { blockId: BLOCK_IDS.PINE_DOOR_PANEL, label: 'Hinged Pine Door', role: '[F] Open/Close · slows zombies', category: 'Doors & Glass' },
  { blockId: BLOCK_IDS.IRON_DOOR_CLOSED, label: 'Iron Bunker Door', role: '[F] Open/Close · stops ALL zombies', category: 'Doors & Glass' },
  { blockId: BLOCK_IDS.VAULT_BLAST_DOOR_CLOSED, label: 'Vault Blast Door', role: '[F] Heavy subterranean bulkhead', category: 'Doors & Glass' },
  { blockId: BLOCK_IDS.WOOD_TRAPDOOR_CLOSED, label: 'Pine Hatch Trapdoor', role: '[F] Tower floor hatch', category: 'Doors & Glass' },
  { blockId: BLOCK_IDS.VAULT_TRAPDOOR_CLOSED, label: 'Steel Bunker Hatch', role: '[F] Shed/surface vault hatch', category: 'Doors & Glass' },
  { blockId: BLOCK_IDS.WOOD_LADDER, label: 'Pine Climbing Ladder', role: 'Vertical tower climbable rungs', category: 'Doors & Glass' },
  { blockId: BLOCK_IDS.METAL_LADDER, label: 'Steel Vault Ladder', role: 'Vertical bunker climbable rungs', category: 'Doors & Glass' },
  { blockId: BLOCK_IDS.GLASS_CLEAR, label: 'Clear Window Glass', role: 'Translucent · shatters on shot', category: 'Doors & Glass' },
  { blockId: BLOCK_IDS.GLASS_AMBER, label: 'Amber Stained Glass', role: 'Warm prairie translucent tint', category: 'Doors & Glass' },
  { blockId: BLOCK_IDS.GLASS_SAGE, label: 'Sage Stained Glass', role: 'Soft forest translucent tint', category: 'Doors & Glass' },
  { blockId: BLOCK_IDS.GLASS_COBALT, label: 'Cobalt Chapel Glass', role: 'Deep cobalt stained glass', category: 'Doors & Glass' },
  { blockId: BLOCK_IDS.PINE_WINDOW_FRAME, label: 'Wood-Muntin Window', role: 'Framed cabin window glass', category: 'Doors & Glass' },
  { blockId: BLOCK_IDS.CARPENTRY_BENCH, label: 'Carpentry Workbench', role: '[F] Craft doors, ladders & hemp', category: 'Workstations' },
  { blockId: BLOCK_IDS.SMITHING_FORGE, label: 'Smithing Forge', role: '[F] Forge barbed wire & hazmat', category: 'Workstations' },
  { blockId: BLOCK_IDS.RELOADING_BENCH, label: 'Ammo Reloading Bench', role: '[F] Hand-load rifle & 12ga ammo', category: 'Workstations' },
  { blockId: BLOCK_IDS.COOKING_HERBAL_BENCH, label: 'Cooking & Herbal Bench', role: '[F] Cook venison, CBD & salves', category: 'Workstations' },
  { blockId: BLOCK_IDS.SANDBAG_BARRICADE, label: 'Sandbag Barricade', role: 'Waist-high firing cover', category: 'Tactical' },
  { blockId: BLOCK_IDS.BARBED_WIRE_TRAP, label: 'Barbed Wire Defense', role: 'Shreds & slows zombies & raiders', category: 'Tactical' },
  { blockId: BLOCK_IDS.SPIKE_TRAP, label: 'Timber Spike Trap', role: 'Impales & bleeds pursuing threats', category: 'Tactical' },
  { blockId: BLOCK_IDS.EXPLOSIVE_FUEL_BARREL, label: 'Red Fuel Barrel', role: 'Explodes when shot · ignites crops', category: 'Tactical' },
  { blockId: BLOCK_IDS.FLUORESCENT_LIGHT_BLOCK, label: 'Bunker Tube Light', role: 'Emits cold subterranean glow', category: 'Tactical' },
  { blockId: BLOCK_IDS.LEAD_SHIELDING_BLOCK, label: 'Lead Rad Shielding', role: 'Attenuates uranium gamma flux', category: 'Tactical' },
  { blockId: BLOCK_IDS.CAMPFIRE_HEARTH, label: 'Campfire Hearth', role: 'Radiant heat & dries wetness', category: 'Tactical' },
  { blockId: BLOCK_IDS.BERRY_BUSH_RIPE, label: 'Chokecherry Bush', role: '[F] Pluck berries · stealth cover', category: 'Nature' },
  { blockId: BLOCK_IDS.HUCKLEBERRY_BUSH_RIPE, label: 'Huckleberry Shrub', role: '[F] Harvest wild huckleberries', category: 'Nature' },
  { blockId: BLOCK_IDS.CANNABIS_CROP, label: 'Wild Hemp Plant', role: '[F] Harvest hemp · flammable crop', category: 'Nature' },
  { blockId: BLOCK_IDS.LODGEPOLE_NEEDLES, label: 'Fancy Pine Foliage', role: 'See-through walk-in stealth cover', category: 'Nature' },
  { blockId: BLOCK_IDS.SNOWMELT_WATER, label: 'Flowing Creek Water', role: 'Flows downhill & spreads laterally', category: 'Nature' },
];

export type BuildShapeMode = 'single' | 'wall2x2' | 'floor3x1' | 'post3';

export const BUILD_SHAPE_LABELS: Record<BuildShapeMode, string> = {
  single: 'Single 0.5m',
  wall2x2: '2×2 Wall Panel',
  floor3x1: '3×1 Floor Deck',
  post3: '3-High Post',
};

export interface WeaponRuntimeState {
  code: string;
  name: string;
  caliber: string;
  ammoInMag: number;
  magCapacity: number;
  chambered: boolean;
  reserveAmmo: number;
  jammed: boolean;
  fouling: number;
  fireCooldown: number;
  reloadTimer: number;
  suppressed: boolean;
  subsonic: boolean;
}

interface ParticleSlot {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  size: number;
  gravity: number;
  colorHex: number;
}

interface FallingLeafSlot {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vy: number;
  phase: number;
  spinX: number;
  spinY: number;
  spinZ: number;
  rx: number;
  ry: number;
  rz: number;
  life: number;
  maxLife: number;
  size: number;
  colorHex: number;
}

interface SubchunkMeshBundle {
  solid?: THREE.Mesh;
  cutout?: THREE.Mesh;
  glass?: THREE.Mesh;
  water?: THREE.Mesh;
  centerX: number;
  centerZ: number;
}

interface BloodMistSlot {
  sprite: THREE.Sprite;
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  baseScale: number;
}

const MAX_PARTICLES = 280;
const MAX_BLOOD_MIST = 24;
const MAX_FALLING_LEAVES = 96;
const SETTINGS_STORAGE_KEY = 'highline_settings_v2';

const _v1 = new THREE.Vector3();
const _fwd = new THREE.Vector3();
const _eye = new THREE.Vector3();
const _m4 = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _euler = new THREE.Euler();
const _s = new THREE.Vector3();
const _c = new THREE.Color();

function detectSoftwareWebGL(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function getWeaponAmmoKey(weaponCode: string): NonNullable<InventorySlotItem['ammoKey']> {
  if (weaponCode === 'wpn_hunting_bow') return 'arrows';
  if (weaponCode === 'wpn_12ga_pump' || weaponCode === 'wpn_dbl_12ga' || weaponCode === 'wpn_trench_1897') {
    return 'shotgun12ga';
  }
  if (weaponCode === 'wpn_9mm_pistol' || weaponCode === 'wpn_mp5_smg' || weaponCode === 'wpn_357_revolver') {
    return 'pistol9mm';
  }
  if (weaponCode === 'wpn_22lr_trail') return 'rimfire22';
  if (weaponCode === 'wpn_300blk_suppressed' || weaponCode === 'wpn_ar15_556') return 'carbine300blk';
  return 'rifle3006';
}

function getWeaponViewmodelMode(weaponCode: string): HotbarSlotMode {
  const map: Record<string, HotbarSlotMode> = {
    wpn_ranch_3006_bolt: 'rifle_3006',
    wpn_300blk_suppressed: 'carbine_300blk',
    wpn_12ga_pump: 'shotgun_12ga',
    wpn_3030_lever: 'lever_3030',
    wpn_357_revolver: 'revolver_357',
    wpn_ar15_556: 'carbine_556',
    wpn_9mm_pistol: 'pistol_9mm',
    wpn_mp5_smg: 'mp5_smg',
    wpn_dbl_12ga: 'dbl_12ga',
    wpn_22lr_trail: 'trail_22lr',
    wpn_trench_1897: 'trench_1897',
    wpn_akm_762: 'akm_762',
    wpn_hunting_bow: 'hunting_bow',
  };
  return map[weaponCode] ?? 'rifle_3006';
}

function mapContainerToLootTier(c: WorldContainer): ContainerLootTier {
  if (c.lootTier === 'car_pickup') return 'car_pickup';
  if (c.lootTier === 'car_sedan') return 'car_sedan';
  if (c.lootTier === 'car_ambulance') return 'car_ambulance';
  if (c.kind === 'luggage') return 'crash_luggage';
  if (c.kind === 'ambulance_med') return 'ambulance_med';
  if (c.kind === 'grocery_shelf') return 'grocery_shelf';
  if (c.kind === 'gun_case') return 'gun_shop';
  if (c.kind === 'dresser') return 'house_dresser';
  if (c.kind === 'footlocker') return 'raider_cache';
  if (c.kind === 'vault_locker') return 'vault_locker';
  if (c.kind === 'rad_barrel') return 'shed_toolbox';
  if (c.lootTier === 'gunshop') return 'gun_shop';
  if (c.lootTier === 'vault') return 'vault_locker';
  if (c.lootTier === 'medical') return 'ambulance_med';
  if (c.lootTier === 'grocery') return 'grocery_shelf';
  if (c.lootTier === 'military') return 'raider_cache';
  return 'silo_crate';
}

export class HighlineGameEngine {
  private readonly container: HTMLElement;
  private readonly onHudUpdate: (snap: HudSnapshot) => void;
  private readonly onModalAction?: (
    action: 'toggle_map' | 'toggle_notepad' | 'toggle_drawer' | 'toggle_blocks' | 'close_modals',
  ) => void;
  private readonly onLoadingProgress?: (p: LoadingProgress) => void;
  private readonly onPerfStats?: (s: PerfStats) => void;
  private readonly isSoftwareGl: boolean;

  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly sunLight: THREE.DirectionalLight;
  private readonly hemiLight: THREE.HemisphereLight;
  private readonly fog: THREE.FogExp2;
  private readonly skyAndClouds: WyomingSkyAndClouds;
  private readonly decalManager: WorldDecalManager;
  private readonly playerLight: THREE.PointLight;

  private readonly wytexArchive: DecodedWytexArchive;
  private readonly wytexGpu: WytexGpuResources;
  private readonly tilePreviews: string[] = [];
  private readonly audio = new HighlineAudio();
  private readonly viewmodel = new ViewmodelRig();
  private readonly firstPersonLegs: FirstPersonLegsRig;
  private readonly infectedRenderer: InfectedSceneRenderer;
  private readonly wildlifeRenderer: WildlifeSceneRenderer;
  private readonly lootRenderer: WorldLootRenderer;
  private readonly furnitureRenderer: FurnitureRenderer;
  private readonly propsRenderer: WorldPropsRenderer;
  private readonly raiderRenderer: RaiderSceneRenderer;
  private readonly npcRenderer: NpcSceneRenderer;
  private readonly doorRenderer: DoorSceneRenderer;
  private readonly workbenchRenderer: WorkbenchSceneRenderer;
  private readonly bicycleRenderer: BicycleSceneRenderer;
  private placedWorkbenches: PlacedWorkbench[] = [];
  private workbenchScanAccum = 0;
  private lastWorkbenchSig = '';
  private nightCeilingLights: Array<{ x: number; y: number; z: number }> = [];

  private readonly terrainGroup = new THREE.Group();
  private readonly lodGroup = new THREE.Group();
  private readonly debrisGroup = new THREE.Group();
  private readonly subchunkMeshes = new Map<number, SubchunkMeshBundle>();
  private readonly debrisMeshes = new Map<number, THREE.Group>();
  private readonly debrisBoxGeoCache = new Map<number, THREE.BoxGeometry>();
  private readonly buildWireframe: THREE.LineSegments;
  private readonly buildGhostGroup = new THREE.Group();
  private readonly buildGhostMeshes: THREE.Mesh[] = [];
  private readonly buildGhostMatValid: THREE.MeshBasicMaterial;
  private readonly buildGhostMatBlocked: THREE.MeshBasicMaterial;
  private readonly crackOverlayTextures: THREE.CanvasTexture[] = [];
  private readonly crackOverlayMat: THREE.MeshBasicMaterial;
  private readonly crackOverlayMesh: THREE.Mesh;
  private readonly worldLightPool: THREE.PointLight[] = [];
  private worldLightAccum = 0;
  private activeWorldLightCount = 0;
  private readonly dirtySortScratch: Array<{ key: number; distSq: number }> = [];
  private readonly dirtyCandidatePool: Array<{ key: number; distSq: number }> = [];
  private readonly campfireCache: Array<{ key: string; x: number; y: number; z: number }> = [];
  private campfireCacheAccum = 0;
  private lastCampfireCount = -1;

  private readonly particles: ParticleSlot[] = [];
  private readonly particleMesh: THREE.InstancedMesh;
  private particleCursor = 0;

  private readonly bloodMistSlots: BloodMistSlot[] = [];
  private readonly bloodMistTex: THREE.CanvasTexture;
  private bloodMistCursor = 0;

  private readonly fallingLeaves: FallingLeafSlot[] = [];
  private readonly fallingLeafMesh: THREE.InstancedMesh;
  private leafCursor = 0;
  private leafSpawnAccum = 0;
  private streamAccum = 0;
  private doorScanAccum = 1.0;
  private shadowCullAccum = 1.0;
  private zombieRaspAccum = 5.5;
  private eltBeepAccum = 1.8;
  private fireAudioAccum = 1.2;
  private distantScreamAccum = 18;
  private distantWolfAccum = 11;
  private breathExhaleAccum = 1.6;

  private readonly precipPoints: THREE.Points;
  private readonly precipPositions: Float32Array;
  private envRenderTarget: THREE.WebGLRenderTarget | null = null;
  private softwareGlPacingTimer = 0;

  // Core simulation state
  private settings: GameSettings = { ...DEFAULT_GAME_SETTINGS };
  private mode: GameMode = 'title';
  private playMode: PlayMode = 'survival';
  private difficulty: DifficultyMode = 'frontier';
  private externalModalOpen = false;
  private inspectedNote: WallDecalPlacement | null = null;

  private genWorld!: GeneratedWyomingWorld;
  private world!: HalfVoxelWorld;
  private climate!: ClimateState;
  private player!: CharacterState;
  private skills: SkillsState = createInitialSkills();
  private equipables: EquipablesState = createInitialEquipables();
  private equippedGear: EquippedGearLoadout = createInitialEquippedGear();
  private playerOutfitHex: number = loadMpProfile().outfitHex || DEFAULT_OUTFIT_HEX;
  private inventory: InventoryState = createStarterInventory(12);
  private pouch: ResourcePouch = createStartingPouch();

  private infected: InfectedEntity[] = [];
  private raiders: RaiderEntity[] = [];
  private npcs: FrontierNpc[] = [];
  private quests: FrontierQuest[] = createInitialQuests();
  private wildlife: WildlifeEntity[] = [];
  private birds: SkyBirdEntity[] = [];
  private worldLoot: WorldLootItem[] = [];
  private containers: WorldContainer[] = [];
  private props: WorldPropPlacement[] = [];
  private readonly propagation = new VoxelPropagationSystem();
  private readonly projectiles: ActiveProjectile[] = [];
  private readonly detachedBodies: DetachedCompoundBody[] = [];
  private readonly soundStimuli: SoundStimulus[] = [];
  private readonly scentNodes: ScentNode[] = [];

  // Map, Saves, Quests, Loot Modal State
  private discoveredCells = new Set<string>();
  private discoveredPoiIds = new Set<string>();
  private waypoint: MapWaypoint | null = null;
  private voxelDeltas: WorldVoxelDelta[] = [];
  private characterProfileId = `char_${Date.now().toString(36)}`;
  private characterName = 'Crash Survivor';
  private worldSlotId = `world_${Date.now().toString(36)}`;
  private worldName = 'Highline Valley';
  private startingBiome: BiomeId = 'sage_plains';

  private openLootTarget: OpenLootTarget | null = null;
  private openLootRef: { grid: Array<InventorySlotItem | null>; container?: WorldContainer } | null = null;
  private activeNpcDialogue: NpcDialogueState | null = null;
  private seatedOnCouch: { x: number; y: number; z: number; yaw: number } | null = null;

  // Hotbar, Weapons, Tools, Mining & Combat
  private hotbarWheel: HotbarWheelItem[] = [];
  private activeHotbarIndex = 0;
  private selectedBuildBlockId: number = BLOCK_IDS.PINE_LUMBER_WALL;
  private buildShape: BuildShapeMode = 'single';
  private ownedWeaponCodes: string[] = [];
  private ammoReserves: Record<string, number> = {
    rifle3006: 0,
    carbine300blk: 0,
    shotgun12ga: 0,
    pistol9mm: 0,
    rimfire22: 0,
    arrows: 0,
  };
  private weaponsByCode: Record<string, WeaponRuntimeState> = {};

  private kills = 0;
  private collidesWithLootPrompt: string | null = null;
  private bannerMsg: string | null = null;
  private bannerTimer = 0;
  private readonly feedLog: string[] = [];
  private hitstopTimer = 0;
  private trauma = 0;
  private damageFlashTimer = 0;
  private hitMarkerTimer = 0;
  private meleeCooldown = 0;
  private meleeChargeTime = 0;
  private isChargingMelee = false;
  private bowDrawTime = 0;
  private isDrawingBow = false;
  private miningTargetKey: string | null = null;
  private miningElapsed = 0;
  private miningTotalSec = 0;
  private miningBlockName: string | null = null;
  private sawingAudioAccum = 0;
  private miningAudioAccum = 0;

  private raiderDetection = 0;
  private raiderAlerted = false;
  private detectionArcs: DirectionalDetectionArc[] = [];
  private attackIndicators: Array<AttackIndicator & { ttl: number; maxTtl: number }> = [];
  private nextAttackIndicatorId = 1;
  private chatterLines: Array<RaiderChatterSubtitle & { ttl: number; maxTtl: number }> = [];
  private bicycles: BicycleEntity[] = [];
  private mountedBikeId: number | null = null;
  private bikeHeadYawOffset = 0;
  private bikeSteerInput = 0;
  private lastSpacePressMs = 0;
  private activeSearch: {
    key: string;
    label: string;
    durationSec: number;
    elapsedSec: number;
    x: number;
    z: number;
    nextAudioAt: number;
    onComplete: () => void;
  } | null = null;
  private readonly vehicleContainers = new Map<string, WorldContainer>();
  private readonly openedSearchKeys = new Set<string>();
  private inCave = false;
  private caveDripAccum = 1.8;
  private sleepTimer = 0;
  private sleepDuration = 3.2;
  private sleepFadeAlpha = 0;
  private sleepAdvanced = false;
  private mantleTimer = 0;
  private mantleDuration = 0.28;
  private mantleStartX = 0;
  private mantleStartY = 0;
  private mantleStartZ = 0;
  private mantleTargetX = 0;
  private mantleTargetY = 0;
  private mantleTargetZ = 0;
  private npcFootprintAccum = 0;
  private lastLodVx = Number.NaN;
  private lastLodVz = Number.NaN;
  private activeReloadTotal = 1.28;
  private nearBench: WorkstationKind | null = null;
  private geigerAccum = 0;
  private scentAccum = 0;
  private hudAccum = 0;
  private lastHudSig = '';
  private simAccum = 0;
  private shadowUpdateAccum = 0;
  private lastShadowPx = Number.NaN;
  private lastShadowPz = Number.NaN;
  private dirtyShadow = true;
  private propsVisDirty = false;
  private lodDirtyFromStream = false;
  private lodRebuildCooldown = 0;
  private hudMinimalF1 = false;
  private bootCancelled = false;
  private fpsAvg = 60;
  private frameMsAvg = 16.6;
  private chunkRebuildsThisFrame = 0;
  private lastChunkRebuilds = 0;
  private perfOverlayVisible = false;
  private perfEmitAccum = 0;
  private perfLogAccum = 0;
  private contextLost = false;
  private worldReady = false;
  private simTime = 0;
  private psilocybinPermanentBonus = 0;
  private lastRemeshWeather = { wet: 0, snow: 0 };

  // Input & Half-Life raw look state
  private readonly keys = new Set<string>();
  private jumpJustPressed = false;
  private mouseLeftDown = false;
  private mouseRightDown = false;
  private pointerLocked = false;
  private pointerLockGraceUntil = 0;
  private draggingLook = false;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private crouchToggled = false;
  private proneToggled = false;
  private currentFov = 76;
  private lastWallDist = 5;

  private frameId = 0;
  private disposed = false;
  private lastFrameMs = 0;
  private resizeObserver: ResizeObserver | null = null;

  // Multiplayer client & remote third-person player rigs (unused/null in singleplayer)
  private mpClient: HighlineMpClient | null = null;
  private remotePlayerRenderer!: RemotePlayerRenderer;
  private mpInputAccum = 0;
  private mpSleepRequested = false;
  private mpContainerId: string | null = null;
  private mpPendingJoinLabel = '';
  private mpSuppressNetEmit = false;

  constructor(
    container: HTMLElement,
    onHudUpdate: (snap: HudSnapshot) => void,
    onModalAction?: (
      action: 'toggle_map' | 'toggle_notepad' | 'toggle_drawer' | 'toggle_blocks' | 'close_modals',
    ) => void,
    autostart = false,
    onLoadingProgress?: (p: LoadingProgress) => void,
    onPerfStats?: (s: PerfStats) => void,
  ) {
    this.container = container;
    this.onHudUpdate = onHudUpdate;
    this.onModalAction = onModalAction;
    this.onLoadingProgress = onLoadingProgress;
    this.onPerfStats = onPerfStats;
    this.isSoftwareGl = detectSoftwareWebGL();
    this.loadSavedSettings();

    this.reportLoading('Engine & shaders', 'Initializing WebGL renderer...', 12);

    const pCfg = this.getPresetConfig(this.settings.graphicsPreset);
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl && this.settings.graphicsPreset !== 'low',
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.18;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, pCfg.pixelRatioCap));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl && this.settings.shadowsEnabled && pCfg.shadowsDefault;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.shadowMap.needsUpdate = true;
    this.renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
    this.renderer.domElement.tabIndex = 0;
    this.renderer.domElement.style.outline = 'none';
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    const skyColor = new THREE.Color(0x3b312c);
    this.scene.background = skyColor;
    this.fog = new THREE.FogExp2(0x3b312c, 0.0085);
    this.scene.fog = this.fog;

    // Procedural PBR Image-Based Lighting (PMREM RoomEnvironment) for stable metallic & stone reflections
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const roomEnv = new RoomEnvironment();
    this.envRenderTarget = pmrem.fromScene(roomEnv, 0.04);
    this.scene.environment = this.envRenderTarget.texture;
    this.scene.environmentIntensity = 0.36;
    roomEnv.dispose();
    pmrem.dispose();

    this.camera = new THREE.PerspectiveCamera(
      this.settings.fov,
      (container.clientWidth || window.innerWidth) / Math.max(1, container.clientHeight || window.innerHeight),
      0.06,
      380,
    );
    const viewmodelFill = new THREE.PointLight(0xe4be8d, 0.72, 2.3, 1.6);
    viewmodelFill.position.set(0.24, 0.16, -0.08);
    this.camera.add(viewmodelFill);

    this.playerLight = new THREE.PointLight(0xfff5dc, 0, 18, 1.6);
    this.playerLight.position.set(0.18, -0.1, -0.25);
    this.camera.add(this.playerLight);

    this.camera.add(this.viewmodel.root);
    this.firstPersonLegs = new FirstPersonLegsRig(this.scene);
    this.firstPersonLegs.group.visible = false;
    this.scene.add(this.camera);

    this.hemiLight = new THREE.HemisphereLight(0x92a8b8, 0x4c473d, 0.96);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xf2ead9, 2.55);
    this.sunLight.position.set(110, 42, -48);
    const initShadows = !this.isSoftwareGl && this.settings.shadowsEnabled && pCfg.shadowsDefault;
    this.sunLight.castShadow = initShadows;
    this.sunLight.shadow.mapSize.set(pCfg.shadowRes, pCfg.shadowRes);
    const halfSpan = pCfg.shadowSpan * 0.5;
    this.sunLight.shadow.camera.near = 6;
    this.sunLight.shadow.camera.far = 185;
    this.sunLight.shadow.camera.left = -halfSpan;
    this.sunLight.shadow.camera.right = halfSpan;
    this.sunLight.shadow.camera.top = halfSpan;
    this.sunLight.shadow.camera.bottom = -halfSpan;
    this.sunLight.shadow.radius = 2.0;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.042;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    // Fixed pool of 4 reusable world PointLights (replaces 18 always-on lights -> 3x lower PBR fragment cost, zero shader recompiles!)
    for (let i = 0; i < 4; i++) {
      const pl = new THREE.PointLight(0xf5a24a, 0, 14, 1.7);
      pl.position.set(0, -200, 0);
      this.scene.add(pl);
      this.worldLightPool.push(pl);
    }

    this.skyAndClouds = new WyomingSkyAndClouds(this.scene);
    this.skyAndClouds.setCloudQuality(this.isSoftwareGl ? 'low' : pCfg.cloudQuality);

    // 112-tile .wytex RGBA texture atlas + icon previews
    const bin = buildWyomingWytexBinary();
    this.wytexArchive = decodeWytexBinary(bin);
    this.wytexGpu = createWytexGpuResources(this.renderer.capabilities.getMaxAnisotropy());
    for (let t = 0; t < this.wytexArchive.header.tileCount; t++) {
      this.tilePreviews.push(renderWytexTileDataUrl(this.wytexArchive, t, 40));
    }

    this.scene.add(this.terrainGroup);
    this.scene.add(this.lodGroup);
    this.scene.add(this.debrisGroup);

    this.infectedRenderer = new InfectedSceneRenderer(this.scene);
    this.wildlifeRenderer = new WildlifeSceneRenderer(this.scene);
    this.lootRenderer = new WorldLootRenderer(this.scene);
    this.furnitureRenderer = new FurnitureRenderer();
    this.scene.add(this.furnitureRenderer.group);
    this.propsRenderer = new WorldPropsRenderer();
    this.scene.add(this.propsRenderer.group);
    this.raiderRenderer = new RaiderSceneRenderer(this.scene);
    this.npcRenderer = new NpcSceneRenderer(this.scene);
    this.doorRenderer = new DoorSceneRenderer(this.scene);
    this.workbenchRenderer = new WorkbenchSceneRenderer();
    this.scene.add(this.workbenchRenderer.group);
    this.bicycleRenderer = new BicycleSceneRenderer(this.scene);
    this.remotePlayerRenderer = new RemotePlayerRenderer(this.scene);
    this.decalManager = new WorldDecalManager(this.scene);

    // Builder wireframe & ghost silhouette
    const wireGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(VOXEL_SIZE + 0.01, VOXEL_SIZE + 0.01, VOXEL_SIZE + 0.01));
    this.buildWireframe = new THREE.LineSegments(
      wireGeo,
      new THREE.LineBasicMaterial({ color: 0xe3b974, transparent: true, opacity: 0.72 }),
    );
    this.buildWireframe.visible = false;
    this.scene.add(this.buildWireframe);

    const ghostGeo = new THREE.BoxGeometry(VOXEL_SIZE - 0.02, VOXEL_SIZE - 0.02, VOXEL_SIZE - 0.02);
    this.buildGhostMatValid = new THREE.MeshBasicMaterial({ color: 0x7bc96f, transparent: true, opacity: 0.28, depthWrite: false });
    this.buildGhostMatBlocked = new THREE.MeshBasicMaterial({ color: 0xd95b52, transparent: true, opacity: 0.34, depthWrite: false });
    for (let i = 0; i < 6; i++) {
      const m = new THREE.Mesh(ghostGeo, this.buildGhostMatValid);
      m.visible = false;
      this.buildGhostMeshes.push(m);
      this.buildGhostGroup.add(m);
    }
    this.buildGhostGroup.visible = false;
    this.scene.add(this.buildGhostGroup);

    // Pooled 4-stage pixel-art crack overlay (16x16 NearestFilter, offset along hit face normal, skipped in Creative)
    const crackPatterns: Array<Array<[number, number, number, number]>> = [
      // Stage 1: light hairline fractures
      [[7, 7, 2, 1], [6, 8, 1, 2], [9, 6, 1, 2]],
      // Stage 2: branching cracks
      [[7, 6, 2, 2], [5, 8, 2, 1], [9, 5, 1, 3], [8, 9, 2, 1], [4, 10, 1, 2], [11, 4, 1, 2]],
      // Stage 3: heavy fracture network
      [[6, 6, 3, 2], [4, 7, 2, 2], [9, 4, 2, 3], [8, 9, 2, 3], [3, 10, 2, 2], [11, 3, 2, 2], [6, 11, 2, 2], [11, 10, 2, 2], [2, 3, 2, 1], [12, 7, 2, 1]],
      // Stage 4: near-shatter web
      [[5, 5, 5, 2], [3, 7, 3, 2], [9, 3, 2, 4], [7, 8, 3, 4], [2, 10, 3, 2], [11, 2, 3, 3], [5, 11, 3, 3], [10, 10, 4, 2], [1, 2, 3, 2], [12, 6, 3, 2], [2, 13, 2, 2], [13, 12, 2, 2], [6, 1, 2, 3]],
    ];
    for (let stage = 0; stage < 4; stage++) {
      const c = document.createElement('canvas');
      c.width = 16;
      c.height = 16;
      const ctx = c.getContext('2d');
      if (ctx) {
        ctx.clearRect(0, 0, 16, 16);
        for (const [rx, ry, rw, rh] of crackPatterns[stage]) {
          ctx.fillStyle = 'rgba(18, 16, 14, 0.88)';
          ctx.fillRect(rx, ry, rw, rh);
          ctx.fillStyle = 'rgba(240, 232, 214, 0.22)';
          if (rx + 1 < 16 && ry + 1 < 16) ctx.fillRect(rx + 1, ry + 1, Math.max(1, rw - 1), 1);
        }
      }
      const tex = new THREE.CanvasTexture(c);
      tex.magFilter = THREE.NearestFilter;
      tex.minFilter = THREE.NearestFilter;
      tex.generateMipmaps = false;
      tex.needsUpdate = true;
      this.crackOverlayTextures.push(tex);
    }
    this.crackOverlayMat = new THREE.MeshBasicMaterial({
      map: this.crackOverlayTextures[0],
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    });
    this.crackOverlayMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(VOXEL_SIZE + 0.004, VOXEL_SIZE + 0.004),
      this.crackOverlayMat,
    );
    this.crackOverlayMesh.visible = false;
    this.crackOverlayMesh.renderOrder = 3;
    this.scene.add(this.crackOverlayMesh);

    // Instanced particle pool
    const pGeo = new THREE.BoxGeometry(1, 1, 1);
    const pMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.particleMesh = new THREE.InstancedMesh(pGeo, pMat, MAX_PARTICLES);
    this.particleMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.particleMesh.frustumCulled = false;
    for (let i = 0; i < MAX_PARTICLES; i++) {
      this.particles.push({ active: false, x: 0, y: -999, z: 0, vx: 0, vy: 0, vz: 0, life: 0, maxLife: 1, size: 0.05, gravity: 9.8, colorHex: 0xffffff });
      _m4.makeTranslation(0, -999, 0);
      this.particleMesh.setMatrixAt(i, _m4);
      this.particleMesh.setColorAt(i, _c.setHex(0xffffff));
    }
    this.scene.add(this.particleMesh);

    // Capped dark-red pixel-matched blood mist puff pool
    const mistCanvas = document.createElement('canvas');
    mistCanvas.width = 16;
    mistCanvas.height = 16;
    const mCtx = mistCanvas.getContext('2d');
    if (mCtx) {
      mCtx.clearRect(0, 0, 16, 16);
      for (let y = 0; y < 16; y++) {
        for (let x = 0; x < 16; x++) {
          const d = Math.hypot((x - 7.5) / 7.2, (y - 7.5) / 7.2);
          if (d < 1.0) {
            const hash = (((x * 73 + y * 151) & 15) / 15) * 0.25;
            const alpha = Math.max(0, (1 - d) * (1 - d) * 0.72 + hash * (1 - d));
            mCtx.fillStyle = `rgba(116, 14, 16, ${alpha.toFixed(2)})`;
            mCtx.fillRect(x, y, 1, 1);
          }
        }
      }
    }
    this.bloodMistTex = new THREE.CanvasTexture(mistCanvas);
    this.bloodMistTex.colorSpace = THREE.SRGBColorSpace;
    this.bloodMistTex.magFilter = THREE.NearestFilter;
    this.bloodMistTex.minFilter = THREE.NearestFilter;
    this.bloodMistTex.generateMipmaps = false;
    this.bloodMistTex.needsUpdate = true;
    for (let i = 0; i < MAX_BLOOD_MIST; i++) {
      const mMat = new THREE.SpriteMaterial({
        map: this.bloodMistTex,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const sprite = new THREE.Sprite(mMat);
      sprite.visible = false;
      this.scene.add(sprite);
      this.bloodMistSlots.push({
        sprite,
        active: false,
        x: 0, y: -999, z: 0,
        vx: 0, vy: 0, vz: 0,
        life: 0, maxLife: 0.4, baseScale: 0.4,
      });
    }

    // Falling conifer needles & leaves
    const leafGeo = new THREE.BoxGeometry(0.11, 0.018, 0.07);
    const leafMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.fallingLeafMesh = new THREE.InstancedMesh(leafGeo, leafMat, MAX_FALLING_LEAVES);
    this.fallingLeafMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.fallingLeafMesh.frustumCulled = false;
    for (let i = 0; i < MAX_FALLING_LEAVES; i++) {
      this.fallingLeaves.push({
        active: false, x: 0, y: -999, z: 0, vy: -0.6, phase: 0,
        spinX: 0, spinY: 0, spinZ: 0, rx: 0, ry: 0, rz: 0,
        life: 0, maxLife: 6, size: 1, colorHex: 0x5c7548,
      });
      _m4.makeTranslation(0, -999, 0);
      this.fallingLeafMesh.setMatrixAt(i, _m4);
      this.fallingLeafMesh.setColorAt(i, _c.setHex(0x5c7548));
    }
    this.scene.add(this.fallingLeafMesh);

    // Rain / snow particles
    const precipCount = this.isSoftwareGl ? 320 : 880;
    this.precipPositions = new Float32Array(precipCount * 3);
    for (let i = 0; i < precipCount; i++) {
      this.precipPositions[i * 3] = (Math.random() - 0.5) * 44;
      this.precipPositions[i * 3 + 1] = Math.random() * 18;
      this.precipPositions[i * 3 + 2] = (Math.random() - 0.5) * 44;
    }
    const precipGeo = new THREE.BufferGeometry();
    precipGeo.setAttribute('position', new THREE.BufferAttribute(this.precipPositions, 3));
    const precipMat = new THREE.PointsMaterial({ color: 0xdbe3ea, size: 0.11, transparent: true, opacity: 0.55 });
    this.precipPoints = new THREE.Points(precipGeo, precipMat);
    this.precipPoints.frustumCulled = false;
    this.scene.add(this.precipPoints);

    this.bindEvents();
    this.audio.setMasterVolume(this.settings.masterVolume);

    // Boot initial world across real progress stages so the loading bar paints smoothly before first frame
    void this.bootInitialWorldStaged(autostart);
  }

  private reportLoading(stage: string, detail: string, progress: number, done = false): void {
    this.onLoadingProgress?.({ stage, detail, progress: Math.max(0, Math.min(100, progress)), done });
  }

  private nextPaintTick(): Promise<void> {
    return new Promise((resolve) => {
      if (typeof requestAnimationFrame === 'function') {
        requestAnimationFrame(() => window.setTimeout(resolve, 0));
      } else {
        window.setTimeout(resolve, 0);
      }
    });
  }

  cancelLoadingToTitle(): void {
    this.bootCancelled = true;
    this.worldReady = true;
    this.mode = 'title';
    this.reportLoading('Cancelled', '', 100, true);
    this.emitHud();
  }

  private async bootInitialWorldStaged(autostart: boolean): Promise<void> {
    try {
      this.reportLoading('Textures & atmosphere', 'Building Wyoming material atlas...', 26);
      await this.nextPaintTick();
      if (this.disposed || this.bootCancelled) return;

      this.reportLoading('World & landmarks', 'Generating terrain, rivers & dry sites...', 48);
      await this.nextPaintTick();
      if (this.disposed || this.bootCancelled) return;

      this.setupWorldSession(
        {
          seed: 430720,
          weatherPreset: 'clear',
          startingBiome: 'sage_plains',
          playMode: 'survival',
          characterName: 'Crash Survivor',
          worldName: 'Highline Valley',
        },
        true,
      );
      if (this.disposed || this.bootCancelled) return;

      this.reportLoading('Nearby chunks', 'Meshing spawn area & horizon rings...', 74);
      await this.nextPaintTick();
      if (this.disposed || this.bootCancelled) return;

      // Fast playable radius first; outer ring streams in background while playing
      this.remeshNearbyPlayableChunks(this.isSoftwareGl ? 34 : 46);
      this.updateDistantLodRings(true);
      this.syncWorldPointLights(true);
      this.syncCampfireMeshes(true);
      this.furnitureRenderer.updateVisibility(this.isSubchunkReadyForProps);
      this.propsRenderer.updateVisibility(this.isSubchunkReadyForProps);

      this.reportLoading('Shader warmup', 'Precompiling materials for smooth FPS...', 92);
      await this.nextPaintTick();
      if (this.disposed || this.bootCancelled) return;

      if (!this.isSoftwareGl) {
        try {
          this.renderer.compile(this.scene, this.camera);
        } catch {
          // Ignore headless compile errors
        }
      }

      if (autostart && !this.bootCancelled) {
        this.mode = 'playing';
        this.audio.stopTitleMusic();
      }
      this.worldReady = true;
      this.emitHud();
      this.reportLoading('Ready', 'Welcome to Highline Valley', 100, true);
      this.lastFrameMs = performance.now();
      this.loop(this.lastFrameMs);
    } catch {
      this.worldReady = true;
      this.reportLoading('Ready', '', 100, true);
    }
  }

  private getPresetConfig(preset: GraphicsPreset): {
    pixelRatioCap: number;
    shadowsDefault: boolean;
    shadowRes: number;
    shadowSpan: number;
    defaultRenderDist: number;
    cloudQuality: 'off' | 'low' | 'medium' | 'high';
    maxWorldLights: number;
    cutoutShadowDistSq: number;
  } {
    switch (preset) {
      case 'low':
        return {
          pixelRatioCap: 1.0,
          shadowsDefault: false,
          shadowRes: 512,
          shadowSpan: 64,
          defaultRenderDist: 4,
          cloudQuality: 'low',
          maxWorldLights: 2,
          cutoutShadowDistSq: 0,
        };
      case 'medium':
        return {
          pixelRatioCap: 1.15,
          shadowsDefault: true,
          shadowRes: 1024,
          shadowSpan: 72,
          defaultRenderDist: 5,
          cloudQuality: 'medium',
          maxWorldLights: 3,
          cutoutShadowDistSq: 20 * 20,
        };
      case 'ultra':
        return {
          pixelRatioCap: 1.5,
          shadowsDefault: true,
          shadowRes: 2048,
          shadowSpan: 96,
          defaultRenderDist: 8,
          cloudQuality: 'high',
          maxWorldLights: 4,
          cutoutShadowDistSq: 36 * 36,
        };
      case 'high':
      default:
        return {
          pixelRatioCap: 1.35,
          shadowsDefault: true,
          shadowRes: 1024,
          shadowSpan: 80,
          defaultRenderDist: 6,
          cloudQuality: 'high',
          maxWorldLights: 4,
          cutoutShadowDistSq: 28 * 28,
        };
    }
  }

  private loadSavedSettings(): void {
    try {
      const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<GameSettings> & { graphicsPreset?: string };
        const rawPreset = parsed.graphicsPreset as string | undefined;
        // Migrate legacy preset names cleanly
        if (rawPreset === 'performance') parsed.graphicsPreset = 'low';
        else if (rawPreset === 'balanced') parsed.graphicsPreset = 'medium';
        if (
          parsed.graphicsPreset !== 'low' &&
          parsed.graphicsPreset !== 'medium' &&
          parsed.graphicsPreset !== 'high' &&
          parsed.graphicsPreset !== 'ultra'
        ) {
          parsed.graphicsPreset = DEFAULT_GAME_SETTINGS.graphicsPreset;
        }
        this.settings = { ...DEFAULT_GAME_SETTINGS, ...parsed } as GameSettings;
      }
    } catch {
      // ignore storage errors
    }
  }

  private persistSettings(): void {
    try {
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(this.settings));
    } catch {
      // ignore
    }
  }

  getSettings(): GameSettings {
    return { ...this.settings, fullscreen: Boolean(document.fullscreenElement) };
  }

  private isSubchunkReadyForProps = (cx: number, cy: number, cz: number): boolean => {
    const k = chunkId(cx, cy, cz);
    if (this.world.dirtyKeys.has(k)) return false;
    return this.subchunkMeshes.has(k);
  };

  updateSettings(patch: Partial<GameSettings>): void {
    const prevRenderDist = this.settings.renderDistanceChunks;
    const prevPreset = this.settings.graphicsPreset;
    this.settings = { ...this.settings, ...patch };
    if (patch.graphicsPreset && patch.graphicsPreset !== prevPreset) {
      const presetDefaults = this.getPresetConfig(patch.graphicsPreset);
      this.settings.shadowsEnabled = presetDefaults.shadowsDefault;
      if (typeof patch.renderDistanceChunks !== 'number') {
        this.settings.renderDistanceChunks = presetDefaults.defaultRenderDist;
      }
    }
    if (typeof patch.renderDistanceChunks === 'number') {
      this.settings.renderDistanceChunks = Math.max(4, Math.min(10, Math.round(patch.renderDistanceChunks)));
    }
    const pCfg = this.getPresetConfig(this.settings.graphicsPreset);
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, pCfg.pixelRatioCap));
    this.skyAndClouds.setCloudQuality(this.isSoftwareGl ? 'low' : pCfg.cloudQuality);
    this.audio.setMasterVolume(this.settings.masterVolume);
    const useShadows = !this.isSoftwareGl && this.settings.shadowsEnabled && this.settings.graphicsPreset !== 'low';
    this.renderer.shadowMap.enabled = useShadows;
    this.sunLight.castShadow = useShadows;
    const halfSpan = pCfg.shadowSpan * 0.5;
    this.sunLight.shadow.camera.left = -halfSpan;
    this.sunLight.shadow.camera.right = halfSpan;
    this.sunLight.shadow.camera.top = halfSpan;
    this.sunLight.shadow.camera.bottom = -halfSpan;
    this.sunLight.shadow.camera.updateProjectionMatrix();
    if (this.sunLight.shadow.mapSize.x !== pCfg.shadowRes) {
      this.sunLight.shadow.mapSize.set(pCfg.shadowRes, pCfg.shadowRes);
      if (this.sunLight.shadow.map) {
        this.sunLight.shadow.map.dispose();
        this.sunLight.shadow.map = null;
      }
    }
    this.dirtyShadow = true;
    this.renderer.shadowMap.needsUpdate = useShadows;
    this.syncWorldPointLights(true);
    if (this.genWorld && this.settings.renderDistanceChunks !== prevRenderDist) {
      const r = this.settings.renderDistanceChunks ?? 6;
      const cx = this.mode === 'title' ? this.genWorld.crashBeacon.x : this.player.x;
      const cz = this.mode === 'title' ? this.genWorld.crashBeacon.z : this.player.z;
      const res = this.genWorld.streamAround(cx, cz, r, r + 5, 16);
      for (const evicted of res.evictedChunkKeys) {
        this.removeSubchunkMeshes(evicted);
      }
      this.remeshAllDirtySubchunks();
      this.furnitureRenderer.updateVisibility(this.isSubchunkReadyForProps);
      this.propsRenderer.updateVisibility(this.isSubchunkReadyForProps);
      this.lastLodVx = Number.NaN;
      this.updateDistantLodRings(true, cx, cz);
    }
    this.persistSettings();
    this.emitHud();
  }

  toggleFullscreen(): void {
    try {
      if (!document.fullscreenElement) {
        const p = document.documentElement.requestFullscreen?.();
        if (p && typeof p.catch === 'function') p.catch(() => {});
      } else {
        const p = document.exitFullscreen?.();
        if (p && typeof p.catch === 'function') p.catch(() => {});
      }
    } catch {
      // ignore fullscreen restrictions
    }
  }

  getWytexArchive(): DecodedWytexArchive {
    return this.wytexArchive;
  }

  getTilePreviews(): string[] {
    return this.tilePreviews;
  }

  getSavedCharacters(): SavedCharacterProfile[] {
    return loadCharacterProfiles();
  }

  getSavedWorlds(): SavedWorldSlot[] {
    return loadWorldSlots();
  }

  deleteSavedCharacter(id: string): SavedCharacterProfile[] {
    return deleteCharacterProfile(id);
  }

  deleteSavedWorld(id: string): SavedWorldSlot[] {
    return deleteWorldSlot(id);
  }

  saveCurrentCharacter(): string {
    const profile: SavedCharacterProfile = {
      id: this.characterProfileId,
      name: this.characterName || 'Frontier Survivor',
      savedAtIso: new Date().toISOString(),
      bio: JSON.parse(JSON.stringify(this.player.bio)),
      skills: JSON.parse(JSON.stringify(this.skills)),
      equipables: JSON.parse(JSON.stringify(this.equipables)),
      equippedGear: cloneEquippedGear(this.equippedGear),
      outfitHex: this.playerOutfitHex,
      inventory: JSON.parse(JSON.stringify(this.inventory)),
      pouch: { ...this.pouch },
      ownedWeaponCodes: [...this.ownedWeaponCodes],
      ammoReserves: { ...this.ammoReserves },
      psilocybinPermanentBonus: this.psilocybinPermanentBonus,
    };
    saveCharacterProfile(profile);
    this.pushBanner(`Character "${profile.name}" saved.`);
    this.emitHud();
    return profile.id;
  }

  saveCurrentWorld(): string {
    const slot: SavedWorldSlot = {
      id: this.worldSlotId,
      name: this.worldName || `Valley ${this.genWorld.seed}`,
      savedAtIso: new Date().toISOString(),
      seed: this.genWorld.seed,
      startingBiome: this.startingBiome,
      weatherPreset: this.climate.preset,
      dayCount: this.climate.dayCount,
      timeOfDay: this.climate.timeOfDayHours,
      playerX: this.player.x,
      playerY: this.player.y,
      playerZ: this.player.z,
      playerYaw: this.player.yaw,
      discoveredChunks: Array.from(this.discoveredCells),
      discoveredPoiIds: Array.from(this.discoveredPoiIds),
      completedQuestIds: this.quests.filter((q) => q.status === 'completed').map((q) => q.id),
      activeQuestIds: this.quests.filter((q) => q.status === 'active').map((q) => q.id),
      voxelDeltas: this.voxelDeltas.slice(-3500),
    };
    saveWorldSlot(slot);
    this.pushBanner(`World "${slot.name}" saved (${slot.voxelDeltas.length} edits).`);
    this.emitHud();
    return slot.id;
  }

  private setupWorldSession(
    opts: {
      seed: number;
      weatherPreset: WeatherPreset;
      startingBiome: BiomeId;
      playMode: PlayMode;
      difficulty?: DifficultyMode;
      characterName: string;
      worldName: string;
      savedChar?: SavedCharacterProfile | null;
      savedWorld?: SavedWorldSlot | null;
    },
    deferMeshing = false,
  ): void {
    this.clearMeshes();

    this.playMode = opts.playMode;
    this.difficulty = opts.difficulty ?? 'frontier';
    this.startingBiome = opts.startingBiome;
    this.characterName = opts.characterName || 'Crash Survivor';
    this.worldName = opts.worldName || 'Highline Valley';
    this.characterProfileId = opts.savedChar?.id ?? `char_${Date.now().toString(36)}`;
    this.worldSlotId = opts.savedWorld?.id ?? `world_${Date.now().toString(36)}`;

    this.genWorld = generateWyomingWorld(opts.seed, opts.weatherPreset, opts.startingBiome);
    this.world = this.genWorld.world;
    this.climate = this.genWorld.climate;
    if (opts.savedWorld) {
      this.climate.dayCount = opts.savedWorld.dayCount;
      this.climate.timeOfDayHours = opts.savedWorld.timeOfDay;
      applyWeatherPreset(this.climate, opts.savedWorld.weatherPreset, true);
    }

    // Reapply saved world voxel edits cleanly
    this.voxelDeltas = opts.savedWorld ? [...opts.savedWorld.voxelDeltas] : [];
    for (const d of this.voxelDeltas) {
      this.world.ensureColumn(Math.floor(d.vx / 16), Math.floor(d.vz / 16));
      this.world.setBlock(d.vx, d.vy, d.vz, d.blockId, false);
    }

    this.discoveredCells = new Set(opts.savedWorld?.discoveredChunks ?? []);
    this.discoveredPoiIds = new Set(opts.savedWorld?.discoveredPoiIds ?? ['poi_0']);

    this.quests = createInitialQuests();
    if (opts.savedWorld) {
      for (const q of this.quests) {
        if (opts.savedWorld.completedQuestIds.includes(q.id)) {
          q.status = 'completed';
          q.currentCount = q.targetCount;
        } else if (opts.savedWorld.activeQuestIds.includes(q.id)) {
          q.status = 'active';
        }
      }
    }

    const sx = opts.savedWorld?.playerX ?? this.genWorld.spawn.x;
    const sy = opts.savedWorld?.playerY ?? this.genWorld.spawn.y;
    const sz = opts.savedWorld?.playerZ ?? this.genWorld.spawn.z;
    const syaw = opts.savedWorld?.playerYaw ?? this.genWorld.spawn.yaw;

    this.player = createInitialCharacter(sx, sy, sz, syaw);

    if (opts.savedChar) {
      this.player.bio = JSON.parse(JSON.stringify(opts.savedChar.bio));
      this.player.bio.alive = true;
      this.skills = JSON.parse(JSON.stringify(opts.savedChar.skills));
      this.equipables = JSON.parse(JSON.stringify(opts.savedChar.equipables));
      this.equippedGear = opts.savedChar.equippedGear
        ? cloneEquippedGear(opts.savedChar.equippedGear)
        : createInitialEquippedGear();
      if (typeof opts.savedChar.outfitHex === 'number') {
        this.playerOutfitHex = opts.savedChar.outfitHex;
      }
      this.inventory = JSON.parse(JSON.stringify(opts.savedChar.inventory));
      this.pouch = { ...opts.savedChar.pouch };
      this.ownedWeaponCodes = [...opts.savedChar.ownedWeaponCodes];
      this.ammoReserves = { ...opts.savedChar.ammoReserves };
      this.psilocybinPermanentBonus = opts.savedChar.psilocybinPermanentBonus ?? 0;
    } else if (this.playMode === 'creative') {
      this.skills = createInitialSkills();
      this.equippedGear = {
        head: makeGearInstance('ballistic_helmet'),
        face: makeGearInstance('respirator_mask'),
        vest: makeGearInstance('guard_plate'),
        jacket: makeGearInstance('leather_duster'),
        pants: makeGearInstance('cargo_pants'),
        boots: makeGearInstance('combat_boots'),
        backpack: makeGearInstance('alpine_pack'),
        watch: makeGearInstance('field_wristwatch'),
        trinket1: null,
        trinket2: null,
        trinket3: null,
        trinket4: null,
      };
      this.equipables = {
        watchEquipped: true,
        backpackTier: 'alpine_pack',
        armorTier: 'plate_carrier',
        activeLight: 'flashlight',
        ownedLights: ['flashlight', 'hand_torch', 'glowstick_green', 'glowstick_amber'],
        lightOn: false,
      };
      this.inventory = createStarterInventory(32);
      this.pouch = {
        wood: 99, sticks: 99, lumber: 99, stone: 99, iron: 99, coal: 99, lead: 99, brass: 99,
        glassPanes: 99, berries: 20, rawVenison: 12, rawPoultry: 12, cookedMeat: 12,
        yarrowHerbs: 20, hemp: 20, mushrooms: 8, hide: 20, feathers: 30, cloth: 40,
        thatch: 40, flint: 40, fat: 20, bone: 20, seasonedWood: 40,
      };
      this.ownedWeaponCodes = [
        'wpn_ranch_3006_bolt', 'wpn_300blk_suppressed', 'wpn_12ga_pump',
        'wpn_3030_lever', 'wpn_357_revolver', 'wpn_ar15_556',
        'wpn_9mm_pistol', 'wpn_mp5_smg', 'wpn_akm_762', 'wpn_hunting_bow',
      ];
      for (const code of this.ownedWeaponCodes) {
        addItemToGrid(this.inventory.slots, makeWeaponInventoryItem(code, FIREARM_DISPLAY_LABELS[code] ?? code));
      }
      this.ammoReserves = {
        rifle3006: 120, carbine300blk: 160, shotgun12ga: 80, pistol9mm: 180, rimfire22: 120, arrows: 60,
      };
      addItemToGrid(this.inventory.slots, makeBlockInventoryItem(BLOCK_IDS.PINE_LUMBER_WALL, 64));
      addItemToGrid(this.inventory.slots, makeBlockInventoryItem(BLOCK_IDS.PINE_STAIRS, 32));
      addItemToGrid(this.inventory.slots, makeBlockInventoryItem(BLOCK_IDS.WOOD_LADDER, 32));
    } else {
      // Plane crash survival start: ONLY Crowbar + 1 emergency bandage, Empty Hands first on hotbar!
      this.skills = createInitialSkills();
      this.equippedGear = createInitialEquippedGear();
      this.equipables = createInitialEquipables();
      this.inventory = createStarterInventory(12);
      this.pouch = createStartingPouch();
      this.ownedWeaponCodes = [];
      this.ammoReserves = { rifle3006: 0, carbine300blk: 0, shotgun12ga: 0, pistol9mm: 0, rimfire22: 0, arrows: 0 };
      this.psilocybinPermanentBonus = 0;
    }

    const syncedStats = syncLegacyEquipablesFromGear(
      this.equipables,
      this.equippedGear,
      this.skills.endurance.level,
    );
    const capOverflow = resizeInventoryCapacity(this.inventory, syncedStats.inventoryCapacity);
    this.handleGearOverflowItems(capOverflow);

    // Initialize runtime magazines for all 13 catalog weapons
    this.weaponsByCode = {};
    for (const item of MASTER_CATALOG) {
      if (item.category === 'weapons_ammo' && item.firearm) {
        const ammoKey = getWeaponAmmoKey(item.code);
        this.weaponsByCode[item.code] = {
          code: item.code,
          name: FIREARM_DISPLAY_LABELS[item.code] ?? item.name,
          caliber: item.firearm.caliber,
          ammoInMag: this.playMode === 'creative' ? item.firearm.magCapacity : Math.min(2, item.firearm.magCapacity),
          magCapacity: item.firearm.magCapacity,
          chambered: true,
          reserveAmmo: this.ammoReserves[ammoKey] ?? 0,
          jammed: false,
          fouling: 0,
          fireCooldown: 0,
          reloadTimer: 0,
          suppressed: item.firearm.suppressed,
          subsonic: item.firearm.subsonic,
        };
      }
    }

    const moon = getMoonPhase(this.climate.dayCount);
    const diffHpMult = this.difficulty === 'scavenger' ? 0.8 : this.difficulty === 'hardcore' ? 1.25 : 1.0;
    this.infected = [
      ...spawnWyomingInfected(this.world, sx, sz, this.genWorld.seed, moon.zombieHpMult * diffHpMult),
      ...spawnUndergroundGhouls(this.genWorld.ghoulCaves, moon.zombieHpMult * diffHpMult),
      ...spawnSuburbInfected(
        this.world,
        this.genWorld.suburbZones.map((z) => ({ x: z.x, z: z.z, radius: 18 })),
        moon.zombieHpMult * diffHpMult,
      ),
    ];
    applyMoonPhaseHpScaling(this.infected, moon.zombieHpMult * diffHpMult);

    // Enforce >= 65m hostile-free safe perimeter around plane crash at session start
    const safeRaiderCamps = this.genWorld.raiderCamps
      .filter((c) => Math.hypot(c.x - sx, c.z - sz) >= 65)
      .map((c) => ({ x: c.x, z: c.z, count: 2 }));
    this.raiders = spawnRaidersAtCamps(this.world, safeRaiderCamps, diffHpMult);

    const townPoi = this.genWorld.pois.find((p) => p.kind === 'town');
    this.npcs = townPoi ? spawnFrontierTownNpcs(this.world, townPoi.x, townPoi.z) : [];

    const eco = spawnWyomingWildlife(this.world, this.genWorld.seed, sx, sz);
    this.wildlife = eco.animals;
    this.birds = eco.birds;
    this.worldLoot = [...this.genWorld.worldLoot];
    this.containers = [...this.genWorld.containers];
    this.props = [...this.genWorld.props];

    // Rare exploration trail bicycles ONLY far out in the frontier (>= 88m from crash, NEVER handed at spawn or on roofs!)
    const bikeSpots: Array<{ x: number; z: number }> = [];
    const tryAddBikeSpot = (bx: number, bz: number) => {
      if (Math.hypot(bx - sx, bz - sz) < 88) return;
      if (bikeSpots.some((s) => Math.hypot(s.x - bx, s.z - bz) < 42)) return;
      bikeSpots.push({ x: bx, z: bz });
    };
    if (townPoi) tryAddBikeSpot(townPoi.x + 15, townPoi.z + 12);
    const ranchPoi = this.genWorld.pois.find((p) => p.kind === 'ranch');
    if (ranchPoi) tryAddBikeSpot(ranchPoi.x - 16, ranchPoi.z + 15);
    const suburbPoi = this.genWorld.pois.find((p) => p.kind === 'suburb' || p.kind === 'watchtower');
    if (suburbPoi) tryAddBikeSpot(suburbPoi.x + 14, suburbPoi.z - 14);
    if (bikeSpots.length < 2) {
      tryAddBikeSpot(sx - 104, sz + 78);
      tryAddBikeSpot(sx + 98, sz - 92);
    }
    this.bicycles = spawnWorldBicycles(this.world, bikeSpots.slice(0, 3));
    this.mountedBikeId = null;
    this.bikeHeadYawOffset = 0;
    this.bikeSteerInput = 0;
    this.activeSearch = null;
    this.vehicleContainers.clear();
    this.openedSearchKeys.clear();

    this.projectiles.length = 0;
    this.detachedBodies.length = 0;
    this.soundStimuli.length = 0;
    this.scentNodes.length = 0;
    this.detectionArcs = [];
    this.chatterLines = [];
    this.inCave = false;
    this.audio.setCaveAcoustics(false);
    this.sleepTimer = 0;
    this.sleepFadeAlpha = 0;
    this.sleepAdvanced = false;
    this.mantleTimer = 0;
    this.lastLodVx = Number.NaN;
    this.lastLodVz = Number.NaN;
    this.openLootTarget = null;
    this.openLootRef = null;
    this.activeNpcDialogue = null;
    this.inspectedNote = null;
    this.kills = 0;
    this.miningTargetKey = null;
    this.miningElapsed = 0;
    this.feedLog.length = 0;

    this.rebuildHotbarWheel();
    this.activeHotbarIndex = 0;
    this.viewmodel.setMode(this.hotbarWheel[0]?.meleeId ?? 'empty_hand');

    // Mesh all subchunks inside the active draw radius immediately unless caller stages it for progress UI
    if (!deferMeshing) {
      this.remeshAllDirtySubchunks();
      this.updateDistantLodRings(true);
      this.syncWorldPointLights(true);
    }

    this.infectedRenderer.sync(this.infected);
    this.wildlifeRenderer.sync(this.wildlife, this.birds);
    this.lootRenderer.sync(this.worldLoot, this.player.x, this.player.z, this.simTime);
    this.furnitureRenderer.sync(this.containers, this.isSubchunkReadyForProps);
    this.propsRenderer.sync(this.props, this.isSubchunkReadyForProps);
    this.syncExtraColliders();
    this.lastCampfireCount = -1;
    if (!deferMeshing) this.syncCampfireMeshes(true);
    this.doorRenderer.syncAndAnimate(this.world, this.player.x, this.player.z, 1.0);
    this.raiderRenderer.sync(this.raiders);
    this.npcRenderer.sync(this.npcs, this.quests, this.player.x, this.player.z, 0);
    this.bicycleRenderer.sync(this.bicycles);

    this.decalManager.clearBlood();
    this.decalManager.loadWallDecals(this.genWorld.wallDecals);

    this.updateDiscoveryAroundPlayer();
    this.pushFeed(
      this.playMode === 'creative'
        ? `Creative Sandbox ready in ${BIOME_LABELS[this.startingBiome]}.`
        : 'Bush plane went down. Search crash luggage [F] & pry crates with your Crowbar.',
    );
  }

  startFromDeployment(config: StartDeploymentConfig): void {
    const savedChars = loadCharacterProfiles();
    const savedWorlds = loadWorldSlots();
    const savedChar = config.characterProfileId ? savedChars.find((c) => c.id === config.characterProfileId) ?? null : null;
    const savedWorld = config.worldSlotId ? savedWorlds.find((w) => w.id === config.worldSlotId) ?? null : null;

    const seed = savedWorld?.seed ?? (Math.floor(Math.random() * 899999) + 100000);
    this.setupWorldSession({
      seed,
      weatherPreset: config.weatherPreset,
      startingBiome: savedWorld?.startingBiome ?? config.startingBiome,
      playMode: config.playMode,
      difficulty: (config as StartDeploymentConfig & { difficulty?: DifficultyMode }).difficulty ?? 'frontier',
      characterName: config.characterName,
      worldName: config.worldName,
      savedChar,
      savedWorld,
    });

    const maybeOutfit = (config as StartDeploymentConfig & { outfitHex?: number }).outfitHex;
    if (typeof maybeOutfit === 'number' && !savedChar?.outfitHex) {
      this.setPlayerOutfitHex(maybeOutfit);
    }

    this.audio.unlock();
    this.audio.stopTitleMusic();
    this.mode = 'playing';
    this.externalModalOpen = false;
    this.acquirePointerLock();
    this.pushBanner(
      config.playMode === 'creative'
        ? 'CREATIVE SANDBOX'
        : `${BIOME_LABELS[this.startingBiome]} · Survive the Valley`,
    );
    this.emitHud();
  }

  respawnAtCrash(): void {
    this.player.bio.alive = true;
    this.player.bio.bloodMl = 5000;
    this.player.bio.coreTempC = 37.0;
    this.player.bio.stamina = 100;
    this.player.bio.radiationMsv = 0;
    for (const z of Object.values(this.player.bio.zones)) {
      z.hp = 100;
      z.bleeding = 0;
      z.fractured = false;
    }
    this.player.oxygenPct = 100;
    this.player.x = this.genWorld.spawn.x;
    this.player.y = this.genWorld.spawn.y;
    this.player.z = this.genWorld.spawn.z;
    this.player.vx = 0;
    this.player.vy = 0;
    this.player.vz = 0;
    this.mode = 'playing';
    this.externalModalOpen = false;
    this.acquirePointerLock();
    if (this.mpClient?.getStatus() === 'connected') {
      this.mpClient.send({ type: 'respawn' });
    }
    this.pushBanner('Woke at the Crash Clearing');
    this.emitHud();
  }

  // =========================================================================
  // Multiplayer Connection & Sync Orchestration
  // =========================================================================

  isMultiplayerConnected(): boolean {
    return this.mpClient?.getStatus() === 'connected';
  }

  getMultiplayerJoinAddress(): string {
    return this.mpClient?.getJoinLabel() || this.mpPendingJoinLabel || '';
  }

  connectMultiplayer(opts: {
    address: string;
    playerName: string;
    outfitHex: number;
    playMode?: PlayMode;
    joinLabel?: string;
    onStatus?: (status: MpConnectionStatus, detail?: string) => void;
  }): void {
    this.disconnectMultiplayer(false);
    this.playerOutfitHex = opts.outfitHex;
    this.mpPendingJoinLabel = opts.joinLabel || opts.address.trim();

    this.mpClient = new HighlineMpClient({
      onStatus: (status, detail) => {
        opts.onStatus?.(status, detail);
        if (status === 'disconnected' || status === 'error') {
          this.remotePlayerRenderer.clear();
          this.mpSleepRequested = false;
          this.mpContainerId = null;
          if (this.mode === 'playing' && status === 'disconnected') {
            this.pushBanner('Disconnected from multiplayer server.');
          }
          if (this.worldReady) this.emitHud();
        }
      },
      onWelcome: (msg) => {
        this.mpSuppressNetEmit = true;
        try {
          this.setupWorldSession({
            seed: msg.config.seed,
            weatherPreset: msg.weatherPreset,
            startingBiome: msg.config.startingBiome,
            playMode: opts.playMode ?? msg.config.playMode,
            difficulty: msg.config.difficulty,
            characterName: opts.playerName,
            worldName: msg.config.worldName,
          });
          this.climate.timeOfDayHours = msg.timeOfDayHours;
          this.climate.dayCount = msg.dayCount;

          // Apply late-join voxel deltas cleanly
          for (const d of msg.voxelDeltas) {
            this.applyRemoteVoxelDelta(d);
          }
          // Apply authoritative door states
          for (const dr of msg.doors) {
            this.applyRemoteDoorState(dr);
          }
          // Remove already-picked world loot idempotently
          const pickedSet = new Set(msg.pickedLootIds);
          for (const item of this.worldLoot) {
            if (pickedSet.has(String(item.id))) item.pickedUp = true;
          }
          this.lootRenderer.sync(this.worldLoot, msg.spawn.x, msg.spawn.z, this.simTime);

          // Apply saved container states
          for (const cs of msg.containerStates) {
            const cnt = this.findContainerById(cs.containerId);
            if (cnt) {
              cnt.slots = cs.slots.map((s) => (s ? { ...s } : null));
              cnt.opened = true;
            }
          }

          this.player.x = msg.spawn.x;
          this.player.y = msg.spawn.y;
          this.player.z = msg.spawn.z;
          this.player.yaw = msg.spawn.yaw;
          this.player.vx = 0;
          this.player.vy = 0;
          this.player.vz = 0;

          this.remotePlayerRenderer.syncState(msg.players, msg.playerId);
          this.mpSleepRequested = false;
          this.mpContainerId = null;
          this.sleepTimer = 0;
          this.sleepFadeAlpha = 0;
          this.remeshAllDirtySubchunks();

          this.audio.unlock();
          this.audio.stopTitleMusic();
          this.mode = 'playing';
          this.externalModalOpen = false;
          this.acquirePointerLock();
          this.pushBanner(`Connected to ${msg.config.worldName} (${msg.players.length} survivor${msg.players.length === 1 ? '' : 's'})`);
          this.emitHud();
        } finally {
          this.mpSuppressNetEmit = false;
        }
      },
      onSnapshot: (msg) => {
        const localId = this.mpClient?.getPlayerId() ?? null;
        this.remotePlayerRenderer.syncState(msg.players, localId);
        // Smoothly keep server clock & day count synced
        if (!this.sleepTimer) {
          this.climate.dayCount = msg.dayCount;
          const diff = msg.timeOfDayHours - this.climate.timeOfDayHours;
          if (Math.abs(diff) > 0.25 && Math.abs(diff) < 20) {
            this.climate.timeOfDayHours = msg.timeOfDayHours;
          } else {
            this.climate.timeOfDayHours += diff * 0.2;
          }
        }
      },
      onPlayerJoin: (p) => {
        this.pushFeed(`${p.name} joined the valley.`);
        this.emitHud();
      },
      onPlayerLeave: (_id, name) => {
        this.pushFeed(`${name} left the valley.`);
        this.emitHud();
      },
      onVoxelDelta: (delta, byPlayerId) => {
        if (byPlayerId === this.mpClient?.getPlayerId()) return;
        this.applyRemoteVoxelDelta(delta);
        this.remeshAllDirtySubchunks();
      },
      onCollapse: (msg) => {
        this.mpSuppressNetEmit = true;
        try {
          for (const v of msg.event.removedVoxels) {
            this.world.setBlock(v.vx, v.vy, v.vz, BLOCK_IDS.AIR, true);
            this.recordVoxelDelta(v.vx, v.vy, v.vz, BLOCK_IDS.AIR);
          }
          this.remeshAllDirtySubchunks();
        } finally {
          this.mpSuppressNetEmit = false;
        }
      },
      onDoorToggle: (door, byPlayerId) => {
        if (byPlayerId === this.mpClient?.getPlayerId()) return;
        this.applyRemoteDoorState(door);
        this.remeshAllDirtySubchunks();
      },
      onContainerLock: (containerId, byPlayerId, denied) => {
        const localId = this.mpClient?.getPlayerId();
        if (denied && byPlayerId !== localId) {
          if (this.mpContainerId === containerId) {
            this.mpContainerId = null;
            this.openLootTarget = null;
            this.openLootRef = null;
            this.acquirePointerLock();
            this.pushBanner('Another survivor is currently looting that container.');
            this.emitHud();
          }
        }
      },
      onContainerUpdate: (containerId, slots) => {
        const cnt = this.findContainerById(containerId);
        if (cnt) {
          cnt.slots = slots.map((s) => (s ? { ...s } : null));
          cnt.opened = true;
        }
        if (this.openLootTarget && this.openLootTarget.targetId === containerId && this.openLootRef) {
          this.openLootRef.grid = slots.map((s) => (s ? { ...s } : null));
          this.openLootTarget.slots = [...this.openLootRef.grid];
          this.emitHud();
        }
      },
      onLootPicked: (lootId, byPlayerId, accepted) => {
        if (!accepted && byPlayerId === this.mpClient?.getPlayerId()) return;
        const item = this.worldLoot.find((l) => String(l.id) === lootId);
        if (item && !item.pickedUp) {
          item.pickedUp = true;
          this.lootRenderer.sync(this.worldLoot, this.player.x, this.player.z, this.simTime);
        }
      },
      onProjectile: (proj) => {
        if (proj.ownerId === this.mpClient?.getPlayerId()) return;
        const dirLen = Math.hypot(proj.dx, proj.dy, proj.dz) || 1;
        this.projectiles.push({
          id: -Math.floor(Math.random() * 1000000) - 1,
          x: proj.x,
          y: proj.y,
          z: proj.z,
          prevX: proj.x,
          prevY: proj.y,
          prevZ: proj.z,
          vx: (proj.dx / dirLen) * 190,
          vy: (proj.dy / dirLen) * 190,
          vz: (proj.dz / dirLen) * 190,
          bulletMassKg: 0.0095,
          ballisticCoeff: 0.36,
          armorPenClass: 0,
          supersonic: !proj.suppressed,
          age: 0,
          alive: true,
          ricocheted: false,
        });
        const dist = Math.hypot(proj.x - this.player.x, proj.z - this.player.z);
        if (dist < 110) {
          const bearingDeg = computeRelativeBearingDeg(proj.x, proj.z, this.player.x, this.player.z, this.player.yaw);
          const isShotgun = proj.weaponCode.includes('shotgun') || proj.weaponCode.includes('870');
          this.audio.playNpcGunshot(
            dist,
            bearingDeg,
            Boolean(proj.suppressed),
            isShotgun,
            'semi',
          );
        }
      },
      onPlayerDamage: (msg) => {
        if (msg.targetId === this.mpClient?.getPlayerId() && this.playMode !== 'creative') {
          applyPlayerTrauma(this.player, 'thorax', Math.min(35, msg.damage), 0.15, 0);
          this.damageFlashTimer = 0.35;
          this.trauma = Math.min(1, this.trauma + 0.3);
          this.emitHud();
        }
      },
      onSleepState: (status, wakeupHours) => {
        if (wakeupHours !== undefined) {
          this.mpSleepRequested = false;
          this.sleepTimer = 0;
          this.sleepFadeAlpha = 0;
          this.climate.dayCount += 1;
          this.climate.timeOfDayHours = wakeupHours;
          this.player.bio.stamina = 100;
          this.player.bio.coreTempC = Math.max(this.player.bio.coreTempC, 36.8);
          for (const z of Object.values(this.player.bio.zones)) {
            z.hp = Math.min(100, z.hp + 35);
          }
          this.pushBanner(`Morning — all survivors rested (Day ${this.climate.dayCount}).`);
        } else if (status.sleeping > 0) {
          this.pushFeed(`${status.sleeping}/${status.total} players sleeping...`);
        }
        this.emitHud();
      },
      onPlayerRespawn: (msg) => {
        if (msg.playerId === this.mpClient?.getPlayerId()) {
          this.player.x = msg.x;
          this.player.y = msg.y;
          this.player.z = msg.z;
          this.player.yaw = msg.yaw;
        }
      },
      onChat: (speaker, text) => {
        this.pushFeed(`${speaker}: ${text}`);
        this.emitHud();
      },
    });

    this.mpClient.connect({
      ...opts,
      gear: serializeNetGearSignature(this.equippedGear),
    });
  }

  disconnectMultiplayer(emitStatus = true): void {
    if (this.mpContainerId && this.mpClient?.getStatus() === 'connected') {
      this.mpClient.send({ type: 'container_close', containerId: this.mpContainerId });
    }
    this.mpContainerId = null;
    this.mpSleepRequested = false;
    this.mpPendingJoinLabel = '';
    if (this.mpClient) {
      this.mpClient.disconnect(emitStatus);
      this.mpClient = null;
    }
    if (this.remotePlayerRenderer) {
      this.remotePlayerRenderer.clear();
    }
  }

  sendMpChat(text: string): void {
    if (this.mpClient?.getStatus() === 'connected') {
      this.mpClient.send({ type: 'chat', text });
    }
  }

  private findContainerById(id: string): WorldContainer | undefined {
    const worldCnt = this.containers.find((c) => c.id === id);
    if (worldCnt) return worldCnt;
    return this.vehicleContainers.get(id);
  }

  private applyRemoteVoxelDelta(d: NetVoxelDelta): void {
    this.mpSuppressNetEmit = true;
    try {
      this.world.ensureColumn(Math.floor(d.vx / 16), Math.floor(d.vz / 16));
      this.world.setBlock(d.vx, d.vy, d.vz, d.blockId, true);
      this.recordVoxelDelta(d.vx, d.vy, d.vz, d.blockId);
    } finally {
      this.mpSuppressNetEmit = false;
    }
  }

  private applyRemoteDoorState(dr: NetDoorState): void {
    const id = this.world.getBlock(dr.vx, dr.vy, dr.vz);
    const openMap: Record<number, number> = {
      [BLOCK_IDS.PINE_DOOR_PANEL]: BLOCK_IDS.PINE_DOOR_OPEN,
      [BLOCK_IDS.IRON_DOOR_CLOSED]: BLOCK_IDS.IRON_DOOR_OPEN,
      [BLOCK_IDS.VAULT_BLAST_DOOR_CLOSED]: BLOCK_IDS.VAULT_BLAST_DOOR_OPEN,
      [BLOCK_IDS.WOOD_TRAPDOOR_CLOSED]: BLOCK_IDS.WOOD_TRAPDOOR_OPEN,
      [BLOCK_IDS.VAULT_TRAPDOOR_CLOSED]: BLOCK_IDS.VAULT_TRAPDOOR_OPEN,
    };
    const closeMap: Record<number, number> = {
      [BLOCK_IDS.PINE_DOOR_OPEN]: BLOCK_IDS.PINE_DOOR_PANEL,
      [BLOCK_IDS.IRON_DOOR_OPEN]: BLOCK_IDS.IRON_DOOR_CLOSED,
      [BLOCK_IDS.VAULT_BLAST_DOOR_OPEN]: BLOCK_IDS.VAULT_BLAST_DOOR_CLOSED,
      [BLOCK_IDS.WOOD_TRAPDOOR_OPEN]: BLOCK_IDS.WOOD_TRAPDOOR_CLOSED,
      [BLOCK_IDS.VAULT_TRAPDOOR_OPEN]: BLOCK_IDS.VAULT_TRAPDOOR_CLOSED,
    };
    const nextId = dr.open ? openMap[id] : closeMap[id];
    if (nextId === undefined) return;
    this.mpSuppressNetEmit = true;
    try {
      this.world.setBlock(dr.vx, dr.vy, dr.vz, nextId, false);
      this.recordVoxelDelta(dr.vx, dr.vy, dr.vz, nextId);
      const opening = dr.open;
      this.audio.playDoorToggle(opening, id === BLOCK_IDS.IRON_DOOR_CLOSED || id === BLOCK_IDS.IRON_DOOR_OPEN);
      this.doorScanAccum = 1.0;
      this.doorRenderer.forceScan();
    } finally {
      this.mpSuppressNetEmit = false;
    }
  }

  returnToTitle(): void {
    this.disconnectMultiplayer(false);
    this.mode = 'title';
    this.externalModalOpen = false;
    this.openLootTarget = null;
    this.openLootRef = null;
    this.activeNpcDialogue = null;
    this.inspectedNote = null;
    this.mouseLeftDown = false;
    this.mouseRightDown = false;
    this.mountedBikeId = null;
    this.inCave = false;
    this.attackIndicators = [];
    this.audio.setCaveAcoustics(false);
    this.keys.clear();
    if (document.pointerLockElement === this.renderer.domElement) {
      document.exitPointerLock?.();
    }
    // Ensure terrain around the crash clearing is loaded & meshed so title backdrop is never empty
    if (this.genWorld) {
      const cx = this.genWorld.crashBeacon.x;
      const cz = this.genWorld.crashBeacon.z;
      const loadR = Math.max(4, Math.min(10, Math.round(this.settings.renderDistanceChunks ?? 6)));
      const res = this.genWorld.streamAround(cx, cz, loadR, loadR + 5, 24);
      for (const evicted of res.evictedChunkKeys) {
        this.removeSubchunkMeshes(evicted);
      }
      this.remeshAllDirtySubchunks();
      this.lastLodVx = Number.NaN;
      this.updateDistantLodRings(true, cx, cz);
    }
    this.audio.startTitleMusic();
    this.emitHud();
  }

  pauseGame(): void {
    if (this.mode !== 'playing') return;
    this.mode = 'paused';
    this.mouseLeftDown = false;
    this.mouseRightDown = false;
    this.keys.clear();
    if (document.pointerLockElement === this.renderer.domElement) {
      document.exitPointerLock?.();
    }
    this.emitHud();
  }

  /**
   * Zero-Click Menu-Exit Pointer Lock Re-Acquire:
   * Whenever ANY menu/modal/pause exits, immediately focuses the canvas and requests Pointer Lock
   * so mouse movement seamlessly looks around again without requiring a redundant canvas click!
   */
  resumeFromModal(): void {
    if (this.mpContainerId && this.mpClient?.getStatus() === 'connected') {
      this.mpClient.send({ type: 'container_close', containerId: this.mpContainerId });
      this.mpContainerId = null;
    }
    this.externalModalOpen = false;
    this.openLootTarget = null;
    this.openLootRef = null;
    this.activeNpcDialogue = null;
    this.inspectedNote = null;
    if (this.mode === 'paused') this.mode = 'playing';
    this.acquirePointerLock();
    this.emitHud();
  }

  setExternalModalOpen(isOpen: boolean): void {
    this.externalModalOpen = isOpen;
    if (isOpen) {
      this.mouseLeftDown = false;
      this.mouseRightDown = false;
      this.keys.clear();
      if (document.pointerLockElement === this.renderer.domElement) {
        document.exitPointerLock?.();
      }
    } else if (this.worldReady && this.mode === 'playing' && !this.hasAnyInternalModal()) {
      this.acquirePointerLock();
    }
    if (this.worldReady) this.emitHud();
  }

  private acquirePointerLock(): void {
    if (this.mode !== 'playing' || this.hasAnyInternalModal() || this.externalModalOpen) return;
    this.pointerLockGraceUntil = performance.now() + 900;
    try {
      const active = document.activeElement as HTMLElement | null;
      if (active && active !== this.renderer.domElement && typeof active.blur === 'function') {
        active.blur();
      }
      this.renderer.domElement.focus?.({ preventScroll: true });
      if (document.pointerLockElement !== this.renderer.domElement && this.renderer.domElement.requestPointerLock) {
        const res = this.renderer.domElement.requestPointerLock() as unknown;
        if (res && typeof (res as Promise<unknown>).catch === 'function') {
          (res as Promise<unknown>).catch(() => {});
        }
      }
    } catch {
      // fallback drag/hover look still works
    }
  }

  private hasAnyInternalModal(): boolean {
    return this.openLootTarget !== null || this.activeNpcDialogue !== null || this.inspectedNote !== null;
  }

  private hasAnyModalOpen(): boolean {
    return this.externalModalOpen || this.hasAnyInternalModal();
  }

  // =========================================================================
  // Hotbar Wheel, Weapons, Inventory & EFT Transfers
  // =========================================================================

  private rebuildHotbarWheel(): void {
    const items: HotbarWheelItem[] = [
      {
        id: 'slot_empty_hand',
        label: 'Empty Hands',
        shortLabel: 'HANDS',
        kind: 'empty_hand',
        meleeId: 'empty_hand',
        accentColor: '#c7a484',
      },
    ];

    // Add all unique melee tools in backpack
    const seenMelee = new Set<MeleeWeaponId>();
    for (const s of this.inventory.slots) {
      if (s?.category === 'melee' && s.meleeId && s.meleeId !== 'empty_hand' && !seenMelee.has(s.meleeId)) {
        seenMelee.add(s.meleeId);
        const def = MELEE_WEAPONS[s.meleeId];
        items.push({
          id: `slot_melee_${s.meleeId}`,
          label: def.name,
          shortLabel: def.shortName,
          kind: 'melee',
          meleeId: s.meleeId,
          accentColor: s.iconColor,
        });
      }
    }

    // Add owned firearms / hunting bow
    for (const code of this.ownedWeaponCodes) {
      const cat = getCatalogItemByCode(code);
      if (!cat) continue;
      items.push({
        id: `slot_wpn_${code}`,
        label: FIREARM_DISPLAY_LABELS[code] ?? cat.name,
        shortLabel: FIREARM_HOTBAR_LABELS[code] ?? cat.name.slice(0, 9),
        kind: 'weapon',
        weaponCode: code,
        accentColor: code === 'wpn_hunting_bow' ? '#7aa866' : '#d49d56',
      });
    }

    // Add stacked building blocks from inventory (1 slot per block type!)
    const blockStacks = getBlockInventoryStacks(this.inventory);
    if (this.playMode === 'creative' && blockStacks.length === 0) {
      const cat = getBlockCatalogItem(this.selectedBuildBlockId);
      items.push({
        id: `slot_blk_${this.selectedBuildBlockId}`,
        label: cat?.name ?? 'Build Block',
        shortLabel: 'BUILD',
        kind: 'block',
        blockId: this.selectedBuildBlockId,
        wytexTileId: cat?.voxelBlock?.wytexTileId ?? 0,
        count: 99,
        accentColor: '#7b9468',
      });
    } else {
      for (const blk of blockStacks) {
        if (blk.blockId === undefined) continue;
        items.push({
          id: `slot_blk_${blk.blockId}`,
          label: blk.name,
          shortLabel: blk.name.slice(0, 9),
          kind: 'block',
          blockId: blk.blockId,
          wytexTileId: blk.wytexTileId ?? 0,
          count: blk.quantity,
          accentColor: '#7b9468',
        });
      }
    }

    const prevId = this.hotbarWheel[this.activeHotbarIndex]?.id;
    this.hotbarWheel = items;
    if (prevId) {
      const nextIdx = items.findIndex((x) => x.id === prevId);
      if (nextIdx >= 0) this.activeHotbarIndex = nextIdx;
    }
    this.activeHotbarIndex = Math.max(0, Math.min(items.length - 1, this.activeHotbarIndex));
    this.applyActiveHotbarToViewmodel();
  }

  private applyActiveHotbarToViewmodel(): void {
    const slot = this.hotbarWheel[this.activeHotbarIndex];
    if (!slot) {
      this.viewmodel.setMode('empty_hand');
      return;
    }
    if (slot.kind === 'empty_hand') {
      this.viewmodel.setMode('empty_hand');
    } else if (slot.kind === 'melee' && slot.meleeId) {
      this.viewmodel.setMode(slot.meleeId);
    } else if (slot.kind === 'weapon' && slot.weaponCode) {
      this.viewmodel.setMode(getWeaponViewmodelMode(slot.weaponCode));
    } else if (slot.kind === 'block' && slot.blockId !== undefined) {
      this.selectedBuildBlockId = slot.blockId;
      this.viewmodel.setMode('build');
      this.viewmodel.setBuildBlockTile(
        this.wytexGpu.albedoTexture,
        this.wytexGpu.normalTexture,
        this.wytexGpu.roughnessTexture,
        slot.wytexTileId ?? 0,
        Boolean(getBlockTrait(slot.blockId)?.isGlass),
      );
    } else {
      this.viewmodel.setMode('medkit');
    }
  }

  selectHotbarIndex(idx: number): void {
    if (this.hotbarWheel.length === 0) return;
    const len = this.hotbarWheel.length;
    this.activeHotbarIndex = ((idx % len) + len) % len;
    this.miningTargetKey = null;
    this.miningElapsed = 0;
    this.isDrawingBow = false;
    this.bowDrawTime = 0;
    this.applyActiveHotbarToViewmodel();
    this.audio.playWeaponCycle('bolt');
    this.emitHud();
  }

  selectBuildBlock(blockId: number): void {
    this.selectedBuildBlockId = blockId;
    if (this.playMode === 'creative') {
      const existing = getBlockInventoryStacks(this.inventory).find((s) => s.blockId === blockId);
      if (!existing) {
        addItemToGrid(this.inventory.slots, makeBlockInventoryItem(blockId, 64));
      }
    }
    this.rebuildHotbarWheel();
    const blkIdx = this.hotbarWheel.findIndex((h) => h.kind === 'block' && h.blockId === blockId);
    if (blkIdx >= 0) {
      this.activeHotbarIndex = blkIdx;
      this.applyActiveHotbarToViewmodel();
    }
    this.emitHud();
  }

  private getActiveWeaponState(): WeaponRuntimeState | null {
    const slot = this.hotbarWheel[this.activeHotbarIndex];
    if (slot?.kind === 'weapon' && slot.weaponCode) {
      const w = this.weaponsByCode[slot.weaponCode];
      if (w) {
        w.reserveAmmo = this.ammoReserves[getWeaponAmmoKey(w.code)] ?? 0;
      }
      return w ?? null;
    }
    return null;
  }

  private getActiveMeleeId(): MeleeWeaponId {
    const slot = this.hotbarWheel[this.activeHotbarIndex];
    if (slot?.kind === 'melee' && slot.meleeId) return slot.meleeId;
    return 'empty_hand';
  }

  private getActiveScopeType(): ScopeType {
    const w = this.getActiveWeaponState();
    if (!w) return 'iron';
    const cat = getCatalogItemByCode(w.code);
    return cat?.firearm?.scopeType ?? 'iron';
  }

  private playerHasBlade(): boolean {
    const active = this.getActiveMeleeId();
    if (active === 'stone_knife' || active === 'machete') return true;
    for (const s of this.inventory.slots) {
      if (!s || s.category !== 'melee' || !s.meleeId) continue;
      if (s.meleeId === 'stone_knife' || s.meleeId === 'machete' || MELEE_WEAPONS[s.meleeId]?.toolRole === 'blade') {
        return true;
      }
    }
    return false;
  }

  private resolvePropAndNpcCollisions(dt: number): void {
    const pRad = 0.29;
    const px = this.player.x;
    const py = this.player.y;
    const pz = this.player.z;

    // 1. Solid Vehicle (stepped climbable parts!), Street Sign & Lamp Prop Collisions
    for (let i = 0; i < this.props.length; i++) {
      const p = this.props[i];
      if (Math.abs(p.y - py) > 2.6) continue;
      const vehParts = getVehicleBoxParts(p.kind);
      if (vehParts) {
        const dx = this.player.x - p.x;
        const dz = this.player.z - p.z;
        const c = Math.cos(-p.yaw);
        const s = Math.sin(-p.yaw);
        const cw = Math.cos(p.yaw);
        const sw = Math.sin(p.yaw);
        let lx = dx * c - dz * s;
        let lz = dx * s + dz * c;
        let pushed = false;
        for (let k = 0; k < vehParts.length; k++) {
          const part = vehParts[k];
          if (py >= p.y + part.topY - 0.14) continue; // Climbable top surface!
          if (py + 1.68 < p.y + part.bottomY) continue;
          const ox = part.halfX + pRad - Math.abs(lx - part.cx);
          const oz = part.halfZ + pRad - Math.abs(lz - part.cz);
          if (ox > 0 && oz > 0) {
            if (ox < oz) {
              lx += lx >= part.cx ? ox : -ox;
            } else {
              lz += lz >= part.cz ? oz : -oz;
            }
            pushed = true;
          }
        }
        if (pushed) {
          this.player.x = p.x + lx * cw - lz * sw;
          this.player.z = p.z + lx * sw + lz * cw;
        }
        continue;
      }

      let halfX = 0;
      let halfZ = 0;
      let topY = 0;
      if (p.kind === 'street_sign' || p.kind === 'street_lamp') {
        halfX = 0.22;
        halfZ = 0.22;
        topY = 3.2;
      } else if (p.kind === 'canvas_tent') {
        halfX = 0.95;
        halfZ = 1.2;
        topY = 1.5;
      } else {
        continue;
      }
      if (py >= p.y + topY - 0.15) continue;
      // Rotate delta into prop's local frame
      const dx = this.player.x - p.x;
      const dz = this.player.z - p.z;
      const c = Math.cos(-p.yaw);
      const s = Math.sin(-p.yaw);
      const lx = dx * c - dz * s;
      const lz = dx * s + dz * c;
      const ox = halfX + pRad - Math.abs(lx);
      const oz = halfZ + pRad - Math.abs(lz);
      if (ox > 0 && oz > 0) {
        let nlx = lx;
        let nlz = lz;
        if (ox < oz) {
          nlx += lx >= 0 ? ox : -ox;
        } else {
          nlz += lz >= 0 ? oz : -oz;
        }
        const cw = Math.cos(p.yaw);
        const sw = Math.sin(p.yaw);
        this.player.x = p.x + nlx * cw - nlz * sw;
        this.player.z = p.z + nlx * sw + nlz * cw;
      }
    }

    // 2. Solid Furniture Container Collisions (allow sitting on couch without blocking)
    if (!this.seatedOnCouch) {
      for (let i = 0; i < this.containers.length; i++) {
        const cn = this.containers[i];
        if (cn.kind === 'bedroll' || Math.abs(cn.y - py) > 1.8) continue;
        let r = 0.48;
        let h = 0.9;
        if (cn.kind === 'couch') {
          r = 0.72;
          h = 0.85;
        } else if (cn.kind === 'grocery_shelf' || cn.kind === 'gun_case' || cn.kind === 'vault_locker') {
          r = 0.62;
          h = 1.75;
        } else if (cn.kind === 'bed') {
          r = 0.82;
          h = 0.65;
        } else if (cn.kind === 'coffee_table') {
          r = 0.56;
          h = 0.52;
        }
        if (py >= cn.y + h - 0.1) continue;
        const dx = this.player.x - cn.x;
        const dz = this.player.z - cn.z;
        const dist = Math.hypot(dx, dz);
        const minDist = r + pRad;
        if (dist > 0.001 && dist < minDist) {
          const push = minDist - dist;
          this.player.x += (dx / dist) * push;
          this.player.z += (dz / dist) * push;
        }
      }
    }

    // 3. Player ↔ Alive AI Soft Collision Pushback (zombies, raiders, townsfolk)
    const pushFromEntity = (ex: number, ey: number, ez: number, er: number) => {
      if (Math.abs(ey - this.player.y) > 1.55) return;
      const dx = this.player.x - ex;
      const dz = this.player.z - ez;
      const dist = Math.hypot(dx, dz);
      const minD = er + pRad;
      if (dist > 0.001 && dist < minD) {
        const push = (minD - dist) * Math.min(1, dt * 16);
        this.player.x += (dx / dist) * push;
        this.player.z += (dz / dist) * push;
      }
    };
    for (let i = 0; i < this.infected.length; i++) {
      const inf = this.infected[i];
      if (!inf.alive) continue;
      pushFromEntity(inf.x, inf.y, inf.z, inf.archetype === 'ranch_heavy' ? 0.38 : 0.3);
    }
    for (let i = 0; i < this.raiders.length; i++) {
      const r = this.raiders[i];
      if (!r.alive) continue;
      pushFromEntity(r.x, r.y, r.z, 0.32);
    }
    for (let i = 0; i < this.npcs.length; i++) {
      const npc = this.npcs[i];
      pushFromEntity(npc.x, npc.y, npc.z, 0.32);
    }
    // Keep nearby check reference clean if player moved far outside chunk
    if (Math.hypot(this.player.x - px, this.player.z - pz) > 4.0) {
      this.player.x = px;
      this.player.z = pz;
    }
  }

  private grantInventoryItemToPlayer(item: InventorySlotItem): boolean {
    if (item.category === 'ammo' && item.ammoKey) {
      this.ammoReserves[item.ammoKey] = (this.ammoReserves[item.ammoKey] ?? 0) + item.quantity;
      this.pushFeed(`+${item.quantity} ${item.name}`);
      return true;
    }
    if (item.category === 'material' && item.resourceKey) {
      const rk = item.resourceKey;
      if (rk in this.pouch) {
        (this.pouch as unknown as Record<string, number>)[rk] += item.quantity;
      }
      this.pushFeed(`+${item.quantity} ${item.name}`);
      return true;
    }
    if (item.category === 'weapon' && item.weaponCode) {
      if (!this.ownedWeaponCodes.includes(item.weaponCode)) {
        this.ownedWeaponCodes.push(item.weaponCode);
      }
    }
    const leftover = addItemToGrid(this.inventory.slots, item);
    this.syncEquippedPassivesFromInventory();
    this.rebuildHotbarWheel();
    return leftover < item.quantity;
  }

  private syncEquippedPassivesFromInventory(): void {
    // Auto-sync ammo/weapon/light/watch upgrades found in backpack if not yet upgraded
    this.syncOwnedWeaponsFromInventory();
  }

  private syncOwnedWeaponsFromInventory(): void {
    for (const s of this.inventory.slots) {
      if (!s) continue;
      if (s.category === 'weapon' && s.weaponCode && !this.ownedWeaponCodes.includes(s.weaponCode)) {
        this.ownedWeaponCodes.push(s.weaponCode);
      }
    }
  }

  private handleGearOverflowItems(overflow: InventorySlotItem[]): void {
    if (!overflow || overflow.length === 0 || !this.player) return;
    for (const item of overflow) {
      if (!addItemToGrid(this.inventory.slots, item)) {
        const dropKind =
          item.weaponCode
            ? 'gun'
            : item.ammoKey
              ? 'ammo'
              : item.category === 'medical'
                ? 'medkit'
                : item.category === 'food'
                  ? 'ration'
                  : 'scrap';
        this.worldLoot.push(
          createWorldLootItem({
            kind: dropKind,
            x: this.player.x + (Math.random() - 0.5) * 0.7,
            y: this.player.y + 0.12,
            z: this.player.z + (Math.random() - 0.5) * 0.7,
            yaw: 0,
            label: item.name,
            weaponCode: item.weaponCode,
          }),
        );
        this.pushFeed(`Backpack shrank — dropped ${item.name} at feet.`);
      }
    }
    this.lootRenderer?.sync(this.worldLoot, this.player.x, this.player.z, this.simTime);
  }

  private syncGearLoadoutEffects(reasonBanner?: string): AggregatedGearStats {
    const stats = syncLegacyEquipablesFromGear(
      this.equipables,
      this.equippedGear,
      this.skills.endurance.level,
    );
    const overflow = resizeInventoryCapacity(this.inventory, stats.inventoryCapacity);
    this.handleGearOverflowItems(overflow);
    if (reasonBanner) this.pushBanner(reasonBanner);
    this.syncOwnedWeaponsFromInventory();
    this.rebuildHotbarWheel();
    this.emitHud();
    return stats;
  }

  equipInventoryGearSlot(invIdx: number, targetSlot?: EquipmentPaneSlot): { ok: boolean; reason?: string } {
    const item = this.inventory.slots[invIdx];
    const res = equipGearFromInventorySlot(
      this.inventory,
      this.equippedGear,
      invIdx,
      targetSlot,
      this.skills.endurance.level,
    );
    if (!res.ok) {
      if (res.reason) this.pushFeed(res.reason);
      return res;
    }
    this.handleGearOverflowItems(res.overflow);
    const def = item ? getGearItem(resolveItemGearId(item)) : null;
    this.audio.playQuestChime();
    this.syncGearLoadoutEffects(def ? `Equipped ${def.name}` : undefined);
    return res;
  }

  unequipGearPaneSlot(paneSlot: EquipmentPaneSlot, preferredInvIdx?: number): { ok: boolean; reason?: string } {
    const prev = this.equippedGear[paneSlot];
    const def = prev ? getGearItem(prev.gearId) : null;
    const res = unequipGearSlotToInventory(
      this.inventory,
      this.equippedGear,
      paneSlot,
      preferredInvIdx,
      this.skills.endurance.level,
    );
    if (!res.ok) {
      if (res.reason) this.pushFeed(res.reason);
      return res;
    }
    this.handleGearOverflowItems(res.overflow);
    this.audio.playWeaponCycle('reload');
    this.syncGearLoadoutEffects(def ? `Unequipped ${def.name}` : undefined);
    return res;
  }

  moveInventorySlot(fromIdx: number, toIdx: number): void {
    transferBetweenSlotGrids(this.inventory.slots, fromIdx, this.inventory.slots, toIdx);
    this.rebuildHotbarWheel();
    this.emitHud();
  }

  setPlayerOutfitHex(hex: number): void {
    const valid = PLAYER_OUTFIT_COLORS.some((c) => c.hex === hex);
    this.playerOutfitHex = valid ? hex : DEFAULT_OUTFIT_HEX;
    const prof = loadMpProfile();
    saveMpProfile({ ...prof, outfitHex: this.playerOutfitHex });
    this.emitHud();
  }

  getPlayerOutfitHex(): number {
    return this.playerOutfitHex;
  }

  useInventorySlot(slotIdx: number): void {
    const item = this.inventory.slots[slotIdx];
    if (!item) return;

    const gearId = resolveItemGearId(item);
    if (gearId && getGearItem(gearId)) {
      this.equipInventoryGearSlot(slotIdx);
      return;
    }

    if (item.category === 'equipable' && item.equipKind && item.equipValue) {
      if (item.equipKind === 'light') {
        const lightId = item.equipValue as keyof typeof HANDHELD_LIGHTS;
        grantOwnedLight(this.equipables, lightId);
        this.equipables.activeLight = lightId;
        this.equipables.lightOn = true;
        this.inventory.slots[slotIdx] = null;
        this.pushBanner(`Equipped ${HANDHELD_LIGHTS[lightId].name} [L]`);
      }
      this.rebuildHotbarWheel();
      this.emitHud();
      return;
    }

    if (item.category === 'ammo' && item.ammoKey) {
      this.ammoReserves[item.ammoKey] = (this.ammoReserves[item.ammoKey] ?? 0) + item.quantity;
      this.pushFeed(`Loaded +${item.quantity} ${item.name} into reserve pouches.`);
      this.inventory.slots[slotIdx] = null;
      this.audio.playWeaponCycle('reload');
      this.emitHud();
      return;
    }

    if (item.category === 'weapon' && item.weaponCode) {
      if (!this.ownedWeaponCodes.includes(item.weaponCode)) {
        this.ownedWeaponCodes.push(item.weaponCode);
      }
      this.rebuildHotbarWheel();
      const idx = this.hotbarWheel.findIndex((h) => h.weaponCode === item.weaponCode);
      if (idx >= 0) this.selectHotbarIndex(idx);
      return;
    }

    if (item.code === 'deploy_bedroll') {
      const fwdX = -Math.sin(this.player.yaw);
      const fwdZ = -Math.cos(this.player.yaw);
      const px = this.player.x + fwdX * 1.45;
      const pz = this.player.z + fwdZ * 1.45;
      const floorY = this.world.getSupportFloorY(px, this.player.y + 0.8, pz, 0.25, 3.0);
      const placeY = floorY ?? this.player.y;
      const bedId = `bedroll_player_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
      this.containers.push({
        id: bedId,
        kind: 'bedroll',
        label: 'Deployed Frontier Bedroll',
        x: px,
        y: placeY,
        z: pz,
        yaw: this.player.yaw,
        lootTier: 'civilian',
        searchable: false,
        opened: false,
        slots: null,
      });
      this.furnitureRenderer.sync(this.containers, this.isSubchunkReadyForProps);
      this.syncExtraColliders();
      item.quantity -= 1;
      if (item.quantity <= 0) this.inventory.slots[slotIdx] = null;
      this.audio.playGatherChime();
      this.pushFeed('Unrolled Frontier Bedroll — aim & press [F] to sleep, [G] to pick back up.');
      this.emitHud();
      return;
    }

    if (item.category === 'block' && item.blockId !== undefined) {
      this.selectBuildBlock(item.blockId);
      return;
    }

    if (item.effectKind) {
      this.consumeMedicalOrFoodEffect(item.effectKind);
      item.quantity -= 1;
      if (item.quantity <= 0) this.inventory.slots[slotIdx] = null;
      this.emitHud();
    }
  }

  private consumeMedicalOrFoodEffect(effectKind: NonNullable<InventorySlotItem['effectKind']>): void {
    const cookMult = 1 + this.skills.cooking.level * 0.05;
    if (effectKind === 'bandage' || effectKind === 'splint' || effectKind === 'ki_tablet' || effectKind === 'ration') {
      const msg = applyMedicalTreatment(this.player, effectKind);
      this.pushFeed(msg);
      this.audio.playGatherChime();
      return;
    }
    if (effectKind === 'painkillers') {
      this.player.painkillerTimer = 60;
      for (const z of Object.values(this.player.bio.zones)) {
        z.hp = Math.min(100, z.hp + 12);
      }
      this.pushFeed('Painkillers active (60s) — boosted stamina & steadier aim.');
    } else if (effectKind === 'cbd_oil') {
      this.player.cbdHealTimer = 40;
      this.player.hempCalmTimer = Math.max(this.player.hempCalmTimer, 35);
      this.pushFeed('CBD Tincture Oil soothing wounds & lowering pulse.');
    } else if (effectKind === 'rolled_joint') {
      this.player.hempCalmTimer = 45;
      this.player.bio.adrenaline = Math.max(0, this.player.bio.adrenaline - 0.5);
      this.pushFeed('Rolled Hemp Joint calms nerves & cuts aim sway (45s).');
    } else if (effectKind === 'psilocybin_mushroom') {
      this.player.psilocybinTimer = 75;
      this.psilocybinPermanentBonus = Math.min(4, this.psilocybinPermanentBonus + 0.35);
      const lv = addSkillXp(this.skills, 'perception', 45);
      this.pushBanner('PSILOCYBIN VISION — Depth-of-Field & Contrast Shifted');
      if (lv.leveledUp) this.pushFeed(`${lv.skillLabel} leveled up to Lv.${lv.newLevel}!`);
    } else if (effectKind === 'huckleberries') {
      this.player.bio.calories = Math.min(2500, this.player.bio.calories + 160 * cookMult);
      this.player.bio.hydration = Math.min(100, this.player.bio.hydration + 18 * cookMult);
      this.player.bio.zones.thorax.hp = Math.min(100, this.player.bio.zones.thorax.hp + 8);
      this.pushFeed('Ate Wild Huckleberries (+18% H2O, +160 kcal).');
    } else if (effectKind === 'cooked_meat') {
      this.player.bio.calories = Math.min(2500, this.player.bio.calories + 640 * cookMult);
      this.player.bio.coreTempC = Math.min(37.2, this.player.bio.coreTempC + 0.7);
      for (const z of Object.values(this.player.bio.zones)) z.hp = Math.min(100, z.hp + 20);
      this.pushFeed('Ate Seared Venison Jerky (+640 kcal, +20 HP).');
    } else if (effectKind === 'water_bottle') {
      this.player.bio.hydration = Math.min(100, this.player.bio.hydration + 42);
      this.pushFeed('Drank Snowmelt Canteen (+42% H2O).');
    }
    this.audio.playGatherChime();
  }

  dropInventorySlot(slotIdx: number): void {
    const item = this.inventory.slots[slotIdx];
    if (!item) return;
    this.inventory.slots[slotIdx] = null;
    this.pushFeed(`Dropped ${item.name}.`);
    this.rebuildHotbarWheel();
    this.emitHud();
  }

  dragTransferLoot(
    fromSide: 'player' | 'container',
    fromIdx: number,
    toSide: 'player' | 'container',
    toIdx: number,
  ): void {
    if (!this.openLootRef || !this.openLootTarget) return;
    const fromGrid = fromSide === 'player' ? this.inventory.slots : this.openLootRef.grid;
    const toGrid = toSide === 'player' ? this.inventory.slots : this.openLootRef.grid;
    transferBetweenSlotGrids(fromGrid, fromIdx, toGrid, toIdx);
    this.afterLootContainerTransfer();
  }

  quickTransferLoot(fromSide: 'player' | 'container', idx: number): void {
    if (!this.openLootRef || !this.openLootTarget) return;
    const fromGrid = fromSide === 'player' ? this.inventory.slots : this.openLootRef.grid;
    const toGrid = fromSide === 'player' ? this.openLootRef.grid : this.inventory.slots;
    const item = fromGrid[idx];
    if (!item) return;

    // Auto-absorb ammo or raw crafting materials directly if moving into player
    if (fromSide === 'container' && item.category === 'ammo' && item.ammoKey) {
      this.ammoReserves[item.ammoKey] = (this.ammoReserves[item.ammoKey] ?? 0) + item.quantity;
      fromGrid[idx] = null;
      this.audio.playGatherChime();
      this.pushFeed(`Looted +${item.quantity} ${item.name}`);
      this.afterLootContainerTransfer();
      return;
    }
    if (fromSide === 'container' && item.category === 'material' && item.resourceKey) {
      const rk = item.resourceKey;
      if (rk in this.pouch) {
        (this.pouch as unknown as Record<string, number>)[rk] += item.quantity;
      }
      fromGrid[idx] = null;
      this.audio.playGatherChime();
      this.pushFeed(`Looted +${item.quantity} ${item.name}`);
      this.afterLootContainerTransfer();
      return;
    }

    if (quickTransferSlot(fromGrid, idx, toGrid)) {
      this.audio.playGatherChime();
      this.afterLootContainerTransfer();
    } else {
      this.pushBanner('Backpack full — drop or equip an item!');
    }
  }

  takeAllLoot(): void {
    if (!this.openLootRef || !this.openLootTarget) return;
    const grid = this.openLootRef.grid;
    for (let i = 0; i < grid.length; i++) {
      if (grid[i]) {
        this.quickTransferLoot('container', i);
      }
    }
  }

  private afterLootContainerTransfer(): void {
    if (this.openLootRef && this.openLootTarget) {
      this.openLootTarget.slots = [...this.openLootRef.grid];
      if (this.openLootRef.container) {
        this.openLootRef.container.opened = true;
      }
      if (this.mpClient?.getStatus() === 'connected' && this.openLootTarget.kind === 'container') {
        this.mpClient.send({
          type: 'container_sync',
          containerId: this.openLootTarget.targetId,
          slots: this.openLootRef.grid.map((s) => (s ? { ...s } : null)),
        });
      }
    }
    this.syncOwnedWeaponsFromInventory();
    this.checkQuestInventoryProgress();
    this.rebuildHotbarWheel();
    this.emitHud();
  }

  // =========================================================================
  // Crafting, Quests, Map Waypoints & Fast Travel
  // =========================================================================

  craftRecipeById(recipeId: string): void {
    const recipe = CRAFTING_RECIPES.find((r) => r.id === recipeId);
    if (!recipe) return;
    const stationOk = recipe.station === 'hand' || recipe.station === this.nearBench || this.playMode === 'creative';
    if (!stationOk) {
      this.pushFeed(`Stand near a ${recipe.station} bench to craft ${recipe.name}.`);
      return;
    }
    if (this.playMode !== 'creative' && !deductRecipeCost(this.pouch, recipe)) {
      this.pushFeed(`Missing materials for ${recipe.name}.`);
      return;
    }

    const out = recipe.output;
    if (out.kind === 'resource') {
      this.pouch[out.resource] += out.amount;
      this.pushFeed(`Crafted +${out.amount} ${out.resource}.`);
    } else if (out.kind === 'ammo') {
      const bonus = this.skills.crafting.level >= 3 ? 2 : 0;
      this.ammoReserves[out.ammoKey] = (this.ammoReserves[out.ammoKey] ?? 0) + out.amount + bonus;
      this.pushFeed(`Crafted +${out.amount + bonus} rounds.`);
    } else if (out.kind === 'block') {
      addItemToGrid(this.inventory.slots, makeBlockInventoryItem(out.blockId, out.amount));
      this.selectBuildBlock(out.blockId);
      this.pushFeed(`Crafted ${recipe.name}.`);
    } else if (out.kind === 'heal') {
      const mult = 1 + this.skills.cooking.level * 0.06;
      for (const z of Object.values(this.player.bio.zones)) {
        z.hp = Math.min(100, z.hp + out.hp * 0.45 * mult);
        if (out.hp >= 24) z.bleeding = Math.max(0, z.bleeding - 0.5);
      }
      this.player.bio.bloodMl = Math.min(5000, this.player.bio.bloodMl + out.hp * 8);
      this.player.bio.calories = Math.min(2500, this.player.bio.calories + out.calories * mult);
      this.player.bio.hydration = Math.min(100, this.player.bio.hydration + out.hydration * mult);
      this.player.bio.coreTempC = Math.min(37.2, this.player.bio.coreTempC + out.warmthC);
      const ck = addSkillXp(this.skills, 'cooking', 24);
      if (ck.leveledUp) this.pushFeed(`${ck.skillLabel} Lv.${ck.newLevel}!`);
    } else if (out.kind === 'tool') {
      addItemToGrid(this.inventory.slots, makeMeleeInventoryItem(out.meleeId));
      this.pushFeed(`Crafted ${MELEE_WEAPONS[out.meleeId].name}.`);
    } else if (out.kind === 'weapon') {
      if (!this.ownedWeaponCodes.includes(out.weaponCode)) {
        this.ownedWeaponCodes.push(out.weaponCode);
      }
      addItemToGrid(this.inventory.slots, makeWeaponInventoryItem(out.weaponCode, FIREARM_DISPLAY_LABELS[out.weaponCode] ?? out.weaponCode));
      this.pushFeed(`Crafted ${FIREARM_DISPLAY_LABELS[out.weaponCode] ?? out.weaponCode}.`);
    } else if (out.kind === 'armor') {
      const gId = legacyArmorTierToGearId(out.armorTier);
      const gearDef = getGearItem(gId);
      const nextInst = makeGearInstance(gId);
      if (gearDef && nextInst) {
        const slotKey = gearDef.slot as 'head' | 'face' | 'vest' | 'jacket' | 'undersuit' | 'pants' | 'boots';
        const prev = this.equippedGear[slotKey];
        this.equippedGear[slotKey] = nextInst;
        if (prev) {
          this.handleGearOverflowItems([makeGearInventoryItem(prev.gearId, prev.durability)]);
        }
      }
      this.syncGearLoadoutEffects(`Crafted & Equipped ${ARMOR_TIERS[out.armorTier].name}`);
    } else if (out.kind === 'gear') {
      const gearDef = getGearItem(out.gearId);
      const nextInst = makeGearInstance(out.gearId);
      if (gearDef && nextInst) {
        const slotKey = gearDef.slot as 'head' | 'face' | 'vest' | 'jacket' | 'undersuit' | 'pants' | 'boots';
        const prev = this.equippedGear[slotKey];
        this.equippedGear[slotKey] = nextInst;
        if (prev) {
          this.handleGearOverflowItems([makeGearInventoryItem(prev.gearId, prev.durability)]);
        }
        this.syncGearLoadoutEffects(`Crafted & Equipped ${gearDef.name}`);
      }
    } else if (out.kind === 'backpack') {
      const gId = legacyBackpackTierToGearId(out.backpackTier);
      if (gId) {
        const nextInst = makeGearInstance(gId);
        if (nextInst) {
          const prev = this.equippedGear.backpack;
          this.equippedGear.backpack = nextInst;
          if (prev) {
            this.handleGearOverflowItems([makeGearInventoryItem(prev.gearId, prev.durability)]);
          }
        }
      }
      this.syncGearLoadoutEffects(`Crafted & Equipped ${BACKPACK_TIERS[out.backpackTier].name}`);
    } else if (out.kind === 'light') {
      grantOwnedLight(this.equipables, out.lightId);
      this.equipables.lightOn = true;
      this.pushBanner(`Crafted ${HANDHELD_LIGHTS[out.lightId].name} [L]`);
    } else if (out.kind === 'medical_item') {
      addItemToGrid(this.inventory.slots, makeMedicalInventoryItem(out.effectKind, out.amount));
      this.pushFeed(`Crafted ${recipe.name}.`);
    }

    const cr = addSkillXp(this.skills, 'crafting', 22);
    if (cr.leveledUp) this.pushFeed(`${cr.skillLabel} Lv.${cr.newLevel}!`);
    this.audio.playQuestChime();
    this.rebuildHotbarWheel();
    this.emitHud();
  }

  /**
   * Creative-mode singleplayer Item Search grant for any Base 2K Catalog item.
   * Strictly disabled in Survival mode and Multiplayer sessions.
   */
  grantCatalogItem(catalogItemId: number): void {
    if (this.playMode !== 'creative' || this.mpClient?.getStatus() === 'connected') return;
    const item = MASTER_CATALOG[catalogItemId];
    if (!item) return;

    if (item.voxelBlock && getBlockTrait(item.id)) {
      const slot = makeBlockInventoryItem(item.id, 64);
      const ok = addItemToGrid(this.inventory.slots, slot);
      this.selectBuildBlock(item.id);
      this.pushFeed(ok ? `Added ${item.name} (×64)` : `Selected ${item.name} (backpack full)`);
      this.rebuildHotbarWheel();
      this.emitHud();
      return;
    }

    if (item.code in FIREARM_DISPLAY_LABELS) {
      if (!this.ownedWeaponCodes.includes(item.code)) {
        this.ownedWeaponCodes.push(item.code);
      }
      const ok = addItemToGrid(
        this.inventory.slots,
        makeWeaponInventoryItem(item.code, FIREARM_DISPLAY_LABELS[item.code] ?? item.name),
      );
      this.pushFeed(ok ? `Added ${FIREARM_DISPLAY_LABELS[item.code] ?? item.name}` : 'Backpack full — drop an item first.');
      this.rebuildHotbarWheel();
      this.emitHud();
      return;
    }

    if (item.code in MELEE_WEAPONS) {
      const ok = addItemToGrid(this.inventory.slots, makeMeleeInventoryItem(item.code as MeleeWeaponId));
      this.pushFeed(ok ? `Added ${item.name}` : 'Backpack full — drop an item first.');
      this.rebuildHotbarWheel();
      this.emitHud();
      return;
    }

    if (getGearItem(item.code)) {
      const ok = addItemToGrid(this.inventory.slots, makeGearInventoryItem(item.code));
      this.pushFeed(ok ? `Added ${item.name}` : 'Backpack full — drop an item first.');
      this.rebuildHotbarWheel();
      this.emitHud();
      return;
    }

    const catMap: Record<string, InventorySlotItem['category']> = {
      natural_blocks: 'block',
      architectural_blocks: 'block',
      weapons_ammo: 'ammo',
      clothing_armor: 'equipable',
      raw_materials: 'material',
      tools_utilities: 'material',
      food_water: 'food',
      vehicle_parts: 'material',
      medical_supplies: 'medical',
      workstations_furniture: 'material',
    };
    const isStackable =
      item.category === 'raw_materials' ||
      item.category === 'weapons_ammo' ||
      item.category === 'food_water' ||
      item.category === 'medical_supplies';
    const slotItem: InventorySlotItem = {
      id: `cat_${item.id}_${Date.now().toString(36)}`,
      code: item.code,
      name: item.name,
      category: catMap[item.category] ?? 'material',
      quantity: isStackable ? 8 : 1,
      maxStack: isStackable ? 64 : 1,
      iconColor: '#8d7858',
      iconGlyph:
        item.category === 'medical_supplies'
          ? 'MED'
          : item.category === 'food_water'
            ? 'FOD'
            : item.category === 'weapons_ammo'
              ? 'AMO'
              : 'ITM',
      summary: item.summary || `${item.category.replace(/_/g, ' ')} (${item.massKg} kg)`,
      weightKg: item.massKg,
    };
    const ok = addItemToGrid(this.inventory.slots, slotItem);
    this.pushFeed(ok ? `Added ${item.name}${slotItem.quantity > 1 ? ` (×${slotItem.quantity})` : ''}` : 'Backpack full — drop an item first.');
    this.rebuildHotbarWheel();
    this.emitHud();
  }

  /**
   * Creative-mode singleplayer Item Search grant for any Iron & Ashfall expansion item or block.
   * Strictly disabled in Survival mode and Multiplayer sessions.
   */
  grantExpansionItem(expansionId: string, quantity = 1): void {
    if (this.playMode !== 'creative' || this.mpClient?.getStatus() === 'connected') return;
    const item = makeExpansionInventoryItem(expansionId, quantity);
    if (!item) return;
    const ok = addItemToGrid(this.inventory.slots, item);
    this.pushFeed(ok ? `Added ${item.name}${item.quantity > 1 ? ` (×${item.quantity})` : ''}` : 'Backpack full — drop an item first.');
    this.rebuildHotbarWheel();
    this.emitHud();
  }

  private checkQuestInventoryProgress(): void {
    const hasMedcase = this.inventory.slots.some((s) => s?.code === 'qst_ambulance_medcase');
    for (const q of this.quests) {
      if (q.status === 'completed') continue;
      if (q.kind === 'gather_hemp_yarrow') {
        q.currentCount = Math.min(q.targetCount, this.pouch.hemp + Math.min(2, this.pouch.yarrowHerbs));
      } else if (q.kind === 'ambulance_medcase') {
        q.currentCount = hasMedcase ? 1 : 0;
      } else if (q.kind === 'bring_venison') {
        q.currentCount = Math.min(q.targetCount, this.pouch.rawVenison);
      }
    }
  }

  acceptNpcQuest(questId: string): void {
    const q = this.quests.find((x) => x.id === questId);
    if (!q || q.status !== 'available') return;
    q.status = 'active';
    this.checkQuestInventoryProgress();
    this.audio.playQuestChime();
    this.pushFeed(`Quest Accepted: ${q.title}`);
    if (this.activeNpcDialogue) {
      this.activeNpcDialogue = {
        ...this.activeNpcDialogue,
        quests: this.quests.filter((x) => this.activeNpcDialogue && x.giverNpcId === this.activeNpcDialogue.npcId),
      };
    }
    this.emitHud();
  }

  completeNpcQuest(questId: string): void {
    const q = this.quests.find((x) => x.id === questId);
    if (!q || q.status !== 'active' || q.currentCount < q.targetCount) return;

    if (q.kind === 'gather_hemp_yarrow') {
      this.pouch.hemp = Math.max(0, this.pouch.hemp - 2);
      if (!this.equippedGear.watch) {
        this.equippedGear.watch = makeGearInstance('field_wristwatch');
      }
      if (BACKPACK_TIERS[this.equipables.backpackTier].slots < 18) {
        const prevPack = this.equippedGear.backpack;
        this.equippedGear.backpack = makeGearInstance('daypack');
        if (prevPack) {
          this.handleGearOverflowItems([makeGearInventoryItem(prevPack.gearId, prevPack.durability)]);
        }
      }
      this.syncGearLoadoutEffects();
      addSkillXp(this.skills, 'crafting', 120);
      this.pushBanner('Quest Complete: Trail Daypack & Wristwatch!');
    } else if (q.kind === 'ambulance_medcase') {
      removeItemCodeFromGrid(this.inventory.slots, 'qst_ambulance_medcase', 1);
      addItemToGrid(this.inventory.slots, makeMedicalInventoryItem('cbd_oil', 3));
      addItemToGrid(this.inventory.slots, makeMedicalInventoryItem('painkillers', 3));
      addItemToGrid(this.inventory.slots, makeMedicalInventoryItem('ki_tablet', 2));
      addSkillXp(this.skills, 'endurance', 140);
      this.pushBanner('Quest Complete: Trauma Supplies Granted!');
    } else if (q.kind === 'clear_raiders') {
      if (!this.ownedWeaponCodes.includes('wpn_3030_lever')) {
        this.ownedWeaponCodes.push('wpn_3030_lever');
      }
      addItemToGrid(this.inventory.slots, makeWeaponInventoryItem('wpn_3030_lever', FIREARM_DISPLAY_LABELS.wpn_3030_lever));
      this.ammoReserves.rifle3006 += 24;
      addSkillXp(this.skills, 'zombies', 160);
      this.pushBanner('Quest Complete: Model 94 .30-30 Lever Rifle!');
    } else if (q.kind === 'bring_venison') {
      this.pouch.rawVenison = Math.max(0, this.pouch.rawVenison - 3);
      if (!this.ownedWeaponCodes.includes('wpn_hunting_bow')) {
        this.ownedWeaponCodes.push('wpn_hunting_bow');
      }
      addItemToGrid(this.inventory.slots, makeWeaponInventoryItem('wpn_hunting_bow', FIREARM_DISPLAY_LABELS.wpn_hunting_bow));
      this.ammoReserves.arrows += 16;
      addSkillXp(this.skills, 'hunting', 150);
      this.pushBanner('Quest Complete: Compound Hunting Bow!');
    }

    q.status = 'completed';
    this.audio.playQuestChime();
    this.rebuildHotbarWheel();
    if (this.activeNpcDialogue) {
      this.activeNpcDialogue = {
        ...this.activeNpcDialogue,
        quests: this.quests.filter((x) => this.activeNpcDialogue && x.giverNpcId === this.activeNpcDialogue.npcId),
      };
    }
    this.emitHud();
  }

  setWaypoint(x: number, z: number, label: string): void {
    this.waypoint = { x, z, label };
    this.pushFeed(`Waypoint set: ${label}`);
    this.emitHud();
  }

  clearWaypoint(): void {
    this.waypoint = null;
    this.emitHud();
  }

  fastTravelToPoi(poiId: string): void {
    const idx = parseInt(poiId.replace('poi_', ''), 10);
    const poi = Number.isFinite(idx) ? this.genWorld.pois[idx] : undefined;
    if (!poi || !this.discoveredPoiIds.has(poiId)) return;

    const tx = poi.x + 2;
    const tz = poi.z + 2;
    this.world.ensureColumn(Math.floor(tx / 8), Math.floor(tz / 8));
    const ty = this.world.getGroundHeightAt(tx, tz) + 0.1;
    this.player.x = tx;
    this.player.y = ty;
    this.player.z = tz;
    this.player.vx = 0;
    this.player.vy = 0;
    this.player.vz = 0;
    this.updateDiscoveryAroundPlayer();
    this.pushBanner(`Fast-Traveled to ${poi.name}`);
    this.resumeFromModal();
  }

  // =========================================================================
  // Toggles, Weather, Actions
  // =========================================================================

  toggleLight(): void {
    if (this.equipables.ownedLights.length === 0) {
      if (this.playMode === 'creative') {
        grantOwnedLight(this.equipables, 'flashlight');
      } else {
        this.pushFeed('Find or craft a Flashlight, Hand Torch, or Glowstick first.');
        return;
      }
    }
    const next = cycleOwnedLight(this.equipables);
    this.audio.playWeaponCycle('bolt');
    this.pushFeed(next === 'none' ? 'Handheld light turned OFF.' : `Light active: ${HANDHELD_LIGHTS[next].name}`);
    this.emitHud();
  }

  isMuted(): boolean {
    return this.audio.muted;
  }

  toggleMute(): void {
    this.audio.setMuted(!this.audio.muted);
    this.emitHud();
  }

  setWeather(preset: WeatherPreset): void {
    applyWeatherPreset(this.climate, preset, true);
    const moon = getMoonPhase(this.climate.dayCount);
    applyMoonPhaseHpScaling(this.infected, moon.zombieHpMult);
    this.remeshAllDirtySubchunks();
    this.emitHud();
  }

  igniteNearbyTimberDemo(): void {
    const fwdX = -Math.sin(this.player.yaw) * Math.cos(this.player.pitch);
    const fwdY = Math.sin(this.player.pitch);
    const fwdZ = -Math.cos(this.player.yaw) * Math.cos(this.player.pitch);
    const hit = this.world.raycast(
      this.player.x,
      this.player.y + this.player.eyeHeight,
      this.player.z,
      fwdX,
      fwdY,
      fwdZ,
      5.5,
      true,
      false,
    );
    const cx = hit ? hit.vx : Math.floor((this.player.x + fwdX * 2) / VOXEL_SIZE);
    const cy = hit ? hit.vy : Math.floor((this.player.y + 0.5) / VOXEL_SIZE);
    const cz = hit ? hit.vz : Math.floor((this.player.z + fwdZ * 2) / VOXEL_SIZE);

    let burntCrops = 0;
    let ignited = 0;
    for (let dy = -2; dy <= 3; dy++) {
      for (let dz = -4; dz <= 4; dz++) {
        for (let dx = -4; dx <= 4; dx++) {
          const vx = cx + dx;
          const vy = cy + dy;
          const vz = cz + dz;
          if (!this.world.inBounds(vx, vy, vz)) continue;
          const bId = this.world.getBlock(vx, vy, vz);
          if (bId === BLOCK_IDS.CANNABIS_CROP) {
            this.world.setBlock(vx, vy, vz, BLOCK_IDS.BURNT_CROP, true);
            this.recordVoxelDelta(vx, vy, vz, BLOCK_IDS.BURNT_CROP);
            burntCrops++;
            this.spawnParticles((vx + 0.5) * VOXEL_SIZE, (vy + 0.6) * VOXEL_SIZE, (vz + 0.5) * VOXEL_SIZE, 6, 0x3b3530, 2.2, 0.08);
          } else {
            const tr = getBlockTrait(bId);
            if (tr && tr.ignitionTempK > 0 && this.propagation.igniteVoxel(this.world, vx, vy, vz)) {
              ignited++;
            }
          }
        }
      }
    }
    if (burntCrops > 0) {
      this.pushFeed(`Fire scorched ${burntCrops} hemp plants into smoldering burnt crops.`);
      this.audio.playFireCrackle();
    } else if (ignited > 0) {
      this.pushFeed(`Ignited ${ignited} flammable timber voxels.`);
      this.audio.playFireCrackle();
    }
    this.remeshAllDirtySubchunks();
  }

  private recordVoxelDelta(vx: number, vy: number, vz: number, blockId: number): void {
    const existing = this.voxelDeltas.find((d) => d.vx === vx && d.vy === vy && d.vz === vz);
    if (existing) existing.blockId = blockId;
    else this.voxelDeltas.push({ vx, vy, vz, blockId });
    if (!this.mpSuppressNetEmit && this.mpClient?.getStatus() === 'connected') {
      this.mpClient.send({ type: 'voxel_edit', vx, vy, vz, blockId });
    }
  }

  // =========================================================================
  // Event Binding (Half-Life Raw Mouse Look + Smooth Wheel + Keyboard)
  // =========================================================================

  private bindEvents(): void {
    const unlockOnce = () => {
      this.audio.unlock();
      if (this.mode === 'title') {
        this.audio.startTitleMusic();
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      unlockOnce();
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'SELECT' || target.tagName === 'TEXTAREA')) {
        return;
      }

      const code = e.code;

      if (code === 'F1') {
        e.preventDefault();
        this.hudMinimalF1 = !this.hudMinimalF1;
        this.emitHud();
        return;
      }

      if (code === 'F3') {
        e.preventDefault();
        this.perfOverlayVisible = !this.perfOverlayVisible;
        if (this.perfOverlayVisible) {
          this.emitPerfStats();
        } else {
          this.onPerfStats?.({
            fps: -1,
            frameMs: 0,
            drawCalls: 0,
            triangles: 0,
            chunkRebuilds: 0,
            dirtyChunks: 0,
            loadedChunks: 0,
            activeLights: 0,
            preset: this.settings.graphicsPreset,
          });
        }
        return;
      }

      if (code === 'F11') {
        e.preventDefault();
        this.toggleFullscreen();
        return;
      }

      if (this.mode === 'title' || this.mode === 'dead') return;

      if (code === 'Escape') {
        e.preventDefault();
        if (this.activeSearch) {
          this.activeSearch = null;
          this.pushFeed('Cancelled search.');
          this.emitHud();
          return;
        }
        if (this.hasAnyModalOpen()) {
          this.onModalAction?.('close_modals');
          this.resumeFromModal();
        } else if (this.mode === 'paused') {
          this.resumeFromModal();
        } else {
          this.pauseGame();
        }
        return;
      }

      if (code === 'Tab' || code === 'KeyI') {
        e.preventDefault();
        this.onModalAction?.('toggle_drawer');
        return;
      }
      if (code === 'KeyM') {
        e.preventDefault();
        this.onModalAction?.('toggle_map');
        return;
      }
      if (code === 'KeyJ') {
        e.preventDefault();
        this.onModalAction?.('toggle_notepad');
        return;
      }
      if (code === 'KeyB') {
        e.preventDefault();
        this.onModalAction?.('toggle_blocks');
        return;
      }

      if (this.hasAnyModalOpen() || this.mode !== 'playing') return;

      this.keys.add(code);

      if (code === 'Space') {
        if (this.mountedBikeId !== null) {
          this.dismountBicycle();
        } else if (this.playMode === 'creative') {
          const nowMs = performance.now();
          if (!e.repeat && nowMs - this.lastSpacePressMs < 290) {
            this.toggleCreativeFlight();
            this.lastSpacePressMs = 0;
          } else {
            if (!e.repeat) this.lastSpacePressMs = nowMs;
            if (!this.player.creativeFlying && !this.tryStartLedgeMantle()) {
              this.jumpJustPressed = true;
            }
          }
        } else if (!this.tryStartLedgeMantle()) {
          this.jumpJustPressed = true;
        }
      }
      if (code === 'KeyV' && !e.repeat) {
        if (this.playMode === 'creative' && this.mountedBikeId === null) {
          this.toggleCreativeFlight();
        }
      }
      if (code === 'KeyC') {
        if (!this.player.creativeFlying) {
          this.crouchToggled = !this.crouchToggled;
          if (this.crouchToggled) this.proneToggled = false;
        }
      }
      if (code === 'KeyZ') {
        if (!this.player.creativeFlying) {
          this.proneToggled = !this.proneToggled;
          if (this.proneToggled) this.crouchToggled = false;
        }
      }
      if (code === 'KeyL') {
        this.toggleLight();
      }
      if (code === 'KeyK') {
        this.igniteNearbyTimberDemo();
      }
      if (code === 'KeyR') {
        this.startReload();
      }
      if (code === 'KeyF') {
        this.performCrosshairInteract();
      }
      if (code === 'KeyG') {
        if (this.tryPickupAimedBedroll()) {
          return;
        }
        this.buildShape =
          this.buildShape === 'single'
            ? 'wall2x2'
            : this.buildShape === 'wall2x2'
              ? 'floor3x1'
              : this.buildShape === 'floor3x1'
                ? 'post3'
                : 'single';
        this.pushFeed(`Build pattern: ${BUILD_SHAPE_LABELS[this.buildShape]}`);
        this.emitHud();
      }

      // Direct number keys 1..9 select hotbar index
      if (code.startsWith('Digit')) {
        const n = parseInt(code.replace('Digit', ''), 10);
        if (n >= 1 && n <= 9) {
          const idx = n - 1;
          if (idx < this.hotbarWheel.length) {
            this.selectHotbarIndex(idx);
          }
        }
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      this.keys.delete(e.code);
    };

    const onMouseDown = (e: MouseEvent) => {
      unlockOnce();
      if (this.mode !== 'playing' || this.hasAnyModalOpen()) return;
      if (e.target !== this.renderer.domElement && !this.pointerLocked) return;

      if (!this.pointerLocked && typeof this.renderer.domElement.requestPointerLock === 'function') {
        this.acquirePointerLock();
      }
      this.draggingLook = true;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;

      if (e.button === 0) {
        this.mouseLeftDown = true;
        const active = this.hotbarWheel[this.activeHotbarIndex];
        if (this.mountedBikeId !== null) {
          return;
        } else if (active?.kind === 'weapon') {
          if (active.weaponCode === 'wpn_hunting_bow') {
            this.isDrawingBow = true;
            this.bowDrawTime = 0;
          } else {
            this.fireCurrentWeapon();
          }
        } else {
          // Flipped block controls: LMB breaks/mines on blocks, tools, and empty hands
          this.isChargingMelee = true;
          this.meleeChargeTime = 0;
        }
      } else if (e.button === 2) {
        this.mouseRightDown = true;
        const active = this.hotbarWheel[this.activeHotbarIndex];
        if (this.mountedBikeId !== null) return;
        if (active?.kind === 'block') {
          this.tryPlaceSelectedBlock();
        } else if (active?.kind === 'melee' && active.meleeId === 'shovel') {
          this.tryTerraformWithShovel();
        }
      }
    };

    const onMouseUp = (e: MouseEvent) => {
      this.draggingLook = false;
      if (e.button === 0) {
        this.mouseLeftDown = false;
        if (this.isDrawingBow) {
          this.releaseHuntingBow();
          this.isDrawingBow = false;
          this.bowDrawTime = 0;
        }
        if (this.isChargingMelee) {
          const active = this.hotbarWheel[this.activeHotbarIndex];
          if (active && (active.kind === 'melee' || active.kind === 'empty_hand')) {
            if (this.miningElapsed < 0.08) {
              this.performMeleeSwing(this.meleeChargeTime >= 0.42);
            }
          }
          this.isChargingMelee = false;
          this.meleeChargeTime = 0;
        }
        this.miningTargetKey = null;
        this.miningElapsed = 0;
      } else if (e.button === 2) {
        this.mouseRightDown = false;
      }
    };

    const onMouseMove = (e: MouseEvent) => {
      if (this.mode !== 'playing' || this.hasAnyModalOpen()) return;
      if (!this.pointerLocked && !this.draggingLook) return;

      let dx = 0;
      let dy = 0;
      if (this.pointerLocked) {
        dx = e.movementX;
        dy = e.movementY;
        // Reject synthetic browser pointer-lock warp spikes (>220px in a single event)
        if (Math.abs(dx) > 220 || Math.abs(dy) > 220) return;
      } else {
        dx = e.clientX - this.lastPointerX;
        dy = e.clientY - this.lastPointerY;
        this.lastPointerX = e.clientX;
        this.lastPointerY = e.clientY;
        if (Math.abs(dx) > 220 || Math.abs(dy) > 220) return;
      }

      // Snappy Half-Life raw mouse response (zero lerp lag!)
      const activeWpn = this.getActiveWeaponState();
      const adsNow = this.mouseRightDown && activeWpn !== null;
      const scopeZoom = adsNow && this.getActiveScopeType() === 'hunting_4x' ? 0.36 : adsNow ? 0.56 : 1.0;
      const sens = 0.0022 * this.settings.mouseSensitivity * scopeZoom;
      if (this.mountedBikeId !== null) {
        // Locked forward pitch on bicycle — head looks side-to-side while handlebars stay anchored to frame!
        this.bikeHeadYawOffset = Math.max(-1.12, Math.min(1.12, this.bikeHeadYawOffset - dx * sens));
      } else {
        this.player.yaw -= dx * sens;
        this.player.pitch = Math.max(-1.52, Math.min(1.52, this.player.pitch - dy * sens));
      }
    };

    const onWheel = (e: WheelEvent) => {
      if (this.mode !== 'playing' || this.hasAnyModalOpen()) return;
      e.preventDefault();
      if (Math.abs(e.deltaY) < 2) return;
      const dir = e.deltaY > 0 ? 1 : -1;
      this.selectHotbarIndex(this.activeHotbarIndex + dir);
    };

    const onPointerLockChange = () => {
      const nowLocked = document.pointerLockElement === this.renderer.domElement;
      const wasLocked = this.pointerLocked;
      this.pointerLocked = nowLocked;
      if (wasLocked && !nowLocked && this.mode === 'playing' && !this.hasAnyModalOpen()) {
        if (performance.now() > this.pointerLockGraceUntil) {
          this.pauseGame();
        }
      }
      this.emitHud();
    };

    const onContextMenu = (e: MouseEvent) => {
      if (this.mode === 'playing') e.preventDefault();
    };

    const onFullscreenChange = () => {
      this.settings.fullscreen = Boolean(document.fullscreenElement);
      this.emitHud();
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('mousedown', onMouseDown);
    window.addEventListener('mouseup', onMouseUp);
    window.addEventListener('mousemove', onMouseMove);
    this.renderer.domElement.addEventListener('wheel', onWheel, { passive: false });
    document.addEventListener('pointerlockchange', onPointerLockChange);
    document.addEventListener('fullscreenchange', onFullscreenChange);
    this.renderer.domElement.addEventListener('contextmenu', onContextMenu);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      this.contextLost = true;
    };
    const onContextRestored = () => {
      this.contextLost = false;
      this.dirtyShadow = true;
      this.renderer.shadowMap.needsUpdate = this.renderer.shadowMap.enabled;
      if (!this.isSoftwareGl) {
        try {
          this.renderer.compile(this.scene, this.camera);
        } catch {
          // ignore
        }
      }
    };
    this.renderer.domElement.addEventListener('webglcontextlost', onContextLost, false);
    this.renderer.domElement.addEventListener('webglcontextrestored', onContextRestored, false);

    this.resizeObserver = new ResizeObserver(() => {
      const w = this.container.clientWidth || window.innerWidth;
      const h = this.container.clientHeight || window.innerHeight;
      if (w < 2 || h < 2) return;
      const pCfg = this.getPresetConfig(this.settings.graphicsPreset);
      this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, pCfg.pixelRatioCap));
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(w, h);
    });
    this.resizeObserver.observe(this.container);

    // Store cleanup handle on instance
    this.cleanupListeners = () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('mouseup', onMouseUp);
      window.removeEventListener('mousemove', onMouseMove);
      this.renderer.domElement.removeEventListener('wheel', onWheel);
      document.removeEventListener('pointerlockchange', onPointerLockChange);
      document.removeEventListener('fullscreenchange', onFullscreenChange);
      this.renderer.domElement.removeEventListener('contextmenu', onContextMenu);
      this.renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      this.renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
      this.resizeObserver?.disconnect();
    };
  }

  private cleanupListeners: () => void = () => {};

  // =========================================================================
  // Weapons, Ballistics, Explosive Barrels, Melee Cleave & Progressive Mining
  // =========================================================================

  private startReload(): void {
    const w = this.getActiveWeaponState();
    if (!w || w.reloadTimer > 0) return;
    if (w.ammoInMag >= w.magCapacity) return;
    const ammoKey = getWeaponAmmoKey(w.code);
    const avail = this.playMode === 'creative' ? 999 : this.ammoReserves[ammoKey] ?? 0;
    if (avail <= 0) {
      this.pushFeed('No spare ammunition in pouches.');
      return;
    }
    const zSkillSpeed = Math.max(0.62, 1 - this.skills.zombies.level * 0.032);
    const baseReload = w.code === 'wpn_hunting_bow' ? 0.55 : w.code === 'wpn_12ga_pump' ? 1.12 : 1.28;
    w.reloadTimer = baseReload * zSkillSpeed;
    this.activeReloadTotal = Math.max(0.1, w.reloadTimer);
    this.audio.playWeaponCycle(w.code === 'wpn_12ga_pump' ? 'pump' : w.code === 'wpn_3030_lever' ? 'lever' : 'reload');
    this.emitHud();
  }

  private releaseHuntingBow(): void {
    const w = this.weaponsByCode['wpn_hunting_bow'];
    if (!w) return;
    if (w.ammoInMag <= 0) {
      this.startReload();
      return;
    }
    const drawFactor = Math.min(1, 0.35 + (this.bowDrawTime / 0.65) * 0.65);
    const cat = getCatalogItemByCode('wpn_hunting_bow');
    if (!cat?.firearm) return;

    w.ammoInMag -= 1;
    this.audio.playBowRelease();
    this.viewmodel.triggerFire(0.55, true);

    const arrowTrait: FirearmTrait = {
      ...cat.firearm,
      muzzleVelocityMs: cat.firearm.muzzleVelocityMs * drawFactor,
      spreadRad: cat.firearm.spreadRad * (1.5 - drawFactor * 0.9),
    };
    _fwd.set(0, 0, -1).applyQuaternion(this.camera.quaternion).normalize();
    _eye.set(this.player.x, this.player.y + this.player.eyeHeight, this.player.z);
    const fwd = _fwd;
    const eyePos = _eye;
    const bloom = getAccuracyBloomFactor(this.player);
    const spawned = spawnFirearmProjectiles(
      arrowTrait,
      eyePos.x,
      eyePos.y,
      eyePos.z,
      fwd.x,
      fwd.y,
      fwd.z,
      this.climate.ambientTempC,
      0.002 + bloom * 0.008,
    );
    this.projectiles.push(...spawned);
    if (this.mpClient?.getStatus() === 'connected') {
      this.mpClient.send({
        type: 'projectile_fire',
        proj: {
          ownerId: this.mpClient.getPlayerId() ?? '',
          x: eyePos.x,
          y: eyePos.y,
          z: eyePos.z,
          dx: fwd.x,
          dy: fwd.y,
          dz: fwd.z,
          weaponCode: w.code,
          suppressed: Boolean(cat.firearm.suppressed),
        },
      });
    }
    if (w.ammoInMag === 0 && (this.ammoReserves.arrows > 0 || this.playMode === 'creative')) {
      this.startReload();
    }
  }

  private fireCurrentWeapon(): void {
    const w = this.getActiveWeaponState();
    if (!w || w.fireCooldown > 0 || w.reloadTimer > 0) return;
    if (w.ammoInMag <= 0) {
      this.startReload();
      return;
    }
    const cat = getCatalogItemByCode(w.code);
    if (!cat?.firearm) return;
    const firearm = cat.firearm;

    w.ammoInMag -= 1;
    w.fireCooldown = 60 / Math.max(30, firearm.rpm);

    // Perception skill tightens recoil; ~2s post-sprint bloom affects hip/aim spread
    const perc = getPerceptionModifiers(
      this.skills.perception.level,
      this.psilocybinPermanentBonus,
      this.player.psilocybinTimer > 0,
    );
    const recoil = computeFirearmRecoil(
      firearm,
      cat.massKg,
      this.player.stance,
      this.mouseRightDown,
      Math.max(0.1, this.player.bio.stamina / 100),
    );
    this.player.pitch = Math.min(1.5, this.player.pitch + recoil.pitchKickRad * perc.recoilMult * (this.mouseRightDown ? 0.65 : 1));
    this.player.yaw += recoil.yawKickRad * perc.recoilMult;
    this.trauma = Math.min(1, this.trauma + recoil.pitchKickRad * 2.8);
    this.viewmodel.triggerFire(Math.min(1.6, 0.55 + recoil.pitchKickRad * 8), firearm.suppressed);

    const ac = computeShotAcoustics(firearm, this.climate.ambientTempC);
    _fwd.set(0, 0, -1).applyQuaternion(this.camera.quaternion).normalize();
    _eye.set(this.player.x, this.player.y + this.player.eyeHeight, this.player.z);
    const fwd = _fwd;
    const eyePos = _eye;

    const bloom = getAccuracyBloomFactor(this.player);
    const adsFactor = this.mouseRightDown ? 0.25 : 1.0;
    const calmFactor = this.player.hempCalmTimer > 0 ? 0.68 : 1.0;
    const swayRad = (firearm.baseSway * perc.swayMult * adsFactor + bloom * 0.018) * calmFactor;

    const spawned = spawnFirearmProjectiles(
      firearm,
      eyePos.x,
      eyePos.y,
      eyePos.z,
      fwd.x,
      fwd.y,
      fwd.z,
      this.climate.ambientTempC,
      swayRad,
    );
    this.projectiles.push(...spawned);
    if (this.mpClient?.getStatus() === 'connected') {
      this.mpClient.send({
        type: 'projectile_fire',
        proj: {
          ownerId: this.mpClient.getPlayerId() ?? '',
          x: eyePos.x,
          y: eyePos.y,
          z: eyePos.z,
          dx: fwd.x,
          dy: fwd.y,
          dz: fwd.z,
          weaponCode: w.code,
          suppressed: Boolean(firearm.suppressed),
        },
      });
    }

    // Sound stimuli for zombies & wildlife
    this.soundStimuli.push({
      x: eyePos.x,
      y: eyePos.y,
      z: eyePos.z,
      db: ac.muzzleReportDb,
      age: 0,
    });
    spookWildlifeByNoise(this.wildlife, this.birds, eyePos.x, eyePos.z, firearm.suppressed ? 16 : 44);

    // Realistic Raider hearing within 30 blocks!
    notifyRaidersOfGunshot(this.raiders, eyePos.x, eyePos.z, firearm.suppressed && firearm.subsonic);

    // Loud punchy caliber-matched gunshot audio
    this.audio.playGunshot(
      firearm.suppressed,
      ac.hasSupersonicCrack,
      Boolean(firearm.pellets && firearm.pellets > 1),
      firearm.action,
    );

    // Muzzle smoke + flash sparks
    this.spawnParticles(eyePos.x + fwd.x * 0.6, eyePos.y - 0.05 + fwd.y * 0.6, eyePos.z + fwd.z * 0.6, 5, 0xf2bf6d, 3.2, 0.06);

    if (w.ammoInMag === 0) {
      const ammoKey = getWeaponAmmoKey(w.code);
      if (this.playMode === 'creative' || (this.ammoReserves[ammoKey] ?? 0) > 0) {
        this.startReload();
      }
    }
    this.emitHud();
  }

  private performMeleeSwing(heavyCleave: boolean): void {
    if (this.meleeCooldown > 0) return;
    const toolId = this.getActiveMeleeId();
    const spec = MELEE_WEAPONS[toolId];
    const staminaCost = heavyCleave ? spec.heavyStamina : spec.lightStamina;
    if (this.player.bio.stamina < staminaCost * 0.5 && this.playMode !== 'creative') return;

    this.player.bio.stamina = Math.max(0, this.player.bio.stamina - staminaCost * 0.7);
    this.meleeCooldown = spec.swingSec;
    this.viewmodel.triggerSwing(heavyCleave);
    this.audio.playMeleeCleave();
    // Subtle tactile camera tilt/kick matching swing weight
    this.trauma = Math.min(1, this.trauma + (heavyCleave ? 0.16 : 0.08));

    _fwd.set(0, 0, -1).applyQuaternion(this.camera.quaternion).normalize();
    _eye.set(this.player.x, this.player.y + this.player.eyeHeight, this.player.z);
    const fwd = _fwd;
    const eye = _eye;

    // Match melee reach reliably to visual weapon length (+0.38m clearance for body radius)
    const reach = spec.reachM + 0.38 + (heavyCleave ? 0.38 : 0);
    const maxHits = heavyCleave ? spec.maxTargets : 1;
    const damageScale = 1 + this.skills.zombies.level * 0.06;
    const dmg = (heavyCleave ? spec.heavyDamage : spec.lightDamage) * damageScale;

    let hitCount = 0;

    // 1. Check infected targets in cleave arc
    for (const inf of this.infected) {
      if (!inf.alive || hitCount >= maxHits) continue;
      const dx = inf.x - eye.x;
      const dy = inf.y + (inf.archetype === 'crawler' ? 0.35 : 1.15) - eye.y;
      const dz = inf.z - eye.z;
      const dist = Math.hypot(dx, dy, dz);
      if (dist > reach + 0.35) continue;
      const dot = dist > 0.01 ? (dx * fwd.x + dy * fwd.y + dz * fwd.z) / dist : 1;
      if (dot < (heavyCleave ? 0.38 : 0.65)) continue;

      const zone = dy > 0.12 ? 'head' : 'torso';
      const ke = dmg * 22;
      const res = applyInfectedBallisticHit(inf, zone, ke, 2, fwd.x, fwd.z, this.player.x, this.player.z, this.infected);
      this.spawnBloodSplatterBurst(inf.x, inf.y + (zone === 'head' ? 1.52 : 1.08), inf.z, fwd.x, fwd.y, fwd.z, heavyCleave ? 14 : 9);
      this.hitMarkerTimer = 0.2;
      this.hitstopTimer = Math.max(this.hitstopTimer, heavyCleave ? 0.055 : 0.032);
      this.trauma = Math.min(1, this.trauma + (heavyCleave ? 0.26 : 0.14));
      hitCount++;
      if (res.killed) {
        this.handleInfectedKilled(inf);
      } else {
        this.audio.playImpact('flesh');
      }
    }

    // 2. Check raiders in cleave arc
    for (const r of this.raiders) {
      if (!r.alive || hitCount >= maxHits) continue;
      const dx = r.x - eye.x;
      const dy = r.y + 1.1 - eye.y;
      const dz = r.z - eye.z;
      const dist = Math.hypot(dx, dy, dz);
      if (dist > reach + 0.35) continue;
      const dot = dist > 0.01 ? (dx * fwd.x + dy * fwd.y + dz * fwd.z) / dist : 1;
      if (dot < (heavyCleave ? 0.38 : 0.65)) continue;
      const res = applyRaiderHit(r, dy > 0.15 ? 'head' : 'torso', dmg * 20, fwd.x, fwd.z);
      this.spawnBloodSplatterBurst(r.x, r.y + 1.1, r.z, fwd.x, fwd.y, fwd.z, heavyCleave ? 12 : 8);
      this.hitMarkerTimer = 0.2;
      this.hitstopTimer = Math.max(this.hitstopTimer, heavyCleave ? 0.05 : 0.028);
      this.trauma = Math.min(1, this.trauma + (heavyCleave ? 0.22 : 0.12));
      hitCount++;
      if (res.killed) this.handleRaiderKilled(r);
    }

    // 3. Check animals in cleave arc
    for (const a of this.wildlife) {
      if (!a.alive || hitCount >= maxHits) continue;
      const dx = a.x - eye.x;
      const dy = a.y + 0.6 - eye.y;
      const dz = a.z - eye.z;
      const dist = Math.hypot(dx, dy, dz);
      if (dist > reach + 0.4) continue;
      const dot = dist > 0.01 ? (dx * fwd.x + dy * fwd.y + dz * fwd.z) / dist : 1;
      if (dot < (heavyCleave ? 0.42 : 0.68)) continue;
      const res = applyAnimalHit(a, dmg * 20, eye.x, eye.z);
      this.spawnBloodSplatterBurst(a.x, a.y + 0.6, a.z, fwd.x, fwd.y, fwd.z, heavyCleave ? 10 : 7);
      this.hitMarkerTimer = 0.18;
      this.hitstopTimer = Math.max(this.hitstopTimer, 0.028);
      this.trauma = Math.min(1, this.trauma + 0.12);
      hitCount++;
      if (res.killed) {
        this.pushFeed(`Felled ${ANIMAL_SPECS[a.species].label} — press [F] to skin/loot.`);
        addSkillXp(this.skills, 'hunting', 26);
      }
    }

    // 4. Voxel hit (explosive barrel, instant fragile break, OR HL2-style melee impact decal/sparks/SFX on any solid block!)
    const vox = this.world.raycast(eye.x, eye.y, eye.z, fwd.x, fwd.y, fwd.z, reach + 0.4, true, false);
    if (vox && hitCount === 0) {
      if (vox.blockId === BLOCK_IDS.EXPLOSIVE_FUEL_BARREL) {
        this.triggerBarrelExplosion(vox.vx, vox.vy, vox.vz);
      } else {
        const tr = getBlockTrait(vox.blockId);
        if (tr && (tr.isFoliage || tr.isGlass || tr.isCrop || tr.isPickupNode)) {
          this.breakVoxelAndCollect(vox.vx, vox.vy, vox.vz, vox.blockId, toolId);
        } else {
          const matKind = classifyBlockMaterial(vox.blockId);
          this.decalManager.spawnImpactDecal(vox.hitX, vox.hitY, vox.hitZ, vox.nx, vox.ny, vox.nz, matKind, true);
          this.spawnMaterialBurst(vox.hitX, vox.hitY, vox.hitZ, matKind, 'melee');
          this.audio.playMaterialImpact(matKind, 'melee');
        }
      }
    }
  }

  private updateBlockPreviewAndCracks(): void {
    const active = this.hotbarWheel[this.activeHotbarIndex];
    const isHoldingBlock = active?.kind === 'block' && active.blockId !== undefined;
    if (!isHoldingBlock || this.mountedBikeId !== null || this.mode !== 'playing' || this.externalModalOpen || Boolean(this.openLootTarget)) {
      this.buildWireframe.visible = false;
      this.buildGhostGroup.visible = false;
      return;
    }

    _fwd.set(0, 0, -1).applyQuaternion(this.camera.quaternion).normalize();
    _eye.set(this.player.x, this.player.y + this.player.eyeHeight, this.player.z);
    const hit = this.world.raycast(_eye.x, _eye.y, _eye.z, _fwd.x, _fwd.y, _fwd.z, 5.2, false, false);
    if (!hit || (hit.nx === 0 && hit.ny === 0 && hit.nz === 0)) {
      this.buildWireframe.visible = false;
      this.buildGhostGroup.visible = false;
      return;
    }

    const px = hit.vx + hit.nx;
    const py = hit.vy + hit.ny;
    const pz = hit.vz + hit.nz;
    const blockId = active.blockId!;

    // Highlight exact adjacent placement grid cell
    this.buildWireframe.visible = true;
    this.buildWireframe.position.set((px + 0.5) * VOXEL_SIZE, (py + 0.5) * VOXEL_SIZE, (pz + 0.5) * VOXEL_SIZE);

    if (blockId === BLOCK_IDS.VAULT_TRAPDOOR_CLOSED || blockId === BLOCK_IDS.WOOD_TRAPDOOR_CLOSED) {
      const cells = this.findTrapdoor2x2Placement(px, py, pz);
      const valid = cells !== null;
      const previewCells = cells ?? [
        [px, py, pz],
        [px + 1, py, pz],
        [px, py, pz + 1],
        [px + 1, py, pz + 1],
      ];
      this.buildGhostGroup.visible = true;
      for (let i = 0; i < this.buildGhostMeshes.length; i++) {
        const m = this.buildGhostMeshes[i];
        if (i < previewCells.length) {
          const [cx, cy, cz] = previewCells[i];
          m.visible = true;
          m.material = valid ? this.buildGhostMatValid : this.buildGhostMatBlocked;
          m.position.set((cx + 0.5) * VOXEL_SIZE, (cy + 0.5) * VOXEL_SIZE, (cz + 0.5) * VOXEL_SIZE);
        } else {
          m.visible = false;
        }
      }
      this.buildWireframe.visible = false;
    } else {
      this.buildGhostGroup.visible = false;
    }
  }

  private findTrapdoor2x2Placement(px: number, py: number, pz: number): Array<[number, number, number]> | null {
    // Try all 4 corner alignments containing (px, py, pz) to seat cleanly inside an exact 2x2 floor/ceiling hole
    const offsets: Array<[number, number]> = [[0, 0], [-1, 0], [0, -1], [-1, -1]];
    for (const [ox, oz] of offsets) {
      const bx = px + ox;
      const bz = pz + oz;
      const cells: Array<[number, number, number]> = [
        [bx, py, bz],
        [bx + 1, py, bz],
        [bx, py, bz + 1],
        [bx + 1, py, bz + 1],
      ];
      let allAir = true;
      for (const [cx, cy, cz] of cells) {
        if (!this.world.inBounds(cx, cy, cz) || this.world.getBlock(cx, cy, cz) !== BLOCK_IDS.AIR) {
          allAir = false;
          break;
        }
      }
      if (!allAir) continue;
      // Require solid rim framing at least 2 opposite edges of the 2x2 opening so trapdoors only sit inside a 2x2 hole
      let solidEdges = 0;
      if (this.world.isSolid(bx - 1, py, bz) && this.world.isSolid(bx - 1, py, bz + 1)) solidEdges++;
      if (this.world.isSolid(bx + 2, py, bz) && this.world.isSolid(bx + 2, py, bz + 1)) solidEdges++;
      if (this.world.isSolid(bx, py, bz - 1) && this.world.isSolid(bx + 1, py, bz - 1)) solidEdges++;
      if (this.world.isSolid(bx, py, bz + 2) && this.world.isSolid(bx + 1, py, bz + 2)) solidEdges++;
      if (solidEdges >= 2) return cells;
    }
    return null;
  }

  private stepProgressiveBlockMining(dt: number): void {
    this.updateBlockPreviewAndCracks();

    const active = this.hotbarWheel[this.activeHotbarIndex];
    const isMiningSlot = active && (active.kind === 'melee' || active.kind === 'empty_hand' || active.kind === 'block');
    if (!this.mouseLeftDown || !isMiningSlot || this.isDrawingBow || this.mountedBikeId !== null) {
      this.miningTargetKey = null;
      this.miningElapsed = 0;
      this.miningBlockName = null;
      this.crackOverlayMesh.visible = false;
      return;
    }

    _fwd.set(0, 0, -1).applyQuaternion(this.camera.quaternion).normalize();
    _eye.set(this.player.x, this.player.y + this.player.eyeHeight, this.player.z);
    const hit = this.world.raycast(_eye.x, _eye.y, _eye.z, _fwd.x, _fwd.y, _fwd.z, 3.8, true, true);
    if (!hit) {
      this.miningTargetKey = null;
      this.miningElapsed = 0;
      this.miningBlockName = null;
      this.crackOverlayMesh.visible = false;
      return;
    }

    const toolId = this.getActiveMeleeId();
    // Creative mode: instant break with ZERO crack overlay
    if (this.playMode === 'creative') {
      this.crackOverlayMesh.visible = false;
      this.breakVoxelAndCollect(hit.vx, hit.vy, hit.vz, hit.blockId, toolId);
      this.miningTargetKey = null;
      this.miningElapsed = 0;
      this.miningBlockName = null;
      return;
    }

    const key = `${hit.vx},${hit.vy},${hit.vz}`;
    if (this.miningTargetKey !== key) {
      this.miningTargetKey = key;
      this.miningElapsed = 0;
      this.miningTotalSec = getBlockBreakTimeSec(hit.blockId, toolId, this.skills.woodcutting.level);
      this.miningBlockName = getBlockCatalogItem(hit.blockId)?.name ?? 'Block';
    }

    this.miningElapsed += dt;

    // Update 4-stage procedural crack overlay directly on the aimed face (offset slightly along normal)
    const progress = Math.max(0, Math.min(0.999, this.miningElapsed / Math.max(0.05, this.miningTotalSec)));
    const stageIdx = Math.min(3, Math.floor(progress * 4));
    this.crackOverlayMat.map = this.crackOverlayTextures[stageIdx];
    this.crackOverlayMat.needsUpdate = true;
    const cx = (hit.vx + 0.5) * VOXEL_SIZE + hit.nx * (VOXEL_SIZE * 0.5 + 0.004);
    const cy = (hit.vy + 0.5) * VOXEL_SIZE + hit.ny * (VOXEL_SIZE * 0.5 + 0.004);
    const cz = (hit.vz + 0.5) * VOXEL_SIZE + hit.nz * (VOXEL_SIZE * 0.5 + 0.004);
    this.crackOverlayMesh.position.set(cx, cy, cz);
    if (hit.nx > 0) this.crackOverlayMesh.rotation.set(0, Math.PI * 0.5, 0);
    else if (hit.nx < 0) this.crackOverlayMesh.rotation.set(0, -Math.PI * 0.5, 0);
    else if (hit.ny > 0) this.crackOverlayMesh.rotation.set(-Math.PI * 0.5, 0, 0);
    else if (hit.ny < 0) this.crackOverlayMesh.rotation.set(Math.PI * 0.5, 0, 0);
    else if (hit.nz < 0) this.crackOverlayMesh.rotation.set(0, Math.PI, 0);
    else this.crackOverlayMesh.rotation.set(0, 0, 0);
    this.crackOverlayMesh.visible = true;

    // Handsaw push-pull audio OR pickaxe/axe mining chips
    if (toolId === 'handsaw') {
      this.sawingAudioAccum -= dt;
      if (this.sawingAudioAccum <= 0) {
        this.sawingAudioAccum = 0.34;
        this.audio.playHandsawStroke();
      }
    } else {
      this.miningAudioAccum -= dt;
      if (this.miningAudioAccum <= 0) {
        this.miningAudioAccum = 0.28;
        const matKind = classifyBlockMaterial(hit.blockId);
        this.audio.playMaterialImpact(matKind, 'melee');
        this.spawnMaterialBurst(hit.hitX, hit.hitY, hit.hitZ, matKind, 'melee');
      }
    }

    if (this.miningElapsed >= this.miningTotalSec) {
      this.breakVoxelAndCollect(hit.vx, hit.vy, hit.vz, hit.blockId, toolId);
      this.miningTargetKey = null;
      this.miningElapsed = 0;
      this.miningBlockName = null;
      this.crackOverlayMesh.visible = false;
    }
  }

  private breakVoxelAndCollect(
    vx: number,
    vy: number,
    vz: number,
    blockId: number,
    toolId: MeleeWeaponId,
  ): void {
    const tr = getBlockTrait(blockId);
    if (blockId === BLOCK_IDS.EXPLOSIVE_FUEL_BARREL) {
      this.triggerBarrelExplosion(vx, vy, vz);
      return;
    }

    const isTrapdoor =
      blockId === BLOCK_IDS.WOOD_TRAPDOOR_CLOSED ||
      blockId === BLOCK_IDS.WOOD_TRAPDOOR_OPEN ||
      blockId === BLOCK_IDS.VAULT_TRAPDOOR_CLOSED ||
      blockId === BLOCK_IDS.VAULT_TRAPDOOR_OPEN;
    const doorFamily = getDoorFamily(blockId);
    let handledDoorCollect = false;

    if (doorFamily) {
      // Break entire connected multi-voxel door assembly together (2x4 pine/iron or 3x4 vault) and collect 1 complete door item!
      const doorVoxels = collectConnectedDoorVoxels(this.world, vx, vy, vz);
      for (const dv of doorVoxels) {
        this.world.setBlock(dv.vx, dv.vy, dv.vz, BLOCK_IDS.AIR, true);
        this.recordVoxelDelta(dv.vx, dv.vy, dv.vz, BLOCK_IDS.AIR);
      }
      const dropDoorId = getDoorClosedItemId(doorFamily);
      addItemToGrid(this.inventory.slots, makeBlockInventoryItem(dropDoorId, 1));
      const cat = getBlockCatalogItem(dropDoorId);
      this.pushFeed(`Removed full ${cat?.name ?? 'Door'} (${doorVoxels.length} panels) → +1 Door.`);
      handledDoorCollect = true;
    } else if (isTrapdoor) {
      // Break entire connected 2x2 trapdoor assembly together so no 1/4th floats!
      const pairId =
        blockId === BLOCK_IDS.WOOD_TRAPDOOR_CLOSED ? BLOCK_IDS.WOOD_TRAPDOOR_OPEN
        : blockId === BLOCK_IDS.WOOD_TRAPDOOR_OPEN ? BLOCK_IDS.WOOD_TRAPDOOR_CLOSED
        : blockId === BLOCK_IDS.VAULT_TRAPDOOR_CLOSED ? BLOCK_IDS.VAULT_TRAPDOOR_OPEN
        : BLOCK_IDS.VAULT_TRAPDOOR_CLOSED;
      const queue: Array<[number, number, number]> = [[vx, vy, vz]];
      const seen = new Set<string>([`${vx},${vy},${vz}`]);
      while (queue.length > 0 && seen.size < 16) {
        const [cx, cy, cz] = queue.shift()!;
        this.world.setBlock(cx, cy, cz, BLOCK_IDS.AIR, true);
        this.recordVoxelDelta(cx, cy, cz, BLOCK_IDS.AIR);
        const adj: Array<[number, number, number]> = [
          [1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1],
        ];
        for (const [dx, dy, dz] of adj) {
          const nx = cx + dx;
          const ny = cy + dy;
          const nz = cz + dz;
          const key = `${nx},${ny},${nz}`;
          if (seen.has(key)) continue;
          const nid = this.world.getBlock(nx, ny, nz);
          if (nid === blockId || nid === pairId) {
            seen.add(key);
            queue.push([nx, ny, nz]);
          }
        }
      }
      this.pushFeed(`Removed full ${getBlockCatalogItem(blockId)?.name ?? 'Trapdoor'} (${seen.size} panels).`);
    } else {
      this.world.setBlock(vx, vy, vz, BLOCK_IDS.AIR, true);
      this.recordVoxelDelta(vx, vy, vz, BLOCK_IDS.AIR);
      if (tr?.workstationKind || blockId === BLOCK_IDS.FLUORESCENT_LIGHT_BLOCK) {
        this.workbenchScanAccum = 99;
      }
    }

    // Pop any grass/flowers directly above
    this.world.breakUnsupportedFoliageAbove(vx, vy, vz);

    // Immediate canopy & trunk collapse when chopping any tree log!
    if (handledDoorCollect) {
      // Already collected the complete door item above
    } else if (tr?.isTreeLog) {
      const removed = this.world.collapseUnsupportedTreeLeaves(vx, vy, vz);
      if (removed > 0) {
        const cx = (vx + 0.5) * VOXEL_SIZE;
        const cy = (vy + 4) * VOXEL_SIZE;
        const cz = (vz + 0.5) * VOXEL_SIZE;
        this.spawnParticles(cx, cy, cz, 12, 0x4f7545, 2.8, 0.08);
      }

      if (toolId === 'handsaw') {
        // Handsaw yields clean Milled Lumber planks!
        const yieldCount = 3 + (this.skills.woodcutting.level >= 2 ? 1 : 0);
        this.pouch.lumber += yieldCount;
        this.pushFeed(`Handsawed log into +${yieldCount} Milled Lumber.`);
      } else {
        const yieldWood = 2 + (toolId === 'fire_axe' ? 1 : 0);
        this.pouch.wood += yieldWood;
        this.pushFeed(`Chopped +${yieldWood} Timber Logs.`);
      }
      const wc = addSkillXp(this.skills, 'woodcutting', 22);
      if (wc.leveledUp) this.pushFeed(`${wc.skillLabel} Lv.${wc.newLevel}!`);
    } else if (blockId === BLOCK_IDS.TREE_SIDE_BRANCH) {
      this.pouch.sticks += 2;
      addItemToGrid(this.inventory.slots, makeMaterialInventoryItem('sticks', 'Green Sticks', 2, '#7d6342', 'STK'));
      this.pushFeed('Snapped tree branch (+2 Green Sticks).');
    } else if (blockId === BLOCK_IDS.ROLL_FRONT_URANIUM_ORE || blockId === BLOCK_IDS.BITUMINOUS_COAL_SEAM) {
      if (blockId === BLOCK_IDS.BITUMINOUS_COAL_SEAM) {
        this.pouch.coal += 3;
        addItemToGrid(this.inventory.slots, makeMaterialInventoryItem('coal', 'Coal', 3, '#3c4045', 'COL'));
        this.pushFeed('Mined +3 Coal.');
      } else {
        this.pouch.lead += 2;
        addItemToGrid(this.inventory.slots, makeMaterialInventoryItem('lead', 'Lead Ore', 2, '#5a626a', 'LED'));
        this.pushFeed('Extracted Uranium-Lead Ore (+2 Lead).');
      }
    } else if (blockId === BLOCK_IDS.CANNABIS_CROP) {
      this.pouch.hemp += 2;
      addItemToGrid(this.inventory.slots, makeMaterialInventoryItem('hemp', 'Wild Hemp', 2, '#5c7c48', 'HMP'));
      this.checkQuestInventoryProgress();
      this.pushFeed('Harvested +2 Wild Hemp.');
    } else if (blockId === BLOCK_IDS.PSILOCYBIN_MUSHROOM) {
      this.pouch.mushrooms += 1;
      addItemToGrid(this.inventory.slots, makeMedicalInventoryItem('psilocybin_mushroom', 1));
      this.pushFeed('Collected Meadow Cap Mushroom.');
    } else if (blockId === BLOCK_IDS.YARROW) {
      this.pouch.yarrowHerbs += 2;
      addItemToGrid(this.inventory.slots, makeMaterialInventoryItem('yarrowHerbs', 'Yarrow Herb', 2, '#759462', 'YRW'));
      this.checkQuestInventoryProgress();
      this.pushFeed('Gathered +2 Mountain Yarrow.');
    } else if (blockId === BLOCK_IDS.GROUND_ROCK_NODE) {
      this.pouch.stone += 2;
      this.pouch.flint = (this.pouch.flint ?? 0) + 1;
      addItemToGrid(this.inventory.slots, makeMaterialInventoryItem('stone', 'River Stone', 2, '#7d807a', 'STN'));
      addItemToGrid(this.inventory.slots, makeMaterialInventoryItem('flint', 'Sharp Flint', 1, '#585c57', 'FLN'));
      this.pushFeed('Picked up +2 Stone & +1 Sharp Flint.');
    } else if (blockId === BLOCK_IDS.FALLEN_BRANCH_NODE) {
      this.pouch.wood += 1;
      this.pouch.sticks += 2;
      addItemToGrid(this.inventory.slots, makeMaterialInventoryItem('sticks', 'Green Sticks', 2, '#7d6342', 'STK'));
      this.pushFeed('Gathered +2 Green Sticks & +1 Branch.');
    } else if (
      blockId === BLOCK_IDS.BIG_SAGEBRUSH ||
      blockId === BLOCK_IDS.SILVER_SAGEBRUSH ||
      blockId === BLOCK_IDS.RUBBER_RABBITBRUSH ||
      blockId === BLOCK_IDS.BUFFALO_GRASS ||
      blockId === BLOCK_IDS.BLUEBUNCH_WHEATGRASS
    ) {
      this.pouch.thatch = (this.pouch.thatch ?? 0) + 2;
      addItemToGrid(this.inventory.slots, makeMaterialInventoryItem('thatch', 'Thatch / Fiber', 2, '#9a9054', 'FBR'));
      this.pushFeed('Cut +2 Thatch / Plant Fiber.');
    } else if (!tr?.isTreeLeaf && !tr?.isFoliage) {
      // 1-slot-per-block-type stack!
      const leftover = addItemToGrid(this.inventory.slots, makeBlockInventoryItem(blockId, 1));
      if (leftover === 0) {
        const cat = getBlockCatalogItem(blockId);
        this.pushFeed(`Collected ${cat?.name ?? 'Block'} (stacked up to 64).`);
      }
    }

    // Structural collapse check for walls/pillars
    const res = solveStructuralCollapse(this.world, [{ vx, vy, vz }]);
    if (res.detachedBodies.length > 0) {
      this.detachedBodies.push(...res.detachedBodies);
      this.spawnDebrisMeshes(res.detachedBodies);
    }

    const breakMat = classifyBlockMaterial(blockId);
    this.spawnMaterialBurst((vx + 0.5) * VOXEL_SIZE, (vy + 0.5) * VOXEL_SIZE, (vz + 0.5) * VOXEL_SIZE, breakMat, 'break');
    if (tr?.isGlass) {
      this.audio.playGlassShatter();
    } else {
      this.audio.playMaterialImpact(breakMat, 'break');
    }
    this.rebuildHotbarWheel();
    this.remeshAllDirtySubchunks();
    this.emitHud();
  }

  private triggerBarrelExplosion(vx: number, vy: number, vz: number, depth = 0): void {
    if (depth > 3) return;
    const res = this.world.detonateExplosion(vx, vy, vz, 4);
    const wx = (vx + 0.5) * VOXEL_SIZE;
    const wy = (vy + 0.5) * VOXEL_SIZE;
    const wz = (vz + 0.5) * VOXEL_SIZE;

    if (depth === 0) {
      this.audio.playExplosionBoom();
      this.trauma = Math.min(1, this.trauma + 0.75);
      this.pushBanner('FUEL BARREL DETONATION!');
    }
    this.spawnParticles(wx, wy, wz, 28, 0xf28c3d, 7.5, 0.14);
    this.spawnParticles(wx, wy + 0.5, wz, 16, 0x3b3530, 5.2, 0.18);

    // Blast damage to zombies, raiders & player
    for (const inf of this.infected) {
      if (!inf.alive) continue;
      const d = Math.hypot(inf.x - wx, inf.z - wz);
      if (d < 5.5) {
        const hit = applyInfectedBallisticHit(inf, 'torso', (1 - d / 6) * 4500, 4, (inf.x - wx) || 1, (inf.z - wz) || 1);
        if (hit.killed) this.handleInfectedKilled(inf);
      }
    }
    for (const r of this.raiders) {
      if (!r.alive) continue;
      const d = Math.hypot(r.x - wx, r.z - wz);
      if (d < 5.5) {
        const hit = applyRaiderHit(r, 'torso', (1 - d / 6) * 4500);
        if (hit.killed) this.handleRaiderKilled(r);
      }
    }
    const playerD = Math.hypot(this.player.x - wx, this.player.z - wz);
    if (playerD < 5.5 && this.playMode !== 'creative') {
      const totalArmor = computeGearStats(this.equippedGear, this.skills.endurance.level).totalArmor;
      const dmg = Math.round((1 - playerD / 6) * 58 * (1 - totalArmor));
      applyPlayerTrauma(this.player, 'thorax', dmg, 0.3, 0);
      this.damageFlashTimer = 0.45;
    }

    if (res.burntCrops > 0) {
      this.pushFeed(`Explosion scorched ${res.burntCrops} hemp plants into smoldering ash.`);
    }

    for (const next of res.chainCenters) {
      this.triggerBarrelExplosion(next.vx, next.vy, next.vz, depth + 1);
    }
    this.remeshAllDirtySubchunks();
  }

  private tryPlaceSelectedBlock(): void {
    const active = this.hotbarWheel[this.activeHotbarIndex];
    const blockId = active?.kind === 'block' && active.blockId ? active.blockId : this.selectedBuildBlockId;
    const blkCode = `block_${blockId}`;
    const hasCount =
      this.playMode === 'creative'
        ? 99
        : this.inventory.slots.reduce((acc, s) => acc + (s?.code === blkCode ? s.quantity : 0), 0);
    if (hasCount <= 0) {
      this.pushFeed('No remaining blocks of that type in backpack.');
      return;
    }

    _fwd.set(0, 0, -1).applyQuaternion(this.camera.quaternion).normalize();
    _eye.set(this.player.x, this.player.y + this.player.eyeHeight, this.player.z);
    const hit = this.world.raycast(_eye.x, _eye.y, _eye.z, _fwd.x, _fwd.y, _fwd.z, 5.2, false, false);
    if (!hit || (hit.nx === 0 && hit.ny === 0 && hit.nz === 0)) return;

    const px = hit.vx + hit.nx;
    const py = hit.vy + hit.ny;
    const pz = hit.vz + hit.nz;
    if (!this.world.inBounds(px, py, pz)) return;

    // Enforce 2×2 hole placement for Vault & Wood Trapdoors (never place as a 1×1 tile!)
    if (blockId === BLOCK_IDS.VAULT_TRAPDOOR_CLOSED || blockId === BLOCK_IDS.WOOD_TRAPDOOR_CLOSED) {
      const cells = this.findTrapdoor2x2Placement(px, py, pz);
      if (!cells) {
        this.pushFeed('Trapdoor requires a clear 2×2 framed opening.');
        return;
      }
      for (const [cx, cy, cz] of cells) {
        this.world.setBlock(cx, cy, cz, blockId, true);
        this.recordVoxelDelta(cx, cy, cz, blockId);
      }
      if (this.playMode !== 'creative') {
        removeItemCodeFromGrid(this.inventory.slots, blkCode, 1);
      }
      const tdMat = classifyBlockMaterial(blockId);
      this.spawnMaterialBurst((px + 0.5) * VOXEL_SIZE, (py + 0.5) * VOXEL_SIZE, (pz + 0.5) * VOXEL_SIZE, tdMat, 'place');
      this.audio.playMaterialImpact(tdMat, 'place');
      this.pushFeed(`Installed 2×2 ${getBlockCatalogItem(blockId)?.name ?? 'Trapdoor'}.`);
      this.rebuildHotbarWheel();
      this.remeshAllDirtySubchunks();
      this.emitHud();
      return;
    }

    // Multi-voxel full door assembly spawning (2×4 pine/iron door or 3×4 vault blast door perpendicular to player yaw!)
    const doorFamily = getDoorFamily(blockId);
    if (doorFamily) {
      const placement = computeDoorPlacementVoxels(this.world, px, py, pz, blockId, this.player.yaw);
      if (!placement) {
        this.pushFeed('Not enough clear space to place full door frame.');
        return;
      }
      // Verify none of the door panels overlap the player collider
      for (const dv of placement.voxels) {
        const wx = (dv.vx + 0.5) * VOXEL_SIZE;
        const wy = dv.vy * VOXEL_SIZE;
        const wz = (dv.vz + 0.5) * VOXEL_SIZE;
        if (
          Math.hypot(wx - this.player.x, wz - this.player.z) < 0.4 &&
          wy >= this.player.y - 0.1 &&
          wy <= this.player.y + this.player.eyeHeight + 0.15
        ) {
          return;
        }
      }
      for (const dv of placement.voxels) {
        this.world.setBlock(dv.vx, dv.vy, dv.vz, placement.placedId, true);
        this.recordVoxelDelta(dv.vx, dv.vy, dv.vz, placement.placedId);
      }
      if (this.playMode !== 'creative') {
        removeItemCodeFromGrid(this.inventory.slots, blkCode, 1);
      }
      const doorMat = classifyBlockMaterial(placement.placedId);
      this.spawnMaterialBurst((px + 0.5) * VOXEL_SIZE, (py + 0.5) * VOXEL_SIZE, (pz + 0.5) * VOXEL_SIZE, doorMat, 'place');
      this.audio.playMaterialImpact(doorMat, 'place');
      const cat = getBlockCatalogItem(placement.placedId);
      this.pushFeed(`Installed full ${cat?.name ?? 'Door'} (${placement.voxels.length} panels).`);
      this.rebuildHotbarWheel();
      this.remeshAllDirtySubchunks();
      this.emitHud();
      return;
    }

    // Don't trap player inside placed solid voxel (1×1×3 half-voxel collision)
    const wx = (px + 0.5) * VOXEL_SIZE;
    const wy = py * VOXEL_SIZE;
    const wz = (pz + 0.5) * VOXEL_SIZE;
    if (Math.hypot(wx - this.player.x, wz - this.player.z) < 0.34 && wy >= this.player.y - 0.05 && wy < this.player.y + 1.5) {
      return;
    }

    this.world.setBlock(px, py, pz, blockId, true);
    const placeTrait = getBlockTrait(blockId);
    if (placeTrait?.workstationKind || placeTrait?.isStair) {
      this.world.setBlockFacing(px, py, pz, computeFacingTowardPlayer(this.player.yaw));
    }
    this.recordVoxelDelta(px, py, pz, blockId);
    if (placeTrait?.workstationKind || blockId === BLOCK_IDS.FLUORESCENT_LIGHT_BLOCK) {
      this.workbenchScanAccum = 99;
      this.scanNearbyWorkbenchesAndLights();
    }
    if (this.playMode !== 'creative') {
      removeItemCodeFromGrid(this.inventory.slots, blkCode, 1);
    }
    const placeMat = classifyBlockMaterial(blockId);
    this.spawnMaterialBurst(wx, wy + VOXEL_SIZE * 0.5, wz, placeMat, 'place');
    this.audio.playMaterialImpact(placeMat, 'place');
    this.rebuildHotbarWheel();
    this.remeshAllDirtySubchunks();
    this.emitHud();
  }

  private tryTerraformWithShovel(): void {
    _fwd.set(0, 0, -1).applyQuaternion(this.camera.quaternion).normalize();
    _eye.set(this.player.x, this.player.y + this.player.eyeHeight, this.player.z);
    const hit = this.world.raycast(_eye.x, _eye.y, _eye.z, _fwd.x, _fwd.y, _fwd.z, 5.2, true, false);
    if (!hit) return;

    const lowering = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
    const isNatural = (id: number) =>
      (id >= BLOCK_IDS.HIGH_PLAINS_LOAM && id <= BLOCK_IDS.SHALE_TALUS) ||
      id === BLOCK_IDS.SNOW_DRIFT ||
      id === BLOCK_IDS.PACKED_SNOW ||
      id === BLOCK_IDS.WET_BENTONITE_CLAY ||
      id === BLOCK_IDS.DRY_BENTONITE_CLAY ||
      id === BLOCK_IDS.RIVER_SILT;

    if (!isNatural(hit.blockId)) {
      this.pushFeed('Shovel terraforms natural soil, clay, gravel, silt, or snow.');
      return;
    }

    if (lowering) {
      this.world.setBlock(hit.vx, hit.vy, hit.vz, BLOCK_IDS.AIR, true);
      this.recordVoxelDelta(hit.vx, hit.vy, hit.vz, BLOCK_IDS.AIR);
      this.pouch.stone += 1;
      this.spawnParticles(hit.hitX, hit.hitY, hit.hitZ, 6, 0x6f5a42, 2.2, 0.055);
      this.audio.playFootstep('Dirt');
    } else {
      const px = hit.vx + hit.nx;
      const py = hit.vy + hit.ny;
      const pz = hit.vz + hit.nz;
      if (!this.world.inBounds(px, py, pz)) return;
      if (this.world.getBlock(px, py, pz) !== BLOCK_IDS.AIR) return;
      this.world.setBlock(px, py, pz, hit.blockId, true);
      this.recordVoxelDelta(px, py, pz, hit.blockId);
      this.spawnParticles((px + 0.5) * VOXEL_SIZE, (py + 0.5) * VOXEL_SIZE, (pz + 0.5) * VOXEL_SIZE, 6, 0x7e664b, 2.0, 0.055);
      this.audio.playFootstep('Dirt');
    }
    this.remeshAllDirtySubchunks();
    this.emitHud();
  }

  private tryStartLedgeMantle(): boolean {
    if (this.mantleTimer > 0 || this.player.onLadder || this.player.isSwimming) return false;
    const fwdX = -Math.sin(this.player.yaw);
    const fwdZ = -Math.cos(this.player.yaw);
    const probeX = this.player.x + fwdX * 0.62;
    const probeZ = this.player.z + fwdZ * 0.62;
    const feetVy = Math.floor(this.player.y / VOXEL_SIZE);
    const pvx = Math.floor(probeX / VOXEL_SIZE);
    const pvz = Math.floor(probeZ / VOXEL_SIZE);

    const chestBlocked = this.world.isSolid(pvx, feetVy + 1, pvz) || this.world.isSolid(pvx, feetVy + 2, pvz);
    if (!chestBlocked) return false;

    for (let dy = 2; dy <= 3; dy++) {
      const topSolid = this.world.isSolid(pvx, feetVy + dy - 1, pvz);
      const clear1 = !this.world.isSolid(pvx, feetVy + dy, pvz);
      const clear2 = !this.world.isSolid(pvx, feetVy + dy + 1, pvz);
      const clear3 = !this.world.isSolid(pvx, feetVy + dy + 2, pvz);
      if (topSolid && clear1 && clear2 && clear3) {
        this.mantleTimer = this.mantleDuration;
        this.mantleStartX = this.player.x;
        this.mantleStartY = this.player.y;
        this.mantleStartZ = this.player.z;
        this.mantleTargetX = probeX;
        this.mantleTargetY = (feetVy + dy) * VOXEL_SIZE + 0.02;
        this.mantleTargetZ = probeZ;
        this.player.vy = 0;
        this.audio.playFoliageRustle();
        return true;
      }
    }
    return false;
  }

  private toggleCreativeFlight(): void {
    if (this.playMode !== 'creative') return;
    const next = !this.player.creativeFlying;
    this.player.creativeFlying = next;
    this.player.creativeNoclip = next;
    this.player.vy = 0;
    this.crouchToggled = false;
    this.proneToggled = false;
    if (next) this.activeSearch = null;
    this.pushBanner(
      next
        ? 'NOCLIP FLIGHT · [Space] Up · [C] Down · [Shift] Boost'
        : 'CREATIVE FLIGHT OFF',
    );
    this.emitHud();
  }

  private startTimedSearch(
    key: string,
    label: string,
    x: number,
    z: number,
    durationSec: number,
    onComplete: () => void,
  ): void {
    if (this.openedSearchKeys.has(key) || this.playMode === 'creative') {
      this.openedSearchKeys.add(key);
      onComplete();
      return;
    }
    this.activeSearch = {
      key,
      label,
      durationSec: Math.max(0.4, durationSec),
      elapsedSec: 0,
      x,
      z,
      nextAudioAt: 0.38,
      onComplete,
    };
    this.audio.playSearchRummage();
    this.emitHud();
  }

  private dismountBicycle(): void {
    if (this.mountedBikeId === null) return;
    const bike = this.bicycles.find((b) => b.id === this.mountedBikeId);
    if (bike) {
      bike.mounted = false;
      this.player.x = bike.x + Math.cos(bike.yaw) * 0.72;
      this.player.z = bike.z - Math.sin(bike.yaw) * 0.72;
      this.player.y = bike.y + 0.05;
      this.player.yaw = bike.yaw - Math.PI;
    }
    this.mountedBikeId = null;
    this.bikeHeadYawOffset = 0;
    this.bikeSteerInput = 0;
    this.applyActiveHotbarToViewmodel();
    this.pushFeed('Dismounted trail bicycle.');
    this.emitHud();
  }

  private startBedSleep(bedName: string): void {
    if (this.sleepTimer > 0) return;
    if (this.mpClient?.getStatus() === 'connected') {
      this.mpSleepRequested = !this.mpSleepRequested;
      this.mpClient.send({ type: 'sleep_set', sleeping: this.mpSleepRequested });
      this.mouseLeftDown = false;
      this.mouseRightDown = false;
      this.keys.clear();
      if (this.mountedBikeId !== null) this.dismountBicycle();
      const status = this.mpClient.getSleepStatus();
      this.pushBanner(
        this.mpSleepRequested
          ? `Waiting for other survivors to rest (${status ? `${status.sleeping + 1}/${status.total}` : '...'})`
          : 'Left bed — sleep cancelled.',
      );
      this.emitHud();
      return;
    }
    this.sleepTimer = this.sleepDuration;
    this.sleepAdvanced = false;
    this.mouseLeftDown = false;
    this.mouseRightDown = false;
    this.keys.clear();
    if (this.mountedBikeId !== null) this.dismountBicycle();
    this.pushBanner(`Resting in ${bedName}...`);
    this.emitHud();
  }

  private updateDistantLodRings(force = false, overrideX?: number, overrideZ?: number): void {
    const cx = overrideX ?? this.player.x;
    const cz = overrideZ ?? this.player.z;
    const cvx = Math.floor(cx / VOXEL_SIZE);
    const cvz = Math.floor(cz / VOXEL_SIZE);
    if (!force && Number.isFinite(this.lastLodVx) && Math.hypot(cvx - this.lastLodVx, cvz - this.lastLodVz) < 48) {
      return;
    }
    this.lastLodVx = cvx;
    this.lastLodVz = cvz;

    while (this.lodGroup.children.length > 0) {
      const m = this.lodGroup.children[0] as THREE.Mesh;
      this.lodGroup.remove(m);
      m.geometry.dispose();
    }

    const seed = this.genWorld.seed;
    const sample = (vx: number, vz: number) => {
      const vy = sampleInfiniteTerrainHeightVy(vx, vz, seed);
      const biome = getBiomeAt(vx, vz, seed);
      let tileId: number = WYTEX_TILES.LOAM;
      let tintR = 1.0;
      let tintG = 1.0;
      let tintB = 1.0;
      if (vy >= WATER_LEVEL_VY + 24) {
        tileId = WYTEX_TILES.SNOW;
      } else if (biome === 'alpine_ridge') {
        tileId = vy >= WATER_LEVEL_VY + 18 ? WYTEX_TILES.SNOW : WYTEX_TILES.GRANITE;
      } else if (biome === 'red_badlands') {
        tileId = WYTEX_TILES.SHALE;
      } else if (biome === 'sage_plains') {
        tileId = WYTEX_TILES.SAGE_SOIL;
        tintR = 0.94;
        tintG = 0.98;
        tintB = 0.92;
      } else if (biome === 'river_meadow' || biome === 'conifer_forest') {
        tileId = WYTEX_TILES.SAGE_SOIL;
        tintR = 0.80;
        tintG = 0.93;
        tintB = 0.76;
      } else {
        tileId = WYTEX_TILES.LOAM;
      }
      return { vy, tileId, tintR, tintG, tintB };
    };

    const isColLoaded = (colX: number, colZ: number) => {
      for (let cy = 0; cy < CHUNKS_Y; cy++) {
        if (this.subchunkMeshes.has(chunkId(colX, cy, colZ))) return true;
      }
      return false;
    };

    const isLandmarkLoaded = (lm: { kind: Parameters<typeof getStructureFootprintBounds>[0]; vx: number; vy: number; vz: number }) => {
      const bounds = getStructureFootprintBounds(lm.kind);
      const structCy = Math.max(1, Math.min(CHUNKS_Y - 1, Math.floor((lm.vy + 4) / SUBCHUNK_SIZE)));
      const groundCy = Math.max(0, structCy - 1);
      const pts: Array<[number, number]> = [
        [lm.vx, lm.vz],
        [lm.vx + bounds.minX * 0.75, lm.vz + bounds.minZ * 0.75],
        [lm.vx + bounds.maxX * 0.75, lm.vz + bounds.minZ * 0.75],
        [lm.vx + bounds.minX * 0.75, lm.vz + bounds.maxZ * 0.75],
        [lm.vx + bounds.maxX * 0.75, lm.vz + bounds.maxZ * 0.75],
      ];
      for (const [px, pz] of pts) {
        const cx = Math.floor(px / SUBCHUNK_SIZE);
        const cz = Math.floor(pz / SUBCHUNK_SIZE);
        if (!this.world.isColumnGenerated(cx, cz)) return false;
        const kStruct = chunkId(cx, structCy, cz);
        const kGround = chunkId(cx, groundCy, cz);
        const structReady = !this.world.dirtyKeys.has(kStruct) && this.subchunkMeshes.has(kStruct);
        const groundReady = !this.world.dirtyKeys.has(kGround) && this.subchunkMeshes.has(kGround);
        if (!structReady && !groundReady) return false;
      }
      return true;
    };

    const loadR = Math.max(4, Math.min(10, Math.round(this.settings.renderDistanceChunks ?? 6)));
    const baseInnerVox = Math.max(48, (loadR - 1) * SUBCHUNK_SIZE);
    const tierScale = this.isSoftwareGl ? 0.65 : 1.0;
    const maxTierCount = this.isSoftwareGl ? 3 : LOD_TIER_SPECS.length;
    const shadowsEnabled = !this.isSoftwareGl && this.settings.shadowsEnabled;

    // Gather deterministic distant landmarks across all active LOD rings once
    let maxOuterVox = baseInnerVox;
    for (let i = 0; i < maxTierCount; i++) {
      maxOuterVox += Math.round(LOD_TIER_SPECS[i].ringSpanVox * tierScale);
    }
    const landmarks = sampleLandmarksForLod(cvx, cvz, maxOuterVox + 40, seed);
    const heightSampler = (vx: number, vz: number) => sampleInfiniteTerrainHeightVy(vx, vz, seed);
    const treeSampler = (vx: number, vz: number) => sampleLodTreeHint(vx, vz, seed);

    let innerR = baseInnerVox;
    for (let i = 0; i < maxTierCount; i++) {
      const spec = LOD_TIER_SPECS[i];
      const outerR = innerR + Math.round(spec.ringSpanVox * tierScale);
      const stride = this.isSoftwareGl ? Math.max(6, spec.strideVox * 2) : spec.strideVox;
      const isHorizon = spec.detailFraction <= 0.125;
      const mat = isHorizon ? this.wytexGpu.lodNoShadowMaterial : this.wytexGpu.lodMaterial;

      const ringGeo = buildLodTerrainRing(sample, cvx, cvz, innerR, outerR, stride, isColLoaded, spec.ySinkM, WATER_LEVEL_VY);
      if (ringGeo) {
        const mesh = new THREE.Mesh(ringGeo, mat);
        mesh.receiveShadow = shadowsEnabled && spec.receiveShadow && !isHorizon;
        mesh.castShadow = false;
        this.lodGroup.add(mesh);
      }

      const propsGeo = buildLodFoliageAndStructures(
        heightSampler,
        treeSampler,
        landmarks,
        cvx,
        cvz,
        innerR,
        outerR,
        this.isSoftwareGl ? Math.max(16, spec.treeStepVox * 2) : spec.treeStepVox,
        spec.detailFraction,
        isColLoaded,
        isLandmarkLoaded,
        i === 0,
      );
      if (propsGeo) {
        const pMesh = new THREE.Mesh(propsGeo, mat);
        pMesh.castShadow = shadowsEnabled && spec.castShadow && !isHorizon;
        pMesh.receiveShadow = shadowsEnabled && spec.receiveShadow && !isHorizon;
        this.lodGroup.add(pMesh);
      }

      innerR = outerR;
    }
  }

  private tryPickupAimedBedroll(): boolean {
    if (this.mode !== 'playing' || this.hasAnyModalOpen()) return false;
    const eyeX = this.player.x;
    const eyeY = this.player.y + this.player.eyeHeight;
    const eyeZ = this.player.z;
    _fwd.set(0, 0, -1).applyQuaternion(this.camera.quaternion).normalize();
    const fwd = _fwd;
    let bestIdx = -1;
    let bestDist = Infinity;
    for (let i = 0; i < this.containers.length; i++) {
      const c = this.containers[i];
      if (c.kind !== 'bedroll') continue;
      const dx = c.x - eyeX;
      const dy = c.y + 0.16 - eyeY;
      const dz = c.z - eyeZ;
      const dist = Math.hypot(dx, dy, dz);
      if (dist > 3.5 || dist < 0.2) continue;
      const dot = (dx * fwd.x + dy * fwd.y + dz * fwd.z) / dist;
      if (dot > 0.91 && dist < bestDist) {
        bestDist = dist;
        bestIdx = i;
      }
    }
    if (bestIdx < 0) return false;
    const picked = this.containers[bestIdx];
    const added = addItemToGrid(this.inventory.slots, makeBedrollInventoryItem());
    if (!added) {
      this.pushBanner('Backpack full — make room to pack up the Bedroll!');
      return true;
    }
    this.containers.splice(bestIdx, 1);
    this.furnitureRenderer.sync(this.containers, this.isSubchunkReadyForProps);
    this.syncExtraColliders();
    this.audio.playGatherChime();
    this.pushFeed(`Packed up ${picked.label} into backpack (use from Inventory to deploy).`);
    this.emitHud();
    return true;
  }

  // =========================================================================
  // STRICT Crosshair-Only [F] Interact Prompt & Execution
  // =========================================================================

  private computeCrosshairTarget(): {
    prompt: string | null;
    action: (() => void) | null;
  } {
    const eyeX = this.player.x;
    const eyeY = this.player.y + this.player.eyeHeight;
    const eyeZ = this.player.z;
    _fwd.set(0, 0, -1).applyQuaternion(this.camera.quaternion).normalize();
    const fwd = _fwd;

    const voxHit = this.world.raycast(eyeX, eyeY, eyeZ, fwd.x, fwd.y, fwd.z, 3.8, true, true);
    const maxOcclusionDist = voxHit ? voxHit.distanceM + 0.22 : 3.8;

    // Helper for strict center-crosshair alignment (must aim cleanly at target + occluded by walls!)
    const checkAimRay = (tx: number, ty: number, tz: number, maxRange: number, minDot = 0.945): number | null => {
      const dx = tx - eyeX;
      const dy = ty - eyeY;
      const dz = tz - eyeZ;
      const dist = Math.hypot(dx, dy, dz);
      if (dist > maxRange || dist > maxOcclusionDist || dist < 0.2) return null;
      const dot = (dx * fwd.x + dy * fwd.y + dz * fwd.z) / dist;
      if (dot < minDot) return null;
      return dist;
    };

    let bestDist = Infinity;
    let bestPrompt: string | null = null;
    let bestAction: (() => void) | null = null;

    // If riding a bicycle, allow quick [F] dismount
    if (this.mountedBikeId !== null) {
      bestDist = 0.1;
      bestPrompt = '[F] Dismount Trail Bike';
      bestAction = () => this.dismountBicycle();
    }

    // If seated on a couch, allow quick [F] stand-up
    if (this.seatedOnCouch) {
      bestDist = 0.08;
      bestPrompt = '[F] Stand Up';
      bestAction = () => {
        this.seatedOnCouch = null;
        this.emitHud();
      };
    }

    // 1. Searchable World Containers, Sleepable Beds, Couches & Pickupable Bedrolls
    for (const c of this.containers) {
      if (c.kind === 'bed' || c.kind === 'bedroll') {
        const aimY = c.kind === 'bedroll' ? c.y + 0.16 : c.y + 0.45;
        const d = checkAimRay(c.x, aimY, c.z, 3.4, 0.92);
        if (d !== null && d < bestDist) {
          bestDist = d;
          bestPrompt =
            c.kind === 'bedroll'
              ? `[F] Sleep | [G] Pick Up Bedroll`
              : `[F] Sleep Until Morning (${c.label})`;
          bestAction = () => this.startBedSleep(c.label);
        }
        continue;
      }
      if (c.kind === 'couch') {
        const d = checkAimRay(c.x, c.y + 0.48, c.z, 3.6, 0.88);
        if (d !== null && d < bestDist) {
          bestDist = d;
          bestPrompt = `[F] Sit on Couch`;
          bestAction = () => {
            this.seatedOnCouch = { x: c.x, y: c.y, z: c.z, yaw: c.yaw };
            this.player.x = c.x;
            this.player.y = c.y;
            this.player.z = c.z;
            this.player.yaw = c.yaw;
            this.activeSearch = null;
            this.pushFeed('Resting on couch — press [F], WASD, or Space to stand.');
            this.emitHud();
          };
        }
        continue;
      }
      if (!c.searchable) continue;
      const d = checkAimRay(c.x, c.y + 0.45, c.z, 3.6, 0.91);
      if (d !== null && d < bestDist) {
        bestDist = d;
        const alreadySearched = this.openedSearchKeys.has(c.id);
        bestPrompt = alreadySearched ? `[F] Open ${c.label}` : `[F] Search ${c.label}`;
        bestAction = () =>
          this.startTimedSearch(
            c.id,
            c.label,
            c.x,
            c.z,
            c.kind === 'vault_locker' || c.kind === 'ambulance_med' ? 1.9 : 1.35,
            () => this.openContainerModal(c),
          );
      }
    }

    // 1b. Parked Frontier Trail Bicycles
    if (this.mountedBikeId === null) {
      for (const bike of this.bicycles) {
        const d = checkAimRay(bike.x, bike.y + 0.65, bike.z, 3.4, 0.92);
        if (d !== null && d < bestDist) {
          bestDist = d;
          bestPrompt = '[F] Ride Trail Bike';
          bestAction = () => {
            bike.mounted = true;
            this.mountedBikeId = bike.id;
            this.bikeHeadYawOffset = 0;
            this.bikeSteerInput = 0;
            this.player.pitch = -0.07;
            this.player.yaw = bike.yaw - Math.PI;
            this.activeSearch = null;
            this.viewmodel.setMode('bicycle');
            this.audio.playBikeTick();
            this.pushFeed('Mounted trail bike — W/S pedal, A/D steer, mouse looks L/R, [F] dismount.');
            this.emitHud();
          };
        }
      }
    }

    // 1c. Lootable Abandoned Cars & Wrecked Ambulances (expanded detection cone for long vehicle meshes)
    for (let i = 0; i < this.props.length; i++) {
      const p = this.props[i];
      if (p.kind !== 'broken_pickup' && p.kind !== 'broken_sedan' && p.kind !== 'broken_ambulance') continue;
      const d = checkAimRay(p.x, p.y + 0.95, p.z, 4.9, 0.74);
      if (d !== null && d < bestDist) {
        bestDist = d;
        const vehKey = `veh_${p.kind}_${Math.round(p.x * 2)}_${Math.round(p.z * 2)}`;
        const vehLabel =
          p.kind === 'broken_ambulance'
            ? 'Wrecked Ambulance'
            : p.kind === 'broken_pickup'
              ? 'Abandoned Pickup'
              : 'Rusted Sedan';
        const alreadySearched = this.openedSearchKeys.has(vehKey);
        bestPrompt = alreadySearched ? `[F] Open ${vehLabel}` : `[F] Search ${vehLabel}`;
        bestAction = () => {
          let vehCnt = this.vehicleContainers.get(vehKey);
          if (!vehCnt) {
            vehCnt = {
              id: vehKey,
              kind: p.kind === 'broken_ambulance' ? 'ambulance_med' : 'crate',
              label: vehLabel,
              x: p.x,
              y: p.y,
              z: p.z,
              yaw: p.yaw,
              searchable: true,
              lootTier:
                p.kind === 'broken_ambulance'
                  ? 'car_ambulance'
                  : p.kind === 'broken_pickup'
                    ? 'car_pickup'
                    : 'car_sedan',
              opened: false,
              slots: null,
            };
            this.vehicleContainers.set(vehKey, vehCnt);
          }
          const resolvedCnt = vehCnt;
          this.startTimedSearch(vehKey, vehLabel, p.x, p.z, 2.0, () => this.openContainerModal(resolvedCnt));
        };
      }
    }

    // 2. Living Frontier Townsfolk NPCs
    for (const npc of this.npcs) {
      const d = checkAimRay(npc.x, npc.y + 1.25, npc.z, 3.6, 0.945);
      if (d !== null && d < bestDist) {
        bestDist = d;
        bestPrompt = `[F] Talk to ${npc.name} (${npc.role})`;
        bestAction = () => this.openNpcDialogue(npc);
      }
    }

    // 3. Fallen Corpses (Infected, Raiders, Animals, Grounded Birds)
    for (const r of this.raiders) {
      if (r.alive) continue;
      const d = checkAimRay(r.x, r.y + 0.3, r.z, 3.4, 0.93);
      if (d !== null && d < bestDist) {
        bestDist = d;
        const rKey = `raider_${r.id}`;
        bestPrompt = this.openedSearchKeys.has(rKey) ? `[F] Open ${r.name}` : `[F] Search ${r.name}`;
        bestAction = () =>
          this.startTimedSearch(rKey, r.name, r.x, r.z, 1.15, () =>
            this.openCorpseLootModal(r.id, r.name, 'Outlaw Raider Corpse', r.lootGrid),
          );
      }
    }
    for (const inf of this.infected) {
      if (inf.alive) continue;
      const d = checkAimRay(inf.x, inf.y + 0.3, inf.z, 3.4, 0.93);
      if (d !== null && d < bestDist) {
        bestDist = d;
        const iKey = `inf_${inf.id}`;
        bestPrompt = this.openedSearchKeys.has(iKey)
          ? `[F] Open ${inf.archetype.replace(/_/g, ' ')}`
          : `[F] Search ${inf.archetype.replace(/_/g, ' ')}`;
        bestAction = () => {
          const refInf = inf as InfectedEntity & { lootGrid?: Array<InventorySlotItem | null> };
          if (!refInf.lootGrid) {
            const kind: CorpseLootKind = inf.archetype === 'uranium_ghoul' ? 'ghoul' : 'zombie';
            refInf.lootGrid = generateCorpseLootGrid(kind, inf.id, inf.archetype, inf.outfitId);
          }
          this.startTimedSearch(iKey, 'Infected Corpse', inf.x, inf.z, 1.05, () =>
            this.openCorpseLootModal(iKey, 'Infected Corpse', 'Search pockets & take worn clothing', refInf.lootGrid!),
          );
        };
      }
    }
    for (const a of this.wildlife) {
      if (a.alive) continue;
      const d = checkAimRay(a.x, a.y + 0.35, a.z, 3.6, 0.91);
      if (d !== null && d < bestDist) {
        bestDist = d;
        const spec = ANIMAL_SPECS[a.species];
        const hasKnife = this.playerHasBlade();
        bestPrompt = hasKnife
          ? `[F] Skin & Dress ${spec.label}`
          : `[F] Requires a knife — craft a Stone Knife from Stone + Stick + Thatch`;
        bestAction = () => {
          if (!this.playerHasBlade()) {
            this.pushBanner('Requires a knife — craft a Stone Knife from Flint + Stick + Thatch');
            return;
          }
          const skinKey = `skin_${a.id}`;
          this.startTimedSearch(skinKey, `Skinning ${spec.label}`, a.x, a.z, 1.85, () => {
            this.spawnParticles(a.x, a.y + 0.32, a.z, 16, 0x8a1c18, 2.2, 0.08);
            this.player.bio.stamina = Math.max(0, this.player.bio.stamina - 8);
            const refA = a as WildlifeEntity & { lootGrid?: Array<InventorySlotItem | null> };
            if (!refA.lootGrid) {
              const lootKind: CorpseLootKind =
                a.species === 'elk'
                  ? 'elk'
                  : a.species === 'cow'
                    ? 'cow'
                    : a.species === 'timber_wolf' || a.species === 'coyote'
                      ? 'wolf'
                      : a.species === 'giant_spider' || a.species === 'bark_scorpion'
                        ? 'spider'
                        : 'deer';
              refA.lootGrid = generateCorpseLootGrid(lootKind, a.id);
              this.pouch.rawVenison += 2;
              this.pouch.hide += 1;
              this.pouch.fat = (this.pouch.fat ?? 0) + 1;
              this.pouch.bone = (this.pouch.bone ?? 0) + 2;
              addItemToGrid(this.inventory.slots, makeMaterialInventoryItem('rawVenison', 'Raw Venison', 2, '#9e3e36', 'MET'));
              addItemToGrid(this.inventory.slots, makeMaterialInventoryItem('hide', 'Rawhide / Pelt', 1, '#7d5b3e', 'HDE'));
              addItemToGrid(this.inventory.slots, makeMaterialInventoryItem('fat', 'Animal Fat', 1, '#d1c294', 'FAT'));
              addItemToGrid(this.inventory.slots, makeMaterialInventoryItem('bone', 'Bone', 2, '#d9d5c5', 'BNE'));
              addSkillXp(this.skills, 'hunting', 26);
              this.pushFeed(`Skinned ${spec.label} (+2 Venison, +1 Rawhide, +1 Fat, +2 Bone).`);
            }
            this.openCorpseLootModal(`ani_${a.id}`, spec.label, 'Field dress carcass', refA.lootGrid);
          });
        };
      }
    }
    for (const b of this.birds) {
      if (b.alive || !b.grounded || b.harvested) continue;
      const d = checkAimRay(b.x, b.y + 0.15, b.z, 3.4, 0.93);
      if (d !== null && d < bestDist) {
        bestDist = d;
        bestPrompt = `[F] Gather ${BIRD_SPECS[b.species].label}`;
        bestAction = () => {
          b.harvested = true;
          this.pouch.rawPoultry += 1;
          this.pouch.feathers += BIRD_SPECS[b.species].yieldFeathers;
          addSkillXp(this.skills, 'hunting', 20);
          this.audio.playGatherChime();
          this.pushFeed(`Plucked ${BIRD_SPECS[b.species].label} (+1 Raw Fowl, +${BIRD_SPECS[b.species].yieldFeathers} Feathers).`);
          this.wildlifeRenderer.sync(this.wildlife, this.birds);
          this.emitHud();
        };
      }
    }

    // 4. Ground Pickup Loot Items
    for (const l of this.worldLoot) {
      if (l.pickedUp) continue;
      const d = checkAimRay(l.x, l.y + 0.25, l.z, 3.4, 0.935);
      if (d !== null && d < bestDist) {
        bestDist = d;
        bestPrompt = `[F] Pick Up ${l.label}`;
        bestAction = () => this.collectWorldLootItem(l);
      }
    }

    // 5. Readable Wall Decals
    for (const dec of this.genWorld.wallDecals) {
      const d = checkAimRay(dec.x, dec.y, dec.z, 3.2, 0.95);
      if (d !== null && d < bestDist) {
        bestDist = d;
        bestPrompt = `[F] Read "${dec.title}"`;
        bestAction = () => {
          this.inspectedNote = dec;
          this.setExternalModalOpen(false);
          if (document.pointerLockElement === this.renderer.domElement) {
            document.exitPointerLock?.();
          }
          this.emitHud();
        };
      }
    }

    // 6. Interactive Voxel Blocks Directly Under Center Crosshair!
    if (voxHit && voxHit.distanceM < bestDist) {
      const tr = getBlockTrait(voxHit.blockId);
      if (tr?.isDoor || tr?.isTrapdoor) {
        bestPrompt = `[F] ${tr.doorOpen ? 'Close' : 'Open'} ${getBlockCatalogItem(voxHit.blockId)?.name ?? 'Door'}`;
        bestAction = () => this.toggleDoorOrTrapdoorAt(voxHit.vx, voxHit.vy, voxHit.vz);
      } else if (tr?.workstationKind) {
        const wk = tr.workstationKind;
        bestPrompt = `[F] Use ${wk.toUpperCase()} Bench`;
        bestAction = () => {
          this.nearBench = wk;
          this.onModalAction?.('toggle_drawer');
        };
      } else if (
        voxHit.blockId === BLOCK_IDS.BERRY_BUSH_RIPE ||
        voxHit.blockId === BLOCK_IDS.HUCKLEBERRY_BUSH_RIPE
      ) {
        bestPrompt = `[F] Harvest Berries`;
        bestAction = () => {
          this.world.setBlock(voxHit.vx, voxHit.vy, voxHit.vz, BLOCK_IDS.BERRY_BUSH_BARE, true);
          this.world.berryRegrowQueue.push({ vx: voxHit.vx, vy: voxHit.vy, vz: voxHit.vz, timer: 45 });
          this.pouch.berries += 2;
          addItemToGrid(this.inventory.slots, makeMedicalInventoryItem('huckleberries', 2));
          this.audio.playGatherChime();
          this.pushFeed('Gathered +2 Wild Berries.');
          this.remeshAllDirtySubchunks();
        };
      } else if (voxHit.blockId === BLOCK_IDS.CANNABIS_CROP) {
        bestPrompt = `[F] Harvest Wild Hemp`;
        bestAction = () => this.breakVoxelAndCollect(voxHit.vx, voxHit.vy, voxHit.vz, voxHit.blockId, 'empty_hand');
      } else if (voxHit.blockId === BLOCK_IDS.PSILOCYBIN_MUSHROOM) {
        bestPrompt = `[F] Pick Psilocybin Cap`;
        bestAction = () => this.breakVoxelAndCollect(voxHit.vx, voxHit.vy, voxHit.vz, voxHit.blockId, 'empty_hand');
      } else if (voxHit.blockId === BLOCK_IDS.YARROW) {
        bestPrompt = `[F] Gather Yarrow Herb`;
        bestAction = () => this.breakVoxelAndCollect(voxHit.vx, voxHit.vy, voxHit.vz, voxHit.blockId, 'empty_hand');
      } else if (voxHit.blockId === BLOCK_IDS.GROUND_ROCK_NODE) {
        bestPrompt = `[F] Pick Up Rock`;
        bestAction = () => this.breakVoxelAndCollect(voxHit.vx, voxHit.vy, voxHit.vz, voxHit.blockId, 'empty_hand');
      } else if (voxHit.blockId === BLOCK_IDS.FALLEN_BRANCH_NODE) {
        bestPrompt = `[F] Pick Up Fallen Branch`;
        bestAction = () => this.breakVoxelAndCollect(voxHit.vx, voxHit.vy, voxHit.vz, voxHit.blockId, 'empty_hand');
      } else if (voxHit.blockId === BLOCK_IDS.TREE_SIDE_BRANCH) {
        bestPrompt = `[F] Snap Branch (+2 Sticks)`;
        bestAction = () => this.breakVoxelAndCollect(voxHit.vx, voxHit.vy, voxHit.vz, voxHit.blockId, 'empty_hand');
      }
    }

    return { prompt: bestPrompt, action: bestAction };
  }

  private performCrosshairInteract(): void {
    const res = this.computeCrosshairTarget();
    if (res.action) res.action();
  }

  private openContainerModal(cnt: WorldContainer): void {
    if (this.mpClient?.getStatus() === 'connected') {
      if (this.mpClient.isContainerLockedByOther(cnt.id)) {
        this.pushBanner('Another survivor is currently looting that container.');
        this.emitHud();
        return;
      }
      this.mpContainerId = cnt.id;
      this.mpClient.send({ type: 'container_open', containerId: cnt.id });
    }
    if (!cnt.slots) {
      const tier = mapContainerToLootTier(cnt);
      const seed = Math.abs(Math.round(cnt.x * 131 + cnt.z * 977 + this.genWorld.seed));
      cnt.slots = generateContainerLootGrid(tier, seed, 12);
      const expBiome = sampleExpansionBiomeAt(cnt.x, cnt.z, this.genWorld.seed);
      const expDrops = rollExpansionLootForContainer(expBiome, seed ^ 0x41a3, 3);
      for (const drop of expDrops) {
        addItemToGrid(cnt.slots, drop);
      }
    }
    this.openLootRef = { grid: cnt.slots, container: cnt };
    this.openLootTarget = {
      targetId: cnt.id,
      kind: 'container',
      title: cnt.label,
      subtitle: 'Drag & drop or double-click items to move to your backpack',
      slots: [...cnt.slots],
    };
    this.mouseLeftDown = false;
    this.mouseRightDown = false;
    if (document.pointerLockElement === this.renderer.domElement) {
      document.exitPointerLock?.();
    }
    this.audio.playGatherChime();
    this.emitHud();
  }

  private openCorpseLootModal(
    id: string | number,
    title: string,
    subtitle: string,
    grid: Array<InventorySlotItem | null>,
  ): void {
    this.openLootRef = { grid };
    this.openLootTarget = {
      targetId: String(id),
      kind: 'corpse',
      title,
      subtitle,
      slots: [...grid],
    };
    this.mouseLeftDown = false;
    this.mouseRightDown = false;
    if (document.pointerLockElement === this.renderer.domElement) {
      document.exitPointerLock?.();
    }
    this.audio.playGatherChime();
    this.emitHud();
  }

  private openNpcDialogue(npc: FrontierNpc): void {
    this.checkQuestInventoryProgress();
    const npcQuests = this.quests.filter((q) => npc.questIds.includes(q.id));
    const idleText = npc.idleLines[Math.floor(Math.random() * npc.idleLines.length)] ?? npc.greeting;
    this.activeNpcDialogue = {
      npcId: npc.id,
      npcName: npc.name,
      npcRole: npc.role,
      text: npcQuests.some((q) => q.status === 'available' || (q.status === 'active' && q.currentCount >= q.targetCount))
        ? npc.greeting
        : `${npc.greeting} ${idleText}`,
      quests: npcQuests,
    };
    this.mouseLeftDown = false;
    this.mouseRightDown = false;
    if (document.pointerLockElement === this.renderer.domElement) {
      document.exitPointerLock?.();
    }
    this.emitHud();
  }

  private collectWorldLootItem(l: WorldLootItem): void {
    l.pickedUp = true;
    if (this.mpClient?.getStatus() === 'connected') {
      this.mpClient.send({ type: 'loot_pickup', lootId: String(l.id) });
    }
    this.audio.playGatherChime();
    if (l.expansionItemId) {
      const expItem = makeExpansionInventoryItem(l.expansionItemId, l.expansionQty ?? 1);
      if (expItem) {
        const added = addItemToGrid(this.inventory.slots, expItem);
        this.pushFeed(added ? `Picked up ${expItem.name}${expItem.quantity > 1 ? ` (×${expItem.quantity})` : ''}.` : 'Backpack full — make room to collect.');
      }
    } else if (l.kind === 'gun' && l.weaponCode) {
      if (!this.ownedWeaponCodes.includes(l.weaponCode)) {
        this.ownedWeaponCodes.push(l.weaponCode);
      }
      const w = this.weaponsByCode[l.weaponCode];
      if (w && l.ammoInMag !== undefined) {
        w.ammoInMag = Math.min(w.magCapacity, w.ammoInMag + l.ammoInMag);
      }
      const aKey = getWeaponAmmoKey(l.weaponCode);
      this.ammoReserves[aKey] = (this.ammoReserves[aKey] ?? 0) + (l.reserveAmmo ?? 10);
      addItemToGrid(this.inventory.slots, makeWeaponInventoryItem(l.weaponCode, l.label));
      this.rebuildHotbarWheel();
      const idx = this.hotbarWheel.findIndex((h) => h.weaponCode === l.weaponCode);
      if (idx >= 0) this.selectHotbarIndex(idx);
      this.pushBanner(`Picked Up ${l.label}!`);
    } else if (l.kind === 'ammo') {
      this.ammoReserves.rifle3006 += l.ammoAmount ?? 10;
      this.ammoReserves.pistol9mm += l.ammoAmount ?? 10;
      this.pushFeed(`Picked up +${l.ammoAmount ?? 10} mixed ammunition.`);
    } else if (l.kind === 'bandage') {
      addItemToGrid(this.inventory.slots, makeMedicalInventoryItem('bandage', 2));
      this.pushFeed('Picked up 2× Hemostatic Bandage.');
    } else if (l.kind === 'medkit') {
      addItemToGrid(this.inventory.slots, makeMedicalInventoryItem('painkillers', 1));
      addItemToGrid(this.inventory.slots, makeMedicalInventoryItem('bandage', 2));
      this.pushFeed('Picked up Field First-Aid Kit.');
    } else if (l.kind === 'ration') {
      addItemToGrid(this.inventory.slots, makeMedicalInventoryItem('ration', 1));
      this.pushFeed('Picked up Canned Ranch Stew.');
    } else {
      this.pouch.iron += 2;
      this.pouch.brass += 3;
      this.pushFeed('Salvaged scrap iron & brass.');
    }
    this.lootRenderer.sync(this.worldLoot, this.player.x, this.player.z, this.simTime);
    this.emitHud();
  }

  private toggleDoorOrTrapdoorAt(vx: number, vy: number, vz: number): void {
    const id = this.world.getBlock(vx, vy, vz);
    const swapMap: Record<number, number> = {
      [BLOCK_IDS.PINE_DOOR_PANEL]: BLOCK_IDS.PINE_DOOR_OPEN,
      [BLOCK_IDS.PINE_DOOR_OPEN]: BLOCK_IDS.PINE_DOOR_PANEL,
      [BLOCK_IDS.IRON_DOOR_CLOSED]: BLOCK_IDS.IRON_DOOR_OPEN,
      [BLOCK_IDS.IRON_DOOR_OPEN]: BLOCK_IDS.IRON_DOOR_CLOSED,
      [BLOCK_IDS.VAULT_BLAST_DOOR_CLOSED]: BLOCK_IDS.VAULT_BLAST_DOOR_OPEN,
      [BLOCK_IDS.VAULT_BLAST_DOOR_OPEN]: BLOCK_IDS.VAULT_BLAST_DOOR_CLOSED,
      [BLOCK_IDS.WOOD_TRAPDOOR_CLOSED]: BLOCK_IDS.WOOD_TRAPDOOR_OPEN,
      [BLOCK_IDS.WOOD_TRAPDOOR_OPEN]: BLOCK_IDS.WOOD_TRAPDOOR_CLOSED,
      [BLOCK_IDS.VAULT_TRAPDOOR_CLOSED]: BLOCK_IDS.VAULT_TRAPDOOR_OPEN,
      [BLOCK_IDS.VAULT_TRAPDOOR_OPEN]: BLOCK_IDS.VAULT_TRAPDOOR_CLOSED,
    };

    const nextId = swapMap[id];
    if (nextId === undefined) return;

    const queue: Array<[number, number, number]> = [[vx, vy, vz]];
    const seen = new Set<string>([`${vx},${vy},${vz}`]);
    while (queue.length > 0 && seen.size < 18) {
      const [cx, cy, cz] = queue.shift()!;
      this.world.setBlock(cx, cy, cz, nextId, false);
      this.recordVoxelDelta(cx, cy, cz, nextId);
      const dirs: Array<[number, number, number]> = [
        [0, 1, 0], [0, -1, 0], [1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1],
      ];
      for (const [dx, dy, dz] of dirs) {
        const nx = cx + dx;
        const ny = cy + dy;
        const nz = cz + dz;
        const k = `${nx},${ny},${nz}`;
        if (!seen.has(k) && this.world.getBlock(nx, ny, nz) === id) {
          seen.add(k);
          queue.push([nx, ny, nz]);
        }
      }
    }

    const opening =
      nextId === BLOCK_IDS.PINE_DOOR_OPEN ||
      nextId === BLOCK_IDS.IRON_DOOR_OPEN ||
      nextId === BLOCK_IDS.VAULT_BLAST_DOOR_OPEN ||
      nextId === BLOCK_IDS.WOOD_TRAPDOOR_OPEN ||
      nextId === BLOCK_IDS.VAULT_TRAPDOOR_OPEN;
    this.audio.playDoorToggle(opening, id === BLOCK_IDS.IRON_DOOR_CLOSED || id === BLOCK_IDS.IRON_DOOR_OPEN);
    if (!this.mpSuppressNetEmit && this.mpClient?.getStatus() === 'connected') {
      this.mpClient.send({ type: 'door_toggle', vx, vy, vz, open: opening });
    }
    this.doorScanAccum = 1.0;
    this.doorRenderer.forceScan();
    this.remeshAllDirtySubchunks();
  }

  // =========================================================================
  // Main Loop & System Steps
  // =========================================================================

  private scheduleNextFrame(): void {
    if (this.disposed) return;
    if (!this.isSoftwareGl) {
      this.frameId = requestAnimationFrame(this.loop);
      return;
    }
    // Software WebGL (SwiftShader) fence-sync pacing: yield so compositor & UI never starve
    const gl = this.renderer.getContext();
    const waitReady = (sync: WebGLSync | null) => {
      if (this.disposed) {
        if (sync && gl instanceof WebGL2RenderingContext) gl.deleteSync(sync);
        return;
      }
      if (sync && gl instanceof WebGL2RenderingContext) {
        if (gl.clientWaitSync(sync, 0, 0) === gl.TIMEOUT_EXPIRED) {
          this.softwareGlPacingTimer = window.setTimeout(() => waitReady(sync), 8);
          return;
        }
        gl.deleteSync(sync);
      }
      this.softwareGlPacingTimer = window.setTimeout(() => {
        if (!this.disposed) this.frameId = requestAnimationFrame(this.loop);
      }, 40);
    };
    if (gl instanceof WebGL2RenderingContext) {
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      waitReady(sync);
    } else {
      waitReady(null);
    }
  }

  private loop = (nowMs: number): void => {
    if (this.disposed) return;

    const rawDt = (nowMs - this.lastFrameMs) / 1000;
    this.lastFrameMs = nowMs;
    const dt = Math.min(0.05, Math.max(0.001, rawDt));
    const frameMs = Math.max(0.1, Math.min(250, rawDt * 1000));
    this.simTime += dt;
    this.fpsAvg = this.fpsAvg * 0.92 + (1 / Math.max(0.005, rawDt)) * 0.08;
    this.frameMsAvg = this.frameMsAvg * 0.90 + frameMs * 0.10;
    this.chunkRebuildsThisFrame = 0;

    if (!this.worldReady || this.contextLost) {
      this.scheduleNextFrame();
      return;
    }

    const _perfT0 = performance.now();
    let _perfStepEnd = _perfT0;

    if (this.mode === 'title') {
      this.stepTitleOrbit(dt);
      _perfStepEnd = performance.now();
      // Background-stream remaining outer subchunks gently during title orbit without hitching
      if (this.world.dirtyKeys.size > 0) {
        this.remeshDirtySubchunksBudgeted(2, 2.5);
      }
    } else if (this.mode === 'playing') {
      // Fixed-timestep simulation accumulator (60 Hz step, max 1 substep per frame to prevent spiral-of-death)
      const FIXED_DT = 1 / 60;
      this.simAccum = Math.min(this.simAccum + dt, FIXED_DT * 2.5);
      let steps = 0;
      while (this.simAccum >= FIXED_DT && steps < 1) {
        this.stepPlaying(FIXED_DT);
        this.simAccum -= FIXED_DT;
        steps++;
      }
      if (steps === 0) {
        this.stepPlaying(dt);
        this.simAccum = 0;
      }
      _perfStepEnd = performance.now();
      // Remesh once per rendered frame (never per physics substep!) with strict nearest-first 3.2 ms budget
      if (this.world.dirtyKeys.size > 0) {
        this.remeshDirtySubchunksBudgeted(3, 3.2);
      }
      if (this.propsVisDirty) {
        this.propsVisDirty = false;
        this.furnitureRenderer.updateVisibility(this.isSubchunkReadyForProps);
        this.propsRenderer.updateVisibility(this.isSubchunkReadyForProps);
      }
    }

    // Distance-pool the 4 reusable world PointLights gently (~2 Hz) so fragment shaders stay lean
    this.worldLightAccum += dt;
    if (this.worldLightAccum >= 0.45) {
      this.worldLightAccum = 0;
      this.syncWorldPointLights(false);
    }

    // Throttled shadow-map updates: 6.0m movement threshold & 0.35s idle cadence prevent walking shadow thrashing
    if (this.renderer.shadowMap.enabled) {
      this.shadowUpdateAccum += dt;
      const movedShadow =
        this.mode === 'playing' &&
        this.player &&
        (Math.abs(this.player.x - this.lastShadowPx) > 6.0 || Math.abs(this.player.z - this.lastShadowPz) > 6.0);
      const minInterval = 0.35;
      if (this.dirtyShadow || movedShadow || this.shadowUpdateAccum >= minInterval) {
        this.renderer.shadowMap.needsUpdate = true;
        this.dirtyShadow = false;
        this.shadowUpdateAccum = 0;
        if (this.player) {
          this.lastShadowPx = this.player.x;
          this.lastShadowPz = this.player.z;
        }
      }
    }

    const _perfRenderStart = performance.now();
    this.renderer.render(this.scene, this.camera);
    const _perfRenderEnd = performance.now();
    this.lastChunkRebuilds = this.chunkRebuildsThisFrame;

    if (this.mode === 'playing') {
      this.perfLogAccum += rawDt;
      if (this.perfLogAccum >= 1.0) {
        this.perfLogAccum = 0;
        console.log(
          `[PERF] step=${(_perfStepEnd - _perfT0).toFixed(1)}ms mid=${(_perfRenderStart - _perfStepEnd).toFixed(1)}ms render=${(_perfRenderEnd - _perfRenderStart).toFixed(1)}ms calls=${this.renderer.info.render.calls} tris=${this.renderer.info.render.triangles}`,
        );
      }
    }

    if (this.perfOverlayVisible) {
      this.perfEmitAccum += dt;
      if (this.perfEmitAccum >= 0.2) {
        this.perfEmitAccum = 0;
        this.emitPerfStats();
      }
    }
    this.scheduleNextFrame();
  };

  private emitPerfStats(): void {
    this.onPerfStats?.({
      fps: Math.round(this.fpsAvg),
      frameMs: Number(this.frameMsAvg.toFixed(1)),
      drawCalls: this.renderer.info.render.calls,
      triangles: this.renderer.info.render.triangles,
      chunkRebuilds: this.lastChunkRebuilds,
      dirtyChunks: this.world ? this.world.dirtyKeys.size : 0,
      loadedChunks: this.subchunkMeshes.size,
      activeLights: this.activeWorldLightCount + 2,
      preset: this.settings.graphicsPreset,
      pingMs: this.mpClient?.getStatus() === 'connected' ? this.mpClient.getPingMs() : undefined,
    });
  }

  private stepTitleOrbit(dt: number): void {
    const cx = this.genWorld.crashBeacon.x;
    const cz = this.genWorld.crashBeacon.z;
    const angle = this.simTime * 0.095;
    const radius = 28;
    const camX = cx + Math.cos(angle) * radius;
    const camZ = cz + Math.sin(angle) * radius;

    // Sample local max ground/tree canopy height so high-altitude orbit ALWAYS clears 2x2 giant pines!
    let highestCanopyY = this.genWorld.crashBeacon.y + 17;
    const cvx = Math.floor(cx / VOXEL_SIZE);
    const cvz = Math.floor(cz / VOXEL_SIZE);
    for (let dx = -24; dx <= 24; dx += 6) {
      for (let dz = -24; dz <= 24; dz += 6) {
        const g = this.world.getGroundHeightAt((cvx + dx) * VOXEL_SIZE, (cvz + dz) * VOXEL_SIZE);
        if (g + 4.5 > highestCanopyY) highestCanopyY = g + 4.5;
      }
    }

    this.camera.position.set(camX, highestCanopyY, camZ);
    this.camera.lookAt(cx, this.genWorld.crashBeacon.y + 1.5, cz);
    this.viewmodel.root.visible = false;
    this.firstPersonLegs.group.visible = false;

    const moon = getMoonPhase(this.climate.dayCount);
    this.skyAndClouds.update(dt, this.climate, this.camera.position, this.sunLight, this.hemiLight, this.fog, this.scene.background as THREE.Color, moon);
    this.updateToneMappingExposure(dt);
    this.syncCampfireMeshes();
    this.propsRenderer.update(
      dt,
      this.simTime,
      cx,
      highestCanopyY,
      cz,
      false,
      true,
      (wx, wz) => this.world.getGroundHeightAt(wx, wz),
      this.climate.windX,
      this.climate.windZ,
    );
  }

  private stepPlaying(dt: number): void {
    this.viewmodel.root.visible = true;

    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
      return;
    }

    // Distance-cull shadow casters cleanly at 1.0s cadence instead of walking every subchunk mesh 4x/sec
    this.shadowCullAccum += dt;
    if (this.shadowCullAccum >= 1.0) {
      this.shadowCullAccum = 0;
      const shadowsOn = !this.isSoftwareGl && this.settings.shadowsEnabled;
      const maxShadowDistSq = 54 * 54;
      for (const b of this.subchunkMeshes.values()) {
        const dx = b.centerX - this.player.x;
        const dz = b.centerZ - this.player.z;
        const inRange = shadowsOn && dx * dx + dz * dz <= maxShadowDistSq;
        if (b.solid) b.solid.castShadow = inRange;
        if (b.cutout) b.cutout.castShadow = inRange;
      }
    }

    // Stream unlimited chunks gently around player
    this.streamAccum += dt;
    if (this.streamAccum >= 0.25) {
      this.streamAccum = 0;
      // Frustum-biased column streaming (loads columns in front of camera first for silky exploration)
      const lookDirX = -Math.sin(this.player.yaw);
      const lookDirZ = -Math.cos(this.player.yaw);
      const loadR = Math.max(4, Math.min(10, Math.round(this.settings.renderDistanceChunks ?? 6)));
      const streamRes = this.genWorld.streamAround(this.player.x, this.player.z, loadR, loadR + 5, 2, lookDirX, lookDirZ);
      for (const evicted of streamRes.evictedChunkKeys) {
        this.removeSubchunkMeshes(evicted);
        this.propsVisDirty = true;
      }
      if (streamRes.generatedCols > 0 || streamRes.evictedChunkKeys.length > 0) {
        this.updateDistantLodRings(false);
      }
      if (streamRes.newWallDecals.length > 0) {
        this.decalManager.appendWallDecals(streamRes.newWallDecals);
      }
      if (streamRes.newLoot.length > 0) {
        this.worldLoot.push(...streamRes.newLoot);
        this.lootRenderer.sync(this.worldLoot, this.player.x, this.player.z, this.simTime);
      }
      if (streamRes.newContainers.length > 0) {
        this.containers.push(...streamRes.newContainers);
        this.furnitureRenderer.sync(this.containers, this.isSubchunkReadyForProps);
      }
      if (streamRes.newProps.length > 0) {
        this.props.push(...streamRes.newProps);
        this.propsRenderer.sync(this.props, this.isSubchunkReadyForProps);
      }
      if (streamRes.newContainers.length > 0 || streamRes.newProps.length > 0) {
        this.furnitureRenderer.updateVisibility(this.isSubchunkReadyForProps);
        this.propsRenderer.updateVisibility(this.isSubchunkReadyForProps);
        this.syncExtraColliders();
      }
      maintainInfiniteInfected(this.infected, this.world, this.player.x, this.player.z);
      maintainInfiniteWildlife(this.wildlife, this.birds, this.world, this.player.x, this.player.z);
    }

    const prevDay = this.climate.dayCount;
    stepClimate(this.climate, dt);
    const moonPhase = getMoonPhase(this.climate.dayCount);
    if (this.climate.dayCount !== prevDay) {
      applyMoonPhaseHpScaling(this.infected, moonPhase.zombieHpMult);
      if (moonPhase.isFullMoon) {
        this.pushBanner('FULL MOON RISES — Infected & Wolves Empowered!');
      }
    }

    // Active Weapon & Reload Tick
    const activeWpn = this.getActiveWeaponState();
    if (activeWpn) {
      if (activeWpn.fireCooldown > 0) activeWpn.fireCooldown = Math.max(0, activeWpn.fireCooldown - dt);
      if (activeWpn.reloadTimer > 0) {
        activeWpn.reloadTimer -= dt;
        if (activeWpn.reloadTimer <= 0) {
          activeWpn.reloadTimer = 0;
          const ammoKey = getWeaponAmmoKey(activeWpn.code);
          const avail = this.playMode === 'creative' ? activeWpn.magCapacity : this.ammoReserves[ammoKey] ?? 0;
          const needed = Math.max(0, activeWpn.magCapacity - activeWpn.ammoInMag);
          const take = Math.min(avail, needed);
          activeWpn.ammoInMag += take;
          if (this.playMode !== 'creative') {
            this.ammoReserves[ammoKey] = Math.max(0, avail - take);
          }
        }
      }
    }
    if (this.meleeCooldown > 0) this.meleeCooldown = Math.max(0, this.meleeCooldown - dt);
    if (this.isChargingMelee && this.mouseLeftDown) {
      this.meleeChargeTime = Math.min(1.0, this.meleeChargeTime + dt);
    }
    if (this.isDrawingBow && this.mouseLeftDown) {
      this.bowDrawTime = Math.min(0.65, this.bowDrawTime + dt);
    }

    // Character Input & Physics (Pause movement cleanly if UI modal is open!)
    const pausedByUi = this.hasAnyModalOpen();
    let moveForward = 0;
    let moveRight = 0;
    let leanTarget = 0;
    let stanceTarget: Stance = 'stand';
    let sprint = false;

    if (!pausedByUi) {
      if (this.keys.has('KeyW')) moveForward += 1;
      if (this.keys.has('KeyS')) moveForward -= 1;
      if (this.keys.has('KeyD')) moveRight += 1;
      if (this.keys.has('KeyA')) moveRight -= 1;
      if (this.keys.has('KeyQ')) leanTarget -= 1;
      if (this.keys.has('KeyE')) leanTarget += 1;
      if (this.keys.has('ControlLeft') || this.crouchToggled) stanceTarget = 'crouch';
      if (this.proneToggled) stanceTarget = 'prone';
      sprint = (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight')) && moveForward > 0 && !this.mouseRightDown;
    }

    // Bed Sleep fade sequence
    if (this.sleepTimer > 0) {
      this.sleepTimer = Math.max(0, this.sleepTimer - dt);
      const p = 1 - this.sleepTimer / this.sleepDuration;
      if (p < 0.42) {
        this.sleepFadeAlpha = Math.min(1, p / 0.42);
      } else if (p < 0.58) {
        this.sleepFadeAlpha = 1;
        if (!this.sleepAdvanced) {
          this.sleepAdvanced = true;
          this.climate.dayCount += 1;
          this.climate.timeOfDayHours = 6.5;
          this.player.bio.stamina = 100;
          this.player.bio.coreTempC = Math.max(this.player.bio.coreTempC, 36.8);
          for (const z of Object.values(this.player.bio.zones)) {
            z.hp = Math.min(100, z.hp + 35);
          }
          this.pushFeed(`Slept through the night — Day ${this.climate.dayCount} morning.`);
        }
      } else {
        this.sleepFadeAlpha = Math.max(0, 1 - (p - 0.58) / 0.42);
      }
      if (this.sleepTimer === 0) this.sleepFadeAlpha = 0;
    }

    const gearStats = computeGearStats(this.equippedGear, this.skills.endurance.level);
    this.player.bio.clothingClo = 0.75 + gearStats.totalCloBonus;
    this.player.bio.carriedMassKg = Math.max(
      2,
      this.inventory.slots.filter(Boolean).length * 0.75 + gearStats.totalWeightKg * 0.45,
    );

    // Tick 7 Days to Die Timed Container / Abandoned Car Search
    if (this.activeSearch) {
      const distSearch = Math.hypot(this.player.x - this.activeSearch.x, this.player.z - this.activeSearch.z);
      if (pausedByUi || this.mountedBikeId !== null || this.player.creativeFlying || distSearch > 3.9) {
        this.activeSearch = null;
      } else {
        this.activeSearch.elapsedSec += dt;
        if (this.activeSearch.elapsedSec >= this.activeSearch.nextAudioAt) {
          this.activeSearch.nextAudioAt += 0.42;
          this.audio.playSearchRummage();
        }
        if (this.activeSearch.elapsedSec >= this.activeSearch.durationSec) {
          const done = this.activeSearch;
          this.openedSearchKeys.add(done.key);
          this.activeSearch = null;
          done.onComplete();
        }
      }
    }

    // Creative Mode: 100% Godmode Invincibility (zero limb damage, zero bleeding, unlimited stamina/oxygen)
    if (this.playMode === 'creative') {
      applyCreativeInvincibility(this.player);
    }

    let activeBikeRoll = 0;
    let phys = { stepped: false, swimStroke: false, foliageRustle: false };

    if (this.mantleTimer > 0) {
      this.mantleTimer = Math.max(0, this.mantleTimer - dt);
      const t = 1 - this.mantleTimer / this.mantleDuration;
      const ease = 1 - (1 - t) * (1 - t);
      this.player.x = this.mantleStartX + (this.mantleTargetX - this.mantleStartX) * ease;
      this.player.y = this.mantleStartY + (this.mantleTargetY - this.mantleStartY) * ease + Math.sin(t * Math.PI) * 0.14;
      this.player.z = this.mantleStartZ + (this.mantleTargetZ - this.mantleStartZ) * ease;
      this.player.vy = 0;
    } else if (this.playMode === 'creative' && this.player.creativeFlying && this.mountedBikeId === null) {
      stepCreativeFlightPhysics(
        this.player,
        {
          moveForward,
          moveRight,
          sprint,
          jumpJustPressed: false,
          jumpHeld: !pausedByUi && this.keys.has('Space'),
          descendHeld: !pausedByUi && (this.keys.has('KeyC') || this.keys.has('ControlLeft')),
          leanTarget: 0,
          stanceTarget: 'stand',
        },
        this.world,
        dt,
      );
      this.jumpJustPressed = false;
    } else if (this.mountedBikeId !== null) {
      const bike = this.bicycles.find((b) => b.id === this.mountedBikeId);
      if (bike) {
        const bRes = stepBicycle(bike, this.player, moveForward, moveRight, this.world, dt);
        this.bikeSteerInput = moveRight;
        // Locked level forward pitch + free side-to-side head look anchored to bicycle heading
        this.player.yaw = bike.yaw - Math.PI + this.bikeHeadYawOffset;
        this.player.pitch += (-0.07 - this.player.pitch) * Math.min(1, dt * 14);
        activeBikeRoll = bike.leanRoll;
        if (bRes.tickSpoke) this.audio.playBikeTick();
        if (bRes.tireTrack) {
          const underBike = this.world.getSurfaceBlockUnder(bike.x, bike.y, bike.z);
          this.decalManager.spawnTireTrack(
            bike.x,
            bike.y,
            bike.z,
            bike.yaw,
            underBike === BLOCK_IDS.SNOW_DRIFT || underBike === BLOCK_IDS.PACKED_SNOW
              ? 'snow'
              : underBike === BLOCK_IDS.WET_BENTONITE_CLAY || underBike === BLOCK_IDS.RIVER_SILT
                ? 'mud'
                : 'soil',
          );
        }
      }
      this.jumpJustPressed = false;
    } else if (this.seatedOnCouch) {
      if (Math.abs(moveForward) > 0.1 || Math.abs(moveRight) > 0.1 || this.jumpJustPressed) {
        this.seatedOnCouch = null;
      } else {
        this.player.x = this.seatedOnCouch.x;
        this.player.y = this.seatedOnCouch.y;
        this.player.z = this.seatedOnCouch.z;
        this.player.bio.stamina = Math.min(100, this.player.bio.stamina + dt * 16);
      }
      phys = { stepped: false, swimStroke: false, foliageRustle: false };
      this.jumpJustPressed = false;
    } else {
      phys = stepCharacterPhysics(
        this.player,
        {
          moveForward,
          moveRight,
          sprint,
          jumpJustPressed: this.jumpJustPressed,
          jumpHeld: !pausedByUi && this.keys.has('Space'),
          leanTarget,
          stanceTarget,
          enduranceLevel: this.skills.endurance.level,
          speedMult: gearStats.speedMult,
          staminaRegenMult: gearStats.staminaRegenMult,
          stealthMult: gearStats.stealthMult,
        },
        this.world,
        dt,
      );
      this.resolvePropAndNpcCollisions(dt);
      this.jumpJustPressed = false;
    }

    // Step unmounted resting bicycles
    for (const bike of this.bicycles) {
      if (!bike.mounted) {
        stepBicycle(bike, this.player, 0, 0, this.world, dt);
      }
    }

    // Reward Endurance XP naturally as player sprints, swims, jumps & climbs
    if (this.player.isSprinting || this.player.isSwimming || this.player.onLadder) {
      const ex = addSkillXp(this.skills, 'endurance', dt * (this.player.isSwimming ? 4.5 : 2.6));
      if (ex.leveledUp) this.pushFeed(`${ex.skillLabel} Lv.${ex.newLevel}!`);
    }

    if (phys.stepped) {
      const under = this.world.getSurfaceBlockUnder(this.player.x, this.player.y, this.player.z);
      const underTr = getBlockTrait(under);
      const surfaceName = this.player.inWater
        ? 'Water'
        : under === BLOCK_IDS.SNOW_DRIFT || under === BLOCK_IDS.PACKED_SNOW
          ? 'Snow'
          : under === BLOCK_IDS.PINE_FLOOR_PLANK || under === BLOCK_IDS.PINE_LUMBER_WALL
            ? 'Pine Lumber'
            : under === BLOCK_IDS.WET_BENTONITE_CLAY || under === BLOCK_IDS.DRY_BENTONITE_CLAY
              ? 'Bentonite'
              : underTr && underTr.frictionMu >= 0.78
                ? 'Granite'
                : 'Dirt';
      this.audio.playFootstep(surfaceName);
      const isRainWet = this.climate.rainIntensity > 0.15 || this.climate.surfaceWetness > 0.35;
      const isSnowUnder = under === BLOCK_IDS.SNOW_DRIFT || under === BLOCK_IDS.PACKED_SNOW;
      const isMudUnder = under === BLOCK_IDS.WET_BENTONITE_CLAY || under === BLOCK_IDS.RIVER_SILT;
      const isSandUnder = under === BLOCK_IDS.RED_DESERT_SAND || under === BLOCK_IDS.CREEK_GRAVEL;
      const isRockUnder = Boolean(
        under === BLOCK_IDS.WIND_RIVER_GRANITE ||
        under === BLOCK_IDS.CAVE_STONE ||
        under === BLOCK_IDS.WET_LIMESTONE ||
        under === BLOCK_IDS.POURED_CONCRETE ||
        under === BLOCK_IDS.COBBLESTONE_WALL ||
        under === BLOCK_IDS.RED_DESERT_SANDSTONE,
      );
      if (blockLeavesFootprint(under) && !this.player.inWater && !isRockUnder) {
        this.decalManager.spawnFootprint(
          this.player.x,
          this.player.y,
          this.player.z,
          this.player.yaw,
          isSnowUnder ? 'snow' : isMudUnder ? 'mud' : isSandUnder ? 'sand' : 'soil',
          { wet: isRainWet },
        );
      }
      if (isSnowUnder && !this.player.inWater) {
        this.spawnParticles(this.player.x, this.player.y + 0.08, this.player.z, 4, 0xdfe8f2, 0.85, 0.045);
      }
    }
    if (phys.swimStroke) this.audio.playSwimStroke();
    if (phys.foliageRustle) this.audio.playFoliageRustle();
    if (this.player.onLadder && Math.abs(this.player.vy) > 0.6 && Math.random() < dt * 3.5) {
      this.audio.playLadderStep();
    }

    // Progressive Block Mining while holding LMB on tool/hand
    if (!pausedByUi) {
      this.stepProgressiveBlockMining(dt);
    }

    // Biometrics, Radiation & Thermal Coupling
    const radShield = 1 - gearStats.totalRadProtection;
    const rawRad = this.propagation.sampleRadiationMsvH(this.world, this.player.x, this.player.y + 0.9, this.player.z);
    const ambientRad = rawRad * radShield;
    const activeLightDef = HANDHELD_LIGHTS[this.equipables.activeLight];
    const lightWarmth = this.equipables.lightOn ? activeLightDef.warmthC : 0;
    const radiantWarmth = this.propagation.sampleRadiantWarmthC(this.world, this.player.x, this.player.y + 0.8, this.player.z) + lightWarmth;

    stepCharacterBiometrics(this.player, this.climate, radiantWarmth, ambientRad, this.world, dt, {
      coldResist: gearStats.coldResist,
      bleedResist: gearStats.bleedResist,
      radResist: gearStats.totalRadProtection,
    });

    // Torch ignition of nearby weed crops!
    if (this.equipables.lightOn && activeLightDef.ignitesCrops && Math.random() < dt * 2.5) {
      const cvx = Math.floor(this.player.x / VOXEL_SIZE);
      const cvy = Math.floor((this.player.y + 0.6) / VOXEL_SIZE);
      const cvz = Math.floor(this.player.z / VOXEL_SIZE);
      for (let dz = -2; dz <= 2; dz++) {
        for (let dx = -2; dx <= 2; dx++) {
          if (this.world.getBlock(cvx + dx, cvy, cvz + dz) === BLOCK_IDS.CANNABIS_CROP) {
            this.world.setBlock(cvx + dx, cvy, cvz + dz, BLOCK_IDS.BURNT_CROP, true);
            this.audio.playFireCrackle();
            this.remeshDirtySubchunksBudgeted(3, 3.2);
          }
        }
      }
    }

    // Barbed Wire / Spike Trap self/AI hazards
    const pFootBlock = this.world.getBlock(Math.floor(this.player.x / VOXEL_SIZE), Math.floor((this.player.y + 0.2) / VOXEL_SIZE), Math.floor(this.player.z / VOXEL_SIZE));
    if (this.playMode !== 'creative' && (pFootBlock === BLOCK_IDS.BARBED_WIRE_TRAP || pFootBlock === BLOCK_IDS.SPIKE_TRAP) && Math.random() < dt * 1.4) {
      applyPlayerTrauma(this.player, 'leftLeg', 6, 0.2, 0);
    }

    if (!this.player.bio.alive && this.playMode !== 'creative') {
      this.mode = 'dead';
      if (document.pointerLockElement === this.renderer.domElement) {
        document.exitPointerLock?.();
      }
      this.emitHud();
      return;
    }

    // Geiger counter clicks near uranium / nuclear sludge
    if (this.player.bio.currentRadRateMsvH > 0.4) {
      this.geigerAccum -= dt * Math.min(18, 2 + this.player.bio.currentRadRateMsvH * 0.45);
      if (this.geigerAccum <= 0) {
        this.geigerAccum = 1;
        this.audio.playGeigerClick();
      }
    }

    // Player Handheld Light PointLight
    if (this.equipables.lightOn && this.equipables.activeLight !== 'none') {
      this.playerLight.color.setHex(activeLightDef.colorHex);
      this.playerLight.intensity = activeLightDef.intensity;
      this.playerLight.distance = activeLightDef.distance;
    } else {
      this.playerLight.intensity = 0;
    }

    // Voxel Water Flow, Fire, Leaf Decay & Regrowth (remeshing is budgeted once per rendered frame in loop())
    this.propagation.stepWaterFlow(this.world, dt);
    const fireParts = this.propagation.stepFire(this.world, dt, this.climate.windX, this.climate.windZ, this.climate.rainIntensity);
    for (const fp of fireParts) {
      this.spawnParticles(fp.x, fp.y, fp.z, 1, fp.type === 'ember' ? 0xf2a544 : 0x5c5854, 1.4, 0.08);
    }
    const decayedLeaves = this.propagation.stepLeafDecayAndRegrowth(this.world, dt);
    for (const dl of decayedLeaves) {
      this.spawnParticles(dl.x, dl.y, dl.z, 2, dl.colorHex, 1.2, 0.07);
    }
    if (this.lodRebuildCooldown > 0) this.lodRebuildCooldown -= dt;
    if (this.lodDirtyFromStream && this.lodRebuildCooldown <= 0) {
      this.lodDirtyFromStream = false;
      this.lodRebuildCooldown = 0.4;
      this.updateDistantLodRings(false);
    }

    // Periodic scent node for blood tracking
    this.scentAccum += dt;
    if (this.scentAccum >= 1.5) {
      this.scentAccum = 0;
      const totalBleed = Object.values(this.player.bio.zones).reduce((s, z) => s + z.bleeding, 0);
      if (totalBleed > 0.05) {
        this.scentNodes.push({ x: this.player.x, z: this.player.z, intensity: Math.min(1, totalBleed), age: 0 });
        if (this.scentNodes.length > 24) this.scentNodes.shift();
      }
    }
    for (let i = this.soundsAgeTick(dt); i >= 0; i--) {
      void i;
    }

    // Projectiles vs Raiders check BEFORE stepBallistics advances positions
    this.checkProjectilesAgainstRaiders(dt);

    // Ballistics Step (Infected + Wildlife + Birds + Voxels)
    const ballEvents = stepBallistics(
      this.projectiles,
      this.world,
      this.infected,
      this.climate.windX,
      this.climate.windZ,
      dt,
      this.wildlife,
      this.birds,
      this.player.x,
      this.player.z,
    );
    for (const ev of ballEvents) {
      if (ev.type === 'infected_flesh' || ev.type === 'infected_kill') {
        const bdx = -ev.nx;
        const bdy = Math.max(-0.25, Math.min(0.45, -ev.ny + 0.14));
        const bdz = -ev.nz;
        this.spawnBloodSplatterBurst(ev.x, ev.y, ev.z, bdx, bdy, bdz, ev.type === 'infected_kill' ? 16 : 11);
        this.hitMarkerTimer = 0.22;
        this.audio.playImpact('flesh');
        if (ev.type === 'infected_kill' && ev.infectedId !== undefined) {
          const inf = this.infected.find((x) => x.id === ev.infectedId);
          if (inf) this.handleInfectedKilled(inf);
        }
      } else if (ev.type === 'infected_armor_stop') {
        this.spawnParticles(ev.x, ev.y, ev.z, 6, 0xf2c96d, 4.5, 0.045);
        this.audio.playArmorClang();
      } else if (ev.type === 'wildlife_hit' || ev.type === 'wildlife_kill') {
        const bdx = -ev.nx;
        const bdy = Math.max(-0.25, Math.min(0.45, -ev.ny + 0.12));
        const bdz = -ev.nz;
        this.spawnBloodSplatterBurst(ev.x, ev.y, ev.z, bdx, bdy, bdz, ev.type === 'wildlife_kill' ? 13 : 9);
        this.hitMarkerTimer = 0.2;
        if (ev.type === 'wildlife_kill') {
          this.pushFeed('Game downed — aim at carcass & press [F] to harvest.');
          const h = addSkillXp(this.skills, 'hunting', 32);
          if (h.leveledUp) this.pushFeed(`${h.skillLabel} Lv.${h.newLevel}!`);
        }
      } else if (ev.type === 'bird_kill') {
        this.spawnParticles(ev.x, ev.y, ev.z, 8, 0x948978, 2.8, 0.06);
        this.hitMarkerTimer = 0.2;
        this.pushFeed('Bird shot down!');
      } else if (ev.type === 'glass_shatter') {
        this.spawnParticles(ev.x, ev.y, ev.z, 12, 0xa8d4e0, 4.2, 0.06);
        this.audio.playGlassShatter();
      } else if (ev.type === 'voxel_hit' || ev.type === 'voxel_penetrate' || ev.type === 'ricochet') {
        if (ev.blockId === BLOCK_IDS.EXPLOSIVE_FUEL_BARREL && ev.brokenVoxel) {
          this.triggerBarrelExplosion(ev.brokenVoxel.vx, ev.brokenVoxel.vy, ev.brokenVoxel.vz);
        } else {
          const matKind = classifyBlockMaterial(ev.blockId);
          this.decalManager.spawnImpactDecal(ev.x, ev.y, ev.z, ev.nx, ev.ny, ev.nz, matKind, false);
          this.spawnMaterialBurst(ev.x, ev.y, ev.z, matKind, 'bullet');
          if (ev.type === 'ricochet') {
            this.spawnParticles(ev.x, ev.y, ev.z, 5, 0xffe073, 4.9, 0.036);
            this.audio.playMaterialImpact('metal', 'bullet');
          } else {
            this.audio.playMaterialImpact(matKind, 'bullet');
          }
        }
      }
    }

    // AI Steps: Infected <-> Raiders <-> Townsfolk Mutual Faction Combat + Wildlife
    const playerVuln = this.playMode !== 'creative';
    const diffDmgMult = this.difficulty === 'scavenger' ? 0.72 : this.difficulty === 'hardcore' ? 1.45 : 1.0;
    const diffDetectMult = this.difficulty === 'scavenger' ? 0.75 : this.difficulty === 'hardcore' ? 1.3 : 1.0;

    const infRes = stepInfectedAI(
      this.infected,
      this.player,
      this.world,
      this.climate,
      this.soundStimuli,
      this.scentNodes,
      dt,
      playerVuln,
      diffDmgMult,
      this.raiders,
      this.npcs,
      [],
      this.wildlife,
    );
    if (infRes.playerHit) {
      this.damageFlashTimer = 0.35;
      this.trauma = Math.min(1, this.trauma + 0.35);
      this.audio.playInfectedTelegraph();
    }
    if (infRes.raiderKilledId !== undefined) {
      const deadRaider = this.raiders.find((x) => x.id === infRes.raiderKilledId);
      if (deadRaider) {
        this.spawnParticles(deadRaider.x, deadRaider.y + 1.0, deadRaider.z, 10, 0x8a2420, 3.2, 0.06);
        this.pushFeed(`Infected mauled ${deadRaider.name}.`);
      }
    }
    if (infRes.wildlifeKilledId !== undefined) {
      const prey = this.wildlife.find((x) => x.id === infRes.wildlifeKilledId);
      if (prey) {
        this.spawnParticles(prey.x, prey.y + 0.6, prey.z, 8, 0x8a2420, 2.8, 0.05);
      }
    }
    if (infRes.eatingTriggered) {
      let minFeedDist = 999;
      for (const inf of this.infected) {
        if (inf.alive && inf.state === 'eat') {
          const d = Math.hypot(inf.x - this.player.x, inf.z - this.player.z);
          if (d < minFeedDist) minFeedDist = d;
        }
      }
      if (minFeedDist < 28) this.audio.playZombieFeed(minFeedDist);
    }
    if (infRes.telegraphTriggered) {
      this.audio.playInfectedTelegraph();
    }
    if (infRes.woodBreached) {
      this.audio.playImpact('wood');
      this.remeshDirtySubchunksBudgeted(3, 3.2);
    }

    const raiderRes = stepRaidersAI(
      this.raiders,
      this.player,
      this.world,
      dt,
      playerVuln,
      gearStats.totalArmor,
      this.infected,
      this.npcs,
      diffDmgMult,
      diffDetectMult,
    );
    this.raiderDetection = raiderRes.maxDetectionMeter;
    this.raiderAlerted = this.raiders.some((r) => r.alive && r.state === 'combat' && Math.hypot(r.x - this.player.x, r.z - this.player.z) < 28);
    this.detectionArcs = raiderRes.detectionArcs.map((a, idx) => ({
      id: idx + 1,
      bearingRad: (a.bearingDeg * Math.PI) / 180,
      intensity: a.amount,
      alerted: a.state === 'alert',
    }));
    for (const ev of raiderRes.speechEvents) {
      this.audio.playRaiderChatter(ev.bearingDeg, ev.distanceM);
      this.chatterLines.push({
        id: `rch_${ev.raiderId}_${Math.round(this.simTime * 10)}`,
        speaker: ev.speaker,
        text: ev.text,
        distanceM: ev.distanceM,
        bearingDeg: ev.bearingDeg,
        alpha: 1,
        ttl: 4.2,
        maxTtl: 4.2,
      });
      if (this.chatterLines.length > 4) this.chatterLines.shift();
    }
    for (let i = this.chatterLines.length - 1; i >= 0; i--) {
      this.chatterLines[i].ttl -= dt;
      if (this.chatterLines[i].ttl <= 0) {
        this.chatterLines.splice(i, 1);
      } else {
        this.chatterLines[i].alpha = Math.min(1, this.chatterLines[i].ttl / 1.1);
      }
    }
    for (const sh of raiderRes.shots) {
      const dist = Math.hypot(sh.fromX - this.player.x, sh.fromZ - this.player.z);
      const bearingDeg = computeRelativeBearingDeg(sh.fromX, sh.fromZ, this.player.x, this.player.z, this.player.yaw);
      this.audio.playNpcGunshot(dist, bearingDeg, false, false, 'semi');
      this.spawnParticles(sh.fromX, sh.fromY, sh.fromZ, 4, 0xf2b55c, 2.8, 0.05);
      if (sh.hitPlayer) {
        this.damageFlashTimer = 0.4;
        this.trauma = Math.min(1, this.trauma + 0.34);
        this.pushAttackIndicator(bearingDeg, false);
      } else {
        // Bullet whiz-by Doppler sound & subtle directional near-miss arrow when raider shots pass close!
        const nm = detectBulletNearMiss(
          sh.fromX,
          sh.fromY,
          sh.fromZ,
          sh.toX,
          sh.toY,
          sh.toZ,
          this.player.x,
          this.player.y + this.player.eyeHeight,
          this.player.z,
          3.4,
        );
        if (nm.nearMiss) {
          this.audio.playBulletWhiz(nm.closestDistM, bearingDeg);
          this.pushAttackIndicator(bearingDeg, true);
        }
        if (sh.hitInfectedId !== undefined) {
          this.spawnBloodSplatterBurst(sh.toX, sh.toY, sh.toZ, sh.toX - sh.fromX, sh.toY - sh.fromY, sh.toZ - sh.fromZ, 8);
          this.audio.playImpact('flesh');
          if (sh.killedInfectedId !== undefined) {
            const deadInf = this.infected.find((x) => x.id === sh.killedInfectedId);
            if (deadInf) this.pushFeed(`${sh.raiderName} dropped an infected nearby.`);
          }
        }
      }
    }
    for (let i = this.attackIndicators.length - 1; i >= 0; i--) {
      this.attackIndicators[i].ttl -= dt;
      if (this.attackIndicators[i].ttl <= 0) {
        this.attackIndicators.splice(i, 1);
      } else {
        const ind = this.attackIndicators[i];
        ind.alpha = Math.max(0, Math.min(ind.isNearMiss ? 0.65 : 0.85, (ind.ttl / ind.maxTtl) * 1.35));
      }
    }

    // Armed Frontier Townsfolk Plaza Patrol & Defensive Rifle Fire
    const npcShots = stepTownNpcsCombat(
      this.npcs,
      this.infected,
      this.raiders,
      this.world,
      dt,
      this.player.x,
      this.player.z,
    );
    for (const sh of npcShots) {
      const dist = Math.hypot(sh.fromX - this.player.x, sh.fromZ - this.player.z);
      const bearingDeg = computeRelativeBearingDeg(sh.fromX, sh.fromZ, this.player.x, this.player.z, this.player.yaw);
      this.audio.playNpcGunshot(dist, bearingDeg, false, false, 'semi');
      this.spawnParticles(sh.fromX, sh.fromY, sh.fromZ, 4, 0xf2cb6c, 2.8, 0.05);
      if (sh.hitInfectedId !== undefined || sh.hitRaiderId !== undefined) {
        this.spawnBloodSplatterBurst(sh.toX, sh.toY, sh.toZ, sh.toX - sh.fromX, sh.toY - sh.fromY, sh.toZ - sh.fromZ, 8);
        if (sh.killedInfectedId !== undefined) {
          this.pushFeed(`${sh.npcName} shot down an infected at the town perimeter.`);
        } else if (sh.killedRaiderId !== undefined) {
          const deadRaider = this.raiders.find((x) => x.id === sh.killedRaiderId);
          if (deadRaider) this.handleRaiderKilled(deadRaider);
        }
      }
    }

    const isNight = this.climate.timeOfDayHours < 5.5 || this.climate.timeOfDayHours >= 19.5 || this.climate.preset === 'night' || this.climate.preset === 'full_moon';
    const wildRes = stepWildlifeAndBirds(
      this.wildlife,
      this.birds,
      this.world,
      this.player,
      this.infected,
      dt,
      isNight,
      moonPhase.isFullMoon,
      playerVuln,
      gearStats.totalArmor,
      diffDmgMult,
    );
    if (wildRes.wolfHowlDistM !== undefined) {
      this.audio.playWolfHowl(wildRes.wolfHowlDistM);
    }
    if (wildRes.predatorHit) {
      this.damageFlashTimer = 0.35;
      this.trauma = Math.min(1, this.trauma + 0.3);
      this.pushFeed(`${wildRes.predatorHit.label} bit your ${wildRes.predatorHit.zone}!`);
    }
    if (wildRes.pattyDropped) {
      const { vx: pvx, vy: gvy, vz: pvz, sproutedMushroom } = wildRes.pattyDropped;
      if (this.world.getBlock(pvx, gvy, pvz) === BLOCK_IDS.AIR) {
        this.world.setBlock(
          pvx,
          gvy,
          pvz,
          sproutedMushroom ? BLOCK_IDS.PSILOCYBIN_MUSHROOM : BLOCK_IDS.COW_PATTY,
          true,
        );
        this.remeshDirtySubchunksBudgeted(3, 3.2);
      }
    }

    // Check nearby workbench for crafting recipes
    this.nearBench = this.detectNearbyWorkbench();

    // Update Discovery & Map Fog of War
    this.updateDiscoveryAroundPlayer();

    // Update Crosshair-Only Interact Prompt
    const crossTarget = this.computeCrosshairTarget();
    this.collidesWithLootPrompt = crossTarget.prompt;

    // Step Falling Structural Debris
    if (this.detachedBodies.length > 0) {
      stepDetachedBodies(this.world, this.detachedBodies, dt);
      for (const b of this.detachedBodies) {
        const grp = this.debrisMeshes.get(b.id);
        if (grp) {
          grp.position.set(b.cx, b.cy, b.cz);
          grp.rotation.set(b.rotX, b.rotY, b.rotZ);
        }
      }
    }

    // Periodic NPC, raider & infected footprints on natural terrain
    this.npcFootprintAccum += dt;
    if (this.npcFootprintAccum >= 0.42) {
      this.npcFootprintAccum = 0;
      const emitEntityFootprint = (ex: number, ey: number, ez: number, eyaw: number) => {
        if (Math.hypot(ex - this.player.x, ez - this.player.z) > 28) return;
        const under = this.world.getSurfaceBlockUnder(ex, ey, ez);
        if (!blockLeavesFootprint(under)) return;
        this.decalManager.spawnFootprint(
          ex,
          ey,
          ez,
          eyaw,
          under === BLOCK_IDS.SNOW_DRIFT || under === BLOCK_IDS.PACKED_SNOW
            ? 'snow'
            : under === BLOCK_IDS.WET_BENTONITE_CLAY || under === BLOCK_IDS.RIVER_SILT
              ? 'mud'
              : 'soil',
        );
      };
      for (const r of this.raiders) {
        if (r.alive && Math.hypot(r.vx, r.vz) > 0.35) emitEntityFootprint(r.x, r.y, r.z, r.yaw);
      }
      for (const inf of this.infected) {
        if (inf.alive && Math.hypot(inf.vx, inf.vz) > 0.35) emitEntityFootprint(inf.x, inf.y, inf.z, inf.yaw);
      }
    }

    // Sync Dynamic Entity & Animated Prop Renderers
    this.infectedRenderer.sync(this.infected);
    this.wildlifeRenderer.sync(this.wildlife, this.birds);
    this.raiderRenderer.sync(this.raiders);
    this.npcRenderer.sync(this.npcs, this.quests, this.player.x, this.player.z, this.simTime);
    this.doorRenderer.syncAndAnimate(this.world, this.player.x, this.player.z, dt);
    this.doorScanAccum = 0;
    this.workbenchScanAccum += dt;
    if (this.workbenchScanAccum >= 0.9) {
      this.workbenchScanAccum = 0;
      this.scanNearbyWorkbenchesAndLights();
    }
    this.workbenchRenderer.update(this.simTime);
    this.bicycleRenderer.sync(this.bicycles);
    this.syncCampfireMeshes();
    this.updateDistantLodRings(false);
    this.decalManager.update(dt);
    const isCalmWeather = this.climate.rainIntensity < 0.25 && this.climate.snowIntensity < 0.25;
    this.propsRenderer.update(
      dt,
      this.simTime,
      this.player.x,
      this.player.y,
      this.player.z,
      isNight,
      isCalmWeather,
      (wx, wz) => this.world.getGroundHeightAt(wx, wz),
      this.climate.windX,
      this.climate.windZ,
    );

    // Subtle to loud out-of-breath panting when stamina drops below 25% + cold-weather breath puffs
    const staminaFrac = this.player.bio.stamina / 100;
    const isCold = this.climate.ambientTempC <= 4.0;
    if (this.playMode !== 'creative' && (staminaFrac < 0.26 || isCold)) {
      this.breathExhaleAccum -= dt;
      if (this.breathExhaleAccum <= 0) {
        const exert = staminaFrac < 0.26 ? Math.min(1, (0.26 - staminaFrac) / 0.26) : 0;
        this.breathExhaleAccum = exert > 0.05 ? 1.05 - exert * 0.42 : 3.2;
        if (exert > 0.05) {
          this.audio.playBreathExhale(exert);
        }
        if (isCold && !this.player.inWater) {
          const bx = this.player.x - Math.sin(this.player.yaw) * 0.42;
          const bz = this.player.z - Math.cos(this.player.yaw) * 0.42;
          this.spawnParticles(bx, this.player.y + this.player.eyeHeight - 0.14, bz, 2, 0xd8e2ea, 0.35, 0.065);
        }
      }
    }

    // Particles, Falling Needles & Precipitation
    this.stepParticles(dt);
    this.stepFallingLeaves(dt);
    this.stepPrecipitation(dt);

    // Camera Placement, Scope FOV Zoom & Viewmodel Rig
    const activeSlotMode = this.hotbarWheel[this.activeHotbarIndex];
    const isAimingNow = this.mouseRightDown && activeSlotMode?.kind === 'weapon' && !pausedByUi;
    const scopeType = this.getActiveScopeType();
    const targetFov = isAimingNow
      ? scopeType === 'hunting_4x' ? 22 : scopeType === 'scout_3x' ? 32 : scopeType === 'red_dot' ? 58 : 54
      : this.player.psilocybinTimer > 0
        ? this.settings.fov + 5
        : this.settings.fov;
    this.currentFov += (targetFov - this.currentFov) * Math.min(1, dt * 14);
    if (Math.abs(this.camera.fov - this.currentFov) > 0.05) {
      this.camera.fov = this.currentFov;
      this.camera.updateProjectionMatrix();
    }

    // Camera world transform with trauma shake, smooth visual step-up & seated couch eye height
    const couchDrop = this.seatedOnCouch ? 0.56 : 0;
    const eyeY = this.player.y + this.player.eyeHeight + this.player.visualStepOffset - couchDrop;
    const shakeMag = this.trauma * this.trauma * 0.065;
    const shakePitch = shakeMag * Math.sin(this.simTime * 47);
    const shakeYaw = shakeMag * Math.cos(this.simTime * 53);
    this.trauma = Math.max(0, this.trauma - dt * 1.9);

    const sleepPitch = this.sleepTimer > 0 ? Math.sin(this.sleepFadeAlpha * Math.PI * 0.5) * 0.55 : 0;
    const sleepDrop = this.sleepFadeAlpha * 0.42;
    this.camera.position.set(
      this.player.x + this.player.leanOffsetX + this.player.bobOffsetX,
      eyeY + this.player.bobOffsetY - sleepDrop,
      this.player.z + this.player.leanOffsetZ,
    );
    _euler.set(
      this.player.pitch + shakePitch - sleepPitch,
      this.player.yaw + shakeYaw,
      this.player.bobRoll - this.player.lean * 0.08 + activeBikeRoll,
      'YXZ',
    );
    this.camera.quaternion.setFromEuler(_euler);

    // Measure muzzle wall distance for viewmodel cover tuck
    _fwd.set(0, 0, -1).applyQuaternion(this.camera.quaternion).normalize();
    const fwdCam = _fwd;
    const wallHit = this.world.raycast(this.camera.position.x, this.camera.position.y, this.camera.position.z, fwdCam.x, fwdCam.y, fwdCam.z, 1.5, false, false);
    this.lastWallDist = wallHit ? wallHit.distanceM : 5;

    // Subtle flowing water surface shimmer
    this.wytexGpu.waterMaterial.opacity = 0.80 + Math.sin(this.simTime * 2.2) * 0.032;

    const wpnReloadAlpha = activeWpn && activeWpn.reloadTimer > 0 ? Math.min(1, Math.max(0, 1 - activeWpn.reloadTimer / Math.max(0.1, this.activeReloadTotal))) : 0;
    this.viewmodel.update({
      dt,
      ads: isAimingNow,
      wallDistanceM: this.lastWallDist,
      bobOffsetX: this.player.bobOffsetX,
      bobOffsetY: this.player.bobOffsetY,
      bobRoll: this.player.bobRoll,
      heartRateBpm: this.player.bio.heartRateBpm,
      leanAmount: this.player.lean,
      timeSec: this.simTime,
      isSwimming: this.player.isSwimming,
      swimPhase: this.player.swimPhase,
      onLadder: this.player.onLadder,
      ladderPhase: this.player.ladderAnimPhase,
      isSprinting: this.player.isSprinting,
      reloadAlpha: wpnReloadAlpha,
      chargeAlpha: this.isChargingMelee ? Math.min(1, this.meleeChargeTime / 0.5) : 0,
      bowDrawAlpha: this.isDrawingBow ? Math.min(1, this.bowDrawTime / 0.65) : 0,
      sawingActive: this.getActiveMeleeId() === 'handsaw' && this.mouseLeftDown && this.miningTargetKey !== null,
      miningActive: this.miningTargetKey !== null && this.getActiveMeleeId() !== 'handsaw',
      activeLight: this.equipables.activeLight,
      lightOn: this.equipables.lightOn,
      scopedHideViewmodel: isAimingNow && scopeType !== 'iron',
      bikeHeadYawOffset: this.mountedBikeId !== null ? this.bikeHeadYawOffset : 0,
      bikeSteerAngle: this.mountedBikeId !== null ? this.bikeSteerInput : 0,
      watchEquipped: gearStats.watchEquipped,
    });

    // Grounded 3D First-Person Legs (anchored to exact footGroundY so boots NEVER float on slopes/slabs!)
    const activeBike = this.mountedBikeId !== null ? this.bicycles.find((b) => b.id === this.mountedBikeId) : null;
    const footGroundY = this.world.getSupportFloorY(this.player.x, this.player.y + 0.28, this.player.z, 0.16, 0.85);
    this.firstPersonLegs.update({
      x: this.player.x,
      y: this.player.y + this.player.visualStepOffset,
      z: this.player.z,
      footGroundY,
      yaw: activeBike ? activeBike.yaw - Math.PI : this.player.yaw,
      horizSpeed: Math.hypot(this.player.vx, this.player.vz),
      vy: this.player.vy,
      grounded: this.player.grounded,
      stance: this.player.stance,
      isSprinting: this.player.isSprinting,
      onLadder: this.player.onLadder,
      ladderPhase: this.player.ladderAnimPhase,
      isSwimming: this.player.isSwimming,
      swimPhase: this.player.swimPhase,
      gaitPhase: this.player.gaitPhase,
      mountedBicycle: activeBike !== null && activeBike !== undefined,
      bikePedalPhase: activeBike ? activeBike.pedalPhase : 0,
      creativeFlying: this.player.creativeFlying,
      dt,
    });

    // Sky, Clouds, Moon Lighting & Dynamic Exposure
    this.skyAndClouds.update(dt, this.climate, this.camera.position, this.sunLight, this.hemiLight, this.fog, this.scene.background as THREE.Color, moonPhase);
    this.updateToneMappingExposure(dt);

    // Dynamic weather texture re-bake when snow/wetness changes significantly
    if (Math.abs(this.climate.surfaceWetness - this.lastRemeshWeather.wet) > 0.25 || Math.abs(this.climate.surfaceSnowDust - this.lastRemeshWeather.snow) > 0.25) {
      this.lastRemeshWeather = { wet: this.climate.surfaceWetness, snow: this.climate.surfaceSnowDust };
    }

    // Audio, Cave Reverb & Wilderness Ambience
    const distRiverM = Math.abs(this.player.x - riverCenterVx(Math.floor(this.player.z / VOXEL_SIZE)) * VOXEL_SIZE);
    let underRoof = false;
    let overheadCaveStone = false;
    const pvx = Math.floor(this.player.x / VOXEL_SIZE);
    const pvz = Math.floor(this.player.z / VOXEL_SIZE);
    for (let vy = Math.floor((this.player.y + 1.8) / VOXEL_SIZE); vy < Math.min(this.world.sizeY, Math.floor((this.player.y + 14) / VOXEL_SIZE)); vy++) {
      const aboveId = this.world.getBlock(pvx, vy, pvz);
      if (this.world.isSolid(pvx, vy, pvz)) {
        underRoof = true;
        if (
          aboveId === BLOCK_IDS.CAVE_STONE ||
          aboveId === BLOCK_IDS.MOSSY_CAVE_STONE ||
          aboveId === BLOCK_IDS.WET_LIMESTONE ||
          aboveId === BLOCK_IDS.STALACTITE ||
          aboveId === BLOCK_IDS.WIND_RIVER_GRANITE
        ) {
          overheadCaveStone = true;
        }
        break;
      }
    }
    const nowInCave = underRoof && overheadCaveStone;
    if (nowInCave !== this.inCave) {
      this.inCave = nowInCave;
      this.audio.setCaveAcoustics(this.inCave);
    }
    if (this.inCave) {
      this.caveDripAccum -= dt;
      if (this.caveDripAccum <= 0) {
        this.caveDripAccum = 1.6 + Math.random() * 2.8;
        this.audio.playCaveDrip();
        this.spawnParticles(
          this.player.x + (Math.random() - 0.5) * 6,
          this.player.y + 2.8 + Math.random() * 1.4,
          this.player.z + (Math.random() - 0.5) * 6,
          2,
          0x8cc9e8,
          0.35,
          0.035,
        );
      }
    }
    this.audio.updateAmbience(
      this.climate.windSpeedMs,
      underRoof,
      distRiverM,
      this.climate.rainIntensity > 0.25 || this.climate.snowIntensity > 0.25,
      this.hasAnyModalOpen(),
      dt,
      isNight,
    );

    // Crash ELT quiet alarm beep when near crash clearing
    const crashD = Math.hypot(this.player.x - this.genWorld.crashBeacon.x, this.player.z - this.genWorld.crashBeacon.z);
    if (crashD < 32) {
      this.eltBeepAccum -= dt;
      if (this.eltBeepAccum <= 0) {
        this.eltBeepAccum = 2.6;
        this.audio.playPlaneEltBeep(crashD);
      }
    }

    // Fire Crackle near campfires/active fires
    if (this.propagation.activeFires.length > 0 || this.world.campfireVoxels.length > 0) {
      this.fireAudioAccum -= dt;
      if (this.fireAudioAccum <= 0) {
        this.fireAudioAccum = 1.6;
        const nearFire =
          this.propagation.activeFires.some((f) => Math.hypot(f.vx * 0.5 - this.player.x, f.vz * 0.5 - this.player.z) < 9) ||
          this.world.campfireVoxels.some((c) => Math.hypot(c.vx * 0.5 - this.player.x, c.vz * 0.5 - this.player.z) < 8);
        if (nearFire) this.audio.playFireCrackle();
      }
    }

    // Atmospheric Distant Woods Screams & Wolf Howls (2.2x more frequent on Full Moon!)
    this.distantScreamAccum -= dt;
    if (this.distantScreamAccum <= 0) {
      this.distantScreamAccum = 28 + Math.random() * 24;
      this.audio.playDistantWoodsScream(Math.random() < 0.5 ? 0 : 1);
    }
    this.distantWolfAccum -= dt * moonPhase.wolfHowlMult;
    if (this.distantWolfAccum <= 0) {
      this.distantWolfAccum = 22 + Math.random() * 20;
      this.audio.playDistantWolfHowl(Math.random() < 0.5 ? 0 : 1);
    }
    this.zombieRaspAccum -= dt;
    if (this.zombieRaspAccum <= 0) {
      this.zombieRaspAccum = 5.5 + Math.random() * 5;
      let nearestInf = 99;
      let nearestBearing = 0;
      for (const inf of this.infected) {
        if (!inf.alive) continue;
        const d = Math.hypot(inf.x - this.player.x, inf.z - this.player.z);
        if (d < nearestInf) {
          nearestInf = d;
          nearestBearing = computeRelativeBearingDeg(inf.x, inf.z, this.player.x, this.player.z, this.player.yaw);
        }
      }
      if (nearestInf < 22) this.audio.playZombieAmbientRasp(nearestInf, nearestBearing);
    }

    if (this.bannerTimer > 0) {
      this.bannerTimer = Math.max(0, this.bannerTimer - dt);
      if (this.bannerTimer === 0) this.bannerMsg = null;
    }
    if (this.hitMarkerTimer > 0) this.hitMarkerTimer = Math.max(0, this.hitMarkerTimer - dt);
    if (this.damageFlashTimer > 0) this.damageFlashTimer = Math.max(0, this.damageFlashTimer - dt);

    // Cancel multiplayer bed rest immediately if player moves
    if (this.mpSleepRequested && (Math.abs(moveForward) > 0.1 || Math.abs(moveRight) > 0.1 || this.jumpJustPressed)) {
      this.mpSleepRequested = false;
      this.mpClient?.send({ type: 'sleep_set', sleeping: false });
      this.pushFeed('Cancelled rest.');
    }

    // Update remote third-person player rigs & LOS-occluded floating nameplates + stream local input @ 20 Hz
    if (this.mpClient?.getStatus() === 'connected') {
      this.remotePlayerRenderer.update(
        dt,
        this.camera.position.x,
        this.camera.position.y,
        this.camera.position.z,
        this.world,
        this.simTime,
      );
      this.mpInputAccum += dt;
      if (this.mpInputAccum >= 0.05) {
        this.mpInputAccum = 0;
        const activeSlot = this.hotbarWheel[this.activeHotbarIndex];
        let heldItem = 'empty_hand';
        if (activeSlot?.kind === 'weapon' && activeSlot.weaponCode) heldItem = activeSlot.weaponCode;
        else if (activeSlot?.kind === 'block' && activeSlot.blockId !== undefined) heldItem = `block:${activeSlot.blockId}`;
        else if (activeSlot?.kind === 'melee' && activeSlot.meleeId) heldItem = activeSlot.meleeId;
        const hSpeed = Math.hypot(this.player.vx, this.player.vz);
        let anim: PlayerAnimState = 'idle';
        if (!this.player.bio.alive) anim = 'dead';
        else if (this.mpSleepRequested || this.sleepTimer > 0) anim = 'sleep';
        else if (this.damageFlashTimer > 0.1) anim = 'hurt';
        else if (this.mouseRightDown && activeSlot?.kind === 'weapon') anim = 'aim';
        else if (this.player.stance === 'crouch' || this.player.stance === 'prone') anim = 'crouch';
        else if (this.player.isSprinting && hSpeed > 3.5) anim = 'sprint';
        else if (hSpeed > 0.35) anim = 'walk';
        this.mpClient.sendInput({
          x: this.player.x,
          y: this.player.y,
          z: this.player.z,
          vx: this.player.vx,
          vy: this.player.vy,
          vz: this.player.vz,
          yaw: this.player.yaw,
          pitch: this.player.pitch,
          stance: this.player.stance,
          anim,
          heldItem,
          hp: getOverallHealthPercent(this.player.bio),
          alive: this.player.bio.alive,
          gear: serializeNetGearSignature(this.equippedGear),
        });
      }
    }

    // Throttle React HUD updates to ~10 Hz and skip unchanged snapshots
    this.hudAccum += dt;
    if (this.hudAccum >= 0.10) {
      this.hudAccum = 0;
      const mpSleep = this.mpClient?.getSleepStatus();
      const sig = `${Math.round(this.player.x * 2)},${Math.round(this.player.y * 2)},${Math.round(this.player.z * 2)},${Math.round(this.player.yaw * 6)},${Math.round(this.player.bio.stamina)},${this.activeHotbarIndex},${this.collidesWithLootPrompt ?? ''},${this.bannerMsg ?? ''},${Math.round(this.hitMarkerTimer * 10)},${Math.round(this.damageFlashTimer * 10)},${this.detectionArcs.length},${this.chatterLines.length},${this.mode},${this.player.creativeFlying ? 1 : 0},${this.mountedBikeId ?? ''},${this.hudMinimalF1 ? 1 : 0},${this.mpClient?.getStatus() ?? ''},${this.mpClient?.getPlayerCount() ?? 0},${this.mpClient?.getPingMs() ?? 0},${mpSleep ? `${mpSleep.sleeping}/${mpSleep.total}` : ''}`;
      if (sig !== this.lastHudSig) {
        this.lastHudSig = sig;
        this.emitHud();
      }
    }
  }

  private soundsAgeTick(dt: number): number {
    for (let i = this.soundStimuli.length - 1; i >= 0; i--) {
      this.soundStimuli[i].age += dt;
      if (this.soundStimuli[i].age > 2.5) this.soundStimuli.splice(i, 1);
    }
    for (let i = this.scentNodes.length - 1; i >= 0; i--) {
      this.scentNodes[i].age += dt;
      if (this.scentNodes[i].age > 18) this.scentNodes.splice(i, 1);
    }
    return -1;
  }

  private checkProjectilesAgainstRaiders(dt: number): void {
    for (let pi = this.projectiles.length - 1; pi >= 0; pi--) {
      const p = this.projectiles[pi];
      if (!p.alive) continue;
      const nx = p.x + p.vx * dt;
      const ny = p.y + p.vy * dt;
      const nz = p.z + p.vz * dt;
      const dx = nx - p.x;
      const dy = ny - p.y;
      const dz = nz - p.z;
      const segLen = Math.hypot(dx, dy, dz);
      if (segLen < 1e-4) continue;
      const ndx = dx / segLen;
      const ndy = dy / segLen;
      const ndz = dz / segLen;

      for (const r of this.raiders) {
        if (!r.alive) continue;
        const proj = (r.x - p.x) * ndx + (r.z - p.z) * ndz;
        if (proj < -0.2 || proj > segLen + 0.3) continue;
        const ct = Math.max(0, Math.min(segLen, proj));
        const cx = p.x + ndx * ct;
        const cy = p.y + ndy * ct;
        const cz = p.z + ndz * ct;
        if (Math.hypot(cx - r.x, cz - r.z) <= 0.42 && cy >= r.y && cy <= r.y + 1.82) {
          const speed = Math.hypot(p.vx, p.vy, p.vz);
          const keJ = 0.5 * p.bulletMassKg * speed * speed;
          const zone: 'head' | 'torso' | 'limbs' = cy - r.y > 1.44 ? 'head' : cy - r.y > 0.78 ? 'torso' : 'limbs';
          const res = applyRaiderHit(r, zone, keJ, ndx, ndz);
          this.spawnBloodSplatterBurst(cx, cy, cz, ndx, ndy, ndz, res.killed ? 15 : 10);
          this.hitMarkerTimer = 0.22;
          this.audio.playImpact('flesh');
          p.alive = false;
          if (res.killed) this.handleRaiderKilled(r);
          break;
        }
      }
    }
  }

  private handleInfectedKilled(inf: InfectedEntity): void {
    this.kills += 1;
    this.spawnParticles(inf.x, inf.y + 0.95, inf.z, 22, 0x8a1814, 3.6, 0.09);
    this.spawnParticles(inf.x, inf.y + 0.4, inf.z, 12, 0x4f0e0c, 2.4, 0.11);
    const zSkill = addSkillXp(this.skills, 'zombies', 28);
    if (zSkill.leveledUp) this.pushFeed(`${zSkill.skillLabel} Lv.${zSkill.newLevel}!`);
    const drop = rollInfectedCorpseLoot(inf.archetype, inf.id);
    if (drop.ammoRounds > 0) {
      this.ammoReserves.pistol9mm += Math.max(1, Math.floor(drop.ammoRounds * 0.5));
    }
    this.pushFeed(`Downed ${inf.archetype.replace(/_/g, ' ')} — [F] loot corpse.`);
  }

  private handleRaiderKilled(r: RaiderEntity): void {
    this.kills += 1;
    addSkillXp(this.skills, 'zombies', 45);
    for (const q of this.quests) {
      if (q.status === 'active' && q.kind === 'clear_raiders') {
        q.currentCount = Math.min(q.targetCount, q.currentCount + 1);
      }
    }
    this.pushFeed(`Defeated ${r.name} — aim & press [F] to loot EFT gear!`);
  }

  private detectNearbyWorkbench(): WorkstationKind | null {
    const pvx = Math.floor(this.player.x / VOXEL_SIZE);
    const pvy = Math.floor((this.player.y + 0.5) / VOXEL_SIZE);
    const pvz = Math.floor(this.player.z / VOXEL_SIZE);
    for (let dy = -2; dy <= 3; dy++) {
      for (let dz = -5; dz <= 5; dz++) {
        for (let dx = -5; dx <= 5; dx++) {
          const tr = getBlockTrait(this.world.getBlock(pvx + dx, pvy + dy, pvz + dz));
          if (tr?.workstationKind) return tr.workstationKind;
        }
      }
    }
    return null;
  }

  private updateDiscoveryAroundPlayer(): void {
    const cellX = Math.floor(this.player.x / 16);
    const cellZ = Math.floor(this.player.z / 16);
    for (let dx = -2; dx <= 2; dx++) {
      for (let dz = -2; dz <= 2; dz++) {
        this.discoveredCells.add(`${cellX + dx},${cellZ + dz}`);
      }
    }
    this.genWorld.pois.forEach((poi, idx) => {
      if (Math.hypot(poi.x - this.player.x, poi.z - this.player.z) < 42) {
        const pid = `poi_${idx}`;
        if (!this.discoveredPoiIds.has(pid)) {
          this.discoveredPoiIds.add(pid);
          this.pushFeed(`Discovered ${poi.name}!`);
        }
      }
    });
  }

  // =========================================================================
  // Meshing, Lights, Particles & Debris Helpers
  // =========================================================================

  private clearMeshes(): void {
    for (const key of Array.from(this.subchunkMeshes.keys())) {
      this.removeSubchunkMeshes(key);
    }
    for (const grp of this.debrisMeshes.values()) {
      this.debrisGroup.remove(grp);
    }
    this.debrisMeshes.clear();
    for (const l of this.worldLightPool) {
      l.intensity = 0;
      l.position.set(0, -200, 0);
    }
    this.activeWorldLightCount = 0;
    this.campfireCache.length = 0;
    this.lastCampfireCount = -1;
  }

  private removeSubchunkMeshes(key: number): void {
    const b = this.subchunkMeshes.get(key);
    if (!b) return;
    for (const m of [b.solid, b.cutout, b.glass, b.water]) {
      if (m) {
        this.terrainGroup.remove(m);
        m.geometry.dispose();
      }
    }
    this.subchunkMeshes.delete(key);
  }

  private remeshSingleSubchunk(k: number): void {
    const sc = this.world.chunkMap.get(k);
    if (!sc || (sc.isHomogeneous() && sc.uniformBlockId === BLOCK_IDS.AIR)) {
      this.removeSubchunkMeshes(k);
      this.world.dirtyKeys.delete(k);
      return;
    }
    const geos = buildSubchunkGeometry(
      this.world,
      sc,
      this.wytexArchive,
      this.climate.surfaceWetness,
      this.climate.surfaceSnowDust,
    );
    const centerX = (sc.cx + 0.5) * SUBCHUNK_SIZE * VOXEL_SIZE;
    const centerZ = (sc.cz + 0.5) * SUBCHUNK_SIZE * VOXEL_SIZE;
    const px = this.player ? this.player.x : centerX;
    const pz = this.player ? this.player.z : centerZ;
    const distSq = (centerX - px) ** 2 + (centerZ - pz) ** 2;
    const pCfg = this.getPresetConfig(this.settings.graphicsPreset);
    const allowCutoutShadow = !this.isSoftwareGl && pCfg.cutoutShadowDistSq > 0 && distSq <= pCfg.cutoutShadowDistSq;

    const hadBundle = this.subchunkMeshes.has(k);
    let bundle = this.subchunkMeshes.get(k);
    if (!bundle) {
      bundle = { centerX, centerZ };
      this.subchunkMeshes.set(k, bundle);
    } else {
      bundle.centerX = centerX;
      bundle.centerZ = centerZ;
    }
    const targetBundle: SubchunkMeshBundle = bundle;

    const swapSlot = (
      slot: 'solid' | 'cutout' | 'glass' | 'water',
      geo: THREE.BufferGeometry | null,
      mat: THREE.Material,
      castShadow: boolean,
      receiveShadow: boolean,
      renderOrder: number,
    ) => {
      const existing = targetBundle[slot];
      if (!geo) {
        if (existing) {
          this.terrainGroup.remove(existing);
          existing.geometry.dispose();
          delete targetBundle[slot];
        }
        return;
      }
      if (existing) {
        const oldGeo = existing.geometry;
        existing.geometry = geo;
        existing.castShadow = castShadow;
        existing.receiveShadow = receiveShadow;
        oldGeo.dispose();
      } else {
        const m = new THREE.Mesh(geo, mat);
        m.castShadow = castShadow;
        m.receiveShadow = receiveShadow;
        m.renderOrder = renderOrder;
        this.terrainGroup.add(m);
        targetBundle[slot] = m;
      }
    };

    swapSlot('solid', geos.solidGeo, this.wytexGpu.solidMaterial, !this.isSoftwareGl, true, 0);
    swapSlot('cutout', geos.cutoutGeo, this.wytexGpu.cutoutMaterial, allowCutoutShadow, true, 0);
    swapSlot('glass', geos.glassGeo, this.wytexGpu.glassMaterial, false, false, 2);
    swapSlot('water', geos.waterGeo, this.wytexGpu.waterMaterial, false, true, 1);

    if (!targetBundle.solid && !targetBundle.cutout && !targetBundle.glass && !targetBundle.water) {
      this.subchunkMeshes.delete(k);
    } else if (!hadBundle && sc.cy >= 1) {
      this.lodDirtyFromStream = true;
    }
    sc.dirty = false;
    this.world.dirtyKeys.delete(k);
    this.chunkRebuildsThisFrame++;
    this.propsVisDirty = true;
  }

  private getPooledDirtyCandidate(poolIndex: number, key: number, distSq: number): { key: number; distSq: number } {
    let entry = this.dirtyCandidatePool[poolIndex];
    if (!entry) {
      entry = { key, distSq };
      this.dirtyCandidatePool.push(entry);
    } else {
      entry.key = key;
      entry.distSq = distSq;
    }
    return entry;
  }

  private remeshNearbyPlayableChunks(radiusMeters: number): void {
    if (this.world.dirtyKeys.size === 0) return;
    const px = this.player ? this.player.x : 0;
    const py = this.player ? this.player.y : 22;
    const pz = this.player ? this.player.z : 0;
    const maxDistSq = radiusMeters * radiusMeters;
    const scratch = this.dirtySortScratch;
    scratch.length = 0;
    let poolIdx = 0;
    for (const k of this.world.dirtyKeys) {
      const sc = this.world.chunkMap.get(k);
      if (!sc) {
        this.world.dirtyKeys.delete(k);
        continue;
      }
      const distSq = (sc.cx * 8 + 4 - px) ** 2 + (sc.cz * 8 + 4 - pz) ** 2;
      if (distSq > maxDistSq) continue;
      if (py > 18 && sc.cy <= 1 && distSq > 20 * 20) continue;
      scratch.push(this.getPooledDirtyCandidate(poolIdx++, k, distSq));
    }
    scratch.sort(compareDirtyCandidates);
    for (let i = 0; i < scratch.length; i++) {
      this.remeshSingleSubchunk(scratch[i].key);
    }
  }

  private remeshDirtySubchunksBudgeted(maxCount = 2, maxMs = 4.2): void {
    if (this.world.dirtyKeys.size === 0) return;
    const startMs = performance.now();
    const px = this.player ? this.player.x : 0;
    const py = this.player ? this.player.y : 22;
    const pz = this.player ? this.player.z : 0;
    const loadR = Math.max(4, Math.min(10, Math.round(this.settings.renderDistanceChunks ?? 6)));
    const loadMeters = (loadR + 1.5) * SUBCHUNK_SIZE * VOXEL_SIZE;
    const maxDistSq = this.isSoftwareGl ? 54 * 54 : Math.max(78, loadMeters) ** 2;
    const candidates = this.dirtySortScratch;
    candidates.length = 0;
    let poolIdx = 0;
    for (const k of this.world.dirtyKeys) {
      const sc = this.world.chunkMap.get(k);
      if (!sc) {
        this.world.dirtyKeys.delete(k);
        continue;
      }
      const distSq = (sc.cx * 8 + 4 - px) ** 2 + (sc.cz * 8 + 4 - pz) ** 2;
      if (distSq <= maxDistSq) {
        const deepBonus = py > 18 && sc.cy <= 1 ? 900 : 0;
        candidates.push(this.getPooledDirtyCandidate(poolIdx++, k, distSq + deepBonus));
      }
    }
    candidates.sort(compareDirtyCandidates);
    let built = 0;
    for (let i = 0; i < candidates.length; i++) {
      this.remeshSingleSubchunk(candidates[i].key);
      built++;
      if (built >= maxCount || performance.now() - startMs >= maxMs) break;
    }
  }

  private remeshAllDirtySubchunks(): void {
    if (this.world.dirtyKeys.size === 0) return;
    const px = this.player ? this.player.x : 0;
    const py = this.player ? this.player.y : 22;
    const pz = this.player ? this.player.z : 0;
    const loadR = Math.max(4, Math.min(10, Math.round(this.settings.renderDistanceChunks ?? 6)));
    const loadMeters = (loadR + 1.5) * SUBCHUNK_SIZE * VOXEL_SIZE;
    const maxDistSq = this.isSoftwareGl ? 52 * 52 : Math.max(78, loadMeters) ** 2;
    const deepNearSq = this.isSoftwareGl ? 18 * 18 : 26 * 26;
    const keys = Array.from(this.world.dirtyKeys);
    for (const k of keys) {
      const sc = this.world.chunkMap.get(k);
      if (!sc) {
        this.world.dirtyKeys.delete(k);
        continue;
      }
      const distSq = (sc.cx * 8 + 4 - px) ** 2 + (sc.cz * 8 + 4 - pz) ** 2;
      if (distSq > maxDistSq) continue;
      // On surface startup, defer far-away deep underground cave layers (cy<=1) until player approaches/descends
      if (py > 18 && sc.cy <= 1 && distSq > deepNearSq) continue;
      this.remeshSingleSubchunk(k);
    }
  }

  private syncWorldPointLights(_force = false): void {
    if (!this.genWorld || !this.world || this.worldLightPool.length === 0) return;
    const px = this.mode === 'title' ? this.genWorld.crashBeacon.x : this.player ? this.player.x : 0;
    const py = this.mode === 'title' ? this.genWorld.crashBeacon.y : this.player ? this.player.y : 20;
    const pz = this.mode === 'title' ? this.genWorld.crashBeacon.z : this.player ? this.player.z : 0;
    const maxLights = this.getPresetConfig(this.settings.graphicsPreset).maxWorldLights;
    const candidates: Array<{ x: number; y: number; z: number; color: number; intensity: number; dist: number; dSq: number }> = [];
    const maxRangeSq = 40 * 40;

    for (let i = 0; i < this.world.campfireVoxels.length; i++) {
      const cf = this.world.campfireVoxels[i];
      const lx = (cf.vx + 0.5) * VOXEL_SIZE;
      const ly = (cf.vy + 1.2) * VOXEL_SIZE;
      const lz = (cf.vz + 0.5) * VOXEL_SIZE;
      const dSq = (lx - px) ** 2 + (ly - py) ** 2 + (lz - pz) ** 2;
      if (dSq <= maxRangeSq) candidates.push({ x: lx, y: ly, z: lz, color: 0xf5a24a, intensity: 2.2, dist: 12, dSq });
    }
    for (let i = 0; i < this.genWorld.ghoulCaves.length; i++) {
      const cave = this.genWorld.ghoulCaves[i];
      const dSq = (cave.x - px) ** 2 + (cave.y + 1.2 - py) ** 2 + (cave.z - pz) ** 2;
      if (dSq <= maxRangeSq) candidates.push({ x: cave.x, y: cave.y + 1.2, z: cave.z, color: 0x5ee05c, intensity: 1.65, dist: 11, dSq });
    }
    const isNightLight = this.climate.timeOfDayHours < 6.0 || this.climate.timeOfDayHours >= 19.2;
    for (let i = 0; i < this.props.length; i++) {
      const p = this.props[i];
      // Streetlights ONLY turn ON at night AND ONLY in NPC-lived towns (not abandoned suburbs/trailer parks)!
      if (p.kind !== 'street_lamp' || !isNightLight || p.meta !== 'npc_town') continue;
      const dSq = (p.x - px) ** 2 + (p.y + 3.2 - py) ** 2 + (p.z - pz) ** 2;
      if (dSq <= maxRangeSq) candidates.push({ x: p.x, y: p.y + 3.2, z: p.z, color: 0xffb963, intensity: 2.2, dist: 15, dSq });
    }
    // Interior house ceiling lights turn ON at night; underground bunker/vault lights stay ON always!
    for (let i = 0; i < this.nightCeilingLights.length; i++) {
      const nl = this.nightCeilingLights[i];
      const isUnderground = nl.y < 16.5;
      if (!isNightLight && !isUnderground) continue;
      const dSq = (nl.x - px) ** 2 + (nl.y - py) ** 2 + (nl.z - pz) ** 2;
      if (dSq <= maxRangeSq) {
        candidates.push({
          x: nl.x,
          y: nl.y - 0.35,
          z: nl.z,
          color: isUnderground ? 0xcfe8ff : 0xffdfab,
          intensity: isUnderground ? 1.8 : 1.9,
          dist: 11,
          dSq,
        });
      }
    }

    candidates.sort((a, b) => a.dSq - b.dSq);
    let active = 0;
    for (let i = 0; i < this.worldLightPool.length; i++) {
      const pl = this.worldLightPool[i];
      const c = i < maxLights ? candidates[i] : undefined;
      if (c) {
        pl.position.set(c.x, c.y, c.z);
        pl.color.setHex(c.color);
        pl.intensity = c.intensity;
        pl.distance = c.dist;
        active++;
      } else {
        pl.intensity = 0;
      }
    }
    this.activeWorldLightCount = active;
  }

  private syncCampfireMeshes(force = false): void {
    this.campfireCacheAccum += 0.016;
    if (force || this.campfireCacheAccum >= 0.5 || this.world.campfireVoxels.length !== this.lastCampfireCount) {
      this.campfireCacheAccum = 0;
      this.lastCampfireCount = this.world.campfireVoxels.length;
      this.campfireCache.length = 0;
      for (let i = 0; i < this.world.campfireVoxels.length; i++) {
        const c = this.world.campfireVoxels[i];
        if (this.world.getBlock(c.vx, c.vy, c.vz) === BLOCK_IDS.CAMPFIRE_HEARTH) {
          this.campfireCache.push({
            key: `${c.vx},${c.vy},${c.vz}`,
            x: (c.vx + 0.5) * VOXEL_SIZE,
            y: c.vy * VOXEL_SIZE,
            z: (c.vz + 0.5) * VOXEL_SIZE,
          });
        }
      }
    }
    this.propsRenderer.syncCampfires(this.campfireCache, this.simTime);
  }

  private updateToneMappingExposure(dt: number): void {
    const h = this.climate.timeOfDayHours;
    const isDarkPreset = this.climate.preset === 'night' || this.climate.preset === 'full_moon';
    const isDaytime = !isDarkPreset && h >= 7.5 && h <= 17.5;
    const target = isDaytime
      ? (this.climate.preset === 'blizzard' || this.climate.preset === 'fog' ? 1.12 : 1.24)
      : (isDarkPreset || h < 5.5 || h >= 20 ? 0.98 : 1.12);
    this.renderer.toneMappingExposure += (target - this.renderer.toneMappingExposure) * Math.min(1, dt * 2.5);
  }

  private getTileBoxGeometry(tileId: number): THREE.BoxGeometry {
    const cached = this.debrisBoxGeoCache.get(tileId);
    if (cached) return cached;
    const geo = new THREE.BoxGeometry(VOXEL_SIZE, VOXEL_SIZE, VOXEL_SIZE);
    const col = tileId % ATLAS_COLS;
    const row = Math.floor(tileId / ATLAS_COLS);
    const uStep = 1 / ATLAS_COLS;
    const vStep = 1 / ATLAS_ROWS;
    const pad = 0.0012;
    const u0 = col * uStep + pad;
    const u1 = (col + 1) * uStep - pad;
    const v0 = (ATLAS_ROWS - 1 - row) * vStep + pad;
    const v1 = (ATLAS_ROWS - row) * vStep - pad;
    const uv = geo.attributes.uv;
    for (let i = 0; i < uv.count; i++) {
      const lu = uv.getX(i);
      const lv = uv.getY(i);
      uv.setXY(i, u0 + lu * (u1 - u0), v0 + lv * (v1 - v0));
    }
    uv.needsUpdate = true;
    this.debrisBoxGeoCache.set(tileId, geo);
    return geo;
  }

  private spawnDebrisMeshes(bodies: DetachedCompoundBody[]): void {
    for (const b of bodies) {
      const grp = new THREE.Group();
      const geo = buildDetachedBodyGeometry(
        b.cells.map((rel) => ({
          lx: Math.round(rel.rx / VOXEL_SIZE),
          ly: Math.round(rel.ry / VOXEL_SIZE),
          lz: Math.round(rel.rz / VOXEL_SIZE),
          blockId: rel.blockId,
        })),
      );
      if (geo) {
        const m = new THREE.Mesh(geo, this.wytexGpu.debrisMaterial);
        m.castShadow = !this.isSoftwareGl;
        m.receiveShadow = true;
        grp.add(m);
      } else {
        for (const rel of b.cells) {
          const tileId = getBlockTrait(rel.blockId)?.wytexTileId ?? 0;
          const m = new THREE.Mesh(this.getTileBoxGeometry(tileId), this.wytexGpu.debrisMaterial);
          m.position.set(rel.rx, rel.ry, rel.rz);
          grp.add(m);
        }
      }
      grp.position.set(b.cx, b.cy, b.cz);
      this.debrisGroup.add(grp);
      this.debrisMeshes.set(b.id, grp);
    }
  }

  private pushAttackIndicator(bearingDeg: number, isNearMiss: boolean): void {
    const maxTtl = isNearMiss ? 1.15 : 1.55;
    this.attackIndicators.push({
      id: this.nextAttackIndicatorId++,
      bearingDeg,
      alpha: isNearMiss ? 0.65 : 0.85,
      isNearMiss,
      ttl: maxTtl,
      maxTtl,
    });
    if (this.attackIndicators.length > 6) this.attackIndicators.shift();
  }

  private spawnMaterialBurst(
    x: number,
    y: number,
    z: number,
    kind: keyof typeof MATERIAL_IMPACT_SPECS,
    mode: 'bullet' | 'melee' | 'break' | 'place',
  ): void {
    const spec = MATERIAL_IMPACT_SPECS[kind];
    const count =
      mode === 'break'
        ? spec.breakParticleCount
        : mode === 'melee'
          ? spec.meleeParticleCount
          : mode === 'place'
            ? spec.placeParticleCount
            : spec.bulletParticleCount;
    const speed = mode === 'break' ? spec.particleSpeed * 1.18 : mode === 'place' ? spec.particleSpeed * 0.5 : spec.particleSpeed;
    const size = mode === 'break' ? spec.particleSize * 1.3 : mode === 'place' ? spec.particleSize * 0.85 : spec.particleSize;
    const half = Math.ceil(count * 0.6);
    this.spawnParticles(x, y, z, half, spec.primaryColor, speed, size);
    if (count - half > 0) {
      this.spawnParticles(x, y, z, count - half, spec.secondaryColor, speed * 0.85, size * 0.82);
    }
    if (spec.hasSparks && spec.sparkColor !== undefined && (mode === 'bullet' || mode === 'melee')) {
      this.spawnParticles(x, y, z, spec.sparkCount, spec.sparkColor, speed * 1.38, 0.032);
    }
  }

  private spawnParticles(x: number, y: number, z: number, count: number, colorHex: number, speed = 3.0, size = 0.06): void {
    for (let i = 0; i < count; i++) {
      const p = this.particles[this.particleCursor];
      this.particleCursor = (this.particleCursor + 1) % MAX_PARTICLES;
      p.active = true;
      p.x = x;
      p.y = y;
      p.z = z;
      p.vx = (Math.random() - 0.5) * speed * 2;
      p.vy = Math.random() * speed * 1.1;
      p.vz = (Math.random() - 0.5) * speed * 2;
      p.life = 0;
      p.maxLife = 0.35 + Math.random() * 0.45;
      p.size = size;
      p.gravity = 9.5;
      p.colorHex = colorHex;
    }
  }

  private scanNearbyWorkbenchesAndLights(): void {
    const pvx = Math.floor(this.player.x / VOXEL_SIZE);
    const pvy = Math.floor(this.player.y / VOXEL_SIZE);
    const pvz = Math.floor(this.player.z / VOXEL_SIZE);
    const radiusChunks = 4; // ~32m around player
    const pcx = Math.floor(pvx / 16);
    const pcz = Math.floor(pvz / 16);
    const pcy = Math.floor(pvy / 16);
    const nextBenches: PlacedWorkbench[] = [];
    const nextLights: Array<{ x: number; y: number; z: number }> = [];
    let sig = '';

    for (let cx = pcx - radiusChunks; cx <= pcx + radiusChunks; cx++) {
      for (let cz = pcz - radiusChunks; cz <= pcz + radiusChunks; cz++) {
        for (let cy = Math.max(0, pcy - 2); cy <= Math.min(7, pcy + 2); cy++) {
          const sc = this.world.getSubchunk(cx, cy, cz);
          if (!sc || sc.isHomogeneous()) continue;
          const bvx = cx * 16;
          const bvy = cy * 16;
          const bvz = cz * 16;
          for (let ly = 0; ly < 16; ly++) {
            for (let lz = 0; lz < 16; lz++) {
              for (let lx = 0; lx < 16; lx++) {
                const bid = sc.getBlock(lx, ly, lz);
                if (bid === BLOCK_IDS.AIR) continue;
                const wk = blockIdToWorkbenchKind(bid);
                if (wk) {
                  const vx = bvx + lx;
                  const vy = bvy + ly;
                  const vz = bvz + lz;
                  const facing = this.world.getBlockFacing(vx, vy, vz) ?? 1;
                  const key = `${vx},${vy},${vz}`;
                  nextBenches.push({ key, vx, vy, vz, kind: wk, facing });
                  sig += `${key}:${wk}:${facing}|`;
                } else if (bid === BLOCK_IDS.FLUORESCENT_LIGHT_BLOCK) {
                  nextLights.push({
                    x: (bvx + lx + 0.5) * VOXEL_SIZE,
                    y: (bvy + ly + 0.25) * VOXEL_SIZE,
                    z: (bvz + lz + 0.5) * VOXEL_SIZE,
                  });
                }
              }
            }
          }
        }
      }
    }

    this.nightCeilingLights = nextLights;
    if (sig !== this.lastWorkbenchSig) {
      this.lastWorkbenchSig = sig;
      this.placedWorkbenches = nextBenches;
      this.workbenchRenderer.sync(this.placedWorkbenches);
      this.syncExtraColliders();
    }
  }

  private syncExtraColliders(): void {
    const baseBoxes = buildPropAndContainerColliders(this.props, this.containers);
    if (this.placedWorkbenches.length > 0) {
      const benchBoxes = WorkbenchSceneRenderer.buildColliders(this.placedWorkbenches);
      for (let i = 0; i < benchBoxes.length; i++) baseBoxes.push(benchBoxes[i]);
    }
    this.world.setExtraColliders(baseBoxes);
  }

  /**
   * Directional blood splatter burst: high-velocity droplets with varied sizes & gravity,
   * a brief dark-red mist puff, and ground + wall decals along the impact trajectory.
   */
  private spawnBloodSplatterBurst(
    x: number,
    y: number,
    z: number,
    dirX: number,
    dirY: number,
    dirZ: number,
    count = 12,
  ): void {
    const len = Math.hypot(dirX, dirY, dirZ) || 1;
    const ux = dirX / len;
    const uy = dirY / len;
    const uz = dirZ / len;
    const palette = [0x9e1614, 0x7d100e, 0x5c0a0a, 0x3f0708];

    // High-velocity forward splatter cone + slight back-spray droplets
    const total = Math.max(4, Math.min(24, count));
    for (let i = 0; i < total; i++) {
      const p = this.particles[this.particleCursor];
      this.particleCursor = (this.particleCursor + 1) % MAX_PARTICLES;
      const isBackSpray = i < 2;
      const speed = isBackSpray ? 1.4 + Math.random() * 1.8 : 3.4 + Math.random() * 4.8;
      const spread = isBackSpray ? 0.85 : 0.42;
      const sign = isBackSpray ? -0.65 : 1.0;
      p.active = true;
      p.x = x + (Math.random() - 0.5) * 0.08;
      p.y = y + (Math.random() - 0.5) * 0.08;
      p.z = z + (Math.random() - 0.5) * 0.08;
      p.vx = (ux * sign + (Math.random() - 0.5) * spread * 2) * speed;
      p.vy = (uy * sign + 0.18 + (Math.random() - 0.35) * spread * 1.6) * speed;
      p.vz = (uz * sign + (Math.random() - 0.5) * spread * 2) * speed;
      p.life = 0;
      p.maxLife = 0.28 + Math.random() * 0.34;
      // Varied droplet sizes from fine mist specks to heavy arterial droplets
      p.size = i % 3 === 0 ? 0.075 + Math.random() * 0.025 : 0.032 + Math.random() * 0.032;
      p.gravity = 10.5 + Math.random() * 3.5;
      p.colorHex = palette[i % palette.length];
    }

    // Brief dark-red mist puff sprite(s) from capped pool
    const puffCount = total >= 12 ? 2 : 1;
    for (let m = 0; m < puffCount; m++) {
      const slot = this.bloodMistSlots[this.bloodMistCursor];
      this.bloodMistCursor = (this.bloodMistCursor + 1) % MAX_BLOOD_MIST;
      slot.active = true;
      slot.x = x + ux * (0.08 + m * 0.18);
      slot.y = y + uy * (0.08 + m * 0.18);
      slot.z = z + uz * (0.08 + m * 0.18);
      slot.vx = ux * (0.9 + m * 0.5) + (Math.random() - 0.5) * 0.4;
      slot.vy = 0.28 + Math.random() * 0.35;
      slot.vz = uz * (0.9 + m * 0.5) + (Math.random() - 0.5) * 0.4;
      slot.life = 0;
      slot.maxLife = 0.28 + Math.random() * 0.16;
      slot.baseScale = 0.34 + m * 0.14;
      slot.sprite.position.set(slot.x, slot.y, slot.z);
      slot.sprite.scale.setScalar(slot.baseScale);
      (slot.sprite.material as THREE.SpriteMaterial).opacity = 0.62;
      slot.sprite.visible = true;
    }

    // Wall blood splatter decal along shot vector behind target (up to 4.2m)
    const wallHit = this.world.raycast(x, y, z, ux, uy, uz, 4.2, false);
    if (wallHit && (wallHit.nx !== 0 || wallHit.ny !== 0 || wallHit.nz !== 0)) {
      this.decalManager.spawnBloodDecal(
        wallHit.hitX,
        wallHit.hitY,
        wallHit.hitZ,
        wallHit.nx,
        wallHit.ny,
        wallHit.nz,
        0.58 + Math.min(0.45, total * 0.025),
      );
    }

    // Ground blood splatter shifted forward slightly along impact vector
    const gx = x + ux * (0.35 + Math.random() * 0.55);
    const gz = z + uz * (0.35 + Math.random() * 0.55);
    const bloodFloorY = this.world.getSupportFloorY(gx, y + 0.45, gz, 0.14, 2.8);
    if (bloodFloorY !== null) {
      this.decalManager.spawnBloodDecal(gx, bloodFloorY, gz, 0, 1, 0, 0.48 + Math.random() * 0.26);
    }
  }

  private stepParticles(dt: number): void {
    let any = false;
    for (let i = 0; i < MAX_PARTICLES; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      any = true;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        _m4.makeTranslation(0, -999, 0);
        this.particleMesh.setMatrixAt(i, _m4);
        continue;
      }
      p.vy -= p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      const sc = p.size * (1 - p.life / p.maxLife);
      _m4.makeTranslation(p.x, p.y, p.z).scale(_s.set(sc, sc, sc));
      this.particleMesh.setMatrixAt(i, _m4);
      this.particleMesh.setColorAt(i, _c.setHex(p.colorHex));
    }
    if (any) {
      this.particleMesh.instanceMatrix.needsUpdate = true;
      if (this.particleMesh.instanceColor) this.particleMesh.instanceColor.needsUpdate = true;
    }

    for (let i = 0; i < MAX_BLOOD_MIST; i++) {
      const slot = this.bloodMistSlots[i];
      if (!slot.active) continue;
      slot.life += dt;
      if (slot.life >= slot.maxLife) {
        slot.active = false;
        slot.sprite.visible = false;
        continue;
      }
      const t = slot.life / slot.maxLife;
      slot.x += slot.vx * dt;
      slot.y += slot.vy * dt;
      slot.z += slot.vz * dt;
      slot.vx *= 1 - Math.min(1, dt * 4.5);
      slot.vz *= 1 - Math.min(1, dt * 4.5);
      slot.sprite.position.set(slot.x, slot.y, slot.z);
      slot.sprite.scale.setScalar(slot.baseScale * (1 + t * 1.45));
      (slot.sprite.material as THREE.SpriteMaterial).opacity = 0.62 * (1 - t) * (1 - t);
    }
  }

  private stepFallingLeaves(dt: number): void {
    this.leafSpawnAccum += dt;
    if (this.leafSpawnAccum >= 0.36) {
      this.leafSpawnAccum = 0;
      const lx = this.player.x + (Math.random() - 0.5) * 20;
      const lz = this.player.z + (Math.random() - 0.5) * 20;
      const lvx = Math.floor(lx / VOXEL_SIZE);
      const lvz = Math.floor(lz / VOXEL_SIZE);
      const startVy = Math.floor((this.player.y + 3.0) / VOXEL_SIZE);
      let foundLeafId = 0;
      let foundLeafY = 0;
      for (let dy = 0; dy <= 18; dy++) {
        const bid = this.world.getBlock(lvx, startVy + dy, lvz);
        if (getBlockTrait(bid)?.isTreeLeaf) {
          foundLeafId = bid;
          foundLeafY = (startVy + dy) * VOXEL_SIZE;
          break;
        }
      }
      if (foundLeafId !== 0) {
        const f = this.fallingLeaves[this.leafCursor];
        this.leafCursor = (this.leafCursor + 1) % MAX_FALLING_LEAVES;
        f.active = true;
        f.x = lx;
        f.y = foundLeafY;
        f.z = lz;
        f.vy = -0.42 - Math.random() * 0.25;
        f.phase = Math.random() * 6.28;
        f.spinX = (Math.random() - 0.5) * 1.6;
        f.spinY = (Math.random() - 0.5) * 1.6;
        f.spinZ = (Math.random() - 0.5) * 1.6;
        f.life = 0;
        f.maxLife = 4.6;
        // Exact color matching the canopy species overhead!
        if (foundLeafId === BLOCK_IDS.QUAKING_ASPEN_LEAVES) {
          f.colorHex = Math.random() < 0.5 ? 0xd2b34e : 0xc19f3d;
        } else if (foundLeafId === BLOCK_IDS.PLAINS_COTTONWOOD_LEAVES) {
          f.colorHex = Math.random() < 0.5 ? 0x8ea04e : 0x7a8d42;
        } else if (foundLeafId === BLOCK_IDS.BLUE_SPRUCE_NEEDLES) {
          f.colorHex = 0x4b7470;
        } else if (foundLeafId === BLOCK_IDS.DOUGLAS_FIR_NEEDLES) {
          f.colorHex = 0x3f6142;
        } else if (foundLeafId === BLOCK_IDS.PONDEROSA_NEEDLES) {
          f.colorHex = 0x476b3b;
        } else {
          f.colorHex = 0x4f7044;
        }
      }
    }

    for (let i = 0; i < MAX_FALLING_LEAVES; i++) {
      const f = this.fallingLeaves[i];
      if (!f.active) continue;
      f.life += dt;
      if (f.life >= f.maxLife || f.y < this.player.y - 2) {
        f.active = false;
        _m4.makeTranslation(0, -999, 0);
        this.fallingLeafMesh.setMatrixAt(i, _m4);
        continue;
      }
      f.phase += dt * 2.4;
      f.x += (this.climate.windX * 0.12 + Math.sin(f.phase) * 0.45) * dt;
      f.z += (this.climate.windZ * 0.12 + Math.cos(f.phase * 0.8) * 0.45) * dt;
      f.y += f.vy * dt;
      f.rx += f.spinX * dt;
      f.ry += f.spinY * dt;
      f.rz += f.spinZ * dt;
      _euler.set(f.rx, f.ry, f.rz);
      _q.setFromEuler(_euler);
      _m4.compose(_v1.set(f.x, f.y, f.z), _q, _s.set(1, 1, 1));
      this.fallingLeafMesh.setMatrixAt(i, _m4);
      this.fallingLeafMesh.setColorAt(i, _c.setHex(f.colorHex));
    }
    this.fallingLeafMesh.instanceMatrix.needsUpdate = true;
    if (this.fallingLeafMesh.instanceColor) this.fallingLeafMesh.instanceColor.needsUpdate = true;
  }

  private stepPrecipitation(dt: number): void {
    const rain = this.climate.rainIntensity;
    const snow = this.climate.snowIntensity;
    this.precipPoints.visible = rain > 0.05 || snow > 0.05;
    if (!this.precipPoints.visible) return;

    const fallSpeed = snow > rain ? 2.8 : 13.5;
    const mat = this.precipPoints.material as THREE.PointsMaterial;
    mat.color.setHex(snow > rain ? 0xe8eff5 : 0x99aebc);
    mat.size = snow > rain ? 0.14 : 0.09;

    const arr = this.precipPositions;
    const n = arr.length / 3;
    const cx = this.player.x;
    const cz = this.player.z;
    for (let i = 0; i < n; i++) {
      let x = arr[i * 3];
      let y = arr[i * 3 + 1] - fallSpeed * dt;
      let z = arr[i * 3 + 2];
      x += this.climate.windX * 0.25 * dt;
      z += this.climate.windZ * 0.25 * dt;
      if (y < this.player.y - 2) {
        y = this.player.y + 12 + Math.random() * 6;
        x = cx + (Math.random() - 0.5) * 44;
        z = cz + (Math.random() - 0.5) * 44;
      }
      if (x - cx > 22) x -= 44;
      if (x - cx < -22) x += 44;
      if (z - cz > 22) z -= 44;
      if (z - cz < -22) z += 44;
      arr[i * 3] = x;
      arr[i * 3 + 1] = y;
      arr[i * 3 + 2] = z;
    }
    this.precipPoints.geometry.attributes.position.needsUpdate = true;
  }

  // =========================================================================
  // HUD Snapshot Emission
  // =========================================================================

  private pushBanner(msg: string): void {
    this.bannerMsg = msg;
    this.bannerTimer = 4.2;
  }

  private pushFeed(msg: string): void {
    this.feedLog.unshift(msg);
    if (this.feedLog.length > 6) this.feedLog.length = 6;
  }

  private emitHud(): void {
    if (!this.worldReady || !this.player || !this.genWorld) return;
    const activeSlot = this.hotbarWheel[this.activeHotbarIndex];
    const activeWpn = this.getActiveWeaponState();
    const biomeId = getBiomeAt(Math.floor(this.player.x / VOXEL_SIZE), Math.floor(this.player.z / VOXEL_SIZE), this.genWorld.seed);
    const compassDeg = ((Math.round((-this.player.yaw * 180) / Math.PI) % 360) + 360) % 360;

    let nearestPoi = 'Wilderness';
    let bestPoiD = Infinity;
    const mapPois: MapPoiEntry[] = this.genWorld.pois.map((p, idx) => {
      const pid = `poi_${idx}`;
      const d = Math.hypot(p.x - this.player.x, p.z - this.player.z);
      if (d < bestPoiD) {
        bestPoiD = d;
        nearestPoi = `${p.name} (${Math.round(d)}m)`;
      }
      return {
        id: pid,
        name: p.name,
        role: p.role,
        kind: p.kind,
        x: p.x,
        z: p.z,
        discovered: this.discoveredPoiIds.has(pid),
        canFastTravel: p.kind === 'town' || p.kind === 'watchtower' || p.kind === 'crash',
      };
    });

    let waypointBearingDeg: number | null = null;
    let waypointDistM: number | null = null;
    if (this.waypoint) {
      const dx = this.waypoint.x - this.player.x;
      const dz = this.waypoint.z - this.player.z;
      waypointDistM = Math.hypot(dx, dz);
      waypointBearingDeg = ((Math.round((Math.atan2(dx, -dz) * 180) / Math.PI) % 360) + 360) % 360;
    }

    const worldMap: WorldMapSnapshot = {
      playerX: this.player.x,
      playerZ: this.player.z,
      playerYaw: this.player.yaw,
      discoveredCells: Array.from(this.discoveredCells),
      pois: mapPois,
      npcs: this.npcs.map((n) => ({
        id: n.id,
        name: n.name,
        role: n.role,
        x: n.x,
        z: n.z,
        hasQuest: this.quests.some((q) => q.giverNpcId === n.id && q.status !== 'completed'),
      })),
      waypoint: this.waypoint,
    };

    const hWhole = Math.floor(this.climate.timeOfDayHours) % 24;
    const mWhole = Math.floor((this.climate.timeOfDayHours % 1) * 60);
    const timeOfDayStr = `${String(hWhole).padStart(2, '0')}:${String(mWhole).padStart(2, '0')}`;
    const selectedBlkCat = getBlockCatalogItem(this.selectedBuildBlockId);
    const usedSlots = this.inventory.slots.filter(Boolean).length;
    const bloom = getAccuracyBloomFactor(this.player);

    const isAimingNow = this.mouseRightDown && activeSlot?.kind === 'weapon' && !this.hasAnyModalOpen();
    const gearStatsNow = computeGearStats(this.equippedGear, this.skills.endurance.level);
    const compassTeammates =
      this.mpClient?.getStatus() === 'connected'
        ? this.mpClient.getRemotePlayers().map((rp) => {
            const dx = rp.x - this.player.x;
            const dz = rp.z - this.player.z;
            const bearingDeg = ((Math.round((Math.atan2(dx, -dz) * 180) / Math.PI) % 360) + 360) % 360;
            const preset = PLAYER_OUTFIT_COLORS.find((o) => o.hex === rp.outfitHex);
            return {
              id: rp.id,
              name: rp.name,
              colorCss: preset?.css ?? '#e3b974',
              bearingDeg,
              distM: Math.hypot(dx, dz),
            };
          })
        : [];

    const snap: HudSnapshot = {
      mode: this.mode,
      playMode: this.playMode,
      difficulty: this.difficulty,
      fps: Math.round(this.fpsAvg),
      pointerLocked: this.pointerLocked,
      isFullscreen: Boolean(document.fullscreenElement),
      bio: this.player.bio,
      skills: this.skills,
      equipables: this.equipables,
      equippedGear: cloneEquippedGear(this.equippedGear),
      gearStats: gearStatsNow,
      playerOutfitHex: this.playerOutfitHex,
      moonPhase: getMoonPhase(this.climate.dayCount),
      inventorySlots: [...this.inventory.slots],
      inventoryCapacity: this.inventory.capacity,
      inventoryUsed: usedSlots,
      hotbar: this.hotbarWheel,
      activeHotbarIndex: this.activeHotbarIndex,
      weaponCode: activeWpn?.code ?? '',
      weaponName: activeSlot?.label ?? 'Empty Hands',
      activeMeleeId: this.getActiveMeleeId(),
      scopeType: this.getActiveScopeType(),
      ammoInMag: activeWpn?.ammoInMag ?? 0,
      magCapacity: activeWpn?.magCapacity ?? 0,
      ammoReserve: activeWpn ? (this.ammoReserves[getWeaponAmmoKey(activeWpn.code)] ?? 0) : 0,
      reloadProgress: activeWpn && activeWpn.reloadTimer > 0 ? Math.min(1, Math.max(0, 1 - activeWpn.reloadTimer / Math.max(0.1, this.activeReloadTotal))) : 0,
      bowDrawPct: this.isDrawingBow ? Math.min(1, this.bowDrawTime / 0.65) : 0,
      chargeCleavePct: this.isChargingMelee ? Math.min(1, this.meleeChargeTime / 0.42) : 0,
      isAiming: isAimingNow,
      accuracyBloomPx: 8 + bloom * 22,
      miningProgress: this.miningTargetKey ? Math.min(1, this.miningElapsed / Math.max(0.05, this.miningTotalSec)) : 0,
      miningBlockName: this.miningBlockName,
      searchProgress: this.activeSearch ? Math.min(1, this.activeSearch.elapsedSec / Math.max(0.1, this.activeSearch.durationSec)) : 0,
      searchLabel: this.activeSearch?.label ?? null,
      creativeFlying: this.player.creativeFlying,
      creativeNoclip: this.player.creativeNoclip,
      buildMode: activeSlot?.kind === 'block',
      selectedBlockId: this.selectedBuildBlockId,
      selectedBlockName: selectedBlkCat?.name ?? 'Block',
      selectedBlockTileId: selectedBlkCat?.voxelBlock?.wytexTileId ?? 0,
      weatherPreset: this.climate.preset,
      weatherLabel: this.climate.preset.replace(/_/g, ' ').toUpperCase(),
      timeOfDayStr,
      dayCount: this.climate.dayCount,
      ambientTempC: this.climate.ambientTempC,
      windSpeedMs: this.climate.windSpeedMs,
      biomeId,
      biomeLabel: BIOME_LABELS[biomeId],
      nearestPoi,
      compassDeg,
      waypointBearingDeg,
      waypointDistM,
      raiderDetection: this.raiderDetection,
      raiderAlerted: this.raiderAlerted,
      detectionArcs: this.detectionArcs,
      attackIndicators: this.attackIndicators.map((a) => ({
        id: a.id,
        bearingDeg: a.bearingDeg,
        alpha: a.alpha,
        isNearMiss: a.isNearMiss,
      })),
      chatterLines: this.chatterLines.map((c) => ({
        id: c.id,
        speaker: c.speaker,
        text: c.text,
        distanceM: c.distanceM,
        bearingDeg: c.bearingDeg,
        alpha: c.alpha,
      })),
      inCave: this.inCave,
      sleepFadeAlpha: this.sleepFadeAlpha,
      onBicycle: this.mountedBikeId !== null,
      infectedAlive: this.infected.filter((i) => i.alive).length,
      infectedEliminated: this.kills,
      raidersAlive: this.raiders.filter((r) => r.alive).length,
      wildlifeAlive: this.wildlife.filter((w) => w.alive).length,
      playerX: this.player.x,
      playerY: this.player.y,
      playerZ: this.player.z,
      playerInWater: this.player.inWater,
      isUnderwater: this.player.isUnderwater,
      oxygenPct: this.player.oxygenPct,
      onLadder: this.player.onLadder,
      isCrouching: this.player.stance !== 'stand',
      isSprinting: this.player.isSprinting,
      stealthLevel: this.player.stealthVisibility,
      stealthLabel:
        this.player.stealthVisibility < 0.35
          ? 'HIDDEN'
          : this.player.stealthVisibility < 0.7
            ? 'CONCEALED'
            : 'EXPOSED',
      psilocybinActive: this.player.psilocybinTimer > 0,
      psilocybinSec: this.player.psilocybinTimer,
      hempCalmSec: this.player.hempCalmTimer,
      painkillerSec: this.player.painkillerTimer,
      cbdHealSec: this.player.cbdHealTimer,
      nearCraftingBench: this.nearBench,
      pouch: { ...this.pouch },
      hitMarkerTimer: this.hitMarkerTimer,
      damageFlashTimer: this.damageFlashTimer,
      interactPrompt: this.collidesWithLootPrompt,
      activeBanner: this.bannerMsg,
      feedLog: [...this.feedLog],
      activeQuestsCount: this.quests.filter((q) => q.status === 'active').length,
      quests: this.quests.map((q) => ({ ...q })),
      openLootTarget: this.openLootTarget,
      activeNpcDialogue: this.activeNpcDialogue,
      worldMap,
      characterName: this.characterName,
      worldName: this.worldName,
      worldSeed: this.genWorld.seed,
      hudMinimalF1: this.hudMinimalF1,
      compassTeammates,
      mpConnected: this.mpClient?.getStatus() === 'connected',
      mpPingMs: this.mpClient?.getStatus() === 'connected' ? this.mpClient.getPingMs() : undefined,
      mpPlayerCount: this.mpClient?.getStatus() === 'connected' ? this.mpClient.getPlayerCount() : undefined,
      mpJoinAddress: this.mpClient?.getStatus() === 'connected' ? this.mpClient.getJoinLabel() : undefined,
      mpSleepStatus: this.mpClient?.getStatus() === 'connected' ? this.mpClient.getSleepStatus() : null,
    };

    this.onHudUpdate(snap);
  }

  getInspectedNote(): WallDecalPlacement | null {
    return this.inspectedNote;
  }

  dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    if (this.softwareGlPacingTimer) clearTimeout(this.softwareGlPacingTimer);
    this.cleanupListeners();
    this.audio.stopTitleMusic();
    this.clearMeshes();
    this.skyAndClouds.dispose();
    this.furnitureRenderer.dispose();
    this.propsRenderer.dispose();
    this.raiderRenderer.dispose();
    this.npcRenderer.dispose();
    this.doorRenderer.dispose();
    this.workbenchRenderer.dispose();
    this.disconnectMultiplayer(false);
    this.bicycleRenderer.dispose();
    this.remotePlayerRenderer.dispose();
    this.firstPersonLegs.dispose();
    this.viewmodel.dispose();
    while (this.lodGroup.children.length > 0) {
      const m = this.lodGroup.children[0] as THREE.Mesh;
      this.lodGroup.remove(m);
      m.geometry.dispose();
    }
    for (const g of this.debrisBoxGeoCache.values()) g.dispose();
    this.debrisBoxGeoCache.clear();
    this.crackOverlayMesh.geometry.dispose();
    this.crackOverlayMat.dispose();
    for (const t of this.crackOverlayTextures) t.dispose();
    this.crackOverlayTextures.length = 0;
    this.decalManager.dispose();
    for (const slot of this.bloodMistSlots) {
      (slot.sprite.material as THREE.SpriteMaterial).dispose();
      this.scene.remove(slot.sprite);
    }
    this.bloodMistSlots.length = 0;
    this.bloodMistTex.dispose();
    this.buildWireframe.geometry.dispose();
    (this.buildWireframe.material as THREE.Material).dispose();
    this.buildGhostMatValid.dispose();
    this.buildGhostMatBlocked.dispose();
    if (this.envRenderTarget) {
      this.envRenderTarget.dispose();
      this.envRenderTarget = null;
    }
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}