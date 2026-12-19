/**
 * Realistic External, Acoustic & Terminal Ballistics Engine
 *
 * - Velocity-Verlet projectile solver with gravity drop, G1 drag, and Wyoming 3D wind drift
 * - True height-over-bore muzzle origin
 * - Dual-source acoustics: muzzle report (attenuated by suppressor) + supersonic N-wave crack
 *   when bullet speed > speed of sound c(T) = 331.3 + 0.606 * T_C
 * - 3D DDA voxel penetration & ricochet (e.g. .30-06 punches through 0.5m pine lumber, stops/ricochets off granite)
 * - Anatomical armor resolution against all 10 grounded infected types (Hard hat, IIIA Kevlar, Level IV ceramic plates)
 */

import { BLOCK_IDS, FirearmTrait, getBlockTrait } from './catalog';
import { InfectedEntity, applyInfectedBallisticHit } from './infected';
import { HalfVoxelWorld, VOXEL_SIZE } from './voxelWorld';
import { ANIMAL_SPECS, SkyBirdEntity, WildlifeEntity, applyAnimalHit, applyBirdHit } from './wildlife';

export interface ActiveProjectile {
  id: number;
  x: number;
  y: number;
  z: number;
  prevX: number;
  prevY: number;
  prevZ: number;
  vx: number;
  vy: number;
  vz: number;
  bulletMassKg: number;
  ballisticCoeff: number;
  armorPenClass: number;
  supersonic: boolean;
  age: number;
  alive: boolean;
  ricocheted: boolean;
}

export interface BallisticImpactEvent {
  type:
    | 'voxel_hit'
    | 'voxel_penetrate'
    | 'glass_shatter'
    | 'ricochet'
    | 'infected_flesh'
    | 'infected_armor_stop'
    | 'infected_kill'
    | 'wildlife_hit'
    | 'wildlife_kill'
    | 'bird_kill';
  x: number;
  y: number;
  z: number;
  nx: number;
  ny: number;
  nz: number;
  blockId?: number;
  brokenVoxel?: { vx: number; vy: number; vz: number };
  infectedId?: number;
  wildlifeId?: number;
  birdId?: number;
  hitZone?: 'head' | 'torso' | 'limbs';
  remainingEnergyJ: number;
}

export interface ShotAcousticProfile {
  muzzleReportDb: number;
  hasSupersonicCrack: boolean;
  speedOfSoundMs: number;
}

let nextProjId = 1;

export function speedOfSoundAtTempC(tempC: number): number {
  return 331.3 + 0.606 * tempC;
}

export function computeShotAcoustics(firearm: FirearmTrait, ambientTempC: number): ShotAcousticProfile {
  const cSound = speedOfSoundAtTempC(ambientTempC);
  const hasSupersonicCrack = firearm.muzzleVelocityMs > cSound && !firearm.subsonic;
  const baseDb = firearm.caliber.includes('12ga')
    ? 162
    : firearm.caliber.includes('.30-06')
      ? 164
      : firearm.caliber.includes('5.56')
        ? 160
        : 152;
  const suppressorReduction = firearm.suppressed ? 34 : 0;
  return {
    muzzleReportDb: Math.max(88, baseDb - suppressorReduction),
    hasSupersonicCrack,
    speedOfSoundMs: cSound,
  };
}

export function computeFirearmRecoil(
  firearm: FirearmTrait,
  firearmMassKg: number,
  stance: 'stand' | 'crouch' | 'prone',
  ads: boolean,
  stamina01: number,
): { pitchKickRad: number; yawKickRad: number; rearPush: number } {
  const stanceMult = stance === 'prone' ? 0.52 : stance === 'crouch' ? 0.76 : 1.0;
  const adsMult = ads ? 0.82 : 1.0;
  const fatigueMult = 1 + (1 - stamina01) * 0.45;
  const impulseRatio = firearm.recoilImpulseNs / Math.max(1.0, firearmMassKg);
  const basePitch = impulseRatio * 0.0115 * stanceMult * adsMult * fatigueMult;
  return {
    pitchKickRad: basePitch,
    yawKickRad: (Math.random() - 0.5) * basePitch * 0.42,
    rearPush: impulseRatio * 0.018 * stanceMult,
  };
}

