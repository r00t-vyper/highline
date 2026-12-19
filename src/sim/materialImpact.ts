/**
 * Material Impact Classification, Pixel VFX Palettes, Near-Miss Ballistics & Attack Bearing Math
 *
 * Pure simulation helper shared by decals, audio synthesis, particle bursts, and HUD arrows.
 */

import { BLOCK_IDS, getBlockCatalogItem, getBlockTrait } from './catalog';

export type ImpactMaterialKind =
  | 'dirt'
  | 'sand'
  | 'mud'
  | 'snow'
  | 'grass'
  | 'wood'
  | 'stone'
  | 'concrete'
  | 'metal'
  | 'glass';

export interface MaterialImpactSpec {
  primaryColor: number;
  secondaryColor: number;
  sparkColor?: number;
  decalTint: number;
  decalOpacity: number;
  decalScale: number;
  meleeDecalScale: number;
  decalRoughness: number;
  bulletParticleCount: number;
  meleeParticleCount: number;
  breakParticleCount: number;
  placeParticleCount: number;
  sparkCount: number;
  particleSpeed: number;
  particleSize: number;
  hasSparks: boolean;
}

export const MATERIAL_IMPACT_SPECS: Readonly<Record<ImpactMaterialKind, MaterialImpactSpec>> = {
  dirt: {
    primaryColor: 0x6f5138,
    secondaryColor: 0x4c3726,
    decalTint: 0x2f2116,
    decalOpacity: 0.78,
    decalScale: 0.16,
    meleeDecalScale: 0.24,
    decalRoughness: 0.96,
    bulletParticleCount: 8,
    meleeParticleCount: 6,
    breakParticleCount: 14,
    placeParticleCount: 5,
    sparkCount: 0,
    particleSpeed: 3.1,
    particleSize: 0.052,
    hasSparks: false,
  },
  sand: {
    primaryColor: 0xc29e74,
    secondaryColor: 0x9b7952,
    decalTint: 0x5c462f,
    decalOpacity: 0.68,
    decalScale: 0.18,
    meleeDecalScale: 0.26,
    decalRoughness: 0.98,
    bulletParticleCount: 10,
    meleeParticleCount: 7,
    breakParticleCount: 14,
    placeParticleCount: 6,
    sparkCount: 0,
    particleSpeed: 2.9,
    particleSize: 0.044,
    hasSparks: false,
  },
  mud: {
    primaryColor: 0x4d3f31,
    secondaryColor: 0x2d241b,
    decalTint: 0x1b140f,
    decalOpacity: 0.84,
    decalScale: 0.18,
    meleeDecalScale: 0.25,
    decalRoughness: 0.34,
    bulletParticleCount: 8,
    meleeParticleCount: 6,
    breakParticleCount: 12,
    placeParticleCount: 5,
    sparkCount: 0,
    particleSpeed: 2.7,
    particleSize: 0.054,
    hasSparks: false,
  },
  snow: {
    primaryColor: 0xe6eff5,
    secondaryColor: 0xb7cad8,
    decalTint: 0x7a92a6,
    decalOpacity: 0.72,
    decalScale: 0.17,
    meleeDecalScale: 0.26,
    decalRoughness: 0.84,
    bulletParticleCount: 10,
    meleeParticleCount: 7,
    breakParticleCount: 14,
    placeParticleCount: 6,
    sparkCount: 0,
    particleSpeed: 2.8,
    particleSize: 0.052,
    hasSparks: false,
  },
  grass: {
    primaryColor: 0x5f7d41,
    secondaryColor: 0x6b5239,
    decalTint: 0x362b1c,
    decalOpacity: 0.74,
    decalScale: 0.15,
    meleeDecalScale: 0.22,
    decalRoughness: 0.94,
    bulletParticleCount: 8,
    meleeParticleCount: 6,
    breakParticleCount: 13,
    placeParticleCount: 5,
    sparkCount: 0,
    particleSpeed: 2.9,
    particleSize: 0.048,
    hasSparks: false,
  },
  wood: {
    primaryColor: 0x9b7048,
    secondaryColor: 0x6a472a,
    decalTint: 0x2c1b10,
    decalOpacity: 0.88,
    decalScale: 0.13,
    meleeDecalScale: 0.23,
    decalRoughness: 0.86,
    bulletParticleCount: 7,
    meleeParticleCount: 6,
    breakParticleCount: 14,
    placeParticleCount: 5,
    sparkCount: 0,
    particleSpeed: 3.4,
    particleSize: 0.048,
    hasSparks: false,
  },
  stone: {
    primaryColor: 0x8b8b87,
    secondaryColor: 0x5c5d5a,
    sparkColor: 0xffd27a,
    decalTint: 0x252627,
    decalOpacity: 0.88,
    decalScale: 0.14,
    meleeDecalScale: 0.2,
    decalRoughness: 0.9,
    bulletParticleCount: 7,
    meleeParticleCount: 5,
    breakParticleCount: 15,
    placeParticleCount: 5,
    sparkCount: 3,
    particleSpeed: 3.7,
    particleSize: 0.046,
    hasSparks: true,
  },
  concrete: {
    primaryColor: 0xa4a29b,
    secondaryColor: 0x6e6c66,
    sparkColor: 0xffdf9a,
    decalTint: 0x2f2f2d,
    decalOpacity: 0.86,
    decalScale: 0.15,
    meleeDecalScale: 0.21,
    decalRoughness: 0.92,
    bulletParticleCount: 8,
    meleeParticleCount: 5,
    breakParticleCount: 15,
    placeParticleCount: 5,
    sparkCount: 2,
    particleSpeed: 3.6,
    particleSize: 0.048,
    hasSparks: true,
  },
  metal: {
    primaryColor: 0x6f7a85,
    secondaryColor: 0x454d56,
    sparkColor: 0xffe073,
    decalTint: 0x1a1e24,
    decalOpacity: 0.92,
    decalScale: 0.12,
    meleeDecalScale: 0.21,
    decalRoughness: 0.42,
    bulletParticleCount: 4,
    meleeParticleCount: 3,
    breakParticleCount: 12,
    placeParticleCount: 4,
    sparkCount: 8,
    particleSpeed: 4.8,
    particleSize: 0.036,
    hasSparks: true,
  },
  glass: {
    primaryColor: 0xa8d4e0,
    secondaryColor: 0xdff4fa,
    decalTint: 0xe6f6fb,
    decalOpacity: 0.72,
    decalScale: 0.16,
    meleeDecalScale: 0.22,
    decalRoughness: 0.18,
    bulletParticleCount: 12,
    meleeParticleCount: 10,
    breakParticleCount: 14,
    placeParticleCount: 4,
    sparkCount: 0,
    particleSpeed: 4.1,
    particleSize: 0.048,
    hasSparks: false,
  },
};

