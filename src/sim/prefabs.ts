/**
 * Dynamic Furniture, Lootable Containers & Modular Building Prefab Helpers
 *
 * Powers EFT-style searchable containers (luggage, ambulance med cabinets, grocery shelves,
 * gun shop cases, dressers, supply crates, footlockers, rad barrels, vault lockers) and
 * decorative survival furniture (beds, tables) across houses, sheds, trailers, suburbs, and towns.
 */

import { BLOCK_IDS } from './catalog';
import { HalfVoxelWorld, SolidColliderBox, VOXEL_SIZE } from './voxelWorld';
import { getVehicleBoxParts } from './vehicleGeometry';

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
  | 'bedroll'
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
  lootTier:
    | 'crash'
    | 'civilian'
    | 'medical'
    | 'grocery'
    | 'gunshop'
    | 'military'
    | 'vault'
    | 'nuclear'
    | 'car_pickup'
    | 'car_sedan'
    | 'car_ambulance';
  opened: boolean;
  /** Populated lazily by inventory/worldLoot when first opened or inspected */
  slots: Array<import('./inventory').InventorySlotItem | null> | null;
}

export interface WorldPropPlacement {
  id: string;
  kind:
    | 'crashed_plane'
    | 'skeleton'
    | 'canvas_tent'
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
  meta?: string;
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
  meta?: string,
): WorldPropPlacement {
  return {
    id: `prop_${propSeq++}_${Math.round(x)}_${Math.round(z)}`,
    kind,
    x,
    y,
    z,
    yaw,
    label,
    meta,
  };
}

/**
 * Guarantees a completely unobstructed walkout approach corridor in front of any doorway:
 * carves headroom (6 half-voxels tall) and steps ground level smoothly outward so terrain
 * or water NEVER blocks a building door.
 */
