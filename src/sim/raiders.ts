/**
 * Frontier Raiders with Realistic Aim, Cover/Peek & Mutual Faction Combat
 *
 * - Spawn rarely at Weed Farms, Grain Silos, and Bandit Camps (>= 65m from crash spawn).
 * - Realistic stealth detection (<= 22m daylight FOV, close proximity, 24m gunshot hearing).
 * - Aimbot removed: uses angular yaw slew + physical spread cone + voxel-occluded raycast (max 20m).
 * - Tactical combat rhythm: 3-round bursts, crouch cover/peek pauses, strafing, hit-zone stumble
 *   animations, directional detection arcs, and audible chatter callouts.
 * - Engages zombies AND armed Frontier Townsfolk in mutual battles!
 */

import { CharacterState, HitZoneId, applyPlayerTrauma } from './character';
import { InfectedEntity, applyInfectedBallisticHit } from './infected';
import { InventorySlotItem } from './inventory';
import { HalfVoxelWorld, VOXEL_SIZE, findSafeTerrainSpawnY } from './voxelWorld';
import { generateCorpseLootGrid } from './worldLoot';
import { sharedRaiderTrappedRegister } from './aiTrappedRegister';

export type RaiderAIState = 'patrol' | 'suspicious' | 'investigate' | 'combat';

export interface RaiderEntity {
  id: number;
  name: string;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy?: number;
  vz: number;
  yaw: number;
  hp: number;
  maxHp: number;
  alive: boolean;
  koTimer: number;
  hitFlashTimer: number;
  state: RaiderAIState;
  detectionMeter: number;
  alertTimer: number;
  homeX: number;
  homeZ: number;
  targetX: number;
  targetZ: number;
  patrolTimer: number;
  fireCooldown: number;
  burstLeft: number;
  strafeDir: number;
  stridePhase: number;
  inCover: boolean;
  coverTimer: number;
  muzzleFlashTimer: number;
  weaponCode: string;
  lootGrid: Array<InventorySlotItem | null>;
  looted: boolean;
  stumbleTimer: number;
  stumbleDirX: number;
  stumbleDirZ: number;
  stumbleZone: 'head' | 'torso' | 'limbs' | 'none';
  chatterCooldown: number;
  pitch?: number;
}

const RAIDER_NAMES = [
  'Red-Rock Raider',
  'Highway Scavenger',
  'Silo Outlaw',
  'Powder River Bandit',
  'Crop Guard Raider',
];

let nextRaiderId = 1;
let raiderAiTick = 0;
const raiderLastLosPlayer = new Map<number, boolean>();
const raiderLastLosInfId = new Map<number, number>();
const raiderLastLosInfVisible = new Map<number, boolean>();

export function spawnRaidersAtCamps(
  world: HalfVoxelWorld,
  camps: Array<{ x: number; z: number; count: number }>,
  hpMult = 1.0,
): RaiderEntity[] {
  const list: RaiderEntity[] = [];
  for (let c = 0; c < camps.length; c++) {
    const camp = camps[c];
    for (let i = 0; i < camp.count; i++) {
      const ang = (i / Math.max(1, camp.count)) * Math.PI * 2 + c * 1.1;
      const rx = camp.x + Math.cos(ang) * (2.5 + i * 1.5);
      const rz = camp.z + Math.sin(ang) * (2.5 + i * 1.5);
      world.ensureColumn(Math.floor(rx / 8), Math.floor(rz / 8));
      const safeSpawn = findSafeTerrainSpawnY(world, rx, rz, 0.3, 1.72);
      const ry = safeSpawn.y;
      const id = nextRaiderId++;
      const weapons = ['wpn_akm_762', 'wpn_3030_lever', 'wpn_mp5_smg', 'wpn_trench_1897'];
      const scaledHp = Math.round(115 * hpMult);
      list.push({
        id,
        name: RAIDER_NAMES[id % RAIDER_NAMES.length],
        x: safeSpawn.x,
        y: ry,
        z: safeSpawn.z,
        vx: 0,
        vy: 0,
        vz: 0,
        yaw: ang,
        hp: scaledHp,
        maxHp: scaledHp,
        alive: true,
        koTimer: 0,
        hitFlashTimer: 0,
        state: 'patrol',
        detectionMeter: 0,
        alertTimer: 0,
        homeX: camp.x,
        homeZ: camp.z,
        targetX: rx,
        targetZ: rz,
        patrolTimer: 2 + (id % 4),
        fireCooldown: 0.9,
        burstLeft: 3,
        strafeDir: id % 2 === 0 ? 1 : -1,
        stridePhase: 0,
        inCover: false,
        coverTimer: 0,
        muzzleFlashTimer: 0,
        weaponCode: weapons[id % weapons.length],
        lootGrid: generateCorpseLootGrid('raider', id),
        looted: false,
        stumbleTimer: 0,
        stumbleDirX: 0,
        stumbleDirZ: 0,
        stumbleZone: 'none',
        chatterCooldown: 2 + (id % 5) * 1.4,
      });
    }
  }
  return list;
}

