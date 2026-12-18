/**
 * Dynamic Furniture, Lootable Containers & Modular Building Prefab Helpers
 *
 * Powers EFT-style searchable containers (luggage, ambulance med cabinets, grocery shelves,
 * gun shop cases, dressers, supply crates, footlockers, rad barrels, vault lockers) and
 * decorative survival furniture (beds, tables) across houses, sheds, trailers, suburbs, and towns.
 */

import { BLOCK_IDS } from './catalog';
import { HalfVoxelWorld, VOXEL_SIZE } from './voxelWorld';

export type ContainerKind =
  | 'luggage'
  | 'ambulance_med'
  | 'grocery_shelf'
  | 'gun_case'
  | 'dresser'
  | 'crate'
  | 'footlocker'
  | 'rad_barrel'
  | 'vault_locker'
  | 'bed'
  | 'couch'
  | 'coffee_table'
  | 'table';

export interface WorldContainer {
  id: string;
  kind: ContainerKind;
  label: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  searchable: boolean;
  lootTier: 'crash' | 'civilian' | 'medical' | 'grocery' | 'gunshop' | 'military' | 'vault' | 'nuclear';
  opened: boolean;
  /** Populated lazily by inventory/worldLoot when first opened or inspected */
  slots: Array<import('./inventory').InventorySlotItem | null> | null;
}

export interface WorldPropPlacement {
  id: string;
  kind:
    | 'crashed_plane'
    | 'skeleton'
    | 'broken_pickup'
    | 'broken_sedan'
    | 'broken_ambulance'
    | 'street_sign'
    | 'street_lamp';
  x: number;
  y: number;
  z: number;
  yaw: number;
  label?: string;
}

export interface PrefabCallbacks {
  registerContainer: (c: WorldContainer) => void;
  registerProp: (p: WorldPropPlacement) => void;
}

let containerSeq = 1;
let propSeq = 1;

export function resetPrefabIds(): void {
  containerSeq = 1;
  propSeq = 1;
}

export function makeContainer(
  kind: ContainerKind,
  label: string,
  x: number,
  y: number,
  z: number,
  yaw: number,
  lootTier: WorldContainer['lootTier'],
  searchable = true,
): WorldContainer {
  return {
    id: `cnt_${containerSeq++}_${Math.round(x)}_${Math.round(z)}`,
    kind,
    label,
    x,
    y,
    z,
    yaw,
    searchable,
    lootTier,
    opened: false,
    slots: null,
  };
}

export function makeProp(
  kind: WorldPropPlacement['kind'],
  x: number,
  y: number,
  z: number,
  yaw: number,
  label?: string,
): WorldPropPlacement {
  return {
    id: `prop_${propSeq++}_${Math.round(x)}_${Math.round(z)}`,
    kind,
    x,
    y,
    z,
    yaw,
    label,
  };
}

/**
 * Stamps a grounded modular wooden shed (optionally hiding a Doomsday Vault Trapdoor!)
 */
