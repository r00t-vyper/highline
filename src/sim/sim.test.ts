import assert from 'node:assert/strict';
import test from 'node:test';
import {
  computeShotAcoustics,
  spawnFirearmProjectiles,
  stepBallistics,
} from './ballistics';
import {
  BLOCK_IDS,
  EXPECTED_CATEGORY_COUNTS,
  MASTER_CATALOG,
  getBlockBreakTimeSec,
  getCatalogItemByCode,
  validateMasterCatalog,
} from './catalog';
import {
  applyMedicalTreatment,
  applyPlayerTrauma,
  createInitialCharacter,
  getAccuracyBloomFactor,
  stepCharacterBiometrics,
  stepCharacterPhysics,
} from './character';
import {
  CRAFTING_RECIPES,
  canAffordRecipe,
  createStartingPouch,
  deductRecipeCost,
} from './crafting';
import {
  ALL_INFECTED_ARCHETYPES,
  INFECTED_ARCHETYPES,
  applyInfectedBallisticHit,
  spawnWyomingInfected,
  stepInfectedAI,
} from './infected';
import {
  addItemToGrid,
  createEmptyGrid,
  createStarterInventory,
  makeBlockInventoryItem,
  transferBetweenSlotGrids,
} from './inventory';
import { getItemIconUrl } from './itemIcons';
import {
  addSkillXp,
  createInitialEquipables,
  createInitialSkills,
  getEnduranceModifiers,
  getMoonPhase,
} from './progression';
import { VoxelPropagationSystem } from './propagation';
import { notifyRaidersOfGunshot, spawnRaidersAtCamps, stepRaidersAI } from './raiders';
import { spawnFrontierTownNpcs, stepTownNpcsCombat } from './npcs';
import {
  loadCharacterProfiles,
  loadWorldSlots,
  saveCharacterProfile,
  saveWorldSlot,
} from './saves';
import { solveStructuralCollapse } from './structuralPhysics';
import { HalfVoxelWorld, VOXEL_SIZE, WORLD_VY } from './voxelWorld';
import { spawnWyomingWildlife } from './wildlife';
import { createInitialClimate, generateWyomingWorld } from './worldGen';
import { rollInfectedCorpseLoot } from './worldLoot';
import {
  WYTEX_MAGIC,
  WYTEX_TILE_COUNT,
  WYTEX_TILE_RES,
  buildWyomingWytexBinary,
  decodeWytexBinary,
  evaluateWytexSurface,
} from './wytex';

test('2,000-item Master Catalog passes strict schema, category & ballistic KE validation', () => {
  const report = validateMasterCatalog(MASTER_CATALOG);
  assert.equal(report.valid, true, `Catalog errors: ${report.errors.join('; ')}`);
  assert.equal(report.totalCount, 2000);
  for (const [cat, count] of Object.entries(EXPECTED_CATEGORY_COUNTS)) {
    assert.equal(report.countsByCategory[cat as keyof typeof EXPECTED_CATEGORY_COUNTS], count);
  }
});

test('Proprietary .wytex 104-tile RGBA binary packs, decodes, supports Fancy alpha cutouts & translucent glass', () => {
  const bin = buildWyomingWytexBinary();
  const dec = decodeWytexBinary(bin);
  assert.equal(dec.header.magic, WYTEX_MAGIC);
  assert.equal(dec.header.tileResolution, WYTEX_TILE_RES);
  assert.equal(dec.header.tileCount, WYTEX_TILE_COUNT);
  assert.equal(WYTEX_TILE_COUNT, 104);
  assert.equal(dec.lut.length, 256 * 3);

  const dry = evaluateWytexSurface(dec, 1, 4, 4, {
    wetness: 0, snowDust: 0, fireChar: 0, bloodSplatter: 0, isUpwardFace: true,
  });
  const wet = evaluateWytexSurface(dec, 1, 4, 4, {
    wetness: 1, snowDust: 0, fireChar: 0, bloodSplatter: 0, isUpwardFace: true,
  });
  const snowy = evaluateWytexSurface(dec, 1, 4, 4, {
    wetness: 0, snowDust: 1, fireChar: 0, bloodSplatter: 0, isUpwardFace: true,
  });
  assert.ok(wet.r < dry.r, 'Wet porous sandstone must darken albedo');
  assert.ok(wet.roughness < dry.roughness, 'Wet surface must reduce roughness');
  assert.ok(snowy.b > dry.b, 'Upward snow dusting must brighten surface toward snow');

  // Verify Fancy Conifer Needles (tile 16) has real transparent alpha cutout holes AND opaque needles
  let transparentCount = 0;
  let opaqueCount = 0;
  for (let y = 0; y < WYTEX_TILE_RES; y++) {
    for (let x = 0; x < WYTEX_TILE_RES; x++) {
      const px = evaluateWytexSurface(dec, 16, x, y, {
        wetness: 0, snowDust: 0, fireChar: 0, bloodSplatter: 0, isUpwardFace: true,
      });
      if (px.a === 0) transparentCount++;
      else opaqueCount++;
    }
  }
  assert.ok(transparentCount > 25 && opaqueCount > 80, 'Fancy leaves must mix transparent sky holes and solid needles');

  // Verify Clear Window Glass (tile 43) has translucent center pixel (0 < a < 255)
  const glassPx = evaluateWytexSurface(dec, 43, 8, 8, {
    wetness: 0, snowDust: 0, fireChar: 0, bloodSplatter: 0, isUpwardFace: false,
  });
  assert.ok(glassPx.a > 20 && glassPx.a < 220, `Glass interior must be translucent, got alpha=${glassPx.a}`);
});

