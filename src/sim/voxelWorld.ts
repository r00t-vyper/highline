/**
 * Infinite Unlimited Half-Scale (0.5m³) Palette-Compressed Streaming Voxel World
 *
 * - Volume per voxel = 0.5 × 0.5 × 0.5 = 0.125 m³ (8x volumetric density of 1m voxel games).
 * - Subchunks are 16³ voxels (8m × 8m × 8m) stored in a sparse infinite Map keyed by "cx,cy,cz"
 *   supporting unlimited negative and positive X/Z coordinates (-∞ to +∞) and 64 half-voxels (32m) tall.
 * - Homogeneous subchunks allocate 0 bytes for voxel arrays; sidecar channels allocate lazily.
 * - Full 3D voxel mesh collision queries (`checkBoxCollision`, `getLocalFloorHeight`) give player
 *   and all NPCs/AI complete physical world awareness.
 */

import { BLOCK_IDS, getBlockTrait } from './catalog';

export const VOXEL_SIZE = 0.5; // meters per voxel edge
export const SUBCHUNK_SIZE = 16; // 16×16×16 half-voxels = 8m³ per subchunk
export const SUBCHUNK_VOL = SUBCHUNK_SIZE * SUBCHUNK_SIZE * SUBCHUNK_SIZE;

// Vertical height limit (64 half-voxels = 32m vertical relief); X and Z are 100% UNLIMITED!
export const WORLD_VY = 64;
export const CHUNKS_Y = WORLD_VY / SUBCHUNK_SIZE; // 4 vertical subchunks

// Legacy nominal span constants retained for tests / diagnostics
export const WORLD_VX = 256;
export const WORLD_VZ = 256;

export function div16(v: number): number {
  return Math.floor(v / 16);
}

export function mod16(v: number): number {
  return ((v % 16) + 16) % 16;
}

export function chunkKey(cx: number, cy: number, cz: number): string {
  return `${cx},${cy},${cz}`;
}

export function colKey(cx: number, cz: number): string {
  return `${cx},${cz}`;
}

// Packed EnvField bit layout (uint32):
export const DEFAULT_TEMP_K = 282;

export function packEnvField(
  tempK: number,
  moisture01: number,
  char01: number,
  smoke01: number,
  rad01: number,
): number {
  const t = Math.max(0, Math.min(1023, Math.round(tempK - 200)));
  const m = Math.max(0, Math.min(63, Math.round(moisture01 * 63)));
  const c = Math.max(0, Math.min(63, Math.round(char01 * 63)));
  const s = Math.max(0, Math.min(31, Math.round(smoke01 * 31)));
  const r = Math.max(0, Math.min(31, Math.round(rad01 * 31)));
  return (t | (m << 10) | (c << 16) | (s << 22) | (r << 27)) >>> 0;
}

export function unpackEnvField(packed: number): {
  tempK: number;
  moisture: number;
  char: number;
  smoke: number;
  radiation: number;
} {
  return {
    tempK: (packed & 0x3ff) + 200,
    moisture: ((packed >>> 10) & 0x3f) / 63,
    char: ((packed >>> 16) & 0x3f) / 63,
    smoke: ((packed >>> 22) & 0x1f) / 31,
    radiation: ((packed >>> 27) & 0x1f) / 31,
  };
}

export const DEFAULT_ENV_PACKED = packEnvField(DEFAULT_TEMP_K, 0.05, 0, 0, 0);

/**
 * Palette-Compressed 16³ Voxel Subchunk
 */
export class VoxelSubchunk {
  readonly cx: number;
  readonly cy: number;
  readonly cz: number;
  readonly key: string;

  uniformBlockId: number = BLOCK_IDS.AIR;
  palette: number[] = [];
  localIndices: Uint8Array | Uint16Array | null = null;

  integrity: Uint8Array | null = null;
  envField: Uint32Array | null = null;
  waterLevel: Uint8Array | null = null; // 0=empty, 1..6=flowing water, 7=source

  dirty = true;

  constructor(cx: number, cy: number, cz: number) {
    this.cx = cx;
    this.cy = cy;
    this.cz = cz;
    this.key = chunkKey(cx, cy, cz);
  }

  private localIdx(lx: number, ly: number, lz: number): number {
    return (ly << 8) | (lz << 4) | lx;
  }

  isHomogeneous(): boolean {
    return this.localIndices === null;
  }

  getByteUsage(): number {
    let bytes = 32;
    if (this.localIndices) {
      bytes += this.localIndices.byteLength + this.palette.length * 2;
    }
    if (this.integrity) bytes += this.integrity.byteLength;
    if (this.envField) bytes += this.envField.byteLength;
    if (this.waterLevel) bytes += this.waterLevel.byteLength;
    return bytes;
  }

  getBlock(lx: number, ly: number, lz: number): number {
    if (this.localIndices === null) return this.uniformBlockId;
    return this.palette[this.localIndices[this.localIdx(lx, ly, lz)]] ?? BLOCK_IDS.AIR;
  }

  setBlock(lx: number, ly: number, lz: number, blockId: number): boolean {
    if (this.localIndices === null) {
      if (blockId === this.uniformBlockId) return false;
      this.palette = [this.uniformBlockId, blockId];
      this.localIndices = new Uint8Array(SUBCHUNK_VOL);
      this.localIndices[this.localIdx(lx, ly, lz)] = 1;
      this.uniformBlockId = -1;
      this.dirty = true;
      return true;
    }

    const idx = this.localIdx(lx, ly, lz);
    const curId = this.palette[this.localIndices[idx]];
    if (curId === blockId) return false;

    let palIdx = this.palette.indexOf(blockId);
    if (palIdx === -1) {
      palIdx = this.palette.length;
      this.palette.push(blockId);
      if (palIdx > 255 && this.localIndices instanceof Uint8Array) {
        const promoted = new Uint16Array(SUBCHUNK_VOL);
        promoted.set(this.localIndices);
        this.localIndices = promoted;
      }
    }
    this.localIndices[idx] = palIdx;
    if (this.integrity) {
      this.integrity[idx] = 255;
    }
    this.dirty = true;
    return true;
  }

