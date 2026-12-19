/**
 * Reusable AI Trapped / Stuck State Register
 *
 * Tracks net displacement and blocked movement ticks per entity ID.
 * When an entity (NPC, Raider, or Infected) is boxed in or cannot make progress
 * toward its goal for ~1.8s, it marks itself `trapped` so it stops hammering into
 * walls — instead calmly pacing open reachable tiles and occasionally resting,
 * while re-checking periodically so opening a door or breaking a wall frees it.
 */

export interface AiTrappedEntry {
  anchorX: number;
  anchorZ: number;
  stuckTimeSec: number;
  trapped: boolean;
  relaxTimerSec: number;
  paceTimerSec: number;
  paceAngleRad: number;
  recheckTimerSec: number;
}

function toNumericId(id: number | string): number {
  if (typeof id === 'number') return id;
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) % 100003;
}

export class AiTrappedRegister {
  private readonly entries = new Map<number | string, AiTrappedEntry>();

  get(id: number | string): AiTrappedEntry | undefined {
    return this.entries.get(id);
  }

  isTrapped(id: number | string): boolean {
    return this.entries.get(id)?.trapped === true;
  }

  clear(id: number | string): void {
    this.entries.delete(id);
  }

  resetAll(): void {
    this.entries.clear();
  }

  /**
   * Call once per AI tick while the entity is attempting to move.
   * Returns `{ trapped, relax, paceAngleRad }` indicating whether it should
   * rest calmly or pace gently along `paceAngleRad` instead of pressing into a wall.
   */
  update(
    id: number | string,
    x: number,
    z: number,
    attemptedMove: boolean,
    movedThisTick: boolean,
    dt: number,
    rngSeed = 0,
  ): { trapped: boolean; relax: boolean; paceAngleRad: number } {
    const numId = toNumericId(id);
    let e = this.entries.get(id);
    if (!e) {
      e = {
        anchorX: x,
        anchorZ: z,
        stuckTimeSec: 0,
        trapped: false,
        relaxTimerSec: 0,
        paceTimerSec: 0,
        paceAngleRad: ((numId * 1.618 + rngSeed) % (Math.PI * 2)),
        recheckTimerSec: 0,
      };
      this.entries.set(id, e);
    }

    const netMoved = Math.hypot(x - e.anchorX, z - e.anchorZ);

    if (e.trapped) {
      // Allow calm pacing + occasional resting while re-evaluating escape routes periodically
      e.recheckTimerSec -= dt;
      if (netMoved > 1.35 || e.recheckTimerSec <= 0) {
        e.anchorX = x;
        e.anchorZ = z;
        e.stuckTimeSec = 0;
        if (netMoved > 1.35) {
          e.trapped = false;
          e.relaxTimerSec = 0;
          return { trapped: false, relax: false, paceAngleRad: e.paceAngleRad };
        }
        e.recheckTimerSec = 6.5;
      }

      if (e.relaxTimerSec > 0) {
        e.relaxTimerSec -= dt;
        return { trapped: true, relax: true, paceAngleRad: e.paceAngleRad };
      }

      e.paceTimerSec -= dt;
      if (e.paceTimerSec <= 0 || !movedThisTick) {
        const hash = Math.abs(Math.sin(numId * 12.9898 + e.recheckTimerSec * 78.233 + rngSeed));
        if (hash > 0.72) {
          e.relaxTimerSec = 1.6 + (hash - 0.72) * 8.0;
          e.paceTimerSec = 0.5;
          return { trapped: true, relax: true, paceAngleRad: e.paceAngleRad };
        }
        e.paceAngleRad += 1.4 + hash * 2.2;
        e.paceTimerSec = 1.5 + hash * 2.1;
      }
      return { trapped: true, relax: false, paceAngleRad: e.paceAngleRad };
    }

    if (!attemptedMove) {
      e.anchorX = x;
      e.anchorZ = z;
      e.stuckTimeSec = Math.max(0, e.stuckTimeSec - dt * 0.8);
      return { trapped: false, relax: false, paceAngleRad: e.paceAngleRad };
    }

    if (netMoved > 0.42 && movedThisTick) {
      e.anchorX = x;
      e.anchorZ = z;
      e.stuckTimeSec = Math.max(0, e.stuckTimeSec - dt * 1.5);
      return { trapped: false, relax: false, paceAngleRad: e.paceAngleRad };
    }

    e.stuckTimeSec += dt * (movedThisTick ? 0.55 : 1.15);
    if (e.stuckTimeSec >= 1.85) {
      e.trapped = true;
      e.recheckTimerSec = 6.0;
      e.relaxTimerSec = 1.1;
      e.paceTimerSec = 1.6;
      e.paceAngleRad = (e.paceAngleRad + Math.PI * 0.75) % (Math.PI * 2);
      return { trapped: true, relax: true, paceAngleRad: e.paceAngleRad };
    }

    return { trapped: false, relax: false, paceAngleRad: e.paceAngleRad };
  }

  /** Helper: counts walkable cardinal neighbors around (x, y, z) to detect boxed-in rooms/corners. */
  static countWalkableExits(
    x: number,
    y: number,
    z: number,
    isWalkable: (tx: number, tz: number) => boolean,
    stepDist = 0.85,
  ): number {
    let open = 0;
    if (isWalkable(x + stepDist, z)) open++;
    if (isWalkable(x - stepDist, z)) open++;
    if (isWalkable(x, z + stepDist)) open++;
    if (isWalkable(x, z - stepDist)) open++;
    return open;
  }
}

export const sharedNpcTrappedRegister = new AiTrappedRegister();
export const sharedRaiderTrappedRegister = new AiTrappedRegister();
export const sharedInfectedTrappedRegister = new AiTrappedRegister();