export function stampBackyardShed(
  world: HalfVoxelWorld,
  x0: number,
  z0: number,
  floorY: number,
  callbacks: PrefabCallbacks,
  hideVaultHatch = false,
): { hatchVx: number; hatchVz: number } {
  const x1 = x0 + 6;
  const z1 = z0 + 6;
  for (let x = x0; x <= x1; x++) {
    for (let z = z0; z <= z1; z++) {
      world.setBlock(x, floorY - 1, z, BLOCK_IDS.PINE_FLOOR_PLANK, false);
      for (let y = 0; y <= 6; y++) {
        world.setBlock(x, floorY + y, z, BLOCK_IDS.AIR, false);
      }
    }
  }
  for (let y = 0; y <= 4; y++) {
    for (let x = x0; x <= x1; x++) {
      for (let z = z0; z <= z1; z++) {
        const onWall = x === x0 || x === x1 || z === z0 || z === z1;
        if (!onWall) continue;
        const isDoor = z === z1 && (x === x0 + 3 || x === x0 + 4) && y <= 3;
        if (isDoor) {
          world.setBlock(x, floorY + y, z, BLOCK_IDS.PINE_DOOR_PANEL, false);
          continue;
        }
        const isCorner = (x === x0 || x === x1) && (z === z0 || z === z1);
        world.setBlock(
          x,
          floorY + y,
          z,
          isCorner ? BLOCK_IDS.PINE_TIMBER_POST : BLOCK_IDS.WEATHERED_SHIPLAP,
          false,
        );
      }
    }
  }
  // Slanted pitched roof using directional cedar/slate roof stairs
  for (let x = x0 - 1; x <= x1 + 1; x++) {
    for (let z = z0 - 1; z <= z1 + 1; z++) {
      if (z <= z0 + 2) {
        world.setBlock(x, floorY + 5, z, BLOCK_IDS.CEDAR_ROOF_STAIRS, false);
        world.setBlockFacing(x, floorY + 5, z, 1);
      } else if (z >= z0 + 4) {
        world.setBlock(x, floorY + 5, z, BLOCK_IDS.CEDAR_ROOF_STAIRS, false);
        world.setBlockFacing(x, floorY + 5, z, 0);
      } else {
        world.setBlock(x, floorY + 5, z, BLOCK_IDS.CEDAR_SHINGLE_ROOF, false);
        world.setBlock(x, floorY + 6, z, BLOCK_IDS.CEDAR_SHINGLE_ROOF, false);
      }
    }
  }
  // Front wooden stair step facing inward toward the shed door (-Z)
  world.setBlock(x0 + 3, floorY - 1, z1 + 1, BLOCK_IDS.PINE_STAIRS, false);
  world.setBlockFacing(x0 + 3, floorY - 1, z1 + 1, 0);
  world.setBlock(x0 + 4, floorY - 1, z1 + 1, BLOCK_IDS.PINE_STAIRS, false);
  world.setBlockFacing(x0 + 4, floorY - 1, z1 + 1, 0);

  if (hideVaultHatch) {
    world.setBlock(x0 + 3, floorY - 1, z0 + 2, BLOCK_IDS.VAULT_TRAPDOOR_CLOSED, false);
  }
  // Tool crate flush along back wall
  callbacks.registerContainer(
    makeContainer(
      'crate',
      'Shed Tool Crate',
      (x0 + 1.45) * VOXEL_SIZE,
      floorY * VOXEL_SIZE,
      (z0 + 1.45) * VOXEL_SIZE,
      0.08,
      hideVaultHatch ? 'military' : 'civilian',
    ),
  );
  return { hatchVx: x0 + 3, hatchVz: z0 + 2 };
}

/**
 * Stamps a furnished Frontier Suburb House with shiplap/brick walls, boarded windows,
 * slate roof, front stairs, bed, dresser, and supply crate!
 */