  getIntegrity(lx: number, ly: number, lz: number): number {
    if (!this.integrity) return 1.0;
    return this.integrity[this.localIdx(lx, ly, lz)] / 255;
  }

  setIntegrity(lx: number, ly: number, lz: number, ratio01: number): void {
    if (!this.integrity) {
      if (ratio01 >= 0.999) return;
      this.integrity = new Uint8Array(SUBCHUNK_VOL);
      this.integrity.fill(255);
    }
    this.integrity[this.localIdx(lx, ly, lz)] = Math.max(0, Math.min(255, Math.round(ratio01 * 255)));
    this.dirty = true;
  }

  getEnvPacked(lx: number, ly: number, lz: number): number {
    if (!this.envField) return DEFAULT_ENV_PACKED;
    return this.envField[this.localIdx(lx, ly, lz)];
  }

  setEnvPacked(lx: number, ly: number, lz: number, packed: number): void {
    if (!this.envField) {
      if (packed === DEFAULT_ENV_PACKED) return;
      this.envField = new Uint32Array(SUBCHUNK_VOL);
      this.envField.fill(DEFAULT_ENV_PACKED);
    }
    const idx = this.localIdx(lx, ly, lz);
    if (this.envField[idx] !== packed) {
      this.envField[idx] = packed;
      this.dirty = true;
    }
  }

  getWaterLevel(lx: number, ly: number, lz: number): number {
    if (!this.waterLevel) {
      return this.getBlock(lx, ly, lz) === BLOCK_IDS.SNOWMELT_WATER ? 7 : 0;
    }
    return this.waterLevel[this.localIdx(lx, ly, lz)];
  }

  setWaterLevel(lx: number, ly: number, lz: number, level: number): void {
    const clamped = Math.max(0, Math.min(7, level));
    if (!this.waterLevel) {
      if (clamped === 0) return;
      this.waterLevel = new Uint8Array(SUBCHUNK_VOL);
      if (this.localIndices !== null) {
        for (let i = 0; i < SUBCHUNK_VOL; i++) {
          if (this.palette[this.localIndices[i]] === BLOCK_IDS.SNOWMELT_WATER) {
            this.waterLevel[i] = 7;
          }
        }
      } else if (this.uniformBlockId === BLOCK_IDS.SNOWMELT_WATER) {
        this.waterLevel.fill(7);
      }
    }
    const idx = this.localIdx(lx, ly, lz);
    if (this.waterLevel[idx] !== clamped) {
      this.waterLevel[idx] = clamped;
      this.dirty = true;
    }
  }
}

export interface VoxelRaycastHit {
  vx: number;
  vy: number;
  vz: number;
  nx: number;
  ny: number;
  nz: number;
  blockId: number;
  distanceM: number;
  hitX: number;
  hitY: number;
  hitZ: number;
}

export class HalfVoxelWorld {
  readonly sizeY = WORLD_VY;
  // Sparse infinite subchunk store: "cx,cy,cz" -> VoxelSubchunk
  readonly chunkMap = new Map<string, VoxelSubchunk>();
  readonly dirtyKeys = new Set<string>();
  // Tracks which 8m×8m columns (cx, cz) have been procedurally generated & which have player edits
  readonly generatedColumns = new Set<string>();
  readonly modifiedColumns = new Set<string>();

  // Tracked special emitters & dynamic queues
  readonly blockFacings = new Map<string, 0 | 1 | 2 | 3>(); // 0=N(-Z), 1=S(+Z), 2=E(+X), 3=W(-X)
  readonly campfireVoxels: Array<{ vx: number; vy: number; vz: number }> = [];
  readonly radiationSources: Array<{ vx: number; vy: number; vz: number; msvH: number }> = [];
  readonly waterFlowQueue: Array<{ vx: number; vy: number; vz: number }> = [];
  readonly leafDecayQueue: Array<{ vx: number; vy: number; vz: number; timer: number }> = [];
  readonly berryRegrowQueue: Array<{ vx: number; vy: number; vz: number; timer: number }> = [];

  // Optional procedural column generator bound by worldGen.ts for infinite on-demand streaming!
  columnGenerator: ((cx: number, cz: number) => void) | null = null;

  setBlockFacing(vx: number, vy: number, vz: number, facing: 0 | 1 | 2 | 3): void {
    this.blockFacings.set(`${vx},${vy},${vz}`, facing);
  }

  getBlockFacing(vx: number, vy: number, vz: number): 0 | 1 | 2 | 3 | undefined {
    return this.blockFacings.get(`${vx},${vy},${vz}`);
  }

  inBounds(_vx: number, vy: number, _vz: number): boolean {
    return vy >= 0 && vy < this.sizeY;
  }

  getSubchunk(cx: number, cy: number, cz: number): VoxelSubchunk | undefined {
    if (cy < 0 || cy >= CHUNKS_Y) return undefined;
    return this.chunkMap.get(chunkKey(cx, cy, cz));
  }

  getOrCreateSubchunk(cx: number, cy: number, cz: number): VoxelSubchunk {
    const k = chunkKey(cx, cy, cz);
    let sc = this.chunkMap.get(k);
    if (!sc) {
      sc = new VoxelSubchunk(cx, cy, cz);
      this.chunkMap.set(k, sc);
    }
    return sc;
  }

  isColumnGenerated(cx: number, cz: number): boolean {
    return this.generatedColumns.has(colKey(cx, cz));
  }