const DIRT_IDS = new Set<number>([
  BLOCK_IDS.HIGH_PLAINS_LOAM,
  BLOCK_IDS.SANDY_SAGE_SOIL,
  BLOCK_IDS.PINE_DUFF,
  BLOCK_IDS.PACKED_RANCH_DIRT,
  BLOCK_IDS.PERMAFROST_LOAM,
  BLOCK_IDS.CHARRED_DUFF,
  BLOCK_IDS.VOLCANIC_ASH,
]);

const SAND_IDS = new Set<number>([
  BLOCK_IDS.RED_DESERT_SAND,
  BLOCK_IDS.CREEK_GRAVEL,
  BLOCK_IDS.ALPINE_SCREE,
  BLOCK_IDS.SHALE_TALUS,
  BLOCK_IDS.ALKALINE_CRUST,
  BLOCK_IDS.SANDBAG_BARRICADE,
]);

const MUD_IDS = new Set<number>([
  BLOCK_IDS.WET_BENTONITE_CLAY,
  BLOCK_IDS.DRY_BENTONITE_CLAY,
  BLOCK_IDS.RIVER_SILT,
  BLOCK_IDS.PEAT_MOSS,
  BLOCK_IDS.COW_PATTY,
]);

const SNOW_IDS = new Set<number>([
  BLOCK_IDS.SNOW_DRIFT,
  BLOCK_IDS.PACKED_SNOW,
]);

