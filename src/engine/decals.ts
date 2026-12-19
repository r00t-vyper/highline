/**
 * Pixel-Matched Surface Decals (Blood Splatters + Dynamic Nailed Building Wall Art/Pages)
 * & Organic Pixel-Art Screen Blood Overlay Generator
 *
 * All decals are generated at exact crisp pixel-art density matching the 16x16 / 32x32
 * .wytex voxel aesthetic (NearestFilter) so there is zero style clash.
 */

import * as THREE from 'three';
import { ImpactMaterialKind, MATERIAL_IMPACT_SPECS } from '../sim/materialImpact';
import { WallDecalPlacement } from '../sim/worldGen';

export interface ActiveBloodDecal {
  mesh: THREE.Mesh;
  age: number;
}

interface ActiveImpactDecal {
  mesh: THREE.Mesh;
  age: number;
  maxAge: number;
  baseOpacity: number;
}

const MAX_BLOOD_DECALS = 64;
const MAX_IMPACT_DECALS = 96;

function makePixelTexture(size: number, draw: (ctx: CanvasRenderingContext2D, s: number) => void): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.imageSmoothingEnabled = false;
    draw(ctx, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

function buildBloodDecalTextures(): THREE.CanvasTexture[] {
  const variants: THREE.CanvasTexture[] = [];
  for (let v = 0; v < 4; v++) {
    const tex = makePixelTexture(16, (ctx) => {
      ctx.clearRect(0, 0, 16, 16);
      const seed = (v + 1) * 9173;
      const hash = (x: number, y: number) => {
        let h = (x * 374761 + y * 668265 + seed) | 0;
        h = Math.imul(h ^ (h >>> 13), 1274126177);
        return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
      };
      for (let y = 0; y < 16; y++) {
        for (let x = 0; x < 16; x++) {
          const dx = (x - 7.5) / 6.8;
          const dy = (y - 7.5) / 6.8;
          const dist = Math.hypot(dx, dy);
          const n = hash(x, y);
          // Irregular spatter core + streaked drips downward + scattered droplets
          const drip = Math.abs(x - (6 + v * 2)) <= 1 && y > 7 && y < 14 && n > 0.35;
          const core = dist < 0.62 + (n - 0.5) * 0.42;
          const droplet = dist < 1.05 && n > 0.87;
          if (core || drip || droplet) {
            const darkCore = dist < 0.38 || (drip && y > 11);
            const r = darkCore ? 78 : 124 + Math.floor(n * 24);
            const g = darkCore ? 12 : 18;
            const b = darkCore ? 14 : 20;
            const a = core ? 0.94 : drip ? 0.88 : 0.78;
            ctx.fillStyle = `rgba(${r},${g},${b},${a})`;
            ctx.fillRect(x, y, 1, 1);
          }
        }
      }
    });
    variants.push(tex);
  }
  return variants;
}

function buildBulletDecalTextures(): THREE.CanvasTexture[] {
  const variants: THREE.CanvasTexture[] = [];
  for (let v = 0; v < 3; v++) {
    variants.push(
      makePixelTexture(16, (ctx) => {
        ctx.clearRect(0, 0, 16, 16);
        const seed = (v + 1) * 4327;
        const hash = (x: number, y: number) => {
          let h = (x * 19349663 + y * 83492791 + seed) | 0;
          h = Math.imul(h ^ (h >>> 13), 1274126177);
          return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
        };
        for (let y = 0; y < 16; y++) {
          for (let x = 0; x < 16; x++) {
            const dx = (x - 7.5) / 5.5;
            const dy = (y - 7.5) / 5.5;
            const d = Math.hypot(dx, dy);
            const n = hash(x, y);
            // Deep crater core + chipped radial rim + faint scorch ring
            if (d < 0.34 + n * 0.14) {
              ctx.fillStyle = 'rgba(20,20,20,0.96)';
              ctx.fillRect(x, y, 1, 1);
            } else if (d < 0.64 + n * 0.24) {
              ctx.fillStyle = n > 0.45 ? 'rgba(92,92,92,0.88)' : 'rgba(155,155,155,0.75)';
              ctx.fillRect(x, y, 1, 1);
            } else if (d < 1.02 && (Math.abs(dx) < 0.18 || Math.abs(dy) < 0.18 || n > 0.84)) {
              ctx.fillStyle = 'rgba(220,220,220,0.52)';
              ctx.fillRect(x, y, 1, 1);
            }
          }
        }
      }),
    );
  }
  return variants;
}

function buildMeleeDecalTextures(): THREE.CanvasTexture[] {
  const variants: THREE.CanvasTexture[] = [];
  for (let v = 0; v < 2; v++) {
    variants.push(
      makePixelTexture(16, (ctx) => {
        ctx.clearRect(0, 0, 16, 16);
        // HL2-style diagonal crowbar/blade gash with dark groove + bright scraped lip
        const flip = v === 1;
        for (let i = 2; i <= 13; i++) {
          const x = flip ? 15 - i : i;
          const y = i;
          ctx.fillStyle = 'rgba(24,24,24,0.95)';
          ctx.fillRect(x, y, 2, 1);
          if (i >= 4 && i <= 11) {
            ctx.fillStyle = 'rgba(72,72,72,0.86)';
            ctx.fillRect(x + (flip ? -1 : 1), y - 1, 1, 1);
            ctx.fillStyle = 'rgba(235,235,235,0.68)';
            ctx.fillRect(x + (flip ? 1 : -1), y + 1, 1, 1);
          }
        }
        // Subtle chip flecks alongside gouge
        ctx.fillStyle = 'rgba(190,190,190,0.58)';
        ctx.fillRect(v === 0 ? 5 : 10, 10, 1, 1);
        ctx.fillRect(v === 0 ? 11 : 4, 5, 1, 1);
      }),
    );
  }
  return variants;
}

function buildWallDecalTexture(kind: WallDecalPlacement['kind']): THREE.CanvasTexture {
  return makePixelTexture(32, (ctx) => {
    ctx.clearRect(0, 0, 32, 32);

    if (kind === 'note') {
      // Torn parchment page nailed to timber wall with iron tack + dark ink lines
      ctx.fillStyle = '#d8cba8';
      ctx.fillRect(5, 3, 22, 26);
      ctx.fillStyle = '#c2b38c';
      ctx.fillRect(5, 27, 22, 2);
      ctx.fillRect(25, 3, 2, 26);
      // Corner fold / tear
      ctx.clearRect(24, 3, 3, 3);
      ctx.fillStyle = '#a89974';
      ctx.fillRect(23, 5, 2, 2);
      // Iron nail at top center
      ctx.fillStyle = '#33363b';
      ctx.fillRect(15, 4, 2, 2);
      ctx.fillStyle = '#777c85';
      ctx.fillRect(15, 4, 1, 1);
      // Handwritten ink lines
      ctx.fillStyle = '#2d241c';
      ctx.fillRect(8, 8, 13, 2);
      for (let row = 12; row <= 24; row += 3) {
        ctx.fillRect(8, row, 10 + ((row * 7) % 7), 1);
      }
      // Subtle blood smudge on edge
      ctx.fillStyle = 'rgba(116,24,22,0.75)';
      ctx.fillRect(21, 20, 4, 4);
      ctx.fillRect(22, 24, 2, 2);
      return;
    }

    if (kind === 'painting') {
      // Framed Wyoming Rockies landscape painting (dark walnut frame + mountains + golden sky + pines)
      ctx.fillStyle = '#472f1d';
      ctx.fillRect(1, 3, 30, 26);
      ctx.fillStyle = '#6d4a2d';
      ctx.fillRect(2, 4, 28, 24);
      // Sky gradient inside painting
      ctx.fillStyle = '#3c618a';
      ctx.fillRect(4, 6, 24, 6);
      ctx.fillStyle = '#df9f64';
      ctx.fillRect(4, 12, 24, 5);
      // Sun disc
      ctx.fillStyle = '#ffe9ae';
      ctx.fillRect(20, 9, 3, 3);
      // Mountain silhouettes
      ctx.fillStyle = '#4b5668';
      for (let i = 0; i < 8; i++) {
        ctx.fillRect(5 + i, 17 - Math.min(i, 7 - i), 1, Math.min(i, 7 - i) + 2);
        ctx.fillRect(13 + i, 17 - Math.min(i + 1, 8 - i), 1, Math.min(i + 1, 8 - i) + 2);
      }
      // Snow peaks
      ctx.fillStyle = '#e2e6ea';
      ctx.fillRect(8, 13, 2, 2);
      ctx.fillRect(16, 12, 3, 2);
      // Pine valley foreground
      ctx.fillStyle = '#2b4730';
      ctx.fillRect(4, 18, 24, 8);
      ctx.fillStyle = '#4b748a';
      ctx.fillRect(12, 20, 6, 6);
      return;
    }

    if (kind === 'poster') {
      // Weathered Frontier Quarantine / Missing Notice Poster
      ctx.fillStyle = '#cbb98e';
      ctx.fillRect(3, 2, 26, 28);
      ctx.fillStyle = '#8b241d';
      ctx.fillRect(4, 3, 24, 6);
      // Header bars
      ctx.fillStyle = '#efe6d0';
      ctx.fillRect(7, 5, 18, 2);
      // Silhouette emblem
      ctx.fillStyle = '#3a3228';
      ctx.fillRect(11, 11, 10, 9);
      ctx.fillStyle = '#cbb98e';
      ctx.fillRect(13, 13, 6, 5);
      // Caption stripes
      ctx.fillStyle = '#2b241d';
      ctx.fillRect(6, 22, 20, 2);
      ctx.fillRect(8, 26, 16, 2);
      // 4 corner nails
      ctx.fillStyle = '#3d4147';
      ctx.fillRect(4, 3, 1, 1);
      ctx.fillRect(27, 3, 1, 1);
      ctx.fillRect(4, 28, 1, 1);
      ctx.fillRect(27, 28, 1, 1);
      return;
    }

    if (kind === 'map') {
      // Topographic Wyoming Valley Map pinned to lookout wall
      ctx.fillStyle = '#d4c8a6';
      ctx.fillRect(2, 3, 28, 26);
      ctx.fillStyle = '#5a7852';
      ctx.fillRect(4, 5, 11, 11);
      ctx.fillStyle = '#8f7d58';
      ctx.fillRect(15, 5, 13, 11);
      ctx.fillStyle = '#a25c42';
      ctx.fillRect(15, 16, 13, 11);
      ctx.fillStyle = '#6f8564';
      ctx.fillRect(4, 16, 11, 11);
      // Wind River blue ribbon
      ctx.fillStyle = '#3f7696';
      for (let y = 5; y < 27; y++) {
        const rx = 14 + Math.round(Math.sin(y * 0.3) * 2);
        ctx.fillRect(rx, y, 2, 1);
      }
      // Red pushpins marking watch towers
      ctx.fillStyle = '#c42b23';
      ctx.fillRect(7, 8, 2, 2);
      ctx.fillRect(23, 22, 2, 2);
      ctx.fillRect(18, 8, 2, 2);
      return;
    }

    // 'warning' — Yellow/black radiation & quarantine metal plate
    ctx.fillStyle = '#c9a032';
    ctx.fillRect(2, 4, 28, 24);
    ctx.fillStyle = '#1f1d1b';
    ctx.fillRect(3, 5, 26, 2);
    ctx.fillRect(3, 25, 26, 2);
    // Trefoil hazard icon in center
    ctx.fillRect(14, 14, 4, 4);
    ctx.fillRect(10, 10, 4, 4);
    ctx.fillRect(18, 10, 4, 4);
    ctx.fillRect(14, 19, 4, 4);
  });
}

let cachedOverlayUrl: string | null = null;

/**
 * Generates an organic pixel-art blood splatter screen vignette overlay (matched to voxel pixel grid)
 * so taking damage displays realistic stylized pixel-blood droplets rather than a generic red box!
 */
export function createPixelBloodOverlayDataUrl(): string {
  if (cachedOverlayUrl) return cachedOverlayUrl;
  const w = 160;
  const h = 100;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';
  ctx.clearRect(0, 0, w, h);

  const hash = (x: number, y: number) => {
    let n = (x * 374761 + y * 668265 + 430720) | 0;
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  };

  // Edge splatter vignette + scattered directional droplets near corners
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const nx = (x / w) * 2 - 1;
      const ny = (y / h) * 2 - 1;
      const edge = Math.hypot(nx * 0.92, ny * 1.05);
      const r = hash(x, y);
      const n2 = hash(x >> 1, y >> 1);
      if (edge > 0.72) {
        const intensity = Math.min(1, (edge - 0.72) / 0.58);
        if (r < intensity * 0.85 || n2 < intensity * 0.6) {
          const dark = edge > 1.05 || r < 0.3;
          const red = dark ? 92 : 148;
          const grn = dark ? 8 : 18;
          const blu = dark ? 10 : 18;
          const alpha = Math.min(0.88, intensity * (0.55 + n2 * 0.45));
          ctx.fillStyle = `rgba(${red},${grn},${blu},${alpha.toFixed(2)})`;
          ctx.fillRect(x, y, 1, 1);
        }
      }
    }
  }

  // Distinct pixel blood splatter bursts near screen corners
  const bursts = [
    { cx: 18, cy: 16, r: 9 },
    { cx: 142, cy: 18, r: 8 },
    { cx: 24, cy: 84, r: 10 },
    { cx: 136, cy: 80, r: 11 },
    { cx: 82, cy: 8, r: 6 },
  ];
  for (const b of bursts) {
    for (let dy = -b.r; dy <= b.r + 6; dy++) {
      for (let dx = -b.r; dx <= b.r; dx++) {
        const d = Math.hypot(dx, dy);
        const hVal = hash(b.cx + dx, b.cy + dy);
        const isDrip = Math.abs(dx) <= 1 && dy > 0 && dy < b.r + 5 && hVal > 0.35;
        if (d < b.r * (0.45 + hVal * 0.55) || isDrip) {
          ctx.fillStyle = d < b.r * 0.4 ? 'rgba(84,10,12,0.92)' : 'rgba(138,16,18,0.82)';
          ctx.fillRect(b.cx + dx, b.cy + dy, 1, 1);
        }
      }
    }
  }

  cachedOverlayUrl = canvas.toDataURL('image/png');
  return cachedOverlayUrl;
}