/**
 * Spawns one or more projectiles (single rifle bullet or 8 buckshot pellets) from true muzzle socket
 * (height-over-bore offset 0.045m below optic sightline).
 */
export function spawnFirearmProjectiles(
  firearm: FirearmTrait,
  eyeX: number,
  eyeY: number,
  eyeZ: number,
  dirX: number,
  dirY: number,
  dirZ: number,
  ambientTempC: number,
  swayRad = 0,
): ActiveProjectile[] {
  const pellets = firearm.pellets ?? 1;
  const cSound = speedOfSoundAtTempC(ambientTempC);
  const armorPenClass = firearm.caliber.includes('.30-06')
    ? 4
    : firearm.caliber.includes('5.56') || firearm.caliber.includes('.30-30')
      ? 3
      : firearm.caliber.includes('.300 BLK') || firearm.caliber.includes('.357')
        ? 2
        : 1;

  // Clean close-to-long-range muzzle origin (never skips point-blank targets!)
  const originX = eyeX + dirX * 0.08;
  const originY = eyeY - 0.015 + dirY * 0.08;
  const originZ = eyeZ + dirZ * 0.08;

  const out: ActiveProjectile[] = [];
  for (let i = 0; i < pellets; i++) {
    const spread = firearm.spreadRad + swayRad;
    const sx = dirX + (Math.random() - 0.5) * spread * 2;
    const sy = dirY + (Math.random() - 0.5) * spread * 2;
    const sz = dirZ + (Math.random() - 0.5) * spread * 2;
    const len = Math.hypot(sx, sy, sz) || 1;
    const speed = firearm.muzzleVelocityMs;
    out.push({
      id: nextProjId++,
      x: originX,
      y: originY,
      z: originZ,
      prevX: originX,
      prevY: originY,
      prevZ: originZ,
      vx: (sx / len) * speed,
      vy: (sy / len) * speed,
      vz: (sz / len) * speed,
      bulletMassKg: firearm.bulletMassG / 1000,
      ballisticCoeff: pellets > 1 ? 0.08 : 0.34,
      armorPenClass,
      supersonic: speed > cSound && !firearm.subsonic,
      age: 0,
      alive: true,
      ricocheted: false,
    });
  }
  return out;
}

/**
 * Steps all active projectiles with Velocity-Verlet gravity, drag, Wyoming crosswind drift,
 * anatomical infected hitboxes, and 0.5m voxel penetration/ricochet.
 */
