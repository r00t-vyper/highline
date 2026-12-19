/**
 * Bespoke 3×2×2 Voxel-Scale (1.5m wide × 1.0m tall × 1.0m deep) 3D Workbench Renderer
 *
 * Each crafting bench type renders its own detailed procedural pixel-art 3D station
 * facing outward according to voxel facing (0=N/-Z, 1=S/+Z, 2=E/+X, 3=W/-X), with
 * accurate matching 3×2×2 collision boxes for `syncExtraColliders()`.
 */

import * as THREE from 'three';
import { BLOCK_IDS } from '../sim/catalog';
import { SolidColliderBox, VOXEL_SIZE } from '../sim/voxelWorld';

export type WorkbenchKind = 'carpentry' | 'smithing' | 'reloading' | 'cooking';

export interface PlacedWorkbench {
  key: string;
  vx: number;
  vy: number;
  vz: number;
  kind: WorkbenchKind;
  /** 0 = front faces -Z (North), 1 = front faces +Z (South), 2 = front faces +X (East), 3 = front faces -X (West) */
  facing: 0 | 1 | 2 | 3;
}

export function blockIdToWorkbenchKind(blockId: number): WorkbenchKind | null {
  if (blockId === BLOCK_IDS.CARPENTRY_BENCH) return 'carpentry';
  if (blockId === BLOCK_IDS.SMITHING_FORGE) return 'smithing';
  if (blockId === BLOCK_IDS.RELOADING_BENCH) return 'reloading';
  if (blockId === BLOCK_IDS.COOKING_HERBAL_BENCH) return 'cooking';
  return null;
}

/** Converts player yaw (looking along -sin(yaw), -cos(yaw)) so bench front ALWAYS faces toward player. */
export function computeFacingTowardPlayer(playerYaw: number): 0 | 1 | 2 | 3 {
  // Vector FROM bench TOWARD player is (+sin(yaw), +cos(yaw))
  const toPlayerX = Math.sin(playerYaw);
  const toPlayerZ = Math.cos(playerYaw);
  if (Math.abs(toPlayerZ) >= Math.abs(toPlayerX)) {
    return toPlayerZ >= 0 ? 1 : 0; // +Z South : -Z North
  }
  return toPlayerX >= 0 ? 2 : 3; // +X East : -X West
}

function facingToYaw(facing: 0 | 1 | 2 | 3): number {
  // Local bench front faces +Z
  if (facing === 1) return 0;
  if (facing === 0) return Math.PI;
  if (facing === 2) return Math.PI * 0.5;
  return -Math.PI * 0.5;
}