  /**
   * Ensures the 8m×8m column (cx, cz) is generated (used on-demand by terrain streaming & physics).
   */
  ensureColumn(cx: number, cz: number): boolean {
    const ck = colKey(cx, cz);
    if (this.generatedColumns.has(ck)) return false;
    this.generatedColumns.add(ck);
    if (this.columnGenerator) {
      this.columnGenerator(cx, cz);
      for (let cy = 0; cy < CHUNKS_Y; cy++) {
        this.markDirty(cx, cy, cz);
        // Mark border neighbors dirty so face culling seams update cleanly
        this.markDirtyIfLoaded(cx - 1, cy, cz);
        this.markDirtyIfLoaded(cx + 1, cy, cz);
        this.markDirtyIfLoaded(cx, cy, cz - 1);
        this.markDirtyIfLoaded(cx, cy, cz + 1);
      }
    }
    return true;
  }

  /**
   * Unloads unmodified columns beyond `unloadRadiusChunks` from (centerCx, centerCz),
   * returning the subchunk keys removed so the renderer can free their GPU buffers.
   */
  evictDistantColumns(centerCx: number, centerCz: number, unloadRadiusChunks: number): string[] {
    const removedKeys: string[] = [];
    const maxDistSq = unloadRadiusChunks * unloadRadiusChunks;
    for (const ck of Array.from(this.generatedColumns)) {
      if (this.modifiedColumns.has(ck)) continue;
      const comma = ck.indexOf(',');
      const cx = parseInt(ck.slice(0, comma), 10);
      const cz = parseInt(ck.slice(comma + 1), 10);
      const dx = cx - centerCx;
      const dz = cz - centerCz;
      if (dx * dx + dz * dz > maxDistSq) {
        this.generatedColumns.delete(ck);
        for (let cy = 0; cy < CHUNKS_Y; cy++) {
          const k = chunkKey(cx, cy, cz);
          if (this.chunkMap.delete(k)) {
            removedKeys.push(k);
          }
          this.dirtyKeys.delete(k);
        }
      }
    }
    return removedKeys;
  }

  getBlock(vx: number, vy: number, vz: number): number {
    if (vy < 0 || vy >= this.sizeY) return BLOCK_IDS.AIR;
    const sc = this.chunkMap.get(chunkKey(div16(vx), div16(vy), div16(vz)));
    if (!sc) return BLOCK_IDS.AIR;
    return sc.getBlock(mod16(vx), mod16(vy), mod16(vz));
  }

  isSolid(vx: number, vy: number, vz: number): boolean {
    const id = this.getBlock(vx, vy, vz);
    if (id === BLOCK_IDS.AIR) return false;
    const tr = getBlockTrait(id);
    return tr ? tr.isSolid : true;
  }

  setBlock(vx: number, vy: number, vz: number, blockId: number, markNeighbors = true): boolean {
    if (vy < 0 || vy >= this.sizeY) return false;
    const cx = div16(vx);
    const cy = div16(vy);
    const cz = div16(vz);
    const lx = mod16(vx);
    const ly = mod16(vy);
    const lz = mod16(vz);

    const sc = this.getOrCreateSubchunk(cx, cy, cz);
    const changed = sc.setBlock(lx, ly, lz, blockId);
    if (!changed) return false;

    this.blockFacings.delete(`${vx},${vy},${vz}`);

    if (markNeighbors) {
      this.modifiedColumns.add(colKey(cx, cz));
      this.dirtyKeys.add(sc.key);
      if (lx === 0) this.markDirtyIfLoaded(cx - 1, cy, cz);
      if (lx === 15) this.markDirtyIfLoaded(cx + 1, cy, cz);
      if (ly === 0 && cy > 0) this.markDirtyIfLoaded(cx, cy - 1, cz);
      if (ly === 15 && cy < CHUNKS_Y - 1) this.markDirtyIfLoaded(cx, cy + 1, cz);
      if (lz === 0) this.markDirtyIfLoaded(cx, cy, cz - 1);
      if (lz === 15) this.markDirtyIfLoaded(cx, cy, cz + 1);
    }

    if (
      blockId === BLOCK_IDS.CAMPFIRE_HEARTH ||
      blockId === BLOCK_IDS.SMITHING_FORGE ||
      blockId === BLOCK_IDS.TORCH_POST
    ) {
      if (!this.campfireVoxels.some((c) => c.vx === vx && c.vy === vy && c.vz === vz)) {
        this.campfireVoxels.push({ vx, vy, vz });
      }
    } else {
      const idx = this.campfireVoxels.findIndex((c) => c.vx === vx && c.vy === vy && c.vz === vz);
      if (idx >= 0) this.campfireVoxels.splice(idx, 1);

      if (
        blockId === BLOCK_IDS.ROLL_FRONT_URANIUM_ORE ||
        blockId === BLOCK_IDS.URANIUM_WASTE_DRUM ||
        blockId === BLOCK_IDS.NUCLEAR_SLUDGE
      ) {
        const msvH = blockId === BLOCK_IDS.URANIUM_WASTE_DRUM ? 22.0 : blockId === BLOCK_IDS.NUCLEAR_SLUDGE ? 16.0 : 14.5;
        if (!this.radiationSources.some((r) => r.vx === vx && r.vy === vy && r.vz === vz)) {
          this.radiationSources.push({ vx, vy, vz, msvH });
        }
      } else if (blockId === BLOCK_IDS.SNOWMELT_WATER) {
        sc.setWaterLevel(lx, ly, lz, 7);
        if (markNeighbors) this.waterFlowQueue.push({ vx, vy, vz });
      } else {
        if (sc.waterLevel) sc.setWaterLevel(lx, ly, lz, 0);
        if (markNeighbors && blockId === BLOCK_IDS.AIR) {
          const nDirs: Array<[number, number, number]> = [
            [1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, 0, 1], [0, 0, -1],
          ];
          for (const [dx, dy, dz] of nDirs) {
            if (this.getBlock(vx + dx, vy + dy, vz + dz) === BLOCK_IDS.SNOWMELT_WATER) {
              this.waterFlowQueue.push({ vx: vx + dx, vy: vy + dy, vz: vz + dz });
            }
          }
        }
      }
    }
    return true;
  }