export class WorldDecalManager {
  readonly group = new THREE.Group();
  private readonly wallGroup = new THREE.Group();
  private readonly bloodGroup = new THREE.Group();
  private readonly bloodTextures: THREE.CanvasTexture[];
  private readonly bulletDecalTextures: THREE.CanvasTexture[];
  private readonly meleeDecalTextures: THREE.CanvasTexture[];
  private readonly footprintTex: THREE.CanvasTexture;
  private readonly wallTextures: Record<WallDecalPlacement['kind'], THREE.CanvasTexture>;
  private readonly wallMats: Record<WallDecalPlacement['kind'], THREE.MeshStandardMaterial>;
  private readonly seenWallKeys = new Set<string>();
  private readonly bloodGeo = new THREE.PlaneGeometry(0.46, 0.46);
  private readonly impactGeo = new THREE.PlaneGeometry(1, 1);
  private readonly footprintGeo = new THREE.PlaneGeometry(0.24, 0.34);
  private readonly wallGeo = new THREE.PlaneGeometry(0.68, 0.68);
  private readonly bloodPool: ActiveBloodDecal[] = [];
  private readonly impactPool: ActiveImpactDecal[] = [];
  private readonly footprintPool: Array<{ mesh: THREE.Mesh; age: number; maxAge: number; baseOpacity: number }> = [];
  private readonly tireTrackPool: THREE.Mesh[] = [];
  private readonly tireTrackTex: THREE.CanvasTexture;
  private readonly pawPrintTex: THREE.CanvasTexture;
  private readonly tireTrackGeo = new THREE.PlaneGeometry(0.28, 0.48);
  private bloodCursor = 0;
  private impactCursor = 0;
  private footCursor = 0;
  private trackCursor = 0;

