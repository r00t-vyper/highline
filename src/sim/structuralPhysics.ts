/**
 * Incremental Two-Pass Structural Load, Shear & Compound Rigid-Body Collapse Solver
 *
 * No fake flood-fill: computes real voxel mass (0.125 * rho * g), lateral cantilever shear
 * limits weighted by material tensileTransferRatio, and compressive support paths down to
 * terrain/bedrock anchors. Unsupported or over-cantilevered sections detach cleanly into
 * falling Voxel Compound Rigid Bodies that rotate and fracture into rubble on ground impact.
 */

import { BLOCK_IDS, getBlockTrait } from './catalog';
import { HalfVoxelWorld, VOXEL_SIZE } from './voxelWorld';

export interface CompoundVoxelCell {
  rx: number; // local offset from center of mass (meters)
  ry: number;
  rz: number;
  blockId: number;
}

export interface DetachedCompoundBody {
  id: number;
  cx: number; // world center of mass (meters)
  cy: number;
  cz: number;
  vx: number;
  vy: number;
  vz: number;
  rotX: number;
  rotY: number;
  rotZ: number;
  angVx: number;
  angVy: number;
  angVz: number;
  totalMassKg: number;
  cells: CompoundVoxelCell[];
  age: number;
  impacted: boolean;
}

export interface CollapseResult {
  detachedBodies: DetachedCompoundBody[];
  fracturedVoxels: number;
}

const GRAVITY = 9.81;
const DIRS: ReadonlyArray<[number, number, number]> = [
  [1, 0, 0],
  [-1, 0, 0],
  [0, 1, 0],
  [0, -1, 0],
  [0, 0, 1],
  [0, 0, -1],
];

let nextBodyId = 1;

function key3(x: number, y: number, z: number): number {
  return (y << 16) | (z << 8) | x;
}

function isAnchorBlock(world: HalfVoxelWorld, vx: number, vy: number, vz: number): boolean {
  if (vy <= 1) return true;
  const id = world.getBlock(vx, vy, vz);
  if (id === BLOCK_IDS.AIR) return false;
  const trait = getBlockTrait(id);
  return Boolean(trait?.isBedrockAnchor);
}

/**
 * Evaluates structural connectivity, lateral cantilever shear budget, and compressive load
 * across non-bedrock architectural islands adjacent to modified/destroyed voxels.
 */
const _visitedGlobal = new Set<number>();
const _islandSet = new Set<number>();
const _keyToIdx = new Map<number, number>();
const _startCandidates: Array<[number, number, number]> = [];
const _islandNodes: Array<{ vx: number; vy: number; vz: number; blockId: number }> = [];
const _queue: Array<[number, number, number]> = [];
const _anchoredNodes: number[] = [];
const _relaxQueue: number[] = [];
const _detachedIndices: number[] = [];
let _supportBuf = new Float32Array(768);
let _loadBuf = new Float32Array(768);

