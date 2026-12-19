/**
 * Physics-Grounded First-Person Character Controller, Micro-Terrain Kinematics & Coupled Biometrics
 *
 * - 0.5m step-up, 1.0m vault, 1.5m mantle kinematics
 * - Stand / Crouch / Prone stances + granular Left/Right Leaning (wall-clamped)
 * - Weight/inertia + underlying voxel friction (wet bentonite clay = 0.12 slip!)
 * - 9 Anatomical Hit Zones + coupled core temp, blood volume, heart rate, adrenaline & radiation
 */

import { BLOCK_IDS, getBlockCatalogItem, getBlockTrait, MeleeWeaponId } from './catalog';
import { getEnduranceModifiers } from './progression';
import { HalfVoxelWorld, VOXEL_SIZE } from './voxelWorld';
import { ClimateState } from './worldGen';

export type Stance = 'stand' | 'crouch' | 'prone';

export type HitZoneId =
  | 'head'
  | 'neck'
  | 'thorax'
  | 'abdomen'
  | 'pelvis'
  | 'leftArm'
  | 'rightArm'
  | 'leftLeg'
  | 'rightLeg';

export const HIT_ZONE_LABELS: Record<HitZoneId, string> = {
  head: 'Head',
  neck: 'Neck',
  thorax: 'Thorax',
  abdomen: 'Abdomen',
  pelvis: 'Pelvis',
  leftArm: 'L. Arm',
  rightArm: 'R. Arm',
  leftLeg: 'L. Leg',
  rightLeg: 'R. Leg',
};

export interface LimbZoneState {
  hp: number; // 0..100
  bleeding: number; // 0..1 severity
  fractured: boolean;
}

export interface CharacterBiometrics {
  zones: Record<HitZoneId, LimbZoneState>;
  bloodMl: number; // 5000 normal, <2400 fatal
  coreTempC: number; // 37.0 normal, <35.0 hypothermia
  wetness: number; // 0..1
  calories: number; // 0..2500
  hydration: number; // 0..100
  stamina: number; // 0..100
  heartRateBpm: number; // 62..185
  adrenaline: number; // 0..1
  radiationMsv: number; // cumulative dose
  currentRadRateMsvH: number; // live ambient flux
  clothingClo: number; // layered insulation (e.g. 1.75 clo)
  carriedMassKg: number;
  alive: boolean;
}

export interface CharacterState {
  x: number;
  y: number; // feet world Y in meters
  z: number;
  vx: number;
  vy: number;
  vz: number;
  yaw: number;
  pitch: number;
  stance: Stance;
  eyeHeight: number;
  lean: number; // -1 (left) .. +1 (right)
  leanOffsetX: number;
  leanOffsetZ: number;
  grounded: boolean;
  coyoteTimer: number;
  jumpBufferTimer: number;
  mantleTimer: number;
  surfaceFrictionMu: number;
  surfaceName: string;
  strideDistance: number;
  footstepEmitDb: number;
  // Smooth step-up, dynamic organic gait bob, swimming & stealth
  visualStepOffset: number;
  gaitPhase: number;
  gaitDrift: number;
  bobOffsetX: number;
  bobOffsetY: number;
  bobRoll: number;
  inWater: boolean;
  isSwimming: boolean;
  isUnderwater: boolean;
  oxygenPct: number; // 0..100 underwater breathhold
  swimPhase: number;
  onLadder: boolean;
  ladderAnimPhase: number;
  isSprinting: boolean;
  staminaExhausted?: boolean;
  postSprintAccuracyTimer: number; // counts down from 2.0s after sprinting stops
  psilocybinTimer: number;
  psilocybinPermanentBonus: number;
  hempCalmTimer: number;
  painkillerTimer: number;
  cbdHealTimer: number;
  activeToolId: MeleeWeaponId;
  inFoliage: 'none' | 'grass' | 'leaves';
  underRoof: boolean;
  stealthVisibility: number; // 0.12 (hidden in grass/leaves) .. 1.0 (exposed sprinting)
  creativeFlying: boolean;
  creativeNoclip: boolean;
  bio: CharacterBiometrics;
}

export interface CharacterInput {
  moveForward: number; // -1..1
  moveRight: number; // -1..1
  sprint: boolean;
  jumpJustPressed: boolean;
  jumpHeld: boolean;
  leanTarget: number; // -1, 0, +1
  stanceTarget: Stance;
  enduranceLevel?: number;
  speedMult?: number;
  staminaRegenMult?: number;
  stealthMult?: number;
}

const GRAVITY = 20.5; // crisp HL2-style gravity paired with DayZ ~0.92m jump arc
const PLAYER_RADIUS = 0.22; // 0.44m diameter (< 0.5m) -> 1×1 half-voxel horizontal clearance!

export function createInitialCharacter(x: number, y: number, z: number, yaw = 0): CharacterState {
  const mkZone = (): LimbZoneState => ({ hp: 100, bleeding: 0, fractured: false });
  return {
    x,
    y,
    z,
    vx: 0,
    vy: 0,
    vz: 0,
    yaw,
    pitch: -0.03,
    stance: 'stand',
    eyeHeight: 1.38,
    lean: 0,
    leanOffsetX: 0,
    leanOffsetZ: 0,
    grounded: true,
    coyoteTimer: 0,
    jumpBufferTimer: 0,
    mantleTimer: 0,
    surfaceFrictionMu: 0.72,
    surfaceName: 'Packed Ranch Dirt',
    strideDistance: 0,
    footstepEmitDb: 0,
    visualStepOffset: 0,
    gaitPhase: 0,
    gaitDrift: 0,
    bobOffsetX: 0,
    bobOffsetY: 0,
    bobRoll: 0,
    inWater: false,
    isSwimming: false,
    isUnderwater: false,
    oxygenPct: 100,
    swimPhase: 0,
    onLadder: false,
    ladderAnimPhase: 0,
    isSprinting: false,
    staminaExhausted: false,
    postSprintAccuracyTimer: 0,
    psilocybinTimer: 0,
    psilocybinPermanentBonus: 0,
    hempCalmTimer: 0,
    painkillerTimer: 0,
    cbdHealTimer: 0,
    activeToolId: 'crowbar',
    inFoliage: 'none',
    underRoof: false,
    stealthVisibility: 0.7,
    creativeFlying: false,
    creativeNoclip: false,
    bio: {
      zones: {
        head: mkZone(),
        neck: mkZone(),
        thorax: mkZone(),
        abdomen: mkZone(),
        pelvis: mkZone(),
        leftArm: mkZone(),
        rightArm: mkZone(),
        leftLeg: mkZone(),
        rightLeg: mkZone(),
      },
      bloodMl: 5000,
      coreTempC: 36.9,
      wetness: 0.04,
      calories: 2150,
      hydration: 92,
      stamina: 100,
      heartRateBpm: 68,
      adrenaline: 0.05,
      radiationMsv: 0,
      currentRadRateMsvH: 0,
      clothingClo: 1.65, // flannel + waxed ranch coat + denim + snow boots
      carriedMassKg: 14.2,
      alive: true,
    },
  };
}