/**
 * Alerts raiders when the player fires a weapon within 30 blocks (scaled by suppression).
 */
export function notifyRaidersOfGunshot(
  raiders: RaiderEntity[],
  shotX: number,
  shotZ: number,
  suppressed: boolean,
): number {
  const hearRadiusM = suppressed ? 12.0 : 30.0 * VOXEL_SIZE * 2.0; // 30m loud / 30 full blocks
  const hearRadiusM2 = hearRadiusM * hearRadiusM;
  let alerted = 0;
  for (const r of raiders) {
    if (!r.alive) continue;
    const dx = r.x - shotX;
    const dz = r.z - shotZ;
    const dist2 = dx * dx + dz * dz;
    if (dist2 <= hearRadiusM2) {
      r.targetX = shotX;
      r.targetZ = shotZ;
      r.detectionMeter = Math.min(1, r.detectionMeter + (dist2 < 225 ? 0.78 : 0.48));
      r.alertTimer = Math.max(r.alertTimer, 14);
      r.state = r.detectionMeter >= 0.95 ? 'combat' : 'investigate';
      alerted++;
    }
  }
  return alerted;
}

export function applyRaiderHit(
  raider: RaiderEntity,
  zone: 'head' | 'torso' | 'limbs',
  energyJ: number,
  hitDirX = 0,
  hitDirZ = 0,
): { damageDealt: number; killed: boolean } {
  if (!raider.alive) return { damageDealt: 0, killed: false };
  const mult = zone === 'head' ? 2.6 : zone === 'torso' ? 1.1 : 0.72;
  const dmg = Math.min(220, Math.max(12, energyJ * 0.052 * mult));
  raider.hp = Math.max(0, raider.hp - dmg);
  raider.hitFlashTimer = 0.14;
  raider.detectionMeter = 1.0;
  raider.state = 'combat';
  raider.alertTimer = 18;
  raider.stumbleTimer = zone === 'head' ? 0.52 : zone === 'limbs' ? 0.42 : 0.3;
  raider.stumbleDirX = hitDirX || -Math.sin(raider.yaw);
  raider.stumbleDirZ = hitDirZ || -Math.cos(raider.yaw);
  raider.stumbleZone = zone;
  // Brief knockback flinch from hit direction
  if (raider.hp > 0) {
    raider.x += raider.stumbleDirX * (zone === 'head' ? 0.22 : 0.14);
    raider.z += raider.stumbleDirZ * (zone === 'head' ? 0.22 : 0.14);
    if (Math.random() < 0.42) {
      raider.inCover = true;
      raider.coverTimer = Math.max(raider.coverTimer, 0.75);
    }
  }
  if (raider.hp <= 0) {
    raider.alive = false;
    raider.koTimer = 0.01;
    return { damageDealt: dmg, killed: true };
  }
  return { damageDealt: dmg, killed: false };
}

export interface RaiderShotEvent {
  fromX: number;
  fromY: number;
  fromZ: number;
  toX: number;
  toY: number;
  toZ: number;
  hitPlayer: boolean;
  hitInfectedId?: number;
  killedInfectedId?: number;
  damage: number;
  zone?: HitZoneId;
  raiderName: string;
}

export interface RaiderNpcTarget {
  id: string;
  x: number;
  y: number;
  z: number;
}

export interface RaiderDetectionArc {
  id: string;
  bearingDeg: number; // -180..180 relative to player facing (0 = ahead)
  amount: number; // 0..1
  state: 'suspicious' | 'alert';
  distanceM: number;
}

export interface RaiderSpeechEvent {
  raiderId: number;
  speaker: string;
  text: string;
  x: number;
  y: number;
  z: number;
  distanceM: number;
  bearingDeg: number;
}