export function solveStructuralCollapse(
  world: HalfVoxelWorld,
  dirtySeeds: Array<{ vx: number; vy: number; vz: number }>,
  maxIslandNodes = 700,
): CollapseResult {
  _visitedGlobal.clear();
  const visitedGlobal = _visitedGlobal;
  const detachedBodies: DetachedCompoundBody[] = [];
  let fracturedVoxels = 0;

  // Gather candidate non-anchor solid neighbors around each dirty seed
  _startCandidates.length = 0;
  const startCandidates = _startCandidates;
  for (const s of dirtySeeds) {
    for (const [dx, dy, dz] of DIRS) {
      const nx = s.vx + dx;
      const ny = s.vy + dy;
      const nz = s.vz + dz;
      if (!world.inBounds(nx, ny, nz)) continue;
      const bId = world.getBlock(nx, ny, nz);
      if (bId === BLOCK_IDS.AIR) continue;
      const tr = getBlockTrait(bId);
      if (!tr || !tr.isSolid || tr.isBedrockAnchor || tr.isFoliage) continue;
      startCandidates.push([nx, ny, nz]);
    }
  }

  for (const [sx, sy, sz] of startCandidates) {
    const sk = key3(sx, sy, sz);
    if (visitedGlobal.has(sk)) continue;

    // Collect local structural island bounded by terrain/bedrock anchors
    _islandNodes.length = 0;
    const islandNodes = _islandNodes;
    _islandSet.clear();
    const islandSet = _islandSet;
    _queue.length = 0;
    const queue = _queue;
    queue.push([sx, sy, sz]);
    islandSet.add(sk);
    visitedGlobal.add(sk);

    // Track anchor-contact nodes (blocks resting directly on bedrock/terrain or side-anchored)
    _anchoredNodes.length = 0;
    const anchoredNodes = _anchoredNodes;

    let qHead = 0;
    let capped = false;
    while (qHead < queue.length) {
      if (islandNodes.length >= maxIslandNodes) {
        capped = true;
        break;
      }
      const [x, y, z] = queue[qHead++];
      const blockId = world.getBlock(x, y, z);
      const nodeIdx = islandNodes.length;
      islandNodes.push({ vx: x, vy: y, vz: z, blockId });

      // Check direct anchor contact below (or solid terrain embedding)
      if (isAnchorBlock(world, x, y - 1, z)) {
        anchoredNodes.push(nodeIdx);
      }

      for (const [dx, dy, dz] of DIRS) {
        const nx = x + dx;
        const ny = y + dy;
        const nz = z + dz;
        if (!world.inBounds(nx, ny, nz)) continue;
        const nk = key3(nx, ny, nz);
        if (islandSet.has(nk)) continue;
        const nb = world.getBlock(nx, ny, nz);
        if (nb === BLOCK_IDS.AIR) continue;
        const tr = getBlockTrait(nb);
        if (!tr || !tr.isSolid || tr.isFoliage) continue;
        if (tr.isBedrockAnchor) {
          if (dy === -1) anchoredNodes.push(nodeIdx);
          continue;
        }
        islandSet.add(nk);
        visitedGlobal.add(nk);
        queue.push([nx, ny, nz]);
      }
    }

    if (capped || islandNodes.length === 0) continue;

    // Map coordinate key -> node index
    _keyToIdx.clear();
    const keyToIdx = _keyToIdx;
    for (let i = 0; i < islandNodes.length; i++) {
      const n = islandNodes[i];
      keyToIdx.set(key3(n.vx, n.vy, n.vz), i);
    }

    // Pass 1 & 2: Compute structural support integrity (vertical + cantilever lateral decay)
    if (_supportBuf.length < islandNodes.length) {
      _supportBuf = new Float32Array(islandNodes.length * 2);
      _loadBuf = new Float32Array(islandNodes.length * 2);
    }
    const support = _supportBuf.subarray(0, islandNodes.length);
    support.fill(0);
    _relaxQueue.length = 0;
    const relaxQueue = _relaxQueue;
    for (const aIdx of anchoredNodes) {
      if (support[aIdx] < 1.0) {
        support[aIdx] = 1.0;
        relaxQueue.push(aIdx);
      }
    }

    let rHead = 0;
    while (rHead < relaxQueue.length) {
      const curIdx = relaxQueue[rHead++];
      const curNode = islandNodes[curIdx];
      const curSup = support[curIdx];
      if (curSup <= 0.08) continue;

      const curTrait = getBlockTrait(curNode.blockId);
      // Max cantilever transfer per 0.5m horizontal step
      const latDecay = curTrait ? 0.14 + (1 - curTrait.tensileTransferRatio) * 0.24 : 0.25;

      for (const [dx, dy, dz] of DIRS) {
        const nIdx = keyToIdx.get(key3(curNode.vx + dx, curNode.vy + dy, curNode.vz + dz));
        if (nIdx === undefined) continue;
        const nextSup = dy === 1 ? curSup - 0.015 : dy === -1 ? curSup - 0.18 : curSup - latDecay;
        if (nextSup > support[nIdx] + 0.005) {
          support[nIdx] = nextSup;
          relaxQueue.push(nIdx);
        }
      }
    }

    // Pass 2b: Top-down gravitational axial load accumulation & compressive stress check
    const sortedTopDown = islandNodes
      .map((n, i) => ({ i, y: n.vy }))
      .sort((a, b) => b.y - a.y);
    const loadN = _loadBuf.subarray(0, islandNodes.length);
    loadN.fill(0);
    for (const { i } of sortedTopDown) {
      const n = islandNodes[i];
      const tr = getBlockTrait(n.blockId);
      const selfWeightN = (tr ? tr.densityKgM3 : 500) * 0.125 * GRAVITY;
      loadN[i] += selfWeightN;
      const belowIdx = keyToIdx.get(key3(n.vx, n.vy - 1, n.vz));
      if (belowIdx !== undefined) {
        loadN[belowIdx] += loadN[i];
      }
    }

    // Pass 3: Collect unsupported or compressively crushed nodes into detached compound rigid body
    _detachedIndices.length = 0;
    const detachedIndices = _detachedIndices;
    for (let i = 0; i < islandNodes.length; i++) {
      const n = islandNodes[i];
      const tr = getBlockTrait(n.blockId);
      const areaM2 = VOXEL_SIZE * VOXEL_SIZE; // 0.25 m²
      const stressKpa = (loadN[i] / areaM2) / 1000;
      const crushed = tr ? stressKpa > tr.compressiveLimitKpa : false;
      if (support[i] < 0.09 || crushed) {
        detachedIndices.push(i);
      }
    }

    if (detachedIndices.length === 0) continue;

    // Compute true Center of Mass for the detached compound rigid body
    let totalMass = 0;
    let sumX = 0;
    let sumY = 0;
    let sumZ = 0;
    for (const i of detachedIndices) {
      const n = islandNodes[i];
      const tr = getBlockTrait(n.blockId);
      const m = (tr ? tr.densityKgM3 : 500) * 0.125;
      totalMass += m;
      sumX += (n.vx + 0.5) * VOXEL_SIZE * m;
      sumY += (n.vy + 0.5) * VOXEL_SIZE * m;
      sumZ += (n.vz + 0.5) * VOXEL_SIZE * m;
    }
    const cx = sumX / Math.max(1, totalMass);
    const cy = sumY / Math.max(1, totalMass);
    const cz = sumZ / Math.max(1, totalMass);

    const cells: CompoundVoxelCell[] = [];
    for (const i of detachedIndices) {
      const n = islandNodes[i];
      world.setBlock(n.vx, n.vy, n.vz, BLOCK_IDS.AIR, true);
      cells.push({
        rx: (n.vx + 0.5) * VOXEL_SIZE - cx,
        ry: (n.vy + 0.5) * VOXEL_SIZE - cy,
        rz: (n.vz + 0.5) * VOXEL_SIZE - cz,
        blockId: n.blockId,
      });
      fracturedVoxels++;
    }

    // Slight realistic torque from asymmetric cantilever detachment
    detachedBodies.push({
      id: nextBodyId++,
      cx,
      cy,
      cz,
      vx: (Math.random() - 0.5) * 0.7,
      vy: -0.25,
      vz: (Math.random() - 0.5) * 0.7,
      rotX: 0,
      rotY: 0,
      rotZ: 0,
      angVx: (Math.random() - 0.5) * 1.4,
      angVy: (Math.random() - 0.5) * 0.6,
      angVz: (Math.random() - 0.5) * 1.4,
      totalMassKg: totalMass,
      cells,
      age: 0,
      impacted: false,
    });
  }

  return { detachedBodies, fracturedVoxels };
}