test('Structural load solver detaches unsupported 0.5m roof when load-bearing posts are destroyed', () => {
  const world = new HalfVoxelWorld();
  for (let x = 10; x <= 16; x++) {
    for (let z = 10; z <= 16; z++) {
      world.setBlock(x, 2, z, BLOCK_IDS.WIND_RIVER_GRANITE, false);
    }
  }
  for (let y = 3; y <= 5; y++) {
    world.setBlock(11, y, 11, BLOCK_IDS.PINE_TIMBER_POST, false);
    world.setBlock(15, y, 11, BLOCK_IDS.PINE_TIMBER_POST, false);
  }
  for (let x = 11; x <= 15; x++) {
    world.setBlock(x, 6, 11, BLOCK_IDS.CEDAR_SHINGLE_ROOF, false);
  }

  world.setBlock(11, 3, 11, BLOCK_IDS.AIR, false);
  world.setBlock(15, 3, 11, BLOCK_IDS.AIR, false);

  const res = solveStructuralCollapse(world, [
    { vx: 11, vy: 3, vz: 11 },
    { vx: 15, vy: 3, vz: 11 },
  ]);
  assert.ok(res.detachedBodies.length >= 1, 'Expected at least 1 detached compound rigid body');
  assert.ok(res.fracturedVoxels >= 7, `Expected unsupported roof & post voxels detached, got ${res.fracturedVoxels}`);
  assert.equal(world.getBlock(13, 6, 11), BLOCK_IDS.AIR);
});

test('Minecraft-style water flow spreads laterally and cascades down ledges; foliage pops & leaves decay when unsupported', () => {
  const world = new HalfVoxelWorld();
  const prop = new VoxelPropagationSystem();
  // Create elevated stone ledge at y = 6, air below
  for (let x = 10; x <= 14; x++) {
    for (let z = 10; z <= 14; z++) {
      world.setBlock(x, 6, z, BLOCK_IDS.WIND_RIVER_GRANITE, false);
    }
  }
  // Place source water block on ledge (automatically enqueues waterFlowQueue)
  world.setBlock(12, 7, 12, BLOCK_IDS.SNOWMELT_WATER, true);
  for (let i = 0; i < 12; i++) prop.stepWaterFlow(world, 0.25);
  assert.equal(world.getBlock(13, 7, 12), BLOCK_IDS.SNOWMELT_WATER, 'Water must spread laterally onto adjacent ledge voxel');
  assert.ok(world.getWaterLevel(13, 7, 12) < 7, 'Spread water must have lower waterLevel than source');
  assert.equal(world.getBlock(15, 6, 12), BLOCK_IDS.SNOWMELT_WATER, 'Water reaching ledge edge must cascade downward as a waterfall');

  // Foliage support pop: place grass on loam, break loam -> grass must immediately pop!
  world.setBlock(20, 6, 20, BLOCK_IDS.HIGH_PLAINS_LOAM, false);
  world.setBlock(20, 7, 20, BLOCK_IDS.BIG_SAGEBRUSH, false);
  const dmg = world.damageBlock(20, 6, 20, 500);
  assert.equal(dmg.broken, true);
  assert.equal(world.getBlock(20, 7, 20), BLOCK_IDS.AIR, 'Unsupported foliage above broken soil must pop immediately');

  // Tree leaf decay when log trunk is broken
  world.setBlock(26, 6, 26, BLOCK_IDS.LODGEPOLE_LOG, false);
  world.setBlock(26, 7, 26, BLOCK_IDS.LODGEPOLE_NEEDLES, false);
  world.damageBlock(26, 6, 26, 500);
  for (let i = 0; i < 12; i++) prop.stepLeafDecayAndRegrowth(world, 1.5);
  assert.equal(world.getBlock(26, 7, 26), BLOCK_IDS.AIR, 'Orphaned tree leaves must decay after supporting log is destroyed');
});

test('Beer-Lambert radiation attenuation drops sharply behind 0.5m lead shielding vs open air', () => {
  const world = new HalfVoxelWorld();
  const prop = new VoxelPropagationSystem();
  world.setBlock(20, 10, 20, BLOCK_IDS.ROLL_FRONT_URANIUM_ORE, false);

  const probeX = 24.5 * VOXEL_SIZE;
  const probeY = 10.5 * VOXEL_SIZE;
  const probeZ = 20.5 * VOXEL_SIZE;

  const openAirDose = prop.sampleRadiationMsvH(world, probeX, probeY, probeZ);
  assert.ok(openAirDose > 1.0);

  world.setBlock(22, 10, 20, BLOCK_IDS.LEAD_SHIELDING_BLOCK, false);
  world.setBlock(23, 10, 20, BLOCK_IDS.LEAD_SHIELDING_BLOCK, false);

  const shieldedDose = prop.sampleRadiationMsvH(world, probeX, probeY, probeZ);
  assert.ok(shieldedDose < openAirDose * 0.1);
});

