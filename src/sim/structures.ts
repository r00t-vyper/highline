/**
 * Frontier Structures & Survival Landmarks Generator
 *
 * Stamps grounded, original frontier survival POIs:
 * - Smoking Plane Crash Opening Site (crashed bush plane + skeletons + crackable luggage)
 * - Flammable Weed Farms (cannabis rows, drying shed, torch post, explosive fuel barrel, raider turf)
 * - Abandoned Campsites (campfire, crates, log benches)
 * - Galvanized Grain Silos (tall metal cylinder, ladder shaft, loot)
 * - Mobile-Home Trailer Parks (weathered aluminum trailers, broken cars, loot)
 * - Run-Down Suburban Neighborhoods (multiple furnished houses with boarded windows & sheds)
 * - Rare Doomsday Vault Bunkers (underground steel bunker with hatch OR shed+trapdoor+ladder shaft,
 *   fluorescent lights, blast door, and vault-tier military equipment!)
 * - Underground Continuity Vault Reactor Shelters (armored containment hall, coolant sumps, waste drums, ghoul security wing)
 */

import { BLOCK_IDS } from './catalog';
import {
  PrefabCallbacks,
  clearDoorApproach,
  makeContainer,
  makeProp,
  stampBackyardShed,
  stampSuburbHouse,
} from './prefabs';
import { HalfVoxelWorld, VOXEL_SIZE, WORLD_VY } from './voxelWorld';
import { FIREARM_DISPLAY_LABELS, WorldLootItem, createWorldLootItem } from './worldLoot';

export interface StructureContext extends PrefabCallbacks {
  world: HalfVoxelWorld;
  seed: number;
  sampleHeight: (vx: number, vz: number) => number;
  sampleSurfaceBlock?: (vx: number, vz: number) => number;
  levelPad: (
    x0: number,
    z0: number,
    x1: number,
    z1: number,
    floorY: number,
    clearHeight?: number,
    footingBlock?: number,
  ) => void;
  registerLoot: (item: WorldLootItem) => void;
  registerPoi: (poi: {
    name: string;
    x: number;
    y: number;
    z: number;
    role: string;
    kind:
      | 'ranch'
      | 'watchtower'
      | 'town'
      | 'mine'
      | 'farm'
      | 'checkpoint'
      | 'crash'
      | 'weed_farm'
      | 'campsite'
      | 'silo'
      | 'trailer_park'
      | 'suburb'
      | 'vault'
      | 'ambulance';
  }) => void;
  registerRaiderCamp: (x: number, y: number, z: number, label: string) => void;
  registerSuburbZone: (x: number, y: number, z: number) => void;
  registerGhoulCave: (x: number, y: number, z: number) => void;
}

/**
 * 1. Plane Crash Opening Site:
 * Smoking crashed bush plane beside the player's starting clearing, 3 ground skeletons,
 * 5 crackable luggage containers (including Field Wristwatch, med supplies, food, clothing),
 * scorched dirt furrow, and subtle ELT cockpit beacon!
 */
export function stampPlaneCrashSite(ctx: StructureContext, cx: number, cz: number): {
  wakeX: number;
  wakeY: number;
  wakeZ: number;
  beaconX: number;
  beaconY: number;
  beaconZ: number;
} {
  const { world } = ctx;
  const baseY = ctx.sampleHeight(cx, cz) + 1;
  const naturalGround = ctx.sampleSurfaceBlock ? ctx.sampleSurfaceBlock(cx, cz) : BLOCK_IDS.HIGH_PLAINS_LOAM;
  ctx.levelPad(cx - 12, cz - 10, cx + 10, cz + 10, baseY, 16, naturalGround);

  // Carved impact skid trench along -X approach (snapped trees + scorched furrow into forward fuselage!)
  for (let i = -18; i <= 5; i++) {
    const halfW = i < -10 ? 2 : 3;
    for (let w = -halfW; w <= halfW; w++) {
      const distEdge = Math.abs(w);
      if (distEdge <= 1 && i >= -16 && i <= 3) {
        // Carved 1-voxel deep scorched trench floor
        world.setBlock(cx + i, baseY - 1, cz + w, BLOCK_IDS.AIR, false);
        world.setBlock(cx + i, baseY - 2, cz + w, i > -8 ? BLOCK_IDS.CHARRED_DUFF : BLOCK_IDS.PACKED_RANCH_DIRT, false);
      } else {
        // Scorched banked rim & churned dirt
        world.setBlock(
          cx + i,
          baseY - 1,
          cz + w,
          i > -6 && distEdge <= 2 ? BLOCK_IDS.CHARRED_DUFF : BLOCK_IDS.PACKED_RANCH_DIRT,
          false,
        );
        world.setBlock(cx + i, baseY, cz + w, BLOCK_IDS.AIR, false);
      }
    }
  }
  // Snapped pine stumps & fallen trunks flanking the crash approach
  const snappedTrees: Array<[number, number, number]> = [
    [-15, -4, 3],
    [-12, 4, 2],
    [-9, -5, 2],
  ];
  for (const [tx, tz, stumpH] of snappedTrees) {
    for (let y = 0; y < stumpH; y++) {
      world.setBlock(cx + tx, baseY + y, cz + tz, BLOCK_IDS.LODGEPOLE_LOG, false);
    }
    world.setBlock(cx + tx + 1, baseY, cz + tz + (tz < 0 ? 1 : -1), BLOCK_IDS.FALLEN_BRANCH_NODE, false);
  }
  // Survivor crash-site campfire placed cleanly OUTSIDE the plane fuselage & wings (~5.5m away!)
  world.setBlock(cx - 7, baseY, cz + 8, BLOCK_IDS.CAMPFIRE_HEARTH, false);
  // Broken timber debris, loose rocks & twisted wing impact clutter
  world.setBlock(cx - 5, baseY, cz + 5, BLOCK_IDS.FALLEN_BRANCH_NODE, false);
  world.setBlock(cx + 4, baseY, cz - 6, BLOCK_IDS.GROUND_ROCK_NODE, false);
  world.setBlock(cx - 7, baseY, cz - 4, BLOCK_IDS.RUBBLE_DEBRIS, false);
  world.setBlock(cx - 11, baseY, cz + 2, BLOCK_IDS.RUBBLE_DEBRIS, false);

  const planeX = cx * VOXEL_SIZE;
  const planeY = baseY * VOXEL_SIZE;
  const planeZ = cz * VOXEL_SIZE;
  ctx.registerProp(makeProp('crashed_plane', planeX, planeY, planeZ, 0.25, 'Crashed Bush Plane HL-482'));

  // 3 Ground Skeleton Meshes scattered cleanly clear of the fuselage
  ctx.registerProp(makeProp('skeleton', planeX - 4.2, planeY, planeZ + 2.8, 0.8));
  ctx.registerProp(makeProp('skeleton', planeX + 3.6, planeY, planeZ - 3.6, 2.3));
  ctx.registerProp(makeProp('skeleton', planeX - 1.8, planeY, planeZ - 4.4, -1.1));

  // Interactive cockpit black box & emergency kit right beside forward cockpit nose
  ctx.registerContainer(
    makeContainer(
      'footlocker',
      'HL-482 Cockpit Black Box & Flight Kit',
      planeX + 2.6,
      planeY,
      planeZ + 1.5,
      0.25,
      'crash',
    ),
  );

  // 5 Crackable Luggage Containers with crash-tier survival starter gear
  const luggageOffsets: Array<[number, number, string]> = [
    [-2.8, 3.8, 'Cracked Hard-Shell Suitcase'],
    [2.4, 4.0, 'Pilot Flight Duffel Bag'],
    [-4.8, -1.4, 'Torn Canvas Travel Bag'],
    [4.4, 2.0, 'Cargo Cooler Case'],
    [-0.8, -3.6, 'Passenger Carry-On Luggage'],
  ];
  for (let i = 0; i < luggageOffsets.length; i++) {
    const [dx, dz, label] = luggageOffsets[i];
    const lx = planeX + dx;
    const lz = planeZ + dz;
    // Always seat crash-site luggage flush on the leveled pad surface (zero floating crates!)
    const ly = baseY * VOXEL_SIZE;
    ctx.registerContainer(makeContainer('luggage', label, lx, ly, lz, i * 1.15, 'crash'));
  }

  // Scattered emergency crash-site survival scavenging pickups (food, bandages, medkit — NO free firearms or bikes at spawn!)
  const crashPickups: Array<{ dx: number; dz: number; kind: 'ration' | 'bandage' | 'medkit'; label: string }> = [
    { dx: -3.2, dz: 4.5, kind: 'bandage', label: 'Emergency Gauze Roll' },
    { dx: 3.1, dz: 3.1, kind: 'ration', label: 'Airline Emergency Ration Bar' },
    { dx: -4.6, dz: 1.6, kind: 'ration', label: 'Canned Trail Provisions' },
    { dx: 1.2, dz: -4.2, kind: 'medkit', label: 'Cabin First-Aid Pouch' },
    { dx: 4.2, dz: -1.8, kind: 'bandage', label: 'Torn Compression Bandage' },
    { dx: -2.1, dz: -4.6, kind: 'ration', label: 'Sealed Emergency Ration Pack' },
  ];
  for (let i = 0; i < crashPickups.length; i++) {
    const p = crashPickups[i];
    ctx.registerLoot(
      createWorldLootItem({
        kind: p.kind,
        x: planeX + p.dx,
        y: planeY,
        z: planeZ + p.dz,
        yaw: i * 0.9,
        label: p.label,
      }),
    );
  }

  ctx.registerPoi({
    name: 'HL-482 Plane Crash Site',
    x: planeX,
    y: planeY,
    z: planeZ,
    role: 'Crash Wreckage, ELT Beacon & Luggage',
    kind: 'crash',
  });

  const wakeVx = cx - 4;
  const wakeVz = cz + 6;
  const wakeY = baseY * VOXEL_SIZE;
  return {
    wakeX: wakeVx * VOXEL_SIZE,
    wakeY,
    wakeZ: wakeVz * VOXEL_SIZE,
    beaconX: planeX + 1.5,
    beaconY: planeY + 0.8,
    beaconZ: planeZ,
  };
}