const GRASS_IDS = new Set<number>([
  BLOCK_IDS.MEADOW_SOD,
  BLOCK_IDS.BIG_SAGEBRUSH,
  BLOCK_IDS.BRACKEN_FERN,
  BLOCK_IDS.CREEK_SEDGE,
  BLOCK_IDS.PRICKLY_PEAR,
  BLOCK_IDS.BERRY_BUSH_RIPE,
  BLOCK_IDS.BERRY_BUSH_BARE,
  BLOCK_IDS.HUCKLEBERRY_BUSH_RIPE,
  BLOCK_IDS.YARROW,
  BLOCK_IDS.WILD_BERGAMOT,
  BLOCK_IDS.HEARTLEAF_ARNICA,
  BLOCK_IDS.FIREWEED,
  BLOCK_IDS.PURPLE_CONEFLOWER,
  BLOCK_IDS.SILVERY_LUPINE,
  BLOCK_IDS.CANNABIS_CROP,
  BLOCK_IDS.BURNT_CROP,
  BLOCK_IDS.PSILOCYBIN_MUSHROOM,
  BLOCK_IDS.LODGEPOLE_NEEDLES,
  BLOCK_IDS.PONDEROSA_NEEDLES,
  BLOCK_IDS.ENGELMANN_SPRUCE_NEEDLES,
  BLOCK_IDS.DOUGLAS_FIR_NEEDLES,
  BLOCK_IDS.QUAKING_ASPEN_LEAVES,
  BLOCK_IDS.PLAINS_COTTONWOOD_LEAVES,
  BLOCK_IDS.BLUE_SPRUCE_NEEDLES,
]);

const METAL_IDS = new Set<number>([
  BLOCK_IDS.STRUCTURAL_STEEL_BEAM,
  BLOCK_IDS.CORRUGATED_TIN_SHEET,
  BLOCK_IDS.LEAD_SHIELDING_BLOCK,
  BLOCK_IDS.CHAINLINK_FENCE,
  BLOCK_IDS.IRON_DOOR_CLOSED,
  BLOCK_IDS.IRON_DOOR_OPEN,
  BLOCK_IDS.VAULT_STEEL_WALL,
  BLOCK_IDS.VAULT_BLAST_DOOR_CLOSED,
  BLOCK_IDS.VAULT_BLAST_DOOR_OPEN,
  BLOCK_IDS.VAULT_TRAPDOOR_CLOSED,
  BLOCK_IDS.VAULT_TRAPDOOR_OPEN,
  BLOCK_IDS.SILO_GALVANIZED_WALL,
  BLOCK_IDS.TRAILER_SIDING,
  BLOCK_IDS.METAL_LADDER,
  BLOCK_IDS.URANIUM_WASTE_DRUM,
  BLOCK_IDS.EXPLOSIVE_FUEL_BARREL,
  BLOCK_IDS.BARBED_WIRE_TRAP,
  BLOCK_IDS.SPIKE_TRAP,
  BLOCK_IDS.FLUORESCENT_LIGHT_BLOCK,
]);