  getWaterLevel(vx: number, vy: number, vz: number): number {
    if (vy < 0 || vy >= this.sizeY) return 0;
    const sc = this.chunkMap.get(chunkKey(div16(vx), div16(vy), div16(vz)));
    if (!sc) return 0;
    return sc.getWaterLevel(mod16(vx), mod16(vy), mod16(vz));
  }

  setFlowingWater(vx: number, vy: number, vz: number, level: number): void {
    if (vy < 0 || vy >= this.sizeY) return;
    const cx = div16(vx);
    const cy = div16(vy);
    const cz = div16(vz);
    const sc = this.getOrCreateSubchunk(cx, cy, cz);
    const lx = mod16(vx);
    const ly = mod16(vy);
    const lz = mod16(vz);
    if (level <= 0) {
      if (sc.getBlock(lx, ly, lz) === BLOCK_IDS.SNOWMELT_WATER) {
        this.setBlock(vx, vy, vz, BLOCK_IDS.AIR, true);
      }
      return;
    }
    if (sc.getBlock(lx, ly, lz) !== BLOCK_IDS.SNOWMELT_WATER) {
      sc.setBlock(lx, ly, lz, BLOCK_IDS.SNOWMELT_WATER);
    }
    sc.setWaterLevel(lx, ly, lz, level);
    this.dirtyKeys.add(sc.key);
    this.modifiedColumns.add(colKey(cx, cz));
    if (lx === 0) this.markDirtyIfLoaded(cx - 1, cy, cz);
    if (lx === 15) this.markDirtyIfLoaded(cx + 1, cy, cz);
    if (lz === 0) this.markDirtyIfLoaded(cx, cy, cz - 1);
    if (lz === 15) this.markDirtyIfLoaded(cx, cy, cz + 1);
  }

  markDirty(cx: number, cy: number, cz: number): void {
    if (cy < 0 || cy >= CHUNKS_Y) return;
    const sc = this.chunkMap.get(chunkKey(cx, cy, cz));
    if (!sc) return;
    sc.dirty = true;
    this.dirtyKeys.add(sc.key);
  }

  private markDirtyIfLoaded(cx: number, cy: number, cz: number): void {
    const sc = this.chunkMap.get(chunkKey(cx, cy, cz));
    if (sc) {
      sc.dirty = true;
      this.dirtyKeys.add(sc.key);
    }
  }

  markAllDirty(): void {
    for (const sc of this.chunkMap.values()) {
      sc.dirty = true;
      this.dirtyKeys.add(sc.key);
    }
  }

  getEnvPacked(vx: number, vy: number, vz: number): number {
    if (vy < 0 || vy >= this.sizeY) return DEFAULT_ENV_PACKED;
    const sc = this.chunkMap.get(chunkKey(div16(vx), div16(vy), div16(vz)));
    if (!sc) return DEFAULT_ENV_PACKED;
    return sc.getEnvPacked(mod16(vx), mod16(vy), mod16(vz));
  }

  setEnvPacked(vx: number, vy: number, vz: number, packed: number): void {
    if (vy < 0 || vy >= this.sizeY) return;
    const sc = this.getOrCreateSubchunk(div16(vx), div16(vy), div16(vz));
    sc.setEnvPacked(mod16(vx), mod16(vy), mod16(vz), packed);
    this.dirtyKeys.add(sc.key);
  }

  /**
   * Damages a 0.5m voxel block; returns true if broken, plus any popped unsupported foliage!
   * Also automatically queues orphaned tree leaves for decay when a wood log is chopped.
   */
  damageBlock(vx: number, vy: number, vz: number, damage: number): {
    broken: boolean;
    oldBlockId: number;
    poppedFoliage: Array<{ vx: number; vy: number; vz: number; blockId: number }>;
    collapsedLeaves: number;
    triggeredExplosion: boolean;
  } {
    const oldBlockId = this.getBlock(vx, vy, vz);
    if (oldBlockId === BLOCK_IDS.AIR || vy <= 1) {
      return { broken: false, oldBlockId, poppedFoliage: [], collapsedLeaves: 0, triggeredExplosion: false };
    }
    const trait = getBlockTrait(oldBlockId);
    const maxHp = trait ? trait.maxHp : 100;
    const sc = this.getOrCreateSubchunk(div16(vx), div16(vy), div16(vz));
    const curHp = sc.getIntegrity(mod16(vx), mod16(vy), mod16(vz)) * maxHp;
    const nextHp = curHp - damage;
    if (nextHp <= 0) {
      const triggeredExplosion = Boolean(trait?.isExplosive);
      this.setBlock(vx, vy, vz, BLOCK_IDS.AIR, true);
      const poppedFoliage = this.breakUnsupportedFoliageAbove(vx, vy, vz);
      let collapsedLeaves = 0;
      if (trait?.isTreeLog) {
        collapsedLeaves = this.collapseUnsupportedTreeLeaves(vx, vy, vz);
      }
      return { broken: true, oldBlockId, poppedFoliage, collapsedLeaves, triggeredExplosion };
    }
    sc.setIntegrity(mod16(vx), mod16(vy), mod16(vz), nextHp / maxHp);
    this.dirtyKeys.add(sc.key);
    this.modifiedColumns.add(colKey(div16(vx), div16(vz)));
    return { broken: false, oldBlockId, poppedFoliage: [], collapsedLeaves: 0, triggeredExplosion: false };
  }