export function getStanceHeight(stance: Stance): { eye: number; colliderH: number } {
  if (stance === 'prone') return { eye: 0.44, colliderH: 0.48 };
  if (stance === 'crouch') return { eye: 0.92, colliderH: 1.02 };
  return { eye: 1.38, colliderH: 1.44 }; // Fits cleanly through any 1×1×3 (0.5m × 0.5m × 1.5m) opening!
}

function collidesAt(world: HalfVoxelWorld, x: number, y: number, z: number, height: number): boolean {
  return world.collidesBox(x, y, z, PLAYER_RADIUS, height);
}

/**
 * Steps physics-grounded character controller with 0.5m step-up, 1.0m vault, 1.5m mantle,
 * wall-clamped granular leaning, and voxel surface traction (wet bentonite clay slides!).
 */
export function stepCharacterPhysics(
  char: CharacterState,
  input: CharacterInput,
  world: HalfVoxelWorld,
  dt: number,
): { stepped: boolean; vaulted: boolean; landedImpact: number; foliageRustle: boolean; swimStroke: boolean } {
  let stepped = false;
  let vaulted = false;
  let landedImpact = 0;
  let foliageRustle = false;
  let swimStroke = false;

  // Stance transition (verify headroom when standing up)
  const desiredDims = getStanceHeight(input.stanceTarget);
  if (!collidesAt(world, char.x, char.y, char.z, desiredDims.colliderH)) {
    char.stance = input.stanceTarget;
  }
  const dims = getStanceHeight(char.stance);
  char.eyeHeight += (dims.eye - char.eyeHeight) * (1 - Math.exp(-10 * dt));

  // Query underlying voxel surface friction, water immersion & walk-through foliage
  const pVx = Math.floor(char.x / VOXEL_SIZE);
  const pVz = Math.floor(char.z / VOXEL_SIZE);
  const footVy = Math.floor((char.y + 0.15) / VOXEL_SIZE);
  const chestVy = Math.floor((char.y + 0.85) / VOXEL_SIZE);
  const headVy = Math.floor((char.y + dims.eye - 0.1) / VOXEL_SIZE);

  const underBlockId = world.getSurfaceBlockUnder(char.x, char.y, char.z);
  const underTrait = getBlockTrait(underBlockId);
  const underItem = getBlockCatalogItem(underBlockId);

  const footBlockId = world.getBlock(pVx, footVy, pVz);
  const chestBlockId = world.getBlock(pVx, chestVy, pVz);
  const headBlockId = world.getBlock(pVx, headVy, pVz);
  const feetInWater = footBlockId === BLOCK_IDS.SNOWMELT_WATER || footBlockId === BLOCK_IDS.NUCLEAR_SLUDGE;
  const chestInWater = chestBlockId === BLOCK_IDS.SNOWMELT_WATER || chestBlockId === BLOCK_IDS.NUCLEAR_SLUDGE;
  const headInWater = headBlockId === BLOCK_IDS.SNOWMELT_WATER || headBlockId === BLOCK_IDS.NUCLEAR_SLUDGE;
  char.inWater = feetInWater || chestInWater;
  char.isSwimming = chestInWater || headInWater;
  char.isUnderwater = headInWater;

  // Check vertical ladder climbing in WORLD METERS (at feet, torso, and slightly below feet for top-out!)
  const onLadderHere = world.isClimbableAt(char.x, char.y, char.z);
  char.onLadder = onLadderHere && !char.isSwimming;

  // Detect walk-through foliage (tall grass, berry bushes, tree leaves) for drag & stealth cover!
  const footBlockTr = getBlockTrait(world.getBlock(pVx, footVy, pVz));
  const chestBlockTr = getBlockTrait(world.getBlock(pVx, chestVy, pVz));
  const headBlockTr = getBlockTrait(world.getBlock(pVx, headVy, pVz));
  let maxCover = 0;
  let foliageMode: 'none' | 'grass' | 'leaves' = 'none';
  for (const tr of [footBlockTr, chestBlockTr, headBlockTr]) {
    if (!tr) continue;
    if (tr.isTreeLeaf) {
      foliageMode = 'leaves';
      maxCover = Math.max(maxCover, tr.stealthCover ?? 0.72);
    } else if (tr.isFoliage && tr.isWalkThrough) {
      if (foliageMode !== 'leaves') foliageMode = 'grass';
      maxCover = Math.max(maxCover, tr.stealthCover ?? 0.58);
    }
  }
  char.inFoliage = foliageMode;

  // Roof check for rain shelter & acoustic reverb shift (outdoor canyon vs indoor room)
  let underRoof = false;
  const roofStartVy = Math.floor((char.y + 1.8) / VOXEL_SIZE);
  for (let vy = roofStartVy; vy < Math.min(world.sizeY, roofStartVy + 14); vy++) {
    if (world.isSolid(pVx, vy, pVz)) {
      underRoof = true;
      break;
    }
  }
  char.underRoof = underRoof;

  char.surfaceFrictionMu = underTrait ? underTrait.frictionMu : 0.72;
  char.surfaceName = char.isSwimming
    ? 'Swimming — Snowmelt River'
    : char.inWater
      ? 'Snowmelt Creek Water'
      : foliageMode === 'leaves'
        ? 'Dense Conifer Foliage'
        : foliageMode === 'grass'
          ? 'Tall Prairie Grass'
          : underItem
            ? underItem.name
            : 'Packed Ranch Dirt';

  const endMod = getEnduranceModifiers(input.enduranceLevel ?? 0);
  // Weight, leg injury, snow, water & walk-through foliage drag!
  const painRelief = char.painkillerTimer > 0 ? 0.55 : 0;
  const legPenalty = Math.min(
    1,
    ((char.bio.zones.leftLeg.fractured ? 0.45 : 1) *
      (char.bio.zones.rightLeg.fractured ? 0.45 : 1) *
      Math.max(0.4, (char.bio.zones.leftLeg.hp + char.bio.zones.rightLeg.hp) / 200)) +
      painRelief * 0.35,
  );
  const weightFactor = Math.max(0.58, 1 - Math.max(0, char.bio.carriedMassKg - 10) * 0.011);
  const isSnow = underBlockId === BLOCK_IDS.SNOW_DRIFT || underBlockId === BLOCK_IDS.PACKED_SNOW;
  const foliageDrag = foliageMode === 'leaves' ? 0.68 : foliageMode === 'grass' ? 0.84 : 1.0;
  const surfaceDrag = char.isSwimming ? 0.68 * endMod.swimSpeedMult : char.inWater ? 0.76 : isSnow ? 0.8 : 1.0;

  // DayZ grounded pacing (deliberate walk/jog/sprint) with HL2 crisp acceleration & stopping feel
  if (char.bio.stamina <= 0.5) {
    char.staminaExhausted = true;
  } else if (char.staminaExhausted && char.bio.stamina >= 10.0) {
    char.staminaExhausted = false;
  }
  let baseSpeed = char.stance === 'prone' ? 1.18 : char.stance === 'crouch' ? 1.92 : 3.18;
  const canSprint =
    input.sprint &&
    char.stance === 'stand' &&
    !char.staminaExhausted &&
    char.bio.stamina > (char.staminaExhausted ? 10 : 0.5) &&
    !char.isSwimming &&
    !char.onLadder &&
    Math.abs(input.moveForward) + Math.abs(input.moveRight) > 0.1;
  if (canSprint) baseSpeed = 4.95;
  char.isSprinting = canSprint;
  // ~2.0s post-sprint accuracy settle timer!
  if (canSprint) {
    char.postSprintAccuracyTimer = 2.0;
  } else if (char.postSprintAccuracyTimer > 0) {
    char.postSprintAccuracyTimer = Math.max(0, char.postSprintAccuracyTimer - dt);
  }
  const gearSpeedMult = Math.max(0.75, Math.min(1.25, input.speedMult ?? 1.0));
  const maxSpeed = baseSpeed * endMod.runSpeedMult * legPenalty * weightFactor * surfaceDrag * foliageDrag * gearSpeedMult;

  // Forward/right horizontal basis from yaw
  const sinY = Math.sin(char.yaw);
  const cosY = Math.cos(char.yaw);
  let wishX = -sinY * input.moveForward + cosY * input.moveRight;
  let wishZ = -cosY * input.moveForward - sinY * input.moveRight;
  const wishLen = Math.hypot(wishX, wishZ);
  if (wishLen > 1e-4) {
    wishX /= wishLen;
    wishZ /= wishLen;
  }

  // HL2 Source-inspired crisp ground acceleration & snappy friction deceleration + subtle air control
  const stopping = wishLen <= 1e-4;
  const targetVx = wishX * maxSpeed;
  const targetVz = wishZ * maxSpeed;
  if (char.isSwimming) {
    const swimBlend = 1 - Math.exp(-5.8 * dt);
    char.vx += (targetVx - char.vx) * swimBlend;
    char.vz += (targetVz - char.vz) * swimBlend;
  } else if (char.grounded) {
    const grip = Math.max(0.24, Math.min(1.0, char.surfaceFrictionMu));
    // Snappy HL2 start/stop traction on dry ground, authentic slip on wet bentonite clay
    const rate = (stopping ? 18.5 : 15.8) * grip / Math.max(0.85, 0.8 + char.bio.carriedMassKg * 0.014);
    const blend = 1 - Math.exp(-rate * dt);
    char.vx += (targetVx - char.vx) * blend;
    char.vz += (targetVz - char.vz) * blend;
    if (stopping && Math.hypot(char.vx, char.vz) < 0.04) {
      char.vx = 0;
      char.vz = 0;
    }
  } else {
    // HL2 subtle air-strafe responsiveness without breaking momentum
    const airAccel = stopping ? 1.4 : 4.2;
    const airBlend = 1 - Math.exp(-airAccel * dt);
    char.vx += (targetVx - char.vx) * airBlend;
    char.vz += (targetVz - char.vz) * airBlend;
  }

  // Coyote time + jump buffering + Swimming vertical mobility + 1.0m/1.5m vault & mantle
  if (char.grounded) char.coyoteTimer = 0.11;
  else char.coyoteTimer = Math.max(0, char.coyoteTimer - dt);

  if (input.jumpJustPressed) char.jumpBufferTimer = 0.12;
  else char.jumpBufferTimer = Math.max(0, char.jumpBufferTimer - dt);

  if (char.onLadder) {
    // Clean vertical ladder climb/descend (W/Space climbs up, S/Crouch descends, pitch assists!)
    let climbVel = 0;
    const climbingUp = input.jumpHeld || (input.moveForward > 0.1 && char.pitch >= -0.6);
    const climbingDown =
      !input.jumpHeld &&
      (input.moveForward < -0.1 || char.stance === 'crouch' || (input.moveForward > 0.1 && char.pitch < -0.6));
    if (climbingUp) {
      climbVel = 3.25 * endMod.runSpeedMult;
    } else if (climbingDown) {
      climbVel = -3.0;
    }
    // Smooth top-out assist: when reaching the top rung while pushing forward/up, lift & guide cleanly onto deck
    const nearLadderTop = climbingUp && !world.isClimbableAt(char.x, char.y + 0.68, char.z);
    if (nearLadderTop) {
      climbVel = Math.max(climbVel, 4.1);
      const fwdX = -sinY;
      const fwdZ = -cosY;
      const pushDist = 0.55;
      if (
        input.moveForward > 0.1 &&
        !collidesAt(world, char.x + fwdX * pushDist, char.y + 0.55, char.z + fwdZ * pushDist, dims.colliderH)
      ) {
        char.vx += fwdX * 6.5 * dt;
        char.vz += fwdZ * 6.5 * dt;
      }
    }
    char.vy += (climbVel - char.vy) * (1 - Math.exp(-16 * dt));
    // Keep crisp control while climbing, and step cleanly onto the block above at top
    const horizScale = nearLadderTop ? 0.98 : 0.72;
    char.vx *= horizScale;
    char.vz *= horizScale;
    if (Math.abs(char.vy) > 0.25) {
      char.ladderAnimPhase += Math.abs(char.vy) * dt * 2.4;
    }
    char.grounded = false;
    char.coyoteTimer = 0.12;
    char.jumpBufferTimer = 0;
  } else if (char.isSwimming) {
    // Smooth buoyant swimming: Space ascends, Crouch dives, neutral gently floats near surface
    const targetVy = input.jumpHeld
      ? 2.45 * endMod.swimSpeedMult
      : char.stance === 'crouch'
        ? -1.85
        : headInWater
          ? 0.55
          : -0.15;
    char.vy += (targetVy - char.vy) * (1 - Math.exp(-6.5 * dt));
    char.grounded = false;
    char.coyoteTimer = 0;
    char.jumpBufferTimer = 0;
  } else {
    if (char.jumpBufferTimer > 0 && char.coyoteTimer > 0 && char.stance !== 'prone') {
      const probeX = char.x - sinY * 0.55;
      const probeZ = char.z - cosY * 0.55;
      if (
        collidesAt(world, probeX, char.y + 0.1, probeZ, 0.9) &&
        !collidesAt(world, probeX, char.y + 1.52, probeZ, dims.colliderH)
      ) {
        const oldY = char.y;
        char.y += 1.02;
        char.visualStepOffset -= char.y - oldY;
        char.vy = 3.2;
        char.mantleTimer = 0.28;
        char.bio.stamina = Math.max(0, char.bio.stamina - 10 * endMod.sprintDrainMult);
        vaulted = true;
      } else {
        // DayZ / HL2 consistent grounded jump height: ~0.88m..0.98m peak (reliably clears 0.5m steps & low fences without superhero hops)
        char.vy = 6.72 * Math.max(0.95, endMod.jumpMult) * Math.max(0.88, weightFactor);
        char.bio.stamina = Math.max(0, char.bio.stamina - 7 * endMod.sprintDrainMult);
      }
      char.grounded = false;
      char.coyoteTimer = 0;
      char.jumpBufferTimer = 0;
    }

    char.vy -= (char.inWater ? GRAVITY * 0.45 : GRAVITY) * dt;
  }

  if (char.mantleTimer > 0) char.mantleTimer = Math.max(0, char.mantleTimer - dt);

  // Horizontal movement with SILKY-SMOOTH 0.25m terrain slab & 0.5m step-up (zero snapping!)
  const tryMoveAxis = (dx: number, dz: number) => {
    if (Math.abs(dx) < 1e-6 && Math.abs(dz) < 1e-6) return true;
    const nx = char.x + dx;
    const nz = char.z + dz;
    if (!collidesAt(world, nx, char.y, nz, dims.colliderH)) {
      char.x = nx;
      char.z = nz;
      return true;
    }
    // Check dynamic 0.25m terrain slab step first, then 0.5m half-voxel step!
    if (char.grounded || char.inWater) {
      const targetFloor = world.getSupportFloorY(nx, char.y, nz, PLAYER_RADIUS, VOXEL_SIZE + 0.04);
      const stepDelta = targetFloor - char.y;
      if (stepDelta > 0.01 && stepDelta <= VOXEL_SIZE + 0.04 && !collidesAt(world, nx, targetFloor, nz, dims.colliderH)) {
        char.x = nx;
        char.z = nz;
        char.y = targetFloor;
        char.visualStepOffset = Math.max(-0.55, char.visualStepOffset - stepDelta);
        return true;
      }
    }
    return false;
  };

  if (!tryMoveAxis(char.vx * dt, 0)) char.vx = 0;
  if (!tryMoveAxis(0, char.vz * dt)) char.vz = 0;

  // Unlimited infinite world exploration: ensure current chunk column is generated beneath player
  world.ensureColumn(Math.floor(char.x / 8), Math.floor(char.z / 8));

  // Rock-solid vertical grounding & slab adhesion (ZERO micro-fall bounce oscillation!)
  const prevVy = char.vy;
  const supportFloor = world.getSupportFloorY(char.x, char.y, char.z, PLAYER_RADIUS, 0.28);

  if (char.onLadder || char.isSwimming) {
    const nextY = char.y + char.vy * dt;
    if (char.vy < 0 && nextY <= supportFloor) {
      char.y = supportFloor;
      char.vy = 0;
      if (char.onLadder) char.grounded = true;
    } else if (char.vy > 0 && collidesAt(world, char.x, nextY, char.z, dims.colliderH)) {
      char.vy = 0;
    } else {
      char.y = nextY;
      char.grounded = false;
    }
  } else if (char.grounded && char.vy <= 0) {
    // Stay glued smoothly across flat ground, 0.25m dynamic terrain slabs, and gentle step-downs (<= 0.52m)
    const dropDist = char.y - supportFloor;
    if (dropDist >= -0.28 && dropDist <= 0.52 && !collidesAt(world, char.x, supportFloor, char.z, dims.colliderH)) {
      const deltaY = supportFloor - char.y;
      char.y = supportFloor;
      if (Math.abs(deltaY) > 0.01) {
        char.visualStepOffset = Math.max(-0.55, Math.min(0.55, char.visualStepOffset - deltaY));
      }
      char.vy = 0;
      char.grounded = true;
    } else {
      // Walked off a real cliff (> 0.52m drop) — enter smooth airborne fall
      char.grounded = false;
      char.y += char.vy * dt;
    }
  } else {
    // Airborne ascent or descent
    const nextY = char.y + char.vy * dt;
    if (char.vy <= 0 && nextY <= supportFloor + 0.02 && char.y >= supportFloor - 0.15) {
      char.y = supportFloor;
      if (!char.inWater && prevVy < -5.8) {
        landedImpact = Math.abs(prevVy);
        if (landedImpact > 12.5) {
          char.bio.zones.leftLeg.hp = Math.max(0, char.bio.zones.leftLeg.hp - (landedImpact - 11) * 8);
          char.bio.zones.rightLeg.hp = Math.max(0, char.bio.zones.rightLeg.hp - (landedImpact - 11) * 8);
          if (landedImpact > 14.5) char.bio.zones.leftLeg.fractured = true;
        }
      }
      char.vy = 0;
      char.grounded = true;
    } else if (char.vy > 0 && collidesAt(world, char.x, nextY, char.z, dims.colliderH)) {
      char.vy = 0;
    } else {
      char.y = nextY;
      char.grounded = false;
    }
  }

  // Smoothly relax visualStepOffset back to 0 for butter-smooth slab & stair transitions!
  char.visualStepOffset *= Math.exp(-15.5 * dt);
  if (Math.abs(char.visualStepOffset) < 0.0008) char.visualStepOffset = 0;

  // Granular Left/Right Lean with 0.5m wall collision clamping
  const targetLean = Math.max(-1, Math.min(1, input.leanTarget));
  char.lean += (targetLean - char.lean) * (1 - Math.exp(-10 * dt));
  const rawLeanDist = char.lean * 0.38;
  const leanDirX = cosY;
  const leanDirZ = -sinY;
  let clampedLean = rawLeanDist;
  if (Math.abs(rawLeanDist) > 0.02) {
    const sign = Math.sign(rawLeanDist);
    const hit = world.raycast(
      char.x,
      char.y + char.eyeHeight,
      char.z,
      leanDirX * sign,
      0,
      leanDirZ * sign,
      Math.abs(rawLeanDist) + 0.18,
    );
    if (hit) {
      clampedLean = sign * Math.max(0, hit.distanceM - 0.18);
    }
  }
  char.leanOffsetX = leanDirX * clampedLean;
  char.leanOffsetZ = leanDirZ * clampedLean;

  // =========================================================================
  // COMPLETELY DYNAMIC, SLOWER-PACED, MULTI-HARMONIC GAIT BOB & SWIMMING MOTION
  // (No robotic fixed-frequency bounce! Tempo & shape adapt organically to
  //  speed, stance, weight, terrain roughness, fatigue, and swimming strokes.)
  // =========================================================================
  const horizSpeed = Math.hypot(char.vx, char.vz);
  const fatigue = Math.max(0, (45 - char.bio.stamina) / 45);
  const speedRatio = Math.min(1.4, horizSpeed / 4.2);

  if (char.isSwimming) {
    // Fluid breaststroke heave, roll & forward surge
    const prevSwim = char.swimPhase;
    char.swimPhase += (1.15 + speedRatio * 1.45) * dt;
    if (Math.floor(char.swimPhase / Math.PI) > Math.floor(prevSwim / Math.PI) && horizSpeed > 0.4) {
      swimStroke = true;
    }
    const targetBobY = Math.sin(char.swimPhase) * 0.042 + Math.sin(char.swimPhase * 0.53) * 0.018;
    const targetBobX = Math.cos(char.swimPhase * 0.5) * 0.035 * Math.min(1, speedRatio + 0.25);
    const targetRoll = Math.sin(char.swimPhase * 0.5) * 0.045 * Math.min(1, speedRatio + 0.2);
    char.bobOffsetX += (targetBobX - char.bobOffsetX) * (1 - Math.exp(-5.5 * dt));
    char.bobOffsetY += (targetBobY - char.bobOffsetY) * (1 - Math.exp(-5.5 * dt));
    char.bobRoll += (targetRoll - char.bobRoll) * (1 - Math.exp(-5.5 * dt));
  } else if (char.grounded && horizSpeed > 0.18) {
    // DayZ-weighted, heavy-booted human gait: deliberate heel-strike drop & subtle shoulder roll
    const stanceTempo = char.stance === 'prone' ? 0.58 : char.stance === 'crouch' ? 0.76 : canSprint ? 1.18 : 0.92;
    const unevenTerrain = underBlockId === BLOCK_IDS.ALPINE_SCREE || underBlockId === BLOCK_IDS.CREEK_GRAVEL ? 1.12 : 1.0;
    char.gaitDrift += dt * (0.36 + speedRatio * 0.22);
    const tempoJitter = 1 + Math.sin(char.gaitDrift * 1.25) * 0.045;
    const strideRadPerSec = (1.55 + speedRatio * 2.45) * stanceTempo * tempoJitter;
    char.gaitPhase += strideRadPerSec * dt;

    // Grounded DayZ head-bob curve (noticeable rhythmic weight shift without harsh sprint jitter)
    const ampScale = (0.015 + speedRatio * 0.024 + fatigue * 0.008) * unevenTerrain * (char.stance === 'crouch' ? 0.65 : 1.0);
    const rawY =
      Math.sin(char.gaitPhase * 2.0) * 0.72 +
      Math.sin(char.gaitPhase * 1.0 + 0.55) * 0.20 +
      Math.cos(char.gaitPhase * 3.0) * 0.08;
    const rawX = Math.sin(char.gaitPhase) * 0.88 + Math.sin(char.gaitPhase * 0.5) * 0.12;
    const rawRoll = Math.sin(char.gaitPhase) * (0.009 + speedRatio * 0.011 + fatigue * 0.006);

    char.bobOffsetY += (rawY * ampScale - char.bobOffsetY) * (1 - Math.exp(-8.5 * dt));
    char.bobOffsetX += (rawX * ampScale * 0.78 - char.bobOffsetX) * (1 - Math.exp(-8.5 * dt));
    char.bobRoll += (rawRoll - char.bobRoll) * (1 - Math.exp(-7.5 * dt));
  } else {
    // Calm living breathing micro-settle when standing still or airborne
    char.gaitDrift += dt * 0.7;
    const breathY = Math.sin(char.gaitDrift * 1.6) * 0.0045 * (1 + fatigue * 0.9);
    const breathX = Math.cos(char.gaitDrift * 0.9) * 0.0025;
    char.bobOffsetY += (breathY - char.bobOffsetY) * (1 - Math.exp(-5.0 * dt));
    char.bobOffsetX += (breathX - char.bobOffsetX) * (1 - Math.exp(-5.0 * dt));
    char.bobRoll += (0 - char.bobRoll) * (1 - Math.exp(-5.5 * dt));
  }

  // Distance-synced footsteps, foliage brush rustling & acoustic dB emission
  char.footstepEmitDb = 0;
  if (char.grounded && horizSpeed > 0.35) {
    char.strideDistance += horizSpeed * dt;
    const stepLen = canSprint ? 1.95 : char.stance === 'crouch' ? 1.25 : 1.55;
    if (char.strideDistance >= stepLen) {
      char.strideDistance -= stepLen;
      stepped = true;
      if (foliageMode !== 'none') foliageRustle = true;
      const surfaceNoise = underBlockId === BLOCK_IDS.CREEK_GRAVEL ? 8 : underBlockId === BLOCK_IDS.PINE_DUFF ? -6 : 0;
      const stanceNoise = char.stance === 'prone' ? -18 : char.stance === 'crouch' ? -13 : canSprint ? 12 : 0;
      char.footstepEmitDb = Math.max(16, 42 + surfaceNoise + stanceNoise + char.bio.carriedMassKg * 0.3);
    }
  }

  // True Stealth Visibility Index (0.10 = hidden crouched in tall grass/leaves, 1.0 = sprinting in open!)
  const stanceVis = char.stance === 'prone' ? 0.34 : char.stance === 'crouch' ? 0.62 : 1.0;
  const motionVis = Math.min(0.28, (horizSpeed / 6.0) * 0.28);
  const foliageMult = 1 - maxCover * (char.stance === 'stand' ? 0.58 : 0.85);
  const gearStealthMult = Math.max(0.65, Math.min(1.15, input.stealthMult ?? 1.0));
  const targetStealth = Math.max(0.10, Math.min(1.0, (stanceVis + motionVis) * foliageMult * gearStealthMult));
  char.stealthVisibility += (targetStealth - char.stealthVisibility) * (1 - Math.exp(-6.5 * dt));

  // Stamina drain / recovery (Endurance, Gear & Painkillers modulate rate)
  const painStamBoost = char.painkillerTimer > 0 ? 1.35 : 1.0;
  const gearStamMult = Math.max(0.75, Math.min(1.4, input.staminaRegenMult ?? 1.0));
  if ((canSprint && horizSpeed > 2.5) || (char.isSwimming && horizSpeed > 1.8) || (char.onLadder && Math.abs(char.vy) > 0.5)) {
    char.bio.stamina = Math.max(
      0,
      char.bio.stamina - (10.5 + char.bio.carriedMassKg * 0.2) * endMod.sprintDrainMult * dt,
    );
  } else {
    const recov = (horizSpeed < 0.5 ? 16.0 : 6.5) * painStamBoost * gearStamMult;
    const bloodFactor = Math.max(0.35, char.bio.bloodMl / 5000);
    char.bio.stamina = Math.min(100, char.bio.stamina + recov * bloodFactor * dt);
  }

  // Underwater oxygen depletion & rapid surface recovery (Endurance scales max breathhold!)
  if (char.isUnderwater) {
    const drainPerSec = 100 / Math.max(8, endMod.maxBreathSec);
    char.oxygenPct = Math.max(0, char.oxygenPct - drainPerSec * dt);
    if (char.oxygenPct <= 0) {
      char.bio.zones.thorax.hp = Math.max(0, char.bio.zones.thorax.hp - 12 * dt);
      char.bio.zones.head.hp = Math.max(0, char.bio.zones.head.hp - 10 * dt);
    }
  } else {
    char.oxygenPct = Math.min(100, char.oxygenPct + 32 * dt);
  }

  return { stepped, vaulted, landedImpact, foliageRustle, swimStroke };
}

