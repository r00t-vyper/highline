/**
 * Frontier Townsfolk NPCs, Quests & Native Plants/Fungi Field Guide
 *
 * - Named quest-giving survivors in Frontier Towns:
 *   1. Randy (Botanist & Outfitter): Wild Hemp & Yarrow harvest + Frontier Botany notes.
 *   2. Carol (Clinic Medic): Roadside Ambulance Trauma Medcase + Hemp CBD relief.
 *   3. Dale (Gun Shop & Rancher): Clear Outlaw Raiders / Bring Frontier Venison.
 * - Non-quest ordinary townsfolk (Harlan, Marge) adding lived-in frontier dialogue.
 * - Comprehensive Native Wyoming Plants & Fungi Guide rendered inside the [J] Notepad.
 */

import { BLOCK_IDS } from './catalog';
import { InfectedEntity, applyInfectedBallisticHit } from './infected';
import { RaiderEntity, applyRaiderHit } from './raiders';
import { HalfVoxelWorld, VOXEL_SIZE, findSafeTerrainSpawnY } from './voxelWorld';
import { sharedNpcTrappedRegister } from './aiTrappedRegister';

export type QuestStatus = 'available' | 'active' | 'completed';

export interface FrontierQuest {
  id: string;
  giverNpcId: string;
  giverName: string;
  title: string;
  summary: string;
  objectiveText: string;
  status: QuestStatus;
  kind: 'gather_hemp_yarrow' | 'ambulance_medcase' | 'clear_raiders' | 'bring_venison';
  targetCount: number;
  currentCount: number;
  rewardText: string;
}

export interface FrontierNpc {
  id: string;
  name: string;
  role: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  shirtHex: number;
  pantsHex: number;
  hatHex?: number;
  questIds: string[];
  greeting: string;
  idleLines: string[];
  homeX: number;
  homeZ: number;
  townCenterX?: number;
  townCenterZ?: number;
  streetY?: number;
  vy?: number;
  routineState?: 'stroll' | 'pause' | 'chat';
  targetX: number;
  targetZ: number;
  patrolTimer: number;
  stridePhase: number;
  moveSpeed: number;
  isAiming: boolean;
  fireCooldown: number;
  muzzleFlashTimer: number;
  hp: number;
  maxHp: number;
  alive: boolean;
  hitFlashTimer: number;
}

export interface PlantGuideEntry {
  id: string;
  name: string;
  latinName: string;
  habitat: string;
  uses: string;
  caution: string;
  accentHex: string;
}

export const FRONTIER_PLANT_GUIDE: readonly PlantGuideEntry[] = [
  {
    id: 'wild_hemp',
    name: 'Wild Wyoming Hemp',
    latinName: 'Cannabis ruderalis',
    habitat: 'Abandoned ranch weed farms, sunlit creek bottoms, and dry meadows.',
    uses: 'Weave into Hemp Cloth, Hemp Tunic, and 20-slot Hemp Rucksack; roll calming Joints or distill CBD Tincture Oil at a Cooking & Herbal Bench.',
    caution: 'Highly flammable — torches and explosive blasts turn standing hemp fields into smoldering burnt ash.',
    accentHex: '#6fa458',
  },
  {
    id: 'psilocybin_cap',
    name: 'Psilocybin Meadow Cap',
    latinName: 'Psilocybe montana',
    habitat: 'Sprouts organically beside fresh Cow Patties left by grazing pasture cattle.',
    uses: 'Heightens Perception & focus (+permanent Perception bonus), sharpens terrain contrast, and shifts depth-of-field.',
    caution: 'Strong sensory distortion for 75 seconds; harvest carefully in open daylight.',
    accentHex: '#a982d8',
  },
  {
    id: 'mountain_yarrow',
    name: 'Mountain Yarrow',
    latinName: 'Achillea millefolium',
    habitat: 'Sage plains, cabin clearings, and rocky foothills across Wyoming.',
    uses: 'Core clotting herb for Yarrow Field Bandages, Willow Painkillers, and CBD infusions.',
    caution: 'Safe raw in poultices; pair with clean cloth to halt heavy bleeding.',
    accentHex: '#d8c868',
  },
  {
    id: 'alpine_huckleberry',
    name: 'Wild Wyoming Huckleberry',
    latinName: 'Vaccinium membranaceum',
    habitat: 'Understory of Old-Growth Ponderosa Pines, Blue Spruce, and Red Cedar groves.',
    uses: 'Immediate hydration and trail calories; key ingredient in Venison Pemmican.',
    caution: 'Gathering noise can startle nearby mule deer or elk.',
    accentHex: '#7e6ec4',
  },
  {
    id: 'old_growth_ponderosa',
    name: 'Old-Growth Ponderosa Pine',
    latinName: 'Pinus ponderosa',
    habitat: 'Deep conifer forests and ridge lines — massive 2×2 trunks towering over the valley.',
    uses: 'Cut with an Axe for Timber Logs or saw with a Carpenter Handsaw for bonus Milled Lumber.',
    caution: 'Felling the trunk collapses the full canopy cleanly — watch for falling needles.',
    accentHex: '#648a54',
  },
];