  constructor(scene: THREE.Scene) {
    this.bloodTextures = buildBloodDecalTextures();
    this.bulletDecalTextures = buildBulletDecalTextures();
    this.meleeDecalTextures = buildMeleeDecalTextures();
    this.footprintTex = makePixelTexture(16, (ctx) => {
      ctx.clearRect(0, 0, 16, 16);
      // Crisp boot sole tread pattern (heel + forefoot lugs)
      ctx.fillStyle = 'rgba(255,255,255,0.78)';
      ctx.fillRect(5, 2, 6, 6);
      ctx.fillRect(6, 9, 4, 4);
      ctx.fillStyle = 'rgba(170,170,170,0.45)';
      ctx.fillRect(5, 4, 6, 1);
      ctx.fillRect(5, 6, 6, 1);
      ctx.fillRect(6, 11, 4, 1);
    });
    this.pawPrintTex = makePixelTexture(16, (ctx) => {
      ctx.clearRect(0, 0, 16, 16);
      ctx.fillStyle = 'rgba(255,255,255,0.72)';
      ctx.fillRect(6, 8, 4, 4);
      ctx.fillRect(4, 5, 2, 2);
      ctx.fillRect(7, 3, 2, 2);
      ctx.fillRect(10, 5, 2, 2);
    });
    this.tireTrackTex = makePixelTexture(16, (ctx) => {
      ctx.clearRect(0, 0, 16, 16);
      ctx.fillStyle = 'rgba(255,255,255,0.65)';
      for (let y = 0; y < 16; y += 4) {
        ctx.fillRect(5, y, 6, 2);
        ctx.fillRect(4, y + 1, 8, 1);
      }
    });
    this.wallTextures = {
      note: buildWallDecalTexture('note'),
      painting: buildWallDecalTexture('painting'),
      poster: buildWallDecalTexture('poster'),
      map: buildWallDecalTexture('map'),
      warning: buildWallDecalTexture('warning'),
    };
    const makeWallMat = (kind: WallDecalPlacement['kind']): THREE.MeshStandardMaterial =>
      new THREE.MeshStandardMaterial({
        map: this.wallTextures[kind],
        transparent: true,
        alphaTest: 0.25,
        roughness: kind === 'warning' ? 0.55 : 0.88,
        metalness: kind === 'warning' ? 0.25 : 0.02,
        polygonOffset: true,
        polygonOffsetFactor: -2,
      });
    this.wallMats = {
      note: makeWallMat('note'),
      painting: makeWallMat('painting'),
      poster: makeWallMat('poster'),
      map: makeWallMat('map'),
      warning: makeWallMat('warning'),
    };
    this.group.add(this.wallGroup);
    this.group.add(this.bloodGroup);
    scene.add(this.group);
  }