test('Ballistics: .30-06 penetrates pine, shatters glass, subsonic .300 BLK suppresses crack, and armor stops lower AP', () => {
  const rifle = getCatalogItemByCode('wpn_ranch_3006_bolt')!.firearm!;
  const subCarbine = getCatalogItemByCode('wpn_300blk_suppressed')!.firearm!;
  const shotgun = getCatalogItemByCode('wpn_12ga_pump')!.firearm!;

  const rifleAc = computeShotAcoustics(rifle, 5);
  const subAc = computeShotAcoustics(subCarbine, 5);
  assert.equal(rifleAc.hasSupersonicCrack, true);
  assert.equal(subAc.hasSupersonicCrack, false);
  assert.ok(subAc.muzzleReportDb < rifleAc.muzzleReportDb - 20);

  const world = new HalfVoxelWorld();
  world.setBlock(20, 10, 20, BLOCK_IDS.PINE_LUMBER_WALL, false);
  const projs = spawnFirearmProjectiles(rifle, 18 * VOXEL_SIZE, 10.5 * VOXEL_SIZE, 20.5 * VOXEL_SIZE, 1, 0, 0, 5, 0);
  const events = stepBallistics(projs, world, [], 0, 0, 0.02);
  assert.ok(events.some((e) => e.type === 'voxel_penetrate'));

  // Test translucent glass shattering
  world.setBlock(20, 12, 20, BLOCK_IDS.GLASS_CLEAR, false);
  const gProjs = spawnFirearmProjectiles(rifle, 18 * VOXEL_SIZE, 12.5 * VOXEL_SIZE, 20.5 * VOXEL_SIZE, 1, 0, 0, 5, 0);
  const gEvents = stepBallistics(gProjs, world, [], 0, 0, 0.02);
  assert.ok(gEvents.some((e) => e.type === 'glass_shatter'), 'Shooting glass block must shatter it');

  const infectedList = spawnWyomingInfected(world, 32, 32, 430720);
  const sheriff = infectedList.find((i) => i.archetype === 'county_sheriff') ?? infectedList[0];
  const guard = infectedList.find((i) => i.archetype === 'national_guard') ?? infectedList[1];
  sheriff.archetype = 'county_sheriff';
  guard.archetype = 'national_guard';

  assert.equal(applyInfectedBallisticHit(sheriff, 'torso', 290, 1, 1, 0).stoppedByArmor, true);
  assert.equal(applyInfectedBallisticHit(guard, 'torso', 1650, 3, 1, 0).stoppedByArmor, true);
  assert.equal(applyInfectedBallisticHit(sheriff, 'head', 3500, 4, 1, 0).stoppedByArmor, false);
  assert.ok(shotgun.pellets && shotgun.pellets >= 6);
});