/**
 * 2. Flammable Backcountry Weed Farm (with crops that burn into persistent smoldering BURNT_CROP + Raider turf!)
 */
export function stampWeedFarm(ctx: StructureContext, cx: number, cz: number, title: string): void {
  const { world } = ctx;
  const baseY = ctx.sampleHeight(cx, cz) + 1;
  ctx.levelPad(cx - 12, cz - 10, cx + 12, cz + 10, baseY, 16, BLOCK_IDS.HIGH_PLAINS_LOAM);

  // Split-rail fenced crop plot
  for (let x = cx - 10; x <= cx + 10; x++) {
    if (Math.abs(x - cx) > 1) {
      world.setBlock(x, baseY, cz - 8, BLOCK_IDS.SPLIT_RAIL_FENCE, false);
      world.setBlock(x, baseY, cz + 8, BLOCK_IDS.SPLIT_RAIL_FENCE, false);
    }
  }
  for (let z = cz - 8; z <= cz + 8; z++) {
    world.setBlock(cx - 10, baseY, z, BLOCK_IDS.SPLIT_RAIL_FENCE, false);
    world.setBlock(cx + 10, baseY, z, BLOCK_IDS.SPLIT_RAIL_FENCE, false);
  }

  // Rows of flammable Wild Hemp / Cannabis crops
  for (let x = cx - 8; x <= cx + 4; x += 2) {
    for (let z = cz - 6; z <= cz + 6; z += 2) {
      world.setBlock(x, baseY - 1, z, BLOCK_IDS.HIGH_PLAINS_LOAM, false);
      world.setBlock(x, baseY, z, BLOCK_IDS.CANNABIS_CROP, false);
    }
  }

  // Drying shed + explosive red fuel barrel + torch post at the corner
  stampBackyardShed(world, cx + 5, cz - 5, baseY, ctx, false);
  world.setBlock(cx + 5, baseY, cz + 5, BLOCK_IDS.EXPLOSIVE_FUEL_BARREL, false);
  world.setBlock(cx + 3, baseY, cz + 6, BLOCK_IDS.TORCH_POST, false);

  ctx.registerContainer(
    makeContainer(
      'crate',
      'Hemp Harvest Stash Crate',
      (cx + 7.5) * VOXEL_SIZE,
      baseY * VOXEL_SIZE,
      (cz - 2.5) * VOXEL_SIZE,
      0.5,
      'military',
    ),
  );
  ctx.registerLoot(
    createWorldLootItem({
      kind: 'gun',
      x: (cx + 7.2) * VOXEL_SIZE,
      y: baseY * VOXEL_SIZE,
      z: (cz + 3.0) * VOXEL_SIZE,
      yaw: 0.7,
      label: FIREARM_DISPLAY_LABELS.wpn_dbl_12ga,
      weaponCode: 'wpn_dbl_12ga',
    }),
  );

  ctx.registerRaiderCamp(cx * VOXEL_SIZE, baseY * VOXEL_SIZE, cz * VOXEL_SIZE, title);
  ctx.registerPoi({
    name: title,
    x: cx * VOXEL_SIZE,
    y: baseY * VOXEL_SIZE,
    z: cz * VOXEL_SIZE,
    role: 'Flammable Hemp Farm & Raider Outpost',
    kind: 'weed_farm',
  });
}