  loadWallDecals(placements: WallDecalPlacement[]): void {
    // Clear existing wall decals (shared wallMats stay alive until dispose())
    while (this.wallGroup.children.length > 0) {
      this.wallGroup.remove(this.wallGroup.children[0]);
    }
    this.seenWallKeys.clear();
    this.appendWallDecals(placements);
  }

  appendWallDecals(placements: WallDecalPlacement[]): void {
    for (const p of placements) {
      const key = `${p.kind}:${Math.round(p.x * 10)},${Math.round(p.y * 10)},${Math.round(p.z * 10)}`;
      if (this.seenWallKeys.has(key)) continue;
      this.seenWallKeys.add(key);

      const mesh = new THREE.Mesh(this.wallGeo, this.wallMats[p.kind]);
      const scale = p.kind === 'painting' || p.kind === 'map' ? 1.25 : p.kind === 'note' ? 0.72 : 0.96;
      mesh.scale.set(scale, scale, 1);
      mesh.position.set(p.x + p.nx * 0.015, p.y, p.z + p.nz * 0.015);
      mesh.lookAt(p.x + p.nx * 2, p.y, p.z + p.nz * 2);
      this.wallGroup.add(mesh);
    }
  }

  spawnBloodDecal(x: number, y: number, z: number, nx: number, ny: number, nz: number, scale = 1.0): void {
    const tex = this.bloodTextures[Math.floor(Math.random() * this.bloodTextures.length)];
    let mesh: THREE.Mesh;
    if (this.bloodPool.length < MAX_BLOOD_DECALS) {
      const mat = new THREE.MeshStandardMaterial({
        map: tex,
        transparent: true,
        alphaTest: 0.14,
        roughness: 0.45,
        metalness: 0.05,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -3,
        polygonOffsetUnits: -3,
      });
      mesh = new THREE.Mesh(this.bloodGeo, mat);
      this.bloodGroup.add(mesh);
      this.bloodPool.push({ mesh, age: 0 });
    } else {
      const slot = this.bloodPool[this.bloodCursor];
      this.bloodCursor = (this.bloodCursor + 1) % MAX_BLOOD_DECALS;
      slot.age = 0;
      mesh = slot.mesh;
      (mesh.material as THREE.MeshStandardMaterial).map = tex;
    }

    if (ny > 0.72) {
      // Flat ground/floor splatter: lay strictly flush on surface with zero gimbal flip or floating
      mesh.position.set(x, y + 0.012, z);
      mesh.rotation.set(-Math.PI * 0.5, 0, Math.random() * Math.PI * 2);
    } else {
      mesh.position.set(x + nx * 0.014, y + ny * 0.014, z + nz * 0.014);
      mesh.lookAt(x + nx * 2, y + ny * 2, z + nz * 2);
      mesh.rotation.z = (Math.random() - 0.5) * 1.4;
    }
    const s = scale * (0.76 + Math.random() * 0.46);
    mesh.scale.set(s, s, 1);
    mesh.visible = true;
  }