export function stampSuburbHouse(
  world: HalfVoxelWorld,
  x0: number,
  z0: number,
  floorY: number,
  variant: number,
  callbacks: PrefabCallbacks,
): void {
  const x1 = x0 + 12;
  const z1 = z0 + 10;
  const wallBlock =
    variant % 3 === 0
      ? BLOCK_IDS.WEATHERED_SHIPLAP
      : variant % 3 === 1
        ? BLOCK_IDS.CRACKED_BRICK_WALL
        : BLOCK_IDS.PINE_LUMBER_WALL;
  const roofBlock = variant % 2 === 0 ? BLOCK_IDS.SLATE_ROOF_TILE : BLOCK_IDS.CEDAR_SHINGLE_ROOF;

  for (let x = x0; x <= x1; x++) {
    for (let z = z0; z <= z1; z++) {
      world.setBlock(x, floorY - 1, z, BLOCK_IDS.PINE_FLOOR_PLANK, false);
      for (let y = 0; y <= 10; y++) {
        world.setBlock(x, floorY + y, z, BLOCK_IDS.AIR, false);
      }
    }
  }

  const doorX = x0 + 5;
  for (let y = 0; y <= 5; y++) {
    for (let x = x0; x <= x1; x++) {
      for (let z = z0; z <= z1; z++) {
        const onWall = x === x0 || x === x1 || z === z0 || z === z1;
        if (!onWall) continue;
        const isDoor = z === z1 && (x === doorX || x === doorX + 1) && y <= 3;
        if (isDoor) {
          world.setBlock(x, floorY + y, z, BLOCK_IDS.PINE_DOOR_PANEL, false);
          continue;
        }
        const isWin =
          y >= 2 &&
          y <= 3 &&
          ((z === z1 && (x === x0 + 2 || x === x0 + 3 || x === x1 - 3 || x === x1 - 2)) ||
            ((x === x0 || x === x1) && (z === z0 + 4 || z === z0 + 5)));
        if (isWin) {
          // Board up roughly half the windows for authentic abandoned DayZ / frontier survival feel!
          const boarded = (x + z + variant) % 2 === 0;
          world.setBlock(x, floorY + y, z, boarded ? BLOCK_IDS.BOARDED_WINDOW : BLOCK_IDS.GLASS_CLEAR, false);
        } else if ((x === x0 || x === x1) && (z === z0 || z === z1)) {
          world.setBlock(x, floorY + y, z, BLOCK_IDS.PINE_TIMBER_POST, false);
        } else {
          world.setBlock(x, floorY + y, z, wallBlock, false);
        }
      }
    }
  }

  // Interior partition wall dividing living room and bedroom
  for (let y = 0; y <= 4; y++) {
    for (let z = z0 + 1; z <= z1 - 3; z++) {
      world.setBlock(x0 + 6, floorY + y, z, BLOCK_IDS.PINE_LUMBER_WALL, false);
    }
  }

  const roofStair = variant % 2 === 0 ? BLOCK_IDS.SLATE_ROOF_STAIRS : BLOCK_IDS.CEDAR_ROOF_STAIRS;
  const ridgeZ = Math.floor((z0 + z1) * 0.5);

  // Slanted stair gable roof with explicit facing toward ridge
  for (let ry = 0; ry < 4; ry++) {
    const zMin = z0 - 1 + ry;
    const zMax = z1 + 1 - ry;
    if (zMin > zMax) break;
    for (let x = x0 - 1; x <= x1 + 1; x++) {
      for (let z = zMin; z <= zMax; z++) {
        if (z < ridgeZ && ry < 3) {
          world.setBlock(x, floorY + 6 + ry, z, roofStair, false);
          world.setBlockFacing(x, floorY + 6 + ry, z, 1); // rises +Z toward ridge
        } else if (z > ridgeZ && ry < 3) {
          world.setBlock(x, floorY + 6 + ry, z, roofStair, false);
          world.setBlockFacing(x, floorY + 6 + ry, z, 0); // rises -Z toward ridge
        } else {
          world.setBlock(x, floorY + 6 + ry, z, roofBlock, false);
        }
      }
    }
  }

  // Front porch steps oriented cleanly toward doorway (-Z)
  world.setBlock(doorX, floorY - 1, z1 + 1, BLOCK_IDS.PINE_STAIRS, false);
  world.setBlockFacing(doorX, floorY - 1, z1 + 1, 0);
  world.setBlock(doorX + 1, floorY - 1, z1 + 1, BLOCK_IDS.PINE_STAIRS, false);
  world.setBlockFacing(doorX + 1, floorY - 1, z1 + 1, 0);

  // Bookshelf flush along the back interior wall
  world.setBlock(x0 + 1, floorY, z0 + 1, BLOCK_IDS.BOOKSHELF_CABINET, false);

  // White picket fence perimeter along front yard with porch gate opening
  for (let fx = x0 - 3; fx <= x1 + 3; fx++) {
    if (Math.abs(fx - doorX) <= 1) continue;
    world.setBlock(fx, floorY, z1 + 4, BLOCK_IDS.WHITE_PICKET_FENCE, false);
  }
  for (let fz = z0 - 2; fz <= z1 + 4; fz++) {
    world.setBlock(x0 - 3, floorY, fz, BLOCK_IDS.WHITE_PICKET_FENCE, false);
    world.setBlock(x1 + 3, floorY, fz, BLOCK_IDS.WHITE_PICKET_FENCE, false);
  }

  // Wall-flush bedroom & pantry furniture + central living room couch & coffee table
  callbacks.registerContainer(
    makeContainer(
      'bed',
      'Dusty Cot Bed',
      (x1 - 1.65) * VOXEL_SIZE,
      floorY * VOXEL_SIZE,
      (z0 + 2.15) * VOXEL_SIZE,
      0,
      'civilian',
      false,
    ),
  );
  callbacks.registerContainer(
    makeContainer(
      'dresser',
      'Bedroom Dresser',
      (x1 - 0.52) * VOXEL_SIZE,
      floorY * VOXEL_SIZE,
      (z1 - 1.45) * VOXEL_SIZE,
      -Math.PI * 0.5,
      'civilian',
    ),
  );
  callbacks.registerContainer(
    makeContainer(
      'crate',
      'Pantry Supply Box',
      (x0 + 1.35) * VOXEL_SIZE,
      floorY * VOXEL_SIZE,
      (z0 + 2.55) * VOXEL_SIZE,
      0,
      'grocery',
    ),
  );
  callbacks.registerContainer(
    makeContainer(
      'couch',
      'Faded Living Room Sofa',
      (x0 + 3.4) * VOXEL_SIZE,
      floorY * VOXEL_SIZE,
      (z0 + 4.4) * VOXEL_SIZE,
      0,
      'civilian',
      false,
    ),
  );
  callbacks.registerContainer(
    makeContainer(
      'coffee_table',
      'Oak Coffee Table',
      (x0 + 3.4) * VOXEL_SIZE,
      floorY * VOXEL_SIZE,
      (z0 + 6.1) * VOXEL_SIZE,
      0,
      'civilian',
      false,
    ),
  );
}