test('Zombie AI uses Directional FOV cones, full 3D collidesBox mesh awareness, and never teleports onto roofs', () => {
  const world = new HalfVoxelWorld();
  for (let x = 20; x <= 44; x++) {
    for (let z = 20; z <= 44; z++) {
      world.setBlock(x, 4, z, BLOCK_IDS.HIGH_PLAINS_LOAM, false);
    }
  }
  // Build a solid roof overhang above y = 10
  for (let x = 24; x <= 30; x++) {
    for (let z = 24; z <= 30; z++) {
      world.setBlock(x, 10, z, BLOCK_IDS.PINE_LUMBER_WALL, false);
    }
  }

  const groundY = 5 * VOXEL_SIZE; // 2.5m
  const localFloor = world.getLocalFloorHeight(27 * VOXEL_SIZE, groundY, 27 * VOXEL_SIZE, VOXEL_SIZE * 1.5);
  assert.equal(localFloor, groundY, 'Local floor under roof must stay at ground level, never snapping onto roof!');

  // Test Directional FOV Vision: player standing 10m BEHIND zombie should NOT trigger chase
  const player = createInitialCharacter(30 * VOXEL_SIZE, groundY, 27 * VOXEL_SIZE);
  const climate = createInitialClimate('clear');
  const zList = spawnWyomingInfected(world, 32, 32, 430720).slice(0, 1);
  zList[0].x = 20 * VOXEL_SIZE + 10; // 10m +X from x=20
  zList[0].x = 40 * VOXEL_SIZE; // 5m East of player (+X)
  zList[0].y = groundY;
  zList[0].z = 27 * VOXEL_SIZE;
  zList[0].yaw = Math.PI * 0.5; // Looking +X (AWAY from player who is at -X!)
  zList[0].state = 'idle';
  zList[0].alertTimer = 0;

  stepInfectedAI(zList, player, world, climate, [], [], 0.1, true);
  assert.equal(zList[0].state, 'idle', 'Zombie facing AWAY from player at 5m must NOT see player behind its back');

  // Now turn zombie to face directly AT player (-X) -> must immediately spot & enter chase!
  zList[0].yaw = -Math.PI * 0.5;
  stepInfectedAI(zList, player, world, climate, [], [], 0.1, true);
  assert.equal(zList[0].state, 'chase', 'Zombie facing directly at player in FOV cone must spot & chase');

  // Test walking under roof overhang without teleporting upward
  zList[0].x = 25 * VOXEL_SIZE;
  zList[0].y = groundY;
  zList[0].z = 27 * VOXEL_SIZE;
  zList[0].state = 'chase';
  zList[0].targetX = player.x;
  zList[0].targetZ = player.z;
  for (let i = 0; i < 30; i++) {
    stepInfectedAI(zList, player, world, climate, [], [], 0.05, false);
  }
  assert.ok(zList[0].y < groundY + 0.6, `Zombie must walk under roof without teleporting upward (y=${zList[0].y})`);

  // Test full 3D collidesBox & open-door raycast
  world.setBlock(35, 5, 35, BLOCK_IDS.PINE_DOOR_OPEN, false);
  assert.equal(world.collidesBox(35.5 * VOXEL_SIZE, 5.2 * VOXEL_SIZE, 35.5 * VOXEL_SIZE, 0.25, 1.6), false, 'Open door must be walkable');
  const openDoorHit = world.raycast(33.5 * VOXEL_SIZE, 5.5 * VOXEL_SIZE, 35.5 * VOXEL_SIZE, 1, 0, 0, 4, true, true);
  assert.equal(openDoorHit?.blockId, BLOCK_IDS.PINE_DOOR_OPEN, 'Raycast with includeOpenDoors=true must hit open door so player can close it');
});

