/**
 * Pixel-Textured World Props & Night Fireflies Renderer
 *
 * Renders:
 * - Smoking Crashed Bush Plane (broken fuselage, tilted wings, tail fin, cockpit)
 * - Ground Skeleton Meshes (bleached skull, ribcage, pelvis & limbs beside the crash)
 * - Pixel-Style Broken-Down Vehicles (ranch pickups, weathered sedans, Roadside Ambulance #4)
 * - Rusted Wyoming Street Signs
 * - Weather-Dependent Glowing Night Fireflies drifting over meadows and creeks
 */

import * as THREE from 'three';
import { WorldPropPlacement } from '../sim/prefabs';
import { pickVehiclePaintVariant } from '../sim/vehicleGeometry';

export function applyWorldBoxUVs(
  geo: THREE.BoxGeometry,
  w: number,
  h: number,
  d: number,
  metersPerTile = 0.5,
): THREE.BoxGeometry {
  const uv = geo.attributes.uv as THREE.BufferAttribute;
  // Exact 32 texels/meter (16px tile = 0.5m) on every face — zero stretching or tiny high-res pixels
  const scales: Array<[number, number]> = [
    [d / metersPerTile, h / metersPerTile], // +X
    [d / metersPerTile, h / metersPerTile], // -X
    [w / metersPerTile, d / metersPerTile], // +Y
    [w / metersPerTile, d / metersPerTile], // -Y
    [w / metersPerTile, h / metersPerTile], // +Z
    [w / metersPerTile, h / metersPerTile], // -Z
  ];
  for (let f = 0; f < 6; f++) {
    const [su, sv] = scales[f];
    for (let k = 0; k < 4; k++) {
      const idx = f * 4 + k;
      uv.setXY(idx, uv.getX(idx) * su, uv.getY(idx) * sv);
    }
  }
  uv.needsUpdate = true;
  return geo;
}

