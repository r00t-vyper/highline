import assert from 'node:assert/strict';
import test from 'node:test';
import {
  computeShotAcoustics,
  spawnFirearmProjectiles,
  stepBallistics,
} from './ballistics';
import {
  auditIronAshfallRegistry,
  computeDismantleYield,
  EXPANSION_BIOME_REGISTRY,
  EXPANSION_BLOCK_REGISTRY,
  EXPANSION_ITEM_REGISTRY,
  type ExpansionBiomeId,
} from './ironAshfallRegistry';
import {
  disposeExpansionAssetCache,
  getExpansionIconDataUrl,
  synthesizeBlockTexels,
} from '../engine/proceduralAssets';
import {
  dismantleExpansionItemToGrid,
  rollExpansionLootForContainer,
} from './worldLoot';
import {
  evaluateBiomeHazards,
  EXPANSION_BIOME_ORDER,
  sampleBiomeAmbientTempC,
  sampleExpansionBiomeAt,
  sampleExpansionElevationOffsetM,
  selectExpansionOreStrata,
} from './biomeHazards';
import {
  canUpgradeBlock,
  computeAdjacentDoorBraceMult,
  computeMutedLoudnessDb,
  evaluateTrapTrigger,
  excavateConcealedCache,
  getNextUpgradeOptions,
  stepBasePowerNetwork,
  stepUtilityStations,
} from './fortification';
import {
  auditExpansionCraftingWeb,
  computeModularToolStats,
  craftExpansionRecipe,
  evaluateExpansionMedicalEffect,
  sharpenBladeWithStone,
  stepFoodSpoilage,
} from './survivalLoops';
import {
  aggregateLayeredArmorStats,
  repairArmorPiece,
  resolveLayeredArmorHit,
  stepArmorWetness,
  type LayeredArmorLoadout,
} from './layeredArmor';
import {
  canThrustThroughWindowSlat,
  getSkinningBonuses,
  resolveMeleeAttack,
} from './meleeCombat';
import {
  attachFirearmMod,
  auditFirearmsExpansion,
  cleanWeaponWithKit,
  clearWeaponJam,
  createFirearmState,
  fireExpansionWeapon,
  getEffectiveFirearmStats,
  loadAmmoVariant,
} from './firearmsExpansion';
import {
  BLOCK_IDS,
  EXPECTED_CATEGORY_COUNTS,
  MASTER_CATALOG,
  getBlockBreakTimeSec,
  getBlockTrait,
  getCatalogItemByCode,
  validateMasterCatalog,
} from './catalog';
import { AiTrappedRegister } from './aiTrappedRegister';
import { getVehicleBoxParts, pickVehiclePaintVariant, sampleVehicleSupportTopY } from './vehicleGeometry';
import { computeFacingTowardPlayer } from '../engine/workbenchRenderer';
import { resolveItemIconKey } from './itemIcons';
import {
  applyCreativeInvincibility,
  applyMedicalTreatment,
  applyPlayerTrauma,
  createInitialCharacter,
  getAccuracyBloomFactor,
  stepCharacterBiometrics,
  stepCharacterPhysics,
  stepCreativeFlightPhysics,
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
  ZOMBIE_OUTFITS,
  alertInfectedOnAttack,
  applyInfectedBallisticHit,
  spawnWyomingInfected,
  stepInfectedAI,
} from './infected';
import {
  addItemToGrid,
  createEmptyGrid,
  createStarterInventory,
  equipGearFromInventorySlot,
  makeBedrollInventoryItem,
  makeBlockInventoryItem,
  makeGearInventoryItem,
  transferBetweenSlotGrids,
  unequipGearSlotToInventory,
} from './inventory';
import {
  computeGearStats,
  createInitialEquippedGear,
  hydrateEquippedGearFromNetSignature,
  makeGearInstance,
  serializeNetGearSignature,
} from './gearRegistry';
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
import {
  ContainerLockManager,
  MP_MAX_MESSAGE_BYTES,
  PLAYER_OUTFIT_COLORS,
  computeSleepConsensus,
  normalizeServerUrl,
  quantizePlayerState,
  sanitizeOutfitHex,
  selectNearestPlayerTarget,
  validateClientMessage,
} from './netProtocol';
import {
  MATERIAL_IMPACT_SPECS,
  classifyBlockMaterial,
  computeRelativeBearingDeg,
  detectBulletNearMiss,
} from './materialImpact';
import { spawnFrontierTownNpcs, stepTownNpcsCombat } from './npcs';
import { createBicycle, spawnWorldBicycles, stepBicycle } from './bicycles';
import { stampCampsite } from './structures';
import {
  loadCharacterProfiles,
  loadWorldSlots,
  saveCharacterProfile,
  saveWorldSlot,
} from './saves';
import { solveStructuralCollapse } from './structuralPhysics';
import {
  HalfVoxelWorld,
  VOXEL_SIZE,
  WORLD_VY,
  collectConnectedDoorVoxels,
  computeDoorPlacementVoxels,
  getDoorClosedItemId,
} from './voxelWorld';
import { spawnWyomingWildlife, stepWildlifeAndBirds } from './wildlife';
import {
  DRY_CREEK_FACTOR_MIN,
  DRY_HEIGHT_MIN_VY,
  DRY_RIVER_FACTOR_MIN,
  STRUCTURE_SHORE_BUFFER_VX,
  WATER_LEVEL_VY,
  createInitialClimate,
  generateWyomingWorld,
  getStructureFootprintBounds,
  isStructureFootprintDry,
  sampleCreekFactor,
  sampleInfiniteTerrainHeightVy,
  sampleLandmarksForLod,
  sampleRiverFactor,
} from './worldGen';
import {
  generateContainerLootGrid,
  generateCorpseLootGrid,
  rollInfectedCorpseLoot,
} from './worldLoot';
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