  /**
   * Immediately collapses unsupported floating tree canopy leaves (and short orphaned trunk tips)
   * when a tree log is chopped down so tree leaves NEVER float in midair!
   */
  collapseUnsupportedTreeLeaves(cx: number, cy: number, cz: number): number {
    const vKey = (x: number, y: number, z: number) => `${x},${y},${z}`;
    let removed = 0;

    // 1. Check if upper trunk directly above (cx, cy, cz) has lost ground support; if so, fell floating trunk logs too!
    const isLogGrounded = (sx: number, sy: number, sz: number): boolean => {
      const q: Array<[number, number, number]> = [[sx, sy, sz]];
      const seen = new Set<string>([vKey(sx, sy, sz)]);
      let head = 0;
      while (head < q.length && head < 280) {
        const [x, y, z] = q[head++];
        const below = this.getBlock(x, y - 1, z);
        const btr = getBlockTrait(below);
        if (btr && btr.isSolid && !btr.isTreeLog) return true;
        const dirs: Array<[number, number, number]> = [
          [0, -1, 0], [1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, 1, 0],
        ];
        for (const [dx, dy, dz] of dirs) {
          const nx = x + dx;
          const ny = y + dy;
          const nz = z + dz;
          if (!this.inBounds(nx, ny, nz)) continue;
          const k = vKey(nx, ny, nz);
          if (seen.has(k)) continue;
          const ntr = getBlockTrait(this.getBlock(nx, ny, nz));
          if (ntr?.isTreeLog) {
            seen.add(k);
            q.push([nx, ny, nz]);
          }
        }
      }
      return false;
    };

    const aboveTr = getBlockTrait(this.getBlock(cx, cy + 1, cz));
    if (aboveTr?.isTreeLog && !isLogGrounded(cx, cy + 1, cz)) {
      const q: Array<[number, number, number]> = [[cx, cy + 1, cz]];
      const seen = new Set<string>([vKey(cx, cy + 1, cz)]);
      let head = 0;
      while (head < q.length && head < 220) {
        const [x, y, z] = q[head++];
        this.setBlock(x, y, z, BLOCK_IDS.AIR, true);
        removed++;
        for (let dy = -1; dy <= 1; dy++) {
          for (let dz = -1; dz <= 1; dz++) {
            for (let dx = -1; dx <= 1; dx++) {
              const nx = x + dx;
              const ny = y + dy;
              const nz = z + dz;
              const k = vKey(nx, ny, nz);
              if (seen.has(k) || !this.inBounds(nx, ny, nz)) continue;
              if (getBlockTrait(this.getBlock(nx, ny, nz))?.isTreeLog) {
                seen.add(k);
                q.push([nx, ny, nz]);
              }
            }
          }
        }
      }
    }

    // 2. Immediately clear orphaned tree leaves within canopy reach of the felled trunk!
    const isConnectedToLog = (sx: number, sy: number, sz: number): boolean => {
      const q: Array<[number, number, number, number]> = [[sx, sy, sz, 0]];
      const seen = new Set<string>([vKey(sx, sy, sz)]);
      let head = 0;
      while (head < q.length) {
        const [x, y, z, dist] = q[head++];
        if (dist > 6) continue;
        const dirs: Array<[number, number, number]> = [
          [1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1],
        ];
        for (const [dx, dy, dz] of dirs) {
          const nx = x + dx;
          const ny = y + dy;
          const nz = z + dz;
          if (!this.inBounds(nx, ny, nz)) continue;
          const k = vKey(nx, ny, nz);
          if (seen.has(k)) continue;
          const ntr = getBlockTrait(this.getBlock(nx, ny, nz));
          if (ntr?.isTreeLog) return true;
          if (ntr?.isTreeLeaf) {
            seen.add(k);
            q.push([nx, ny, nz, dist + 1]);
          }
        }
      }
      return false;
    };

    for (let dy = -2; dy <= 24; dy++) {
      for (let dz = -6; dz <= 6; dz++) {
        for (let dx = -6; dx <= 6; dx++) {
          const vx = cx + dx;
          const vy = cy + dy;
          const vz = cz + dz;
          if (!this.inBounds(vx, vy, vz)) continue;
          const bId = this.getBlock(vx, vy, vz);
          if (!getBlockTrait(bId)?.isTreeLeaf) continue;
          if (!isConnectedToLog(vx, vy, vz)) {
            this.setBlock(vx, vy, vz, BLOCK_IDS.AIR, true);
            removed++;
          }
        }
      }
    }
    return removed;
  }

  /**
   * Detonates an Explosive Red Fuel Barrel at (cx, cy, cz):
   * Carves a crater, chains to nearby explosive barrels, scorches voxels, and ignites cannabis crops into persistent BURNT_CROP.
   */
  detonateExplosion(
    cx: number,
    cy: number,
    cz: number,
    radiusVoxels = 4,
  ): { destroyedCount: number; burntCrops: number; chainCenters: Array<{ vx: number; vy: number; vz: number }> } {
    let destroyedCount = 0;
    let burntCrops = 0;
    const chainCenters: Array<{ vx: number; vy: number; vz: number }> = [];
    const r2 = radiusVoxels * radiusVoxels;
    const scorchR = radiusVoxels + 3;

    for (let dy = -scorchR; dy <= scorchR; dy++) {
      for (let dz = -scorchR; dz <= scorchR; dz++) {
        for (let dx = -scorchR; dx <= scorchR; dx++) {
          const vx = cx + dx;
          const vy = cy + dy;
          const vz = cz + dz;
          if (!this.inBounds(vx, vy, vz) || vy <= 1) continue;
          const d2 = dx * dx + dy * dy + dz * dz;
          const id = this.getBlock(vx, vy, vz);
          if (id === BLOCK_IDS.AIR) continue;
          const tr = getBlockTrait(id);
          if (id === BLOCK_IDS.CANNABIS_CROP) {
            this.setBlock(vx, vy, vz, BLOCK_IDS.BURNT_CROP, true);
            burntCrops++;
            continue;
          }
          if (d2 <= r2) {
            if (tr?.isExplosive && !(dx === 0 && dy === 0 && dz === 0)) {
              this.setBlock(vx, vy, vz, BLOCK_IDS.AIR, true);
              chainCenters.push({ vx, vy, vz });
              destroyedCount++;
            } else if (
              id !== BLOCK_IDS.VAULT_STEEL_WALL &&
              id !== BLOCK_IDS.VAULT_BLAST_DOOR_CLOSED &&
              id !== BLOCK_IDS.LEAD_SHIELDING_BLOCK
            ) {
              this.setBlock(vx, vy, vz, BLOCK_IDS.AIR, true);
              destroyedCount++;
            }
          } else if (d2 <= scorchR * scorchR && tr?.isSolid) {
            const env = unpackEnvField(this.getEnvPacked(vx, vy, vz));
            this.setEnvPacked(vx, vy, vz, packEnvField(Math.max(env.tempK, 620), 0, Math.min(1, env.char + 0.72), env.smoke, env.radiation));
          }
        }
      }
    }
    return { destroyedCount, burntCrops, chainCenters };
  }