test('Unlimited infinite Wyoming world streams negative & positive chunks, spaces zombies out, and spawns 4 sparse sky birds', () => {
  assert.equal(WORLD_VY, 64);

  const genA = generateWyomingWorld(430720, 'clear');
  const genB = generateWyomingWorld(430720, 'clear');

  assert.equal(genA.spawn.x, genB.spawn.x);
  assert.equal(genA.spawn.y, genB.spawn.y);
  assert.ok(genA.pois.length >= 2, `Expected procedural infinite POIs near spawn, got ${genA.pois.length}`);

  // Wall decals must all sit directly adjacent to solid walls (zero floating decals!)
  for (const d of genA.wallDecals) {
    const wallVx = Math.floor((d.x - d.nx * 0.35) / VOXEL_SIZE);
    const wallVy = Math.floor(d.y / VOXEL_SIZE);
    const wallVz = Math.floor((d.z - d.nz * 0.35) / VOXEL_SIZE);
    assert.equal(
      genA.world.isSolid(wallVx, wallVy, wallVz),
      true,
      `Floating wall decal detected: ${d.id} at (${d.x},${d.y},${d.z})`,
    );
  }

  // Verify true unlimited negative & distant positive coordinate streaming!
  genA.streamAround(-240, -180, 3, 12);
  const negGround = genA.world.getGroundHeightAt(-240, -180);
  assert.ok(negGround > 1.0 && negGround < 30.0, `Expected valid terrain at negative coords (-240,-180), got y=${negGround}`);

  const svx = Math.floor(genA.spawn.x / VOXEL_SIZE);
  const svy = Math.floor((genA.spawn.y + 1.0) / VOXEL_SIZE);
  const svz = Math.floor(genA.spawn.z / VOXEL_SIZE);
  assert.equal(genA.world.isSolid(svx, svy, svz), false, 'Player spawn must be open air');

  // Verify sparse spaced-out zombie spawns (>= 65m safe buffer around plane crash, >= 20m apart!)
  assert.equal(ALL_INFECTED_ARCHETYPES.length, 11);
  assert.equal(INFECTED_ARCHETYPES.uranium_ghoul.label, 'Vault Security Ghoul');
  const spawned = spawnWyomingInfected(genA.world, genA.spawn.x, genA.spawn.z, genA.seed);
  assert.ok(spawned.length >= 4 && spawned.length <= 7, `Expected sparse 4..7 zombies, got ${spawned.length}`);
  assert.equal(INFECTED_ARCHETYPES.national_guard.torsoArmorClass, 4);
  for (let i = 0; i < spawned.length; i++) {
    const z = spawned[i];
    const d = Math.hypot(z.x - genA.spawn.x, z.z - genA.spawn.z);
    assert.ok(d >= 65, `Zombie ${z.archetype} spawned inside 65m crash safe buffer (${d.toFixed(1)}m < 65m)`);
    for (let j = i + 1; j < spawned.length; j++) {
      const pairD = Math.hypot(z.x - spawned[j].x, z.z - spawned[j].z);
      assert.ok(pairD >= 20, `Zombies clustered too closely (${pairD.toFixed(1)}m < 20m)`);
    }
  }

  // Verify ground pickupable guns & supply loot + zombie corpse looting
  assert.ok(genA.worldLoot.length >= 6, `Expected world loot pickups, got ${genA.worldLoot.length}`);
  assert.ok(
    genA.worldLoot.some((l) => l.kind === 'gun' && Boolean(l.weaponCode)),
    'Expected at least one pickupable firearm on the ground near starting landmarks',
  );
  const corpseLoot = rollInfectedCorpseLoot('national_guard', 430720);
  assert.ok(corpseLoot.ammoRounds > 0 && corpseLoot.summary.length > 0, 'Corpse looting must grant ammo/supplies');

  // Verify ZERO trees spawned inside the starting Timber Ranch house interior!
  const ranchPoi = genA.pois.find((p) => p.kind === 'ranch');
  if (ranchPoi) {
    const rvx = Math.floor(ranchPoi.x / VOXEL_SIZE);
    const rvz = Math.floor(ranchPoi.z / VOXEL_SIZE);
    const rvy = Math.floor(ranchPoi.y / VOXEL_SIZE);
    let treeInside = 0;
    for (let dx = -5; dx <= 5; dx++) {
      for (let dz = -4; dz <= 4; dz++) {
        for (let dy = 1; dy <= 8; dy++) {
          const b = genA.world.getBlock(rvx + dx, rvy + dy, rvz + dz);
          if (b === BLOCK_IDS.LODGEPOLE_LOG || b === BLOCK_IDS.QUAKING_ASPEN_LOG || b === BLOCK_IDS.LODGEPOLE_NEEDLES) {
            treeInside++;
          }
        }
      }
    }
    assert.equal(treeInside, 0, `Found ${treeInside} tree voxels inside starting Ranch House!`);
  }

  // Wildlife & sparse sky birds (3..6 birds)
  const eco = spawnWyomingWildlife(genA.world, genA.seed, genA.spawn.x, genA.spawn.z);
  assert.ok(eco.animals.length >= 12, 'Expected biome-matched wildlife herds');
  assert.ok(eco.birds.length >= 3 && eco.birds.length <= 6, `Expected 3..6 sparse sky birds, got ${eco.birds.length}`);

  // Crafting pouch & workbench recipes validate
  const pouch = createStartingPouch();
  const pineDoorRecipe = CRAFTING_RECIPES.find((r) => r.id === 'carp_pine_door')!;
  assert.equal(canAffordRecipe(pouch, pineDoorRecipe), true);
  assert.equal(deductRecipeCost(pouch, pineDoorRecipe), true);

  // Character physics: ZERO erratic bounce standing on flat ground + smooth crouch drop!
  const flatWorld = new HalfVoxelWorld();
  for (let x = 0; x <= 20; x++) {
    for (let z = 0; z <= 20; z++) {
      flatWorld.setBlock(x, 4, z, BLOCK_IDS.HIGH_PLAINS_LOAM, false);
    }
  }
  const startY = 5 * VOXEL_SIZE;
  const steadyPlayer = createInitialCharacter(10 * VOXEL_SIZE, startY, 10 * VOXEL_SIZE);
  for (let f = 0; f < 60; f++) {
    stepCharacterPhysics(
      steadyPlayer,
      { moveForward: 0, moveRight: 0, sprint: false, jumpJustPressed: false, jumpHeld: false, leanTarget: 0, stanceTarget: 'stand' },
      flatWorld,
      1 / 60,
    );
    assert.equal(steadyPlayer.grounded, true, `Player lost grounded contact on flat floor at frame ${f}`);
    assert.ok(Math.abs(steadyPlayer.y - startY) < 0.001, `Player bounced erratically at frame ${f}: y=${steadyPlayer.y}`);
  }

  // Dynamic 0.25m terrain slabs: +1 natural slope gets a 0.25m mid-step, man-made structure does NOT!
  flatWorld.setBlock(14, 5, 10, BLOCK_IDS.HIGH_PLAINS_LOAM, false);
  const slabId = flatWorld.getDynamicTerrainSlabBlock(13, 5, 10);
  assert.equal(slabId, BLOCK_IDS.HIGH_PLAINS_LOAM, 'Natural +1 terrain step must auto-generate a 0.25m dynamic terrain slab');
  const slabTopY = flatWorld.getSupportFloorY(13.5 * VOXEL_SIZE, 5.6 * VOXEL_SIZE, 10.5 * VOXEL_SIZE, 0.12);
  assert.equal(slabTopY, 5.5 * VOXEL_SIZE, `Expected 0.25m slab top at ${5.5 * VOXEL_SIZE}m, got ${slabTopY}m`);

  flatWorld.setBlock(6, 5, 10, BLOCK_IDS.POURED_CONCRETE, false);
  assert.equal(flatWorld.getDynamicTerrainSlabBlock(5, 5, 10), BLOCK_IDS.AIR, 'Man-made concrete walls must NOT produce terrain slabs');

  // Crouching smoothly lowers eye height & reduces stealth visibility
  const player = createInitialCharacter(genA.spawn.x, genA.spawn.y, genA.spawn.z);
  const climate = createInitialClimate('blizzard');
  for (let i = 0; i < 25; i++) {
    stepCharacterPhysics(
      player,
      { moveForward: 0, moveRight: 0, sprint: false, jumpJustPressed: false, jumpHeld: false, leanTarget: 1, stanceTarget: 'crouch' },
      genA.world,
      0.04,
    );
  }
  assert.ok(player.lean > 0);
  assert.ok(player.eyeHeight < 1.05, `Crouching must smoothly lower eyeHeight below 1.05m, got ${player.eyeHeight}`);
  assert.ok(player.stealthVisibility < 0.75, 'Crouching must reduce stealth visibility');

  applyPlayerTrauma(player, 'leftArm', 30, 0.8);
  stepCharacterBiometrics(player, climate, 0, 0, genA.world, 1.0);
  assert.ok(player.bio.bloodMl < 5000);
  applyMedicalTreatment(player, 'bandage');
  assert.ok(player.bio.zones.leftArm.bleeding < 0.2);
});