const CONCRETE_IDS = new Set<number>([
  BLOCK_IDS.POURED_CONCRETE,
  BLOCK_IDS.REINFORCED_CONCRETE,
  BLOCK_IDS.CONCRETE_JERSEY_BARRIER,
  BLOCK_IDS.CONCRETE_STAIRS,
  BLOCK_IDS.CINDERBLOCK_WALL,
  BLOCK_IDS.ASPHALT_HIGHWAY,
  BLOCK_IDS.CRACKED_ASPHALT,
  BLOCK_IDS.TOWN_BRICK_WALL,
  BLOCK_IDS.CRACKED_BRICK_WALL,
  BLOCK_IDS.BRICK_STAIRS,
]);

const WOOD_IDS = new Set<number>([
  BLOCK_IDS.PINE_LUMBER_WALL,
  BLOCK_IDS.PINE_TIMBER_POST,
  BLOCK_IDS.PINE_FLOOR_PLANK,
  BLOCK_IDS.CEDAR_SHINGLE_ROOF,
  BLOCK_IDS.PINE_WINDOW_FRAME,
  BLOCK_IDS.PINE_DOOR_PANEL,
  BLOCK_IDS.PINE_DOOR_OPEN,
  BLOCK_IDS.SPLIT_RAIL_FENCE,
  BLOCK_IDS.MINE_CRIBBING_TIMBER,
  BLOCK_IDS.MILITARY_SUPPLY_CRATE,
  BLOCK_IDS.CARPENTRY_BENCH,
  BLOCK_IDS.RELOADING_BENCH,
  BLOCK_IDS.COOKING_HERBAL_BENCH,
  BLOCK_IDS.BARN_WOOD_WALL,
  BLOCK_IDS.BOARDED_WINDOW,
  BLOCK_IDS.STORE_COUNTER,
  BLOCK_IDS.TORCH_POST,
  BLOCK_IDS.WOOD_LADDER,
  BLOCK_IDS.WOOD_TRAPDOOR_CLOSED,
  BLOCK_IDS.WOOD_TRAPDOOR_OPEN,
  BLOCK_IDS.PINE_STAIRS,
  BLOCK_IDS.WEATHERED_SHIPLAP,
  BLOCK_IDS.BOOKSHELF_CABINET,
  BLOCK_IDS.FALLEN_BRANCH_NODE,
  BLOCK_IDS.WHITE_PICKET_FENCE,
  BLOCK_IDS.CEDAR_ROOF_STAIRS,
  BLOCK_IDS.TREE_SIDE_BRANCH,
  BLOCK_IDS.SILVER_BIRCH_LOG,
  BLOCK_IDS.RED_CEDAR_LOG,
]);

export function classifyBlockMaterial(blockId: number | undefined): ImpactMaterialKind {
  if (!blockId || blockId === BLOCK_IDS.AIR) return 'stone';

  const tr = getBlockTrait(blockId);
  if (tr?.isGlass) return 'glass';
  if (METAL_IDS.has(blockId)) return 'metal';
  if (SNOW_IDS.has(blockId)) return 'snow';
  if (MUD_IDS.has(blockId)) return 'mud';
  if (SAND_IDS.has(blockId)) return 'sand';
  if (DIRT_IDS.has(blockId)) return 'dirt';
  if (GRASS_IDS.has(blockId) || tr?.isFoliage || tr?.isTreeLeaf || tr?.isCrop) return 'grass';
  if (WOOD_IDS.has(blockId) || tr?.isTreeLog) return 'wood';
  if (CONCRETE_IDS.has(blockId)) return 'concrete';

  // Fallback inspection by catalog name for extended architectural/homestead blocks (170..215+)
  const cat = getBlockCatalogItem(blockId);
  if (cat) {
    const nm = cat.name.toLowerCase();
    if (nm.includes('glass') || nm.includes('pane') || nm.includes('mirror')) return 'glass';
    if (nm.includes('steel') || nm.includes('iron') || nm.includes('tin') || nm.includes('metal') || nm.includes('copper') || nm.includes('bronze') || nm.includes('vault') || nm.includes('aluminum') || nm.includes('corrugated') || nm.includes('drum')) {
      return 'metal';
    }
    if (nm.includes('snow') || nm.includes('ice') || nm.includes('frost')) return 'snow';
    if (nm.includes('mud') || nm.includes('clay') || nm.includes('silt') || nm.includes('peat')) return 'mud';
    if (nm.includes('sand') || nm.includes('gravel') || nm.includes('scree') || nm.includes('talus')) return 'sand';
    if (nm.includes('dirt') || nm.includes('soil') || nm.includes('loam') || nm.includes('duff') || nm.includes('ash')) return 'dirt';
    if (nm.includes('sod') || nm.includes('grass') || nm.includes('moss') || nm.includes('leaf') || nm.includes('needles') || nm.includes('bush') || nm.includes('fern')) return 'grass';
    if (nm.includes('wood') || nm.includes('pine') || nm.includes('cedar') || nm.includes('birch') || nm.includes('log') || nm.includes('plank') || nm.includes('timber') || nm.includes('shingle') || nm.includes('barn') || nm.includes('fence') || nm.includes('gate') || nm.includes('crate') || nm.includes('clapboard') || nm.includes('beam')) {
      return 'wood';
    }
    if (nm.includes('concrete') || nm.includes('cement') || nm.includes('asphalt') || nm.includes('brick') || nm.includes('cinder') || nm.includes('plaster') || nm.includes('stucco') || nm.includes('curb')) {
      return 'concrete';
    }
  }

  return 'stone';
}