  /**
   * Spawns a crisp pixel-matched bullet-hole crater or HL2-style melee gouge/scrape decal
   * oriented strictly flush to any block surface normal (floor, ceiling, or vertical wall).
   */
  spawnImpactDecal(
    x: number,
    y: number,
    z: number,
    nx: number,
    ny: number,
    nz: number,
    kind: ImpactMaterialKind,
    isMelee = false,
  ): void {
    const spec = MATERIAL_IMPACT_SPECS[kind];
    const texList = isMelee ? this.meleeDecalTextures : this.bulletDecalTextures;
    const tex = texList[Math.floor(Math.random() * texList.length)];
    const maxAge = isMelee ? 30 : 38;
    const baseOpacity = isMelee ? Math.min(0.95, spec.decalOpacity + 0.06) : spec.decalOpacity;

    let slot: ActiveImpactDecal;
    if (this.impactPool.length < MAX_IMPACT_DECALS) {
      const mat = new THREE.MeshStandardMaterial({
        map: tex,
        color: spec.decalTint,
        transparent: true,
        opacity: baseOpacity,
        alphaTest: 0.12,
        roughness: spec.decalRoughness,
        metalness: kind === 'metal' ? 0.55 : kind === 'glass' ? 0.25 : 0.04,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -3,
        polygonOffsetUnits: -3,
      });
      const mesh = new THREE.Mesh(this.impactGeo, mat);
      this.bloodGroup.add(mesh);
      slot = { mesh, age: 0, maxAge, baseOpacity };
      this.impactPool.push(slot);
    } else {
      slot = this.impactPool[this.impactCursor];
      this.impactCursor = (this.impactCursor + 1) % MAX_IMPACT_DECALS;
      slot.age = 0;
      slot.maxAge = maxAge;
      slot.baseOpacity = baseOpacity;
      const mat = slot.mesh.material as THREE.MeshStandardMaterial;
      mat.map = tex;
      mat.color.setHex(spec.decalTint);
      mat.opacity = baseOpacity;
      mat.roughness = spec.decalRoughness;
      mat.metalness = kind === 'metal' ? 0.55 : kind === 'glass' ? 0.25 : 0.04;
    }

    const nLen = Math.hypot(nx, ny, nz) || 1;
    const ux = nx / nLen;
    const uy = ny / nLen;
    const uz = nz / nLen;
    const mesh = slot.mesh;
    mesh.position.set(x + ux * 0.011, y + uy * 0.011, z + uz * 0.011);

    if (uy > 0.72) {
      mesh.rotation.set(-Math.PI * 0.5, 0, Math.random() * Math.PI * 2);
    } else if (uy < -0.72) {
      mesh.rotation.set(Math.PI * 0.5, 0, Math.random() * Math.PI * 2);
    } else {
      mesh.lookAt(x + ux * 2, y + uy * 2, z + uz * 2);
      mesh.rotation.z = isMelee ? (Math.random() - 0.5) * 0.9 : Math.random() * Math.PI * 2;
    }

    const baseScale = isMelee ? spec.meleeDecalScale : spec.decalScale;
    const s = baseScale * (0.85 + Math.random() * 0.3);
    mesh.scale.set(s, isMelee ? s * 1.15 : s, 1);
    mesh.visible = true;
  }