  breakUnsupportedFoliageAbove(vx: number, vy: number, vz: number): Array<{ vx: number; vy: number; vz: number; blockId: number }> {
    const popped: Array<{ vx: number; vy: number; vz: number; blockId: number }> = [];
    for (let y = vy + 1; y < Math.min(this.sizeY, vy + 4); y++) {
      const id = this.getBlock(vx, y, vz);
      if (id === BLOCK_IDS.AIR) break;
      const tr = getBlockTrait(id);
      if (tr?.requiresGroundSupport) {
        this.setBlock(vx, y, vz, BLOCK_IDS.AIR, true);
        popped.push({ vx, vy: y, vz, blockId: id });
      } else {
        break;
      }
    }
    return popped;
  }

  queueOrphanLeavesAround(cx: number, cy: number, cz: number): void {
    const visited = new Set<string>();
    const vKey = (x: number, y: number, z: number) => `${x},${y},${z}`;

    const isConnectedToLog = (sx: number, sy: number, sz: number): boolean => {
      const q: Array<[number, number, number, number]> = [[sx, sy, sz, 0]];
      const seen = new Set<string>([vKey(sx, sy, sz)]);
      let head = 0;
      while (head < q.length) {
        const [x, y, z, dist] = q[head++];
        if (dist > 6) continue;
        const dirs: Array<[number, number, number]> = [
          [1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1],
        ];
        for (const [dx, dy, dz] of dirs) {
          const nx = x + dx;
          const ny = y + dy;
          const nz = z + dz;
          if (!this.inBounds(nx, ny, nz)) continue;
          const k = vKey(nx, ny, nz);
          if (seen.has(k)) continue;
          const nb = this.getBlock(nx, ny, nz);
          const ntr = getBlockTrait(nb);
          if (ntr?.isTreeLog) return true;
          if (ntr?.isTreeLeaf) {
            seen.add(k);
            q.push([nx, ny, nz, dist + 1]);
          }
        }
      }
      return false;
    };

    for (let dy = -2; dy <= 10; dy++) {
      for (let dz = -4; dz <= 4; dz++) {
        for (let dx = -4; dx <= 4; dx++) {
          const vx = cx + dx;
          const vy = cy + dy;
          const vz = cz + dz;
          if (!this.inBounds(vx, vy, vz)) continue;
          const k = vKey(vx, vy, vz);
          if (visited.has(k)) continue;
          const bId = this.getBlock(vx, vy, vz);
          const tr = getBlockTrait(bId);
          if (!tr?.isTreeLeaf) continue;
          visited.add(k);
          if (!isConnectedToLog(vx, vy, vz)) {
            if (!this.leafDecayQueue.some((e) => e.vx === vx && e.vy === vy && e.vz === vz)) {
              this.leafDecayQueue.push({ vx, vy, vz, timer: 0.35 + Math.random() * 2.2 });
            }
          }
        }
      }
    }
  }

  /**
   * Returns true for natural Wyoming ground surfaces eligible to form organic 0.25m dynamic terrain slabs
   * along natural hillsides and slopes (never man-made floors, walls, doors, logs, or water).
   */
  isNaturalTerrainBlock(id: number): boolean {
    if (id === BLOCK_IDS.AIR || id === BLOCK_IDS.SNOWMELT_WATER || id >= 83) return false;
    const tr = getBlockTrait(id);
    if (!tr || !tr.isSolid || tr.isLiquid || tr.isDoor || tr.isTreeLog || tr.isGlass || tr.isFoliage || tr.workstationKind) {
      return false;
    }
    return true;
  }

  /**
   * Returns true if the world position (x, y, z) overlaps a climbable vertical ladder voxel.
   */
  isClimbableAt(x: number, y: number, z: number): boolean {
    const vx = Math.floor(x / VOXEL_SIZE);
    const vz = Math.floor(z / VOXEL_SIZE);
    const vy0 = Math.floor((y + 0.15) / VOXEL_SIZE);
    const vy1 = Math.floor((y + 1.2) / VOXEL_SIZE);
    for (let vy = vy0; vy <= vy1; vy++) {
      const tr = getBlockTrait(this.getBlock(vx, vy, vz));
      if (tr?.isLadder) return true;
    }
    return false;
  }

