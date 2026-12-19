/**
 * Smooth Animated Hinged 3D Door Leaf Renderer
 *
 * Scans loaded subchunks around the player for interactive hinged doors
 * (Pine Door Panel, Iron Bunker Door, Vault Blast Door) and renders articulated
 * jamb-hinged 3D door leaves with smooth 88-degree swinging animation!
 */

import * as THREE from 'three';
import { BLOCK_IDS, getBlockTrait } from '../sim/catalog';
import { HalfVoxelWorld, SUBCHUNK_SIZE, VOXEL_SIZE } from '../sim/voxelWorld';

interface DoorLeafNode {
  key: string;
  vx: number;
  vy: number;
  vz: number;
  pivot: THREE.Group;
  style: 'pine' | 'iron' | 'vault';
  closedAngle: number;
  openAngle: number;
  currentAngle: number;
  targetOpen: boolean;
}

interface TrapdoorNode {
  key: string;
  vx: number;
  vy: number;
  vz: number;
  pivot: THREE.Group;
  style: 'wood' | 'vault';
  currentAngle: number;
  targetOpen: boolean;
}

function makeDoorTex(baseHex: number, trimHex: number, accentHex: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 16;
  c.height = 32;
  const ctx = c.getContext('2d');
  if (ctx) {
    const r = (baseHex >> 16) & 255;
    const g = (baseHex >> 8) & 255;
    const b = baseHex & 255;
    const tr = (trimHex >> 16) & 255;
    const tg = (trimHex >> 8) & 255;
    const tb = trimHex & 255;
    for (let y = 0; y < 32; y++) {
      for (let x = 0; x < 16; x++) {
        const frame = x <= 1 || x >= 14 || y <= 1 || y >= 30 || y === 15;
        const inset =
          (x >= 3 && x <= 12 && y >= 4 && y <= 12) ||
          (x >= 3 && x <= 12 && y >= 18 && y <= 27);
        const n = (((x * 31 + y * 57) & 15) - 7) * 2;
        const cr = Math.max(0, Math.min(255, (frame ? tr : inset ? Math.round(r * 0.85) : r) + n));
        const cg = Math.max(0, Math.min(255, (frame ? tg : inset ? Math.round(g * 0.85) : g) + n));
        const cb = Math.max(0, Math.min(255, (frame ? tb : inset ? Math.round(b * 0.85) : b) + n));
        ctx.fillStyle = `rgb(${cr},${cg},${cb})`;
        ctx.fillRect(x, y, 1, 1);
      }
    }
    const ar = (accentHex >> 16) & 255;
    const ag = (accentHex >> 8) & 255;
    const ab = accentHex & 255;
    ctx.fillStyle = `rgb(${ar},${ag},${ab})`;
    ctx.fillRect(11, 15, 2, 2);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 4;
  return tex;
}

export class DoorSceneRenderer {
  readonly group = new THREE.Group();
  private readonly leaves = new Map<string, DoorLeafNode>();
  private readonly trapdoors = new Map<string, TrapdoorNode>();
  private readonly activeIds = new Set<string>();
  private readonly activeTrapIds = new Set<string>();
  private scanTimer = 0;
  private lastPlayerCx = NaN;
  private lastPlayerCz = NaN;
  private readonly mats: Record<'pine' | 'iron' | 'vault', THREE.MeshStandardMaterial>;
  private readonly handleMat = new THREE.MeshStandardMaterial({ color: 0xcfa44e, roughness: 0.35, metalness: 0.72 });
  private readonly vaultWheelMat = new THREE.MeshStandardMaterial({ color: 0xb87638, roughness: 0.38, metalness: 0.78 });
  private readonly unitBox = new THREE.BoxGeometry(1, 1, 1);

  forceScan(): void {
    this.scanTimer = 0;
  }

  constructor(scene: THREE.Scene) {
    this.mats = {
      pine: new THREE.MeshStandardMaterial({ map: makeDoorTex(0x7c5332, 0x4f321c, 0xcba14b), roughness: 0.84 }),
      iron: new THREE.MeshStandardMaterial({ map: makeDoorTex(0x525c64, 0x343c42, 0x8fa0ad), roughness: 0.48, metalness: 0.62 }),
      vault: new THREE.MeshStandardMaterial({ map: makeDoorTex(0x4b5862, 0x2c343b, 0xc98b3e), roughness: 0.38, metalness: 0.78 }),
    };
    scene.add(this.group);
  }

  private createLeafMesh(style: 'pine' | 'iron' | 'vault', heightM: number, leafW = VOXEL_SIZE): THREE.Group {
    const pivot = new THREE.Group();
    const thick = style === 'vault' ? 0.14 : style === 'iron' ? 0.11 : 0.085;

    const panel = new THREE.Mesh(this.unitBox, this.mats[style]);
    panel.scale.set(leafW, heightM, thick);
    panel.position.set(leafW * 0.5, heightM * 0.5, 0);
    panel.castShadow = true;
    panel.receiveShadow = true;
    pivot.add(panel);

    if (style === 'vault') {
      const wheel = new THREE.Mesh(this.unitBox, this.vaultWheelMat);
      wheel.scale.set(0.2, 0.2, thick + 0.06);
      wheel.position.set(leafW * 0.68, heightM * 0.52, 0);
      pivot.add(wheel);
    } else {
      const knob = new THREE.Mesh(this.unitBox, this.handleMat);
      knob.scale.set(0.06, 0.06, thick + 0.05);
      knob.position.set(leafW * 0.8, Math.min(heightM * 0.48, 0.95), 0);
      pivot.add(knob);
    }

    return pivot;
  }

  private createTrapdoorMesh(style: 'wood' | 'vault', spanX: number, spanZ: number): THREE.Group {
    const pivot = new THREE.Group();
    const thick = style === 'vault' ? 0.11 : 0.08;
    const mat = style === 'vault' ? this.mats.vault : this.mats.pine;
    const panel = new THREE.Mesh(this.unitBox, mat);
    panel.scale.set(spanX, thick, spanZ);
    panel.position.set(spanX * 0.5, -thick * 0.5, spanZ * 0.5);
    panel.castShadow = true;
    panel.receiveShadow = true;
    pivot.add(panel);

    if (style === 'vault') {
      const wheel = new THREE.Mesh(this.unitBox, this.vaultWheelMat);
      wheel.scale.set(0.24, 0.07, 0.24);
      wheel.position.set(spanX * 0.5, 0.035, spanZ * 0.58);
      pivot.add(wheel);
      const bar = new THREE.Mesh(this.unitBox, this.handleMat);
      bar.scale.set(spanX * 0.86, 0.04, 0.08);
      bar.position.set(spanX * 0.5, 0.015, spanZ * 0.16);
      pivot.add(bar);
    } else {
      const ring = new THREE.Mesh(this.unitBox, this.handleMat);
      ring.scale.set(0.14, 0.05, 0.14);
      ring.position.set(spanX * 0.5, 0.025, spanZ * 0.72);
      pivot.add(ring);
    }
    return pivot;
  }

  /**
   * Synchronizes hinged door leaves near loaded subchunks and smoothly animates open/close swing.
   */
  syncAndAnimate(world: HalfVoxelWorld, playerX: number, playerZ: number, dt: number): void {
    const pCx = Math.floor(playerX / (SUBCHUNK_SIZE * VOXEL_SIZE));
    const pCz = Math.floor(playerZ / (SUBCHUNK_SIZE * VOXEL_SIZE));
    const scanChunkRadius = 4;

    this.scanTimer -= dt;
    const shouldScan =
      pCx !== this.lastPlayerCx ||
      pCz !== this.lastPlayerCz ||
      this.scanTimer <= 0 ||
      dt <= 0;

    if (shouldScan) {
      this.lastPlayerCx = pCx;
      this.lastPlayerCz = pCz;
      this.scanTimer = 0.45;
      this.activeIds.clear();
      this.activeTrapIds.clear();

      const isWallJamb = (vx: number, vy: number, vz: number): boolean => {
        const id = world.getBlock(vx, vy, vz);
        if (id === BLOCK_IDS.AIR) return false;
        const tr = getBlockTrait(id);
        return Boolean(tr && tr.isSolid && !tr.isDoor);
      };
      const isVaultDoorId = (id: number): boolean =>
        id === BLOCK_IDS.VAULT_BLAST_DOOR_CLOSED || id === BLOCK_IDS.VAULT_BLAST_DOOR_OPEN;
      const isTrapdoorId = (id: number): boolean =>
        id === BLOCK_IDS.VAULT_TRAPDOOR_CLOSED ||
        id === BLOCK_IDS.VAULT_TRAPDOOR_OPEN ||
        id === BLOCK_IDS.WOOD_TRAPDOOR_CLOSED ||
        id === BLOCK_IDS.WOOD_TRAPDOOR_OPEN;

      // Scan columns around the player for door blocks (group vertical spans in each (vx, vz) column)
      for (let cz = pCz - scanChunkRadius; cz <= pCz + scanChunkRadius; cz++) {
        for (let cx = pCx - scanChunkRadius; cx <= pCx + scanChunkRadius; cx++) {
          if (!world.isColumnGenerated(cx, cz)) continue;
          for (let cy = 0; cy < 4; cy++) {
            const sc = world.getSubchunk(cx, cy, cz);
            if (!sc) continue;
            for (let lz = 0; lz < SUBCHUNK_SIZE; lz++) {
              for (let lx = 0; lx < SUBCHUNK_SIZE; lx++) {
                for (let ly = 0; ly < SUBCHUNK_SIZE; ly++) {
                  const id = sc.getBlock(lx, ly, lz);
                  if (id === BLOCK_IDS.AIR) continue;
                  const tr = getBlockTrait(id);
                  if (tr?.isTrapdoor && isTrapdoorId(id)) {
                    const vx = cx * SUBCHUNK_SIZE + lx;
                    const vy = cy * SUBCHUNK_SIZE + ly;
                    const vz = cz * SUBCHUNK_SIZE + lz;
                    // Anchor each contiguous 2×2 trapdoor strictly at its min-(vx, vz) corner
                    if (isTrapdoorId(world.getBlock(vx - 1, vy, vz)) || isTrapdoorId(world.getBlock(vx, vy, vz - 1))) {
                      continue;
                    }
                    const style: 'wood' | 'vault' =
                      id === BLOCK_IDS.VAULT_TRAPDOOR_CLOSED || id === BLOCK_IDS.VAULT_TRAPDOOR_OPEN ? 'vault' : 'wood';
                    const hasE = isTrapdoorId(world.getBlock(vx + 1, vy, vz));
                    const hasS = isTrapdoorId(world.getBlock(vx, vy, vz + 1));
                    const spanX = (hasE ? 2 : 1) * VOXEL_SIZE;
                    const spanZ = (hasS ? 2 : 1) * VOXEL_SIZE;
                    const isOpen = Boolean(tr.trapdoorOpen);
                    const tKey = `td:${vx},${vy},${vz}:${style}:${hasE ? 2 : 1}x${hasS ? 2 : 1}`;
                    this.activeTrapIds.add(tKey);
                    let tNode = this.trapdoors.get(tKey);
                    if (!tNode) {
                      const pivot = this.createTrapdoorMesh(style, spanX, spanZ);
                      pivot.position.set(vx * VOXEL_SIZE, (vy + 1) * VOXEL_SIZE, vz * VOXEL_SIZE);
                      const ang = isOpen ? -Math.PI * 0.49 : 0;
                      pivot.rotation.x = ang;
                      this.group.add(pivot);
                      tNode = { key: tKey, vx, vy, vz, pivot, style, currentAngle: ang, targetOpen: isOpen };
                      this.trapdoors.set(tKey, tNode);
                    } else {
                      tNode.targetOpen = isOpen;
                    }
                    continue;
                  }
                  if (!tr?.isDoor) continue;

                  const vx = cx * SUBCHUNK_SIZE + lx;
                  const vy = cy * SUBCHUNK_SIZE + ly;
                  const vz = cz * SUBCHUNK_SIZE + lz;

                  // Only start a leaf assembly from the lowest door voxel in a contiguous column
                  if (vy > 0 && getBlockTrait(world.getBlock(vx, vy - 1, vz))?.isDoor) continue;

                  let topVy = vy;
                  while (topVy + 1 < world.sizeY && getBlockTrait(world.getBlock(vx, topVy + 1, vz))?.isDoor) {
                    topVy++;
                  }

                  const heightM = (topVy - vy + 1) * VOXEL_SIZE;
                  const style: 'pine' | 'iron' | 'vault' = isVaultDoorId(id)
                    ? 'vault'
                    : id === BLOCK_IDS.IRON_DOOR_CLOSED || id === BLOCK_IDS.IRON_DOOR_OPEN
                      ? 'iron'
                      : 'pine';
                  const isOpen = Boolean(tr.doorOpen);

                  const midVy = vy + Math.floor((topVy - vy) * 0.5);
                  // Detect 3-block wide vault blast doorway: skip center voxel and make 2 symmetrical 1.5-voxel leaves!
                  let leafWidthM = VOXEL_SIZE;
                  if (style === 'vault') {
                    const vW = isVaultDoorId(world.getBlock(vx - 1, midVy, vz));
                    const vE = isVaultDoorId(world.getBlock(vx + 1, midVy, vz));
                    const vN = isVaultDoorId(world.getBlock(vx, midVy, vz - 1));
                    const vS = isVaultDoorId(world.getBlock(vx, midVy, vz + 1));
                    // Skip middle column when sandwiched by two vault door columns
                    if ((vW && vE) || (vN && vS)) continue;
                    // Outer column of a 3-wide vault blast door -> widen leaf to 1.5 voxels so twin leaves meet cleanly
                    if (
                      (vE && isVaultDoorId(world.getBlock(vx + 2, midVy, vz))) ||
                      (vW && isVaultDoorId(world.getBlock(vx - 2, midVy, vz))) ||
                      (vS && isVaultDoorId(world.getBlock(vx, midVy, vz + 2))) ||
                      (vN && isVaultDoorId(world.getBlock(vx, midVy, vz - 2)))
                    ) {
                      leafWidthM = VOXEL_SIZE * 1.5;
                    }
                  }

                  // Determine jamb hinge orientation cleanly across mid-door height
                  const wallW = isWallJamb(vx - 1, midVy, vz);
                  const wallE = isWallJamb(vx + 1, midVy, vz);
                  const wallN = isWallJamb(vx, midVy, vz - 1);
                  const wallS = isWallJamb(vx, midVy, vz + 1);

                  let hingeX = vx * VOXEL_SIZE;
                  const hingeY = vy * VOXEL_SIZE;
                  let hingeZ = (vz + 0.5) * VOXEL_SIZE;
                  let closedAngle = 0;
                  let swingSign = -1; // -1 or +1 * ~88 degrees

                  if (wallE && !wallW) {
                    // Right-hand leaf: hinge on EAST jamb, leaf extends -X (angle = Math.PI) when closed
                    hingeX = (vx + 1) * VOXEL_SIZE;
                    hingeZ = (vz + 0.5) * VOXEL_SIZE;
                    closedAngle = Math.PI;
                    swingSign = -1;
                  } else if (wallW && !wallE) {
                    // Left-hand leaf: hinge on WEST jamb, leaf extends +X (angle = 0) when closed
                    hingeX = vx * VOXEL_SIZE;
                    hingeZ = (vz + 0.5) * VOXEL_SIZE;
                    closedAngle = 0;
                    swingSign = 1;
                  } else if (wallS && !wallN) {
                    // South jamb on E/W doorway: hinge on SOUTH jamb, leaf extends -Z (angle = Math.PI/2)
                    hingeX = (vx + 0.5) * VOXEL_SIZE;
                    hingeZ = (vz + 1) * VOXEL_SIZE;
                    closedAngle = Math.PI * 0.5;
                    swingSign = 1;
                  } else if (wallN && !wallS) {
                    // North jamb on E/W doorway: hinge on NORTH jamb, leaf extends +Z (angle = -Math.PI/2)
                    hingeX = (vx + 0.5) * VOXEL_SIZE;
                    hingeZ = vz * VOXEL_SIZE;
                    closedAngle = -Math.PI * 0.5;
                    swingSign = -1;
                  } else {
                    const doorW = Boolean(getBlockTrait(world.getBlock(vx - 1, midVy, vz))?.isDoor);
                    const doorE = Boolean(getBlockTrait(world.getBlock(vx + 1, midVy, vz))?.isDoor);
                    const doorN = Boolean(getBlockTrait(world.getBlock(vx, midVy, vz - 1))?.isDoor);
                    const doorS = Boolean(getBlockTrait(world.getBlock(vx, midVy, vz + 1))?.isDoor);
                    if (doorN || doorS) {
                      hingeX = (vx + 0.5) * VOXEL_SIZE;
                      hingeZ = doorS ? vz * VOXEL_SIZE : (vz + 1) * VOXEL_SIZE;
                      closedAngle = doorS ? -Math.PI * 0.5 : Math.PI * 0.5;
                      swingSign = doorS ? -1 : 1;
                    } else {
                      hingeX = doorE ? vx * VOXEL_SIZE : (vx + 1) * VOXEL_SIZE;
                      hingeZ = (vz + 0.5) * VOXEL_SIZE;
                      closedAngle = doorE ? 0 : Math.PI;
                      swingSign = doorE ? 1 : -1;
                    }
                  }

                  const openAngle = closedAngle + swingSign * (Math.PI * 0.48);
                  const key = `${vx},${vy},${vz}:${style}:${topVy - vy + 1}:${Math.round(leafWidthM * 100)}`;
                  this.activeIds.add(key);

                  let node = this.leaves.get(key);
                  if (!node) {
                    const pivot = this.createLeafMesh(style, heightM, leafWidthM);
                    pivot.position.set(hingeX, hingeY, hingeZ);
                    pivot.rotation.y = isOpen ? openAngle : closedAngle;
                    this.group.add(pivot);
                    node = {
                      key,
                      vx,
                      vy,
                      vz,
                      pivot,
                      style,
                      closedAngle,
                      openAngle,
                      currentAngle: isOpen ? openAngle : closedAngle,
                      targetOpen: isOpen,
                    };
                    this.leaves.set(key, node);
                  } else {
                    node.pivot.position.set(hingeX, hingeY, hingeZ);
                    node.closedAngle = closedAngle;
                    node.openAngle = openAngle;
                    node.targetOpen = isOpen;
                  }
                }
              }
            }
          }
        }
      }

      for (const [key, node] of this.leaves.entries()) {
        if (!this.activeIds.has(key)) {
          this.group.remove(node.pivot);
          this.leaves.delete(key);
        }
      }
      for (const [key, node] of this.trapdoors.entries()) {
        if (!this.activeTrapIds.has(key)) {
          this.group.remove(node.pivot);
          this.trapdoors.delete(key);
        }
      }
    }

    // Fast, crisp frame-rate-independent door swing (~0.18s full open/close with smooth ease-out!)
    const stepDt = Math.min(0.08, Math.max(0, dt));
    const maxRad = stepDt * 9.5;
    const blend = 1 - Math.exp(-28.0 * stepDt);
    for (const node of this.leaves.values()) {
      const tr = getBlockTrait(world.getBlock(node.vx, node.vy, node.vz));
      if (tr?.isDoor) {
        node.targetOpen = Boolean(tr.doorOpen);
      }
      const target = node.targetOpen ? node.openAngle : node.closedAngle;
      const diff = target - node.currentAngle;
      if (Math.abs(diff) <= 0.012) {
        node.currentAngle = target;
      } else {
        const move = diff * blend;
        node.currentAngle += Math.abs(move) < maxRad ? Math.sign(diff) * Math.min(Math.abs(diff), maxRad) : move;
      }
      node.pivot.rotation.y = node.currentAngle;
    }

    // Smooth animated 2×2 Vault & Wood Trapdoor hatch lid rotation around north hinge!
    for (const node of this.trapdoors.values()) {
      const tr = getBlockTrait(world.getBlock(node.vx, node.vy, node.vz));
      if (tr?.isTrapdoor) {
        node.targetOpen = Boolean(tr.trapdoorOpen);
      }
      const target = node.targetOpen ? -Math.PI * 0.49 : 0;
      const diff = target - node.currentAngle;
      if (Math.abs(diff) <= 0.012) {
        node.currentAngle = target;
      } else {
        const move = diff * blend;
        node.currentAngle += Math.abs(move) < maxRad ? Math.sign(diff) * Math.min(Math.abs(diff), maxRad) : move;
      }
      node.pivot.rotation.x = node.currentAngle;
    }
  }

  dispose(): void {
    this.unitBox.dispose();
    this.handleMat.dispose();
    this.vaultWheelMat.dispose();
    for (const m of Object.values(this.mats)) {
      m.map?.dispose();
      m.dispose();
    }
    this.leaves.clear();
    this.trapdoors.clear();
    this.activeIds.clear();
    this.activeTrapIds.clear();
    this.group.parent?.remove(this.group);
  }
}