  spawnFootprint(
    x: number,
    y: number,
    z: number,
    yaw: number,
    surface: 'snow' | 'mud' | 'soil' | 'sand' | 'rock',
    opts?: { wet?: boolean; isPaw?: boolean },
  ): void {
    // Hard rock leaves no footprint unless soaking wet!
    const isWet = Boolean(opts?.wet);
    if (surface === 'rock') return;
    const MAX_FOOT = 128;
    const tint =
      surface === 'snow'
        ? 0x6f8496
        : surface === 'mud'
          ? 0x1f1710
          : surface === 'sand'
            ? 0x8b6a4e
            : isWet
              ? 0x241a12
              : 0x3b2f22;
    const baseOpacity =
      surface === 'snow'
        ? 0.58
        : surface === 'mud'
          ? isWet ? 0.68 : 0.54
          : surface === 'sand'
            ? isWet ? 0.36 : 0.24
            : isWet
              ? 0.58
              : 0.34;
    const tex = opts?.isPaw ? this.pawPrintTex : this.footprintTex;
    let slot: { mesh: THREE.Mesh; age: number; maxAge: number; baseOpacity: number };
    if (this.footprintPool.length < MAX_FOOT) {
      const mat = new THREE.MeshStandardMaterial({
        map: tex,
        color: tint,
        transparent: true,
        opacity: baseOpacity,
        alphaTest: 0.08,
        roughness: surface === 'mud' || isWet ? 0.32 : 0.88,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      });
      const mesh = new THREE.Mesh(this.footprintGeo, mat);
      this.bloodGroup.add(mesh);
      slot = { mesh, age: 0, maxAge: surface === 'sand' ? 18 : surface === 'snow' ? 32 : 26, baseOpacity };
      this.footprintPool.push(slot);
    } else {
      slot = this.footprintPool[this.footCursor];
      this.footCursor = (this.footCursor + 1) % MAX_FOOT;
      slot.age = 0;
      slot.maxAge = surface === 'sand' ? 18 : surface === 'snow' ? 32 : 26;
      slot.baseOpacity = baseOpacity;
      const mat = slot.mesh.material as THREE.MeshStandardMaterial;
      mat.map = tex;
      mat.color.setHex(tint);
      mat.roughness = surface === 'mud' || isWet ? 0.32 : 0.88;
      mat.opacity = baseOpacity;
    }
    const sideSign = this.footCursor % 2 === 0 ? 1 : -1;
    const rightX = Math.cos(yaw) * (opts?.isPaw ? 0.08 : 0.13) * sideSign;
    const rightZ = -Math.sin(yaw) * (opts?.isPaw ? 0.08 : 0.13) * sideSign;
    slot.mesh.position.set(x + rightX, y + 0.012, z + rightZ);
    slot.mesh.rotation.set(-Math.PI * 0.5, 0, yaw);
    slot.mesh.scale.setScalar(opts?.isPaw ? 0.72 : 1.0);
    slot.mesh.visible = true;
  }