export function stepBallistics(
  projectiles: ActiveProjectile[],
  world: HalfVoxelWorld,
  infectedList: InfectedEntity[],
  windX: number,
  windZ: number,
  dt: number,
  wildlifeList?: WildlifeEntity[],
  birdList?: SkyBirdEntity[],
  attackerX?: number,
  attackerZ?: number,
): BallisticImpactEvent[] {
  const events: BallisticImpactEvent[] = [];
  const G = 9.81;

  for (let i = projectiles.length - 1; i >= 0; i--) {
    const p = projectiles[i];
    if (!p.alive) {
      projectiles.splice(i, 1);
      continue;
    }

    p.age += dt;
    if (p.age > 2.5) {
      p.alive = false;
      projectiles.splice(i, 1);
      continue;
    }

    p.prevX = p.x;
    p.prevY = p.y;
    p.prevZ = p.z;

    // Velocity-Verlet with relative airspeed drag & live Wyoming wind drift
    const relVx = p.vx - windX;
    const relVy = p.vy;
    const relVz = p.vz - windZ;
    const relSpeed = Math.hypot(relVx, relVy, relVz);
    const dragK = 0.00055 / Math.max(0.05, p.ballisticCoeff);
    const ax = -dragK * relSpeed * relVx;
    const ay = -G - dragK * relSpeed * relVy;
    const az = -dragK * relSpeed * relVz;

    const nextX = p.x + p.vx * dt + 0.5 * ax * dt * dt;
    const nextY = p.y + p.vy * dt + 0.5 * ay * dt * dt;
    const nextZ = p.z + p.vz * dt + 0.5 * az * dt * dt;
    p.vx += ax * dt;
    p.vy += ay * dt;
    p.vz += az * dt;

    const segDx = nextX - p.x;
    const segDy = nextY - p.y;
    const segDz = nextZ - p.z;
    const segLen = Math.hypot(segDx, segDy, segDz);
    if (segLen < 1e-5) continue;

    // 1. Check voxel intersection along segment (solid + glass blocks)
    const voxHit = world.raycast(p.x, p.y, p.z, segDx, segDy, segDz, segLen, false);
    const voxDist = voxHit ? voxHit.distanceM : segLen + 1;

    const ndx = segDx / segLen;
    const ndy = segDy / segLen;
    const ndz = segDz / segLen;
    const maxEntityDist = Math.min(segLen, voxDist);

    // 2. Check infected anatomical hitboxes (Head / Torso / Limbs)
    let closestInf: { ent: InfectedEntity; dist: number; zone: 'head' | 'torso' | 'limbs'; hx: number; hy: number; hz: number } | null = null;
    for (const inf of infectedList) {
      if (!inf.alive) continue;
      const toX = inf.x - p.x;
      const toZ = inf.z - p.z;
      const proj = toX * ndx + toZ * ndz;
      if (proj < -0.3 || proj > maxEntityDist) continue;
      const clampedT = Math.max(0, Math.min(segLen, proj));
      const cx = p.x + ndx * clampedT;
      const cy = p.y + ndy * clampedT;
      const cz = p.z + ndz * clampedT;

      const radDist = Math.hypot(cx - inf.x, cz - inf.z);
      const isCrawler = inf.archetype === 'crawler';
      const bodyRadius = isCrawler ? 0.44 : 0.36;
      const maxH = isCrawler ? 0.62 : 1.82;
      if (radDist <= bodyRadius && cy >= inf.y && cy <= inf.y + maxH) {
        const relY = cy - inf.y;
        const zone: 'head' | 'torso' | 'limbs' = isCrawler
          ? radDist < 0.24
            ? 'head'
            : 'torso'
          : relY > 1.44
            ? 'head'
            : relY > 0.78
              ? 'torso'
              : 'limbs';
        if (!closestInf || clampedT < closestInf.dist) {
          closestInf = { ent: inf, dist: clampedT, zone, hx: cx, hy: cy, hz: cz };
        }
      }
    }

    // 3. Check biome wildlife hitboxes
    let closestAnimal: { ent: WildlifeEntity; dist: number; hx: number; hy: number; hz: number } | null = null;
    if (wildlifeList) {
      for (const a of wildlifeList) {
        if (!a.alive) continue;
        const spec = ANIMAL_SPECS[a.species];
        const toX = a.x - p.x;
        const toZ = a.z - p.z;
        const proj = toX * ndx + toZ * ndz;
        if (proj < -0.35 || proj > maxEntityDist) continue;
        const clampedT = Math.max(0, Math.min(segLen, proj));
        const cx = p.x + ndx * clampedT;
        const cy = p.y + ndy * clampedT;
        const cz = p.z + ndz * clampedT;
        const radDist = Math.hypot(cx - a.x, cz - a.z);
        if (radDist <= spec.bodyRadius + 0.16 && cy >= a.y - 0.05 && cy <= a.y + spec.bodyHeight + 0.15) {
          if (!closestAnimal || clampedT < closestAnimal.dist) {
            closestAnimal = { ent: a, dist: clampedT, hx: cx, hy: cy, hz: cz };
          }
        }
      }
    }

    // 4. Check soaring sky bird 3D sphere hitboxes (generous wing-spread hit radius for satisfying wing shooting)
    let closestBird: { ent: SkyBirdEntity; dist: number; hx: number; hy: number; hz: number } | null = null;
    if (birdList) {
      for (const b of birdList) {
        if (!b.alive) continue;
        const toX = b.x - p.x;
        const toY = b.y - p.y;
        const toZ = b.z - p.z;
        const proj = toX * ndx + toY * ndy + toZ * ndz;
        if (proj < -0.3 || proj > maxEntityDist) continue;
        const clampedT = Math.max(0, Math.min(segLen, proj));
        const cx = p.x + ndx * clampedT;
        const cy = p.y + ndy * clampedT;
        const cz = p.z + ndz * clampedT;
        const d3 = Math.hypot(cx - b.x, cy - b.y, cz - b.z);
        if (d3 <= 0.65) {
          if (!closestBird || clampedT < closestBird.dist) {
            closestBird = { ent: b, dist: clampedT, hx: cx, hy: cy, hz: cz };
          }
        }
      }
    }

    // Pick nearest living target
    const infDist = closestInf ? closestInf.dist : Infinity;
    const aniDist = closestAnimal ? closestAnimal.dist : Infinity;
    const brdDist = closestBird ? closestBird.dist : Infinity;

    if (closestBird && brdDist <= infDist && brdDist <= aniDist) {
      applyBirdHit(closestBird.ent);
      events.push({
        type: 'bird_kill',
        x: closestBird.hx,
        y: closestBird.hy,
        z: closestBird.hz,
        nx: -ndx,
        ny: 0.2,
        nz: -ndz,
        birdId: closestBird.ent.id,
        remainingEnergyJ: 0,
      });
      p.alive = false;
      const lastB = projectiles.length - 1;
      if (i !== lastB) projectiles[i] = projectiles[lastB];
      projectiles.pop();
      continue;
    }

    if (closestAnimal && aniDist <= infDist) {
      const speedNow = Math.hypot(p.vx, p.vy, p.vz);
      const keJ = 0.5 * p.bulletMassKg * speedNow * speedNow;
      const res = applyAnimalHit(closestAnimal.ent, keJ, p.x, p.z);
      events.push({
        type: res.killed ? 'wildlife_kill' : 'wildlife_hit',
        x: closestAnimal.hx,
        y: closestAnimal.hy,
        z: closestAnimal.hz,
        nx: -ndx,
        ny: 0.2,
        nz: -ndz,
        wildlifeId: closestAnimal.ent.id,
        remainingEnergyJ: Math.max(0, keJ - 400),
      });
      p.alive = false;
      const lastA = projectiles.length - 1;
      if (i !== lastA) projectiles[i] = projectiles[lastA];
      projectiles.pop();
      continue;
    }

    if (closestInf) {
      const speedNow = Math.hypot(p.vx, p.vy, p.vz);
      const keJ = 0.5 * p.bulletMassKg * speedNow * speedNow;
      const hitRes = applyInfectedBallisticHit(
        closestInf.ent,
        closestInf.zone,
        keJ,
        p.armorPenClass,
        ndx,
        ndz,
        attackerX,
        attackerZ,
        infectedList,
      );
      events.push({
        type: hitRes.killed ? 'infected_kill' : hitRes.stoppedByArmor ? 'infected_armor_stop' : 'infected_flesh',
        x: closestInf.hx,
        y: closestInf.hy,
        z: closestInf.hz,
        nx: -ndx,
        ny: 0.2,
        nz: -ndz,
        infectedId: closestInf.ent.id,
        hitZone: closestInf.zone,
        remainingEnergyJ: hitRes.remainingEnergyJ,
      });
      if (!hitRes.stoppedByArmor && hitRes.remainingEnergyJ > 350) {
        const newSpeed = Math.sqrt((2 * hitRes.remainingEnergyJ) / p.bulletMassKg);
        const scale = newSpeed / Math.max(1, speedNow);
        p.vx *= scale;
        p.vy *= scale;
        p.vz *= scale;
        p.x = closestInf.hx + ndx * 0.42;
        p.y = closestInf.hy + ndy * 0.42;
        p.z = closestInf.hz + ndz * 0.42;
      } else {
        p.alive = false;
        const lastI = projectiles.length - 1;
        if (i !== lastI) projectiles[i] = projectiles[lastI];
        projectiles.pop();
      }
      continue;
    }

    if (voxHit) {
      const speedNow = Math.hypot(p.vx, p.vy, p.vz);
      const keJ = 0.5 * p.bulletMassKg * speedNow * speedNow;
      const trait = getBlockTrait(voxHit.blockId);
      const penResistJ = trait ? trait.penetrationResistanceJ : 1200;
      const ricochetFactor = trait ? trait.ricochetFactor : 0.1;

      const isGlass = Boolean(trait?.isGlass);
      const dmg = isGlass ? 150 : Math.min(180, keJ * 0.042);
      const dmgRes = world.damageBlock(voxHit.vx, voxHit.vy, voxHit.vz, dmg);
      const brokenVoxel = dmgRes.broken ? { vx: voxHit.vx, vy: voxHit.vy, vz: voxHit.vz } : undefined;

      if (isGlass && dmgRes.broken) {
        const remEnergy = Math.max(80, keJ - penResistJ);
        const exitSpeed = Math.sqrt((2 * remEnergy) / p.bulletMassKg);
        const scale = exitSpeed / Math.max(1, speedNow);
        p.vx *= scale;
        p.vy *= scale;
        p.vz *= scale;
        p.x = voxHit.hitX + ndx * (VOXEL_SIZE + 0.06);
        p.y = voxHit.hitY + ndy * (VOXEL_SIZE + 0.06);
        p.z = voxHit.hitZ + ndz * (VOXEL_SIZE + 0.06);
        events.push({
          type: 'glass_shatter',
          x: voxHit.hitX,
          y: voxHit.hitY,
          z: voxHit.hitZ,
          nx: voxHit.nx,
          ny: voxHit.ny,
          nz: voxHit.nz,
          blockId: voxHit.blockId,
          brokenVoxel,
          remainingEnergyJ: remEnergy,
        });
        continue;
      }

      const incidenceCos = Math.abs(ndx * voxHit.nx + ndy * voxHit.ny + ndz * voxHit.nz);
      if (!p.ricocheted && incidenceCos < 0.38 && ricochetFactor > 0.3 && keJ > 200) {
        const dot = ndx * voxHit.nx + ndy * voxHit.ny + ndz * voxHit.nz;
        const rx = ndx - 2 * dot * voxHit.nx;
        const ry = ndy - 2 * dot * voxHit.ny;
        const rz = ndz - 2 * dot * voxHit.nz;
        const newSpd = speedNow * 0.55;
        p.vx = rx * newSpd;
        p.vy = ry * newSpd;
        p.vz = rz * newSpd;
        p.x = voxHit.hitX + voxHit.nx * 0.06;
        p.y = voxHit.hitY + voxHit.ny * 0.06;
        p.z = voxHit.hitZ + voxHit.nz * 0.06;
        p.ricocheted = true;
        events.push({
          type: 'ricochet',
          x: voxHit.hitX,
          y: voxHit.hitY,
          z: voxHit.hitZ,
          nx: voxHit.nx,
          ny: voxHit.ny,
          nz: voxHit.nz,
          blockId: voxHit.blockId,
          brokenVoxel,
          remainingEnergyJ: 0.5 * p.bulletMassKg * newSpd * newSpd,
        });
        continue;
      }

      const remEnergy = keJ - penResistJ;
      if (remEnergy > 140 && voxHit.blockId !== BLOCK_IDS.AIR) {
        const exitSpeed = Math.sqrt((2 * remEnergy) / p.bulletMassKg);
        const scale = exitSpeed / Math.max(1, speedNow);
        p.vx *= scale;
        p.vy *= scale;
        p.vz *= scale;
        p.x = voxHit.hitX + ndx * (VOXEL_SIZE + 0.08);
        p.y = voxHit.hitY + ndy * (VOXEL_SIZE + 0.08);
        p.z = voxHit.hitZ + ndz * (VOXEL_SIZE + 0.08);
        events.push({
          type: 'voxel_penetrate',
          x: voxHit.hitX,
          y: voxHit.hitY,
          z: voxHit.hitZ,
          nx: voxHit.nx,
          ny: voxHit.ny,
          nz: voxHit.nz,
          blockId: voxHit.blockId,
          brokenVoxel,
          remainingEnergyJ: remEnergy,
        });
      } else {
        events.push({
          type: 'voxel_hit',
          x: voxHit.hitX,
          y: voxHit.hitY,
          z: voxHit.hitZ,
          nx: voxHit.nx,
          ny: voxHit.ny,
          nz: voxHit.nz,
          blockId: voxHit.blockId,
          brokenVoxel,
          remainingEnergyJ: 0,
        });
        p.alive = false;
        const lastV = projectiles.length - 1;
        if (i !== lastV) projectiles[i] = projectiles[lastV];
        projectiles.pop();
      }
      continue;
    }

    p.x = nextX;
    p.y = nextY;
    p.z = nextZ;
  }

  return events;
}