  /**
   * Dynamic Terrain Slabs:
   * If (vx, vy, vz) is AIR directly above a natural terrain surface and adjacent to a +1 natural terrain
   * step-up (and clear of man-made structures & overhead ceilings), returns the matching terrain block ID
   * so both the voxel mesher and character/NPC physics treat it as a smooth 0.25m half-height ramp slab!
   */
  getDynamicTerrainSlabBlock(vx: number, vy: number, vz: number): number {
    if (vy <= 1 || vy >= this.sizeY - 2) return BLOCK_IDS.AIR;
    if (this.getBlock(vx, vy, vz) !== BLOCK_IDS.AIR) return BLOCK_IDS.AIR;

    const belowId = this.getBlock(vx, vy - 1, vz);
    if (!this.isNaturalTerrainBlock(belowId)) return BLOCK_IDS.AIR;

    // Never squeeze a slab underneath a solid ceiling/doorframe or directly under water
    const aboveId = this.getBlock(vx, vy + 1, vz);
    if (aboveId !== BLOCK_IDS.AIR) {
      const atr = getBlockTrait(aboveId);
      if (atr && (atr.isSolid || atr.isLiquid)) return BLOCK_IDS.AIR;
    }

    let hasNaturalStepUp = false;
    const nOffsets: readonly [number, number][] = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ];
    for (let i = 0; i < 4; i++) {
      const nx = vx + nOffsets[i][0];
      const nz = vz + nOffsets[i][1];
      const nb = this.getBlock(nx, vy, nz);
      if (nb === BLOCK_IDS.AIR) continue;
      if (nb === BLOCK_IDS.SNOWMELT_WATER) return BLOCK_IDS.AIR;
      if (this.isNaturalTerrainBlock(nb)) {
        // Gentle slope step-up (neighbor at vy is natural terrain with non-solid above)
        if (!this.isSolid(nx, vy + 1, nz)) {
          hasNaturalStepUp = true;
        }
      } else if (this.isSolid(nx, vy, nz)) {
        // Adjacent man-made wall/foundation/post — keep architectural edges crisp & slab-free!
        return BLOCK_IDS.AIR;
      }
    }