const RAIDER_LINES_PATROL = [
  'Stay sharp out by the fence line.',
  'Thought I heard gravel shifting west.',
  'Quiet out here today... too quiet.',
  'Check the barrels before dusk hits.',
  'Keep the lantern low.',
];
const RAIDER_LINES_SUSPICIOUS = [
  'Hold up... somebody move over there?',
  'Wait—I saw motion by the brush!',
  'Hey! Who is creeping on the ridge?',
];
const RAIDER_LINES_COMBAT = [
  'Contact! Pin them down!',
  'Open up! Don’t let them flank!',
  'Over there—lights out!',
  'Reloading—cover the line!',
];

export function stepRaidersAI(
  raiders: RaiderEntity[],
  player: CharacterState,
  world: HalfVoxelWorld,
  dt: number,
  playerVulnerable = true,
  armorDamageReduction = 0,
  infected: InfectedEntity[] = [],
  npcs: RaiderNpcTarget[] = [],
  damageMult = 1.0,
  detectMult = 1.0,
  extraPlayers: CharacterState[] = [],
): {
  maxDetectionMeter: number;
  shots: RaiderShotEvent[];
  detectionArcs: RaiderDetectionArc[];
  speechEvents: RaiderSpeechEvent[];
} {
  raiderAiTick = (raiderAiTick + 1) | 0;
  let maxDetectionMeter = 0;
  const shots: RaiderShotEvent[] = [];
  const detectionArcs: RaiderDetectionArc[] = [];
  const speechEvents: RaiderSpeechEvent[] = [];
  const pEyeY = player.y + player.eyeHeight;

  const allCandidatePlayers: CharacterState[] =
    extraPlayers.length > 0 ? [player, ...extraPlayers] : [player];

  for (const r of raiders) {
    if (r.hitFlashTimer > 0) r.hitFlashTimer = Math.max(0, r.hitFlashTimer - dt);
    if (r.muzzleFlashTimer > 0) r.muzzleFlashTimer = Math.max(0, r.muzzleFlashTimer - dt);
    if (r.stumbleTimer > 0) {
      r.stumbleTimer = Math.max(0, r.stumbleTimer - dt);
      if (r.stumbleTimer <= 0) r.stumbleZone = 'none';
    }
    if (r.chatterCooldown > 0) r.chatterCooldown = Math.max(0, r.chatterCooldown - dt);

    if (!r.alive) {
      if (r.koTimer < 1) r.koTimer = Math.min(1, r.koTimer + dt * 2.1);
      if (raiderLastLosPlayer.has(r.id)) {
        raiderLastLosPlayer.delete(r.id);
        raiderLastLosInfId.delete(r.id);
        raiderLastLosInfVisible.delete(r.id);
      }
      continue;
    }

    if (r.fireCooldown > 0) r.fireCooldown = Math.max(0, r.fireCooldown - dt);
    if (r.coverTimer > 0) {
      r.coverTimer = Math.max(0, r.coverTimer - dt);
      if (r.coverTimer <= 0) r.inCover = false;
    }

    let activePlayer = player;
    if (allCandidatePlayers.length > 1) {
      let bestPScore2 = Infinity;
      for (const cp of allCandidatePlayers) {
        if (!cp.bio.alive) continue;
        const cdx = cp.x - r.x;
        const cdz = cp.z - r.z;
        const invVis = 1 / Math.max(0.4, cp.stealthVisibility || 1);
        const eff2 = (cdx * cdx + cdz * cdz) * invVis * invVis;
        if (eff2 < bestPScore2) {
          bestPScore2 = eff2;
          activePlayer = cp;
        }
      }
    }

    const dxP = activePlayer.x - r.x;
    const dzP = activePlayer.z - r.z;
    const distP2 = dxP * dxP + dzP * dzP;
    const distP = Math.sqrt(distP2);
    const dyP = activePlayer.y + activePlayer.eyeHeight - (r.y + 1.52);

    // 1. Realistic Stealth Perception (<= 22m daylight FOV Cone + Close Proximity + Voxel LOS)
    let hasClearLosPlayer = false;
    if (playerVulnerable && activePlayer.bio.alive && distP2 <= 484) {
      const fwdX = Math.sin(r.yaw);
      const fwdZ = Math.cos(r.yaw);
      const cosFov = distP > 0.05 ? (dxP * fwdX + dzP * fwdZ) / distP : 1;
      const proxRadius = activePlayer.stance === 'prone' ? 2.0 : activePlayer.stance === 'crouch' ? 2.8 : 4.0;
      const inFov = cosFov >= 0.48 || distP < proxRadius || (r.state === 'combat' && cosFov >= -0.2);

      if (inFov) {
        const shouldCastPlayerLos =
          r.state === 'combat' ||
          distP <= 6 ||
          ((r.id + raiderAiTick) & 1) === 0 ||
          !raiderLastLosPlayer.has(r.id);
        if (shouldCastPlayerLos) {
          const len = Math.sqrt(dxP * dxP + dyP * dyP + dzP * dzP) || 1;
          const losHit = world.raycast(
            r.x,
            r.y + 1.52,
            r.z,
            dxP / len,
            dyP / len,
            dzP / len,
            Math.max(0.2, distP - 0.35),
            true,
          );
          hasClearLosPlayer = !losHit;
          raiderLastLosPlayer.set(r.id, hasClearLosPlayer);
        } else {
          hasClearLosPlayer = raiderLastLosPlayer.get(r.id) ?? false;
        }
      } else {
        raiderLastLosPlayer.set(r.id, false);
      }

      if (hasClearLosPlayer) {
        const distFactor = Math.max(0.15, 1 - distP / 22);
        const proxBoost = distP < proxRadius ? 2.4 : 1.0;
        const fillRate = (0.44 + distFactor * 0.92) * activePlayer.stealthVisibility * proxBoost * detectMult;
        r.detectionMeter = Math.min(1, r.detectionMeter + fillRate * dt);
        if (r.detectionMeter >= 1.0) {
          r.state = 'combat';
          r.targetX = activePlayer.x;
          r.targetZ = activePlayer.z;
          r.alertTimer = 14;
          // Squad callout alerts nearby raiders in the same camp
          for (const mate of raiders) {
            if (!mate.alive || mate.id === r.id) continue;
            const mdx = mate.x - r.x;
            const mdz = mate.z - r.z;
            if (mdx * mdx + mdz * mdz < 256) {
              mate.detectionMeter = Math.max(mate.detectionMeter, 0.55);
              mate.targetX = activePlayer.x;
              mate.targetZ = activePlayer.z;
              mate.alertTimer = Math.max(mate.alertTimer, 10);
              if (mate.state === 'patrol' || mate.state === 'suspicious') mate.state = 'investigate';
            }
          }
        } else if (r.detectionMeter >= 0.3 && r.state === 'patrol') {
          r.state = 'suspicious';
          r.targetX = activePlayer.x;
          r.targetZ = activePlayer.z;
        }
      } else {
        r.detectionMeter = Math.max(0, r.detectionMeter - 0.32 * dt);
      }
    } else if (!playerVulnerable) {
      // Creative mode: raiders completely ignore the player
      r.detectionMeter = 0;
      raiderLastLosPlayer.set(r.id, false);
    } else {
      r.detectionMeter = Math.max(0, r.detectionMeter - 0.36 * dt);
      raiderLastLosPlayer.set(r.id, false);
    }

    // Relative bearing angle for Far Cry-style directional detection arc & spatial chatter
    const angleToRaider = Math.atan2(-(r.x - player.x), -(r.z - player.z));
    let relRad = angleToRaider - player.yaw;
    while (relRad > Math.PI) relRad -= Math.PI * 2;
    while (relRad < -Math.PI) relRad += Math.PI * 2;
    const bearingDeg = (relRad * 180) / Math.PI;

    if (playerVulnerable && distP < 28 && r.detectionMeter > 0.08) {
      detectionArcs.push({
        id: `raider_${r.id}`,
        bearingDeg,
        amount: r.detectionMeter,
        state: r.state === 'combat' || r.detectionMeter >= 0.92 ? 'alert' : 'suspicious',
        distanceM: Math.round(distP),
      });
    }
    if (distP < 26 && r.chatterCooldown <= 0) {
      const bank =
        r.state === 'combat'
          ? RAIDER_LINES_COMBAT
          : r.state === 'suspicious' || r.state === 'investigate'
            ? RAIDER_LINES_SUSPICIOUS
            : RAIDER_LINES_PATROL;
      const line = bank[Math.floor((r.id * 7 + Math.random() * bank.length) % bank.length)];
      speechEvents.push({
        raiderId: r.id,
        speaker: r.name,
        text: line,
        x: r.x,
        y: r.y + 1.65,
        z: r.z,
        distanceM: distP,
        bearingDeg,
      });
      r.chatterCooldown = r.state === 'combat' ? 4.8 + Math.random() * 3.2 : 8.5 + Math.random() * 6.5;
    }

    if (distP < 28 && r.detectionMeter > maxDetectionMeter) {
      maxDetectionMeter = r.detectionMeter;
    }

    if (r.alertTimer > 0) {
      r.alertTimer = Math.max(0, r.alertTimer - dt);
      if (r.alertTimer <= 0 && !hasClearLosPlayer) {
        r.state = 'patrol';
        r.inCover = false;
      }
    }

    // 2. Scan nearby Zombies & Armed Townsfolk for Mutual Faction Combat
    let nearestInf: InfectedEntity | null = null;
    let nearestInfDist2 = 576; // 24m^2
    for (const inf of infected) {
      if (!inf.alive) continue;
      const idx = inf.x - r.x;
      const idz = inf.z - r.z;
      const d2 = idx * idx + idz * idz;
      if (d2 <= nearestInfDist2) {
        nearestInfDist2 = d2;
        nearestInf = inf;
      }
    }
    let nearestInfDist = Infinity;
    if (nearestInf) {
      const candDist = Math.sqrt(nearestInfDist2);
      const cachedInfId = raiderLastLosInfId.get(r.id);
      const shouldCastInfLos =
        cachedInfId !== nearestInf.id ||
        candDist < 9.5 ||
        ((r.id + raiderAiTick) & 3) === 0;
      let infVisible: boolean;
      if (shouldCastInfLos) {
        const eyeY = r.y + 1.48;
        const tx = nearestInf.x - r.x;
        const ty = nearestInf.y + (nearestInf.archetype === 'crawler' ? 0.35 : 1.2) - eyeY;
        const tz = nearestInf.z - r.z;
        const len = Math.sqrt(tx * tx + ty * ty + tz * tz) || 1;
        const blk = world.raycast(r.x, eyeY, r.z, tx / len, ty / len, tz / len, Math.max(0.2, candDist - 0.35), true);
        infVisible = !blk;
        raiderLastLosInfId.set(r.id, nearestInf.id);
        raiderLastLosInfVisible.set(r.id, infVisible);
      } else {
        infVisible = raiderLastLosInfVisible.get(r.id) ?? false;
      }
      if (infVisible) {
        nearestInfDist = candDist;
      } else {
        nearestInf = null;
      }
    } else {
      raiderLastLosInfId.delete(r.id);
      raiderLastLosInfVisible.delete(r.id);
    }

    let nearestNpc: RaiderNpcTarget | null = null;
    let nearestNpcDist2 = 576; // 24m^2
    for (const npc of npcs) {
      const ndx = npc.x - r.x;
      const ndz = npc.z - r.z;
      const d2 = ndx * ndx + ndz * ndz;
      if (d2 <= nearestNpcDist2) {
        nearestNpcDist2 = d2;
        nearestNpc = npc;
      }
    }
    const nearestNpcDist = nearestNpc ? Math.sqrt(nearestNpcDist2) : Infinity;

    // Target priority: zombie pushing close (< 9m) OR spotted player OR visible zombie/NPC
    let aimTargetKind: 'none' | 'player' | 'infected' | 'npc' = 'none';
    let aimX = r.targetX;
    let aimY = r.y + 1.25;
    let aimZ = r.targetZ;
    let aimDist = 999;

    if (nearestInf && (nearestInfDist < 9.5 || !hasClearLosPlayer || r.state !== 'combat')) {
      aimTargetKind = 'infected';
      aimX = nearestInf.x;
      aimY = nearestInf.y + (nearestInf.archetype === 'crawler' ? 0.35 : 1.18);
      aimZ = nearestInf.z;
      aimDist = nearestInfDist;
      r.state = 'combat';
      r.alertTimer = Math.max(r.alertTimer, 10);
    } else if (r.state === 'combat' && hasClearLosPlayer && playerVulnerable && activePlayer.bio.alive) {
      aimTargetKind = 'player';
      aimX = activePlayer.x;
      aimY = activePlayer.y + (activePlayer.stance === 'prone' ? 0.35 : activePlayer.stance === 'crouch' ? 0.92 : 1.22);
      aimZ = activePlayer.z;
      aimDist = distP;
    } else if (nearestNpc && nearestNpcDist < 22) {
      aimTargetKind = 'npc';
      aimX = nearestNpc.x;
      aimY = nearestNpc.y + 1.25;
      aimZ = nearestNpc.z;
      aimDist = nearestNpcDist;
      r.state = 'combat';
      r.alertTimer = Math.max(r.alertTimer, 10);
    }

    // 3. Realistic Aim Lag + Spread Cone Firing (Zero Aimbot!) + Cover Peek Cadence
    if (aimTargetKind !== 'none') {
      const targetYaw = Math.atan2(aimX - r.x, aimZ - r.z);
      let dy = targetYaw - r.yaw;
      while (dy > Math.PI) dy -= Math.PI * 2;
      while (dy < -Math.PI) dy += Math.PI * 2;
      // Slew smoothly at ~4.6 rad/s so player flanking isn't tracked instantaneously
      r.yaw += dy * Math.min(1, dt * 4.6);
      const eyeY = r.y + 1.45;
      const tdx = aimX - r.x;
      const tdy = aimY - eyeY;
      const tdz = aimZ - r.z;
      const tLen = Math.hypot(tdx, tdy, tdz) || 1;
      const targetPitch = Math.asin(Math.max(-0.85, Math.min(0.85, tdy / tLen)));
      r.pitch = (r.pitch ?? 0) + (targetPitch - (r.pitch ?? 0)) * Math.min(1, dt * 6.0);

      if (!r.inCover && r.stumbleTimer <= 0 && r.fireCooldown <= 0 && aimDist < 20 && Math.abs(dy) < 0.38) {
        r.muzzleFlashTimer = 0.08;
        if (r.burstLeft <= 0) r.burstLeft = 3;
        r.burstLeft -= 1;

        if (r.burstLeft === 0) {
          // Duck into brief tactical cover/re-aim pause after 3-round burst
          r.inCover = true;
          r.coverTimer = 1.45 + Math.random() * 0.85;
          r.fireCooldown = r.coverTimer;
        } else {
          r.fireCooldown = 0.24 + Math.random() * 0.12;
        }

        // Physical ballistic cone spread (no guaranteed hitscan!)
        const eyeY = r.y + 1.45;
        const tdx = aimX - r.x;
        const tdy = aimY - eyeY;
        const tdz = aimZ - r.z;
        const tLen = Math.hypot(tdx, tdy, tdz) || 1;
        const spreadAngle = (0.085 + (aimDist / 28) * 0.055) * (activePlayer.stance === 'crouch' && aimTargetKind === 'player' ? 1.25 : 1.0);
        const yawErr = (Math.random() - 0.5) * 2 * spreadAngle;
        const pitchErr = (Math.random() - 0.5) * 1.4 * spreadAngle;

        const baseAng = r.yaw + yawErr;
        const flatCos = Math.cos(Math.asin(Math.max(-0.9, Math.min(0.9, tdy / tLen))) + pitchErr);
        const rayX = Math.sin(baseAng) * flatCos;
        const rayY = Math.max(-0.85, Math.min(0.85, tdy / tLen + pitchErr));
        const rayZ = Math.cos(baseAng) * flatCos;
        const rNorm = Math.hypot(rayX, rayY, rayZ) || 1;
        const dirX = rayX / rNorm;
        const dirY = rayY / rNorm;
        const dirZ = rayZ / rNorm;

        // Voxel occlusion check against walls/cover/trees
        const voxStop = world.raycast(r.x, eyeY, r.z, dirX, dirY, dirZ, aimDist + 4, true);
        const maxFlight = voxStop ? voxStop.distanceM : aimDist + 4;

        let endX = r.x + dirX * maxFlight;
        let endY = eyeY + dirY * maxFlight;
        let endZ = r.z + dirZ * maxFlight;
        let hitPlayer = false;
        let dmg = 0;
        let hitZone: HitZoneId | undefined;
        let hitInfectedId: number | undefined;
        let killedInfectedId: number | undefined;

        // Evaluate closest perpendicular miss distance along ray vs target capsule
        if (aimTargetKind === 'player' && maxFlight >= aimDist - 0.25) {
          const cx = r.x + dirX * aimDist;
          const cy = eyeY + dirY * aimDist;
          const cz = r.z + dirZ * aimDist;
          const horizErr = Math.hypot(cx - player.x, cz - player.z);
          const capRadius = player.stance === 'prone' ? 0.34 : 0.32;
          if (horizErr <= capRadius && cy >= player.y && cy <= player.y + player.eyeHeight + 0.22) {
            hitPlayer = true;
            endX = cx;
            endY = cy;
            endZ = cz;
            const zones: HitZoneId[] = ['thorax', 'abdomen', 'leftArm', 'rightArm', 'leftLeg', 'rightLeg'];
            hitZone = zones[Math.floor(Math.random() * zones.length)];
            dmg = Math.max(3, Math.round(13 * damageMult * (1 - Math.min(0.68, armorDamageReduction))));
            applyPlayerTrauma(player, hitZone, dmg, 0.2, 0);
          }
        } else if (aimTargetKind === 'infected' && nearestInf && maxFlight >= nearestInfDist - 0.25) {
          const cx = r.x + dirX * nearestInfDist;
          const cy = eyeY + dirY * nearestInfDist;
          const cz = r.z + dirZ * nearestInfDist;
          if (Math.hypot(cx - nearestInf.x, cz - nearestInf.z) <= 0.45 && cy >= nearestInf.y && cy <= nearestInf.y + 1.8) {
            const zRes = applyInfectedBallisticHit(nearestInf, cy - nearestInf.y > 1.35 ? 'head' : 'torso', 1450, 2, dirX, dirZ);
            hitInfectedId = nearestInf.id;
            dmg = Math.round(zRes.damageDealt);
            if (zRes.killed) killedInfectedId = nearestInf.id;
            endX = cx;
            endY = cy;
            endZ = cz;
          }
        }

        shots.push({
          fromX: r.x,
          fromY: eyeY,
          fromZ: r.z,
          toX: endX,
          toY: endY,
          toZ: endZ,
          hitPlayer,
          hitInfectedId,
          killedInfectedId,
          damage: dmg,
          zone: hitZone,
          raiderName: r.name,
        });
      }
    }

    // 4. Movement: Backpedal Kiting vs Pushing Zombies, Cover Peek Strafe, Investigate & Patrol
    let moveSpeed = 1.2;
    if (nearestInf && nearestInfDist < 8.0) {
      // Push back / kite away from charging zombie!
      const awayYaw = Math.atan2(r.x - nearestInf.x, r.z - nearestInf.z);
      r.targetX = r.x + Math.sin(awayYaw) * 5.0;
      r.targetZ = r.z + Math.cos(awayYaw) * 5.0;
      r.inCover = false;
      moveSpeed = 2.45;
    } else if (r.state === 'patrol') {
      r.patrolTimer -= dt;
      if (r.patrolTimer <= 0) {
        r.patrolTimer = 3.5 + Math.random() * 4.5;
        const ang = Math.random() * Math.PI * 2;
        const rad = 2.5 + Math.random() * 6.5;
        r.targetX = r.homeX + Math.cos(ang) * rad;
        r.targetZ = r.homeZ + Math.sin(ang) * rad;
      }
      moveSpeed = 1.15;
    } else if (r.state === 'suspicious') {
      moveSpeed = 0.4;
      const lookYaw = Math.atan2(r.targetX - r.x, r.targetZ - r.z);
      let dy = lookYaw - r.yaw;
      while (dy > Math.PI) dy -= Math.PI * 2;
      while (dy < -Math.PI) dy += Math.PI * 2;
      r.yaw += dy * Math.min(1, dt * 4.5);
    } else if (r.state === 'investigate') {
      moveSpeed = 2.1;
    } else if (r.state === 'combat') {
      if (r.inCover) {
        moveSpeed = 0.35; // Hold crouch cover behind barrel/fence
      } else if (aimTargetKind !== 'none' && aimDist < 20 && aimDist > 7.5) {
        // Lateral strafe between bursts
        const perpX = Math.cos(r.yaw) * r.strafeDir;
        const perpZ = -Math.sin(r.yaw) * r.strafeDir;
        r.targetX = r.x + perpX * 3.2;
        r.targetZ = r.z + perpZ * 3.2;
        if (Math.random() < dt * 0.45) r.strafeDir *= -1;
        moveSpeed = 1.75;
      } else if (aimTargetKind !== 'none' && aimDist <= 7.5) {
        // Backpedal slightly if target gets too close
        const backAng = Math.atan2(r.x - aimX, r.z - aimZ);
        r.targetX = r.x + Math.sin(backAng) * 4;
        r.targetZ = r.z + Math.cos(backAng) * 4;
        moveSpeed = 1.95;
      } else {
        moveSpeed = 2.35;
      }
    }

    if (!playerVulnerable && aimTargetKind === 'none' && r.state !== 'patrol') {
      r.state = 'patrol';
      r.inCover = false;
      r.alertTimer = 0;
    }

    const tx = r.targetX - r.x;
    const tz = r.targetZ - r.z;
    const tDist = Math.hypot(tx, tz);
    if (tDist > 0.7 && moveSpeed > 0.45) {
      const trapState = sharedRaiderTrappedRegister.get(r.id);
      if (trapState?.trapped && trapState.relaxTimerSec > 0) {
        sharedRaiderTrappedRegister.update(r.id, r.x, r.z, false, false, dt, 2.7);
        r.vx = 0;
        r.vz = 0;
        continue;
      }
      const effSpeed = trapState?.trapped ? Math.min(moveSpeed, 0.78) : moveSpeed;
      const baseAng = trapState?.trapped ? trapState.paceAngleRad : Math.atan2(tx, tz);
      const steerAngles = [0, 0.55, -0.55, 1.15, -1.15, 1.7, -1.7];
      let moved = false;
      for (const off of steerAngles) {
        const ang = baseAng + off;
        const nx = r.x + Math.sin(ang) * effSpeed * dt;
        const nz = r.z + Math.cos(ang) * effSpeed * dt;
        world.ensureColumn(Math.floor(nx / 8), Math.floor(nz / 8));
        let floorY = world.getSupportFloorY(nx, r.y + 0.06, nz, 0.28, 1.08);
        const waterY = world.getWaterSurfaceY(nx, r.y + 0.4, nz);
        const inWater = waterY > 0;
        if (inWater) {
          const swimFloor = waterY - 1.0;
          if (swimFloor > floorY) floorY = swimFloor;
        }
        const climb = floorY - r.y;
        const drop = r.y - floorY;
        if (climb <= 1.08 && (drop <= 3.6 || inWater) && !world.collidesBox(nx, Math.max(r.y, floorY) + 0.03, nz, 0.28, 1.72)) {
          r.x = nx;
          r.z = nz;
          if (inWater) {
            r.y += (floorY - r.y) * Math.min(1, dt * 7.5);
            r.vy = 0;
          } else if (floorY - r.y > 0.54 && (r.vy ?? 0) <= 0.1) {
            r.vy = 6.2;
            r.y = Math.min(floorY, r.y + r.vy * dt);
          } else if (floorY > r.y + 0.02) {
            r.y += (floorY - r.y) * Math.min(1, dt * 13);
            r.vy = 0;
          } else if (r.y > floorY + 0.06) {
            r.vy = Math.max(-14, (r.vy ?? 0) - 18.0 * dt);
            r.y = Math.max(floorY, r.y + r.vy * dt);
            if (r.y <= floorY + 0.02) r.vy = 0;
          } else {
            r.y = floorY;
            r.vy = 0;
          }
          r.vx = Math.sin(ang) * effSpeed;
          r.vz = Math.cos(ang) * effSpeed;
          if (r.state !== 'combat') {
            let dy = ang - r.yaw;
            while (dy > Math.PI) dy -= Math.PI * 2;
            while (dy < -Math.PI) dy += Math.PI * 2;
            r.yaw += dy * Math.min(1, dt * 5.8);
          }
          r.stridePhase += effSpeed * dt * 2.4;
          moved = true;
          break;
        }
      }
      const trRes = sharedRaiderTrappedRegister.update(r.id, r.x, r.z, true, moved, dt, 2.7);
      if (!moved || (trRes.trapped && trRes.relax)) {
        r.vx = 0;
        r.vz = 0;
        r.strafeDir *= -1;
        if (!trRes.trapped && r.state === 'patrol') r.patrolTimer = 0.2;
      }
    } else {
      sharedRaiderTrappedRegister.update(r.id, r.x, r.z, false, false, dt, 2.7);
      r.vx = 0;
      r.vz = 0;
      const floorY = world.getSupportFloorY(r.x, r.y + 0.06, r.z, 0.28, 0.54);
      if (r.y > floorY + 0.05) {
        r.vy = Math.max(-14, (r.vy ?? 0) - 18.0 * dt);
        r.y = Math.max(floorY, r.y + r.vy * dt);
      }
    }
  }

  return { maxDetectionMeter, shots, detectionArcs, speechEvents };
}