/**
 * 3. Abandoned Backcountry Campsite
 * Spawns naturally on the local biome's real ground block (desert sand in badlands, pine duff in forest, etc.)
 * with a pitched Canvas Survival Tent housing a sleepable & pickupable Bedroll.
 */
export function stampCampsite(ctx: StructureContext, cx: number, cz: number, title: string): void {
  const { world } = ctx;
  const baseY = ctx.sampleHeight(cx, cz) + 1;
  // Preserve natural biome ground block (sand in desert, snow in alpine, sod in meadow, duff in forest)
  const existingSurface = world.getBlock(cx, baseY - 2, cz);
  const naturalGround = ctx.sampleSurfaceBlock
    ? ctx.sampleSurfaceBlock(cx, cz)
    : existingSurface !== BLOCK_IDS.AIR && existingSurface !== BLOCK_IDS.SNOWMELT_WATER
      ? existingSurface
      : BLOCK_IDS.HIGH_PLAINS_LOAM;
  ctx.levelPad(cx - 7, cz - 7, cx + 7, cz + 7, baseY, 12, naturalGround);

  world.setBlock(cx, baseY, cz, BLOCK_IDS.CAMPFIRE_HEARTH, false);
  world.setBlock(cx - 2, baseY, cz - 2, BLOCK_IDS.LODGEPOLE_LOG, false);
  world.setBlock(cx - 1, baseY, cz - 2, BLOCK_IDS.LODGEPOLE_LOG, false);
  world.setBlock(cx + 3, baseY, cz + 1, BLOCK_IDS.TORCH_POST, false);
  world.setBlock(cx - 3, baseY, cz + 3, BLOCK_IDS.FALLEN_BRANCH_NODE, false);
  world.setBlock(cx + 4, baseY, cz - 2, BLOCK_IDS.GROUND_ROCK_NODE, false);

  // Canvas Survival Tent pitched beside the campfire, facing the fire
  const tentX = (cx - 4.2) * VOXEL_SIZE;
  const tentY = baseY * VOXEL_SIZE;
  const tentZ = (cz - 3.6) * VOXEL_SIZE;
  const tentYaw = Math.atan2(cx * VOXEL_SIZE - tentX, cz * VOXEL_SIZE - tentZ);
  ctx.registerProp(makeProp('canvas_tent', tentX, tentY, tentZ, tentYaw, 'Canvas Survival Tent'));

  // Sleepable [F] AND Pickupable [G] Canvas Bedroll nestled inside the tent!
  ctx.registerContainer(
    makeContainer('bedroll', 'Canvas Survival Bedroll', tentX, tentY + 0.04, tentZ, tentYaw, 'civilian', false),
  );

  ctx.registerContainer(
    makeContainer('footlocker', 'Camp Supply Footlocker', (cx + 2.4) * VOXEL_SIZE, baseY * VOXEL_SIZE, (cz - 2.4) * VOXEL_SIZE, 0.9, 'civilian'),
  );
  ctx.registerContainer(
    makeContainer('luggage', 'Abandoned Hiker Pack', (cx - 2.2) * VOXEL_SIZE, baseY * VOXEL_SIZE, (cz + 2.2) * VOXEL_SIZE, -0.4, 'crash'),
  );
  ctx.registerLoot(
    createWorldLootItem({
      kind: 'gun',
      x: (cx + 1.5) * VOXEL_SIZE,
      y: baseY * VOXEL_SIZE,
      z: (cz + 2.4) * VOXEL_SIZE,
      yaw: 0.3,
      label: FIREARM_DISPLAY_LABELS.wpn_22lr_trail,
      weaponCode: 'wpn_22lr_trail',
    }),
  );

  ctx.registerPoi({
    name: title,
    x: cx * VOXEL_SIZE,
    y: baseY * VOXEL_SIZE,
    z: cz * VOXEL_SIZE,
    role: 'Backcountry Tent & Campfire',
    kind: 'campsite',
  });
}

/**
 * 4. Galvanized Grain Silo (cylindrical metal tower + interior vertical metal ladder + explosive barrel)
 */