/**
 * GMod-style Creative Free Flight & Noclip Controller:
 * - WASD flies cleanly along the full 3D camera look direction (yaw + pitch)
 * - Space ascends vertically, Crouch/Ctrl descends vertically, Shift enables 2.4x turbo speed
 * - Zero voxel collision when creativeNoclip is active (fly smoothly through walls, floors & caves!)
 */
export function stepCreativeFlightPhysics(
  char: CharacterState,
  input: CharacterInput & { descendHeld?: boolean },
  world: HalfVoxelWorld,
  dt: number,
): void {
  const cosP = Math.cos(char.pitch);
  const sinP = Math.sin(char.pitch);
  const sinY = Math.sin(char.yaw);
  const cosY = Math.cos(char.yaw);

  // Full 3D camera forward vector + horizontal right vector (exact GMod noclip feel)
  const fwdX = -sinY * cosP;
  const fwdY = sinP;
  const fwdZ = -cosY * cosP;
  const rightX = cosY;
  const rightZ = -sinY;

  let wishX = fwdX * input.moveForward + rightX * input.moveRight;
  let wishY = fwdY * input.moveForward + (input.jumpHeld ? 1 : 0) - (input.descendHeld ? 1 : 0);
  let wishZ = fwdZ * input.moveForward + rightZ * input.moveRight;

  const len = Math.hypot(wishX, wishY, wishZ);
  if (len > 1e-4) {
    wishX /= len;
    wishY /= len;
    wishZ /= len;
  }

  const speed = input.sprint ? 24.0 : 10.5;
  const accel = 1 - Math.exp(-12 * dt);
  char.vx += (wishX * speed - char.vx) * accel;
  char.vy += (wishY * speed - char.vy) * accel;
  char.vz += (wishZ * speed - char.vz) * accel;

  if (len <= 1e-4 && Math.hypot(char.vx, char.vy, char.vz) < 0.08) {
    char.vx = 0;
    char.vy = 0;
    char.vz = 0;
  }

  if (char.creativeNoclip) {
    char.x += char.vx * dt;
    char.y = Math.max(1.2, Math.min(84.0, char.y + char.vy * dt));
    char.z += char.vz * dt;
  } else {
    const dims = getStanceHeight('stand');
    if (!collidesAt(world, char.x + char.vx * dt, char.y, char.z, dims.colliderH)) char.x += char.vx * dt;
    else char.vx = 0;
    if (!collidesAt(world, char.x, char.y, char.z + char.vz * dt, dims.colliderH)) char.z += char.vz * dt;
    else char.vz = 0;
    const ny = Math.max(1.2, Math.min(84.0, char.y + char.vy * dt));
    if (!collidesAt(world, char.x, ny, char.z, dims.colliderH)) char.y = ny;
    else char.vy = 0;
  }

  world.ensureColumn(Math.floor(char.x / 8), Math.floor(char.z / 8));
  char.grounded = false;
  char.inWater = false;
  char.isSwimming = false;
  char.isUnderwater = false;
  char.onLadder = false;
  char.isSprinting = false;
  char.stance = 'stand';
  char.eyeHeight += (1.62 - char.eyeHeight) * (1 - Math.exp(-12 * dt));
  char.bobOffsetX *= Math.exp(-10 * dt);
  char.bobOffsetY *= Math.exp(-10 * dt);
  char.bobRoll *= Math.exp(-10 * dt);
  char.visualStepOffset = 0;
  char.footstepEmitDb = 0;
  char.surfaceName = char.creativeNoclip ? 'Creative Noclip Flight' : 'Creative Flight';
}