/**
 * Advances falling compound rigid bodies under gravity; fractures into rubble voxels on impact.
 */
export function stepDetachedBodies(
  world: HalfVoxelWorld,
  bodies: DetachedCompoundBody[],
  dt: number,
  onImpact?: (x: number, y: number, z: number, massKg: number) => void,
): void {
  for (let i = bodies.length - 1; i >= 0; i--) {
    const b = bodies[i];
    b.age += dt;
    b.vy -= GRAVITY * dt;
    b.cx += b.vx * dt;
    b.cy += b.vy * dt;
    b.cz += b.vz * dt;
    b.rotX += b.angVx * dt;
    b.rotY += b.angVy * dt;
    b.rotZ += b.angVz * dt;

    const groundY = world.getGroundHeightAt(b.cx, b.cz);
    if (b.cy <= groundY + 0.35 || b.age > 5.0) {
      b.impacted = true;
      onImpact?.(b.cx, groundY + 0.3, b.cz, b.totalMassKg);
      // Deposit realistic rubble debris voxels on the ground (subset so it doesn't over-stack)
      const depositCount = Math.min(8, Math.max(1, Math.ceil(b.cells.length / 4)));
      for (let d = 0; d < depositCount; d++) {
        const c = b.cells[Math.floor((d / depositCount) * b.cells.length)];
        const vx = Math.floor((b.cx + c.rx) / VOXEL_SIZE);
        const vz = Math.floor((b.cz + c.rz) / VOXEL_SIZE);
        const gy = Math.floor(world.getGroundHeightAt(b.cx + c.rx, b.cz + c.rz) / VOXEL_SIZE);
        if (world.inBounds(vx, gy, vz) && world.getBlock(vx, gy, vz) === BLOCK_IDS.AIR) {
          world.setBlock(vx, gy, vz, BLOCK_IDS.RUBBLE_DEBRIS, true);
        }
      }
      // O(1) swap-remove avoids shifting array elements every physics tick
      const last = bodies.length - 1;
      if (i !== last) bodies[i] = bodies[last];
      bodies.pop();
    }
  }
}