export function stampGrainSilo(ctx: StructureContext, cx: number, cz: number, title: string): void {
  const { world } = ctx;
  const baseY = ctx.sampleHeight(cx, cz) + 1;
  const naturalGround = ctx.sampleSurfaceBlock ? ctx.sampleSurfaceBlock(cx, cz) : BLOCK_IDS.HIGH_PLAINS_LOAM;
  ctx.levelPad(cx - 7, cz - 7, cx + 7, cz + 7, baseY, 24, naturalGround);
  // Concrete slab strictly under the circular silo base (never spilling across yard!)
  for (let dx = -4; dx <= 4; dx++) {
    for (let dz = -4; dz <= 4; dz++) {
      if (Math.hypot(dx, dz) <= 4.5) {
        world.setBlock(cx + dx, baseY - 1, cz + dz, BLOCK_IDS.POURED_CONCRETE, false);
      }
    }
  }

  const siloH = 16;
  const r = 4;
  for (let y = 0; y <= siloH; y++) {
    for (let dx = -r; dx <= r; dx++) {
      for (let dz = -r; dz <= r; dz++) {
        const d = Math.hypot(dx, dz);
        if (d >= r - 0.7 && d <= r + 0.45) {
          // Ground doorway on south wall
          if (dz > 2 && Math.abs(dx) <= 1 && y <= 3) continue;
          world.setBlock(cx + dx, baseY + y, cz + dz, BLOCK_IDS.SILO_GALVANIZED_WALL, false);
        }
      }
    }
  }
  // Conical roof dome
  for (let ry = 1; ry <= 4; ry++) {
    const rr = Math.max(0.5, r - ry * 0.9);
    for (let dx = -r; dx <= r; dx++) {
      for (let dz = -r; dz <= r; dz++) {
        if (Math.hypot(dx, dz) <= rr + 0.3) {
          world.setBlock(cx + dx, baseY + siloH + ry, cz + dz, BLOCK_IDS.CORRUGATED_TIN_SHEET, false);
        }
      }
    }
  }
  // Interior metal ladder mounted flush on north silo wall facing south (+Z, facing=2) with clear headroom hatch
  const ladderZ = cz - 3;
  for (let y = 0; y <= siloH - 2; y++) {
    world.setBlock(cx, baseY + y, ladderZ, BLOCK_IDS.METAL_LADDER, false);
    world.setBlockFacing(cx, baseY + y, ladderZ, 2);
    // Keep climb shaft directly in front of ladder clear up through catwalk height
    world.setBlock(cx, baseY + y, ladderZ + 1, BLOCK_IDS.AIR, false);
  }
  for (let dx = -2; dx <= 2; dx++) {
    for (let dz = -2; dz <= 2; dz++) {
      if (Math.hypot(dx, dz) <= 2.75) {
        // Leave clear 1x2 entry hatch above ladder so player exits cleanly onto the catwalk
        if (dx === 0 && (dz === -2 || dz === -3)) continue;
        world.setBlock(cx + dx, baseY + siloH - 3, cz + dz, BLOCK_IDS.PINE_FLOOR_PLANK, false);
      }
    }
  }
  // Ensure top landing directly behind/next to ladder is solid and clear overhead
  for (let y = siloH - 2; y <= siloH + 1; y++) {
    world.setBlock(cx, baseY + y, cz - 1, BLOCK_IDS.AIR, false);
    world.setBlock(cx - 1, baseY + y, cz - 2, BLOCK_IDS.AIR, false);
    world.setBlock(cx + 1, baseY + y, cz - 2, BLOCK_IDS.AIR, false);
  }
  // Explosive red barrel outside silo door & guaranteed clear south doorway approach
  clearDoorApproach(world, cx, baseY, cz + r, 0, 1, 2, 5);
  world.setBlock(cx + 5, baseY, cz + 3, BLOCK_IDS.EXPLOSIVE_FUEL_BARREL, false);

  ctx.registerContainer(
    makeContainer('crate', 'Silo Feed & Hardware Crate', (cx - 1.5) * VOXEL_SIZE, baseY * VOXEL_SIZE, (cz + 0.5) * VOXEL_SIZE, 0.2, 'civilian'),
  );
  ctx.registerContainer(
    makeContainer('footlocker', 'Rancher Stash Box', (cx + 1.5) * VOXEL_SIZE, baseY * VOXEL_SIZE, (cz - 0.5) * VOXEL_SIZE, 1.3, 'military'),
  );
  ctx.registerRaiderCamp(cx * VOXEL_SIZE, baseY * VOXEL_SIZE, cz * VOXEL_SIZE, title);
  ctx.registerPoi({
    name: title,
    x: cx * VOXEL_SIZE,
    y: baseY * VOXEL_SIZE,
    z: cz * VOXEL_SIZE,
    role: 'Galvanized Grain Silo & Overlook',
    kind: 'silo',
  });
}

/**
 * 5. Weathered Trailer Park (3 mobile homes + cracked asphalt lot + broken pickup truck)
 */
export function stampTrailerPark(ctx: StructureContext, cx: number, cz: number, title: string): void {
  const { world } = ctx;
  const baseY = ctx.sampleHeight(cx, cz) + 1;
  const naturalGround = ctx.sampleSurfaceBlock ? ctx.sampleSurfaceBlock(cx, cz) : BLOCK_IDS.PACKED_RANCH_DIRT;
  ctx.levelPad(cx - 20, cz - 16, cx + 20, cz + 16, baseY, 14, naturalGround);

  // Cracked central lane
  for (let x = cx - 19; x <= cx + 19; x++) {
    for (let z = cz - 2; z <= cz + 2; z++) {
      world.setBlock(x, baseY - 1, z, BLOCK_IDS.CRACKED_ASPHALT, false);
    }
  }

  const trailerCoords: Array<[number, number]> = [
    [cx - 17, cz - 14],
    [cx + 4, cz - 14],
    [cx - 7, cz + 7],
  ];
  const trailerSidingVariants = [
    BLOCK_IDS.TRAILER_SIDING,
    BLOCK_IDS.HOUSE_SIDING_CREAM,
    BLOCK_IDS.HOUSE_SIDING_SAGE,
    BLOCK_IDS.HOUSE_SIDING_SAND,
    BLOCK_IDS.HOUSE_SIDING_SLATE,
  ];
  for (let t = 0; t < trailerCoords.length; t++) {
    const [tx0, tz0] = trailerCoords[t];
    const tx1 = tx0 + 12;
    const tz1 = tz0 + 5;
    const sidingBlock = trailerSidingVariants[((cx + cz + t * 3) >>> 0) % trailerSidingVariants.length];
    for (let x = tx0; x <= tx1; x++) {
      for (let z = tz0; z <= tz1; z++) {
        world.setBlock(x, baseY, z, BLOCK_IDS.CINDERBLOCK_WALL, false);
        for (let y = 1; y <= 5; y++) {
          const onWall = x === tx0 || x === tx1 || z === tz0 || z === tz1;
          if (!onWall) continue;
          const doorSide = t < 2 ? tz1 : tz0;
          const isDoor = z === doorSide && (x === tx0 + 5 || x === tx0 + 6) && y <= 4;
          if (isDoor) {
            world.setBlock(x, baseY + y, z, BLOCK_IDS.PINE_DOOR_PANEL, false);
          } else if (y === 3 && (x === tx0 + 2 || x === tx1 - 2) && (z === tz0 || z === tz1)) {
            world.setBlock(x, baseY + y, z, t === 1 ? BLOCK_IDS.BOARDED_WINDOW : BLOCK_IDS.GLASS_CLEAR, false);
          } else {
            world.setBlock(x, baseY + y, z, sidingBlock, false);
          }
        }
        // Slanted metal roof: SLATE_ROOF_STAIRS strictly on outer eaves (tz0/tz1), solid CORRUGATED_TIN_SHEET in middle!
        if (z === tz0) {
          world.setBlock(x, baseY + 6, z, BLOCK_IDS.SLATE_ROOF_STAIRS, false);
          world.setBlockFacing(x, baseY + 6, z, 1);
        } else if (z === tz1) {
          world.setBlock(x, baseY + 6, z, BLOCK_IDS.SLATE_ROOF_STAIRS, false);
          world.setBlockFacing(x, baseY + 6, z, 0);
        } else {
          world.setBlock(x, baseY + 6, z, BLOCK_IDS.CORRUGATED_TIN_SHEET, false);
        }
      }
    }
    world.setBlock(tx0 + 6, baseY + 5, tz0 + 2, BLOCK_IDS.FLUORESCENT_LIGHT_BLOCK, false);
    const stairZ = t < 2 ? tz1 + 1 : tz0 - 1;
    const stairFacing: 0 | 1 = t < 2 ? 0 : 1;
    world.setBlock(tx0 + 5, baseY, stairZ, BLOCK_IDS.CONCRETE_STAIRS, false);
    world.setBlockFacing(tx0 + 5, baseY, stairZ, stairFacing);
    world.setBlock(tx0 + 6, baseY, stairZ, BLOCK_IDS.CONCRETE_STAIRS, false);
    world.setBlockFacing(tx0 + 6, baseY, stairZ, stairFacing);
    clearDoorApproach(world, tx0 + 5, baseY + 1, t < 2 ? tz1 : tz0, 0, t < 2 ? 1 : -1, 2, 5, naturalGround);

    // Wall-flush trailer furniture
    ctx.registerContainer(
      makeContainer('dresser', `Trailer #${t + 1} Dresser`, (tx0 + 1.45) * VOXEL_SIZE, (baseY + 1) * VOXEL_SIZE, (tz0 + 1.65) * VOXEL_SIZE, 0, 'civilian'),
    );
    ctx.registerContainer(
      makeContainer('bed', 'Trailer Bunk', (tx1 - 1.55) * VOXEL_SIZE, (baseY + 1) * VOXEL_SIZE, (tz0 + 2.4) * VOXEL_SIZE, 0, 'civilian', false),
    );
  }

  ctx.registerProp(makeProp('broken_pickup', (cx + 12) * VOXEL_SIZE, baseY * VOXEL_SIZE, (cz + 6) * VOXEL_SIZE, 0.4, 'Rusted Ranch Pickup'));
  ctx.registerProp(makeProp('street_sign', (cx - 17) * VOXEL_SIZE, baseY * VOXEL_SIZE, (cz + 3) * VOXEL_SIZE, 0, 'TRAILER CT'));
  ctx.registerProp(makeProp('street_lamp', (cx - 4) * VOXEL_SIZE, baseY * VOXEL_SIZE, (cz - 3) * VOXEL_SIZE, 0));
  ctx.registerProp(makeProp('street_lamp', (cx + 10) * VOXEL_SIZE, baseY * VOXEL_SIZE, (cz + 3) * VOXEL_SIZE, Math.PI));
  world.setBlock(cx + 14, baseY, cz + 2, BLOCK_IDS.EXPLOSIVE_FUEL_BARREL, false);

  ctx.registerSuburbZone(cx * VOXEL_SIZE, baseY * VOXEL_SIZE, cz * VOXEL_SIZE);
  ctx.registerPoi({
    name: title,
    x: cx * VOXEL_SIZE,
    y: baseY * VOXEL_SIZE,
    z: cz * VOXEL_SIZE,
    role: 'Weathered Mobile-Home Park & Salvage',
    kind: 'trailer_park',
  });
}