export function clearDoorApproach(
  world: HalfVoxelWorld,
  doorVx: number,
  floorY: number,
  doorVz: number,
  outDx: number,
  outDz: number,
  halfWidth = 2,
  depth = 6,
  groundBlock: number = BLOCK_IDS.PACKED_RANCH_DIRT,
): void {
  const perpX = outDz !== 0 ? 1 : 0;
  const perpZ = outDx !== 0 ? 1 : 0;
  for (let d = 1; d <= depth; d++) {
    const cx = doorVx + outDx * d;
    const cz = doorVz + outDz * d;
    // Gentle step-down ramp after the 2-voxel landing
    const targetGroundY = d <= 2 ? floorY - 1 : Math.max(2, floorY - 1 - Math.floor((d - 2) / 2));
    for (let w = -halfWidth; w <= halfWidth; w++) {
      const vx = cx + perpX * w;
      const vz = cz + perpZ * w;
      // Preserve any stairs/porch planks already placed right at the doorway threshold (d <= 3)
      const curFloor = world.getBlock(vx, floorY - 1, vz);
      const isPorchOrStair =
        curFloor === BLOCK_IDS.PINE_FLOOR_PLANK ||
        curFloor === BLOCK_IDS.PINE_STAIRS ||
        curFloor === BLOCK_IDS.BRICK_STAIRS ||
        curFloor === BLOCK_IDS.CONCRETE_STAIRS ||
        curFloor === BLOCK_IDS.COBBLESTONE_STAIRS;
      if (!isPorchOrStair) {
        // Fill solid ground underneath if terrain drops off sharply outside the door
        for (let y = Math.max(2, targetGroundY - 3); y <= targetGroundY; y++) {
          const b = world.getBlock(vx, y, vz);
          if (b === BLOCK_IDS.AIR || b === BLOCK_IDS.SNOWMELT_WATER) {
            world.setBlock(vx, y, vz, y === targetGroundY ? groundBlock : BLOCK_IDS.DRY_BENTONITE_CLAY, false);
          }
        }
        // Carve obstructing hillside/dirt/foliage above the approach path
        for (let y = targetGroundY + 1; y <= floorY + 5; y++) {
          const b = world.getBlock(vx, y, vz);
          if (b !== BLOCK_IDS.AIR && b !== BLOCK_IDS.PINE_STAIRS && b !== BLOCK_IDS.BRICK_STAIRS && b !== BLOCK_IDS.CONCRETE_STAIRS) {
            world.setBlock(vx, y, vz, BLOCK_IDS.AIR, false);
          }
        }
      } else {
        // Always clear headroom above porch/stairs so door swing & player head never hit terrain
        for (let y = floorY; y <= floorY + 5; y++) {
          const b = world.getBlock(vx, y, vz);
          if (b !== BLOCK_IDS.AIR && b !== BLOCK_IDS.PINE_DOOR_PANEL && b !== BLOCK_IDS.IRON_DOOR_CLOSED) {
            world.setBlock(vx, y, vz, BLOCK_IDS.AIR, false);
          }
        }
      }
    }
  }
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
  groundBlock: number = BLOCK_IDS.PACKED_RANCH_DIRT,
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
  // Solid pitched gable roof decking with slanted roof stairs on outer eaves only
  for (let x = x0 - 1; x <= x1 + 1; x++) {
    for (let z = z0 - 1; z <= z1 + 1; z++) {
      if (z === z0 - 1) {
        world.setBlock(x, floorY + 5, z, BLOCK_IDS.CEDAR_ROOF_STAIRS, false);
        world.setBlockFacing(x, floorY + 5, z, 1);
      } else if (z === z1 + 1) {
        world.setBlock(x, floorY + 5, z, BLOCK_IDS.CEDAR_ROOF_STAIRS, false);
        world.setBlockFacing(x, floorY + 5, z, 0);
      } else if (z <= z0 + 1 || z >= z1 - 1) {
        world.setBlock(x, floorY + 5, z, BLOCK_IDS.CEDAR_SHINGLE_ROOF, false);
      } else {
        world.setBlock(x, floorY + 5, z, BLOCK_IDS.CEDAR_SHINGLE_ROOF, false);
        world.setBlock(x, floorY + 6, z, BLOCK_IDS.CEDAR_SHINGLE_ROOF, false);
      }
    }
  }
  // Flat doorway landing at floorY - 1 before stepping down
  for (let lx = x0 + 2; lx <= x0 + 5; lx++) {
    world.setBlock(lx, floorY - 1, z1 + 1, BLOCK_IDS.PINE_FLOOR_PLANK, false);
    world.setBlock(lx, floorY - 1, z1 + 2, BLOCK_IDS.PINE_STAIRS, false);
    world.setBlockFacing(lx, floorY - 1, z1 + 2, 0);
  }
  clearDoorApproach(world, x0 + 3, floorY, z1, 0, 1, 2, 5, groundBlock);

  // Upgrade vault trapdoor opening to a spacious 2x2 (1m x 1m) hatch so player climbs easily!
  const hatchVx = x0 + 2;
  const hatchVz = z0 + 2;
  if (hideVaultHatch) {
    for (let dx = 0; dx <= 1; dx++) {
      for (let dz = 0; dz <= 1; dz++) {
        world.setBlock(hatchVx + dx, floorY - 1, hatchVz + dz, BLOCK_IDS.VAULT_TRAPDOOR_CLOSED, false);
      }
    }
  }
  // Tool crate flush along back wall, well clear of the 2x2 hatch
  callbacks.registerContainer(
    makeContainer(
      'crate',
      'Shed Tool Crate',
      (x1 - 1.35) * VOXEL_SIZE,
      floorY * VOXEL_SIZE,
      (z0 + 1.45) * VOXEL_SIZE,
      0.08,
      hideVaultHatch ? 'military' : 'civilian',
    ),
  );
  return { hatchVx, hatchVz };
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
  groundBlock: number = BLOCK_IDS.HIGH_PLAINS_LOAM,
): void {
  const x1 = x0 + 12;
  const z1 = z0 + 10;
  const sidingPalette = [
    BLOCK_IDS.HOUSE_SIDING_SAGE,
    BLOCK_IDS.HOUSE_SIDING_SLATE,
    BLOCK_IDS.HOUSE_SIDING_CREAM,
    BLOCK_IDS.HOUSE_SIDING_BARN_RED,
    BLOCK_IDS.HOUSE_SIDING_SAND,
    BLOCK_IDS.HOUSE_SIDING_CHARCOAL,
    BLOCK_IDS.WEATHERED_SHIPLAP,
    BLOCK_IDS.CRACKED_BRICK_WALL,
  ];
  const colorHash = ((Math.floor(x0) * 19 + Math.floor(z0) * 37 + variant * 13) >>> 0) % sidingPalette.length;
  const wallBlock = sidingPalette[colorHash];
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
  // Interior ceiling lights (turn ON at night via engine night-lighting pass)
  world.setBlock(x0 + 3, floorY + 5, z0 + 5, BLOCK_IDS.FLUORESCENT_LIGHT_BLOCK, false);
  world.setBlock(x1 - 3, floorY + 5, z0 + 5, BLOCK_IDS.FLUORESCENT_LIGHT_BLOCK, false);

  const roofStair = variant % 2 === 0 ? BLOCK_IDS.SLATE_ROOF_STAIRS : BLOCK_IDS.CEDAR_ROOF_STAIRS;
  const ridgeZ = Math.floor((z0 + z1) * 0.5);

  // Solid pitched gable roof decking with slanted roof stairs strictly along outer eaves
  for (let ry = 0; ry < 4; ry++) {
    const zMin = z0 - 1 + ry;
    const zMax = z1 + 1 - ry;
    if (zMin > zMax) break;
    for (let x = x0 - 1; x <= x1 + 1; x++) {
      for (let z = zMin; z <= zMax; z++) {
        const isEaveNorth = z === zMin && ry < 3;
        const isEaveSouth = z === zMax && ry < 3;
        if (isEaveNorth && z < ridgeZ) {
          world.setBlock(x, floorY + 6 + ry, z, roofStair, false);
          world.setBlockFacing(x, floorY + 6 + ry, z, 1); // rises +Z toward ridge
        } else if (isEaveSouth && z > ridgeZ) {
          world.setBlock(x, floorY + 6 + ry, z, roofStair, false);
          world.setBlockFacing(x, floorY + 6 + ry, z, 0); // rises -Z toward ridge
        } else {
          world.setBlock(x, floorY + 6 + ry, z, roofBlock, false);
        }
      }
    }
  }

  // Flat 2-voxel porch landing flush with floor before exterior steps so player never hits top of door frame!
  for (let lx = doorX - 1; lx <= doorX + 2; lx++) {
    world.setBlock(lx, floorY - 1, z1 + 1, BLOCK_IDS.PINE_FLOOR_PLANK, false);
    world.setBlock(lx, floorY - 1, z1 + 2, BLOCK_IDS.PINE_FLOOR_PLANK, false);
    for (let hy = 0; hy <= 5; hy++) {
      world.setBlock(lx, floorY + hy, z1 + 1, BLOCK_IDS.AIR, false);
      world.setBlock(lx, floorY + hy, z1 + 2, BLOCK_IDS.AIR, false);
    }
  }
  world.setBlock(doorX, floorY - 1, z1 + 3, BLOCK_IDS.PINE_STAIRS, false);
  world.setBlockFacing(doorX, floorY - 1, z1 + 3, 0);
  world.setBlock(doorX + 1, floorY - 1, z1 + 3, BLOCK_IDS.PINE_STAIRS, false);
  world.setBlockFacing(doorX + 1, floorY - 1, z1 + 3, 0);
  clearDoorApproach(world, doorX, floorY, z1, 0, 1, 2, 6, groundBlock);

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

  // Deterministic dynamic interior furniture layouts (3 distinct arrangements per house seed)
  const layoutIdx = ((Math.floor(x0) * 17 + Math.floor(z0) * 31 + variant * 7) >>> 0) % 3;
  if (layoutIdx === 0) {
    callbacks.registerContainer(
      makeContainer('bed', 'Dusty Cot Bed', (x1 - 1.65) * VOXEL_SIZE, floorY * VOXEL_SIZE, (z0 + 2.15) * VOXEL_SIZE, 0, 'civilian', false),
    );
    callbacks.registerContainer(
      makeContainer('dresser', 'Bedroom Dresser', (x1 - 0.52) * VOXEL_SIZE, floorY * VOXEL_SIZE, (z1 - 1.45) * VOXEL_SIZE, -Math.PI * 0.5, 'civilian'),
    );
    callbacks.registerContainer(
      makeContainer('crate', 'Pantry Supply Box', (x0 + 1.35) * VOXEL_SIZE, floorY * VOXEL_SIZE, (z0 + 2.55) * VOXEL_SIZE, 0, 'grocery'),
    );
    callbacks.registerContainer(
      makeContainer('couch', 'Faded Living Room Sofa', (x0 + 3.4) * VOXEL_SIZE, floorY * VOXEL_SIZE, (z0 + 4.4) * VOXEL_SIZE, 0, 'civilian', false),
    );
    callbacks.registerContainer(
      makeContainer('coffee_table', 'Oak Coffee Table', (x0 + 3.4) * VOXEL_SIZE, floorY * VOXEL_SIZE, (z0 + 6.1) * VOXEL_SIZE, 0, 'civilian', false),
    );
  } else if (layoutIdx === 1) {
    callbacks.registerContainer(
      makeContainer('bed', 'Quilted Twin Bed', (x1 - 2.35) * VOXEL_SIZE, floorY * VOXEL_SIZE, (z1 - 2.0) * VOXEL_SIZE, Math.PI * 0.5, 'civilian', false),
    );
    callbacks.registerContainer(
      makeContainer('dresser', 'Pine Bedroom Dresser', (x1 - 2.0) * VOXEL_SIZE, floorY * VOXEL_SIZE, (z0 + 1.15) * VOXEL_SIZE, 0, 'civilian'),
    );
    callbacks.registerContainer(
      makeContainer('footlocker', 'Hallway Storage Chest', (x0 + 8.1) * VOXEL_SIZE, floorY * VOXEL_SIZE, (z0 + 1.55) * VOXEL_SIZE, 0, 'civilian'),
    );
    callbacks.registerContainer(
      makeContainer('couch', 'Worn Plaid Sofa', (x0 + 1.55) * VOXEL_SIZE, floorY * VOXEL_SIZE, (z0 + 5.8) * VOXEL_SIZE, Math.PI * 0.5, 'civilian', false),
    );
    callbacks.registerContainer(
      makeContainer('coffee_table', 'Painted Side Table', (x0 + 3.2) * VOXEL_SIZE, floorY * VOXEL_SIZE, (z0 + 5.8) * VOXEL_SIZE, Math.PI * 0.5, 'civilian', false),
    );
    callbacks.registerContainer(
      makeContainer('crate', 'Kitchen Ration Crate', (x0 + 2.2) * VOXEL_SIZE, floorY * VOXEL_SIZE, (z0 + 2.0) * VOXEL_SIZE, 0.2, 'grocery'),
    );
  } else {
    callbacks.registerContainer(
      makeContainer('bedroll', 'Abandoned Floor Bedroll', (x1 - 2.2) * VOXEL_SIZE, floorY * VOXEL_SIZE, (z0 + 3.2) * VOXEL_SIZE, 0.12, 'civilian', false),
    );
    callbacks.registerContainer(
      makeContainer('dresser', 'Scratched Oak Dresser', (x1 - 1.35) * VOXEL_SIZE, floorY * VOXEL_SIZE, (z1 - 1.25) * VOXEL_SIZE, Math.PI, 'civilian'),
    );
    callbacks.registerContainer(
      makeContainer('crate', 'Cellar Surplus Box', (x1 - 3.6) * VOXEL_SIZE, floorY * VOXEL_SIZE, (z0 + 1.55) * VOXEL_SIZE, 0.05, 'civilian'),
    );
    callbacks.registerContainer(
      makeContainer('couch', 'Leather Corner Sofa', (x0 + 3.0) * VOXEL_SIZE, floorY * VOXEL_SIZE, (z0 + 2.4) * VOXEL_SIZE, 0, 'civilian', false),
    );
    callbacks.registerContainer(
      makeContainer('table', 'Dining Table', (x0 + 3.2) * VOXEL_SIZE, floorY * VOXEL_SIZE, (z0 + 6.5) * VOXEL_SIZE, 0, 'civilian', false),
    );
    callbacks.registerContainer(
      makeContainer('crate', 'Pantry Canned Goods', (x0 + 1.2) * VOXEL_SIZE, floorY * VOXEL_SIZE, (z1 - 1.45) * VOXEL_SIZE, 0, 'grocery'),
    );
  }
}