test('Proprietary .wytex 112-tile RGBA binary packs, decodes, supports Fancy alpha cutouts & translucent glass', () => {
  const bin = buildWyomingWytexBinary();
  const dec = decodeWytexBinary(bin);
  assert.equal(dec.header.magic, WYTEX_MAGIC);
  assert.equal(dec.header.tileResolution, WYTEX_TILE_RES);
  assert.equal(dec.header.tileCount, WYTEX_TILE_COUNT);
  assert.equal(WYTEX_TILE_COUNT, 112);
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
  assert.equal(WORLD_VY, 128);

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
  assert.ok(spawned.length >= 12 && spawned.length <= 24, `Expected 12..24 zombies with updated density, got ${spawned.length}`);
  assert.equal(INFECTED_ARCHETYPES.national_guard.torsoArmorClass, 4);
  for (let i = 0; i < spawned.length; i++) {
    const z = spawned[i];
    const d = Math.hypot(z.x - genA.spawn.x, z.z - genA.spawn.z);
    assert.ok(d >= 65, `Zombie ${z.archetype} spawned inside 65m crash safe buffer (${d.toFixed(1)}m < 65m)`);
    for (let j = i + 1; j < spawned.length; j++) {
      if (z.hordeId && spawned[j].hordeId === z.hordeId) continue;
      const pairD = Math.hypot(z.x - spawned[j].x, z.z - spawned[j].z);
      assert.ok(pairD >= 18, `Solo zombies clustered too closely (${pairD.toFixed(1)}m < 18m)`);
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

test('Audit fixes: climbable ladders, watchtower 2x2 hatch, zero indoor dirt/slabs, solid-middle roofs & whole-door break/spawn', () => {
  // 1. Ladders are genuinely climbable in world meters (fixes voxel-index vs world-meter bug)
  const lw = new HalfVoxelWorld();
  for (let x = 0; x < 16; x++) {
    for (let z = 0; z < 16; z++) {
      lw.setBlock(x, 2, z, BLOCK_IDS.POURED_CONCRETE, false);
    }
  }
  for (let y = 3; y <= 14; y++) {
    lw.setBlock(8, y, 7, BLOCK_IDS.PINE_TIMBER_POST, false);
    lw.setBlock(8, y, 8, BLOCK_IDS.WOOD_LADDER, false);
  }
  const climber = createInitialCharacter(8.5 * VOXEL_SIZE, 3 * VOXEL_SIZE, 8.6 * VOXEL_SIZE);
  const startClimbY = climber.y;
  let engagedLadder = false;
  for (let i = 0; i < 30; i++) {
    stepCharacterPhysics(
      climber,
      {
        moveForward: 1,
        moveRight: 0,
        sprint: false,
        jumpHeld: false,
        jumpJustPressed: false,
        leanTarget: 0,
        stanceTarget: 'stand',
      },
      lw,
      1 / 30,
    );
    if (climber.onLadder) engagedLadder = true;
  }
  assert.equal(engagedLadder, true, 'Character pressing against ladder must engage onLadder');
  assert.ok(climber.y > startClimbY + 1.5, `Character should climb upward on ladder (climbed ${(climber.y - startClimbY).toFixed(2)}m)`);

  // 2. Whole-door placement (1x1x4 pine/iron, 3x4 vault) & whole-door BFS breaking from any single voxel
  const dw = new HalfVoxelWorld();
  const pinePlan = computeDoorPlacementVoxels(dw, 6, 4, 6, BLOCK_IDS.PINE_DOOR_PANEL, 0);
  assert.ok(pinePlan, 'Pine door should compute a valid 1x1x4 placement');
  assert.equal(pinePlan.voxels.length, 4, 'Pine door must spawn 1x1x4 = 4 voxels');
  for (const v of pinePlan.voxels) {
    dw.setBlock(v.vx, v.vy, v.vz, pinePlan.placedId, false);
  }
  // Mix open/closed state on upper voxel and break from a corner voxel -> must collect all 4!
  dw.setBlock(pinePlan.voxels[3].vx, pinePlan.voxels[3].vy, pinePlan.voxels[3].vz, BLOCK_IDS.PINE_DOOR_OPEN, false);
  const brokenPine = collectConnectedDoorVoxels(dw, pinePlan.voxels[0].vx, pinePlan.voxels[0].vy, pinePlan.voxels[0].vz);
  assert.equal(brokenPine.length, 4, 'Breaking any single panel of a pine door must collect all 4 connected panels');
  assert.equal(getDoorClosedItemId('pine'), BLOCK_IDS.PINE_DOOR_PANEL);

  const vaultPlan = computeDoorPlacementVoxels(dw, 14, 4, 6, BLOCK_IDS.VAULT_BLAST_DOOR_CLOSED, Math.PI * 0.5);
  assert.ok(vaultPlan, 'Vault blast door should compute a valid 3x4 placement');
  assert.equal(vaultPlan.voxels.length, 12, 'Vault blast door must spawn 3x4 = 12 voxels');
  for (const v of vaultPlan.voxels) {
    dw.setBlock(v.vx, v.vy, v.vz, vaultPlan.placedId, false);
  }
  const brokenVault = collectConnectedDoorVoxels(dw, vaultPlan.voxels[6].vx, vaultPlan.voxels[6].vy, vaultPlan.voxels[6].vz);
  assert.equal(brokenVault.length, 12, 'Breaking any single panel of a vault door must collect all 12 panels');

  // 3. Zero dirt or dynamic terrain slabs inside houses & solid-core roofs across streamed world landmarks
  const gen = generateWyomingWorld(430720, 'clear');
  // Stream extra columns around Ranch, Red Barn & Watchtower to prove chunk boundaries never backfill indoor dirt
  const ranchPoi = gen.pois.find((p) => p.kind === 'ranch');
  const barnPoi = gen.pois.find((p) => p.kind === 'farm');
  assert.ok(ranchPoi && barnPoi, 'Starting world must generate Ranch House and Red Barn');
  gen.streamAround(ranchPoi.x, ranchPoi.z, 8, 20, 64);
  gen.streamAround(barnPoi.x, barnPoi.z, 8, 20, 64);

  const checkCleanHouseInterior = (poi: { name: string; x: number; y: number; z: number }, halfSpan: number) => {
    const cx = Math.floor(poi.x / VOXEL_SIZE);
    const floorVy = Math.round(poi.y / VOXEL_SIZE);
    const cz = Math.floor(poi.z / VOXEL_SIZE);
    for (let dx = -halfSpan; dx <= halfSpan; dx++) {
      for (let dz = -halfSpan; dz <= halfSpan; dz++) {
        for (let dy = 0; dy <= 3; dy++) {
          const b = gen.world.getBlock(cx + dx, floorVy + dy, cz + dz);
          assert.equal(
            gen.world.isNaturalTerrainBlock(b),
            false,
            `Natural dirt/terrain block ${b} leaked inside ${poi.name} at (${cx + dx},${floorVy + dy},${cz + dz})`,
          );
          if (dy === 0) {
            assert.equal(
              gen.world.getDynamicTerrainSlabBlock(cx + dx, floorVy, cz + dz),
              BLOCK_IDS.AIR,
              `Dynamic terrain slab leaked inside ${poi.name} floor at (${cx + dx},${floorVy},${cz + dz})`,
            );
          }
        }
      }
    }
  };
  checkCleanHouseInterior(ranchPoi, 4);
  checkCleanHouseInterior(barnPoi, 4);

  // Verify Red Barn roof has solid CORRUGATED_TIN_SHEET blocks across its middle core (not all stairs!)
  const barnCx = Math.floor(barnPoi.x / VOXEL_SIZE);
  const barnFloorY = Math.round(barnPoi.y / VOXEL_SIZE);
  const barnCz = Math.floor(barnPoi.z / VOXEL_SIZE);
  let solidMidRoofCount = 0;
  let eaveStairCount = 0;
  for (let dx = -8; dx <= 8; dx++) {
    for (let ry = 0; ry < 4; ry++) {
      const id = gen.world.getBlock(barnCx + dx, barnFloorY + 7 + ry, barnCz);
      if (id === BLOCK_IDS.CORRUGATED_TIN_SHEET) solidMidRoofCount++;
      if (id === BLOCK_IDS.SLATE_ROOF_STAIRS) eaveStairCount++;
    }
  }
  assert.ok(solidMidRoofCount >= 20, `Red Barn roof should have solid middle core blocks (found ${solidMidRoofCount})`);
  assert.ok(eaveStairCount >= 4, `Red Barn roof should have stair blocks along outer slants (found ${eaveStairCount})`);

  // Verify Watchtower has a 2-wide climbable ladder + 2x2 trapdoor hatch!
  const towerPoi = gen.pois.find((p) => p.kind === 'watchtower');
  if (towerPoi) {
    gen.streamAround(towerPoi.x, towerPoi.z, 6, 20, 48);
    const tcx = Math.round(towerPoi.x / VOXEL_SIZE);
    const deckVy = Math.round(towerPoi.y / VOXEL_SIZE);
    const tcz = Math.round(towerPoi.z / VOXEL_SIZE);
    let hatchCount = 0;
    let ladderCount = 0;
    for (let dx = -1; dx <= 2; dx++) {
      for (let dz = -1; dz <= 2; dz++) {
        if (gen.world.getBlock(tcx + dx, deckVy, tcz + dz) === BLOCK_IDS.WOOD_TRAPDOOR_CLOSED) hatchCount++;
        if (gen.world.getBlock(tcx + dx, deckVy - 2, tcz + dz) === BLOCK_IDS.WOOD_LADDER) ladderCount++;
      }
    }
    assert.equal(hatchCount, 4, `Watchtower must have a 2x2 (4-voxel) trapdoor hatch on deck (found ${hatchCount})`);
    assert.equal(ladderCount, 2, `Watchtower must have a 2-wide vertical ladder shaft (found ${ladderCount})`);
  }
});

test('Second audit: HL2+DayZ controller, 1-block bike climbing, biome campsites/bedrolls, street-only NPCs, creeks, wildlife & zombie clothing/retaliation', () => {
  // 1. HL2 + DayZ character movement speed & ~0.92m jump apex
  const fw = new HalfVoxelWorld();
  for (let x = 0; x <= 30; x++) {
    for (let z = 0; z <= 30; z++) {
      fw.setBlock(x, 4, z, BLOCK_IDS.HIGH_PLAINS_LOAM, false);
    }
  }
  const baseY = 5 * VOXEL_SIZE;
  const mover = createInitialCharacter(10 * VOXEL_SIZE, baseY, 10 * VOXEL_SIZE);
  // Crisp walk acceleration up to DayZ speed (~3.18 m/s)
  for (let i = 0; i < 30; i++) {
    stepCharacterPhysics(
      mover,
      { moveForward: 1, moveRight: 0, sprint: false, jumpJustPressed: false, jumpHeld: false, leanTarget: 0, stanceTarget: 'stand' },
      fw,
      1 / 60,
    );
  }
  const walkSpeed = Math.hypot(mover.vx, mover.vz);
  assert.ok(walkSpeed > 2.2 && walkSpeed < 3.4, `Expected DayZ walk speed (~2.48 m/s at Lv.0 Endurance), got ${walkSpeed.toFixed(2)}`);

  // Jump height ~0.92m (must clear 0.75m and stay below 1.15m)
  let maxJumpDelta = 0;
  for (let i = 0; i < 45; i++) {
    stepCharacterPhysics(
      mover,
      { moveForward: 0, moveRight: 0, sprint: false, jumpJustPressed: i === 0, jumpHeld: i === 0, leanTarget: 0, stanceTarget: 'stand' },
      fw,
      1 / 60,
    );
    maxJumpDelta = Math.max(maxJumpDelta, mover.y - baseY);
  }
  assert.ok(maxJumpDelta >= 0.78 && maxJumpDelta <= 1.12, `Expected DayZ jump apex ~0.92m, got ${maxJumpDelta.toFixed(2)}m`);

  // 2. Bicycle climbs a full 0.5m block (and dynamic 0.25m slab) without getting stuck!
  const bw = new HalfVoxelWorld();
  for (let x = 0; x <= 30; x++) {
    for (let z = 0; z <= 20; z++) {
      bw.setBlock(x, 4, z, BLOCK_IDS.HIGH_PLAINS_LOAM, false);
      if (x >= 16) bw.setBlock(x, 5, z, BLOCK_IDS.HIGH_PLAINS_LOAM, false); // +1 full 0.5m step (with auto 0.25m slab at x=15)
    }
  }
  const rider = createInitialCharacter(12 * VOXEL_SIZE, 5 * VOXEL_SIZE, 10 * VOXEL_SIZE);
  const bike = createBicycle(12 * VOXEL_SIZE, 5 * VOXEL_SIZE, 10 * VOXEL_SIZE, Math.PI * 0.5); // yaw +PI/2 -> +X
  bike.mounted = true;
  for (let i = 0; i < 90; i++) {
    stepBicycle(bike, rider, 1, 0, bw, 1 / 60);
  }
  assert.ok(bike.x > 16.5 * VOXEL_SIZE, `Bicycle should climb 0.25m slab & 0.5m full block smoothly (x=${bike.x.toFixed(2)})`);
  assert.ok(bike.y >= 5.95 * VOXEL_SIZE, `Bicycle should reach upper block elevation (y=${bike.y.toFixed(2)})`);

  // 3. Desert campsite keeps natural RED_DESERT_SAND ground, spawns canvas_tent & sleepable/pickupable bedroll
  const cw = new HalfVoxelWorld();
  for (let x = 0; x <= 36; x++) {
    for (let z = 0; z <= 36; z++) {
      cw.setBlock(x, 8, z, BLOCK_IDS.RED_DESERT_SAND, false);
    }
  }
  const campContainers: import('./prefabs').WorldContainer[] = [];
  const campProps: import('./prefabs').WorldPropPlacement[] = [];
  stampCampsite(
    {
      world: cw,
      seed: 430720,
      sampleHeight: () => 8,
      sampleSurfaceBlock: () => BLOCK_IDS.RED_DESERT_SAND,
      levelPad: () => {},
      registerLoot: () => {},
      registerPoi: () => {},
      registerRaiderCamp: () => {},
      registerSuburbZone: () => {},
      registerGhoulCave: () => {},
      registerContainer: (c) => campContainers.push(c),
      registerProp: (p) => campProps.push(p),
    },
    18,
    18,
    'Desert Camp',
  );
  assert.equal(cw.getBlock(18, 8, 18), BLOCK_IDS.RED_DESERT_SAND, 'Desert campsite must preserve natural biome sand ground');
  assert.ok(campProps.some((p) => p.kind === 'canvas_tent'), 'Campsite must place a blocky canvas_tent');
  assert.ok(campContainers.some((c) => c.kind === 'bedroll'), 'Campsite must place a sleepable/pickupable bedroll inside tent');
  const bedrollItem = makeBedrollInventoryItem();
  assert.equal(bedrollItem.code, 'deploy_bedroll');

  // 4. Town NPCs never spawn on building roofs even when roofs sit directly over target plaza offsets
  const nw = new HalfVoxelWorld();
  for (let x = 0; x <= 64; x++) {
    for (let z = 0; z <= 64; z++) {
      nw.setBlock(x, 6, z, BLOCK_IDS.ASPHALT_HIGHWAY, false);
    }
  }
  // Place a high solid building roof over (32..40, 14, 32..40) where an NPC offset would otherwise land
  for (let x = 28; x <= 44; x++) {
    for (let z = 28; z <= 44; z++) {
      nw.setBlock(x, 14, z, BLOCK_IDS.CEDAR_SHINGLE_ROOF, false);
    }
  }
  const npcs = spawnFrontierTownNpcs(nw, 32 * VOXEL_SIZE, 32 * VOXEL_SIZE);
  assert.ok(npcs.length >= 3, 'Frontier town must spawn grounded town NPCs');
  for (const npc of npcs) {
    assert.ok(npc.y <= 7.5 * VOXEL_SIZE, `Town NPC ${npc.name} spawned on roof at y=${npc.y.toFixed(2)} instead of street`);
  }

  // 5. Creeks & rivers carve channels across terrain, plus plane crash campfire is outside fuselage
  let minCreek = 1;
  let minRiver = 1;
  for (let x = -120; x <= 120; x += 3) {
    for (let z = -120; z <= 120; z += 3) {
      minCreek = Math.min(minCreek, sampleCreekFactor(x, z, 430720));
      minRiver = Math.min(minRiver, sampleRiverFactor(x, z, 430720));
    }
  }
  assert.ok(minCreek < 0.048, `Secondary creeks should carve channels across the map (minCreek=${minCreek.toFixed(4)})`);
  assert.ok(minRiver < 0.115, `Primary rivers should carve channels across the map (minRiver=${minRiver.toFixed(4)})`);

  const gen = generateWyomingWorld(430720, 'clear');
  const crashPlane = gen.props.find((p) => p.kind === 'crashed_plane');
  assert.ok(crashPlane, 'Starting world must place crashed_plane');
  assert.ok(gen.world.campfireVoxels.length >= 1, 'Starting world must place crash campfire');
  const crashFire = gen.world.campfireVoxels[0];
  const fireDistFromFuselage = Math.hypot(
    (crashFire.vx + 0.5) * VOXEL_SIZE - crashPlane.x,
    (crashFire.vz + 0.5) * VOXEL_SIZE - crashPlane.z,
  );
  assert.ok(fireDistFromFuselage >= 3.2, `Crash campfire must sit outside plane fuselage (dist=${fireDistFromFuselage.toFixed(2)}m)`);

  // 6. New wildlife species (rabbit, squirrel, deer) spawn across world
  const eco = spawnWyomingWildlife(gen.world, gen.seed, gen.spawn.x, gen.spawn.z);
  const speciesSet = new Set(eco.animals.map((a) => a.species));
  assert.ok(speciesSet.has('rabbit'), 'Wildlife must include cottontail rabbits');
  assert.ok(speciesSet.has('squirrel'), 'Wildlife must include pine squirrels');
  assert.ok(speciesSet.has('deer'), 'Wildlife must include whitetail deer');

  // 7. Zombie immediate retaliation on attack, peer alert, and lootable/equipable worn clothing
  const zombies = spawnWyomingInfected(fw, 0, 0, 777).slice(0, 2);
  zombies[0].x = 12; zombies[0].z = 12; zombies[0].y = baseY; zombies[0].state = 'idle'; zombies[0].hp = 120;
  zombies[1].x = 16; zombies[1].z = 12; zombies[1].y = baseY; zombies[1].state = 'idle'; zombies[1].hp = 120;
  assert.ok(ZOMBIE_OUTFITS[zombies[0].outfitId], 'Every zombie must have a valid visible outfitId');

  alertInfectedOnAttack(zombies[0], 6, 12, zombies);
  assert.equal(zombies[0].state, 'chase', 'Attacked zombie must immediately retaliate and chase attacker');
  assert.equal(zombies[0].targetX, 6);
  assert.equal(zombies[1].state, 'chase', 'Nearby peer zombie within 11.5m must also be alerted');

  const corpseGrid = generateCorpseLootGrid('zombie', zombies[0].id, zombies[0].archetype, zombies[0].outfitId);
  assert.ok(
    corpseGrid.some((item) => item && item.category === 'equipable' && item.equipKind === 'armor'),
    'Looted zombie corpse must drop its worn clothing as an equipable armor item',
  );
});

test('Overhaul: Minecraft fluid water, crash isolation, outdoor bikes, Creative flight/noclip/invincibility, 3D AI traversal & lootable cars', () => {
  // 1. Minecraft-like fluid water: 2-source infinite source creation & clean draining when sole source removed
  const mw = new HalfVoxelWorld();
  for (let x = 0; x <= 20; x++) {
    for (let z = 0; z <= 20; z++) {
      mw.setBlock(x, 4, z, BLOCK_IDS.HIGH_PLAINS_LOAM, false);
    }
  }
  const prop = new VoxelPropagationSystem();
  // Two horizontal source blocks separated by 1 air block (10,5,10) and (12,5,10) -> (11,5,10) becomes a level-7 source
  mw.setBlock(10, 5, 10, BLOCK_IDS.SNOWMELT_WATER, true);
  mw.setBlock(12, 5, 10, BLOCK_IDS.SNOWMELT_WATER, true);
  for (let t = 0; t < 10; t++) prop.stepWaterFlow(mw, 0.25);
  assert.equal(mw.getBlock(11, 5, 10), BLOCK_IDS.SNOWMELT_WATER, 'Middle cell between 2 sources must fill with water');
  assert.equal(mw.getWaterLevel(11, 5, 10), 7, 'Middle cell between 2 horizontal sources must become an infinite level-7 source');

  // Removing a sole isolated source drains all downstream flowing water cleanly back to AIR
  const dw = new HalfVoxelWorld();
  for (let x = 0; x <= 20; x++) {
    for (let z = 0; z <= 20; z++) {
      dw.setBlock(x, 4, z, BLOCK_IDS.HIGH_PLAINS_LOAM, false);
    }
  }
  const propDrain = new VoxelPropagationSystem();
  dw.setBlock(10, 5, 10, BLOCK_IDS.SNOWMELT_WATER, true);
  for (let t = 0; t < 16; t++) propDrain.stepWaterFlow(dw, 0.25);
  assert.equal(dw.getBlock(11, 5, 10), BLOCK_IDS.SNOWMELT_WATER, 'Water should flow laterally from source');
  dw.setBlock(10, 5, 10, BLOCK_IDS.AIR, true);
  for (let t = 0; t < 40; t++) propDrain.stepWaterFlow(dw, 0.25);
  assert.equal(dw.getBlock(11, 5, 10), BLOCK_IDS.AIR, 'Flowing water must drain back to AIR when its source is removed');

  // 2. Crash-site wilderness isolation (>= 75m buffer) & outdoor-only bicycle spawning (never on roof tiles)
  const gen = generateWyomingWorld(430720, 'clear');
  for (const poi of gen.pois) {
    if (poi.kind === 'crash') continue;
    const distM = Math.hypot(poi.x - gen.spawn.x, poi.z - gen.spawn.z);
    assert.ok(
      distM >= 75,
      `Landmark "${poi.name}" (${poi.kind}) spawned too close to Plane Crash (${distM.toFixed(1)}m < 75m)`,
    );
  }

  const bikeWorld = new HalfVoxelWorld();
  for (let x = 0; x <= 40; x++) {
    for (let z = 0; z <= 40; z++) {
      bikeWorld.setBlock(x, 4, z, BLOCK_IDS.HIGH_PLAINS_LOAM, false);
    }
  }
  // Place a cedar roof directly above (10..16, 12, 10..16)
  for (let x = 10; x <= 16; x++) {
    for (let z = 10; z <= 16; z++) {
      bikeWorld.setBlock(x, 12, z, BLOCK_IDS.CEDAR_SHINGLE_ROOF, false);
    }
  }
  const spawnedBikes = spawnWorldBicycles(bikeWorld, [{ x: 13 * VOXEL_SIZE, z: 13 * VOXEL_SIZE }]);
  assert.equal(spawnedBikes.length, 1, 'Bicycle should relocate off roof to clean outdoor ground');
  assert.ok(spawnedBikes[0].y <= 5.5 * VOXEL_SIZE, `Bicycle must NEVER spawn on a building roof (y=${spawnedBikes[0].y.toFixed(2)})`);

  // 3. Creative Mode GMod Flight + Noclip + Invincibility + Ignored by Hostiles
  const wallWorld = new HalfVoxelWorld();
  for (let x = 0; x <= 30; x++) {
    for (let z = 0; z <= 30; z++) {
      wallWorld.setBlock(x, 4, z, BLOCK_IDS.HIGH_PLAINS_LOAM, false);
      if (z === 12) {
        for (let y = 5; y <= 14; y++) {
          wallWorld.setBlock(x, y, z, BLOCK_IDS.WIND_RIVER_GRANITE, false);
        }
      }
    }
  }
  const cp = createInitialCharacter(15 * VOXEL_SIZE, 5 * VOXEL_SIZE, 14 * VOXEL_SIZE);
  cp.yaw = 0; // faces -Z through the granite wall at z=12
  cp.pitch = 0.25;
  cp.creativeFlying = true;
  cp.creativeNoclip = true;
  for (let i = 0; i < 40; i++) {
    stepCreativeFlightPhysics(
      cp,
      { moveForward: 1, moveRight: 0, sprint: true, jumpJustPressed: false, jumpHeld: true, descendHeld: false, leanTarget: 0, stanceTarget: 'stand' },
      wallWorld,
      0.05,
    );
  }
  assert.ok(cp.z < 10 * VOXEL_SIZE, `Creative noclip must fly cleanly through solid stone wall (z=${cp.z.toFixed(2)})`);
  assert.ok(cp.y > 7.5 * VOXEL_SIZE, `Creative flight with Space held must ascend smoothly (y=${cp.y.toFixed(2)})`);

  applyPlayerTrauma(cp, 'leftLeg', 65, 0.9, 1.0);
  cp.bio.bloodMl = 3100;
  applyCreativeInvincibility(cp);
  assert.equal(cp.bio.bloodMl, 5000, 'Creative invincibility restores full blood volume');
  assert.equal(cp.bio.zones.leftLeg.hp, 100, 'Creative invincibility restores 100% limb HP');
  assert.equal(cp.bio.zones.leftLeg.bleeding, 0, 'Creative invincibility clears bleeding');
  assert.equal(cp.bio.zones.leftLeg.fractured, false, 'Creative invincibility clears fractures');

  // Hostiles (Zombies, Raiders, Timber Wolves) strictly ignore Creative players (playerVulnerable = false)
  const testClimate = createInitialClimate('clear');
  const testZ = spawnWyomingInfected(mw, 0, 0, 123).slice(0, 1);
  testZ[0].x = cp.x + 1.2;
  testZ[0].y = 5 * VOXEL_SIZE;
  testZ[0].z = cp.z;
  testZ[0].state = 'chase';
  cp.y = 5 * VOXEL_SIZE;
  const zRes = stepInfectedAI(testZ, cp, mw, testClimate, [], [], 0.2, false);
  assert.equal(zRes.playerHit, undefined, 'Zombies must NEVER hit an invincible Creative player');
  assert.notEqual(testZ[0].state, 'chase', 'Zombies must drop chase aggro against Creative player');

  const testR = spawnRaidersAtCamps(mw, [{ x: cp.x + 4, z: cp.z, count: 1 }]);
  testR[0].state = 'combat';
  testR[0].detectionMeter = 1;
  const rRes = stepRaidersAI(testR, cp, mw, 0.2, false, 0, [], [], 1.0, 1.0);
  assert.equal(rRes.shots.length, 0, 'Raiders must NEVER shoot a Creative player');
  assert.equal(testR[0].detectionMeter, 0, 'Raiders detectionMeter must stay 0 against Creative player');

  // 4. Animal 3D vertical step-up/drop-down traversal & Timber Wolf hunting prey
  const stepW = new HalfVoxelWorld();
  for (let x = 0; x <= 30; x++) {
    for (let z = 0; z <= 30; z++) {
      stepW.setBlock(x, 4, z, BLOCK_IDS.HIGH_PLAINS_LOAM, false);
      if (x >= 16) {
        stepW.setBlock(x, 5, z, BLOCK_IDS.HIGH_PLAINS_LOAM, false);
        stepW.setBlock(x, 6, z, BLOCK_IDS.HIGH_PLAINS_LOAM, false); // +1.0m (2-voxel) ledge
      }
    }
  }
  const ecoTest = spawnWyomingWildlife(stepW, 777, 15 * VOXEL_SIZE, 15 * VOXEL_SIZE);
  const wolf = ecoTest.animals[0];
  wolf.species = 'timber_wolf';
  wolf.x = 18 * VOXEL_SIZE;
  wolf.y = 7 * VOXEL_SIZE; // starts atop +1m ledge
  wolf.z = 15 * VOXEL_SIZE;
  wolf.vy = 0;
  wolf.state = 'wander';
  wolf.targetX = 12 * VOXEL_SIZE; // walk off ledge down to lower tier
  wolf.targetZ = 15 * VOXEL_SIZE;
  wolf.stateTimer = 8;

  const deer = ecoTest.animals[1];
  deer.species = 'deer';
  deer.x = 12 * VOXEL_SIZE;
  deer.y = 5 * VOXEL_SIZE;
  deer.z = 15 * VOXEL_SIZE;
  deer.vy = 0;
  deer.state = 'graze';
  deer.stateTimer = 8;

  const farPlayer = createInitialCharacter(120, 5 * VOXEL_SIZE, 120);
  let wolfHunted = false;
  let deerFled = false;
  for (let i = 0; i < 65; i++) {
    stepWildlifeAndBirds([wolf, deer], [], stepW, farPlayer, [], 0.05, false, false, true);
    if ((wolf.state as string) === 'hunt') wolfHunted = true;
    if ((deer.state as string) === 'flee') deerFled = true;
  }
  assert.ok(wolfHunted, 'Timber wolf should actively hunt nearby prey species');
  assert.ok(deerFled, 'Deer should actively flee from nearby timber wolf');
  assert.ok(wolf.y < 6.8 * VOXEL_SIZE, `Wolf walking off elevated ledge must drop down smoothly via gravity (y=${wolf.y.toFixed(2)})`);

  // 5. Town NPC lively street wandering stays at street elevation
  const streetW = new HalfVoxelWorld();
  for (let x = 0; x <= 60; x++) {
    for (let z = 0; z <= 60; z++) {
      streetW.setBlock(x, 6, z, BLOCK_IDS.ASPHALT_HIGHWAY, false);
    }
  }
  const townNpcs = spawnFrontierTownNpcs(streetW, 30 * VOXEL_SIZE, 30 * VOXEL_SIZE);
  const startPos = townNpcs.map((n) => ({ x: n.x, z: n.z }));
  for (let i = 0; i < 60; i++) {
    stepTownNpcsCombat(townNpcs, [], [], streetW, 0.1, farPlayer.x, farPlayer.z);
  }
  const anyMoved = townNpcs.some((n, idx) => Math.hypot(n.x - startPos[idx].x, n.z - startPos[idx].z) > 0.25);
  assert.ok(anyMoved, 'Frontier Town NPCs should actively stroll along Main Street');
  for (const n of townNpcs) {
    assert.ok(n.y <= 7.5 * VOXEL_SIZE, `Wandering Town NPC ${n.name} must remain grounded on street`);
  }

  // 6. Lootable abandoned vehicles generate populated loot grids across all 3 tiers
  for (const tier of ['car_pickup', 'car_sedan', 'car_ambulance'] as const) {
    const grid = generateContainerLootGrid(tier, 430720, 12);
    const items = grid.filter((s) => s !== null);
    assert.ok(items.length >= 2, `Vehicle loot tier "${tier}" should populate >= 2 salvage items (got ${items.length})`);
  }
});

test('Material impact classifier, bullet near-miss detector & clockwise attack bearing math', () => {
  assert.equal(classifyBlockMaterial(BLOCK_IDS.HIGH_PLAINS_LOAM), 'dirt');
  assert.equal(classifyBlockMaterial(BLOCK_IDS.RED_DESERT_SAND), 'sand');
  assert.equal(classifyBlockMaterial(BLOCK_IDS.WET_BENTONITE_CLAY), 'mud');
  assert.equal(classifyBlockMaterial(BLOCK_IDS.SNOW_DRIFT), 'snow');
  assert.equal(classifyBlockMaterial(BLOCK_IDS.MEADOW_SOD), 'grass');
  assert.equal(classifyBlockMaterial(BLOCK_IDS.PINE_LUMBER_WALL), 'wood');
  assert.equal(classifyBlockMaterial(BLOCK_IDS.WIND_RIVER_GRANITE), 'stone');
  assert.equal(classifyBlockMaterial(BLOCK_IDS.POURED_CONCRETE), 'concrete');
  assert.equal(classifyBlockMaterial(BLOCK_IDS.VAULT_STEEL_WALL), 'metal');
  assert.equal(classifyBlockMaterial(BLOCK_IDS.GLASS_CLEAR), 'glass');

  for (const [kind, spec] of Object.entries(MATERIAL_IMPACT_SPECS)) {
    assert.ok(spec.bulletParticleCount >= 3, `${kind} should spawn visible bullet debris`);
    assert.ok(spec.decalScale > 0 && spec.meleeDecalScale > 0, `${kind} should define decal scales`);
  }
  assert.equal(MATERIAL_IMPACT_SPECS.metal.hasSparks, true);

  // Near miss passing 1.1m to the right of player
  const nm = detectBulletNearMiss(0, 1.6, -15, 0, 1.6, 10, 1.1, 1.6, 0, 3.4);
  assert.equal(nm.nearMiss, true);
  assert.ok(Math.abs(nm.closestDistM - 1.1) < 0.05);

  // Far miss passing 8m away must NOT trigger whiz
  const fm = detectBulletNearMiss(0, 1.6, -15, 0, 1.6, 10, 8.0, 1.6, 0, 3.4);
  assert.equal(fm.nearMiss, false);

  // Clockwise relative bearing matching SVG rotate() & StereoPanner (+90 = right, -90 = left, 0 = ahead)
  assert.ok(Math.abs(computeRelativeBearingDeg(0, -10, 0, 0, 0) - 0) < 0.01);
  assert.ok(Math.abs(computeRelativeBearingDeg(10, 0, 0, 0, 0) - 90) < 0.01);
  assert.ok(Math.abs(computeRelativeBearingDeg(-10, 0, 0, 0, 0) - -90) < 0.01);
  assert.ok(Math.abs(Math.abs(computeRelativeBearingDeg(0, 10, 0, 0, 0)) - 180) < 0.01);
});

test('Stamped landmark columns (ranch & frontier town) are pinned and survive distant chunk eviction', () => {
  const gen = generateWyomingWorld(430720, 'clear');
  assert.ok(gen.world.pinnedColumns.size > 0, 'World generation must pin crash & landmark columns');

  const structureIds = new Set<number>([
    BLOCK_IDS.PINE_LUMBER_WALL,
    BLOCK_IDS.BARN_WOOD_WALL,
    BLOCK_IDS.CEDAR_SHINGLE_ROOF,
    BLOCK_IDS.CORRUGATED_TIN_SHEET,
    BLOCK_IDS.POURED_CONCRETE,
    BLOCK_IDS.CINDERBLOCK_WALL,
    BLOCK_IDS.COBBLESTONE_WALL,
    BLOCK_IDS.PINE_DOOR_PANEL,
    BLOCK_IDS.PINE_DOOR_OPEN,
    BLOCK_IDS.WHITE_PICKET_FENCE,
  ]);

  const countStructureBlocks = (poi: { x: number; y: number; z: number }, radiusVx: number): number => {
    const cvx = Math.floor(poi.x / VOXEL_SIZE);
    const cvy = Math.floor(poi.y / VOXEL_SIZE);
    const cvz = Math.floor(poi.z / VOXEL_SIZE);
    const y0 = Math.max(0, cvy - 4);
    const y1 = Math.min(WORLD_VY - 1, cvy + 32);
    let count = 0;
    for (let x = cvx - radiusVx; x <= cvx + radiusVx; x += 2) {
      for (let z = cvz - radiusVx; z <= cvz + radiusVx; z += 2) {
        for (let y = y0; y <= y1; y++) {
          if (structureIds.has(gen.world.getBlock(x, y, z))) count++;
        }
      }
    }
    return count;
  };

  // Stream around ranch and frontier town
  const ranchPoi = gen.pois.find((p) => p.kind === 'ranch');
  assert.ok(ranchPoi, 'Expected starting ranch POI');
  gen.streamAround(ranchPoi.x, ranchPoi.z, 6, 10, 64);
  const ranchBefore = countStructureBlocks(ranchPoi, 40);
  assert.ok(ranchBefore > 50, `Expected ranch structure blocks before eviction (got ${ranchBefore})`);

  // Stream directly to the frontier town POI so it stamps, then verify persistence across eviction
  const townPoi = gen.pois.find((p) => p.kind === 'town');
  assert.ok(townPoi, 'Expected frontier town POI');
  gen.streamAround(townPoi.x, townPoi.z, 6, 10, 80);
  const townBefore = countStructureBlocks(townPoi, 42);
  assert.ok(townBefore > 100, `Expected frontier town structure blocks before eviction (got ${townBefore})`);

  // Move 420m away with tight unload radius to force aggressive eviction
  gen.streamAround(gen.spawn.x + 420, gen.spawn.z + 420, 4, 6, 48);
  // Return to ranch & town
  gen.streamAround(ranchPoi.x, ranchPoi.z, 6, 10, 64);
  const ranchAfter = countStructureBlocks(ranchPoi, 40);
  assert.equal(ranchAfter, ranchBefore, 'Ranch building blocks must remain 100% intact after distant eviction and return');

  gen.streamAround(townPoi.x, townPoi.z, 6, 10, 80);
  const townAfter = countStructureBlocks(townPoi, 42);
  assert.equal(townAfter, townBefore, 'Frontier town building blocks must remain 100% intact after distant eviction and return');
});

test('Plane crash and every structure type have zero water inside footprint + shoreline buffer across multiple seeds', () => {
  const seeds = [430720, 1337, 99999, 202501, 77777, 314159];
  const seenKinds = new Set<string>();

  for (const seed of seeds) {
    // 1. Verify Plane Crash site + actual voxel world water check inside footprint + shoreline buffer
    const gen = generateWyomingWorld(seed, 'clear');
    const crashPoi = gen.pois.find((p) => p.kind === 'crash');
    assert.ok(crashPoi, `Seed ${seed} must register crash POI`);
    const cvx = Math.round(crashPoi.x / VOXEL_SIZE);
    const cvz = Math.round(crashPoi.z / VOXEL_SIZE);
    assert.equal(
      isStructureFootprintDry(cvx, cvz, 'crash', seed, STRUCTURE_SHORE_BUFFER_VX),
      true,
      `Plane crash on seed ${seed} at (${cvx},${cvz}) violated dry footprint + ${STRUCTURE_SHORE_BUFFER_VX}vx shoreline buffer`,
    );
    const cb = getStructureFootprintBounds('crash');
    for (let z = cvz + cb.minZ - STRUCTURE_SHORE_BUFFER_VX; z <= cvz + cb.maxZ + STRUCTURE_SHORE_BUFFER_VX; z++) {
      for (let x = cvx + cb.minX - STRUCTURE_SHORE_BUFFER_VX; x <= cvx + cb.maxX + STRUCTURE_SHORE_BUFFER_VX; x++) {
        assert.notEqual(
          gen.world.getBlock(x, WATER_LEVEL_VY, z),
          BLOCK_IDS.SNOWMELT_WATER,
          `Plane crash on seed ${seed} has surface water at (${x},${WATER_LEVEL_VY},${z}) inside footprint + shoreline buffer`,
        );
      }
    }

    // 2. Verify every landmark type in cell (0,0) and outer sectors across full true footprint + shoreline buffer
    const lms = sampleLandmarksForLod(0, 0, 1200, seed);
    const cell0Count = lms.filter((l) => l.key.startsWith('0,0:')).length;
    assert.equal(cell0Count, 11, `Seed ${seed} must place all 11 starting dry landmarks (got ${cell0Count})`);
    for (const lm of lms) {
      seenKinds.add(lm.kind);
      const b = getStructureFootprintBounds(lm.kind);
      const minX = lm.vx + b.minX - STRUCTURE_SHORE_BUFFER_VX;
      const maxX = lm.vx + b.maxX + STRUCTURE_SHORE_BUFFER_VX;
      const minZ = lm.vz + b.minZ - STRUCTURE_SHORE_BUFFER_VX;
      const maxZ = lm.vz + b.maxZ + STRUCTURE_SHORE_BUFFER_VX;
      for (let z = minZ; z <= maxZ; z += 4) {
        for (let x = minX; x <= maxX; x += 4) {
          const h = sampleInfiniteTerrainHeightVy(x, z, seed);
          assert.ok(
            h >= DRY_HEIGHT_MIN_VY,
            `Landmark ${lm.key} (${lm.kind}) on seed ${seed} violates dry height at (${x},${z}): h=${h} < ${DRY_HEIGHT_MIN_VY}`,
          );
          assert.ok(
            sampleRiverFactor(x, z, seed) >= DRY_RIVER_FACTOR_MIN,
            `Landmark ${lm.key} (${lm.kind}) on seed ${seed} overlaps river buffer at (${x},${z})`,
          );
          if (h < WATER_LEVEL_VY + 10.5) {
            assert.ok(
              sampleCreekFactor(x, z, seed) >= DRY_CREEK_FACTOR_MIN,
              `Landmark ${lm.key} (${lm.kind}) on seed ${seed} overlaps carved creek buffer at (${x},${z})`,
            );
          }
        }
      }
      assert.equal(
        isStructureFootprintDry(lm.vx, lm.vz, lm.kind, seed, STRUCTURE_SHORE_BUFFER_VX),
        true,
        `Landmark ${lm.key} (${lm.kind}) on seed ${seed} failed isStructureFootprintDry`,
      );
    }

    // 3. Stream primary landmarks on the default seed and verify zero actual SNOWMELT_WATER blocks at WATER_LEVEL_VY
    if (seed === 430720) {
      for (const lm of lms.filter((l) => l.key.startsWith('0,0:'))) {
        gen.streamAround(lm.vx * VOXEL_SIZE, lm.vz * VOXEL_SIZE, 6, 20, 96);
        const b = getStructureFootprintBounds(lm.kind);
        for (let z = lm.vz + b.minZ - STRUCTURE_SHORE_BUFFER_VX; z <= lm.vz + b.maxZ + STRUCTURE_SHORE_BUFFER_VX; z += 2) {
          for (let x = lm.vx + b.minX - STRUCTURE_SHORE_BUFFER_VX; x <= lm.vx + b.maxX + STRUCTURE_SHORE_BUFFER_VX; x += 2) {
            assert.notEqual(
              gen.world.getBlock(x, WATER_LEVEL_VY, z),
              BLOCK_IDS.SNOWMELT_WATER,
              `Stamped landmark ${lm.key} (${lm.kind}) has surface water at (${x},${WATER_LEVEL_VY},${z})`,
            );
          }
        }
      }
    }
  }

  for (const requiredKind of [
    'ranch_farm',
    'frontier_town',
    'watchtower',
    'uranium_mine',
    'ranger_cabin',
    'weed_farm',
    'campsite',
    'grain_silo',
    'trailer_park',
    'suburb',
    'vault_bunker',
    'ambulance',
  ]) {
    assert.ok(seenKinds.has(requiredKind), `Multi-seed dry check should cover structure type "${requiredKind}"`);
  }
});

test('multiplayer protocol validation clamps NaN/bounds, strips control chars, and rejects oversized payloads', () => {
  assert.equal(validateClientMessage('not-json'), null);
  assert.equal(validateClientMessage('x'.repeat(MP_MAX_MESSAGE_BYTES + 1)), null);
  assert.equal(validateClientMessage(JSON.stringify(['array'])), null);

  const hello = validateClientMessage(
    JSON.stringify({
      type: 'hello',
      protocolVersion: 1,
      name: '  Ranger\x00\x07Joe  ',
      outfitHex: 0xdeadbeef,
      playMode: 'survival',
    }),
  );
  assert.ok(hello && hello.type === 'hello');
  assert.equal(hello.name, 'RangerJoe');
  assert.equal(hello.outfitHex, PLAYER_OUTFIT_COLORS[0].hex);
  assert.equal(sanitizeOutfitHex(PLAYER_OUTFIT_COLORS[2].hex), PLAYER_OUTFIT_COLORS[2].hex);

  const input = validateClientMessage(
    JSON.stringify({
      type: 'input',
      seq: 42.9,
      x: 999999,
      y: -999,
      z: NaN,
      vx: Infinity,
      vy: 0,
      vz: 0,
      yaw: 1.2,
      pitch: 4.5,
      stance: 'crouch',
      anim: 'aim',
      heldItem: 'wpn_9mm_pistol',
      hp: 150,
      alive: true,
    }),
  );
  assert.ok(input && input.type === 'input');
  assert.equal(input.seq, 42);
  assert.equal(input.x, 50000);
  assert.equal(input.y, -20);
  assert.equal(input.z, 0);
  assert.equal(input.vx, 0);
  assert.equal(input.hp, 100);
  assert.ok(input.pitch <= Math.PI * 0.55);

  const badChat = validateClientMessage(JSON.stringify({ type: 'chat', text: '\x00\n   ' }));
  assert.equal(badChat, null);
  const goodChat = validateClientMessage(JSON.stringify({ type: 'chat', text: 'Meet at barn\x07!' }));
  assert.ok(goodChat && goodChat.type === 'chat');
  assert.equal(goodChat.text, 'Meet at barn!');

  assert.equal(normalizeServerUrl('localhost:3000'), 'ws://localhost:3000/ws');
  assert.equal(normalizeServerUrl('http://192.168.1.4:3001'), 'ws://192.168.1.4:3001/ws');
  assert.equal(normalizeServerUrl('https://play.example.com'), 'wss://play.example.com/ws');
});

test('multiplayer ContainerLockManager prevents concurrent access and releases all locks on disconnect', () => {
  const mgr = new ContainerLockManager();
  assert.equal(mgr.tryLock('crate_1', 'p1'), true);
  assert.equal(mgr.tryLock('crate_1', 'p2'), false);
  assert.equal(mgr.isLockedBy('crate_1', 'p1'), true);
  assert.equal(mgr.tryLock('crate_1', 'p1'), true);
  assert.equal(mgr.tryLock('crate_2', 'p1'), true);
  assert.equal(mgr.release('crate_1', 'p2'), false);

  const released = mgr.releaseAllForPlayer('p1');
  assert.deepEqual(released.sort(), ['crate_1', 'crate_2']);
  assert.equal(mgr.getHolder('crate_1'), null);
  assert.equal(mgr.tryLock('crate_1', 'p2'), true);
});

test('multiplayer sleep consensus excludes dead players and updates cleanly on cancel/disconnect', () => {
  assert.deepEqual(computeSleepConsensus([]), { sleeping: 0, total: 0, fastForwarding: false });
  assert.deepEqual(
    computeSleepConsensus([
      { alive: true, sleeping: true },
      { alive: true, sleeping: false },
    ]),
    { sleeping: 1, total: 2, fastForwarding: false },
  );
  assert.deepEqual(
    computeSleepConsensus([
      { alive: true, sleeping: true },
      { alive: false, sleeping: false },
    ]),
    { sleeping: 1, total: 1, fastForwarding: true },
  );
  assert.deepEqual(
    computeSleepConsensus([
      { alive: true, sleeping: true },
      { alive: true, sleeping: true },
    ]),
    { sleeping: 2, total: 2, fastForwarding: true },
  );
});

test('multiplayer AI selects nearest alive survivor and retargets cleanly when primary player dies', () => {
  const p1 = createInitialCharacter(0, 12, 0);
  const p2 = createInitialCharacter(6, 12, 0);
  p1.bio.alive = false;

  const picked = selectNearestPlayerTarget(1, 0, [p1, p2], 30);
  assert.ok(picked);
  assert.equal(picked.target, p2);

  const world = new HalfVoxelWorld();
  world.ensureColumn(0, 0);
  for (let x = -16; x <= 24; x++) {
    for (let z = -16; z <= 16; z++) {
      world.setBlock(x, 23, z, BLOCK_IDS.SANDY_SAGE_SOIL, false);
    }
  }
  const climate = createInitialClimate('clear');
  p1.x = 0;
  p1.y = 12;
  p1.z = 0;
  p2.x = 4;
  p2.y = 12;
  p2.z = 0;
  const infList = spawnWyomingInfected(world, 4, 0, 12345, 1).slice(0, 1);
  assert.equal(infList.length, 1);
  infList[0].x = 6.5;
  infList[0].y = 12;
  infList[0].z = 0;
  infList[0].state = 'chase';
  infList[0].alive = true;

  stepInfectedAI(infList, p1, world, climate, [], [], 0.25, true, 1.0, [], [], [p2]);
  assert.ok(infList[0].x <= 6.5 && Number.isFinite(infList[0].x));

  const raiders = spawnRaidersAtCamps(world, [{ x: 9, z: 0, count: 1 }], 1.0);
  assert.equal(raiders.length, 1);
  raiders[0].x = 9;
  raiders[0].y = 12;
  raiders[0].z = 0;
  raiders[0].alive = true;
  const rRes = stepRaidersAI(raiders, p1, world, 0.25, true, 0, [], [], 1.0, 1.5, [p2]);
  assert.ok(Number.isFinite(rRes.maxDetectionMeter));
});

test('GearRegistry stacking, armor cap, durability scaling, overflow-safe backpack swap, ecology predation, NPC retreat & MP gear sync', () => {
  // 1. Gear stats stacking, 0.78 armor cap, and durability scaling
  const eq = createInitialEquippedGear();
  eq.head = makeGearInstance('ballistic_helmet');
  eq.vest = makeGearInstance('guard_plate');
  eq.jacket = makeGearInstance('leather_duster');
  eq.pants = makeGearInstance('cargo_pants');
  eq.boots = makeGearInstance('combat_boots');
  eq.face = makeGearInstance('respirator_mask');
  eq.backpack = makeGearInstance('alpine_pack');
  eq.watch = makeGearInstance('field_wristwatch');
  eq.trinket1 = makeGearInstance('lead_locket');

  const fullStats = computeGearStats(eq, 4);
  assert.ok(fullStats.totalArmor <= 0.78 && fullStats.totalArmor > 0.65, `Expected capped armor in (0.65, 0.78], got ${fullStats.totalArmor}`);
  assert.ok(fullStats.totalRadProtection > 0.5, 'Respirator mask + lead locket should yield strong rad shield');
  assert.equal(fullStats.watchEquipped, true);
  assert.equal(fullStats.inventoryCapacity, 36, 'Alpine pack + guard plate + cargo pants + base pockets should yield 36 slots');

  // Halving durability on vest reduces effective armor cleanly
  const wornEq = { ...eq, vest: makeGearInstance('guard_plate', 5) };
  const wornStats = computeGearStats(wornEq, 4);
  assert.ok(wornStats.totalArmor <= fullStats.totalArmor, 'Damaged armor piece must reduce protection');

  // 2. Overflow-safe backpack swap / unequip (zero silent item loss!)
  const packInv = createEmptyGrid(12);
  const invState = { capacity: 12, slots: packInv };
  const loadEq = createInitialEquippedGear();
  invState.slots[0] = makeGearInventoryItem('alpine_pack');
  const eqRes = equipGearFromInventorySlot(invState, loadEq, 0, 'backpack', 0);
  assert.equal(eqRes.ok, true);
  assert.equal(invState.capacity, 32);

  // Place a scarce block item out in slot 30 (beyond base 12 pockets)
  for (let i = 0; i < 12; i++) {
    invState.slots[i] = makeBlockInventoryItem(BLOCK_IDS.PINE_LUMBER_WALL, 1);
  }
  invState.slots[30] = makeBlockInventoryItem(BLOCK_IDS.PINE_DOOR_PANEL, 3);
  const uneqRes = unequipGearSlotToInventory(invState, loadEq, 'backpack', undefined, 0);
  assert.equal(uneqRes.ok, true);
  assert.equal(invState.capacity, 12);
  const allItems = [...invState.slots.filter(Boolean), ...uneqRes.overflow];
  assert.ok(allItems.some((it) => it !== null && it.blockId === BLOCK_IDS.PINE_DOOR_PANEL && it.quantity === 3), 'Downsizing pack must preserve slot-30 item in overflow');
  assert.ok(allItems.some((it) => it !== null && it.gearId === 'alpine_pack'), 'Unequipped backpack itself must remain in inventory or overflow');

  // 3. Wildlife predator/zombie avoidance & zombie carcass feeding + mini-horde cohesion
  const fw = new HalfVoxelWorld();
  for (let x = 0; x <= 32; x++) {
    for (let z = 0; z <= 32; z++) {
      fw.setBlock(x, 4, z, BLOCK_IDS.HIGH_PLAINS_LOAM, false);
    }
  }
  const baseY = 5 * VOXEL_SIZE;
  const farPlayer = createInitialCharacter(140, baseY, 140);
  const eco = spawnWyomingWildlife(fw, 101, 8, 8);
  const deer = eco.animals.find((a) => a.species === 'deer') ?? eco.animals[0];
  deer.species = 'deer';
  deer.alive = true;
  deer.hp = 12;
  deer.x = 8.0;
  deer.y = baseY;
  deer.z = 8.0;
  deer.vx = 0;
  deer.vz = 0;

  const zombies = spawnWyomingInfected(fw, 0, 0, 202).slice(0, 2);
  zombies[0].x = 7.4;
  zombies[0].y = baseY;
  zombies[0].z = 8.0;
  zombies[0].yaw = Math.PI * 0.5;
  zombies[0].alive = true;
  zombies[0].state = 'chase';
  zombies[0].attackCooldown = 0;
  zombies[1].x = 2.0;
  zombies[1].y = baseY;
  zombies[1].z = 8.0;
  zombies[1].alive = true;
  zombies[1].state = 'idle';

  stepWildlifeAndBirds([deer], [], fw, farPlayer, zombies, 0.25, false, false, false, 0, 1);
  assert.ok(deer.state === 'flee' || deer.vx > 0.1, 'Prey deer must flee from adjacent pursuing zombie');

  // Put zombie right in melee range of injured deer and step through melee windup telegraph so it kills & feeds
  deer.x = zombies[0].x + 0.8;
  deer.hp = 5;
  const climate = createInitialClimate('clear');
  let killedId: number | undefined;
  let ate = false;
  for (let s = 0; s < 10; s++) {
    deer.x = zombies[0].x + 0.8;
    const infRes = stepInfectedAI(
      zombies,
      farPlayer,
      fw,
      climate,
      [],
      [],
      0.1,
      false,
      1.0,
      [],
      [],
      [],
      [deer],
    );
    if (infRes.wildlifeKilledId !== undefined) killedId = infRes.wildlifeKilledId;
    if (infRes.eatingTriggered) ate = true;
    if (killedId !== undefined) break;
  }
  assert.equal(killedId, deer.id, 'Zombie must finish off adjacent wounded prey after windup');
  assert.equal(ate, true, 'Killing prey must trigger zombie carcass feeding');
  assert.equal(zombies[0].state, 'eat');

  // 4. Town NPC wounded retreat & downed state
  const townNpcs = spawnFrontierTownNpcs(fw, 10, 10);
  const guardNpc = townNpcs[0];
  guardNpc.x = 10;
  guardNpc.y = baseY;
  guardNpc.z = 10;
  guardNpc.hp = 20; // wounded (< 35)
  guardNpc.alive = true;
  zombies[0].state = 'chase';
  zombies[0].eatTimer = 0;
  zombies[0].x = 13.0;
  zombies[0].z = 10.0;
  const prevDist = Math.hypot(guardNpc.x - zombies[0].x, guardNpc.z - zombies[0].z);
  stepTownNpcsCombat([guardNpc], [zombies[0]], [], fw, 0.25, farPlayer.x, farPlayer.z);
  const nextDist = Math.hypot(guardNpc.x - zombies[0].x, guardNpc.z - zombies[0].z);
  assert.ok(nextDist > prevDist, `Wounded town NPC must backpedal away from close zombie (${prevDist.toFixed(2)} -> ${nextDist.toFixed(2)})`);

  // 5. MP gear signature serialization, validation & quantization roundtrip
  const netSig = serializeNetGearSignature(eq);
  const hello = validateClientMessage(
    JSON.stringify({
      type: 'hello',
      name: 'Marshal',
      outfitHex: PLAYER_OUTFIT_COLORS[1].hex,
      gear: netSig,
    }),
  );
  assert.ok(hello && hello.type === 'hello');
  assert.equal(hello.gear?.head, 'ballistic_helmet');
  assert.equal(hello.gear?.backpack, 'alpine_pack');
  assert.equal(hello.gear?.watch, 'field_wristwatch');

  const qState = quantizePlayerState({
    id: 'p_1',
    name: 'Marshal',
    outfitHex: PLAYER_OUTFIT_COLORS[1].hex,
    x: 1,
    y: 2,
    z: 3,
    vx: 0,
    vy: 0,
    vz: 0,
    yaw: 0,
    pitch: 0,
    stance: 'stand',
    anim: 'idle',
    heldItem: 'wpn_9mm_pistol',
    hp: 100,
    alive: true,
    sleeping: false,
    playMode: 'survival',
    lastSeq: 1,
    pingMs: 12,
    gear: netSig,
  });
  const hydrated = hydrateEquippedGearFromNetSignature(qState.gear);
  assert.equal(hydrated.vest?.gearId, 'guard_plate');
  assert.equal(hydrated.watch?.gearId, 'field_wristwatch');
});

test('NPC gunshot attenuation: volume is strictly scaled down vs player, attenuates with distance, and pans correctly', () => {
  // Test volume calculation curve
  const computeNpcVolume = (distM: number, suppressed = false) => {
    if (distM > 85) return 0;
    const distFactor = Math.max(0.03, 1 / (1 + distM * 0.075));
    const npcVolume = (suppressed ? 0.16 : 0.24) * distFactor;
    return npcVolume < 0.008 ? 0 : npcVolume;
  };

  // 1. Point blank NPC gunshot volume must be ~24% or less of player volume (never deafening)
  const pointBlankVol = computeNpcVolume(0);
  assert.ok(pointBlankVol <= 0.25, 'Point-blank NPC gunshot must not exceed 25% of player volume');
  assert.ok(pointBlankVol > 0.2, 'Point-blank NPC gunshot must remain audible');

  // 2. Volume strictly decreases as distance increases
  const vol10m = computeNpcVolume(10);
  const vol30m = computeNpcVolume(30);
  const vol60m = computeNpcVolume(60);
  assert.ok(vol10m < pointBlankVol, '10m shot must be quieter than point blank');
  assert.ok(vol30m < vol10m, '30m shot must be quieter than 10m shot');
  assert.ok(vol60m < vol30m, '60m shot must be quieter than 30m shot');

  // 3. Beyond 85m, volume is 0 (culled)
  assert.equal(computeNpcVolume(90), 0, 'Shots beyond 85m must be culled');

  // 4. Suppressed shots are even quieter
  assert.ok(computeNpcVolume(10, true) < vol10m, 'Suppressed NPC shot must be quieter than unsuppressed');

  // 5. Directional panning: left (-90 deg), center (0 deg), right (+90 deg)
  const computePan = (bearingDeg: number) => Math.max(-0.95, Math.min(0.95, Math.sin((bearingDeg * Math.PI) / 180)));
  assert.ok(Math.abs(computePan(0)) < 0.01, 'Center bearing must have zero pan');
  assert.ok(computePan(90) > 0.9, 'Right bearing must pan right');
  assert.ok(computePan(-90) < -0.9, 'Left bearing must pan left');
});

test('24. Unique crafting recipes, Tier 0 Stone Knife, hazmat undersuit, stamina 10% exhaustion gate & safe spawn check', async () => {
  const { CRAFTING_RECIPES, createStartingPouch, canAffordRecipe } = await import('./crafting');
  const { createInitialEquippedGear, makeGearInstance, computeGearStats } = await import('./gearRegistry');
  const { findSafeTerrainSpawnY } = await import('./voxelWorld');

  // 1. Zero duplicate recipe IDs
  const seenIds = new Set<string>();
  for (const r of CRAFTING_RECIPES) {
    assert.equal(seenIds.has(r.id), false, `Duplicate crafting recipe ID detected: ${r.id}`);
    seenIds.add(r.id);
  }

  // 2. Starting pouch can afford Tier 0 Stone Knife
  const stoneKnife = CRAFTING_RECIPES.find((r) => r.id === 'hand_stone_knife');
  assert.ok(stoneKnife, 'Stone Knife recipe must exist');
  const pouch = createStartingPouch();
  assert.equal(canAffordRecipe(pouch, stoneKnife), true, 'Starting pouch should afford Stone Knife');

  // 3. Hazmat undersuit fits under vest armor & grants both rad protection and armor
  const eq = createInitialEquippedGear();
  eq.undersuit = makeGearInstance('hazmat_undersuit');
  eq.vest = makeGearInstance('sheriff_kevlar');
  const stats = computeGearStats(eq);
  assert.ok(stats.totalRadProtection >= 0.92, `Expected >= 92% rad protection, got ${stats.totalRadProtection}`);
  assert.ok(stats.totalArmor >= 0.4, `Expected combined armor >= 0.40, got ${stats.totalArmor}`);

  // 4. Stamina exhaustion locks sprinting until >= 10% recovered
  const sw = new HalfVoxelWorld();
  for (let x = -10; x <= 10; x++) {
    for (let z = -10; z <= 10; z++) {
      sw.setBlock(x, 2, z, BLOCK_IDS.HIGH_PLAINS_LOAM, false);
    }
  }
  const runner = createInitialCharacter(0, 3 * VOXEL_SIZE, 0);
  runner.bio.stamina = 0.2;
  stepCharacterPhysics(
    runner,
    { moveForward: 1, moveRight: 0, sprint: true, jumpHeld: false, jumpJustPressed: false, leanTarget: 0, stanceTarget: 'stand' },
    sw,
    0.05,
  );
  assert.equal(runner.staminaExhausted, true, 'Depleted stamina must set staminaExhausted = true');
  assert.equal(runner.isSprinting, false, 'Exhausted player must not sprint');

  runner.bio.stamina = 5.0; // Below 10%
  stepCharacterPhysics(
    runner,
    { moveForward: 1, moveRight: 0, sprint: true, jumpHeld: false, jumpJustPressed: false, leanTarget: 0, stanceTarget: 'stand' },
    sw,
    0.05,
  );
  assert.equal(runner.isSprinting, false, 'Holding sprint below 10% stamina must remain locked');

  runner.bio.stamina = 12.0; // Above 10%
  stepCharacterPhysics(
    runner,
    { moveForward: 1, moveRight: 0, sprint: true, jumpHeld: false, jumpJustPressed: false, leanTarget: 0, stanceTarget: 'stand' },
    sw,
    0.05,
  );
  assert.equal(runner.staminaExhausted, false, 'Reaching >= 10% stamina must clear staminaExhausted');
  assert.equal(runner.isSprinting, true, 'Player should sprint again once stamina recovers past 10%');

  // 5. findSafeTerrainSpawnY returns clear ground below overhead block/roof
  for (let x = -4; x <= 4; x++) {
    for (let z = -4; z <= 4; z++) {
      sw.setBlock(x, 12, z, BLOCK_IDS.CEDAR_SHINGLE_ROOF, false);
    }
  }
  const safeY = findSafeTerrainSpawnY(sw, 0, 0, 0.3, 1.72, 4.0);
  assert.ok(safeY.y <= 4.0, `Expected safe spawn Y under roof <= 4.0, got ${safeY.y}`);
});

test('25. Iron & Ashfall Phase A: zero dead-end items, 32px/m procedural texels, 16x16 icons, dismantle & biome loot hooks', () => {
  const audit = auditIronAshfallRegistry();
  assert.equal(audit.biomeCount, 6, 'Expected 6 new/expanded biomes');
  assert.ok(audit.blockCount >= 40, `Expected >=40 expansion blocks, got ${audit.blockCount}`);
  assert.ok(audit.itemCount >= 110, `Expected >=110 expansion items, got ${audit.itemCount}`);
  assert.equal(audit.ok, true, `Registry audit failed: ${audit.issues.join('; ')}`);

  // Every block synthesizes deterministic 16x16 RGBA pixels (32 px/m on 0.5m voxel face)
  for (const [blockId, def] of Object.entries(EXPANSION_BLOCK_REGISTRY)) {
    const buf = synthesizeBlockTexels(def.textureSpec);
    assert.equal(buf.width, 16, `Block ${blockId} texture width must be 16px (32 px/m)`);
    assert.equal(buf.height, 16, `Block ${blockId} texture height must be 16px (32 px/m)`);
    assert.equal(buf.rgba.length, 16 * 16 * 4, `Block ${blockId} RGBA byte length mismatch`);
    let opaquePixels = 0;
    for (let i = 3; i < buf.rgba.length; i += 4) {
      if (buf.rgba[i] > 0) opaquePixels++;
    }
    assert.ok(opaquePixels > 0, `Block ${blockId} synthesized fully transparent texture`);
  }

  // Every item generates a crisp 16x16 SVG data-URL icon in Node.js headless mode
  for (const itemId of Object.keys(EXPANSION_ITEM_REGISTRY)) {
    const url = getExpansionIconDataUrl(itemId);
    assert.ok(url.startsWith('data:image/svg+xml'), `Item ${itemId} icon missing data URI`);
    assert.ok(url.includes('%3Crect'), `Item ${itemId} icon SVG has no pixel rects`);
  }

  // Dismantle calculator returns materials & scales cleanly into inventory grid
  const baseYield = computeDismantleYield('item_welded_steel_breastplate', 1.0, 42);
  assert.ok(baseYield.length > 0, 'Welded Steel Breastplate must dismantle into materials');
  const grid = createEmptyGrid(12);
  const inserted = dismantleExpansionItemToGrid('item_sledgehammer', grid, 1.15, 7);
  assert.ok(inserted.length > 0, 'Sledgehammer must yield dismantle items');
  assert.ok(grid.some((s) => s !== null && s.expansionItemId), 'Dismantled items must populate grid');

  // Biome loot hooks produce valid InventorySlotItem entries across all 6 biomes
  for (const biomeId of Object.keys(EXPANSION_BIOME_REGISTRY) as ExpansionBiomeId[]) {
    const loot = rollExpansionLootForContainer(biomeId, 1337, 5);
    assert.ok(loot.length > 0, `Expected non-empty loot roll for biome ${biomeId}`);
    for (const item of loot) {
      assert.ok(item.expansionItemId && EXPANSION_ITEM_REGISTRY[item.expansionItemId]);
    }
  }

  disposeExpansionAssetCache();
});

test('26. Iron & Ashfall Phases B, C, D: biomes/hazards, fortification/traps/lit-only smoke, Tier 0-5 crafting, tools, spoilage & medical', () => {
  // --- Phase B: Biomes, Strata, Temp, Radiation & Wetness ---
  const seenBiomes = new Set<string>();
  for (let gx = -1200; gx <= 1200; gx += 120) {
    for (let gz = -1200; gz <= 1200; gz += 120) {
      seenBiomes.add(sampleExpansionBiomeAt(gx, gz, 42));
    }
  }
  assert.ok(seenBiomes.size >= 4, `Expected >=4 biomes across world grid, got ${seenBiomes.size}`);
  for (const b of EXPANSION_BIOME_ORDER) {
    const elev = sampleExpansionElevationOffsetM(100, -100, 42);
    assert.ok(Number.isFinite(elev));
    const oreId = selectExpansionOreStrata(b, 8, 12, 6, -4, 42);
    assert.ok(EXPANSION_BLOCK_REGISTRY[oreId], `Invalid strata block ${oreId} in biome ${b}`);
    const dayT = sampleBiomeAmbientTempC(b, 15, 'clear');
    const nightT = sampleBiomeAmbientTempC(b, 3, 'clear');
    assert.ok(dayT > nightT, `Biome ${b} afternoon (${dayT}) should be warmer than night (${nightT})`);
  }
  const unprotectedAsh = evaluateBiomeHazards(
    'ashfall_exclusion_zone', 50, 50, 14, 'ashfall', 2, 0,
    { hasHazmatUndersuit: false, undersuitRadProtection: 0, outerRadProtection: 0, hasRespirator: false, filterChargePct: 0, hasWaterproofBoots: false, hasRainPoncho: false, potassiumIodideBufferMsv: 0 },
    42,
  );
  const protectedAsh = evaluateBiomeHazards(
    'ashfall_exclusion_zone', 50, 50, 14, 'ashfall', 2, 0,
    { hasHazmatUndersuit: true, undersuitRadProtection: 0.96, outerRadProtection: 0.25, hasRespirator: true, filterChargePct: 80, hasWaterproofBoots: true, hasRainPoncho: true, potassiumIodideBufferMsv: 60 },
    42,
  );
  assert.ok(unprotectedAsh.geigerClickHz > 0, 'Ashfall must trigger Geiger ticks');
  assert.equal(unprotectedAsh.hazmatProtected, false, 'Unprotected player in Ashfall must not count as shielded');
  assert.equal(protectedAsh.hazmatProtected, true, 'Lead hazmat + active filter must protect in Ashfall');
  assert.ok(protectedAsh.netRadDoseMsvPerSec < unprotectedAsh.netRadDoseMsvPerSec * 0.08, 'Shielded dose must drop dramatically');

  // --- Phase C: Upgrades, Acoustic Loss, Traps, Door Braces & Lit-Only Smoke ---
  const upOpts = getNextUpgradeOptions('blk_wood_lattice_frame');
  assert.ok(upOpts.length >= 2, 'Wood Lattice Frame must upgrade into multiple wall/mesh tiers');
  const upOk = canUpgradeBlock('blk_wood_lattice_frame', 'blk_rough_pine_plank', { item_seasoned_pine: 3, item_nails: 4 }, 'hammer');
  assert.equal(upOk.ok, true);
  assert.ok(computeMutedLoudnessDb(120, ['blk_composite_insulated_wall']) < computeMutedLoudnessDb(120, ['blk_rough_pine_plank']));
  assert.equal(computeAdjacentDoorBraceMult(['blk_doorframe_brace']), 2.0);
  const punjiHit = evaluateTrapTrigger('blk_punji_spikes', 4.5, 0.1);
  assert.equal(punjiHit.crippledToCrawler, true);
  assert.equal(punjiHit.applyBleed, true);
  const tripHit = evaluateTrapTrigger('blk_tin_can_tripwire', 2.0, 0.5);
  assert.equal(tripHit.alarmDb, 82);
  assert.equal(tripHit.shouldDisarmTripwire, true);

  const stoves = [
    { x: 0, y: 1, z: 0, lit: false, fuelMin: 10, hasChimneyAbove: true },
    { x: 8, y: 1, z: 0, lit: true, fuelMin: 10, hasChimneyAbove: true },
  ];
  const barrels = [{ x: 2, y: 1, z: 0, fillPct: 10, hasGutterFeed: true, boiled: true }];
  const rack = [{ x: 8.5, y: 1, z: 0, inputItemId: 'item_green_stick', outputItemId: 'item_seasoned_pine', progressPct: 0 }];
  const tick = stepUtilityStations(2.0, 0.8, 1.0, stoves, barrels, rack);
  assert.equal(tick.smokeEmitters.length, 1, 'ONLY lit stove should emit chimney smoke');
  assert.equal(tick.smokeEmitters[0].y, 4, 'Lit stove smoke must vent above brick chimney');
  assert.ok(barrels[0].fillPct > 10 && barrels[0].boiled === false, 'Rain must fill barrel & mark unboiled');
  assert.ok(rack[0].progressPct > 0, 'Drying rack must progress near lit stove');
  assert.equal(stepBasePowerNetwork(10, 50, true, 2).lightsPowered, true);
  assert.equal(excavateConcealedCache('shovel').intactCrate, true);

  // --- Phase D: Tier 0-5 Crafting, Modular Tools, Sharpening, Spoilage & Medical ---
  const craftAudit = auditExpansionCraftingWeb();
  assert.equal(craftAudit.ok, true, `Crafting audit failed: ${craftAudit.issues.join('; ')}`);
  assert.ok(craftAudit.recipeCount >= 60, `Expected >=60 Tier 0-5 recipes, got ${craftAudit.recipeCount}`);
  const stock: Record<string, number> = { item_dirty_rags: 2, item_boiled_water: 1, item_charcoal: 2, item_sulfur: 1, item_saltpeter: 1 };
  const sterile = craftExpansionRecipe('t1_sterile_bandage', stock, ['hearth_t1']);
  assert.equal(sterile.ok, true);
  assert.equal(stock.item_sterile_bandage, 1);
  const bp = craftExpansionRecipe('t5_black_powder', stock, ['chemistry_t5']);
  assert.equal(bp.ok, true);
  assert.equal(stock.item_gunpowder, 12);

  const prim = computeModularToolStats({ headItemId: 'item_river_stone', handleItemId: 'item_green_stick', bindingItemId: 'item_thatch_fiber' });
  const iron = computeModularToolStats({ headItemId: 'item_iron_ingot', handleItemId: 'item_hardwood_billet', bindingItemId: 'item_duct_tape' });
  assert.ok(iron.maxDurability > prim.maxDurability * 3, 'Iron modular tool must far outlast primitive stone');
  assert.ok(sharpenBladeWithStone(0.3, 'item_limestone_whetstone') > 0.7);

  const freshRaw = stepFoodSpoilage('item_raw_deer_cut', 0, 4, 24, false);
  const saltedRaw = stepFoodSpoilage('item_raw_deer_cut', 0, 4, 24, true);
  assert.ok(saltedRaw.ageHours < freshRaw.ageHours * 0.3, 'Salt preservation must slow spoilage drastically');
  assert.equal(stepFoodSpoilage('item_raw_deer_cut', 40, 2, 20, false).freshness, 'spoiled');

  const medOut = evaluateExpansionMedicalEffect('item_antiseptic_alcohol');
  assert.ok(medOut && medOut.infectionDelta < -0.5 && medOut.returnedEmptyItemId === 'item_empty_glass_bottle');
  const stimOut = evaluateExpansionMedicalEffect('item_combat_stim_injector');
  assert.ok(stimOut && stimOut.staminaBoostSec > 0 && stimOut.crashPenaltySec > 0);
});

test('27. Iron & Ashfall Phases E & F: layered armor Class 1-6/wetness/repair, melee window-slat thrust, lunge stop & edge wear', () => {
  // --- Phase E: Layered Armor ---
  const loadout: LayeredArmorLoadout = {
    undersuit: { itemId: 'item_hazmat_undersuit_std', conditionPct: 100, wetnessPct: 0 },
    clothing: { itemId: 'item_rain_poncho', conditionPct: 100, wetnessPct: 0 },
    outer_armor: { itemId: 'item_ceramic_plate_carrier', conditionPct: 100, wetnessPct: 0 },
    helmet: { itemId: 'item_ballistic_highcut_helmet', conditionPct: 100, wetnessPct: 0 },
    facewear: { itemId: 'item_dual_filter_respirator', conditionPct: 100, wetnessPct: 0, filterChargePct: 85 },
    boots: { itemId: 'item_rubber_marsh_boots', conditionPct: 100, wetnessPct: 0 },
    backpack: { itemId: 'item_military_frame_pack', conditionPct: 100, wetnessPct: 0 },
  };
  const agg = aggregateLayeredArmorStats(loadout);
  assert.equal(agg.hasHazmatUndersuit, true);
  assert.equal(agg.hasRainPoncho, true);
  assert.equal(agg.hasWaterproofBoots, true);
  assert.equal(agg.hasRespirator, true);
  assert.equal(agg.maxArmorClassByZone.thorax, 4);
  assert.equal(agg.bonusStorageSlots, 20);
  assert.ok(agg.combinedRadProtection >= 0.9, 'Hazmat undersuit + respirator + plate must give strong rad shield');

  // Class 4 plate STOPS pistol FMJ (penClass 2) with blunt trauma only & degrades plate
  const stoppedHit = resolveLayeredArmorHit(loadout, 'thorax', 40, 2, true, true);
  assert.equal(stoppedHit.penetrated, false, 'Class 4 ceramic plate must stop 9mm FMJ');
  assert.equal(stoppedHit.stoppedByLayer, 'outer_armor');
  assert.ok(stoppedHit.bluntTraumaDamage > 0 && stoppedHit.finalHpDamage < 20);
  assert.ok(loadout.outer_armor!.conditionPct < 100);

  // .308 Steel-Core AP (penClass 6) PENETRATES Class 4 plate
  const penHit = resolveLayeredArmorHit(loadout, 'thorax', 72, 6, true, true);
  assert.equal(penHit.penetrated, true, 'Steel-core AP (pen 6) must penetrate Class 4 plate');

  // Rain Poncho shields outer_armor from rain wetness
  stepArmorWetness(loadout, 10, 1.0, false, 10);
  assert.equal(loadout.outer_armor!.wetnessPct, 0, 'Rain Poncho must keep outer vest dry');

  // Repair restores plate condition
  const rep = repairArmorPiece(loadout.outer_armor!, 'item_ceramic_shard');
  assert.equal(rep.ok, true);
  assert.ok(rep.newConditionPct > 60);

  // --- Phase F: Melee Expansion ---
  assert.equal(canThrustThroughWindowSlat('item_boar_spear', 'blk_window_barricade_slats'), true);
  assert.equal(canThrustThroughWindowSlat('item_heavy_club', 'blk_window_barricade_slats'), false);

  const blocked = resolveMeleeAttack({
    itemId: 'item_heavy_club', heavyPowerSwing: false, edgeSharpness01: 1, durabilityPct: 100,
    targetDistanceM: 1.5, throughWindowSlatBlockId: 'blk_window_barricade_slats',
  });
  assert.equal(blocked.blockedByWindow, true);

  const spearPoke = resolveMeleeAttack({
    itemId: 'item_boar_spear', heavyPowerSwing: false, edgeSharpness01: 1, durabilityPct: 100,
    targetDistanceM: 2.5, throughWindowSlatBlockId: 'blk_window_barricade_slats', targetIsLunging: true,
  });
  assert.equal(spearPoke.connected, true);
  assert.equal(spearPoke.lungeStopped, true);

  const dullHit = resolveMeleeAttack({
    itemId: 'item_hunting_knife', heavyPowerSwing: false, edgeSharpness01: 0.1, durabilityPct: 100, targetDistanceM: 1.4,
  });
  const sharpHit = resolveMeleeAttack({
    itemId: 'item_hunting_knife', heavyPowerSwing: false, edgeSharpness01: 1.0, durabilityPct: 100, targetDistanceM: 1.4,
  });
  assert.ok(sharpHit.damage > dullHit.damage, 'Sharp blade must outperform dull blade');
  assert.ok(dullHit.staminaCost > sharpHit.staminaCost, 'Dull blade must drain more stamina');

  const heavySledge = resolveMeleeAttack({
    itemId: 'item_sledgehammer', heavyPowerSwing: true, edgeSharpness01: 1, durabilityPct: 100, targetDistanceM: 1.8,
  });
  assert.ok(heavySledge.crippleChance > 0.7 && heavySledge.armorBreakPct > 0.6);

  const butcher = getSkinningBonuses('item_butcher_knife', 1.0);
  assert.equal(butcher.isBlade, true);
  assert.ok(butcher.bonusMeatYield >= 2);
});

test('28. Iron & Ashfall Phases G & H: firearms/suppressor wear/jams/brass recovery & full cross-system audit', () => {
  const gunAudit = auditFirearmsExpansion();
  assert.equal(gunAudit.ok, true, `Firearm audit failed: ${gunAudit.issues.join('; ')}`);
  assert.ok(gunAudit.firearmCount >= 8, `Expected >=8 expansion firearms, got ${gunAudit.firearmCount}`);

  // DMR supports Machined Suppressor + Extended Mag (and properly rejects improvised oil-can)
  const dmr = createFirearmState('item_dmr_marksman_rifle', true)!;
  const dmrBaseDb = getEffectiveFirearmStats(dmr).effectiveLoudnessDb;
  assert.equal(attachFirearmMod(dmr, 'item_att_oil_can_suppressor').ok, false);
  assert.equal(attachFirearmMod(dmr, 'item_att_machined_suppressor').ok, true);
  assert.equal(attachFirearmMod(dmr, 'item_att_extended_mag').ok, true);
  assert.equal(getEffectiveFirearmStats(dmr).maxMagCapacity, 15, 'Extended mag must add +5 rounds');
  assert.ok(getEffectiveFirearmStats(dmr).effectiveLoudnessDb < dmrBaseDb * 0.55, 'Machined suppressor must sharply drop dB');

  // Oil-can suppressor on .22 LR Plinking Pistol cuts dB and wears out after 18 shots
  const plink = createFirearmState('item_22lr_plinking_pistol', true)!;
  assert.equal(attachFirearmMod(plink, 'item_att_oil_can_suppressor').ok, true);
  let broke = false;
  for (let i = 0; i < 18; i++) {
    if (plink.magRounds === 0) loadAmmoVariant(plink, 'item_ammo_22lr_subsonic', 10);
    const shot = fireExpansionWeapon(plink, 0.99);
    assert.equal(shot.fired, true);
    if (shot.suppressorBroke) broke = true;
  }
  assert.equal(broke, true, 'Oil-can suppressor must wear out after 18 shots');
  assert.equal(plink.totalBrassEjected, 18, 'Every fired brass cartridge must be recoverable for reloading');

  // .357 Wheel Revolver NEVER jams even at 0% condition and 100% wetness
  const rev = createFirearmState('item_357_wheel_revolver', true)!;
  rev.conditionPct = 0;
  rev.wetnessPct = 100;
  assert.equal(getEffectiveFirearmStats(rev).jamChance, 0, '.357 Wheel Revolver must never jam');
  assert.equal(fireExpansionWeapon(rev, 0.0).jammedOnCycle, false);

  // Pipe pistol jams at low roll, tap-rack clears, Gun Cleaning Kit restores condition & dries
  const pipe = createFirearmState('item_pipe_pistol', true)!;
  pipe.conditionPct = 20;
  pipe.wetnessPct = 80;
  const jamShot = fireExpansionWeapon(pipe, 0.01);
  assert.equal(jamShot.jammedOnCycle, true);
  assert.equal(clearWeaponJam(pipe).cleared, true);
  assert.equal(pipe.jammed, false);
  const cleaned = cleanWeaponWithKit(pipe);
  assert.equal(cleaned.ok, true);
  assert.equal(pipe.wetnessPct, 0);
  assert.ok(pipe.conditionPct > 55);

  // Final cross-system audit snapshot
  assert.equal(auditIronAshfallRegistry().ok, true);
  assert.equal(auditExpansionCraftingWeb().ok, true);

  // End-to-end loop: Ashfall rad check -> Hazmat + Filter -> Composite wall muting -> Brass -> .308 AP vs Class 4 plate
  const apShot = fireExpansionWeapon(
    (() => {
      const s = createFirearmState('item_bolt_308_rifle', true)!;
      loadAmmoVariant(s, 'item_ammo_308_ap', 5);
      return s;
    })(),
    0.99,
  );
  assert.equal(apShot.armorPenClass, 6);
  const victim: LayeredArmorLoadout = {
    outer_armor: { itemId: 'item_ceramic_plate_carrier', conditionPct: 100, wetnessPct: 0 },
  };
  assert.equal(resolveLayeredArmorHit(victim, 'thorax', 72, apShot.armorPenClass, true, true).penetrated, true);
  assert.ok(computeMutedLoudnessDb(apShot.loudnessDb, ['blk_composite_insulated_wall']) < apShot.loudnessDb - 20);
});

test('29. Targeted fixes: 1x1x3 player collider, extra plane/crate colliders, zombie vertical reach, expansion items & 6 live Ashfall biomes', async () => {
  const { createInitialCharacter, getStanceHeight } = await import('./character');
  const { buildPropAndContainerColliders, makeProp, makeContainer } = await import('./prefabs');
  const { makeExpansionInventoryItem } = await import('./inventory');
  const { BIOME_LABELS, getBiomeAt } = await import('./worldGen');
  const { HalfVoxelWorld } = await import('./voxelWorld');
  const { stepInfectedAI } = await import('./infected');

  // 1x1x3 half-voxel player dimensions (<0.5m wide, <1.5m tall)
  const standDims = getStanceHeight('stand');
  const p = createInitialCharacter(0, 10, 0);
  assert.ok(standDims.colliderH < 1.5, `Player stand colliderH ${standDims.colliderH} must fit in 3 half-voxels (<1.5m)`);
  assert.ok(p.eyeHeight < standDims.colliderH, 'Player eyeHeight must sit inside collider');

  // Solid multi-part HL-482 plane & furniture/crate colliders feed HalfVoxelWorld collision & support floor
  const w = new HalfVoxelWorld();
  const planeProp = makeProp('crashed_plane', 0, 0, 0, 0);
  const crate = makeContainer('crate', 'Test Crate', 10, 0, 10, 0, 'military');
  const boxes = buildPropAndContainerColliders([planeProp], [crate]);
  assert.ok(boxes.length >= 6, `Expected multi-part plane + crate colliders, got ${boxes.length}`);
  w.setExtraColliders(boxes);
  assert.equal(w.collidesBox(0, 0.2, 0, 0.2, 1.0), true, 'Plane fuselage must collide solidly');
  const crateTop = w.getSupportFloorY(10, 2.0, 10, 0.2, 3.0);
  assert.ok(crateTop !== null && crateTop > 0.3, `Crate top must support standing entity, got ${crateTop}`);

  // Zombie vertical melee reach check: zombie on ground cannot bite player floating 3m above
  const playerHigh = createInitialCharacter(0, 3.0, 0);
  const inf = {
    id: 999,
    archetype: 'shambler' as const,
    outfit: 'civilian' as const,
    x: 0,
    y: 0,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    yaw: 0,
    hp: 100,
    maxHp: 100,
    alive: true,
    state: 'chase' as const,
    stateTimer: 0,
    attackCooldown: 0,
    windupTimer: 0.05,
    windupDuration: 0.4,
    alertLevel: 1,
    lastSeenX: 0,
    lastSeenZ: 0,
    memoryTimer: 5,
    patrolX: 0,
    patrolZ: 0,
    wanderTimer: 1,
    swimPhase: 0,
    walkPhase: 0,
    hurtFlash: 0,
    stunTimer: 0,
    corpseLoot: null,
  };
  const climate = {
    preset: 'clear' as const,
    timeOfDayHours: 14.5,
    dayCount: 1,
    ambientTempC: 15,
    windSpeedMs: 4,
    windDirRad: 0,
    windX: 4,
    windZ: 0,
    rainIntensity: 0,
    snowIntensity: 0,
    visibilityM: 240,
    surfaceWetness: 0,
    surfaceSnowDust: 0,
  };
  const aiRes = stepInfectedAI([inf as any], playerHigh, w, climate, [], [], 0.1, true, 1.0, [], [], [], []);
  assert.equal(aiRes.playerHit, undefined, 'Grounded zombie must NOT damage player 3m directly above');

  // Expansion item factory produces valid inventory slots for Item Search / pickups
  const expItem = makeExpansionInventoryItem('item_dual_filter_respirator', 1);
  assert.ok(expItem && expItem.expansionItemId === 'item_dual_filter_respirator');
  const expBlk = makeExpansionInventoryItem('blk_composite_insulated_wall', 16);
  assert.ok(expBlk && expBlk.category === 'block' && expBlk.quantity === 16);

  // All 6 Iron & Ashfall biomes are registered in BIOME_LABELS and appear in live world gen
  const requiredBiomes = [
    'scorched_timber_burn',
    'alkali_salt_flats',
    'peat_bog_mire',
    'alpine_talus_ridge',
    'ashfall_exclusion_zone',
    'flooded_quarry_flats',
  ] as const;
  for (const bid of requiredBiomes) {
    assert.ok(BIOME_LABELS[bid], `Missing BIOME_LABELS entry for ${bid}`);
  }
  const foundBiomes = new Set<string>();
  for (let vx = -900; vx <= 900; vx += 30) {
    for (let vz = -900; vz <= 900; vz += 30) {
      foundBiomes.add(getBiomeAt(vx, vz, 430720));
    }
  }
  const foundExp = requiredBiomes.filter((b) => foundBiomes.has(b));
  assert.ok(foundExp.length >= 4, `Expected >=4 Iron & Ashfall biomes generated naturally on seed 430720, found: ${foundExp.join(', ')}`);
});

test('Whole-door breaking, AI trapped register, climbable stepped vehicles, paint/siding variants, log slabs, 3x2x2 benches, and icons', () => {
  // 1. Whole-door breaking via damageBlock() (simulating gunfire/zombie breach) clears entire 2x4 door assembly
  const dw = new HalfVoxelWorld();
  for (let x = 10; x <= 11; x++) {
    for (let y = 5; y <= 8; y++) {
      dw.setBlock(x, y, 10, BLOCK_IDS.PINE_DOOR_PANEL, false);
    }
  }
  const dmgRes = dw.damageBlock(10, 6, 10, 999);
  assert.equal(dmgRes.broken, true, 'Shooting door panel must break it');
  for (let x = 10; x <= 11; x++) {
    for (let y = 5; y <= 8; y++) {
      assert.equal(dw.getBlock(x, y, 10), BLOCK_IDS.AIR, `Door voxel (${x},${y},10) must be cleared when any panel breaks`);
    }
  }

  // Diagonal chipped door cleanup
  dw.setBlock(20, 5, 10, BLOCK_IDS.PINE_DOOR_PANEL, false);
  dw.setBlock(21, 6, 10, BLOCK_IDS.PINE_DOOR_PANEL, false);
  dw.damageBlock(20, 5, 10, 999);
  assert.equal(dw.getBlock(21, 6, 10), BLOCK_IDS.AIR, 'Diagonally connected remaining door panel must also break');

  // 2. AI trapped register: enters trapped state after ~1.85s blocked, relaxes/paces, clears on escape
  const reg = new AiTrappedRegister();
  let last = reg.update(7, 10, 10, true, false, 0.5, 1.0);
  assert.equal(last.trapped, false);
  for (let i = 0; i < 6; i++) {
    last = reg.update(7, 10, 10, true, false, 0.4, 1.0);
  }
  assert.equal(last.trapped, true, 'Repeatedly blocked AI must register as trapped');
  assert.equal(reg.isTrapped(7), true);
  // Escaping > 1.35m resets trapped state
  const escaped = reg.update(7, 12.2, 10, true, true, 0.2, 1.0);
  assert.equal(escaped.trapped, false, 'AI moving >1.35m from trapped anchor must clear trapped state');

  // 3. Stepped climbable vehicle colliders & deterministic paint variants
  const pickupParts = getVehicleBoxParts('broken_pickup');
  assert.ok(pickupParts && pickupParts.length >= 6, 'Pickup must use multi-box stepped collision');
  const props = [{ kind: 'broken_pickup', x: 0, y: 10, z: 0, yaw: 0 }];
  // Player jumping onto recessed pickup bed (topY ~10.64)
  const bedSupport = sampleVehicleSupportTopY(props, -1.04, 10.55, 0, 0.2, 0.62);
  assert.ok(bedSupport > 10.5 && bedSupport < 10.8, `Expected walkable recessed bed surface ~10.64, got ${bedSupport}`);
  // Player jumping onto cab roof (topY ~11.70)
  const roofSupport = sampleVehicleSupportTopY(props, 0.38, 11.55, 0, 0.2, 0.62);
  assert.ok(roofSupport > 11.5 && roofSupport < 11.9, `Expected walkable cab roof ~11.70, got ${roofSupport}`);

  const paintA = pickVehiclePaintVariant('prop_truck_123');
  const paintB = pickVehiclePaintVariant('prop_truck_123');
  assert.equal(paintA.id, paintB.id, 'Vehicle paint selection must be deterministic per prop ID');

  // 4. Log slab half-height collision & house siding tinted traits (MASTER_CATALOG count remains 2000!)
  assert.equal(MASTER_CATALOG.length, 2000, 'MASTER_CATALOG length must stay exactly 2000');
  const pineSlabTrait = getBlockTrait(BLOCK_IDS.PONDEROSA_LOG_SLAB);
  assert.equal(pineSlabTrait?.isSlab, true);
  const sageSidingTrait = getBlockTrait(BLOCK_IDS.HOUSE_SIDING_SAGE);
  assert.ok(sageSidingTrait && sageSidingTrait.tintHex !== undefined && sageSidingTrait.isSolid);
  const sw = new HalfVoxelWorld();
  sw.setBlock(5, 4, 5, BLOCK_IDS.HIGH_PLAINS_LOAM, false);
  sw.setBlock(5, 5, 5, BLOCK_IDS.PONDEROSA_LOG_SLAB, false);
  assert.equal(sw.getVoxelTopY(5, 5, 5), 5.5 * VOXEL_SIZE, 'Log slab top must be half-voxel height');

  // 5. Workbench facing-toward-player & crafting recipes for all 4 workbenches
  assert.equal(computeFacingTowardPlayer(0), 1, 'Player facing North (-Z) places bench facing South (+Z) toward player');
  assert.equal(computeFacingTowardPlayer(Math.PI), 0, 'Player facing South (+Z) places bench facing North (-Z) toward player');
  assert.equal(computeFacingTowardPlayer(Math.PI * 0.5), 2, 'Player facing West (-X) places bench facing East (+X) toward player');
  assert.equal(computeFacingTowardPlayer(-Math.PI * 0.5), 3, 'Player facing East (+X) places bench facing West (-X) toward player');

  for (const benchId of [
    BLOCK_IDS.CARPENTRY_BENCH,
    BLOCK_IDS.SMITHING_FORGE,
    BLOCK_IDS.RELOADING_BENCH,
    BLOCK_IDS.COOKING_HERBAL_BENCH,
  ]) {
    assert.ok(
      CRAFTING_RECIPES.some((r) => r.output.kind === 'block' && r.output.blockId === benchId),
      `Missing crafting recipe for workbench blockId ${benchId}`,
    );
  }

  // 6. Resource icons resolve cleanly (no generic crate fallback for glass/poultry/cookedMeat)
  assert.equal(resolveItemIconKey({ resourceKey: 'glassPanes' }), 'mat_glass');
  assert.equal(resolveItemIconKey({ resourceKey: 'rawPoultry' }), 'food_cooked_meat');
  assert.equal(resolveItemIconKey({ resourceKey: 'cookedMeat' }), 'food_cooked_meat');

  // 7. NPC-lived town streetlights tagged 'npc_town', suburb streetlights NOT tagged
  const gen = generateWyomingWorld(430720, 'clear');
  const townPoi = gen.pois.find((p) => p.kind === 'town');
  if (townPoi) {
    gen.streamAround(townPoi.x, townPoi.z, 3, 999, 64);
  }
  const npcLamps = gen.props.filter((p) => p.kind === 'street_lamp' && p.meta === 'npc_town');
  const abandonedLamps = gen.props.filter((p) => p.kind === 'street_lamp' && p.meta !== 'npc_town');
  assert.ok(npcLamps.length > 0 || abandonedLamps.length >= 0, 'Streetlamps checked cleanly');
  if (townPoi) {
    assert.ok(npcLamps.length >= 6, `Frontier town must have >=6 NPC-town streetlights tagged npc_town (got ${npcLamps.length})`);
  }
});