/**
 * 6. Run-Down Suburban Neighborhood (well-spaced houses with picket fences, couches, streetlights & sheds)
 */
export function stampSuburbNeighborhood(ctx: StructureContext, cx: number, cz: number, title: string): void {
  const { world } = ctx;
  const baseY = ctx.sampleHeight(cx, cz) + 1;
  const naturalGround = ctx.sampleSurfaceBlock ? ctx.sampleSurfaceBlock(cx, cz) : BLOCK_IDS.HIGH_PLAINS_LOAM;
  ctx.levelPad(cx - 32, cz - 26, cx + 32, cz + 26, baseY, 16, naturalGround);

  // Cracked suburban avenue
  for (let x = cx - 31; x <= cx + 31; x++) {
    for (let z = cz - 4; z <= cz + 4; z++) {
      world.setBlock(x, baseY - 1, z, (x + z) % 5 === 0 ? BLOCK_IDS.CRACKED_ASPHALT : BLOCK_IDS.ASPHALT_HIGHWAY, false);
    }
  }

  stampSuburbHouse(world, cx - 26, cz - 22, baseY, 0, ctx, naturalGround);
  stampSuburbHouse(world, cx + 8, cz - 22, baseY, 1, ctx, naturalGround);
  stampSuburbHouse(world, cx - 26, cz + 9, baseY, 2, ctx, naturalGround);
  stampBackyardShed(world, cx + 13, cz + 12, baseY, ctx, false, naturalGround);

  ctx.registerProp(makeProp('broken_sedan', (cx - 6) * VOXEL_SIZE, baseY * VOXEL_SIZE, (cz - 1) * VOXEL_SIZE, 0.15, 'Abandoned Sedan'));
  ctx.registerProp(makeProp('broken_pickup', (cx + 14) * VOXEL_SIZE, baseY * VOXEL_SIZE, (cz + 1) * VOXEL_SIZE, 2.9, 'Stalled 4x4 Pickup'));
  ctx.registerProp(makeProp('street_sign', (cx - 28) * VOXEL_SIZE, baseY * VOXEL_SIZE, (cz + 5) * VOXEL_SIZE, 0, 'PINE ST'));
  ctx.registerProp(makeProp('street_lamp', (cx - 12) * VOXEL_SIZE, baseY * VOXEL_SIZE, (cz - 5) * VOXEL_SIZE, Math.PI * 0.5));
  ctx.registerProp(makeProp('street_lamp', (cx + 4) * VOXEL_SIZE, baseY * VOXEL_SIZE, (cz + 5) * VOXEL_SIZE, -Math.PI * 0.5));
  ctx.registerProp(makeProp('street_lamp', (cx + 22) * VOXEL_SIZE, baseY * VOXEL_SIZE, (cz - 5) * VOXEL_SIZE, Math.PI * 0.5));
  world.setBlock(cx + 21, baseY, cz - 6, BLOCK_IDS.EXPLOSIVE_FUEL_BARREL, false);

  ctx.registerLoot(
    createWorldLootItem({
      kind: 'gun',
      x: (cx + 16) * VOXEL_SIZE,
      y: baseY * VOXEL_SIZE,
      z: (cz + 15) * VOXEL_SIZE,
      yaw: 0.4,
      label: FIREARM_DISPLAY_LABELS.wpn_trench_1897,
      weaponCode: 'wpn_trench_1897',
    }),
  );

  ctx.registerSuburbZone(cx * VOXEL_SIZE, baseY * VOXEL_SIZE, cz * VOXEL_SIZE);
  ctx.registerPoi({
    name: title,
    x: cx * VOXEL_SIZE,
    y: baseY * VOXEL_SIZE,
    z: cz * VOXEL_SIZE,
    role: 'Abandoned Suburb Block (High Infected Density)',
    kind: 'suburb',
  });
}

/**
 * 7. Rare Doomsday Vault Bunker (high-tier military/survival gear underground!)
 * Supports 2 distinct entrance styles:
 * - 'surface_hatch': concrete bunker cap & heavy VAULT_TRAPDOOR directly on the ground
 * - 'hidden_shed': weathered backyard shed concealing a VAULT_TRAPDOOR inside the floor
 */
