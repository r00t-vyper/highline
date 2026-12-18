/**
 * Frontier Mountain Bicycle Simulation & Kinematics
 *
 * Blocky-tired all-terrain bicycle allowing rapid travel across valleys and trails.
 * Features realistic pedal cadence, left/right pedaling tilt roll, spoke spinning audio,
 * and ground tire track emission on natural dirt/gravel/snow terrain.
 */

import { CharacterState } from './character';
import { HalfVoxelWorld, VOXEL_SIZE } from './voxelWorld';
import { BLOCK_IDS } from './catalog';

export interface BicycleEntity {
  id: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  yaw: number;
  speed: number;
  leanRoll: number;
  pedalPhase: number;
  spokePhase: number;
  mounted: boolean;
  health: number;
}

let nextBicycleId = 1;

export function createBicycle(x: number, y: number, z: number, yaw = 0): BicycleEntity {
  return {
    id: nextBicycleId++,
    x,
    y,
    z,
    vx: 0,
    vz: 0,
    yaw,
    speed: 0,
    leanRoll: 0,
    pedalPhase: 0,
    spokePhase: 0,
    mounted: false,
    health: 100,
  };
}

export function spawnWorldBicycles(
  world: HalfVoxelWorld,
  spots: Array<{ x: number; z: number }>,
): BicycleEntity[] {
  const bikes: BicycleEntity[] = [];
  for (const s of spots) {
    world.ensureColumn(Math.floor(s.x / 8), Math.floor(s.z / 8));
    const gy = world.getGroundHeightAt(s.x, s.z);
    bikes.push(createBicycle(s.x, gy, s.z, Math.random() * Math.PI * 2));
  }
  return bikes;
}

export interface BicycleStepResult {
  tireTrack: boolean;
  tickSpoke: boolean;
}

const MAX_BIKE_SPEED = 9.2; // ~33 km/h fast cross-country cruising
const BIKE_ACCEL = 4.8;
const BIKE_FRICTION = 1.8;
const BIKE_BRAKE = 7.5;

export function stepBicycle(
  bike: BicycleEntity,
  player: CharacterState,
  forwardInput: number, // -1 (back), 0, +1 (forward)
  steerInput: number,   // -1 (left), 0, +1 (right)
  world: HalfVoxelWorld,
  dt: number,
): BicycleStepResult {
  let tireTrack = false;
  let tickSpoke = false;

  if (bike.mounted) {
    // Steer yaw
    if (Math.abs(bike.speed) > 0.2) {
      const turnRate = 2.2 * (bike.speed >= 0 ? 1 : -1) * (1 - Math.min(0.6, Math.abs(bike.speed) / 12));
      bike.yaw -= steerInput * turnRate * dt;
    }

    // Accelerate / Brake / Reverse
    if (forwardInput > 0) {
      bike.speed = Math.min(MAX_BIKE_SPEED, bike.speed + BIKE_ACCEL * dt);
    } else if (forwardInput < 0) {
      if (bike.speed > 0.5) {
        bike.speed = Math.max(0, bike.speed - BIKE_BRAKE * dt);
      } else {
        bike.speed = Math.max(-2.5, bike.speed - BIKE_ACCEL * 0.6 * dt);
      }
    } else {
      // Coasting friction
      if (bike.speed > 0) {
        bike.speed = Math.max(0, bike.speed - BIKE_FRICTION * dt);
      } else if (bike.speed < 0) {
        bike.speed = Math.min(0, bike.speed + BIKE_FRICTION * dt);
      }
    }

    // Kinematic lean roll: steer centrifugal lean + pedal rocking sway
    const targetRoll = -steerInput * Math.min(0.24, Math.abs(bike.speed) * 0.035) + Math.sin(bike.pedalPhase) * 0.055;
    bike.leanRoll += (targetRoll - bike.leanRoll) * Math.min(1, dt * 8);

    // Pedal & spoke cadence
    if (Math.abs(bike.speed) > 0.1) {
      const cadSpeed = bike.speed * 4.2;
      bike.pedalPhase += cadSpeed * dt;
      const prevSpoke = bike.spokePhase;
      bike.spokePhase += cadSpeed * 3.5 * dt;
      if (Math.floor(bike.spokePhase / Math.PI) !== Math.floor(prevSpoke / Math.PI)) {
        tickSpoke = true;
      }
    }

    // World movement
    const moveX = Math.sin(bike.yaw) * bike.speed;
    const moveZ = Math.cos(bike.yaw) * bike.speed;
    const nx = bike.x + moveX * dt;
    const nz = bike.z + moveZ * dt;

    world.ensureColumn(Math.floor(nx / 8), Math.floor(nz / 8));
    const floorY = world.getSupportFloorY(nx, bike.y, nz, 0.42, 0.65);
    if (Math.abs(floorY - bike.y) <= 0.65 && !world.collidesBox(nx, floorY + 0.1, nz, 0.45, 1.35)) {
      bike.x = nx;
      bike.z = nz;
      bike.y += (floorY - bike.y) * Math.min(1, dt * 14);
      bike.vx = moveX;
      bike.vz = moveZ;

      // Tire track emission on natural dirt/gravel/sand/snow blocks
      if (Math.abs(bike.speed) > 1.2 && Math.random() < dt * 6.5) {
        const blkUnder = world.getBlock(
          Math.floor(bike.x / VOXEL_SIZE),
          Math.floor((bike.y - 0.2) / VOXEL_SIZE),
          Math.floor(bike.z / VOXEL_SIZE),
        );
        if (
          (blkUnder >= BLOCK_IDS.HIGH_PLAINS_LOAM && blkUnder <= BLOCK_IDS.SHALE_TALUS) ||
          blkUnder === BLOCK_IDS.SANDBAG_BARRICADE ||
          blkUnder === BLOCK_IDS.ASPHALT_HIGHWAY ||
          blkUnder === BLOCK_IDS.CRACKED_ASPHALT
        ) {
          tireTrack = true;
        }
      }
    } else {
      bike.speed *= 0.3;
      bike.vx = 0;
      bike.vz = 0;
    }

    // Player stays locked on bicycle seat
    player.x = bike.x;
    player.y = bike.y + 0.55;
    player.z = bike.z;
    player.vx = bike.vx;
    player.vz = bike.vz;
    player.yaw = bike.yaw;
  } else {
    // Unmounted resting bicycle gravity settle
    world.ensureColumn(Math.floor(bike.x / 8), Math.floor(bike.z / 8));
    const floorY = world.getGroundHeightAt(bike.x, bike.z);
    bike.y += (floorY - bike.y) * Math.min(1, dt * 10);
    bike.speed = 0;
    bike.leanRoll = 0.14; // Kickstand resting tilt
  }

  return { tireTrack, tickSpoke };
}