/** Keeps Creative Mode players 100% invincible: full limb health, zero bleeding/fractures, max vitals */
export function applyCreativeInvincibility(char: CharacterState): void {
  const bio = char.bio;
  bio.alive = true;
  bio.bloodMl = 5000;
  bio.coreTempC = 37.0;
  bio.wetness = 0;
  bio.calories = 2500;
  bio.hydration = 100;
  bio.stamina = 100;
  bio.radiationMsv = 0;
  bio.currentRadRateMsvH = 0;
  bio.heartRateBpm = 66;
  bio.adrenaline = 0;
  char.oxygenPct = 100;
  for (const z of Object.values(bio.zones)) {
    z.hp = 100;
    z.bleeding = 0;
    z.fractured = false;
  }
}

/**
 * Returns additional accuracy spread bloom (0 = fully settled, 1 = full post-sprint bloom).
 * After stopping a sprint, takes ~2.0 seconds to settle back down to pinpoint accuracy.
 */
export function getAccuracyBloomFactor(char: CharacterState): number {
  const sprintFactor = Math.min(1, char.postSprintAccuracyTimer / 2.0);
  const moveSpeed = Math.hypot(char.vx, char.vz);
  const moveFactor = Math.min(0.45, moveSpeed / 12);
  const calmBonus = char.hempCalmTimer > 0 ? 0.72 : 1.0;
  return Math.min(1.25, (sprintFactor * 0.85 + moveFactor) * calmBonus);
}

