/**
 * Shared Layered 3D Voxel Humanoid Rig (PlayerRig)
 *
 * Used BOTH by Multiplayer Remote Players (`RemotePlayerRenderer`) AND the
 * interactive 3D survivor preview inside the `[Tab]` / `[I]` Equipment Modal.
 * Preserves exact 32 px/m box UV pixel parity and 16x16 NearestFilter pixel textures:
 * - Layer 0: Skin, hair & 16x16 weathered survivor face
 * - Layer 1: Clothing textures driven by `jacket` / `pants` / `boots` GearRegistry defs + outfitHex
 * - Layer 2: Inflated armor/vest/hat/face-mask shells (`transparent: false`, `alphaTest: 0.5`,
 *            `side: THREE.DoubleSide`), 3D back-mounted backpack scaled by tier, and left-wrist wristwatch!
 */

import * as THREE from 'three';
import {
  GearTextureSpec,
  NetGearSignature,
  getGearItem,
} from '../sim/gearRegistry';
import { DEFAULT_OUTFIT_HEX } from '../sim/netProtocol';

function createSeededRng(seed: number): () => number {
  let s = (seed ^ 0x9e3779b9) >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return ((s >>> 0) % 1000) / 1000;
  };
}

function parseHexColor(hexStr: string | undefined, fallback = 0x555e50): number {
  if (!hexStr) return fallback;
  const cleaned = hexStr.replace('#', '');
  const n = parseInt(cleaned, 16);
  return Number.isFinite(n) ? n : fallback;
}

function applyRigBoxUVs(geo: THREE.BoxGeometry, w: number, h: number, d: number): THREE.BoxGeometry {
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
  return geo;
}