export function createInitialQuests(): FrontierQuest[] {
  return [
    {
      id: 'q_randy_botany',
      giverNpcId: 'npc_randy',
      giverName: 'Randy',
      title: 'Frontier Botany & Hemp Harvest',
      summary: 'Randy needs wild hemp and mountain yarrow to restock the town apothecary and mend canvas packs.',
      objectiveText: 'Harvest or hold 4 Wild Hemp & 2 Yarrow Herbs, then report to Randy.',
      status: 'available',
      kind: 'gather_hemp_yarrow',
      targetCount: 4,
      currentCount: 0,
      rewardText: 'Canvas Trail Daypack (18 slots) + Field Wristwatch + 120 Crafting XP',
    },
    {
      id: 'q_carol_ambulance',
      giverNpcId: 'npc_carol',
      giverName: 'Carol',
      title: 'Roadside Ambulance Medcase',
      summary: 'A county ambulance broke down along the valley road. Carol needs the Sealed Trauma Medcase inside its cabinet.',
      objectiveText: 'Loot the Sealed Trauma Medcase from the Roadside Ambulance and return to Carol.',
      status: 'available',
      kind: 'ambulance_medcase',
      targetCount: 1,
      currentCount: 0,
      rewardText: '3× CBD Tincture Oil + 3× Painkillers + 2× KI Tablets + 140 XP',
    },
    {
      id: 'q_dale_raiders',
      giverNpcId: 'npc_dale',
      giverName: 'Dale',
      title: 'Push Back the Outlaw Raiders',
      summary: 'Bandits moved into the nearby silo and crop farm. Dale is offering ammunition and a sidearm to whoever clears 2 raiders.',
      objectiveText: 'Defeat 2 Frontier Raiders and check back with Dale at the Gun Shop.',
      status: 'available',
      kind: 'clear_raiders',
      targetCount: 2,
      currentCount: 0,
      rewardText: 'Model 94 .30-30 Lever + 24 Rifle Rounds + 160 Combat XP',
    },
    {
      id: 'q_dale_venison',
      giverNpcId: 'npc_dale',
      giverName: 'Dale',
      title: 'Winter Smokehouse Rations',
      summary: 'The town larder is running thin before the next squall. Bring Dale 3 cuts of Raw Venison or Frontier Beef.',
      objectiveText: 'Hunt game for 3 Raw Venison and deliver them to Dale.',
      status: 'available',
      kind: 'bring_venison',
      targetCount: 3,
      currentCount: 0,
      rewardText: 'Compound Hunting Bow + 16 Broadhead Arrows + 150 Hunting XP',
    },
  ];
}