export interface NearMissResult {
  nearMiss: boolean;
  closestDistM: number;
  closestX: number;
  closestY: number;
  closestZ: number;
}

/**
 * Tests whether a bullet segment (from -> to) whipped close past the listener's head.
 */
export function detectBulletNearMiss(
  fromX: number,
  fromY: number,
  fromZ: number,
  toX: number,
  toY: number,
  toZ: number,
  listenerX: number,
  listenerY: number,
  listenerZ: number,
  maxRadiusM = 3.4,
): NearMissResult {
  const vx = toX - fromX;
  const vy = toY - fromY;
  const vz = toZ - fromZ;
  const lenSq = vx * vx + vy * vy + vz * vz;
  if (lenSq < 0.04) {
    return { nearMiss: false, closestDistM: Infinity, closestX: fromX, closestY: fromY, closestZ: fromZ };
  }
  const wx = listenerX - fromX;
  const wy = listenerY - fromY;
  const wz = listenerZ - fromZ;
  const t = Math.max(0, Math.min(1, (wx * vx + wy * vy + wz * vz) / lenSq));
  // Ignore shots that barely left the shooter's muzzle right in front of them
  const closestX = fromX + vx * t;
  const closestY = fromY + vy * t;
  const closestZ = fromZ + vz * t;
  const distM = Math.hypot(closestX - listenerX, closestY - listenerY, closestZ - listenerZ);
  return {
    nearMiss: t > 0.08 && distM <= maxRadiusM,
    closestDistM: distM,
    closestX,
    closestY,
    closestZ,
  };
}

/**
 * Returns horizontal relative bearing in degrees (-180..180) matching both Three.js stereo pan
 * and CSS/SVG clockwise rotation: 0 = straight ahead, +90 = right, -90 = left, ±180 = behind.
 */
export function computeRelativeBearingDeg(
  srcX: number,
  srcZ: number,
  playerX: number,
  playerZ: number,
  playerYaw: number,
): number {
  const dx = srcX - playerX;
  const dz = srcZ - playerZ;
  const fwdX = -Math.sin(playerYaw);
  const fwdZ = -Math.cos(playerYaw);
  const rightX = Math.cos(playerYaw);
  const rightZ = -Math.sin(playerYaw);
  const dotFwd = dx * fwdX + dz * fwdZ;
  const dotRight = dx * rightX + dz * rightZ;
  return (Math.atan2(dotRight, dotFwd) * 180) / Math.PI;
}