function makeGearPatternTex(
  spec: GearTextureSpec,
  seed: number,
  cutoutAlpha = false,
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 16;
  c.height = 16;
  const ctx = c.getContext('2d')!;
  const rnd = createSeededRng(seed);

  const base = parseHexColor(spec.baseHex, 0x5a6352);
  const acc = parseHexColor(spec.accentHex, 0x353c30);
  const det = parseHexColor(spec.detailHex ?? spec.accentHex, acc);

  const br = (base >> 16) & 255;
  const bg = (base >> 8) & 255;
  const bb = base & 255;
  const ar = (acc >> 16) & 255;
  const ag = (acc >> 8) & 255;
  const ab = acc & 255;
  const dr = (det >> 16) & 255;
  const dg = (det >> 8) & 255;
  const db = det & 255;

  for (let y = 0; y < 16; y++) {
    for (let x = 0; x < 16; x++) {
      // Optional crisp cutout vents/slits for outer Layer 2 armor shells (alphaTest: 0.5)
      if (cutoutAlpha && (spec.pattern === 'kevlar_rig' || spec.pattern === 'plate_carrier')) {
        if ((y === 15 && (x === 0 || x === 15)) || (y === 0 && (x === 7 || x === 8))) {
          ctx.clearRect(x, y, 1, 1);
          continue;
        }
      }
      const grain = Math.round((rnd() - 0.5) * 18);
      let r = br + grain;
      let g = bg + grain;
      let b = bb + grain;

      if (spec.pattern === 'flannel_plaid') {
        if (x % 4 === 0 || y % 4 === 0) {
          r = ar + grain;
          g = ag + grain;
          b = ab + grain;
        } else if (x % 4 === 2 && y % 4 === 2) {
          r = dr + grain;
          g = dg + grain;
          b = db + grain;
        }
      } else if (spec.pattern === 'plate_carrier' || spec.pattern === 'kevlar_rig') {
        const molle = y % 3 === 1 || x % 4 === 0;
        if (molle) {
          r = ar + grain;
          g = ag + grain;
          b = ab + grain;
        } else if (y === 4 || y === 10) {
          r = dr + grain;
          g = dg + grain;
          b = db + grain;
        }
      } else if (spec.pattern === 'hazmat_suit') {
        if (y === 7 || y === 8 || x === 0 || x === 15) {
          r = ar + grain;
          g = ag + grain;
          b = ab + grain;
        }
      } else if (spec.pattern === 'denim_jeans' || spec.pattern === 'cargo_pants') {
        const twill = (x + y) % 3 === 0 ? 10 : -8;
        r += twill;
        g += twill;
        b += twill + 3;
        if (spec.pattern === 'cargo_pants' && y >= 5 && y <= 9 && (x <= 3 || x >= 12)) {
          r = ar + grain;
          g = ag + grain;
          b = ab + grain;
        }
      } else if (spec.pattern === 'tattered_shirt') {
        if (((x * 13 + y * 29) & 15) > 12) {
          r = ar + grain;
          g = ag + grain;
          b = ab + grain;
        }
      } else if (spec.pattern === 'leather_duster' || spec.pattern === 'work_boots' || spec.pattern === 'combat_boots') {
        if (y % 5 === 0 || x === 7) {
          r = ar + grain;
          g = ag + grain;
          b = ab + grain;
        }
      } else if (spec.pattern === 'backpack_shell') {
        if (y === 4 || y === 12 || x === 3 || x === 12) {
          r = ar + grain;
          g = ag + grain;
          b = ab + grain;
        }
      } else if (spec.pattern === 'face_mask') {
        if (y >= 6 && y <= 10 && x >= 4 && x <= 11) {
          r = dr + grain;
          g = dg + grain;
          b = db + grain;
        } else if (y === 2 || y === 14) {
          r = ar + grain;
          g = ag + grain;
          b = ab + grain;
        }
      } else if (spec.pattern === 'helmet_shell' || spec.pattern === 'knit_beanie') {
        if (y === 13 || y === 14) {
          r = ar + grain;
          g = ag + grain;
          b = ab + grain;
        }
      } else {
        if (((x ^ y) & 1) === 0) {
          r = Math.round(r * 0.65 + ar * 0.35);
          g = Math.round(g * 0.65 + ag * 0.35);
          b = Math.round(b * 0.65 + ab * 0.35);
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
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  return tex;
}

function makeSurvivorFaceTex(seed: number, hairHex: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 16;
  c.height = 16;
  const ctx = c.getContext('2d')!;
  const rnd = createSeededRng(seed);
  const hr = (hairHex >> 16) & 255;
  const hg = (hairHex >> 8) & 255;
  const hb = hairHex & 255;

  for (let y = 0; y < 16; y++) {
    for (let x = 0; x < 16; x++) {
      const grain = Math.round((rnd() - 0.5) * 14);
      let r = 216 + grain;
      let g = 172 + grain;
      let b = 138 + grain;
      if (y <= 3 || (y === 4 && (x <= 1 || x >= 14))) {
        r = hr + grain;
        g = hg + grain;
        b = hb + grain;
      } else if (y === 5 && ((x >= 3 && x <= 5) || (x >= 10 && x <= 12))) {
        r = 56;
        g = 40;
        b = 28;
      } else if (y === 7 && (x === 4 || x === 11)) {
        r = 30;
        g = 38;
        b = 46;
      } else if (y === 7 && (x === 5 || x === 10)) {
        r = 232;
        g = 230;
        b = 224;
      } else if ((y === 8 || y === 9) && (x === 7 || x === 8)) {
        r -= 16;
        g -= 16;
        b -= 14;
      } else if (y === 11 && x >= 6 && x <= 9) {
        r = 148;
        g = 92;
        b = 82;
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

function makeHairTex(seed: number, hairHex: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 16;
  c.height = 16;
  const ctx = c.getContext('2d')!;
  const rnd = createSeededRng(seed);
  const hr = (hairHex >> 16) & 255;
  const hg = (hairHex >> 8) & 255;
  const hb = hairHex & 255;
  for (let y = 0; y < 16; y++) {
    for (let x = 0; x < 16; x++) {
      const grain = Math.round((rnd() - 0.5) * 18);
      ctx.fillStyle = `rgb(${Math.max(0, Math.min(255, hr + grain))},${Math.max(0, Math.min(255, hg + grain))},${Math.max(0, Math.min(255, hb + grain))})`;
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

export interface PlayerRigOptions {
  seed?: number;
  outfitHex?: number;
  gear?: NetGearSignature | null;
  showShadow?: boolean;
}

export interface PlayerRigAnimOptions {
  anim: string;
  stance?: 'stand' | 'crouch' | 'prone';
  pitch?: number;
  stridePhase: number;
  swingPhase?: number;
  timeSec: number;
  hitFlash?: number;
  sleeping?: boolean;
  alive?: boolean;
}

export class PlayerRig {
  readonly root = new THREE.Group();
  readonly bodyGroup = new THREE.Group();
  readonly headPivot = new THREE.Group();
  readonly leftArm = new THREE.Group();
  readonly rightArm = new THREE.Group();
  readonly leftLeg = new THREE.Group();
  readonly rightLeg = new THREE.Group();
  readonly heldGun = new THREE.Group();
  readonly heldMelee = new THREE.Group();
  readonly heldBlock: THREE.Mesh;

  private readonly seed: number;
  private outfitHex: number;
  private lastGearSigKey = '';

  // Base static geometries/materials/textures
  private readonly staticGeos: THREE.BufferGeometry[] = [];
  private readonly staticMats: THREE.Material[] = [];
  private readonly staticTexs: THREE.Texture[] = [];

  // Layer 1 clothing refs (swapped cleanly when jacket/pants/boots change)
  private readonly torsoMesh: THREE.Mesh;
  private readonly lSleeveMesh: THREE.Mesh;
  private readonly rSleeveMesh: THREE.Mesh;
  private readonly lThighMesh: THREE.Mesh;
  private readonly rThighMesh: THREE.Mesh;
  private readonly lBootMesh: THREE.Mesh;
  private readonly rBootMesh: THREE.Mesh;
  private readonly headMesh: THREE.Mesh;

  // Dynamic gear Layer 2 attachments + textures/mats/geos disposed on gear change
  private readonly gearAttachments: THREE.Object3D[] = [];
  private readonly gearGeos: THREE.BufferGeometry[] = [];
  private readonly gearMats: THREE.Material[] = [];
  private readonly gearTexs: THREE.Texture[] = [];

  constructor(options: PlayerRigOptions = {}) {
    this.seed = options.seed ?? 137;
    this.outfitHex = options.outfitHex ?? DEFAULT_OUTFIT_HEX;
    this.root.add(this.bodyGroup);

    const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
      this.staticGeos.push(g);
      return g;
    };
    const trackMat = <T extends THREE.Material>(m: T): T => {
      this.staticMats.push(m);
      return m;
    };
    const makeStaticBox = (
      w: number,
      h: number,
      d: number,
      mat: THREE.Material | THREE.Material[],
      worldUV = true,
    ): THREE.Mesh => {
      const geo = trackGeo(new THREE.BoxGeometry(w, h, d));
      if (worldUV) applyRigBoxUVs(geo, w, h, d);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      return mesh;
    };

    const hairHex = 0x3a2a1e;
    const faceTex = makeSurvivorFaceTex(this.seed + 19, hairHex);
    const hairTex = makeHairTex(this.seed + 23, hairHex);
    this.staticTexs.push(faceTex, hairTex);

    const skinMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xd2a884, roughness: 0.84 }));
    const faceMat = trackMat(new THREE.MeshStandardMaterial({ map: faceTex, roughness: 0.82 }));
    const hairMat = trackMat(new THREE.MeshStandardMaterial({ map: hairTex, roughness: 0.9 }));
    const gunMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x262a2e, roughness: 0.44, metalness: 0.65 }));
    const woodMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x6e472a, roughness: 0.82 }));
    const blockMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x9b7c54, roughness: 0.88 }));
    const beltMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x2b221c, roughness: 0.88 }));

    const defaultMat = trackMat(new THREE.MeshStandardMaterial({ color: this.outfitHex, roughness: 0.86 }));

    // Layer 0 + Layer 1 Core Anatomy
    this.torsoMesh = makeStaticBox(0.42, 0.56, 0.24, defaultMat);
    this.torsoMesh.position.set(0, 1.07, 0);
    this.bodyGroup.add(this.torsoMesh);

    const belt = makeStaticBox(0.435, 0.072, 0.26, beltMat);
    belt.position.set(0, 0.81, 0);
    this.bodyGroup.add(belt);

    const neck = makeStaticBox(0.11, 0.08, 0.11, skinMat);
    neck.position.set(0, 1.36, 0);
    this.bodyGroup.add(neck);

    this.headPivot.position.set(0, 1.49, 0);
    this.headMesh = makeStaticBox(
      0.25,
      0.26,
      0.25,
      [hairMat, hairMat, hairMat, skinMat, faceMat, hairMat],
      false,
    );
    this.headPivot.add(this.headMesh);
    this.bodyGroup.add(this.headPivot);

    // Arms
    this.leftArm.position.set(-0.275, 1.29, 0);
    this.lSleeveMesh = makeStaticBox(0.14, 0.44, 0.15, defaultMat);
    this.lSleeveMesh.position.set(0, -0.20, 0);
    const lHand = makeStaticBox(0.115, 0.115, 0.115, skinMat);
    lHand.position.set(0, -0.455, 0);
    this.leftArm.add(this.lSleeveMesh, lHand);
    this.bodyGroup.add(this.leftArm);

    this.rightArm.position.set(0.275, 1.29, 0);
    this.rSleeveMesh = makeStaticBox(0.14, 0.44, 0.15, defaultMat);
    this.rSleeveMesh.position.set(0, -0.20, 0);
    const rHand = makeStaticBox(0.115, 0.115, 0.115, skinMat);
    rHand.position.set(0, -0.455, 0);
    this.rightArm.add(this.rSleeveMesh, rHand);

    // Held props on right hand
    const gunBody = makeStaticBox(0.06, 0.08, 0.48, gunMat);
    gunBody.position.set(0, -0.44, 0.24);
    const gunStock = makeStaticBox(0.05, 0.09, 0.16, woodMat);
    gunStock.position.set(0, -0.46, -0.02);
    this.heldGun.add(gunBody, gunStock);
    this.heldGun.visible = false;
    this.rightArm.add(this.heldGun);

    const meleeBar = makeStaticBox(0.04, 0.46, 0.04, gunMat);
    meleeBar.position.set(0, -0.48, 0.18);
    meleeBar.rotation.x = Math.PI * 0.4;
    this.heldMelee.add(meleeBar);
    this.heldMelee.visible = false;
    this.rightArm.add(this.heldMelee);

    this.heldBlock = makeStaticBox(0.18, 0.18, 0.18, blockMat);
    this.heldBlock.position.set(0, -0.46, 0.16);
    this.heldBlock.visible = false;
    this.rightArm.add(this.heldBlock);

    this.bodyGroup.add(this.rightArm);

    // Legs & boots
    this.leftLeg.position.set(-0.11, 0.78, 0);
    this.lThighMesh = makeStaticBox(0.17, 0.58, 0.18, defaultMat);
    this.lThighMesh.position.set(0, -0.29, 0);
    this.lBootMesh = makeStaticBox(0.18, 0.20, 0.24, defaultMat);
    this.lBootMesh.position.set(0, -0.68, 0.03);
    this.leftLeg.add(this.lThighMesh, this.lBootMesh);
    this.bodyGroup.add(this.leftLeg);

    this.rightLeg.position.set(0.11, 0.78, 0);
    this.rThighMesh = makeStaticBox(0.17, 0.58, 0.18, defaultMat);
    this.rThighMesh.position.set(0, -0.29, 0);
    this.rBootMesh = makeStaticBox(0.18, 0.20, 0.24, defaultMat);
    this.rBootMesh.position.set(0, -0.68, 0.03);
    this.rightLeg.add(this.rThighMesh, this.rBootMesh);
    this.bodyGroup.add(this.rightLeg);

    if (options.showShadow !== false) {
      const shadowGeo = trackGeo(new THREE.CircleGeometry(0.29, 14));
      const shadowMat = trackMat(
        new THREE.MeshBasicMaterial({
          color: 0x090b0d,
          transparent: true,
          opacity: 0.24,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -1,
          polygonOffsetUnits: -2,
        }),
      );
      const shadow = new THREE.Mesh(shadowGeo, shadowMat);
      shadow.rotation.x = -Math.PI * 0.5;
      shadow.position.set(0, 0.016, 0);
      this.bodyGroup.add(shadow);
    }

    this.applyGear(options.gear ?? null, this.outfitHex);
  }

  private clearDynamicGear(): void {
    for (const obj of this.gearAttachments) {
      obj.parent?.remove(obj);
    }
    this.gearAttachments.length = 0;
    for (const g of this.gearGeos) g.dispose();
    for (const m of this.gearMats) m.dispose();
    for (const t of this.gearTexs) t.dispose();
    this.gearGeos.length = 0;
    this.gearMats.length = 0;
    this.gearTexs.length = 0;
  }

  applyGear(gear: NetGearSignature | null | undefined, outfitHex?: number): void {
    const nextHex = typeof outfitHex === 'number' ? outfitHex : this.outfitHex;
    const key = JSON.stringify([nextHex, gear ?? null]);
    if (key === this.lastGearSigKey) return;
    this.lastGearSigKey = key;
    this.outfitHex = nextHex;

    this.clearDynamicGear();

    const makeGearGeo = (w: number, h: number, d: number, worldUV = true) => {
      const g = new THREE.BoxGeometry(w, h, d);
      if (worldUV) applyRigBoxUVs(g, w, h, d);
      this.gearGeos.push(g);
      return g;
    };

    const makeGearMat = (spec: GearTextureSpec, salt: number, isLayer2 = false): THREE.MeshStandardMaterial => {
      const tex = makeGearPatternTex(spec, this.seed + salt, isLayer2);
      this.gearTexs.push(tex);
      const mat = new THREE.MeshStandardMaterial({
        map: tex,
        roughness: isLayer2 ? 0.76 : 0.88,
        metalness: spec.pattern === 'plate_carrier' ? 0.22 : 0.04,
        transparent: false,
        alphaTest: isLayer2 ? 0.5 : 0.0,
        side: isLayer2 ? THREE.DoubleSide : THREE.FrontSide,
      });
      this.gearMats.push(mat);
      return mat;
    };

    const attachBox = (
      parent: THREE.Object3D,
      w: number,
      h: number,
      d: number,
      x: number,
      y: number,
      z: number,
      mat: THREE.Material,
    ): THREE.Mesh => {
      const mesh = new THREE.Mesh(makeGearGeo(w, h, d), mat);
      mesh.position.set(x, y, z);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      parent.add(mesh);
      this.gearAttachments.push(mesh);
      return mesh;
    };

    // --- Layer 1: Jacket / Shirt ---
    const jacketDef = getGearItem(gear?.jacket);
    const jacketSpec: GearTextureSpec = jacketDef
      ? jacketDef.texture
      : {
          pattern: 'tattered_shirt',
          baseHex: `#${(this.outfitHex & 0xffffff).toString(16).padStart(6, '0')}`,
          accentHex: `#${new THREE.Color(this.outfitHex).multiplyScalar(0.68).getHexString()}`,
        };
    const jacketMat = makeGearMat(jacketSpec, 101, false);
    this.torsoMesh.material = jacketMat;
    this.lSleeveMesh.material = jacketMat;
    this.rSleeveMesh.material = jacketMat;

    // --- Layer 1: Pants ---
    const pantsDef = getGearItem(gear?.pants);
    const pantsMat = makeGearMat(
      pantsDef
        ? pantsDef.texture
        : { pattern: 'denim_jeans', baseHex: '#364659', accentHex: '#232e3c' },
      202,
      false,
    );
    this.lThighMesh.material = pantsMat;
    this.rThighMesh.material = pantsMat;

    // --- Layer 1: Boots ---
    const bootsDef = getGearItem(gear?.boots);
    const bootsMat = makeGearMat(
      bootsDef
        ? bootsDef.texture
        : { pattern: 'work_boots', baseHex: '#3b291d', accentHex: '#20150e' },
      303,
      false,
    );
    this.lBootMesh.material = bootsMat;
    this.rBootMesh.material = bootsMat;

    // --- Layer 2: Outer Armor / Tactical Vest / Duster / Hazmat ---
    const vestDef = getGearItem(gear?.vest);
    if (vestDef) {
      const off = Math.max(0.025, Math.min(0.08, vestDef.offset));
      const vestMat = makeGearMat(vestDef.texture, 404, true);
      // Inflated torso shell + tactical collar/shoulders
      attachBox(this.bodyGroup, 0.42 + off, 0.40 + off * 0.5, 0.24 + off, 0, 1.11, 0, vestMat);
      attachBox(this.bodyGroup, 0.34, 0.14, 0.05, 0, 1.12, 0.12 + off * 0.6, vestMat);
      attachBox(this.bodyGroup, 0.34, 0.18, 0.05, 0, 1.12, -(0.12 + off * 0.6), vestMat);
    }

    // --- Layer 2: Headgear (Helmet / Cowboy Hat / Beanie / Hazmat Hood) ---
    const headDef = getGearItem(gear?.head);
    if (headDef) {
      const off = Math.max(0.025, Math.min(0.07, headDef.offset));
      const headGearMat = makeGearMat(headDef.texture, 505, true);
      if (headDef.id.includes('cowboy') || headDef.id.includes('ranch') || headDef.id.includes('hat')) {
        attachBox(this.headPivot, 0.44, 0.032, 0.44, 0, 0.11, 0, headGearMat);
        attachBox(this.headPivot, 0.27 + off, 0.13, 0.27 + off, 0, 0.18, 0, headGearMat);
      } else {
        attachBox(this.headPivot, 0.26 + off, 0.13, 0.26 + off, 0, 0.095, -0.004, headGearMat);
        if (headDef.id.includes('helmet') || headDef.id.includes('riot')) {
          attachBox(this.headPivot, 0.28 + off, 0.04, 0.29 + off, 0, 0.04, -0.01, headGearMat);
        }
      }
    }

    // --- Layer 2: Face Protection / Respirator / Bandana ---
    const faceDef = getGearItem(gear?.face);
    if (faceDef) {
      const faceGearMat = makeGearMat(faceDef.texture, 606, true);
      attachBox(this.headPivot, 0.265, 0.115, 0.265, 0, -0.055, 0.012, faceGearMat);
      if (faceDef.id.includes('gas') || faceDef.id.includes('respirator')) {
        const filterMat = new THREE.MeshStandardMaterial({ color: 0x26292d, roughness: 0.45, metalness: 0.55 });
        this.gearMats.push(filterMat);
        attachBox(this.headPivot, 0.09, 0.08, 0.09, 0, -0.065, 0.155, filterMat);
      }
    }

    // --- Layer 2: 3D Backpack mounted cleanly behind torso ---
    const packDef = getGearItem(gear?.backpack);
    if (packDef) {
      const packMat = makeGearMat(packDef.texture, 707, true);
      const tier = packDef.backpackVisualTier ?? 'daypack';
      if (tier === 'alpine_pack' || tier === 'tactical_pack') {
        attachBox(this.bodyGroup, 0.34, 0.46, 0.20, 0, 1.12, -0.22, packMat);
        attachBox(this.bodyGroup, 0.36, 0.12, 0.22, 0, 1.38, -0.21, packMat);
        attachBox(this.bodyGroup, 0.30, 0.12, 0.10, 0, 0.90, -0.24, packMat);
      } else if (tier === 'hemp_rucksack') {
        attachBox(this.bodyGroup, 0.32, 0.40, 0.17, 0, 1.11, -0.20, packMat);
        attachBox(this.bodyGroup, 0.26, 0.10, 0.08, 0, 1.33, -0.20, packMat);
      } else {
        attachBox(this.bodyGroup, 0.28, 0.34, 0.14, 0, 1.10, -0.185, packMat);
      }
    }

    // --- Layer 2: Wristwatch anchored to left wrist ---
    if (gear?.watch) {
      const strapMat = new THREE.MeshStandardMaterial({ color: 0x2a2d2f, roughness: 0.72, metalness: 0.2 });
      const bezelMat = new THREE.MeshStandardMaterial({ color: 0x8f969c, roughness: 0.32, metalness: 0.78 });
      const dialMat = new THREE.MeshStandardMaterial({
        color: 0x46634f,
        emissive: 0x1a3022,
        emissiveIntensity: 0.55,
        roughness: 0.3,
      });
      this.gearMats.push(strapMat, bezelMat, dialMat);
      attachBox(this.leftArm, 0.152, 0.042, 0.162, 0, -0.37, 0, strapMat);
      attachBox(this.leftArm, 0.06, 0.048, 0.072, -0.06, -0.37, 0.02, bezelMat);
      attachBox(this.leftArm, 0.02, 0.036, 0.052, -0.084, -0.37, 0.02, dialMat);
    }
  }

  setHeldItem(heldItem: string): void {
    const isGun = heldItem.startsWith('wpn_');
    const isBlock = heldItem.startsWith('block:');
    const isMelee = !isGun && !isBlock && heldItem !== 'empty_hand' && heldItem !== '';
    this.heldGun.visible = isGun;
    this.heldBlock.visible = isBlock;
    this.heldMelee.visible = isMelee;
  }

  applyAnimation(opts: PlayerRigAnimOptions): void {
    const alive = opts.alive !== false;
    const pitch = opts.pitch ?? 0;

    this.bodyGroup.position.set(0, 0, 0);
    this.bodyGroup.rotation.set(0, 0, 0);
    this.headPivot.rotation.x = Math.max(-0.55, Math.min(0.55, -pitch * 0.65));

    if (!alive) {
      this.bodyGroup.position.y = 0.22;
      this.bodyGroup.rotation.x = Math.PI * 0.5;
      this.leftArm.rotation.x = 0.2;
      this.rightArm.rotation.x = -0.3;
      this.leftLeg.rotation.x = 0;
      this.rightLeg.rotation.x = 0;
      return;
    }
    if (opts.sleeping || opts.anim === 'sleep') {
      this.bodyGroup.position.y = 0.20;
      this.bodyGroup.rotation.x = -Math.PI * 0.5;
      this.leftArm.rotation.x = 0;
      this.rightArm.rotation.x = 0;
      this.leftLeg.rotation.x = 0;
      this.rightLeg.rotation.x = 0;
      return;
    }

    const isCrouch = opts.stance === 'crouch' || opts.anim === 'crouch';
    const isSprint = opts.anim === 'sprint';
    const moving = opts.anim === 'walk' || isSprint;
    if (isCrouch) {
      this.bodyGroup.position.y = -0.26;
      this.bodyGroup.rotation.x = 0.14;
    }
    if (moving) {
      const swing = Math.sin(opts.stridePhase) * (isSprint ? 0.72 : 0.45);
      this.leftLeg.rotation.x = swing;
      this.rightLeg.rotation.x = -swing;
      this.leftArm.rotation.x = -swing * 0.8;
      this.rightArm.rotation.x = opts.anim === 'aim' ? -1.35 : swing * 0.7;
      if (isSprint) this.bodyGroup.rotation.x = Math.max(this.bodyGroup.rotation.x, 0.18);
    } else {
      const breathe = Math.sin(opts.timeSec * 2.2) * 0.03;
      this.leftLeg.rotation.x *= 0.82;
      this.rightLeg.rotation.x *= 0.82;
      this.leftArm.rotation.x = breathe;
      this.rightArm.rotation.x = opts.anim === 'aim' ? -1.38 : -breathe;
    }

    if (opts.anim === 'aim' || this.heldGun.visible) {
      this.rightArm.rotation.x = -1.25 - pitch * 0.4;
      this.leftArm.rotation.x = -0.95 - pitch * 0.25;
    }
    if (opts.anim === 'swing' && typeof opts.swingPhase === 'number') {
      this.rightArm.rotation.x = -1.5 + Math.sin(opts.swingPhase) * 1.1;
    }
    if ((opts.hitFlash ?? 0) > 0) {
      this.bodyGroup.rotation.z = Math.sin((opts.hitFlash ?? 0) * 45) * 0.18;
    }
  }

  dispose(): void {
    this.clearDynamicGear();
    for (const g of this.staticGeos) g.dispose();
    for (const m of this.staticMats) m.dispose();
    for (const t of this.staticTexs) t.dispose();
    this.staticGeos.length = 0;
    this.staticMats.length = 0;
    this.staticTexs.length = 0;
    this.root.parent?.remove(this.root);
  }
}