test('EFT Split-Grid stacks blocks into 1 slot up to 64, progressive block break time scales with tools, and canopy collapses immediately', () => {
  const starter = createStarterInventory(12);
  assert.equal(starter.slots[0]?.meleeId, 'crowbar', 'Crash survivor starts with Crowbar');

  const logBlock = makeBlockInventoryItem(BLOCK_IDS.LODGEPOLE_LOG, 20)!;
  const logBlockMore = makeBlockInventoryItem(BLOCK_IDS.LODGEPOLE_LOG, 24)!;
  addItemToGrid(starter.slots, logBlock);
  addItemToGrid(starter.slots, logBlockMore);

  const matchingSlots = starter.slots.filter((s) => s?.blockId === BLOCK_IDS.LODGEPOLE_LOG);
  assert.equal(matchingSlots.length, 1, 'Broken blocks of same type must stack into 1 inventory slot');
  assert.equal(matchingSlots[0]?.quantity, 44);

  const chestGrid = createEmptyGrid(12);
  const moved = transferBetweenSlotGrids(starter.slots, starter.slots.indexOf(matchingSlots[0]), chestGrid, 0);
  assert.equal(moved, true);
  assert.equal(chestGrid[0]?.quantity, 44);

  const graniteHand = getBlockBreakTimeSec(BLOCK_IDS.WIND_RIVER_GRANITE, 'empty_hand', 0);
  const granitePick = getBlockBreakTimeSec(BLOCK_IDS.WIND_RIVER_GRANITE, 'pickaxe', 5);
  assert.ok(granitePick < graniteHand * 0.4, 'Pickaxe + skill must dramatically speed stone breaking');

  const w = new HalfVoxelWorld();
  w.setBlock(10, 5, 10, BLOCK_IDS.LODGEPOLE_LOG, false);
  w.setBlock(10, 6, 10, BLOCK_IDS.LODGEPOLE_NEEDLES, false);
  w.setBlock(11, 6, 10, BLOCK_IDS.LODGEPOLE_NEEDLES, false);
  const res = w.damageBlock(10, 5, 10, 500);
  assert.equal(res.broken, true);
  assert.ok(res.collapsedLeaves >= 2, 'Orphaned tree canopy must collapse immediately when trunk log breaks');
  assert.equal(w.getBlock(10, 6, 10), BLOCK_IDS.AIR);
  assert.equal(w.getBlock(11, 6, 10), BLOCK_IDS.AIR);
});

