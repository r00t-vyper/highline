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
        const rust = (((x * 41 + y * 29) & 31) > 25) || x === 0 || y === 15;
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
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  return new THREE.MeshStandardMaterial({ map: tex, roughness, metalness });
}

export class WorldPropsRenderer {
  readonly group = new THREE.Group();
  private readonly meshes = new Map<string, THREE.Group>();
  private readonly campfireMeshes = new Map<string, { root: THREE.Group; flames: THREE.Mesh[] }>();
  private readonly mats: Record<string, THREE.Material>;
  private readonly fireflies: THREE.Points;
  private readonly fireflyPos: Float32Array;
  private readonly fireflyMat: THREE.PointsMaterial;
  private smokeParticles: THREE.Mesh[] = [];
  private smokeOrigin = new THREE.Vector3();
  private hasCrashPlane = false;

  constructor() {
    this.mats = {
      aluminum: makePropMat(0x9ca4a8, 0x3b3532, 0.48, 0.55),
      planeStripe: makePropMat(0x8d3228, 0x42201b, 0.58, 0.25),
      bone: makePropMat(0xd4cbb8, 0x9b917d, 0.88, 0.02),
      pickup: makePropMat(0x4c6654, 0x6b3a26, 0.66, 0.3),
      sedan: makePropMat(0x525e6c, 0x6b3a26, 0.64, 0.32),
      ambulanceWhite: makePropMat(0xd9dbd6, 0x7a7e78, 0.52, 0.22),
      ambulanceRed: makePropMat(0xa82e26, 0x6b1e1a, 0.54, 0.18),
      tire: makePropMat(0x1f2123, 0x141618, 0.92, 0.04),
      glass: new THREE.MeshStandardMaterial({ color: 0x324652, roughness: 0.22, metalness: 0.35 }),
      signYellow: makePropMat(0xc4a438, 0x6b3a26, 0.62, 0.35),
      smoke: new THREE.MeshBasicMaterial({ color: 0x262524, transparent: true, opacity: 0.48 }),
      lampIron: makePropMat(0x282d30, 0x3f3329, 0.46, 0.72),
      lampGlow: new THREE.MeshStandardMaterial({
        color: 0xffd996,
        emissive: 0xffaa44,
        emissiveIntensity: 1.55,
        roughness: 0.25,
      }),
      riverStone: makePropMat(0x6d6c68, 0x44423e, 0.9, 0.06),
      firewood: makePropMat(0x543822, 0x261a11, 0.88, 0.03),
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

    // Night fireflies particle cloud (72 warm golden-lime bioluminescent specks)
    const count = 72;
    this.fireflyPos = new Float32Array(count * 3);
    const ffGeo = new THREE.BufferGeometry();
    ffGeo.setAttribute('position', new THREE.BufferAttribute(this.fireflyPos, 3));
    this.fireflyMat = new THREE.PointsMaterial({
      color: 0xd8f56a,
      size: 0.14,
      transparent: true,
      opacity: 0,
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
    ) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
      m.position.set(x, y, z);
      m.rotation.set(rx, ry, rz);
      m.castShadow = true;
      m.receiveShadow = true;
      root.add(m);
      return m;
    };

    if (p.kind === 'crashed_plane') {
      // Tilted nose-in bush plane fuselage + broken wings + tail stabilizer + cockpit glass
      box(4.8, 1.35, 1.45, 0, 0.78, 0, this.mats.aluminum, 0, 0, -0.14);
      box(4.6, 0.26, 1.5, 0, 0.84, 0, this.mats.planeStripe, 0, 0, -0.14);
      box(1.3, 0.65, 1.28, 1.2, 1.32, 0, this.mats.glass, 0, 0, -0.2);
      // Left & bent right wing
      box(1.45, 0.16, 4.4, 0.4, 1.38, -2.5, this.mats.aluminum, 0.16, 0.1, -0.12);
      box(1.45, 0.16, 3.6, 0.3, 0.65, 2.2, this.mats.aluminum, -0.34, -0.22, -0.1);
      // Tail fin & snapped propeller hub
      box(1.1, 1.4, 0.14, -2.1, 1.85, 0, this.mats.planeStripe, 0, 0, -0.22);
      box(0.5, 0.5, 0.5, 2.45, 0.45, 0, this.mats.tire);
      box(0.08, 1.5, 0.14, 2.72, 0.48, 0, this.mats.tire, 0.45, 0, 0);

      this.hasCrashPlane = true;
      this.smokeOrigin.set(p.x + 2.1, p.y + 0.9, p.z);
      if (this.smokeParticles.length === 0) {
        for (let i = 0; i < 12; i++) {
          const sm = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.42, 0.42), this.mats.smoke);
          sm.userData.phase = i / 12;
          this.group.add(sm);
          this.smokeParticles.push(sm);
        }
      }
    } else if (p.kind === 'skeleton') {
      // Grounded pixel-style human skeleton (skull, spine, ribcage, pelvis, arms, legs)
      box(0.24, 0.22, 0.24, 0, 0.12, -0.68, this.mats.bone, 0.1, 0.3, 0.15);
      box(0.12, 0.1, 0.52, 0, 0.08, -0.26, this.mats.bone);
      box(0.36, 0.16, 0.32, 0, 0.1, -0.34, this.mats.bone);
      box(0.3, 0.12, 0.18, 0, 0.08, 0.06, this.mats.bone);
      box(0.1, 0.09, 0.56, -0.24, 0.06, -0.18, this.mats.bone, 0, 0.35, 0);
      box(0.1, 0.09, 0.54, 0.26, 0.06, -0.24, this.mats.bone, 0, -0.42, 0);
      box(0.11, 0.1, 0.68, -0.14, 0.06, 0.44, this.mats.bone, 0, 0.12, 0);
      box(0.11, 0.1, 0.68, 0.16, 0.06, 0.42, this.mats.bone, 0, -0.18, 0);
    } else if (p.kind === 'broken_ambulance') {
      // White & crimson county ambulance box van
      box(4.2, 0.85, 1.95, 0, 0.72, 0, this.mats.ambulanceWhite);
      box(2.55, 1.25, 1.98, -0.78, 1.56, 0, this.mats.ambulanceWhite);
      box(2.6, 0.26, 2.02, -0.78, 1.38, 0, this.mats.ambulanceRed);
      box(1.3, 0.85, 1.78, 1.1, 1.36, 0, this.mats.ambulanceWhite);
      box(0.12, 0.56, 1.52, 1.72, 1.44, 0, this.mats.glass);
      box(0.4, 0.16, 0.9, 1.1, 1.88, 0, this.mats.ambulanceRed);
      for (const [wx, wz] of [[-1.35, -0.95], [-1.35, 0.95], [1.35, -0.95], [1.35, 0.95]]) {
        box(0.62, 0.62, 0.28, wx, 0.32, wz, this.mats.tire);
      }
    } else if (p.kind === 'broken_pickup') {
      box(3.9, 0.72, 1.75, 0, 0.66, 0, this.mats.pickup);
      box(1.35, 0.78, 1.65, 0.25, 1.34, 0, this.mats.pickup);
      box(0.1, 0.56, 1.45, 0.9, 1.36, 0, this.mats.glass);
      for (const [wx, wz] of [[-1.25, -0.88], [-1.25, 0.88], [1.2, -0.88], [1.2, 0.88]]) {
        box(0.58, 0.58, 0.26, wx, 0.3, wz, this.mats.tire);
      }
    } else if (p.kind === 'broken_sedan') {
      box(3.7, 0.64, 1.68, 0, 0.58, 0, this.mats.sedan);
      box(1.7, 0.64, 1.52, -0.1, 1.18, 0, this.mats.sedan);
      box(1.76, 0.42, 1.34, -0.1, 1.2, 0, this.mats.glass);
      for (const [wx, wz] of [[-1.18, -0.84], [-1.18, 0.84], [1.18, -0.84], [1.18, 0.84]]) {
        box(0.54, 0.54, 0.24, wx, 0.28, wz, this.mats.tire);
      }
    } else if (p.kind === 'street_sign') {
      box(0.1, 2.35, 0.1, 0, 1.175, 0, this.mats.aluminum, 0, 0, 0.06);
      box(0.95, 0.36, 0.06, 0, 2.18, 0, this.mats.signYellow, 0, 0, -0.05);
    } else if (p.kind === 'street_lamp') {
      // Cast-iron Frontier Town streetlamp with plinth, tall post, arm bracket, warm lantern & cap
      box(0.36, 0.32, 0.36, 0, 0.16, 0, this.mats.lampIron);
      box(0.14, 3.35, 0.14, 0, 1.85, 0, this.mats.lampIron);
      box(0.68, 0.09, 0.1, 0.28, 3.45, 0, this.mats.lampIron);
      box(0.28, 0.32, 0.28, 0.56, 3.24, 0, this.mats.lampGlow);
      box(0.38, 0.08, 0.38, 0.56, 3.43, 0, this.mats.lampIron);
    }