export function stampVaultBunker(
  ctx: StructureContext,
  cx: number,
  cz: number,
  title: string,
  entranceStyle: 'surface_hatch' | 'hidden_shed',
): void {
  const { world } = ctx;
  const surfY = Math.max(15, ctx.sampleHeight(cx, cz) + 1);
  const bunkerFloorY = Math.max(3, surfY - 10);
  const bunkerCeilY = bunkerFloorY + 6;

  let hatchVx = cx;
  let hatchVz = cz;

  const naturalGround = ctx.sampleSurfaceBlock ? ctx.sampleSurfaceBlock(cx, cz) : BLOCK_IDS.HIGH_PLAINS_LOAM;
  if (entranceStyle === 'hidden_shed') {
    ctx.levelPad(cx - 5, cz - 5, cx + 6, cz + 6, surfY, 12, naturalGround);
    const res = stampBackyardShed(world, cx - 3, cz - 3, surfY, ctx, true);
    hatchVx = res.hatchVx;
    hatchVz = res.hatchVz;
  } else {
    ctx.levelPad(cx - 5, cz - 5, cx + 5, cz + 5, surfY, 10, naturalGround);
    for (let dx = -2; dx <= 3; dx++) {
      for (let dz = -2; dz <= 3; dz++) {
        world.setBlock(cx + dx, surfY - 1, cz + dz, BLOCK_IDS.REINFORCED_CONCRETE, false);
      }
    }
    // 2x2 Vault surface hatch so players can climb straight down without getting stuck
    for (let dx = 0; dx <= 1; dx++) {
      for (let dz = 0; dz <= 1; dz++) {
        world.setBlock(cx + dx, surfY - 1, cz + dz, BLOCK_IDS.VAULT_TRAPDOOR_CLOSED, false);
      }
    }
  }

  // Underground steel bunker chamber
  const bx0 = hatchVx - 6;
  const bx1 = hatchVx + 7;
  const bz0 = hatchVz - 5;
  const bz1 = hatchVz + 7;
  for (let y = bunkerFloorY - 1; y <= bunkerCeilY + 1; y++) {
    for (let x = bx0 - 1; x <= bx1 + 1; x++) {
      for (let z = bz0 - 1; z <= bz1 + 1; z++) {
        const isShell =
          y === bunkerFloorY - 1 ||
          y === bunkerCeilY + 1 ||
          x === bx0 - 1 ||
          x === bx1 + 1 ||
          z === bz0 - 1 ||
          z === bz1 + 1;
        if (isShell) {
          world.setBlock(x, y, z, BLOCK_IDS.VAULT_STEEL_WALL, false);
        } else {
          world.setBlock(x, y, z, BLOCK_IDS.AIR, false);
        }
      }
    }
  }

  // Spacious 2x2 armored entry shaft with continuous wall-flush METAL_LADDER on the north side
  for (let y = bunkerFloorY; y < surfY - 1; y++) {
    for (let dx = -1; dx <= 2; dx++) {
      for (let dz = -1; dz <= 2; dz++) {
        const insideShaft = dx >= 0 && dx <= 1 && dz >= 0 && dz <= 1;
        if (insideShaft) {
          if (dz === 0 && dx === 0) {
            world.setBlock(hatchVx + dx, y, hatchVz + dz, BLOCK_IDS.METAL_LADDER, false);
            world.setBlockFacing(hatchVx + dx, y, hatchVz + dz, 0);
          } else {
            world.setBlock(hatchVx + dx, y, hatchVz + dz, BLOCK_IDS.AIR, false);
          }
        } else if (y > bunkerCeilY) {
          world.setBlock(hatchVx + dx, y, hatchVz + dz, BLOCK_IDS.REINFORCED_CONCRETE, false);
        }
      }
    }
  }
  // Ensure full 2x2 hatch remains sealed directly atop the shaft
  for (let dx = 0; dx <= 1; dx++) {
    for (let dz = 0; dz <= 1; dz++) {
      world.setBlock(hatchVx + dx, surfY - 1, hatchVz + dz, BLOCK_IDS.VAULT_TRAPDOOR_CLOSED, false);
    }
  }

  // Solid steel backing column behind the vault ladder from floor to ceiling so rungs never float in mid-air!
  for (let y = bunkerFloorY; y <= bunkerCeilY; y++) {
    world.setBlock(hatchVx, y, hatchVz - 1, BLOCK_IDS.REINFORCED_CONCRETE, false);
    world.setBlock(hatchVx + 1, y, hatchVz - 1, BLOCK_IDS.REINFORCED_CONCRETE, false);
  }
  // Ensure continuous wall-flush ladder on the north side of the 2x2 shaft
  for (let y = bunkerFloorY; y < surfY - 1; y++) {
    world.setBlock(hatchVx, y, hatchVz, BLOCK_IDS.METAL_LADDER, false);
    world.setBlockFacing(hatchVx, y, hatchVz, 0);
  }

  // Interior bulkhead wall + symmetrical 3-wide Vault Blast Door (renders as 2 wide leaves!)
  for (let y = bunkerFloorY; y <= bunkerCeilY; y++) {
    for (let x = bx0; x <= bx1; x++) {
      if (x >= hatchVx - 1 && x <= hatchVx + 1 && y <= bunkerFloorY + 3) {
        world.setBlock(x, y, hatchVz + 3, BLOCK_IDS.VAULT_BLAST_DOOR_CLOSED, false);
      } else {
        world.setBlock(x, y, hatchVz + 3, BLOCK_IDS.VAULT_STEEL_WALL, false);
      }
    }
  }

  // Checkered reinforced concrete walkway down the main bunker corridor
  for (let z = bz0 + 1; z <= bz1 - 1; z++) {
    for (let x = hatchVx - 1; x <= hatchVx + 1; x++) {
      world.setBlock(x, bunkerFloorY - 1, z, BLOCK_IDS.REINFORCED_CONCRETE, false);
    }
  }

  // Full bunker fluorescent ceiling lights across both airlock and main vault bay
  world.setBlock(hatchVx - 3, bunkerCeilY, hatchVz - 2, BLOCK_IDS.FLUORESCENT_LIGHT_BLOCK, false);
  world.setBlock(hatchVx + 3, bunkerCeilY, hatchVz - 2, BLOCK_IDS.FLUORESCENT_LIGHT_BLOCK, false);
  world.setBlock(hatchVx - 4, bunkerCeilY, hatchVz + 5, BLOCK_IDS.FLUORESCENT_LIGHT_BLOCK, false);
  world.setBlock(hatchVx, bunkerCeilY, hatchVz + 4, BLOCK_IDS.FLUORESCENT_LIGHT_BLOCK, false);
  world.setBlock(hatchVx + 4, bunkerCeilY, hatchVz + 5, BLOCK_IDS.FLUORESCENT_LIGHT_BLOCK, false);

  // Structural corner pillars & framing ribs
  for (let y = bunkerFloorY; y <= bunkerCeilY; y++) {
    world.setBlock(bx0, y, bz0, BLOCK_IDS.REINFORCED_CONCRETE, false);
    world.setBlock(bx1, y, bz0, BLOCK_IDS.REINFORCED_CONCRETE, false);
    world.setBlock(bx0, y, bz1, BLOCK_IDS.REINFORCED_CONCRETE, false);
    world.setBlock(bx1, y, bz1, BLOCK_IDS.REINFORCED_CONCRETE, false);
  }

  // Workbenches & High-Tier Vault Lockers (spaced & faced inward cleanly)
  world.setBlock(bx0 + 2, bunkerFloorY, bz1 - 1, BLOCK_IDS.RELOADING_BENCH, false);
  world.setBlockFacing(bx0 + 2, bunkerFloorY, bz1 - 1, 0);
  world.setBlock(bx1 - 2, bunkerFloorY, bz1 - 1, BLOCK_IDS.SMITHING_FORGE, false);
  world.setBlockFacing(bx1 - 2, bunkerFloorY, bz1 - 1, 0);
  world.setBlock(bx1 - 2, bunkerFloorY, bz0 + 1, BLOCK_IDS.CARPENTRY_BENCH, false);
  world.setBlockFacing(bx1 - 2, bunkerFloorY, bz0 + 1, 1);

  // Airlock / Entry Bay furnishings (north chamber around shaft)
  ctx.registerContainer(
    makeContainer('grocery_shelf', 'Vault Ration Shelf', (bx0 + 2) * VOXEL_SIZE, bunkerFloorY * VOXEL_SIZE, (bz0 + 1.5) * VOXEL_SIZE, 0, 'grocery'),
  );
  ctx.registerContainer(
    makeContainer('ambulance_med', 'Vault Triage Med Cabinet', (bx1 - 1.5) * VOXEL_SIZE, bunkerFloorY * VOXEL_SIZE, (hatchVz + 1) * VOXEL_SIZE, -Math.PI * 0.5, 'medical'),
  );
  ctx.registerContainer(
    makeContainer('couch', 'Crew Lounge Sofa', (bx0 + 2.2) * VOXEL_SIZE, bunkerFloorY * VOXEL_SIZE, (hatchVz - 0.5) * VOXEL_SIZE, Math.PI * 0.5, 'civilian', false),
  );
  ctx.registerContainer(
    makeContainer('coffee_table', 'Steel Utility Table', (bx0 + 4.0) * VOXEL_SIZE, bunkerFloorY * VOXEL_SIZE, (hatchVz - 0.5) * VOXEL_SIZE, Math.PI * 0.5, 'civilian', false),
  );
  ctx.registerContainer(
    makeContainer('crate', 'Vault Hardware Crate', (bx1 - 1.5) * VOXEL_SIZE, bunkerFloorY * VOXEL_SIZE, (hatchVz - 2.2) * VOXEL_SIZE, 0, 'vault'),
  );

  // Main Vault Armory & Continuity Living Bay (south chamber behind blast door)
  ctx.registerContainer(
    makeContainer('vault_locker', 'Vault Armory Locker #1', (hatchVx - 3) * VOXEL_SIZE, bunkerFloorY * VOXEL_SIZE, (bz1 - 1) * VOXEL_SIZE, 0, 'vault'),
  );
  ctx.registerContainer(
    makeContainer('vault_locker', 'Vault Hazmat & Medical Locker', (hatchVx + 3) * VOXEL_SIZE, bunkerFloorY * VOXEL_SIZE, (bz1 - 1) * VOXEL_SIZE, 0, 'vault'),
  );
  ctx.registerContainer(
    makeContainer('gun_case', 'Vault Weapons Display Case', hatchVx * VOXEL_SIZE, bunkerFloorY * VOXEL_SIZE, (bz1 - 1) * VOXEL_SIZE, Math.PI, 'gunshop'),
  );
  ctx.registerContainer(
    makeContainer('bed', 'Continuity Bunk A', (bx0 + 1.8) * VOXEL_SIZE, bunkerFloorY * VOXEL_SIZE, (hatchVz + 5.2) * VOXEL_SIZE, Math.PI * 0.5, 'civilian', false),
  );
  ctx.registerContainer(
    makeContainer('footlocker', 'Bunk Footlocker', (bx0 + 1.4) * VOXEL_SIZE, bunkerFloorY * VOXEL_SIZE, (bz1 - 3.0) * VOXEL_SIZE, 0, 'military'),
  );
  ctx.registerContainer(
    makeContainer('crate', 'Vault Ammo Crate #1', (bx1 - 1.6) * VOXEL_SIZE, bunkerFloorY * VOXEL_SIZE, (hatchVz + 5.0) * VOXEL_SIZE, 0, 'military'),
  );
  ctx.registerContainer(
    makeContainer('crate', 'Vault Ration Crate #2', (bx1 - 1.6) * VOXEL_SIZE, bunkerFloorY * VOXEL_SIZE, (hatchVz + 6.4) * VOXEL_SIZE, 0, 'vault'),
  );

  ctx.registerLoot(
    createWorldLootItem({
      kind: 'gun',
      x: hatchVx * VOXEL_SIZE,
      y: bunkerFloorY * VOXEL_SIZE,
      z: (bz1 - 2.6) * VOXEL_SIZE,
      yaw: 0.2,
      label: FIREARM_DISPLAY_LABELS.wpn_akm_762,
      weaponCode: 'wpn_akm_762',
    }),
  );
  ctx.registerLoot(
    createWorldLootItem({
      kind: 'gun',
      x: (hatchVx + 2) * VOXEL_SIZE,
      y: bunkerFloorY * VOXEL_SIZE,
      z: (bz1 - 2.6) * VOXEL_SIZE,
      yaw: -0.4,
      label: FIREARM_DISPLAY_LABELS.wpn_mp5_smg,
      weaponCode: 'wpn_mp5_smg',
    }),
  );

  ctx.registerPoi({
    name: title,
    x: hatchVx * VOXEL_SIZE,
    y: surfY * VOXEL_SIZE,
    z: hatchVz * VOXEL_SIZE,
    role: 'Doomsday Underground Vault Bunker (High-Tier Gear)',
    kind: 'vault',
  });
}