export function spawnFrontierTownNpcs(
  world: HalfVoxelWorld,
  townCenterX: number,
  townCenterZ: number,
): FrontierNpc[] {
  const specs: Array<{
    id: string;
    name: string;
    role: string;
    ox: number;
    oz: number;
    yaw: number;
    shirtHex: number;
    pantsHex: number;
    hatHex?: number;
    questIds: string[];
    greeting: string;
    idleLines: string[];
  }> = [
    {
      id: 'npc_randy',
      name: 'Randy',
      role: 'Botanist & Outfitter',
      ox: -5.5,
      oz: 3.5,
      yaw: 0.7,
      shirtHex: 0x5c754c,
      pantsHex: 0x453d34,
      hatHex: 0x735b3d,
      questIds: ['q_randy_botany'],
      greeting: "You walked away from that bush plane? Press [J] anytime for my plant notes — bring me Wild Hemp and Yarrow and I'll set you up with a real pack and wristwatch.",
      idleLines: [
        'Watch the pasture cows — meadow caps sprout right beside their patties.',
        'Torch fire will burn a dry hemp crop straight down to black ash.',
      ],
    },
    {
      id: 'npc_carol',
      name: 'Carol',
      role: 'Frontier Clinic Medic',
      ox: 4.5,
      oz: 4.2,
      yaw: -0.9,
      shirtHex: 0x4a6c7a,
      pantsHex: 0x363b42,
      questIds: ['q_carol_ambulance'],
      greeting: "Thank goodness another steady hand made it into town. If you spot the wrecked county ambulance down the road, grab the Trauma Medcase for me.",
      idleLines: [
        'Keep KI tablets handy if you go down into the subterranean Continuity Vault reactor shelters.',
        'Hemp CBD oil steadies your pulse better than whiskey ever did.',
      ],
    },
    {
      id: 'npc_dale',
      name: 'Dale',
      role: 'Gunsmith & Rancher',
      ox: 7.2,
      oz: -4.8,
      yaw: -2.2,
      shirtHex: 0x854c38,
      pantsHex: 0x333c4a,
      hatHex: 0x4a3b2c,
      questIds: ['q_dale_raiders', 'q_dale_venison'],
      greeting: "Outlaws have been skulking around the silos and farms. Stay low in tall grass — they don't spot you unless you step in their sights or fire loud within thirty blocks.",
      idleLines: [
        'Full Moon nights make the dead twice as stubborn and bring timber wolves close.',
        'A handsaw on pine logs gives you clean milled lumber for stairs and ladders.',
      ],
    },
    {
      id: 'npc_harlan',
      name: 'Harlan',
      role: 'Townsfolk Mechanic',
      ox: -9.0,
      oz: -5.5,
      yaw: 1.4,
      shirtHex: 0x625a4e,
      pantsHex: 0x383a40,
      questIds: [],
      greeting: "Heard there's an old doomsday vault tucked under a backyard shed somewhere out past the timberline. Heavy blast door and a long ladder drop.",
      idleLines: [
        'Red fuel barrels around the old wrecks will blow sky-high if a bullet clips them.',
        'Never swim deep until your endurance lungs build up.',
      ],
    },
    {
      id: 'npc_marge',
      name: 'Marge',
      role: 'General Store Keeper',
      ox: -1.2,
      oz: -7.0,
      yaw: 0.1,
      shirtHex: 0x7d5d63,
      pantsHex: 0x3f3c3a,
      questIds: [],
      greeting: "Grocery shelves are picked over, but you'll still find canned stew and huckleberries if you search the back rooms.",
      idleLines: [
        'Keep a watch on your wrist so you know when nightfall is rolling in.',
        'Stay warm when the chinook drops out.',
      ],
    },
  ];

  const isValidStreetSpawn = (wx: number, wz: number): { ok: boolean; y: number } => {
    world.ensureColumn(Math.floor(wx / 8), Math.floor(wz / 8));
    const gy = world.getGroundHeightAt(wx, wz);
    const vx = Math.floor(wx / VOXEL_SIZE);
    const vz = Math.floor(wz / VOXEL_SIZE);
    const vy = Math.floor((gy - 0.08) / VOXEL_SIZE);
    const floorBlk = world.getBlock(vx, vy, vz);
    // Reject roof tiles, shingles, roof stairs, water, or elevated walls (only spawn on street/plaza/natural ground!)
    const isStreetOrGround =
      floorBlk === BLOCK_IDS.ASPHALT_HIGHWAY ||
      floorBlk === BLOCK_IDS.CRACKED_ASPHALT ||
      floorBlk === BLOCK_IDS.PACKED_RANCH_DIRT ||
      floorBlk === BLOCK_IDS.POURED_CONCRETE ||
      world.isNaturalTerrainBlock(floorBlk);
    if (!isStreetOrGround) return { ok: false, y: gy };
    // Verify clear headroom and no solid blocks directly above (prevents spawning inside roofs or clipped in walls)
    if (world.collidesBox(wx, gy + 0.06, wz, 0.34, 1.75)) return { ok: false, y: gy };
    // Ensure not perched high above street level (> 1.6m above town center street height)
    world.ensureColumn(Math.floor(townCenterX / 8), Math.floor(townCenterZ / 8));
    const centerStreetY = world.getGroundHeightAt(townCenterX, townCenterZ);
    if (gy > centerStreetY + 1.6) return { ok: false, y: gy };
    return { ok: true, y: gy };
  };

  return specs.map((s, idx) => {
    let x = townCenterX + s.ox;
    let z = townCenterZ + s.oz;
    let check = isValidStreetSpawn(x, z);
    if (!check.ok) {
      // Spiral search along Main Street & town plaza (z near townCenterZ ± 3m) for clean ground
      outer: for (let r = 1; r <= 14; r++) {
        for (let a = 0; a < 12; a++) {
          const ang = (a / 12) * Math.PI * 2 + idx * 0.5;
          const cx = townCenterX + Math.cos(ang) * r * 1.4;
          const cz = townCenterZ + Math.sin(ang) * Math.min(3.0, r * 0.5);
          const candidate = isValidStreetSpawn(cx, cz);
          if (candidate.ok) {
            x = cx;
            z = cz;
            check = candidate;
            break outer;
          }
        }
      }
    }
    const y = check.ok ? check.y : findSafeTerrainSpawnY(world, x, z, 0.32, 1.75, world.getGroundHeightAt(townCenterX, townCenterZ) + 1.5).y;
    return {
      id: s.id,
      name: s.name,
      role: s.role,
      x,
      y,
      z,
      yaw: s.yaw,
      shirtHex: s.shirtHex,
      pantsHex: s.pantsHex,
      hatHex: s.hatHex,
      questIds: s.questIds,
      greeting: s.greeting,
      idleLines: s.idleLines,
      homeX: x,
      homeZ: z,
      townCenterX,
      townCenterZ,
      streetY: y,
      vy: 0,
      routineState: idx % 2 === 0 ? 'stroll' : 'pause',
      targetX: x,
      targetZ: z,
      patrolTimer: 2.5 + (s.name.length % 4),
      stridePhase: 0,
      moveSpeed: 0,
      isAiming: false,
      fireCooldown: 0.4,
      muzzleFlashTimer: 0,
      hp: 120,
      maxHp: 120,
      alive: true,
      hitFlashTimer: 0,
    };
  });
}