    root.position.set(p.x, p.y, p.z);
    root.rotation.y = p.yaw;
    return root;
  }

  private buildCampfireMesh(x: number, y: number, z: number): { root: THREE.Group; flames: THREE.Mesh[] } {
    const root = new THREE.Group();
    root.position.set(x, y, z);

    // Ring of 8 river cobble stones around the ember pit
    for (let i = 0; i < 8; i++) {
      const ang = (i / 8) * Math.PI * 2;
      const st = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.1, 0.11), this.mats.riverStone);
      st.position.set(Math.cos(ang) * 0.22, 0.06, Math.sin(ang) * 0.22);
      st.rotation.y = -ang + 0.2;
      st.castShadow = true;
      st.receiveShadow = true;
      root.add(st);
    }

    // Glowing coal ember bed
    const embers = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.05, 0.28), this.mats.emberBed);
    embers.position.set(0, 0.04, 0);
    root.add(embers);

    // 3 crossed split pine firewood logs
    for (let i = 0; i < 3; i++) {
      const log = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.075, 0.08), this.mats.firewood);
      log.position.set(0, 0.11 + i * 0.015, 0);
      log.rotation.set(0.22, (i / 3) * Math.PI + 0.25, 0.16);
      log.castShadow = true;
      root.add(log);
    }

    // 3 animated flickering flame cones/pyramids
    const flames: THREE.Mesh[] = [];
    const specs: Array<[number, number, number, THREE.Material]> = [
      [0, 0.26, 0.14, this.mats.flameOuter],
      [0.05, 0.24, 0.1, this.mats.flameOuter],
      [-0.04, 0.28, 0.09, this.mats.flameInner],
    ];
    for (const [fx, fy, sz, mat] of specs) {
      const fl = new THREE.Mesh(new THREE.ConeGeometry(sz, sz * 2.4, 4), mat);
      fl.position.set(fx, fy, (fx - 0.01) * 0.6);
      fl.userData.baseY = fy;
      fl.userData.baseScale = 1.0;
      root.add(fl);
      flames.push(fl);
    }

    return { root, flames };
  }

  syncCampfires(campfires: Array<{ key: string; x: number; y: number; z: number }>, elapsed: number): void {
    const alive = new Set<string>();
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

  sync(props: WorldPropPlacement[]): void {
    const alive = new Set<string>();
    for (const p of props) {
      alive.add(p.id);
      let g = this.meshes.get(p.id);
      if (!g) {
        g = this.buildProp(p);
        this.meshes.set(p.id, g);
        this.group.add(g);
      }
      g.position.set(p.x, p.y, p.z);
    }
    for (const [id, g] of this.meshes) {
      if (!alive.has(id)) {
        this.group.remove(g);
        this.meshes.delete(id);
      }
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
  ): void {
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
        const s = 0.5 + ph * 1.9;
        sm.scale.set(s, s, s);
      }
    }

    // Weather-dependent Night Fireflies (visible during calm clear/fog/night/full_moon evenings, hidden in blizzard/squall/day)
    const targetOp = isNight && isCalmWeather ? 0.85 : 0;
    this.fireflyMat.opacity += (targetOp - this.fireflyMat.opacity) * Math.min(1, dt * 1.8);
    if (this.fireflyMat.opacity > 0.02) {
      const count = this.fireflyPos.length / 3;
      for (let i = 0; i < count; i++) {
        const ang = i * 2.39996 + elapsed * 0.08;
        const dist = 4 + ((i * 19) % 24);
        this.fireflyPos[i * 3] = playerX + Math.cos(ang) * dist + Math.sin(elapsed * 1.4 + i) * 0.6;
        this.fireflyPos[i * 3 + 1] = playerY + 0.5 + ((i * 7) % 30) * 0.09 + Math.sin(elapsed * 2.1 + i * 1.7) * 0.35;
        this.fireflyPos[i * 3 + 2] = playerZ + Math.sin(ang) * dist + Math.cos(elapsed * 1.2 + i) * 0.6;
      }
      this.fireflies.geometry.attributes.position.needsUpdate = true;
    }
  }

  dispose(): void {
    for (const m of Object.values(this.mats)) m.dispose();
    this.fireflies.geometry.dispose();
    this.fireflyMat.dispose();
  }
}