function makePixelWoodMat(hex: number, grainHex: number, rough = 0.84): THREE.MeshStandardMaterial {
  const c = document.createElement('canvas');
  c.width = 16;
  c.height = 16;
  const ctx = c.getContext('2d');
  if (ctx) {
    const r = (hex >> 16) & 255;
    const g = (hex >> 8) & 255;
    const b = hex & 255;
    const gr = (grainHex >> 16) & 255;
    const gg = (grainHex >> 8) & 255;
    const gb = grainHex & 255;
    for (let y = 0; y < 16; y++) {
      for (let x = 0; x < 16; x++) {
        const line = y % 4 === 0 ? 0.25 : 0;
        const n = (((x * 19 + y * 37) & 7) - 3) * 0.025;
        const t = Math.max(0, Math.min(1, line + Math.abs(n)));
        const cr = Math.round(r * (1 - t) + gr * t);
        const cg = Math.round(g * (1 - t) + gg * t);
        const cb = Math.round(b * (1 - t) + gb * t);
        ctx.fillStyle = `rgb(${cr},${cg},${cb})`;
        ctx.fillRect(x, y, 1, 1);
      }
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestMipmapLinearFilter;
  return new THREE.MeshStandardMaterial({ map: tex, roughness: rough, metalness: 0.05 });
}

export class WorkbenchSceneRenderer {
  readonly group = new THREE.Group();
  private readonly meshes = new Map<string, THREE.Group>();
  private readonly geoCache = new Map<string, THREE.BoxGeometry>();
  private readonly mats: Record<string, THREE.Material>;
  private readonly emberMats: THREE.MeshStandardMaterial[] = [];

  constructor() {
    const emberMat = new THREE.MeshStandardMaterial({
      color: 0xff6b24,
      emissive: 0xff4512,
      emissiveIntensity: 1.5,
      roughness: 0.85,
    });
    this.emberMats.push(emberMat);

    this.mats = {
      pine: makePixelWoodMat(0x8d633f, 0x5c3e24, 0.86),
      darkWood: makePixelWoodMat(0x523722, 0x332214, 0.9),
      butcherBlock: makePixelWoodMat(0xb68a5c, 0x865d38, 0.72),
      steel: new THREE.MeshStandardMaterial({ color: 0x59626a, roughness: 0.44, metalness: 0.72 }),
      ironDark: new THREE.MeshStandardMaterial({ color: 0x2c3035, roughness: 0.56, metalness: 0.78 }),
      brick: makePixelWoodMat(0x7c3e32, 0x4f2b24, 0.92),
      brass: new THREE.MeshStandardMaterial({ color: 0xc29b45, roughness: 0.34, metalness: 0.82 }),
      copper: new THREE.MeshStandardMaterial({ color: 0xb86d43, roughness: 0.38, metalness: 0.76 }),
      redPaint: new THREE.MeshStandardMaterial({ color: 0x8e2e26, roughness: 0.55, metalness: 0.35 }),
      herbGreen: new THREE.MeshStandardMaterial({ color: 0x4e7442, roughness: 0.9, metalness: 0.02 }),
      crateGreen: new THREE.MeshStandardMaterial({ color: 0x4f5f42, roughness: 0.84, metalness: 0.08 }),
      ember: emberMat,
      stone: makePixelWoodMat(0x6e7173, 0x494b4d, 0.94),
    };
  }

  private box(w: number, h: number, d: number, x: number, y: number, z: number, mat: THREE.Material, rx = 0, ry = 0, rz = 0): THREE.Mesh {
    const key = `${w.toFixed(3)}_${h.toFixed(3)}_${d.toFixed(3)}`;
    let geo = this.geoCache.get(key);
    if (!geo) {
      geo = new THREE.BoxGeometry(w, h, d);
      this.geoCache.set(key, geo);
    }
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    if (rx || ry || rz) m.rotation.set(rx, ry, rz);
    m.castShadow = true;
    m.receiveShadow = true;
    return m;
  }

  private buildBenchModel(kind: WorkbenchKind): THREE.Group {
    const root = new THREE.Group();
    // Exact 3 × 2 × 2 half-voxel footprint = 1.50m wide (X) × 1.00m tall (Y) × 1.00m deep (Z)
    if (kind === 'carpentry') {
      // Heavy sawhorse carpenter bench with plank top, tool shelf, wood vise & hand saw
      root.add(this.box(1.48, 0.10, 0.96, 0, 0.92, 0, this.mats.pine));
      // 4 sturdy timber legs
      for (const lx of [-0.62, 0.62]) {
        for (const lz of [-0.36, 0.36]) {
          root.add(this.box(0.11, 0.88, 0.11, lx, 0.44, lz, this.mats.darkWood));
        }
      }
      // Lower cross shelf with stacked lumber
      root.add(this.box(1.30, 0.06, 0.72, 0, 0.28, 0, this.mats.darkWood));
      root.add(this.box(0.76, 0.10, 0.22, -0.18, 0.36, 0, this.mats.pine));
      root.add(this.box(0.68, 0.08, 0.20, -0.20, 0.45, 0.04, this.mats.butcherBlock));
      // Front wood vise & iron screw handle
      root.add(this.box(0.28, 0.18, 0.12, -0.44, 0.80, 0.50, this.mats.darkWood));
      root.add(this.box(0.06, 0.06, 0.14, -0.44, 0.80, 0.57, this.mats.ironDark));
      // Back tool pegboard strip
      root.add(this.box(1.44, 0.36, 0.06, 0, 1.15, -0.43, this.mats.darkWood));
      // Resting saw & wooden mallet on tabletop
      root.add(this.box(0.42, 0.03, 0.10, 0.26, 0.99, 0.08, this.mats.steel, 0, 0.25, 0));
      root.add(this.box(0.12, 0.05, 0.11, 0.49, 1.00, 0.14, this.mats.darkWood, 0, 0.25, 0));
      root.add(this.box(0.18, 0.09, 0.10, -0.22, 1.01, -0.05, this.mats.butcherBlock));
      root.add(this.box(0.04, 0.04, 0.26, -0.22, 1.00, 0.10, this.mats.darkWood));
    } else if (kind === 'smithing') {
      // Brick blacksmith forge with glowing coal bed, side anvil & stone chimney back
      root.add(this.box(0.92, 0.72, 0.94, -0.26, 0.36, 0, this.mats.brick));
      root.add(this.box(0.96, 0.09, 0.98, -0.26, 0.76, 0, this.mats.stone));
      // Recessed glowing ember pit
      const coals = this.box(0.56, 0.10, 0.50, -0.26, 0.82, 0.04, this.mats.ember);
      coals.castShadow = false;
      root.add(coals);
      // Forge hood & short chimney stack
      root.add(this.box(0.84, 0.24, 0.38, -0.26, 1.08, -0.28, this.mats.ironDark));
      root.add(this.box(0.42, 0.46, 0.36, -0.26, 1.40, -0.30, this.mats.ironDark));
      // Heavy timber stump & forged iron anvil beside hearth
      root.add(this.box(0.44, 0.52, 0.48, 0.48, 0.26, 0.02, this.mats.darkWood));
      root.add(this.box(0.36, 0.14, 0.24, 0.48, 0.59, 0.02, this.mats.ironDark));
      root.add(this.box(0.52, 0.14, 0.18, 0.46, 0.73, 0.02, this.mats.steel));
      root.add(this.box(0.18, 0.09, 0.12, 0.14, 0.72, 0.02, this.mats.steel));
    } else if (kind === 'reloading') {
      // Tactical steel ammo reloading station with progressive press, brass trays & ammo cans
      root.add(this.box(1.48, 0.09, 0.94, 0, 0.92, 0, this.mats.steel));
      for (const lx of [-0.66, 0.66]) {
        for (const lz of [-0.38, 0.38]) {
          root.add(this.box(0.09, 0.88, 0.09, lx, 0.44, lz, this.mats.ironDark));
        }
      }
      root.add(this.box(1.36, 0.05, 0.74, 0, 0.26, 0, this.mats.ironDark));
      // Olive military ammo cans on lower shelf
      root.add(this.box(0.32, 0.22, 0.20, -0.38, 0.40, 0.05, this.mats.crateGreen));
      root.add(this.box(0.32, 0.22, 0.20, 0.02, 0.40, 0.05, this.mats.crateGreen));
      // Red progressive reloading press mounted on right front
      root.add(this.box(0.18, 0.42, 0.18, 0.46, 1.16, 0.24, this.mats.redPaint));
      root.add(this.box(0.06, 0.36, 0.06, 0.56, 1.24, 0.38, this.mats.steel, -0.45, 0, 0));
      root.add(this.box(0.08, 0.08, 0.08, 0.56, 1.40, 0.46, this.mats.ironDark));
      // Brass shell tray & powder hopper
      root.add(this.box(0.42, 0.06, 0.26, -0.26, 0.99, 0.12, this.mats.brass));
      root.add(this.box(0.14, 0.28, 0.14, 0.12, 1.10, -0.18, this.mats.redPaint));
      // Back parts organizer rail
      root.add(this.box(1.42, 0.28, 0.10, 0, 1.10, -0.40, this.mats.ironDark));
    } else {
      // Cooking & Herbal Bench: butcher-block prep table, cast-iron camp stove, copper pot & herbs
      root.add(this.box(1.48, 0.10, 0.96, 0, 0.92, 0, this.mats.butcherBlock));
      for (const lx of [-0.64, 0.64]) {
        for (const lz of [-0.36, 0.36]) {
          root.add(this.box(0.10, 0.88, 0.10, lx, 0.44, lz, this.mats.pine));
        }
      }
      root.add(this.box(1.32, 0.05, 0.72, 0, 0.28, 0, this.mats.pine));
      // Cast-iron twin stove grate on left side
      root.add(this.box(0.62, 0.12, 0.56, -0.34, 1.03, -0.04, this.mats.ironDark));
      // Copper stew pot + lid on stove
      root.add(this.box(0.32, 0.24, 0.32, -0.36, 1.21, -0.04, this.mats.copper));
      root.add(this.box(0.34, 0.05, 0.34, -0.36, 1.35, -0.04, this.mats.brass));
      // Herbal drying rack & green bundle on right
      root.add(this.box(0.06, 0.48, 0.06, 0.16, 1.20, -0.34, this.mats.darkWood));
      root.add(this.box(0.06, 0.48, 0.06, 0.62, 1.20, -0.34, this.mats.darkWood));
      root.add(this.box(0.54, 0.05, 0.06, 0.39, 1.42, -0.34, this.mats.darkWood));
      root.add(this.box(0.14, 0.22, 0.12, 0.28, 1.28, -0.34, this.mats.herbGreen));
      root.add(this.box(0.14, 0.20, 0.12, 0.48, 1.29, -0.34, this.mats.herbGreen));
      // Wooden cutting board
      root.add(this.box(0.42, 0.04, 0.32, 0.38, 0.99, 0.18, this.mats.pine));
    }
    return root;
  }

  sync(benches: ReadonlyArray<PlacedWorkbench>): void {
    const alive = new Set<string>();
    for (let i = 0; i < benches.length; i++) {
      const b = benches[i];
      alive.add(b.key);
      let g = this.meshes.get(b.key);
      if (!g) {
        g = this.buildBenchModel(b.kind);
        g.userData.kind = b.kind;
        this.meshes.set(b.key, g);
        this.group.add(g);
      }
      g.position.set((b.vx + 0.5) * VOXEL_SIZE, b.vy * VOXEL_SIZE, (b.vz + 0.5) * VOXEL_SIZE);
      g.rotation.y = facingToYaw(b.facing);
    }
    for (const [key, g] of this.meshes) {
      if (!alive.has(key)) {
        this.group.remove(g);
        this.meshes.delete(key);
      }
    }
  }

  update(elapsedSec: number): void {
    const pulse = 1.25 + Math.sin(elapsedSec * 5.2) * 0.28 + Math.sin(elapsedSec * 11.7) * 0.14;
    for (const m of this.emberMats) m.emissiveIntensity = pulse;
  }

  static buildColliders(benches: ReadonlyArray<PlacedWorkbench>): SolidColliderBox[] {
    const out: SolidColliderBox[] = [];
    for (let i = 0; i < benches.length; i++) {
      const b = benches[i];
      const cx = (b.vx + 0.5) * VOXEL_SIZE;
      const cz = (b.vz + 0.5) * VOXEL_SIZE;
      const minY = b.vy * VOXEL_SIZE;
      const maxY = minY + 1.0;
      const alongX = b.facing === 0 || b.facing === 1;
      const halfX = alongX ? 0.74 : 0.49;
      const halfZ = alongX ? 0.49 : 0.74;
      out.push({
        minX: cx - halfX,
        maxX: cx + halfX,
        minY,
        maxY,
        minZ: cz - halfZ,
        maxZ: cz + halfZ,
      });
    }
    return out;
  }

  dispose(): void {
    for (const g of this.geoCache.values()) g.dispose();
    this.geoCache.clear();
    for (const m of Object.values(this.mats)) {
      if ((m as THREE.MeshStandardMaterial).map) (m as THREE.MeshStandardMaterial).map!.dispose();
      m.dispose();
    }
    this.meshes.clear();
  }
}