  update(dt: number): void {
    for (let i = 0; i < this.footprintPool.length; i++) {
      const slot = this.footprintPool[i];
      if (!slot.mesh.visible) continue;
      slot.age += dt;
      if (slot.age >= slot.maxAge) {
        slot.mesh.visible = false;
        continue;
      }
      const fadeStart = slot.maxAge * 0.55;
      if (slot.age > fadeStart) {
        const t = 1 - (slot.age - fadeStart) / (slot.maxAge - fadeStart);
        (slot.mesh.material as THREE.MeshStandardMaterial).opacity = slot.baseOpacity * t;
      }
    }
    for (let i = 0; i < this.impactPool.length; i++) {
      const slot = this.impactPool[i];
      if (!slot.mesh.visible) continue;
      slot.age += dt;
      if (slot.age >= slot.maxAge) {
        slot.mesh.visible = false;
        continue;
      }
      const fadeStart = slot.maxAge * 0.62;
      if (slot.age > fadeStart) {
        const t = 1 - (slot.age - fadeStart) / (slot.maxAge - fadeStart);
        (slot.mesh.material as THREE.MeshStandardMaterial).opacity = slot.baseOpacity * t;
      }
    }
  }

  spawnTireTrack(x: number, y: number, z: number, yaw: number, surface: 'snow' | 'mud' | 'soil'): void {
    const MAX_TRACK = 96;
    let mesh: THREE.Mesh;
    const tint = surface === 'snow' ? 0x6f8496 : surface === 'mud' ? 0x261d14 : 0x3b2f22;
    if (this.tireTrackPool.length < MAX_TRACK) {
      const mat = new THREE.MeshStandardMaterial({
        map: this.tireTrackTex,
        color: tint,
        transparent: true,
        opacity: surface === 'snow' ? 0.62 : 0.52,
        alphaTest: 0.1,
        roughness: 0.9,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
      });
      mesh = new THREE.Mesh(this.tireTrackGeo, mat);
      this.bloodGroup.add(mesh);
      this.tireTrackPool.push(mesh);
    } else {
      mesh = this.tireTrackPool[this.trackCursor];
      this.trackCursor = (this.trackCursor + 1) % MAX_TRACK;
      const mat = mesh.material as THREE.MeshStandardMaterial;
      mat.color.setHex(tint);
      mat.opacity = surface === 'snow' ? 0.62 : 0.52;
    }
    mesh.position.set(x, y + 0.012, z);
    mesh.rotation.set(-Math.PI * 0.5, 0, yaw);
    mesh.visible = true;
  }