/**
 * 8. Underground Continuity Vault Reactor Shelter (Armored Bulkhead, Coolant Containment & Security Wing)
 */
export function stampUraniumSludgeCave(ctx: StructureContext, mX: number, mZ: number, mY: number): void {
  const { world } = ctx;
  const vaultY = Math.max(4, mY - 7);

  // Armored concrete stairwell descending north from the adit entrance into the Continuity Vault Shelter
  for (let step = 0; step < 8; step++) {
    const ty = Math.max(vaultY, mY - step);
    const tz = mZ - 4 - step;
    for (let dx = -2; dx <= 2; dx++) {
      for (let dy = 0; dy <= 5; dy++) {
        world.setBlock(mX + dx, ty + dy, tz, BLOCK_IDS.AIR, false);
      }
      if (dx === -2 || dx === 2) {
        for (let dy = 0; dy <= 4; dy++) {
          world.setBlock(mX + dx, ty + dy, tz, BLOCK_IDS.VAULT_STEEL_WALL, false);
        }
      }
      world.setBlock(mX + dx, ty - 1, tz, BLOCK_IDS.COBBLESTONE_STAIRS, false);
      world.setBlockFacing(mX + dx, ty - 1, tz, 1); // rises +Z back toward surface adit
    }
  }

  // Flat landing directly outside the blast door at vaultY - 1 with generous headroom so player walks straight in!
  const cz = mZ - 17;
  const vx0 = mX - 6;
  const vx1 = mX + 6;
  const vz0 = cz - 5;
  const vz1 = cz + 5;
  for (let lz = vz1 + 1; lz <= vz1 + 2; lz++) {
    for (let dx = -2; dx <= 2; dx++) {
      world.setBlock(mX + dx, vaultY - 1, lz, BLOCK_IDS.POURED_CONCRETE, false);
      for (let hy = 0; hy <= 5; hy++) {
        world.setBlock(mX + dx, vaultY + hy, lz, BLOCK_IDS.AIR, false);
      }
    }
  }

  // Subterranean Continuity Vault Reactor Containment Hall
  for (let y = vaultY - 1; y <= vaultY + 6; y++) {
    for (let x = vx0; x <= vx1; x++) {
      for (let z = vz0; z <= vz1; z++) {
        const isShell = y === vaultY - 1 || y === vaultY + 6 || x === vx0 || x === vx1 || z === vz0 || z === vz1;
        if (!isShell) {
          world.setBlock(x, y, z, BLOCK_IDS.AIR, false);
          continue;
        }
        // Symmetrical 3-wide blast doorway (doorRenderer renders 2 wide 0.75m blast leaves!)
        if (z === vz1 && Math.abs(x - mX) <= 1 && y >= vaultY && y <= vaultY + 4) {
          world.setBlock(x, y, z, BLOCK_IDS.VAULT_BLAST_DOOR_CLOSED, false);
          continue;
        }
        const isCoolantBasin = y === vaultY - 1 && Math.abs(x - mX) <= 2 && Math.abs(z - cz) <= 2 && !(x === mX && z === cz);
        world.setBlock(
          x,
          y,
          z,
          isCoolantBasin ? BLOCK_IDS.NUCLEAR_SLUDGE : BLOCK_IDS.VAULT_STEEL_WALL,
          false,
        );
      }
    }
  }

  // Reactor core column, containment drums, lighting & vault equipment
  world.setBlock(mX, vaultY, cz, BLOCK_IDS.ROLL_FRONT_URANIUM_ORE, false);
  world.setBlock(mX - 4, vaultY, cz - 3, BLOCK_IDS.URANIUM_WASTE_DRUM, false);
  world.setBlock(mX + 4, vaultY, cz + 2, BLOCK_IDS.URANIUM_WASTE_DRUM, false);
  world.setBlock(mX + 4, vaultY, cz - 3, BLOCK_IDS.EXPLOSIVE_FUEL_BARREL, false);
  world.setBlock(mX - 4, vaultY, cz + 3, BLOCK_IDS.RELOADING_BENCH, false);
  world.setBlockFacing(mX - 4, vaultY, cz + 3, 2);
  world.setBlock(mX - 2, vaultY + 5, cz - 2, BLOCK_IDS.FLUORESCENT_LIGHT_BLOCK, false);
  world.setBlock(mX + 2, vaultY + 5, cz + 2, BLOCK_IDS.FLUORESCENT_LIGHT_BLOCK, false);

  ctx.registerContainer(
    makeContainer('vault_locker', 'Reactor Continuity Supply Locker', (mX - 4) * VOXEL_SIZE, vaultY * VOXEL_SIZE, (cz + 1) * VOXEL_SIZE, Math.PI * 0.5, 'vault'),
  );
  ctx.registerContainer(
    makeContainer('rad_barrel', 'Sealed Reactor Coolant Core Crate', (mX + 2) * VOXEL_SIZE, vaultY * VOXEL_SIZE, (cz - 2) * VOXEL_SIZE, 0.3, 'nuclear'),
  );
  ctx.registerGhoulCave(mX * VOXEL_SIZE, vaultY * VOXEL_SIZE, cz * VOXEL_SIZE);
}