test('Skills, low-start Endurance, Full Moon 1.5x zombie HP, ~2s sprint bloom, raiders hearing, explosion -> BURNT_CROP & separate saves', () => {
  // Low-start endurance scaling + moon phase
  const skills = createInitialSkills();
  const baseEnd = getEnduranceModifiers(skills.endurance.level);
  assert.ok(baseEnd.maxBreathSec <= 13, 'Fresh survivor starts with short underwater breathhold');
  addSkillXp(skills, 'endurance', 600);
  const trainedEnd = getEnduranceModifiers(skills.endurance.level);
  assert.ok(trainedEnd.runSpeedMult > baseEnd.runSpeedMult);
  assert.ok(trainedEnd.maxBreathSec > baseEnd.maxBreathSec);

  const fullMoon = getMoonPhase(4);
  assert.equal(fullMoon.isFullMoon, true);
  assert.equal(fullMoon.zombieHpMult, 1.5);
  assert.equal(fullMoon.wolfHowlMult, 2.2);

  const equip = createInitialEquipables();
  assert.equal(equip.watchEquipped, false);

  // ~2s post-sprint accuracy bloom decay (0 = settled, 1.25 = max sprint bloom)
  const flatWorld = new HalfVoxelWorld();
  for (let x = 0; x <= 20; x++) for (let z = 0; z <= 20; z++) flatWorld.setBlock(x, 4, z, BLOCK_IDS.HIGH_PLAINS_LOAM, false);
  const p = createInitialCharacter(10 * VOXEL_SIZE, 5 * VOXEL_SIZE, 10 * VOXEL_SIZE);
  for (let i = 0; i < 6; i++) {
    stepCharacterPhysics(p, { moveForward: 1, moveRight: 0, sprint: true, jumpJustPressed: false, jumpHeld: false, leanTarget: 0, stanceTarget: 'stand' }, flatWorld, 0.08);
  }
  const bloomSprint = getAccuracyBloomFactor(p);
  assert.ok(bloomSprint > 0.6, `Sprinting must raise accuracy bloom (got ${bloomSprint})`);
  for (let i = 0; i < 20; i++) {
    stepCharacterPhysics(p, { moveForward: 0, moveRight: 0, sprint: false, jumpJustPressed: false, jumpHeld: false, leanTarget: 0, stanceTarget: 'stand' }, flatWorld, 0.12);
  }
  const bloomRested = getAccuracyBloomFactor(p);
  assert.ok(bloomRested < bloomSprint && bloomRested <= 0.05, `Accuracy bloom must settle within ~2s after stopping sprint (got ${bloomRested})`);

  // Explosive fuel barrel turns CANNABIS_CROP -> BURNT_CROP
  flatWorld.setBlock(12, 5, 12, BLOCK_IDS.EXPLOSIVE_FUEL_BARREL, false);
  flatWorld.setBlock(14, 5, 12, BLOCK_IDS.CANNABIS_CROP, false);
  const boom = flatWorld.detonateExplosion(12, 5, 12, 4);
  assert.equal(boom.burntCrops, 1);
  assert.equal(flatWorld.getBlock(14, 5, 12), BLOCK_IDS.BURNT_CROP);

  // Raiders realistic 30-block gunshot hearing
  const raiders = spawnRaidersAtCamps(flatWorld, [{ x: 30, z: 30, count: 1 }]);
  assert.equal(raiders[0].state, 'patrol');
  const alertedFar = notifyRaidersOfGunshot(raiders, 90, 90, false);
  assert.equal(alertedFar, 0, 'Gunshot > 30 blocks away must not omnisciently alert raiders');
  const alertedNear = notifyRaidersOfGunshot(raiders, 35, 35, false);
  assert.equal(alertedNear, 1, 'Unsuppressed gunshot within 30 blocks must alert raiders');
  assert.notEqual(raiders[0].state, 'patrol');

  // Hemp recipes exist & validate
  const hempJoint = CRAFTING_RECIPES.find((r) => r.id === 'hand_rolled_joint');
  const cbdOil = CRAFTING_RECIPES.find((r) => r.id === 'cook_cbd_oil');
  assert.ok(hempJoint && cbdOil, 'Hemp Rolled Joint and CBD Oil recipes must be registered');

  // Separate Character & World saves (in memory localStorage mock if Node)
  if (typeof globalThis.localStorage !== 'undefined') {
    saveCharacterProfile({
      id: 'char_test',
      name: 'Test Survivor',
      savedAtIso: new Date().toISOString(),
      bio: p.bio,
      skills,
      equipables: equip,
      inventory: createStarterInventory(12),
      pouch: createStartingPouch(),
      ownedWeaponCodes: [],
      ammoReserves: {},
      psilocybinPermanentBonus: 0,
    });
    saveWorldSlot({
      id: 'world_test',
      name: 'Test Valley',
      savedAtIso: new Date().toISOString(),
      seed: 123,
      startingBiome: 'conifer_forest',
      weatherPreset: 'clear',
      dayCount: 1,
      timeOfDay: 0.4,
      playerX: 0,
      playerY: 5,
      playerZ: 0,
      playerYaw: 0,
      discoveredChunks: [],
      discoveredPoiIds: [],
      completedQuestIds: [],
      activeQuestIds: [],
      voxelDeltas: [],
    });
    assert.ok(loadCharacterProfiles().length >= 1);
    assert.ok(loadWorldSlots().length >= 1);
  }
});