/**
 * Coupled Physiology Tick:
 * Core body temperature, wetness, bleeding/blood loss, heart rate, adrenaline, and radiation.
 */
export function stepCharacterBiometrics(
  char: CharacterState,
  climate: ClimateState,
  radiantWarmthC: number,
  ambientRadMsvH: number,
  world: HalfVoxelWorld,
  dt: number,
  gearResists?: { coldResist?: number; bleedResist?: number; radResist?: number },
): void {
  const bio = char.bio;
  if (!bio.alive) return;

  // Check if standing in snowmelt creek water or exposed to rain/snow
  const inWater =
    world.getBlock(
      Math.floor(char.x / VOXEL_SIZE),
      Math.floor((char.y + 0.15) / VOXEL_SIZE),
      Math.floor(char.z / VOXEL_SIZE),
    ) === BLOCK_IDS.SNOWMELT_WATER;

  // Simple roof overhead shelter check (blocks rain & wind chill!)
  let underRoof = false;
  const pvx = Math.floor(char.x / VOXEL_SIZE);
  const pvz = Math.floor(char.z / VOXEL_SIZE);
  const startVy = Math.floor((char.y + 1.8) / VOXEL_SIZE);
  for (let vy = startVy; vy < Math.min(world.sizeY, startVy + 14); vy++) {
    if (world.isSolid(pvx, vy, pvz)) {
      underRoof = true;
      break;
    }
  }

  // Wetness dynamics
  if (inWater) {
    bio.wetness = Math.min(1, bio.wetness + 0.32 * dt);
  } else if (!underRoof && climate.rainIntensity > 0.05) {
    bio.wetness = Math.min(1, bio.wetness + climate.rainIntensity * 0.045 * dt);
  } else if (!underRoof && climate.snowIntensity > 0.05) {
    bio.wetness = Math.min(1, bio.wetness + climate.snowIntensity * 0.018 * dt);
  } else {
    const dryRate = 0.012 + radiantWarmthC * 0.005;
    bio.wetness = Math.max(0, bio.wetness - dryRate * dt);
  }

  // Wind chill & thermal equilibrium (37.0°C target, cushioned by gear coldResist)
  const coldResist = Math.max(0, Math.min(0.75, gearResists?.coldResist ?? 0));
  const localWind = underRoof ? climate.windSpeedMs * 0.12 : climate.windSpeedMs * (1 - coldResist * 0.35);
  const windChillDrop = Math.max(0, (12 - climate.ambientTempC) * (localWind / 18) * 0.55);
  const effectiveAirC = climate.ambientTempC - windChillDrop + radiantWarmthC;
  const effectiveClo = Math.max(0.25, bio.clothingClo * (1 - bio.wetness * 0.58 * (1 - coldResist * 0.55)));
  const speed = Math.hypot(char.vx, char.vz);
  const metabolicHeat = 1.0 + speed * 0.16;

  // Heat flux into core temperature
  const thermalTarget = 37.0 + Math.max(-4.5, Math.min(0.8, (effectiveAirC - 16 + effectiveClo * 11.5 * metabolicHeat) * 0.065));
  bio.coreTempC += (thermalTarget - bio.coreTempC) * Math.min(1, dt * 0.045);

  // Total bleeding across all 9 anatomical hit zones (mitigated by gear bleedResist)
  const bleedMult = Math.max(0.35, 1 - Math.max(0, Math.min(0.75, gearResists?.bleedResist ?? 0)));
  let totalBleed = 0;
  for (const z of Object.values(bio.zones)) {
    totalBleed += z.bleeding;
    // Slow natural clotting only for minor scrapes
    if (z.bleeding > 0 && z.bleeding < 0.2) {
      z.bleeding = Math.max(0, z.bleeding - 0.005 * dt);
    }
  }
  if (totalBleed > 0) {
    bio.bloodMl = Math.max(0, bio.bloodMl - totalBleed * bleedMult * 42 * dt);
  } else if (bio.hydration > 35 && bio.calories > 400) {
    bio.bloodMl = Math.min(5000, bio.bloodMl + 8.5 * dt);
  }

  // Active consumable status timers (Psilocybin, CBD gentle heal, Hemp calm, Painkillers)
  if (char.psilocybinTimer > 0) char.psilocybinTimer = Math.max(0, char.psilocybinTimer - dt);
  if (char.hempCalmTimer > 0) {
    char.hempCalmTimer = Math.max(0, char.hempCalmTimer - dt);
    bio.adrenaline = Math.max(0, bio.adrenaline - 0.16 * dt);
  }
  if (char.painkillerTimer > 0) char.painkillerTimer = Math.max(0, char.painkillerTimer - dt);
  if (char.cbdHealTimer > 0) {
    char.cbdHealTimer = Math.max(0, char.cbdHealTimer - dt);
    for (const z of Object.values(bio.zones)) {
      if (z.hp < 100) z.hp = Math.min(100, z.hp + 1.2 * dt);
      if (z.bleeding > 0) z.bleeding = Math.max(0, z.bleeding - 0.04 * dt);
    }
    bio.bloodMl = Math.min(5000, bio.bloodMl + 16 * dt);
  }

  // Nuclear sludge contact hazard!
  const sludgeBlock = world.getBlock(
    Math.floor(char.x / VOXEL_SIZE),
    Math.floor((char.y + 0.15) / VOXEL_SIZE),
    Math.floor(char.z / VOXEL_SIZE),
  );
  const sludgeRadBonus = sludgeBlock === BLOCK_IDS.NUCLEAR_SLUDGE ? 18.0 : 0;

  // Radiation accumulation (mSv/h -> mSv per second = /3600, scaled slightly for sandbox legibility)
  const radMult = Math.max(0.05, 1 - Math.max(0, Math.min(0.95, gearResists?.radResist ?? 0)));
  const totalRad = ambientRadMsvH + sludgeRadBonus * radMult;
  bio.currentRadRateMsvH = totalRad;
  if (totalRad > 0.02) {
    bio.radiationMsv += (totalRad / 120) * dt;
  }

  // Heart rate & adrenaline coupling
  bio.adrenaline = Math.max(0, bio.adrenaline - 0.08 * dt);
  const bloodStress = (1 - bio.bloodMl / 5000) * 85;
  const exertion = (1 - bio.stamina / 100) * 58;
  const hypoStress = bio.coreTempC < 35.5 ? (35.5 - bio.coreTempC) * 14 : 0;
  const calmDrop = (char.hempCalmTimer > 0 ? 12 : 0) + (char.cbdHealTimer > 0 ? 8 : 0);
  const targetHr = Math.max(54, Math.min(188, 64 + bloodStress + exertion + bio.adrenaline * 48 + hypoStress - calmDrop));
  bio.heartRateBpm += (targetHr - bio.heartRateBpm) * Math.min(1, dt * 1.8);

  // Calorie & hydration expenditure
  bio.calories = Math.max(0, bio.calories - (0.35 + speed * 0.25 + (bio.coreTempC < 36 ? 0.5 : 0)) * dt);
  bio.hydration = Math.max(0, bio.hydration - (0.015 + speed * 0.01) * dt);

  // Reachable loss condition (never clamped invulnerable!)
  if (
    bio.bloodMl < 2400 ||
    bio.zones.head.hp <= 0 ||
    bio.zones.thorax.hp <= 0 ||
    bio.coreTempC <= 31.0 ||
    bio.radiationMsv >= 100
  ) {
    bio.alive = false;
  }
}

