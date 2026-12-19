/**
 * Pixel-Textured 3D Furniture & Searchable EFT Container Renderer
 *
 * Renders luggage suitcases, ambulance med cabinets, grocery shelves, gun shop display cases,
 * wooden dressers, military crates, footlockers, radioactive barrels, vault lockers, and beds.
 */

import * as THREE from 'three';
import { WorldContainer } from '../sim/prefabs';
import { applyWorldBoxUVs } from './propsRenderer';

function makePixelMat(baseHex: number, stripeHex: number, roughness = 0.78, metalness = 0.08): THREE.MeshStandardMaterial {
  const c = document.createElement('canvas');
  c.width = 16;
  c.height = 16;
  const ctx = c.getContext('2d');
  if (ctx) {
    const r = (baseHex >> 16) & 255;
    const g = (baseHex >> 8) & 255;
    const b = baseHex & 255;
    const sr = (stripeHex >> 16) & 255;
    const sg = (stripeHex >> 8) & 255;
    const sb = stripeHex & 255;
    for (let y = 0; y < 16; y++) {
      for (let x = 0; x < 16; x++) {
        const edge = x === 0 || x === 15 || y === 0 || y === 15;
        const seam = y === 5 || y === 10;
        const n = (((x * 37 + y * 17) ^ (x * 13)) & 15) - 7;
        const useStripe = edge || seam;
        const cr = Math.max(0, Math.min(255, (useStripe ? sr : r) + n * 2));
        const cg = Math.max(0, Math.min(255, (useStripe ? sg : g) + n * 2));
        const cb = Math.max(0, Math.min(255, (useStripe ? sb : b) + n * 2));
        ctx.fillStyle = `rgb(${cr},${cg},${cb})`;
        ctx.fillRect(x, y, 1, 1);
      }
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestMipmapLinearFilter;
  return new THREE.MeshStandardMaterial({ map: tex, roughness, metalness });
}

export class FurnitureRenderer {
  readonly group = new THREE.Group();
  private readonly meshes = new Map<string, THREE.Group>();
  private readonly containerChunkKeys = new Map<string, string>();
  private readonly mats: Record<string, THREE.MeshStandardMaterial>;
  private readonly boxGeoCache = new Map<string, THREE.BoxGeometry>();

  constructor() {
    this.mats = {
      wood: makePixelMat(0x7c5a3c, 0x4b3420, 0.82, 0.04),
      darkWood: makePixelMat(0x523925, 0x312115, 0.84, 0.04),
      olive: makePixelMat(0x4c583c, 0x2f3825, 0.72, 0.16),
      luggage: makePixelMat(0x3a4854, 0x232c34, 0.68, 0.18),
      med: makePixelMat(0xd4d6d2, 0x9c2e28, 0.48, 0.12),
      steel: makePixelMat(0x596268, 0x353c42, 0.42, 0.55),
      rad: makePixelMat(0xb0962c, 0x242624, 0.52, 0.35),
      cloth: makePixelMat(0x6d695c, 0x4f4c42, 0.92, 0.02),
      bedrollPad: makePixelMat(0x536348, 0x3b4833, 0.92, 0.02),
      bedrollBlanket: makePixelMat(0x8a6d4b, 0x624d34, 0.92, 0.02),
      glass: new THREE.MeshStandardMaterial({
        color: 0x9ab8c0,
        transparent: true,
        opacity: 0.42,
        roughness: 0.15,
        metalness: 0.2,
      }),
    };
  }

  private getBoxGeo(w: number, h: number, d: number): THREE.BoxGeometry {
    const key = `${w.toFixed(3)},${h.toFixed(3)},${d.toFixed(3)}`;
    let geo = this.boxGeoCache.get(key);
    if (!geo) {
      geo = applyWorldBoxUVs(new THREE.BoxGeometry(w, h, d), w, h, d);
      this.boxGeoCache.set(key, geo);
    }
    return geo;
  }

  private buildMesh(c: WorldContainer): THREE.Group {
    const root = new THREE.Group();
    const box = (w: number, h: number, d: number, y: number, mat: THREE.Material, x = 0, z = 0) => {
      const m = new THREE.Mesh(this.getBoxGeo(w, h, d), mat);
      m.position.set(x, y, z);
      m.castShadow = true;
      m.receiveShadow = true;
      root.add(m);
      return m;
    };

    if (c.kind === 'luggage') {
      box(0.68, 0.3, 0.46, 0.15, this.mats.luggage);
      box(0.24, 0.08, 0.06, 0.33, this.mats.steel, 0, 0);
      box(0.08, 0.32, 0.48, 0.16, this.mats.darkWood, -0.22, 0);
      box(0.08, 0.32, 0.48, 0.16, this.mats.darkWood, 0.22, 0);
    } else if (c.kind === 'ambulance_med') {
      box(0.76, 0.88, 0.46, 0.44, this.mats.med);
      box(0.32, 0.08, 0.48, 0.52, this.mats.rad);
      box(0.08, 0.32, 0.48, 0.52, this.mats.rad);
    } else if (c.kind === 'grocery_shelf') {
      box(1.35, 1.45, 0.46, 0.725, this.mats.wood);
      box(1.26, 0.18, 0.36, 0.35, this.mats.olive);
      box(1.26, 0.18, 0.36, 0.82, this.mats.med);
      box(1.26, 0.18, 0.36, 1.24, this.mats.rad);
    } else if (c.kind === 'gun_case') {
      box(1.25, 0.65, 0.54, 0.325, this.mats.darkWood);
      box(1.22, 0.36, 0.5, 0.83, this.mats.glass);
      box(0.92, 0.08, 0.1, 0.72, this.mats.steel);
    } else if (c.kind === 'dresser') {
      box(0.95, 0.86, 0.52, 0.43, this.mats.wood);
      box(0.84, 0.2, 0.04, 0.22, this.mats.darkWood, 0, 0.26);
      box(0.84, 0.2, 0.04, 0.48, this.mats.darkWood, 0, 0.26);
      box(0.84, 0.2, 0.04, 0.72, this.mats.darkWood, 0, 0.26);
    } else if (c.kind === 'footlocker') {
      box(0.92, 0.44, 0.5, 0.22, this.mats.olive);
      box(0.94, 0.06, 0.52, 0.45, this.mats.steel);
    } else if (c.kind === 'vault_locker') {
      box(0.84, 1.72, 0.58, 0.86, this.mats.steel);
      box(0.68, 0.08, 0.05, 1.45, this.mats.rad, 0, 0.29);
    } else if (c.kind === 'rad_barrel') {
      box(0.56, 0.84, 0.56, 0.42, this.mats.rad);
      box(0.6, 0.08, 0.6, 0.82, this.mats.steel);
    } else if (c.kind === 'bed') {
      box(1.05, 0.34, 1.85, 0.22, this.mats.darkWood);
      box(0.98, 0.22, 1.74, 0.45, this.mats.cloth);
      box(0.84, 0.16, 0.38, 0.58, this.mats.med, 0, -0.62);
      box(1.08, 0.84, 0.1, 0.42, this.mats.darkWood, 0, -0.92);
    } else if (c.kind === 'bedroll') {
      // Unrolled canvas survival sleeping bag / bedroll (sleepable [F], pickupable [G] & re-deployable)
      box(0.88, 0.08, 1.82, 0.04, this.mats.bedrollPad);
      box(0.82, 0.09, 1.32, 0.10, this.mats.bedrollBlanket, 0, 0.16);
      // Rolled canvas bolster pillow + tie straps at head end
      box(0.76, 0.18, 0.28, 0.13, this.mats.cloth, 0, -0.72);
      box(0.08, 0.20, 0.30, 0.13, this.mats.darkWood, -0.22, -0.72);
      box(0.08, 0.20, 0.30, 0.13, this.mats.darkWood, 0.22, -0.72);
    } else if (c.kind === 'couch') {
      // Frontier living room upholstered sofa with backrest, armrests & throw cushion
      box(1.68, 0.26, 0.78, 0.2, this.mats.darkWood);
      box(1.58, 0.18, 0.72, 0.38, this.mats.cloth, 0, 0.04);
      box(1.68, 0.56, 0.18, 0.62, this.mats.cloth, 0, -0.3);
      box(0.16, 0.42, 0.78, 0.44, this.mats.darkWood, -0.78, 0);
      box(0.16, 0.42, 0.78, 0.44, this.mats.darkWood, 0.78, 0);
      box(0.32, 0.22, 0.16, 0.56, this.mats.olive, -0.45, -0.14);
    } else if (c.kind === 'coffee_table') {
      // Low timber coffee table with 4 corner legs
      box(1.12, 0.08, 0.64, 0.38, this.mats.wood);
      box(0.08, 0.36, 0.08, 0.18, this.mats.darkWood, -0.48, -0.24);
      box(0.08, 0.36, 0.08, 0.18, this.mats.darkWood, 0.48, -0.24);
      box(0.08, 0.36, 0.08, 0.18, this.mats.darkWood, -0.48, 0.24);
      box(0.08, 0.36, 0.08, 0.18, this.mats.darkWood, 0.48, 0.24);
    } else {
      // Supply crate / table
      box(0.74, 0.62, 0.74, 0.31, this.mats.wood);
      box(0.78, 0.08, 0.78, 0.6, this.mats.darkWood);
    }

    root.position.set(c.x, c.y, c.z);
    root.rotation.y = c.yaw;
    return root;
  }

  sync(containers: WorldContainer[], isSubchunkReady?: (cx: number, cy: number, cz: number) => boolean): void {
    const alive = new Set<string>();
    for (const c of containers) {
      alive.add(c.id);
      let g = this.meshes.get(c.id);
      if (!g) {
        g = this.buildMesh(c);
        this.meshes.set(c.id, g);
        this.group.add(g);
      }
      g.position.set(c.x, c.y, c.z);
      const cx = Math.floor(c.x / 8);
      const cy = Math.floor(c.y / 8);
      const cz = Math.floor(c.z / 8);
      this.containerChunkKeys.set(c.id, `${cx},${cy},${cz}`);
      if (isSubchunkReady) {
        g.visible = isSubchunkReady(cx, cy, cz);
      }
    }
    for (const [id, g] of this.meshes) {
      if (!alive.has(id)) {
        this.group.remove(g);
        this.meshes.delete(id);
        this.containerChunkKeys.delete(id);
      }
    }
  }

  /** Fast visibility pass when subchunks finish meshing or get evicted (eliminates floating furniture). */
  updateVisibility(isSubchunkReady: (cx: number, cy: number, cz: number) => boolean): void {
    for (const [id, g] of this.meshes) {
      const ck = this.containerChunkKeys.get(id);
      if (!ck) continue;
      const parts = ck.split(',');
      const cx = Number(parts[0]);
      const cy = Number(parts[1]);
      const cz = Number(parts[2]);
      g.visible = isSubchunkReady(cx, cy, cz);
    }
  }

  dispose(): void {
    for (const g of this.boxGeoCache.values()) g.dispose();
    this.boxGeoCache.clear();
    for (const m of Object.values(this.mats)) {
      if (m.map) m.map.dispose();
      m.dispose();
    }
    this.meshes.clear();
    this.containerChunkKeys.clear();
  }
}