function makePropMat(hex: number, accentHex: number, roughness = 0.72, metalness = 0.22): THREE.MeshStandardMaterial {
  const c = document.createElement('canvas');
  c.width = 16;
  c.height = 16;
  const ctx = c.getContext('2d');
  if (ctx) {
    const r = (hex >> 16) & 255;
    const g = (hex >> 8) & 255;
    const b = hex & 255;
    const ar = (accentHex >> 16) & 255;
    const ag = (accentHex >> 8) & 255;
    const ab = accentHex & 255;
    for (let y = 0; y < 16; y++) {
      for (let x = 0; x < 16; x++) {
        const rust = (((x * 41 + y * 29) & 31) > 28) || (x === 0 && (y & 3) === 0);
        const n = (((x * 19 + y * 53) & 15) - 7) * 2;
        const cr = Math.max(0, Math.min(255, (rust ? ar : r) + n));
        const cg = Math.max(0, Math.min(255, (rust ? ag : g) + n));
        const cb = Math.max(0, Math.min(255, (rust ? ab : b) + n));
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
  tex.generateMipmaps = true;
  tex.anisotropy = 4;
  return new THREE.MeshStandardMaterial({ map: tex, roughness, metalness });
}

/** Clean weathered automotive paint texture without noisy tile-border rust grids. */
function makeAutoPaintMat(
  baseHex: number,
  grimeHex: number,
  roughness = 0.56,
  metalness = 0.34,
): THREE.MeshStandardMaterial {
  const c = document.createElement('canvas');
  c.width = 16;
  c.height = 16;
  const ctx = c.getContext('2d');
  if (ctx) {
    const r = (baseHex >> 16) & 255;
    const g = (baseHex >> 8) & 255;
    const b = baseHex & 255;
    const gr = (grimeHex >> 16) & 255;
    const gg = (grimeHex >> 8) & 255;
    const gb = grimeHex & 255;
    for (let y = 0; y < 16; y++) {
      // Subtle vertical weathering near lower body edge
      const dustMix = y > 12 ? 0.28 : y > 10 ? 0.12 : 0;
      for (let x = 0; x < 16; x++) {
        const micro = (((x * 17 + y * 31) ^ (x * 7)) & 7) - 3;
        const flake = ((x * 53 + y * 97) & 63) === 0 ? 0.22 : 0;
        const m = Math.max(dustMix, flake);
        const cr = Math.max(0, Math.min(255, Math.round(r * (1 - m) + gr * m) + micro * 2));
        const cg = Math.max(0, Math.min(255, Math.round(g * (1 - m) + gg * m) + micro * 2));
        const cb = Math.max(0, Math.min(255, Math.round(b * (1 - m) + gb * m) + micro * 2));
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
  tex.generateMipmaps = true;
  tex.anisotropy = 4;
  return new THREE.MeshStandardMaterial({ map: tex, roughness, metalness });
}

function makeTireMat(): THREE.MeshStandardMaterial {
  const c = document.createElement('canvas');
  c.width = 16;
  c.height = 16;
  const ctx = c.getContext('2d');
  if (ctx) {
    for (let y = 0; y < 16; y++) {
      for (let x = 0; x < 16; x++) {
        const tread = (x % 4 === 0) || ((y + Math.floor(x / 4)) % 3 === 0);
        const v = tread ? 28 : 42;
        const n = ((x * 13 + y * 23) & 3) - 1;
        ctx.fillStyle = `rgb(${v + n},${v + n},${v + n + 2})`;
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
  return new THREE.MeshStandardMaterial({ map: tex, roughness: 0.94, metalness: 0.04 });
}

function makeGrilleMat(): THREE.MeshStandardMaterial {
  const c = document.createElement('canvas');
  c.width = 16;
  c.height = 16;
  const ctx = c.getContext('2d');
  if (ctx) {
    for (let y = 0; y < 16; y++) {
      for (let x = 0; x < 16; x++) {
        const bar = y % 4 === 0 || x === 0 || x === 15 || x === 7 || x === 8;
        ctx.fillStyle = bar ? 'rgb(138,144,148)' : 'rgb(28,30,33)';
        ctx.fillRect(x, y, 1, 1);
      }
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestMipmapLinearFilter;
  return new THREE.MeshStandardMaterial({ map: tex, roughness: 0.45, metalness: 0.65 });
}

export class WorldPropsRenderer {
  readonly group = new THREE.Group();
  private readonly meshes = new Map<string, THREE.Group>();
  private readonly propChunkCoords = new Map<string, { cx: number; cy: number; cz: number }>();
  private readonly aliveCampfireIds = new Set<string>();
  private readonly alivePropIds = new Set<string>();
  private readonly campfireMeshes = new Map<string, { root: THREE.Group; flames: THREE.Mesh[] }>();
  private readonly mats: Record<string, THREE.Material>;
  private readonly paintMatCache = new Map<string, THREE.MeshStandardMaterial>();
  private readonly lampBulbs = new Map<string, { mesh: THREE.Mesh; isNpcTown: boolean }>();
  private readonly boxGeoCache = new Map<string, THREE.BoxGeometry>();
  private readonly fireflies: THREE.Points;
  private readonly fireflyPos: Float32Array;
  private readonly fireflyCol: Float32Array;
  private readonly fireflyAgents: Array<{
    x: number;
    y: number;
    z: number;
    vx: number;
    vz: number;
    hoverOffset: number;
    turnTimer: number;
    flashPhase: number;
    flashPeriod: number;
    groundY: number;
    groundRefreshTimer: number;
    seeded: boolean;
  }> = [];
  private readonly fireflyMat: THREE.PointsMaterial;
  private readonly fireflyTex: THREE.CanvasTexture;
  private smokeParticles: THREE.Mesh[] = [];
  private smokeOrigin = new THREE.Vector3();
  private hasCrashPlane = false;
  private crashPlaneId: string | null = null;

  private getBoxGeo(w: number, h: number, d: number): THREE.BoxGeometry {
    const key = `${w.toFixed(3)},${h.toFixed(3)},${d.toFixed(3)}`;
    let geo = this.boxGeoCache.get(key);
    if (!geo) {
      geo = applyWorldBoxUVs(new THREE.BoxGeometry(w, h, d), w, h, d);
      this.boxGeoCache.set(key, geo);
    }
    return geo;
  }

  private getVehiclePaintMat(propId: string): THREE.MeshStandardMaterial {
    const v = pickVehiclePaintVariant(propId);
    let mat = this.paintMatCache.get(v.id);
    if (!mat) {
      mat = makeAutoPaintMat(v.bodyHex, v.grimeHex, 0.56, 0.34);
      this.paintMatCache.set(v.id, mat);
    }
    return mat;
  }

  constructor() {
    this.mats = {
      aluminum: makeAutoPaintMat(0xa5adb0, 0x73797d, 0.46, 0.52),
      planeStripe: makeAutoPaintMat(0x963228, 0x62211b, 0.56, 0.22),
      bone: makePropMat(0xd6cdb8, 0xa89e88, 0.88, 0.02),
      boneAged: makePropMat(0xb7ac96, 0x897e69, 0.91, 0.02),
      boneDark: new THREE.MeshStandardMaterial({ color: 0x241f1a, roughness: 0.95, metalness: 0.0 }),
      pilotCloth: makePropMat(0x473b2c, 0x2a2319, 0.92, 0.04),
      goggleBrass: makePropMat(0x8e6b32, 0x4f3918, 0.44, 0.65),
      pickup: makeAutoPaintMat(0x436052, 0x5c4738, 0.58, 0.32),
      pickupBed: makeAutoPaintMat(0x2e3432, 0x4a3b30, 0.86, 0.18),
      pickupRust: makeAutoPaintMat(0x6e442f, 0x472c1e, 0.84, 0.16),
      sedan: makeAutoPaintMat(0x4d5f73, 0x5a4c40, 0.52, 0.38),
      ambulanceWhite: makeAutoPaintMat(0xdcded8, 0x8a877d, 0.48, 0.22),
      ambulanceRed: makeAutoPaintMat(0xb02e26, 0x6b1e1a, 0.50, 0.20),
      ambulanceBlue: new THREE.MeshStandardMaterial({ color: 0x2a5ea8, emissive: 0x1a3c70, emissiveIntensity: 0.45, roughness: 0.28, metalness: 0.2 }),
      chrome: new THREE.MeshStandardMaterial({ color: 0x9aa2a8, roughness: 0.30, metalness: 0.82 }),
      chassisDark: new THREE.MeshStandardMaterial({ color: 0x222528, roughness: 0.82, metalness: 0.42 }),
      tire: makeTireMat(),
      rim: new THREE.MeshStandardMaterial({ color: 0x7c848a, roughness: 0.38, metalness: 0.72 }),
      headlight: new THREE.MeshStandardMaterial({ color: 0xdfd8b8, emissive: 0x554c2e, emissiveIntensity: 0.25, roughness: 0.22, metalness: 0.15 }),
      taillight: new THREE.MeshStandardMaterial({ color: 0xa82820, emissive: 0x4a100c, emissiveIntensity: 0.3, roughness: 0.32, metalness: 0.12 }),
      grille: makeGrilleMat(),
      glass: new THREE.MeshStandardMaterial({ color: 0x2d4350, roughness: 0.16, metalness: 0.48 }),
      signYellow: makeAutoPaintMat(0xc4a438, 0x72562d, 0.58, 0.32),
      smoke: new THREE.MeshBasicMaterial({ color: 0x3b3835, transparent: true, opacity: 0.22, depthWrite: false }),
      lampIron: makeAutoPaintMat(0x282d30, 0x3d332a, 0.46, 0.72),
      lampGlow: new THREE.MeshStandardMaterial({
        color: 0xffd996,
        emissive: 0xffaa44,
        emissiveIntensity: 1.55,
        roughness: 0.25,
      }),
      lampOff: new THREE.MeshStandardMaterial({
        color: 0x3b3d40,
        emissive: 0x000000,
        emissiveIntensity: 0.0,
        roughness: 0.38,
        metalness: 0.2,
      }),
      riverStone: makePropMat(0x6d6c68, 0x44423e, 0.9, 0.06),
      firewood: makePropMat(0x543822, 0x261a11, 0.88, 0.03),
      tentCanvas: makeAutoPaintMat(0x5a684e, 0x424d39, 0.92, 0.02),
      tentTrim: makeAutoPaintMat(0x8c7b5c, 0x645740, 0.9, 0.02),
      tentPole: makePropMat(0x684b32, 0x463221, 0.86, 0.05),
      emberBed: new THREE.MeshStandardMaterial({
        color: 0x5c1808,
        emissive: 0xff5a18,
        emissiveIntensity: 1.25,
        roughness: 0.8,
      }),
      flameOuter: new THREE.MeshBasicMaterial({
        color: 0xff6b1a,
        transparent: true,
        opacity: 0.88,
      }),
      flameInner: new THREE.MeshBasicMaterial({
        color: 0xffd452,
        transparent: true,
        opacity: 0.94,
      }),
    };

    // Realistic Dynamic Dusk/Night Firefly Swarm (96 autonomous wandering meadow/forest bioluminescent insects)
    const count = 96;
    this.fireflyPos = new Float32Array(count * 3);
    this.fireflyCol = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      this.fireflyAgents.push({
        x: 0,
        y: 0,
        z: 0,
        vx: (Math.random() - 0.5) * 0.8,
        vz: (Math.random() - 0.5) * 0.8,
        hoverOffset: 0.45 + Math.random() * 2.1,
        turnTimer: Math.random() * 2.5,
        flashPhase: Math.random() * Math.PI * 2,
        flashPeriod: 2.6 + Math.random() * 3.8,
        groundY: 0,
        groundRefreshTimer: (i / count) * 0.25,
        seeded: false,
      });
    }
    const ffCanvas = document.createElement('canvas');
    ffCanvas.width = 16;
    ffCanvas.height = 16;
    const fctx = ffCanvas.getContext('2d')!;
    const grad = fctx.createRadialGradient(8, 8, 1, 8, 8, 8);
    grad.addColorStop(0, 'rgba(255,255,220,1)');
    grad.addColorStop(0.4, 'rgba(210,248,96,0.85)');
    grad.addColorStop(1, 'rgba(170,220,40,0)');
    fctx.fillStyle = grad;
    fctx.fillRect(0, 0, 16, 16);
    this.fireflyTex = new THREE.CanvasTexture(ffCanvas);
    this.fireflyTex.needsUpdate = true;

    const ffGeo = new THREE.BufferGeometry();
    ffGeo.setAttribute('position', new THREE.BufferAttribute(this.fireflyPos, 3));
    ffGeo.setAttribute('color', new THREE.BufferAttribute(this.fireflyCol, 3));
    this.fireflyMat = new THREE.PointsMaterial({
      map: this.fireflyTex,
      vertexColors: true,
      size: 0.24,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.fireflies = new THREE.Points(ffGeo, this.fireflyMat);
    this.fireflies.frustumCulled = false;
    this.group.add(this.fireflies);
  }

  private buildProp(p: WorldPropPlacement): THREE.Group {
    const root = new THREE.Group();
    const box = (
      w: number,
      h: number,
      d: number,
      x: number,
      y: number,
      z: number,
      mat: THREE.Material,
      rx = 0,
      ry = 0,
      rz = 0,
      parent: THREE.Object3D = root,
    ) => {
      const m = new THREE.Mesh(this.getBoxGeo(w, h, d), mat);
      m.position.set(x, y, z);
      m.rotation.set(rx, ry, rz);
      m.castShadow = true;
      m.receiveShadow = true;
      parent.add(m);
      return m;
    };

    const addWheel = (wx: number, wz: number, radius: number, width: number) => {
      const s = radius * 1.414;
      const sideSign = wz >= 0 ? 1 : -1;
      // Grounded dual-box octagonal voxel tire (bottom strictly at y = 0)
      box(s, s, width, wx, radius, wz, this.mats.tire, 0, 0, 0);
      box(s * 0.92, s * 0.92, width * 0.96, wx, radius, wz, this.mats.tire, 0, 0, Math.PI * 0.25);
      // Steel rim & center hubcap
      box(radius * 0.92, radius * 0.92, width + 0.03, wx, radius, wz, this.mats.rim, 0, 0, 0);
      box(radius * 0.36, radius * 0.36, width + 0.06, wx, radius, wz + sideSign * 0.005, this.mats.chrome, 0, 0, 0).castShadow = false;
    };

    const addAxle = (wx: number, radius: number, spanZ: number) => {
      box(0.14, 0.14, spanZ, wx, radius, 0, this.mats.chassisDark);
    };

    if (p.kind === 'crashed_plane') {
      // Detailed Split Bush-Plane Wreck (32 px/m pixel-art parity, torn forward cockpit + severed tail section)
      root.userData.alwaysVisible = true;
      const fwdHull = new THREE.Group();
      fwdHull.position.set(0.55, 0.08, 0.04);
      fwdHull.rotation.set(0.05, -0.06, -0.18);
      // Forward cabin floor, armored nose cowl, fuselage cheeks & twin high-vis stripes
      box(2.55, 0.22, 1.48, 0.1, 0.34, 0, this.mats.chassisDark, 0, 0, 0, fwdHull);
      box(2.45, 0.96, 1.44, 0.05, 0.88, 0, this.mats.aluminum, 0, 0, 0, fwdHull);
      box(2.48, 0.22, 1.48, 0.05, 0.84, 0, this.mats.planeStripe, 0, 0, 0, fwdHull);
      // Exposed bush-pilot cockpit: cracked canopy mullions, dark instrument panel, yoke & torn bulkhead
      box(0.28, 0.54, 1.24, 0.88, 1.32, 0, this.mats.chassisDark, 0, 0, 0, fwdHull);
      box(0.08, 0.28, 0.22, 0.70, 1.28, 0.32, this.mats.chrome, 0, 0, -0.35, fwdHull);
      box(0.95, 0.56, 1.28, 0.28, 1.54, 0, this.mats.glass, 0, 0, -0.08, fwdHull);
      box(0.10, 0.62, 0.10, 0.74, 1.56, -0.60, this.mats.aluminum, 0, 0, -0.24, fwdHull);
      box(0.10, 0.62, 0.10, 0.74, 1.56, 0.60, this.mats.aluminum, 0, 0, -0.24, fwdHull);
      // Radial cowled piston engine nose + smoking embers + bent 3-blade prop
      box(0.74, 0.92, 1.08, 1.58, 0.82, 0, this.mats.chassisDark, 0, 0, 0, fwdHull);
      box(0.66, 0.28, 1.12, 1.62, 1.18, 0, this.mats.planeStripe, 0, 0, 0, fwdHull);
      box(0.32, 0.14, 0.54, 1.66, 0.62, 0.12, this.mats.emberBed, 0, 0.18, 0, fwdHull);
      box(0.26, 0.26, 0.26, 2.02, 0.80, 0, this.mats.chrome, 0, 0, 0, fwdHull);
      box(0.07, 1.48, 0.13, 2.14, 0.76, 0, this.mats.chassisDark, 0.52, 0.08, 0.18, fwdHull);
      box(0.07, 1.15, 0.13, 2.14, 0.72, 0, this.mats.chassisDark, -1.04, -0.06, -0.14, fwdHull);
      // Left full swept wing (tilted high) + Torn right wing (tilted low into dirt)
      box(1.52, 0.18, 4.45, -0.05, 1.38, -2.55, this.mats.aluminum, 0.18, 0.08, -0.05, fwdHull);
      box(1.56, 0.06, 0.48, -0.05, 1.40, -4.35, this.mats.planeStripe, 0.18, 0.08, -0.05, fwdHull);
      box(1.48, 0.18, 2.65, -0.15, 0.72, 1.85, this.mats.aluminum, -0.36, -0.24, 0.08, fwdHull);
      // Torn outer right wingtip lying detached in grass beside wreck
      box(1.32, 0.14, 1.68, 0.25, 0.14, 4.10, this.mats.aluminum, 0.08, -0.48, 0.12);
      box(1.34, 0.06, 0.42, 0.25, 0.20, 4.65, this.mats.planeStripe, 0.08, -0.48, 0.12);
      root.add(fwdHull);

      // Severed Rear Fuselage & Tall Stabilizer Fin rotated at impact angle
      const rearHull = new THREE.Group();
      rearHull.position.set(-2.35, 0.04, -0.28);
      rearHull.rotation.set(-0.04, 0.34, 0.11);
      box(2.35, 1.05, 1.24, 0, 0.68, 0, this.mats.aluminum, 0, 0, 0, rearHull);
      box(2.38, 0.20, 1.28, 0, 0.66, 0, this.mats.planeStripe, 0, 0, 0, rearHull);
      box(1.12, 1.46, 0.14, -0.82, 1.64, 0, this.mats.planeStripe, 0, 0, -0.24, rearHull);
      box(0.86, 0.12, 2.52, -0.85, 1.08, 0, this.mats.aluminum, 0, 0, 0.06, rearHull);
      root.add(rearHull);

      this.hasCrashPlane = true;
      this.crashPlaneId = p.id;
      this.smokeOrigin.set(p.x + 2.15, p.y + 0.95, p.z + 0.1);
      if (this.smokeParticles.length === 0) {
        const smGeo = this.getBoxGeo(0.42, 0.42, 0.42);
        for (let i = 0; i < 12; i++) {
          const sm = new THREE.Mesh(smGeo, this.mats.smoke);
          sm.userData.phase = i / 12;
          this.group.add(sm);
          this.smokeParticles.push(sm);
        }
      } else {
        for (const sm of this.smokeParticles) sm.visible = true;
      }
    } else if (p.kind === 'skeleton') {
      // Strictly connected, anatomically joined ground skeleton at 32 texels/m world pixel scale
      // Every bone chain is parented/connected joint-to-joint (zero floating disconnected limbs!).
      const addJointChain = (
        x0: number,
        y0: number,
        z0: number,
        x1: number,
        y1: number,
        z1: number,
        thickX: number,
        thickY: number,
        mat: THREE.Material,
      ) => {
        const dx = x1 - x0;
        const dy = y1 - y0;
        const dz = z1 - z0;
        const len = Math.hypot(dx, dy, dz);
        const mx = (x0 + x1) * 0.5;
        const my = (y0 + y1) * 0.5;
        const mz = (z0 + z1) * 0.5;
        const geo = this.getBoxGeo(thickX, thickY, len + 0.025);
        const mesh = new THREE.Mesh(geo, mat);
        mesh.position.set(mx, my, mz);
        mesh.lookAt(x1, y1, z1);
        mesh.castShadow = false;
        mesh.receiveShadow = true;
        root.add(mesh);
      };

      // 1. Skull cleanly joined to cervical neck vertebrae at z = -0.62
      const skull = new THREE.Group();
      skull.position.set(0.0, 0.11, -0.71);
      skull.rotation.set(0.12, 0.24, 0.14);
      box(0.21, 0.19, 0.22, 0, 0.02, 0, this.mats.bone, 0, 0, 0, skull); // cranium
      box(0.18, 0.045, 0.06, 0, 0.06, 0.1, this.mats.bone, 0, 0, 0, skull); // brow ridge
      box(0.055, 0.048, 0.035, -0.052, 0.015, 0.105, this.mats.boneDark, 0, 0, 0, skull); // L eye socket
      box(0.055, 0.048, 0.035, 0.052, 0.015, 0.105, this.mats.boneDark, 0, 0, 0, skull); // R eye socket
      box(0.026, 0.042, 0.035, 0, -0.015, 0.108, this.mats.boneDark, 0, 0, 0, skull); // nasal cavity
      box(0.17, 0.04, 0.07, 0, -0.025, 0.085, this.mats.boneAged, 0, 0, 0, skull); // maxilla
      box(0.13, 0.04, 0.13, 0, -0.078, 0.055, this.mats.boneAged, 0, 0, 0, skull); // mandible
      root.add(skull);

      // 2. Continuous Vertebral Column connecting skull base (-0.64) directly into pelvis (+0.04)
      addJointChain(0, 0.075, -0.64, 0, 0.055, 0.04, 0.075, 0.06, this.mats.boneAged);
      for (let v = 0; v < 7; v++) {
        const vz = -0.56 + v * 0.092;
        box(0.09, 0.065, 0.055, 0, 0.058, vz, v % 2 === 0 ? this.mats.bone : this.mats.boneAged);
      }

      // 3. Connected Ribcage (5 paired ribs anchored directly into spine and joined by sternum)
      box(0.068, 0.035, 0.30, 0, 0.15, -0.34, this.mats.boneAged); // sternum
      for (let r = 0; r < 5; r++) {
        const rz = -0.48 + r * 0.068;
        const span = 0.15 + (r === 2 ? 0.024 : r === 1 || r === 3 ? 0.014 : -0.014);
        // Back rib strut from spine to side
        addJointChain(0, 0.055, rz, -span, 0.065, rz, 0.032, 0.032, this.mats.bone);
        addJointChain(0, 0.055, rz, span, 0.065, rz, 0.032, 0.032, this.mats.bone);
        // Side rib riser up to chest arch
        addJointChain(-span, 0.065, rz, -span * 0.92, 0.145, rz, 0.032, 0.032, this.mats.bone);
        addJointChain(span, 0.065, rz, span * 0.92, 0.145, rz, 0.032, 0.032, this.mats.bone);
        // Upper rib bridge directly into sternum
        addJointChain(-span * 0.92, 0.145, rz, 0, 0.15, rz, 0.03, 0.03, this.mats.bone);
        addJointChain(span * 0.92, 0.145, rz, 0, 0.15, rz, 0.03, 0.03, this.mats.bone);
      }

      // Clavicles connecting top of sternum directly to left & right shoulder sockets
      const lShoulder: [number, number, number] = [-0.21, 0.08, -0.52];
      const rShoulder: [number, number, number] = [0.21, 0.08, -0.52];
      addJointChain(0, 0.12, -0.51, lShoulder[0], lShoulder[1], lShoulder[2], 0.038, 0.038, this.mats.bone);
      addJointChain(0, 0.12, -0.51, rShoulder[0], rShoulder[1], rShoulder[2], 0.038, 0.038, this.mats.bone);
      box(0.068, 0.064, 0.068, lShoulder[0], lShoulder[1], lShoulder[2], this.mats.boneAged);
      box(0.068, 0.064, 0.068, rShoulder[0], rShoulder[1], rShoulder[2], this.mats.boneAged);

      // 4. Connected Pelvis (sacrum + hip sockets)
      box(0.28, 0.085, 0.14, 0, 0.065, 0.05, this.mats.bone);
      const lHip: [number, number, number] = [-0.13, 0.06, 0.08];
      const rHip: [number, number, number] = [0.13, 0.06, 0.08];
      box(0.075, 0.072, 0.075, lHip[0], lHip[1], lHip[2], this.mats.boneAged);
      box(0.075, 0.072, 0.075, rHip[0], rHip[1], rHip[2], this.mats.boneAged);

      // 5. Connected Arms: Shoulder -> Elbow -> Wrist -> Hand
      const lElbow: [number, number, number] = [-0.31, 0.048, -0.25];
      const lWrist: [number, number, number] = [-0.42, 0.036, 0.01];
      addJointChain(...lShoulder, ...lElbow, 0.056, 0.052, this.mats.bone);
      box(0.06, 0.055, 0.06, ...lElbow, this.mats.boneAged);
      addJointChain(...lElbow, ...lWrist, 0.048, 0.044, this.mats.boneAged);
      box(0.09, 0.028, 0.11, lWrist[0] - 0.03, 0.026, lWrist[2] + 0.05, this.mats.bone, 0, 0.35, 0);

      const rElbow: [number, number, number] = [0.33, 0.048, -0.27];
      const rWrist: [number, number, number] = [0.41, 0.036, -0.01];
      addJointChain(...rShoulder, ...rElbow, 0.056, 0.052, this.mats.bone);
      box(0.06, 0.055, 0.06, ...rElbow, this.mats.boneAged);
      addJointChain(...rElbow, ...rWrist, 0.048, 0.044, this.mats.boneAged);
      box(0.09, 0.028, 0.11, rWrist[0] + 0.02, 0.026, rWrist[2] + 0.05, this.mats.bone, 0, -0.25, 0);

      // 6. Connected Legs: Hip -> Knee -> Ankle -> Foot
      const lKnee: [number, number, number] = [-0.18, 0.054, 0.45];
      const lAnkle: [number, number, number] = [-0.16, 0.044, 0.80];
      addJointChain(...lHip, ...lKnee, 0.068, 0.062, this.mats.bone);
      box(0.068, 0.062, 0.068, ...lKnee, this.mats.boneAged);
      addJointChain(...lKnee, ...lAnkle, 0.056, 0.052, this.mats.bone);
      box(0.088, 0.05, 0.15, lAnkle[0] - 0.01, 0.042, lAnkle[2] + 0.06, this.mats.boneAged, 0.14, 0.16, 0);

      const rKnee: [number, number, number] = [0.21, 0.054, 0.44];
      const rAnkle: [number, number, number] = [0.26, 0.044, 0.79];
      addJointChain(...rHip, ...rKnee, 0.068, 0.062, this.mats.bone);
      box(0.068, 0.062, 0.068, ...rKnee, this.mats.boneAged);
      addJointChain(...rKnee, ...rAnkle, 0.056, 0.052, this.mats.bone);
      box(0.088, 0.05, 0.15, rAnkle[0] + 0.02, 0.042, rAnkle[2] + 0.06, this.mats.boneAged, 0.16, -0.22, 0);

      // 7. Tattered weathered bush-pilot jacket scraps & cracked aviator goggles beside skull
      box(0.42, 0.024, 0.44, 0.0, 0.014, -0.34, this.mats.pilotCloth, 0, 0.08, 0);
      box(0.13, 0.04, 0.05, 0.22, 0.028, -0.71, this.mats.goggleBrass, 0, 0.45, 0);
      // Disable shadow casting on tiny skeleton bone struts, joints & goggles
      root.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) obj.castShadow = false;
      });
    } else if (p.kind === 'canvas_tent') {
      // Blocky pixel-textured Wyoming A-Frame Canvas Survival Tent (open front so player sees & uses bedroll inside!)
      // Front & rear wooden ridge poles + ridge beam
      box(0.08, 1.56, 0.08, 0, 0.78, -1.25, this.mats.tentPole);
      box(0.08, 1.56, 0.08, 0, 0.78, 1.25, this.mats.tentPole);
      box(0.09, 0.09, 2.66, 0, 1.54, 0, this.mats.tentPole);
      // Left & right angled canvas walls (32 px/m world pixel scale!)
      box(0.08, 1.88, 2.62, -0.66, 0.80, 0, this.mats.tentCanvas, 0, 0, -0.64);
      box(0.08, 1.88, 2.62, 0.66, 0.80, 0, this.mats.tentCanvas, 0, 0, 0.64);
      // Closed rear canvas triangle panels
      box(2.12, 0.56, 0.08, 0, 0.28, -1.25, this.mats.tentCanvas);
      box(1.42, 0.50, 0.08, 0, 0.78, -1.25, this.mats.tentCanvas);
      box(0.72, 0.46, 0.08, 0, 1.24, -1.25, this.mats.tentCanvas);
      // Rolled open entrance flaps at front (+Z) + ground tarp edge stakes
      box(0.18, 1.48, 0.14, -0.96, 0.74, 1.26, this.mats.tentTrim, 0, 0, -0.22);
      box(0.18, 1.48, 0.14, 0.96, 0.74, 1.26, this.mats.tentTrim, 0, 0, 0.22);
      box(2.14, 0.04, 2.52, 0, 0.02, 0, this.mats.tentTrim);
    } else if (p.kind === 'broken_ambulance') {
      const wRad = 0.34;
      const trackZ = 0.90;
      // Solid undercarriage frame & connected axles
      box(4.25, 0.18, 1.56, 0.0, 0.42, 0, this.mats.chassisDark);
      addAxle(-1.32, wRad, trackZ * 2);
      addAxle(1.36, wRad, trackZ * 2);
      // Grounded dual-rear & front wheels
      addWheel(-1.32, -trackZ, wRad, 0.32);
      addWheel(-1.32, trackZ, wRad, 0.32);
      addWheel(1.36, -trackZ, wRad, 0.26);
      addWheel(1.36, trackZ, wRad, 0.26);
      // Lower skirt & rear step bumper
      box(2.68, 0.22, 1.94, -0.78, 0.62, 0, this.mats.chassisDark);
      box(0.24, 0.16, 1.98, -2.20, 0.48, 0, this.mats.chrome);
      // Patient module box
      box(2.64, 1.48, 1.98, -0.78, 1.46, 0, this.mats.ambulanceWhite);
      // Crisp crimson emergency side stripes & rear band
      box(2.68, 0.22, 2.02, -0.78, 1.24, 0, this.mats.ambulanceRed);
      box(2.68, 0.08, 2.01, -0.78, 1.42, 0, this.mats.ambulanceRed);
      // Red cross emblems on both sides
      for (const sz of [-1.01, 1.01]) {
        box(0.48, 0.16, 0.04, -0.78, 1.72, sz, this.mats.ambulanceRed).castShadow = false;
        box(0.16, 0.48, 0.04, -0.78, 1.72, sz, this.mats.ambulanceRed).castShadow = false;
      }
      // Rear double-door frame seam & taillights
      box(0.05, 1.26, 0.04, -2.11, 1.38, 0, this.mats.chassisDark).castShadow = false;
      box(0.06, 0.30, 0.20, -2.11, 0.90, -0.82, this.mats.taillight).castShadow = false;
      box(0.06, 0.30, 0.20, -2.11, 0.90, 0.82, this.mats.taillight).castShadow = false;
      box(0.06, 0.26, 0.46, -2.11, 1.76, -0.44, this.mats.glass);
      box(0.06, 0.26, 0.46, -2.11, 1.76, 0.44, this.mats.glass);
      // Cab lower body, engine hood & grille
      box(1.52, 0.56, 1.78, 1.24, 0.78, 0, this.mats.ambulanceWhite);
      box(0.84, 0.28, 1.74, 1.62, 1.12, 0, this.mats.ambulanceWhite);
      box(0.08, 0.38, 1.02, 2.02, 0.84, 0, this.mats.grille);
      box(0.22, 0.18, 1.88, 2.06, 0.52, 0, this.mats.chrome);
      // Headlights
      box(0.06, 0.20, 0.28, 2.03, 0.88, -0.72, this.mats.headlight).castShadow = false;
      box(0.06, 0.20, 0.28, 2.03, 0.88, 0.72, this.mats.headlight).castShadow = false;
      // Cab greenhouse, windshield & roof lightbar
      box(0.82, 0.58, 1.66, 0.90, 1.38, 0, this.mats.glass);
      box(0.88, 0.12, 1.72, 0.90, 1.72, 0, this.mats.ambulanceWhite);
      box(0.10, 0.62, 0.10, 1.26, 1.40, -0.79, this.mats.ambulanceWhite, 0, 0, 0.16);
      box(0.10, 0.62, 0.10, 1.26, 1.40, 0.79, this.mats.ambulanceWhite, 0, 0, 0.16);
      // Side mirrors
      box(0.08, 0.22, 0.12, 1.08, 1.32, -0.96, this.mats.chassisDark).castShadow = false;
      box(0.08, 0.22, 0.12, 1.08, 1.32, 0.96, this.mats.chassisDark).castShadow = false;
      // Roof emergency lightbar
      box(0.26, 0.14, 0.44, 0.64, 2.26, -0.44, this.mats.ambulanceRed);
      box(0.26, 0.14, 0.28, 0.64, 2.26, 0, this.mats.chrome);
      box(0.26, 0.14, 0.44, 0.64, 2.26, 0.44, this.mats.ambulanceBlue);
    } else if (p.kind === 'broken_pickup') {
      const bodyMat = this.getVehiclePaintMat(p.id);
      const wRad = 0.33;
      const trackZ = 0.86;
      // Solid steel chassis frame & connected front/rear axles
      box(3.92, 0.18, 1.46, 0.0, 0.40, 0, this.mats.chassisDark);
      addAxle(-1.26, wRad, trackZ * 2);
      addAxle(1.24, wRad, trackZ * 2);
      // 4 grounded octagonal treaded tires with steel rims
      addWheel(-1.26, -trackZ, wRad, 0.28);
      addWheel(-1.26, trackZ, wRad, 0.28);
      addWheel(1.24, -trackZ, wRad, 0.28);
      addWheel(1.24, trackZ, wRad, 0.28);
      // Wheel-arch fender flares connecting cleanly into lower body
      for (const [fx, fz] of [[-1.26, -0.84], [-1.26, 0.84], [1.24, -0.84], [1.24, 0.84]]) {
        box(0.92, 0.14, 0.24, fx, 0.72, fz, this.mats.pickupRust);
      }
      // Front & rear chrome bumpers
      box(0.18, 0.18, 1.88, 2.02, 0.50, 0, this.mats.chrome);
      box(0.18, 0.18, 1.88, -2.02, 0.50, 0, this.mats.chrome);
      // Recessed rear pickup cargo bed (solid floor + left/right walls + tailgate)
      box(1.76, 0.14, 1.72, -1.04, 0.56, 0, this.mats.pickupBed);
      box(1.80, 0.44, 0.16, -1.04, 0.82, -0.82, bodyMat);
      box(1.80, 0.44, 0.16, -1.04, 0.82, 0.82, bodyMat);
      box(0.16, 0.44, 1.68, -1.86, 0.82, 0, bodyMat);
      // Bed cap rails
      box(1.82, 0.06, 0.18, -1.04, 1.06, -0.82, this.mats.chassisDark);
      box(1.82, 0.06, 0.18, -1.04, 1.06, 0.82, this.mats.chassisDark);
      // Rear red taillights
      box(0.06, 0.24, 0.18, -1.96, 0.84, -0.74, this.mats.taillight).castShadow = false;
      box(0.06, 0.24, 0.18, -1.96, 0.84, 0.74, this.mats.taillight).castShadow = false;
      // Cab lower body & long Wyoming pickup hood
      box(1.16, 0.54, 1.76, 0.40, 0.76, 0, bodyMat);
      box(1.02, 0.50, 1.72, 1.44, 0.74, 0, bodyMat);
      box(1.00, 0.09, 1.56, 1.42, 1.02, 0, bodyMat);
      // Front grille & twin headlights
      box(0.08, 0.32, 0.96, 1.96, 0.78, 0, this.mats.grille);
      box(0.06, 0.18, 0.26, 1.97, 0.80, -0.68, this.mats.headlight).castShadow = false;
      box(0.06, 0.18, 0.26, 1.97, 0.80, 0.68, this.mats.headlight).castShadow = false;
      // Cab interior bulkhead, windshield, side windows, roof & pillars
      box(0.14, 0.62, 1.62, -0.10, 1.32, 0, bodyMat);
      box(0.96, 0.54, 1.56, 0.40, 1.32, 0, this.mats.glass);
      box(1.18, 0.12, 1.68, 0.38, 1.64, 0, bodyMat);
      // A-pillars & B-pillars
      box(0.10, 0.60, 0.10, 0.90, 1.34, -0.76, bodyMat, 0, 0, 0.22);
      box(0.10, 0.60, 0.10, 0.90, 1.34, 0.76, bodyMat, 0, 0, 0.22);
      box(0.10, 0.58, 0.10, -0.12, 1.32, -0.77, bodyMat);
      box(0.10, 0.58, 0.10, -0.12, 1.32, 0.77, bodyMat);
      // Side mirrors & subtle weathering patch
      box(0.08, 0.18, 0.16, 0.78, 1.24, -0.94, this.mats.chassisDark).castShadow = false;
      box(0.08, 0.18, 0.16, 0.78, 1.24, 0.94, this.mats.chassisDark).castShadow = false;
    } else if (p.kind === 'broken_sedan') {
      const bodyMat = this.getVehiclePaintMat(p.id);
      const wRad = 0.29;
      const trackZ = 0.82;
      // Undercarriage & connected axles
      box(3.72, 0.16, 1.44, 0, 0.34, 0, this.mats.chassisDark);
      addAxle(-1.18, wRad, trackZ * 2);
      addAxle(1.18, wRad, trackZ * 2);
      addWheel(-1.18, -trackZ, wRad, 0.24);
      addWheel(-1.18, trackZ, wRad, 0.24);
      addWheel(1.18, -trackZ, wRad, 0.24);
      addWheel(1.18, trackZ, wRad, 0.24);
      // Bumpers
      box(0.16, 0.16, 1.76, 1.90, 0.44, 0, this.mats.chrome);
      box(0.16, 0.16, 1.76, -1.90, 0.44, 0, this.mats.chrome);
      // Main sedan beltline body, trunk & sloping hood
      box(3.72, 0.48, 1.68, 0, 0.64, 0, bodyMat);
      box(0.92, 0.08, 1.56, 1.34, 0.90, 0, bodyMat, 0, 0, -0.06);
      box(0.84, 0.08, 1.56, -1.36, 0.90, 0, bodyMat, 0, 0, 0.05);
      // Lights & grille
      box(0.08, 0.22, 0.84, 1.88, 0.66, 0, this.mats.grille);
      box(0.06, 0.16, 0.26, 1.89, 0.66, -0.62, this.mats.headlight).castShadow = false;
      box(0.06, 0.16, 0.26, 1.89, 0.66, 0.62, this.mats.headlight).castShadow = false;
      box(0.06, 0.18, 0.30, -1.89, 0.68, -0.62, this.mats.taillight).castShadow = false;
      box(0.06, 0.18, 0.30, -1.89, 0.68, 0.62, this.mats.taillight).castShadow = false;
      // Greenhouse glass, roof & A/B/C pillars
      box(1.66, 0.46, 1.48, -0.06, 1.12, 0, this.mats.glass);
      box(1.48, 0.10, 1.52, -0.08, 1.38, 0, bodyMat);
      for (const sz of [-0.72, 0.72]) {
        box(0.09, 0.50, 0.09, 0.72, 1.12, sz, bodyMat, 0, 0, 0.34);
        box(0.09, 0.48, 0.09, -0.10, 1.12, sz, bodyMat);
        box(0.10, 0.50, 0.09, -0.84, 1.12, sz, bodyMat, 0, 0, -0.34);
      }
      box(0.08, 0.14, 0.14, 0.56, 1.00, -0.86, this.mats.chassisDark).castShadow = false;
      box(0.08, 0.14, 0.14, 0.56, 1.00, 0.86, this.mats.chassisDark).castShadow = false;
    } else if (p.kind === 'street_sign') {
      box(0.1, 2.35, 0.1, 0, 1.175, 0, this.mats.aluminum, 0, 0, 0.06);
      box(0.95, 0.36, 0.06, 0, 2.18, 0, this.mats.signYellow, 0, 0, -0.05);
    } else if (p.kind === 'street_lamp') {
      // Cast-iron streetlamp — lantern only lights up at NIGHT in NPC-lived towns (meta === 'npc_town')!
      box(0.36, 0.32, 0.36, 0, 0.16, 0, this.mats.lampIron);
      box(0.14, 3.35, 0.14, 0, 1.85, 0, this.mats.lampIron);
      box(0.68, 0.09, 0.1, 0.28, 3.45, 0, this.mats.lampIron);
      const bulb = box(0.28, 0.32, 0.28, 0.56, 3.24, 0, this.mats.lampOff);
      bulb.castShadow = false;
      this.lampBulbs.set(p.id, { mesh: bulb, isNpcTown: p.meta === 'npc_town' });
      box(0.38, 0.08, 0.38, 0.56, 3.43, 0, this.mats.lampIron);
    }

    root.position.set(p.x, p.y, p.z);
    root.rotation.y = p.yaw;
    return root;
  }

  private buildCampfireMesh(x: number, y: number, z: number): { root: THREE.Group; flames: THREE.Mesh[] } {
    const root = new THREE.Group();
    root.position.set(x, y, z);

    // Ring of 8 river cobble stones at exact 32 texels/m world pixel density
    const stoneGeo = this.getBoxGeo(0.15, 0.11, 0.13);
    for (let i = 0; i < 8; i++) {
      const ang = (i / 8) * Math.PI * 2;
      const st = new THREE.Mesh(stoneGeo, this.mats.riverStone);
      st.position.set(Math.cos(ang) * 0.23, 0.055, Math.sin(ang) * 0.23);
      st.rotation.y = -ang + 0.2;
      st.castShadow = true;
      st.receiveShadow = true;
      root.add(st);
    }

    // Glowing coal ember bed
    const embers = new THREE.Mesh(this.getBoxGeo(0.28, 0.05, 0.28), this.mats.emberBed);
    embers.position.set(0, 0.035, 0);
    root.add(embers);

    // 3 crossed split pine firewood logs matched to world pixel scale
    const logGeo = this.getBoxGeo(0.42, 0.08, 0.085);
    for (let i = 0; i < 3; i++) {
      const log = new THREE.Mesh(logGeo, this.mats.firewood);
      log.position.set(0, 0.105 + i * 0.015, 0);
      log.rotation.set(0.22, (i / 3) * Math.PI + 0.25, 0.16);
      log.castShadow = true;
      root.add(log);
    }

    // 3 blocky voxel-style flickering flame tongues (no smooth cones!)
    const flames: THREE.Mesh[] = [];
    const specs: Array<[number, number, number, THREE.Material]> = [
      [0, 0.25, 0.13, this.mats.flameOuter],
      [0.05, 0.23, 0.095, this.mats.flameOuter],
      [-0.035, 0.27, 0.085, this.mats.flameInner],
    ];
    for (const [fx, fy, sz, mat] of specs) {
      const fl = new THREE.Mesh(this.getBoxGeo(sz, sz * 2.2, sz), mat);
      fl.position.set(fx, fy, (fx - 0.01) * 0.6);
      fl.userData.baseY = fy;
      fl.userData.baseScale = 1.0;
      root.add(fl);
      flames.push(fl);
    }

    return { root, flames };
  }

  syncCampfires(campfires: Array<{ key: string; x: number; y: number; z: number }>, elapsed: number): void {
    const alive = this.aliveCampfireIds;
    alive.clear();
    for (const cf of campfires) {
      alive.add(cf.key);
      let entry = this.campfireMeshes.get(cf.key);
      if (!entry) {
        entry = this.buildCampfireMesh(cf.x, cf.y, cf.z);
        this.campfireMeshes.set(cf.key, entry);
        this.group.add(entry.root);
      }
      entry.root.position.set(cf.x, cf.y, cf.z);
      for (let i = 0; i < entry.flames.length; i++) {
        const fl = entry.flames[i];
        const wave = Math.sin(elapsed * 11 + i * 2.3 + cf.x * 3.1);
        const sway = Math.cos(elapsed * 8.5 + i * 1.7 + cf.z * 2.7);
        fl.scale.set(0.9 + wave * 0.14, 0.85 + Math.abs(wave) * 0.42, 0.9 + sway * 0.14);
        fl.position.y = (fl.userData.baseY as number) + wave * 0.025;
        fl.rotation.z = sway * 0.18;
      }
    }
    for (const [key, entry] of this.campfireMeshes) {
      if (!alive.has(key)) {
        this.group.remove(entry.root);
        this.campfireMeshes.delete(key);
      }
    }
  }

  sync(props: WorldPropPlacement[], isSubchunkReady?: (cx: number, cy: number, cz: number) => boolean): void {
    const alive = this.alivePropIds;
    alive.clear();
    for (const p of props) {
      alive.add(p.id);
      let g = this.meshes.get(p.id);
      if (!g) {
        g = this.buildProp(p);
        this.meshes.set(p.id, g);
        this.group.add(g);
      }
      g.position.set(p.x, p.y, p.z);
      const cx = Math.floor(p.x / 8);
      const cy = Math.floor(p.y / 8);
      const cz = Math.floor(p.z / 8);
      let coord = this.propChunkCoords.get(p.id);
      if (!coord) {
        coord = { cx, cy, cz };
        this.propChunkCoords.set(p.id, coord);
      } else {
        coord.cx = cx;
        coord.cy = cy;
        coord.cz = cz;
      }
      if (p.kind === 'crashed_plane') {
        this.hasCrashPlane = true;
        this.crashPlaneId = p.id;
        this.smokeOrigin.set(p.x + 2.15, p.y + 0.95, p.z + 0.1);
        for (const sm of this.smokeParticles) sm.visible = true;
      } else if (isSubchunkReady) {
        g.visible = isSubchunkReady(cx, cy, cz);
      }
    }
    for (const [id, g] of this.meshes) {
      if (!alive.has(id)) {
        this.group.remove(g);
        this.meshes.delete(id);
        this.propChunkCoords.delete(id);
        this.lampBulbs.delete(id);
        if (id === this.crashPlaneId) {
          this.hasCrashPlane = false;
          this.crashPlaneId = null;
          for (const sm of this.smokeParticles) sm.visible = false;
        }
      }
    }
  }

  updateVisibility(isSubchunkReady: (cx: number, cy: number, cz: number) => boolean): void {
    for (const [id, g] of this.meshes) {
      const ck = this.propChunkCoords.get(id);
      if (!ck) continue;
      if (g.userData.alwaysVisible) continue;
      g.visible = isSubchunkReady(ck.cx, ck.cy, ck.cz);
    }
  }

  update(
    dt: number,
    elapsed: number,
    playerX: number,
    playerY: number,
    playerZ: number,
    isNight: boolean,
    isCalmWeather: boolean,
    sampleGroundY?: (wx: number, wz: number) => number,
    windX = 0,
    windZ = 0,
  ): void {
    // Toggle streetlight lantern bulbs strictly ON at night AND strictly in NPC-lived towns!
    for (const info of this.lampBulbs.values()) {
      const targetMat = isNight && info.isNpcTown ? this.mats.lampGlow : this.mats.lampOff;
      if (info.mesh.material !== targetMat) {
        info.mesh.material = targetMat;
      }
    }

    // Rising crash-site smoke plume
    if (this.hasCrashPlane) {
      for (const sm of this.smokeParticles) {
        sm.userData.phase = (sm.userData.phase + dt * 0.18) % 1;
        const ph = sm.userData.phase as number;
        sm.position.set(
          this.smokeOrigin.x + Math.sin(elapsed + ph * 6) * (0.25 + ph * 0.9),
          this.smokeOrigin.y + ph * 6.5,
          this.smokeOrigin.z + Math.cos(elapsed * 0.8 + ph * 5) * (0.25 + ph * 0.7),
        );
        const s = 0.36 + ph * 1.15;
        sm.scale.set(s, s, s);
      }
    }

    // Realistic Dynamic Fireflies: autonomous terrain-following meadow drift + staggered bioluminescent flash cycles!
    const targetOp = isNight && isCalmWeather ? 0.95 : 0;
    this.fireflyMat.opacity += (targetOp - this.fireflyMat.opacity) * Math.min(1, dt * 1.4);
    if (this.fireflyMat.opacity > 0.02) {
      this.fireflies.visible = true;
      const maxRange = 28;
      const maxRangeSq = maxRange * maxRange;
      for (let i = 0; i < this.fireflyAgents.length; i++) {
        const a = this.fireflyAgents[i];
        const dx = a.x - playerX;
        const dz = a.z - playerZ;
        if (!a.seeded || dx * dx + dz * dz > maxRangeSq) {
          const ang = Math.random() * Math.PI * 2;
          const rad = 3.5 + Math.random() * (maxRange - 4.5);
          a.x = playerX + Math.cos(ang) * rad;
          a.z = playerZ + Math.sin(ang) * rad;
          a.groundY = sampleGroundY ? sampleGroundY(a.x, a.z) : playerY;
          a.groundRefreshTimer = 0.25 * (0.5 + Math.random());
          a.y = a.groundY + a.hoverOffset;
          a.seeded = true;
        }

        // Organic lazy wandering velocity with gentle wind drift
        a.turnTimer -= dt;
        if (a.turnTimer <= 0) {
          a.turnTimer = 1.2 + Math.random() * 2.4;
          const steerAng = Math.random() * Math.PI * 2;
          const spd = 0.25 + Math.random() * 0.65;
          a.vx = Math.cos(steerAng) * spd;
          a.vz = Math.sin(steerAng) * spd;
        }
        a.x += (a.vx + windX * 0.06) * dt;
        a.z += (a.vz + windZ * 0.06) * dt;
        a.groundRefreshTimer -= dt;
        if (a.groundRefreshTimer <= 0) {
          a.groundRefreshTimer = 0.25;
          a.groundY = sampleGroundY ? sampleGroundY(a.x, a.z) : playerY;
        }
        const gY = sampleGroundY ? a.groundY : playerY;
        const targetY = gY + a.hoverOffset + Math.sin(elapsed * 1.45 + i * 1.9) * 0.36;
        a.y += (targetY - a.y) * Math.min(1, dt * 2.4);

        // Staggered realistic firefly lantern flash: sharp warm burst -> soft fade -> dark pause!
        const cyc = ((elapsed / a.flashPeriod) + a.flashPhase * 0.159) % 1;
        const flash =
          cyc < 0.14
            ? Math.sin((cyc / 0.14) * Math.PI * 0.5)
            : cyc < 0.42
              ? Math.pow(1 - (cyc - 0.14) / 0.28, 1.8)
              : 0.04;

        this.fireflyPos[i * 3] = a.x;
        this.fireflyPos[i * 3 + 1] = a.y;
        this.fireflyPos[i * 3 + 2] = a.z;
        this.fireflyCol[i * 3] = 0.88 * flash;
        this.fireflyCol[i * 3 + 1] = 1.0 * flash;
        this.fireflyCol[i * 3 + 2] = 0.32 * flash;
      }
      this.fireflies.geometry.attributes.position.needsUpdate = true;
      this.fireflies.geometry.attributes.color.needsUpdate = true;
    } else if (targetOp === 0) {
      this.fireflyMat.opacity = 0;
      this.fireflies.visible = false;
    }
  }

  dispose(): void {
    for (const g of this.boxGeoCache.values()) g.dispose();
    this.boxGeoCache.clear();
    for (const m of Object.values(this.mats)) {
      if ((m as THREE.MeshStandardMaterial).map) (m as THREE.MeshStandardMaterial).map!.dispose();
      m.dispose();
    }
    for (const m of this.paintMatCache.values()) {
      if (m.map) m.map.dispose();
      m.dispose();
    }
    this.paintMatCache.clear();
    this.lampBulbs.clear();
    this.fireflies.geometry.dispose();
    this.fireflyMat.dispose();
    this.fireflyTex.dispose();
    for (const sm of this.smokeParticles) this.group.remove(sm);
    this.smokeParticles.length = 0;
    this.hasCrashPlane = false;
    this.crashPlaneId = null;
    this.meshes.clear();
    this.propChunkCoords.clear();
    this.alivePropIds.clear();
    this.aliveCampfireIds.clear();
    this.campfireMeshes.clear();
  }
}