    return hasNaturalStepUp ? belowId : BLOCK_IDS.AIR;
  }

  /**
   * Exact top surface elevation (meters) of voxel (vx, vy, vz), returning:
   * - (vy + 1) * 0.5 for solid full blocks
   * - (vy + 0.5) * 0.5 for dynamic 0.25m terrain slabs
   * - -1 for non-supporting air/foliage/water
   */
  getVoxelTopY(vx: number, vy: number, vz: number): number {
    if (vy < 0 || vy >= this.sizeY) return -1;
    if (this.isSolid(vx, vy, vz)) return (vy + 1) * VOXEL_SIZE;
    if (this.getDynamicTerrainSlabBlock(vx, vy, vz) !== BLOCK_IDS.AIR) {
      return (vy + 0.5) * VOXEL_SIZE;
    }
    return -1;
  }

  /**
   * Exact highest supporting floor surface Y (including dynamic 0.25m terrain slabs!)
   * across an entity's horizontal footprint [x±radius, z±radius] at or below `currentY + maxStepUpM`.
   */
  getSupportFloorY(
    worldX: number,
    currentY: number,
    worldZ: number,
    radius: number,
    maxStepUpM = 0.54,
  ): number {
    const minVx = Math.floor((worldX - radius) / VOXEL_SIZE);
    const maxVx = Math.floor((worldX + radius) / VOXEL_SIZE);
    const minVz = Math.floor((worldZ - radius) / VOXEL_SIZE);
    const maxVz = Math.floor((worldZ + radius) / VOXEL_SIZE);
    const maxTopY = currentY + maxStepUpM;
    const startVy = Math.min(this.sizeY - 1, Math.floor(maxTopY / VOXEL_SIZE));
    const minScanVy = Math.max(0, Math.floor((currentY - 3.0) / VOXEL_SIZE));

    let bestY = -1;
    for (let vz = minVz; vz <= maxVz; vz++) {
      for (let vx = minVx; vx <= maxVx; vx++) {
        for (let vy = startVy; vy >= minScanVy; vy--) {
          const topY = this.getVoxelTopY(vx, vy, vz);
          if (topY >= 0 && topY <= maxTopY + 0.005) {
            if (topY > bestY) bestY = topY;
            break;
          }
        }
      }
    }
    if (bestY >= 0) return bestY;
    return this.getLocalFloorHeight(worldX, currentY, worldZ, maxStepUpM);
  }

  /**
   * Full 3D AABB/cylinder mesh collision awareness check for player, zombies, and wildlife!
   * Respects exact 0.25m dynamic terrain slab heights so walking over slabs never snags.
   */
  collidesBox(x: number, y: number, z: number, radius: number, height: number): boolean {
    const minVx = Math.floor((x - radius) / VOXEL_SIZE);
    const maxVx = Math.floor((x + radius) / VOXEL_SIZE);
    const botY = y + 0.04;
    const topY = y + Math.max(0.25, height - 0.04);
    const minVy = Math.floor(botY / VOXEL_SIZE);
    const maxVy = Math.floor(topY / VOXEL_SIZE);
    const minVz = Math.floor((z - radius) / VOXEL_SIZE);
    const maxVz = Math.floor((z + radius) / VOXEL_SIZE);

    for (let vy = minVy; vy <= maxVy; vy++) {
      for (let vz = minVz; vz <= maxVz; vz++) {
        for (let vx = minVx; vx <= maxVx; vx++) {
          if (vy < 0 || vy >= this.sizeY) return true;
          if (this.isSolid(vx, vy, vz)) return true;
          if (vy === minVy && this.getDynamicTerrainSlabBlock(vx, vy, vz) !== BLOCK_IDS.AIR) {
            const slabTop = (vy + 0.5) * VOXEL_SIZE;
            if (botY < slabTop - 0.02) return true;
          }
        }
      }
    }
    return false;
  }

  /**
   * Returns world-space Y height (meters) of the top of the highest solid voxel or terrain slab at (worldX, worldZ).
   */
  getGroundHeightAt(worldX: number, worldZ: number): number {
    const vx = Math.floor(worldX / VOXEL_SIZE);
    const vz = Math.floor(worldZ / VOXEL_SIZE);
    for (let vy = this.sizeY - 1; vy >= 0; vy--) {
      const topY = this.getVoxelTopY(vx, vy, vz);
      if (topY >= 0) return topY;
    }
    return VOXEL_SIZE;
  }

  /**
   * Local floor height query near an entity's current Y — includes dynamic 0.25m terrain slabs and
   * prevents zombies/animals from EVER teleporting onto roofs, bridges, or tree canopies!
   */
  getLocalFloorHeight(worldX: number, currentY: number, worldZ: number, maxStepUpM = 0.55): number {
    const vx = Math.floor(worldX / VOXEL_SIZE);
    const vz = Math.floor(worldZ / VOXEL_SIZE);
    const maxTopY = currentY + maxStepUpM;
    const startVy = Math.min(this.sizeY - 1, Math.floor(maxTopY / VOXEL_SIZE));
    for (let vy = startVy; vy >= 0; vy--) {
      const topY = this.getVoxelTopY(vx, vy, vz);
      if (topY >= 0 && topY <= maxTopY + 0.005) {
        return topY;
      }
    }
    return VOXEL_SIZE;
  }

  getSurfaceBlockUnder(worldX: number, worldY: number, worldZ: number): number {
    const vx = Math.floor(worldX / VOXEL_SIZE);
    const vy = Math.floor((worldY - 0.06) / VOXEL_SIZE);
    const vz = Math.floor(worldZ / VOXEL_SIZE);
    const direct = this.getBlock(vx, vy, vz);
    if (direct !== BLOCK_IDS.AIR) return direct;
    const slab = this.getDynamicTerrainSlabBlock(vx, vy, vz);
    if (slab !== BLOCK_IDS.AIR) return slab;
    return this.getBlock(vx, Math.max(0, vy - 1), vz);
  }

  /**
   * 3D DDA Voxel Raycast (Amanatides & Woo) in real world meters at 0.5m voxel scale.
   * Supports hitting foliage and swung-open doors when requested (for [F] Close Double Door!).
   */
  raycast(
    ox: number,
    oy: number,
    oz: number,
    dx: number,
    dy: number,
    dz: number,
    maxDistM: number,
    includeFoliage = false,
    includeOpenDoors = false,
  ): VoxelRaycastHit | null {
    const len = Math.hypot(dx, dy, dz);
    if (len < 1e-6) return null;
    const ndx = dx / len;
    const ndy = dy / len;
    const ndz = dz / len;

    const gx = ox / VOXEL_SIZE;
    const gy = oy / VOXEL_SIZE;
    const gz = oz / VOXEL_SIZE;

    let vx = Math.floor(gx);
    let vy = Math.floor(gy);
    let vz = Math.floor(gz);

    const stepX = ndx >= 0 ? 1 : -1;
    const stepY = ndy >= 0 ? 1 : -1;
    const stepZ = ndz >= 0 ? 1 : -1;

    const tDeltaX = Math.abs(ndx) > 1e-6 ? Math.abs(1 / ndx) : 1e9;
    const tDeltaY = Math.abs(ndy) > 1e-6 ? Math.abs(1 / ndy) : 1e9;
    const tDeltaZ = Math.abs(ndz) > 1e-6 ? Math.abs(1 / ndz) : 1e9;

    let tMaxX = ndx >= 0 ? (vx + 1 - gx) * tDeltaX : (gx - vx) * tDeltaX;
    let tMaxY = ndy >= 0 ? (vy + 1 - gy) * tDeltaY : (gy - vy) * tDeltaY;
    let tMaxZ = ndz >= 0 ? (vz + 1 - gz) * tDeltaZ : (gz - vz) * tDeltaZ;

    const maxT = maxDistM / VOXEL_SIZE;
    let t = 0;
    let nx = 0;
    let ny = 0;
    let nz = 0;

    for (let i = 0; i < 240; i++) {
      if (t > maxT) return null;
      if (this.inBounds(vx, vy, vz)) {
        const blockId = this.getBlock(vx, vy, vz);
        if (blockId !== BLOCK_IDS.AIR) {
          const trait = getBlockTrait(blockId);
          const hitMatch =
            trait &&
            (trait.isSolid ||
              (includeFoliage && (trait.isFoliage || trait.isPickupNode || trait.isCrop || trait.isBurntCrop || trait.isTrap)) ||
              (includeOpenDoors && (trait.isDoor || trait.isTrapdoor || trait.isLadder)));
          if (hitMatch) {
            const distM = t * VOXEL_SIZE;
            return {
              vx,
              vy,
              vz,
              nx,
              ny,
              nz,
              blockId,
              distanceM: distM,
              hitX: ox + ndx * distM,
              hitY: oy + ndy * distM,
              hitZ: oz + ndz * distM,
            };
          }
        }
      }

      if (tMaxX < tMaxY && tMaxX < tMaxZ) {
        t = tMaxX;
        tMaxX += tDeltaX;
        vx += stepX;
        nx = -stepX;
        ny = 0;
        nz = 0;
      } else if (tMaxY < tMaxZ) {
        t = tMaxY;
        tMaxY += tDeltaY;
        vy += stepY;
        nx = 0;
        ny = -stepY;
        nz = 0;
      } else {
        t = tMaxZ;
        tMaxZ += tDeltaZ;
        vz += stepZ;
        nx = 0;
        ny = 0;
        nz = -stepZ;
      }
    }
    return null;
  }

  getCompressionStats(): {
    totalSubchunks: number;
    homogeneousCount: number;
    totalBytes: number;
    naiveBytes: number;
  } {
    let homogeneousCount = 0;
    let totalBytes = 0;
    for (const sc of this.chunkMap.values()) {
      if (sc.isHomogeneous()) homogeneousCount++;
      totalBytes += sc.getByteUsage();
    }
    return {
      totalSubchunks: this.chunkMap.size,
      homogeneousCount,
      totalBytes,
      naiveBytes: Math.max(1, this.chunkMap.size * SUBCHUNK_VOL * 6),
    };
  }
}