export interface TownNpcShotEvent {
  fromX: number;
  fromY: number;
  fromZ: number;
  toX: number;
  toY: number;
  toZ: number;
  hitInfectedId?: number;
  killedInfectedId?: number;
  hitRaiderId?: number;
  killedRaiderId?: number;
  npcName: string;
}

/**
 * Grounded Frontier Townsfolk plaza patrol & mutual carbine defense against zombies or raiders.
 */
export function stepTownNpcsCombat(
  npcs: FrontierNpc[],
  infected: InfectedEntity[],
  raiders: RaiderEntity[],
  world: HalfVoxelWorld,
  dt: number,
  playerX?: number,
  playerZ?: number,
): TownNpcShotEvent[] {
  const shots: TownNpcShotEvent[] = [];

  const isWalkableTownSurface = (wx: number, wy: number, wz: number, streetBaseY: number): boolean => {
    if (wy > streetBaseY + 1.65) return false; // Never climb roofs or upper stories
    const vx = Math.floor(wx / VOXEL_SIZE);
    const vz = Math.floor(wz / VOXEL_SIZE);
    const vy = Math.max(0, Math.floor((wy - 0.06) / VOXEL_SIZE));
    const blk = world.getBlock(vx, vy, vz);
    if (
      blk === BLOCK_IDS.CEDAR_SHINGLE_ROOF ||
      blk === BLOCK_IDS.CORRUGATED_TIN_SHEET ||
      blk === BLOCK_IDS.SNOWMELT_WATER
    ) {
      return false;
    }
    if (world.getBlock(vx, vy + 1, vz) === BLOCK_IDS.SNOWMELT_WATER) return false;
    return true;
  };

  for (const npc of npcs) {
    if (npc.hitFlashTimer > 0) npc.hitFlashTimer = Math.max(0, npc.hitFlashTimer - dt);
    if (!npc.alive) {
      npc.moveSpeed = 0;
      npc.isAiming = false;
      continue;
    }
    if (npc.muzzleFlashTimer > 0) npc.muzzleFlashTimer = Math.max(0, npc.muzzleFlashTimer - dt);
    if (npc.fireCooldown > 0) npc.fireCooldown = Math.max(0, npc.fireCooldown - dt);

    // Check closest threat within 22m
    let threatKind: 'none' | 'infected' | 'raider' = 'none';
    let targetInf: InfectedEntity | null = null;
    let targetRaider: RaiderEntity | null = null;
    let bestD = 22.0;
    const eyeY = npc.y + 1.48;

    for (const r of raiders) {
      if (!r.alive) continue;
      const d = Math.hypot(r.x - npc.x, r.z - npc.z);
      if (d < bestD) {
        const dx = r.x - npc.x;
        const dy = r.y + 1.25 - eyeY;
        const dz = r.z - npc.z;
        const len = Math.hypot(dx, dy, dz) || 1;
        if (!world.raycast(npc.x, eyeY, npc.z, dx / len, dy / len, dz / len, Math.max(0.2, d - 0.35), true)) {
          bestD = d;
          threatKind = 'raider';
          targetRaider = r;
          targetInf = null;
        }
      }
    }

    for (const inf of infected) {
      if (!inf.alive) continue;
      const d = Math.hypot(inf.x - npc.x, inf.z - npc.z);
      if (d < bestD) {
        const dx = inf.x - npc.x;
        const dy = inf.y + (inf.archetype === 'crawler' ? 0.35 : 1.2) - eyeY;
        const dz = inf.z - npc.z;
        const len = Math.hypot(dx, dy, dz) || 1;
        if (!world.raycast(npc.x, eyeY, npc.z, dx / len, dy / len, dz / len, Math.max(0.2, d - 0.35), true)) {
          bestD = d;
          threatKind = 'infected';
          targetInf = inf;
          targetRaider = null;
        }
      }
    }

    if (threatKind !== 'none') {
      npc.isAiming = true;
      npc.moveSpeed = 0;
      const tx = threatKind === 'raider' ? targetRaider!.x : targetInf!.x;
      const ty = threatKind === 'raider' ? targetRaider!.y + 1.2 : targetInf!.y + (targetInf!.archetype === 'crawler' ? 0.35 : 1.2);
      const tz = threatKind === 'raider' ? targetRaider!.z : targetInf!.z;

      // Kite / retreat safely away when wounded (<50% HP) or zombie/raider closes inside 5.0m!
      const shouldRetreat = npc.hp < npc.maxHp * 0.5 || bestD < 5.0;
      if (shouldRetreat) {
        const streetBaseY = npc.streetY ?? npc.y;
        const awayYaw = Math.atan2(npc.x - tx, npc.z - tz);
        const retreatSpeed = 2.05;
        const steerAngles = [0, 0.55, -0.55, 1.15, -1.15];
        for (const off of steerAngles) {
          const ang = awayYaw + off;
          const nx = npc.x + Math.sin(ang) * retreatSpeed * dt;
          const nz = npc.z + Math.cos(ang) * retreatSpeed * dt;
          world.ensureColumn(Math.floor(nx / 8), Math.floor(nz / 8));
          const floorY = world.getSupportFloorY(nx, npc.y + 0.06, nz, 0.26, 0.58);
          if (
            floorY - npc.y <= 0.58 &&
            npc.y - floorY <= 1.8 &&
            isWalkableTownSurface(nx, floorY, nz, streetBaseY) &&
            !world.collidesBox(nx, Math.max(npc.y, floorY) + 0.03, nz, 0.28, 1.72)
          ) {
            npc.x = nx;
            npc.z = nz;
            npc.y = floorY;
            npc.moveSpeed = retreatSpeed;
            npc.stridePhase += retreatSpeed * dt * 2.5;
            break;
          }
        }
      }

      const aimYaw = Math.atan2(tx - npc.x, tz - npc.z);
      let dyaw = aimYaw - npc.yaw;
      while (dyaw > Math.PI) dyaw -= Math.PI * 2;
      while (dyaw < -Math.PI) dyaw += Math.PI * 2;
      npc.yaw += dyaw * Math.min(1, dt * 6.5);

      if (npc.fireCooldown <= 0 && Math.abs(dyaw) < 0.35) {
        npc.fireCooldown = 0.72 + Math.random() * 0.45;
        npc.muzzleFlashTimer = 0.08;
        const hitRoll = Math.random() < 0.62;
        const shot: TownNpcShotEvent = {
          fromX: npc.x,
          fromY: eyeY,
          fromZ: npc.z,
          toX: tx + (hitRoll ? 0 : (Math.random() - 0.5) * 1.4),
          toY: ty + (hitRoll ? 0 : (Math.random() - 0.5) * 0.5),
          toZ: tz + (hitRoll ? 0 : (Math.random() - 0.5) * 1.4),
          npcName: npc.name,
        };
        if (hitRoll) {
          if (threatKind === 'infected' && targetInf) {
            const dx = (tx - npc.x) / Math.max(0.1, bestD);
            const dz = (tz - npc.z) / Math.max(0.1, bestD);
            const hit = applyInfectedBallisticHit(targetInf, Math.random() < 0.25 ? 'head' : 'torso', 1550, 2, dx, dz);
            shot.hitInfectedId = targetInf.id;
            if (hit.killed) shot.killedInfectedId = targetInf.id;
          } else if (threatKind === 'raider' && targetRaider) {
            const hit = applyRaiderHit(targetRaider, Math.random() < 0.25 ? 'head' : 'torso', 1350);
            shot.hitRaiderId = targetRaider.id;
            if (hit.killed) shot.killedRaiderId = targetRaider.id;
          }
        }
        shots.push(shot);
      }
      continue;
    }

    npc.isAiming = false;
    npc.patrolTimer -= dt;
    const centerX = npc.townCenterX ?? npc.homeX;
    const centerZ = npc.townCenterZ ?? npc.homeZ;
    const streetBaseY = npc.streetY ?? npc.y;

    // Polite attention when player walks right up to chat
    const nearPlayer =
      playerX !== undefined &&
      playerZ !== undefined &&
      Math.hypot(playerX - npc.x, playerZ - npc.z) < 3.4;

    if (nearPlayer) {
      npc.moveSpeed = 0;
      const lookYaw = Math.atan2(playerX! - npc.x, playerZ! - npc.z);
      let dyaw = lookYaw - npc.yaw;
      while (dyaw > Math.PI) dyaw -= Math.PI * 2;
      while (dyaw < -Math.PI) dyaw += Math.PI * 2;
      npc.yaw += dyaw * Math.min(1, dt * 5.2);
      continue;
    }

    if (npc.patrolTimer <= 0) {
      const roll = Math.random();
      if (npc.routineState === 'stroll' && roll < 0.58) {
        // Pause to look around or chat with a nearby townsfolk neighbor
        npc.routineState = roll < 0.28 ? 'chat' : 'pause';
        npc.patrolTimer = 2.6 + Math.random() * 4.2;
      } else {
        // Pick a lively waypoint along Main Street, storefronts, or town plaza
        npc.routineState = 'stroll';
        npc.patrolTimer = 5.5 + Math.random() * 6.5;
        if (Math.random() < 0.65) {
          // Stroll along Main Street corridor
          npc.targetX = centerX + (Math.random() * 2 - 1) * 14.5;
          npc.targetZ = centerZ + (Math.random() * 2 - 1) * 4.5;
        } else {
          // Visit storefront porch / plaza near home post
          const ang = Math.random() * Math.PI * 2;
          const rad = 2.2 + Math.random() * 6.5;
          npc.targetX = npc.homeX + Math.cos(ang) * rad;
          npc.targetZ = npc.homeZ + Math.sin(ang) * rad;
        }
      }
    }

    if (npc.routineState === 'pause' || npc.routineState === 'chat') {
      npc.moveSpeed = 0;
      if (npc.routineState === 'chat') {
        // Turn gently toward closest neighbor within 6m
        let bestMate: FrontierNpc | null = null;
        let bestMateD = 6.0;
        for (const other of npcs) {
          if (other.id === npc.id) continue;
          const d = Math.hypot(other.x - npc.x, other.z - npc.z);
          if (d < bestMateD) {
            bestMateD = d;
            bestMate = other;
          }
        }
        if (bestMate) {
          const chatYaw = Math.atan2(bestMate.x - npc.x, bestMate.z - npc.z);
          let dyaw = chatYaw - npc.yaw;
          while (dyaw > Math.PI) dyaw -= Math.PI * 2;
          while (dyaw < -Math.PI) dyaw += Math.PI * 2;
          npc.yaw += dyaw * Math.min(1, dt * 3.8);
        }
      }
      continue;
    }

    const dx = npc.targetX - npc.x;
    const dz = npc.targetZ - npc.z;
    const dist = Math.hypot(dx, dz);
    if (dist > 0.55) {
      const trapState = sharedNpcTrappedRegister.get(npc.id);
      if (trapState?.trapped && trapState.relaxTimerSec > 0) {
        sharedNpcTrappedRegister.update(npc.id, npc.x, npc.z, false, false, dt, 1.3);
        npc.moveSpeed = 0;
        npc.routineState = 'pause';
        continue;
      }
      const baseAng = trapState?.trapped ? trapState.paceAngleRad : Math.atan2(dx, dz);
      const speed = trapState?.trapped ? 0.65 : 1.18;
      const steerOffsets = [0, 0.55, -0.55, 1.15, -1.15, 1.75, -1.75];
      let moved = false;
      for (const off of steerOffsets) {
        const ang = baseAng + off;
        const nx = npc.x + Math.sin(ang) * speed * dt;
        const nz = npc.z + Math.cos(ang) * speed * dt;
        world.ensureColumn(Math.floor(nx / 8), Math.floor(nz / 8));
        const floorY = world.getSupportFloorY(nx, npc.y + 0.06, nz, 0.26, 0.58);
        const climb = floorY - npc.y;
        const drop = npc.y - floorY;
        if (
          climb <= 0.58 &&
          drop <= 1.8 &&
          isWalkableTownSurface(nx, floorY, nz, streetBaseY) &&
          !world.collidesBox(nx, Math.max(npc.y, floorY) + 0.03, nz, 0.28, 1.72)
        ) {
          npc.x = nx;
          npc.z = nz;
          if (floorY > npc.y + 0.02) {
            npc.y += (floorY - npc.y) * Math.min(1, dt * 12);
            npc.vy = 0;
          } else if (npc.y > floorY + 0.05) {
            npc.vy = Math.max(-12, (npc.vy ?? 0) - 18.0 * dt);
            npc.y = Math.max(floorY, npc.y + npc.vy * dt);
            if (npc.y <= floorY + 0.02) npc.vy = 0;
          } else {
            npc.y = floorY;
            npc.vy = 0;
          }
          let dyaw = ang - npc.yaw;
          while (dyaw > Math.PI) dyaw -= Math.PI * 2;
          while (dyaw < -Math.PI) dyaw += Math.PI * 2;
          npc.yaw += dyaw * Math.min(1, dt * 5.2);
          npc.moveSpeed = speed;
          npc.stridePhase += speed * dt * 2.5;
          moved = true;
          break;
        }
      }
      const trRes = sharedNpcTrappedRegister.update(npc.id, npc.x, npc.z, true, moved, dt, 1.3);
      if (!moved || (trRes.trapped && trRes.relax)) {
        npc.moveSpeed = 0;
        npc.routineState = 'pause';
        if (!trRes.trapped) npc.patrolTimer = 1.4;
      }
    } else {
      sharedNpcTrappedRegister.update(npc.id, npc.x, npc.z, false, false, dt, 1.3);
      npc.moveSpeed = 0;
      npc.routineState = 'pause';
      npc.patrolTimer = 2.2 + Math.random() * 3.0;
    }
  }

  return shots;
}