/**
 * Applies localized trauma to a specific anatomical hit zone.
 */
export function applyPlayerTrauma(
  char: CharacterState,
  zone: HitZoneId,
  damage: number,
  bleedAdd: number,
  fractureChance = 0,
): void {
  const z = char.bio.zones[zone];
  z.hp = Math.max(0, z.hp - damage);
  z.bleeding = Math.min(1, z.bleeding + bleedAdd);
  if (fractureChance > 0 && Math.random() < fractureChance) {
    z.fractured = true;
  }
  char.bio.adrenaline = Math.min(1, char.bio.adrenaline + 0.45);
  if (z.hp <= 0 && (zone === 'head' || zone === 'thorax')) {
    char.bio.alive = false;
  }
}

export function applyMedicalTreatment(
  char: CharacterState,
  treatment: 'bandage' | 'splint' | 'ki_tablet' | 'ration',
): string {
  const bio = char.bio;
  if (treatment === 'bandage') {
    let treated = 0;
    for (const z of Object.values(bio.zones)) {
      if (z.bleeding > 0 || z.hp < 100) {
        z.bleeding = Math.max(0, z.bleeding - 0.85);
        z.hp = Math.min(100, z.hp + 28);
        treated++;
      }
    }
    bio.bloodMl = Math.min(5000, bio.bloodMl + 420);
    return treated > 0 ? 'Hemostatic gauze applied — bleeding controlled.' : 'Vitals stable; dressing applied.';
  }
  if (treatment === 'splint') {
    for (const z of Object.values(bio.zones)) {
      z.fractured = false;
      z.hp = Math.min(100, z.hp + 15);
    }
    return 'SAM splint secured — limb fractures stabilized.';
  }
  if (treatment === 'ki_tablet') {
    bio.radiationMsv = Math.max(0, bio.radiationMsv - 25);
    return 'Potassium iodide & Prussian blue cleared 25 mSv.';
  }
  bio.calories = Math.min(2500, bio.calories + 580);
  bio.hydration = Math.min(100, bio.hydration + 32);
  bio.coreTempC = Math.min(37.2, bio.coreTempC + 0.9);
  return 'Hot ranch stew & snowmelt water restored energy and warmth.';
}

export function getOverallHealthPercent(bio: CharacterBiometrics): number {
  const bloodRatio = Math.max(0, Math.min(1, (bio.bloodMl - 2400) / 2600));
  const avgZone =
    Object.values(bio.zones).reduce((acc, z) => acc + z.hp, 0) / (9 * 100);
  return Math.round(Math.min(bloodRatio, avgZone) * 100);
}