  clearBlood(): void {
    for (const b of this.bloodPool) {
      b.mesh.visible = false;
    }
    for (const imp of this.impactPool) {
      imp.mesh.visible = false;
      imp.age = 0;
    }
    for (const f of this.footprintPool) {
      f.mesh.visible = false;
      f.age = 0;
    }
    for (const t of this.tireTrackPool) {
      t.visible = false;
    }
  }

  dispose(): void {
    this.bloodGeo.dispose();
    this.impactGeo.dispose();
    this.footprintGeo.dispose();
    this.tireTrackGeo.dispose();
    this.wallGeo.dispose();
    this.footprintTex.dispose();
    this.pawPrintTex.dispose();
    this.tireTrackTex.dispose();
    for (const t of this.bloodTextures) t.dispose();
    for (const t of this.bulletDecalTextures) t.dispose();
    for (const t of this.meleeDecalTextures) t.dispose();
    for (const m of Object.values(this.wallMats)) m.dispose();
    for (const t of Object.values(this.wallTextures)) t.dispose();
    for (const b of this.bloodPool) {
      (b.mesh.material as THREE.Material).dispose();
    }
    for (const imp of this.impactPool) {
      (imp.mesh.material as THREE.Material).dispose();
    }
    for (const f of this.footprintPool) {
      (f.mesh.material as THREE.Material).dispose();
    }
    for (const t of this.tireTrackPool) {
      (t.material as THREE.Material).dispose();
    }
    while (this.wallGroup.children.length > 0) {
      this.wallGroup.remove(this.wallGroup.children[0]);
    }
    this.seenWallKeys.clear();
  }
}