/**
 * Generates rotated world-space AABB collision hulls matching propsRenderer & furnitureRenderer:
 * - Multi-part HL-482 crashed plane (forward fuselage, engine nose, left/right wings, detached wingtip, rear fuselage, tail fin)
 * - Solid vehicles (pickups, sedans, ambulances)
 * - Solid climbable/walkable furniture & crates (jump onto, stand on, and walk across their tops without clipping!)
 */
export function buildPropAndContainerColliders(
  props: readonly WorldPropPlacement[],
  containers: readonly WorldContainer[],
): SolidColliderBox[] {
  const boxes: SolidColliderBox[] = [];

  const pushRotatedBox = (
    px: number,
    py: number,
    pz: number,
    yaw: number,
    lx: number,
    ly: number,
    lz: number,
    w: number,
    h: number,
    d: number,
  ) => {
    const c = Math.cos(yaw);
    const s = Math.sin(yaw);
    const wx = px + lx * c + lz * s;
    const wz = pz - lx * s + lz * c;
    const hx = (Math.abs(w * c) + Math.abs(d * s)) * 0.5;
    const hz = (Math.abs(w * s) + Math.abs(d * c)) * 0.5;
    boxes.push({
      minX: wx - hx,
      maxX: wx + hx,
      minY: py + ly - h * 0.5,
      maxY: py + ly + h * 0.5,
      minZ: wz - hz,
      maxZ: wz + hz,
    });
  };

  for (const p of props) {
    if (p.kind === 'crashed_plane') {
      // Forward fuselage cabin + engine nose
      pushRotatedBox(p.x, p.y, p.z, p.yaw, 0.60, 0.72, 0.04, 2.65, 1.38, 1.52);
      pushRotatedBox(p.x, p.y, p.z, p.yaw, 2.15, 0.78, 0.04, 0.90, 1.05, 1.16);
      // Left swept wing & right tilted wing
      pushRotatedBox(p.x, p.y, p.z, p.yaw, 0.50, 1.36, -2.51, 1.56, 0.34, 4.45);
      pushRotatedBox(p.x, p.y, p.z, p.yaw, 0.40, 0.76, 1.89, 1.52, 0.34, 2.65);
      // Detached outer right wingtip lying in grass
      pushRotatedBox(p.x, p.y, p.z, p.yaw, 0.25, 0.18, 4.10, 1.34, 0.26, 1.72);
      // Severed rear fuselage & tall tail stabilizer
      pushRotatedBox(p.x, p.y, p.z, p.yaw, -2.35, 0.68, -0.28, 2.40, 1.12, 1.34);
      pushRotatedBox(p.x, p.y, p.z, p.yaw, -3.12, 1.66, -0.28, 1.12, 1.48, 0.34);
      pushRotatedBox(p.x, p.y, p.z, p.yaw, -3.18, 1.10, -0.28, 0.92, 0.24, 2.52);
    } else if (p.kind === 'broken_pickup' || p.kind === 'broken_sedan' || p.kind === 'broken_ambulance') {
      const parts = getVehicleBoxParts(p.kind);
      if (parts) {
        for (let i = 0; i < parts.length; i++) {
          const part = parts[i];
          const h = part.topY - part.bottomY;
          pushRotatedBox(
            p.x,
            p.y,
            p.z,
            p.yaw,
            part.cx,
            part.bottomY + h * 0.5,
            part.cz,
            part.halfX * 2,
            h,
            part.halfZ * 2,
          );
        }
      }
    }
  }

  for (const c of containers) {
    switch (c.kind) {
      case 'luggage':
        pushRotatedBox(c.x, c.y, c.z, c.yaw, 0, 0.16, 0, 0.68, 0.32, 0.46);
        break;
      case 'ambulance_med':
        pushRotatedBox(c.x, c.y, c.z, c.yaw, 0, 0.44, 0, 0.76, 0.88, 0.46);
        break;
      case 'grocery_shelf':
        pushRotatedBox(c.x, c.y, c.z, c.yaw, 0, 0.725, 0, 1.35, 1.45, 0.46);
        break;
      case 'gun_case':
        pushRotatedBox(c.x, c.y, c.z, c.yaw, 0, 0.50, 0, 1.25, 1.00, 0.54);
        break;
      case 'dresser':
        pushRotatedBox(c.x, c.y, c.z, c.yaw, 0, 0.43, 0, 0.95, 0.86, 0.52);
        break;
      case 'footlocker':
        pushRotatedBox(c.x, c.y, c.z, c.yaw, 0, 0.24, 0, 0.94, 0.48, 0.52);
        break;
      case 'vault_locker':
        pushRotatedBox(c.x, c.y, c.z, c.yaw, 0, 0.86, 0, 0.84, 1.72, 0.58);
        break;
      case 'rad_barrel':
        pushRotatedBox(c.x, c.y, c.z, c.yaw, 0, 0.43, 0, 0.60, 0.86, 0.60);
        break;
      case 'bed':
        pushRotatedBox(c.x, c.y, c.z, c.yaw, 0, 0.28, 0, 1.06, 0.56, 1.86);
        break;
      case 'bedroll':
        pushRotatedBox(c.x, c.y, c.z, c.yaw, 0, 0.08, 0, 0.88, 0.16, 1.82);
        break;
      case 'couch':
        pushRotatedBox(c.x, c.y, c.z, c.yaw, 0, 0.24, 0, 1.68, 0.48, 0.78);
        pushRotatedBox(c.x, c.y, c.z, c.yaw, 0, 0.62, -0.30, 1.68, 0.56, 0.18);
        break;
      case 'coffee_table':
        pushRotatedBox(c.x, c.y, c.z, c.yaw, 0, 0.21, 0, 1.12, 0.42, 0.64);
        break;
      case 'crate':
      case 'table':
      default:
        pushRotatedBox(c.x, c.y, c.z, c.yaw, 0, 0.32, 0, 0.78, 0.64, 0.78);
        break;
    }
  }

  return boxes;
}