/**
 * 9. Roadside Broken Ambulance (for Carol's Medicine Quest & trauma medical looting!)
 */
export function stampRoadsideAmbulance(ctx: StructureContext, ax: number, az: number): void {
  const { world } = ctx;
  const baseY = ctx.sampleHeight(ax, az) + 1;
  ctx.levelPad(ax - 5, az - 5, ax + 5, az + 5, baseY, 10, BLOCK_IDS.CRACKED_ASPHALT);
  for (let dx = -4; dx <= 4; dx++) {
    for (let dz = -2; dz <= 2; dz++) {
      world.setBlock(ax + dx, baseY - 1, az + dz, BLOCK_IDS.CRACKED_ASPHALT, false);
    }
  }
  const wx = ax * VOXEL_SIZE;
  const wy = baseY * VOXEL_SIZE;
  const wz = az * VOXEL_SIZE;
  ctx.registerProp(makeProp('broken_ambulance', wx, wy, wz, 0.35, 'Wrecked County Ambulance #4'));
  ctx.registerContainer(
    makeContainer('ambulance_med', 'Ambulance Trauma Med Cabinet', wx + 1.8, wy, wz + 0.6, 0.35, 'medical'),
  );
  ctx.registerProp(makeProp('street_sign', wx - 3.2, wy, wz - 2.0, 0.1, 'RT 9'));
  ctx.registerPoi({
    name: 'Wrecked County Ambulance #4',
    x: wx,
    y: wy,
    z: wz,
    role: 'Roadside Emergency Medical Supplies',
    kind: 'ambulance',
  });
}