test('Afternoon 14:30 start, crash safe wildlife buffer, roof stairs facing, grounded campfires, mutual AI combat & pixel item icons', () => {
  // Default clear climate begins at 14:30 Afternoon
  const afternoon = createInitialClimate('clear');
  assert.equal(afternoon.timeOfDayHours, 14.5, 'Default clear climate must start at 14.5 (14:30 Afternoon)');

  // Architectural roof stairs & picket fence registered cleanly
  assert.ok(BLOCK_IDS.WHITE_PICKET_FENCE > 0);
  assert.ok(BLOCK_IDS.CEDAR_ROOF_STAIRS > 0);
  assert.ok(BLOCK_IDS.SLATE_ROOF_STAIRS > 0);

  const w = new HalfVoxelWorld();
  for (let x = 0; x <= 40; x++) {
    for (let z = 0; z <= 40; z++) {
      w.setBlock(x, 4, z, BLOCK_IDS.HIGH_PLAINS_LOAM, false);
    }
  }

  // Block facing orientation preserves directional values (0..3)
  w.setBlock(10, 5, 10, BLOCK_IDS.CEDAR_ROOF_STAIRS, false);
  w.setBlockFacing(10, 5, 10, 2);
  assert.equal(w.getBlockFacing(10, 5, 10), 2);

  // Crash safe zone excludes predators (wolves & giant spiders) within 65m
  const gen = generateWyomingWorld(430720, 'clear');
  const wildlife = spawnWyomingWildlife(gen.world, gen.seed, gen.spawn.x, gen.spawn.z);
  for (const a of wildlife.animals) {
    if (a.species === 'timber_wolf' || a.species === 'giant_spider') {
      const dist = Math.hypot(a.x - gen.spawn.x, a.z - gen.spawn.z);
      assert.ok(dist >= 65, `Hostile wildlife ${a.species} spawned inside 65m crash safe buffer (${dist.toFixed(1)}m)`);
    }
  }

  // Campfires grounded cleanly & POI Vault rename checks
  assert.ok(gen.world.campfireVoxels.length >= 1, 'World generation should register custom campfire sites');
  for (const cf of gen.world.campfireVoxels) {
    assert.equal(gen.world.isSolid(cf.vx, cf.vy - 1, cf.vz), true, `Floating campfire at (${cf.vx},${cf.vy},${cf.vz})`);
  }
  assert.ok(
    gen.pois.some((p) => p.name.includes('Continuity Vault') && !p.name.includes('Sludge')),
    'Reactor bunker POI should be renamed to Continuity Vault Reactor Shelter',
  );

  // Verify zero floating grass/hemp foliage immediately around plane crash spawn
  const svx = Math.floor(gen.spawn.x / VOXEL_SIZE);
  const svz = Math.floor(gen.spawn.z / VOXEL_SIZE);
  for (let dx = -24; dx <= 24; dx++) {
    for (let dz = -24; dz <= 24; dz++) {
      for (let vy = 4; vy < 24; vy++) {
        const b = gen.world.getBlock(svx + dx, vy, svz + dz);
        if (b === BLOCK_IDS.BIG_SAGEBRUSH || b === BLOCK_IDS.BLUEBUNCH_WHEATGRASS || b === BLOCK_IDS.CANNABIS_CROP) {
          assert.ok(gen.world.isSolid(svx + dx, vy - 1, svz + dz), `Floating foliage block ${b} at (${svx + dx},${vy},${svz + dz})`);
        }
      }
    }
  }

  // Mutual AI combat: raiders engage nearby zombies & kite back rather than ignoring them
  const campRaiders = spawnRaidersAtCamps(w, [{ x: 10, z: 10, count: 1 }]);
  const testZombies = spawnWyomingInfected(w, 0, 0, 99).slice(0, 1);
  testZombies[0].x = campRaiders[0].x + 5.0;
  testZombies[0].y = campRaiders[0].y;
  testZombies[0].z = campRaiders[0].z;
  testZombies[0].state = 'chase';

  const remotePlayer = createInitialCharacter(120, 5 * VOXEL_SIZE, 120);
  const startRaiderX = campRaiders[0].x;
  let raiderShotZombie = false;
  for (let i = 0; i < 20; i++) {
    const res = stepRaidersAI(campRaiders, remotePlayer, w, 0.1, true, 0, testZombies, [], 1.0, 1.0);
    if (res.shots.length > 0) raiderShotZombie = true;
  }
  assert.ok(raiderShotZombie, 'Raiders should actively fire upon close zombies');
  assert.ok(campRaiders[0].x < startRaiderX, 'Raiders should backpedal/kite away from encroaching zombie (< 8m)');

  // Town NPC defensive carbine engagement
  const townNpcs = spawnFrontierTownNpcs(w, 12, 12);
  testZombies[0].alive = true;
  testZombies[0].hp = 100;
  testZombies[0].x = townNpcs[0].x + 6;
  testZombies[0].y = townNpcs[0].y;
  testZombies[0].z = townNpcs[0].z;
  let townFired = false;
  for (let i = 0; i < 16; i++) {
    const shots = stepTownNpcsCombat(townNpcs, testZombies, [], w, 0.1);
    if (shots.length > 0) townFired = true;
  }
  assert.ok(townFired, 'Armed town NPCs should defend plaza against nearby zombies');

  // Crisp 32x32 pixel-art item icons return valid non-empty data URLs
  const crowbarIcon = getItemIconUrl({ kind: 'melee', meleeId: 'crowbar' });
  const emptyHandIcon = getItemIconUrl({ kind: 'empty_hand', meleeId: 'empty_hand' });
  const rifleIcon = getItemIconUrl({ kind: 'weapon', weaponCode: 'wpn_ranch_3006_bolt' });
  const cbdIcon = getItemIconUrl({ effectKind: 'cbd_oil' });
  assert.ok(crowbarIcon.startsWith('data:image/'));
  assert.notEqual(crowbarIcon, rifleIcon);
  assert.notEqual(emptyHandIcon, cbdIcon);
});


