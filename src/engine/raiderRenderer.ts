/**
 * High-Detail Articulated Pixel-Textured 3D Renderer for Frontier Raiders
 *
 * Matches Zombie Renderer voxel-parity (32 px/m world-scaled UVs) with 3 distinct outlaw variants:
 * - Bandana Outlaw (weathered canvas duster, crimson mask, chest bandolier, knit beanie)
 * - Surplus Merc (olive tactical jacket, ballistic plate rig, steel helmet, goggles)
 * - Road Scavenger (charcoal biker jacket, amber face wrap, armor pauldrons, combat boots)
 */

import * as THREE from 'three';
import { RaiderEntity } from '../sim/raiders';

interface RaiderVisualNode {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  hitMeshes: THREE.Mesh[];
  alertPip: THREE.Mesh;
  muzzleFlash: THREE.Mesh;
  shadow: THREE.Mesh;
  ownedTextures: THREE.CanvasTexture[];
  ownedMaterials: THREE.Material[];
  ownedGeos: THREE.BufferGeometry[];
  lastFlash: boolean;
}

function createSeededRng(seed: number): () => number {
  let s = (seed ^ 0x85ebca6b) >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return ((s >>> 0) % 1000) / 1000;
  };
}

function makeWorldBox(
  w: number,
  h: number,
  d: number,
  mat: THREE.Material | THREE.Material[],
  castShadow = false,
  geoOut?: THREE.BufferGeometry[],
): THREE.Mesh {
  const geo = new THREE.BoxGeometry(w, h, d);
  const uv = geo.attributes.uv as THREE.BufferAttribute;
  const scales: Array<[number, number]> = [
    [d / 0.5, h / 0.5],
    [d / 0.5, h / 0.5],
    [w / 0.5, d / 0.5],
    [w / 0.5, d / 0.5],
    [w / 0.5, h / 0.5],
    [w / 0.5, h / 0.5],
  ];
  for (let f = 0; f < 6; f++) {
    const [su, sv] = scales[f];
    for (let k = 0; k < 4; k++) {
      const idx = f * 4 + k;
      uv.setXY(idx, uv.getX(idx) * su, uv.getY(idx) * sv);
    }
  }
  uv.needsUpdate = true;
  if (geoOut) geoOut.push(geo);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = castShadow;
  mesh.receiveShadow = true;
  return mesh;
}

function makeRaiderClothTex(base: number, accent: number, seed: number, pattern: 'canvas' | 'camo' | 'leather' | 'rig'): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 16;
  c.height = 16;
  const ctx = c.getContext('2d')!;
  const rnd = createSeededRng(seed);
  const br = (base >> 16) & 255;
  const bg = (base >> 8) & 255;
  const bb = base & 255;
  const ar = (accent >> 16) & 255;
  const ag = (accent >> 8) & 255;
  const ab = accent & 255;

  for (let y = 0; y < 16; y++) {
    for (let x = 0; x < 16; x++) {
      const n = Math.round((rnd() - 0.5) * 24);
      let r = br + n;
      let g = bg + n;
      let b = bb + n;
      if (pattern === 'camo') {
        const blob = Math.sin(x * 0.7 + y * 0.4) + Math.cos(y * 0.8 - x * 0.3);
        if (blob > 0.55) {
          r = ar + n; g = ag + n; b = ab + n;
        } else if (blob < -0.75) {
          r -= 18; g -= 16; b -= 14;
        }
      } else if (pattern === 'rig') {
        // MOLLE webbing horizontal straps & stitching
        if (y % 4 === 0 || x % 6 === 0) {
          r = ar + n; g = ag + n; b = ab + n;
        }
      } else if (pattern === 'leather') {
        const wear = y % 5 === 0 ? -16 : x === 0 || x === 15 ? -12 : 4;
        r += wear; g += wear; b += wear;
      } else {
        const weave = ((x + y) & 1) === 0 ? 7 : -7;
        r += weave; g += weave; b += weave;
        if (y % 6 === 0) {
          r = Math.round(r * 0.75 + ar * 0.25);
          g = Math.round(g * 0.75 + ag * 0.25);
          b = Math.round(b * 0.75 + ab * 0.25);
        }
      }
      ctx.fillStyle = `rgb(${Math.max(0, Math.min(255, r))},${Math.max(0, Math.min(255, g))},${Math.max(0, Math.min(255, b))})`;
      ctx.fillRect(x, y, 1, 1);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestMipmapLinearFilter;
  return tex;
}

function makeRaiderFaceTex(variant: number, seed: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 16;
  c.height = 16;
  const ctx = c.getContext('2d')!;
  const rnd = createSeededRng(seed);
  const maskRgb: [number, number, number] =
    variant === 0 ? [146, 40, 34] : variant === 1 ? [44, 48, 42] : [156, 102, 42];
  const capRgb: [number, number, number] =
    variant === 0 ? [44, 38, 34] : variant === 1 ? [58, 66, 52] : [36, 36, 40];

  for (let y = 0; y < 16; y++) {
    for (let x = 0; x < 16; x++) {
      const n = Math.round((rnd() - 0.5) * 20);
      let r = 198 + n;
      let g = 158 + n;
      let b = 124 + n;
      if (y <= 3) {
        r = capRgb[0] + n; g = capRgb[1] + n; b = capRgb[2] + n;
      } else if (y >= 9 || (y === 8 && (x <= 1 || x >= 14))) {
        // Gritty folded bandana / balaclava mask with dust creases
        const fold = (x + y) % 5 === 0 ? -16 : 6;
        r = maskRgb[0] + n + fold;
        g = maskRgb[1] + n + fold;
        b = maskRgb[2] + n + fold;
        // Subtle chalk skull teeth on Bandana Outlaw
        if (variant === 0 && y >= 11 && y <= 13 && (x === 5 || x === 7 || x === 9 || x === 11)) {
          r = 210; g = 202; b = 186;
        }
      } else if (variant === 1 && y >= 5 && y <= 7 && x >= 2 && x <= 13) {
        // Tactical dust goggles!
        const lens = (x >= 3 && x <= 6) || (x >= 9 && x <= 12);
        if (lens && y === 6) {
          r = 168; g = 132; b = 62; // tinted amber goggle glass
        } else {
          r = 34; g = 36; b = 38; // rubber goggle rim
        }
      } else if (y === 5 && ((x >= 3 && x <= 5) || (x >= 10 && x <= 12))) {
        r = 46; g = 36; b = 28; // furrowed brow
      } else if (y === 7 && (x === 4 || x === 11)) {
        r = 28; g = 26; b = 24; // narrowed hostile eye
      } else if (y === 7 && (x === 5 || x === 10)) {
        r = 212; g = 204; b = 192;
      }
      ctx.fillStyle = `rgb(${Math.max(0, Math.min(255, r))},${Math.max(0, Math.min(255, g))},${Math.max(0, Math.min(255, b))})`;
      ctx.fillRect(x, y, 1, 1);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  return tex;
}

export class RaiderSceneRenderer {
  private readonly parentGroup = new THREE.Group();
  private readonly nodes = new Map<number, RaiderVisualNode>();
  private readonly activeIds = new Set<number>();

  constructor(scene: THREE.Scene) {
    scene.add(this.parentGroup);
  }

  private disposeNode(node: RaiderVisualNode): void {
    this.parentGroup.remove(node.root);
    for (const t of node.ownedTextures) t.dispose();
    for (const m of node.ownedMaterials) m.dispose();
    for (const g of node.ownedGeos) g.dispose();
    node.ownedTextures.length = 0;
    node.ownedMaterials.length = 0;
    node.ownedGeos.length = 0;
  }

  private buildNode(raiderId: number): RaiderVisualNode {
    const root = new THREE.Group();
    const bodyGroup = new THREE.Group();
    root.add(bodyGroup);

    const ownedTextures: THREE.CanvasTexture[] = [];
    const ownedMaterials: THREE.Material[] = [];
    const ownedGeos: THREE.BufferGeometry[] = [];
    const trackMat = <T extends THREE.Material>(m: T): T => {
      ownedMaterials.push(m);
      return m;
    };

    const variant = Math.abs(raiderId) % 3;
    const seed = raiderId * 79 + 13;

    const coatBase = variant === 0 ? 0x524234 : variant === 1 ? 0x434d3a : 0x35373c;
    const coatAccent = variant === 0 ? 0x2f251d : variant === 1 ? 0x2c3326 : 0x5c4230;
    const rigBase = variant === 0 ? 0x382c22 : variant === 1 ? 0x3a3e34 : 0x453b32;
    const pantsBase = variant === 0 ? 0x343a44 : variant === 1 ? 0x3d4436 : 0x2c2e34;

    const coatTex = makeRaiderClothTex(coatBase, coatAccent, seed + 1, variant === 1 ? 'camo' : variant === 2 ? 'leather' : 'canvas');
    const rigTex = makeRaiderClothTex(rigBase, 0x22201d, seed + 2, 'rig');
    const pantsTex = makeRaiderClothTex(pantsBase, 0x242822, seed + 3, variant === 1 ? 'camo' : 'canvas');
    const bootTex = makeRaiderClothTex(0x282320, 0x181513, seed + 4, 'leather');
    const faceTex = makeRaiderFaceTex(variant, seed + 5);
    const hoodTex = makeRaiderClothTex(variant === 1 ? 0x3a4234 : 0x2d2825, 0x1d1a18, seed + 6, 'canvas');
    const gunTex = makeRaiderClothTex(0x262a2e, 0x181a1c, seed + 7, 'canvas');
    const woodTex = makeRaiderClothTex(0x6e472a, 0x4a2e1a, seed + 8, 'leather');
    ownedTextures.push(coatTex, rigTex, pantsTex, bootTex, faceTex, hoodTex, gunTex, woodTex);

    const coatMat = trackMat(new THREE.MeshStandardMaterial({ map: coatTex, roughness: 0.86 }));
    const rigMat = trackMat(new THREE.MeshStandardMaterial({ map: rigTex, roughness: 0.8 }));
    const pantsMat = trackMat(new THREE.MeshStandardMaterial({ map: pantsTex, roughness: 0.9 }));
    const bootMat = trackMat(new THREE.MeshStandardMaterial({ map: bootTex, roughness: 0.88 }));
    const faceMat = trackMat(new THREE.MeshStandardMaterial({ map: faceTex, roughness: 0.84 }));
    const hoodMat = trackMat(new THREE.MeshStandardMaterial({ map: hoodTex, roughness: 0.9 }));
    const gloveMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x2b2826, roughness: 0.88 }));
    const gunMat = trackMat(new THREE.MeshStandardMaterial({ map: gunTex, roughness: 0.44, metalness: 0.65 }));
    const woodMat = trackMat(new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.82 }));
    const brassMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xc9a24b, roughness: 0.4, metalness: 0.72 }));

    const hitMeshes: THREE.Mesh[] = [];

    // Torso + layered ballistic chest rig + mag pouches + belt + backpack!
    const torso = makeWorldBox(0.42, 0.56, 0.24, coatMat, true, ownedGeos);
    torso.position.set(0, 1.07, 0);
    bodyGroup.add(torso);
    hitMeshes.push(torso);

    const plateRig = makeWorldBox(0.36, 0.36, 0.28, rigMat, false, ownedGeos);
    plateRig.position.set(0, 1.12, 0.005);
    bodyGroup.add(plateRig);

    for (let p = -1; p <= 1; p++) {
      const pouch = makeWorldBox(0.085, 0.13, 0.055, rigMat, false, ownedGeos);
      pouch.position.set(p * 0.105, 1.01, 0.155);
      bodyGroup.add(pouch);
    }

    const pack = makeWorldBox(0.30, 0.38, 0.15, rigMat, false, ownedGeos);
    pack.position.set(0, 1.12, -0.18);
    bodyGroup.add(pack);

    const belt = makeWorldBox(0.44, 0.075, 0.265, bootMat, false, ownedGeos);
    belt.position.set(0, 0.81, 0);
    bodyGroup.add(belt);

    // Head with masked portrait + optional combat helmet or beanie cuff
    const headGeo = new THREE.BoxGeometry(0.25, 0.27, 0.25);
    ownedGeos.push(headGeo);
    const head = new THREE.Mesh(headGeo, [hoodMat, hoodMat, hoodMat, hoodMat, faceMat, hoodMat]);
    head.position.set(0, 1.50, 0);
    head.castShadow = true;
    head.receiveShadow = true;
    bodyGroup.add(head);
    hitMeshes.push(head);

    if (variant === 1) {
      const helmet = makeWorldBox(0.29, 0.13, 0.29, hoodMat, false, ownedGeos);
      helmet.position.set(0, 1.61, -0.01);
      bodyGroup.add(helmet);
    } else if (variant === 2) {
      // Scavenger armored shoulder pauldron
      const pauldron = makeWorldBox(0.18, 0.12, 0.19, rigMat, false, ownedGeos);
      pauldron.position.set(-0.29, 1.32, 0);
      bodyGroup.add(pauldron);
    }

    // Articulated arms with tactical fingerless gloves
    const leftArm = new THREE.Group();
    leftArm.position.set(-0.28, 1.28, 0);
    const lArmM = makeWorldBox(0.135, 0.42, 0.135, coatMat, false, ownedGeos);
    lArmM.position.set(0, -0.18, 0);
    const lGlove = makeWorldBox(0.115, 0.12, 0.115, gloveMat, false, ownedGeos);
    lGlove.position.set(0, -0.43, 0);
    leftArm.add(lArmM, lGlove);
    bodyGroup.add(leftArm);
    hitMeshes.push(lArmM);

    const rightArm = new THREE.Group();
    rightArm.position.set(0.28, 1.28, 0);
    const rArmM = makeWorldBox(0.135, 0.42, 0.135, coatMat, false, ownedGeos);
    rArmM.position.set(0, -0.18, 0);
    const rGlove = makeWorldBox(0.115, 0.12, 0.115, gloveMat, false, ownedGeos);
    rGlove.position.set(0, -0.43, 0);
    rightArm.add(rArmM, rGlove);

    // Detailed AKM / Frontier Rifle with curved mag, wooden furniture & muzzle flash
    const receiver = makeWorldBox(0.056, 0.085, 0.24, gunMat, false, ownedGeos);
    receiver.position.set(-0.04, -0.35, 0.10);
    const barrel = makeWorldBox(0.036, 0.04, 0.48, gunMat, false, ownedGeos);
    barrel.position.set(-0.04, -0.34, 0.44);
    const handguard = makeWorldBox(0.05, 0.06, 0.22, woodMat, false, ownedGeos);
    handguard.position.set(-0.04, -0.355, 0.30);
    const mag = makeWorldBox(0.038, 0.16, 0.065, gunMat, false, ownedGeos);
    mag.position.set(-0.04, -0.45, 0.16);
    mag.rotation.x = 0.22;
    const stock = makeWorldBox(0.052, 0.10, 0.25, woodMat, false, ownedGeos);
    stock.position.set(-0.04, -0.38, -0.12);
    const slingRing = makeWorldBox(0.02, 0.02, 0.04, brassMat, false, ownedGeos);
    slingRing.position.set(-0.04, -0.39, 0.0);
    rightArm.add(receiver, barrel, handguard, mag, stock, slingRing);

    const flashMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xffd27a }));
    const muzzleFlash = makeWorldBox(0.12, 0.12, 0.18, flashMat, false, ownedGeos);
    muzzleFlash.position.set(-0.04, -0.34, 0.72);
    muzzleFlash.visible = false;
    rightArm.add(muzzleFlash);
    bodyGroup.add(rightArm);
    hitMeshes.push(rArmM);

    // Legs with knee pads & heavy tactical boots
    const buildLeg = (sideX: number) => {
      const leg = new THREE.Group();
      leg.position.set(sideX, 0.78, 0);
      const pants = makeWorldBox(0.165, 0.56, 0.165, pantsMat, false, ownedGeos);
      pants.position.set(0, -0.28, 0);
      const kneePad = makeWorldBox(0.175, 0.11, 0.06, rigMat, false, ownedGeos);
      kneePad.position.set(0, -0.34, 0.075);
      const boot = makeWorldBox(0.175, 0.22, 0.22, bootMat, false, ownedGeos);
      boot.position.set(0, -0.67, 0.02);
      leg.add(pants, kneePad, boot);
      hitMeshes.push(pants);
      return leg;
    };
    const leftLeg = buildLeg(-0.11);
    const rightLeg = buildLeg(0.11);
    bodyGroup.add(leftLeg, rightLeg);

    // Soft grounded contact shadow disc beneath boots with polygonOffset (zero Z-fighting!)
    const shadowGeo = new THREE.CircleGeometry(0.28, 14);
    ownedGeos.push(shadowGeo);
    const shadow = new THREE.Mesh(
      shadowGeo,
      trackMat(
        new THREE.MeshBasicMaterial({
          color: 0x090b0d,
          transparent: true,
          opacity: 0.22,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -1,
          polygonOffsetUnits: -2,
        }),
      ),
    );
    shadow.castShadow = false;
    shadow.rotation.x = -Math.PI * 0.5;
    shadow.position.set(0, 0.016, 0);
    root.add(shadow);

    const pipMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xe6a23c }));
    const alertPip = makeWorldBox(0.09, 0.24, 0.09, pipMat, false, ownedGeos);
    alertPip.position.set(0, 1.96, 0);
    alertPip.visible = false;
    root.add(alertPip);

    this.parentGroup.add(root);
    return {
      root,
      bodyGroup,
      leftArm,
      rightArm,
      leftLeg,
      rightLeg,
      hitMeshes,
      alertPip,
      muzzleFlash,
      shadow,
      ownedTextures,
      ownedMaterials,
      ownedGeos,
      lastFlash: false,
    };
  }

  sync(raiders: RaiderEntity[]): void {
    this.activeIds.clear();
    for (const r of raiders) {
      this.activeIds.add(r.id);
      let node = this.nodes.get(r.id);
      if (!node) {
        node = this.buildNode(r.id);
        this.nodes.set(r.id, node);
      }
      node.root.position.set(r.x, r.y, r.z);
      node.root.rotation.y = r.yaw;

      const flash = r.hitFlashTimer > 0;
      if (flash !== node.lastFlash) {
        node.lastFlash = flash;
        for (const m of node.hitMeshes) {
          const mats = Array.isArray(m.material) ? m.material : [m.material];
          for (const raw of mats) {
            if ('emissive' in raw && raw.emissive && typeof (raw.emissive as THREE.Color).setHex === 'function') {
              const mat = raw as THREE.MeshStandardMaterial;
              mat.emissive.setHex(flash ? 0xf2e4d0 : 0x000000);
              mat.emissiveIntensity = flash ? 0.65 : 0;
            }
          }
        }
      }

      if (!r.alive) {
        const e = 1 - (1 - r.koTimer) * (1 - r.koTimer);
        const fallAng = -e * (Math.PI / 2 - 0.08);
        node.bodyGroup.rotation.x = fallAng;
        node.bodyGroup.position.y = e * 0.18;
        node.alertPip.visible = false;
        node.muzzleFlash.visible = false;
        node.shadow.visible = true;
        node.shadow.position.set(0, 0.018, Math.sin(fallAng) * 0.74);
        node.shadow.rotation.set(-Math.PI * 0.5, 0, 0);
        node.shadow.scale.set(1.15, 2.35 * Math.max(0.42, e), 1);
        continue;
      }

      const inCover = Boolean((r as RaiderEntity & { inCover?: boolean }).inCover);
      const fireFlash = ((r as RaiderEntity & { muzzleFlashTimer?: number }).muzzleFlashTimer ?? 0) > 0;
      const stumble = r.stumbleTimer > 0 ? Math.sin(r.stumbleTimer * 24) * 0.22 * r.stumbleTimer : 0;
      node.muzzleFlash.visible = fireFlash;
      node.bodyGroup.rotation.x = (inCover ? 0.22 : 0) + (r.stumbleZone === 'head' ? -stumble * 1.4 : stumble);
      node.bodyGroup.rotation.z = r.stumbleZone === 'limbs' ? stumble * 1.3 : 0;
      node.bodyGroup.position.y = inCover ? -0.32 : 0;
      node.shadow.visible = true;
      node.shadow.position.set(0, 0.016, 0);
      node.shadow.rotation.set(-Math.PI * 0.5, 0, 0);
      node.shadow.scale.set(1, 1, 1);

      const spd = Math.sqrt(r.vx * r.vx + r.vz * r.vz);
      const s = Math.sin(r.stridePhase) * Math.min(1, spd / 1.9);
      node.leftLeg.rotation.x = (inCover ? -0.65 : 0) + s * 0.55;
      node.rightLeg.rotation.x = (inCover ? -0.55 : 0) - s * 0.55;

      const aiming = r.state === 'combat' || r.state === 'suspicious';
      const recoilLift = fireFlash ? -0.14 : 0;
      const aimPitch = r.pitch ?? 0;
      node.rightArm.rotation.x = (aiming ? -aimPitch : 0.42) + recoilLift;
      node.rightArm.rotation.y = aiming ? -0.06 : 0.08;
      node.leftArm.rotation.x = (aiming ? -aimPitch - 0.08 : 0.28 + s * 0.25) + recoilLift * 0.7;
      node.leftArm.rotation.y = aiming ? -0.22 : 0;
      node.leftArm.rotation.z = aiming ? 0.35 : 0.12;

      node.alertPip.visible = r.detectionMeter > 0.15;
      if (node.alertPip.visible) {
        const pm = node.alertPip.material as THREE.MeshBasicMaterial;
        pm.color.setHex(r.state === 'combat' ? 0xd94436 : 0xe8a838);
      }
    }

    for (const [id, node] of this.nodes.entries()) {
      if (!this.activeIds.has(id)) {
        this.disposeNode(node);
        this.nodes.delete(id);
      }
    }
  }

  dispose(): void {
    for (const node of this.nodes.values()) {
      this.disposeNode(node);
    }
    this.nodes.clear();
    this.activeIds.clear();
  }
}