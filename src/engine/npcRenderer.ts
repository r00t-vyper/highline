/**
 * High-Detail Pixel-Textured Articulated Renderer for Friendly Frontier Townsfolk NPCs
 *
 * Matches Zombie Renderer voxel-parity (32 px/m world-scaled UVs) with multi-layered frontier
 * attire (flannel/work coats, sheriff star, clinic lab coat, leather belts, boots, hands, hats,
 * weathered 16x16 pixel faces, and subtle ground contact shadows).
 */

import * as THREE from 'three';
import { FrontierNpc, FrontierQuest } from '../sim/npcs';

interface NpcVisualNode {
  root: THREE.Group;
  head: THREE.Mesh;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  muzzleFlash: THREE.Mesh;
  questPip: THREE.Mesh;
  shadow: THREE.Mesh;
  ownedTextures: THREE.CanvasTexture[];
  ownedMaterials: THREE.Material[];
  ownedGeos: THREE.BufferGeometry[];
}

function createSeededRng(seed: number): () => number {
  let s = (seed ^ 0x9e3779b9) >>> 0;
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
  // Exact 32 px/m (16px per 0.5m half-voxel) world-scaled UVs so pixel size matches terrain blocks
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

function makeHeadBox(
  w: number,
  h: number,
  d: number,
  mats: THREE.Material[],
  geoOut?: THREE.BufferGeometry[],
): THREE.Mesh {
  // Dedicated 1:1 face mapping (16x16 portrait fits cleanly on 0.25m head!)
  const geo = new THREE.BoxGeometry(w, h, d);
  if (geoOut) geoOut.push(geo);
  const mesh = new THREE.Mesh(geo, mats);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function makeFrontierFaceTex(seed: number, hairHex: number, hasBeard: boolean): THREE.CanvasTexture {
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
      const edgeShade = x === 0 || x === 15 || y === 15 ? -16 : y === 14 ? -8 : 0;
      let r = 216 + grain + edgeShade;
      let g = 172 + grain + edgeShade;
      let b = 136 + grain + edgeShade;

      // Hairline & sideburns
      if (y <= 2 || (y === 3 && (x <= 2 || x >= 13)) || (y <= 6 && (x === 0 || x === 15))) {
        r = hr + grain;
        g = hg + grain;
        b = hb + grain;
      } else if (y === 5 && ((x >= 3 && x <= 5) || (x >= 10 && x <= 12))) {
        // Eyebrows
        r = Math.max(0, hr - 15);
        g = Math.max(0, hg - 15);
        b = Math.max(0, hb - 15);
      } else if (y === 7 && (x === 4 || x === 11)) {
        // Crisp dark irises
        r = 34; g = 42; b = 48;
      } else if (y === 7 && (x === 5 || x === 10)) {
        // Eye whites
        r = 228; g = 226; b = 220;
      } else if ((y === 8 || y === 9) && (x === 7 || x === 8)) {
        // Nose bridge shading
        r -= 16; g -= 16; b -= 14;
      } else if (y === 11 && x >= 6 && x <= 9) {
        // Weathered mouth
        r = 148; g = 92; b = 82;
      } else if (hasBeard && y >= 11 && x >= 2 && x <= 13 && !(y === 11 && x >= 6 && x <= 9)) {
        // Frontier mustache & rugged stubble/beard
        const beardMix = y >= 13 || y === 10 ? 0.72 : 0.45;
        r = Math.round(r * (1 - beardMix) + hr * beardMix);
        g = Math.round(g * (1 - beardMix) + hg * beardMix);
        b = Math.round(b * (1 - beardMix) + hb * beardMix);
      } else if (y === 9 && (x === 3 || x === 12)) {
        // Subtle outdoor windburn cheek blush
        r += 10; g -= 4; b -= 6;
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

function makeHairBackTex(seed: number, hairHex: number): THREE.CanvasTexture {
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
      const grain = Math.round((rnd() - 0.5) * 20) + (x % 3 === 0 ? -8 : 4);
      const isNeck = y >= 13;
      const r = isNeck ? 196 + grain : hr + grain;
      const g = isNeck ? 154 + grain : hg + grain;
      const b = isNeck ? 122 + grain : hb + grain;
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

function makeDetailedClothTex(
  hex: number,
  seed: number,
  style: 'flannel' | 'denim' | 'leather' | 'clinic' | 'canvas',
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 16;
  c.height = 16;
  const ctx = c.getContext('2d')!;
  const rnd = createSeededRng(seed);
  const br = (hex >> 16) & 255;
  const bg = (hex >> 8) & 255;
  const bb = hex & 255;

  for (let y = 0; y < 16; y++) {
    for (let x = 0; x < 16; x++) {
      const n = Math.round((rnd() - 0.5) * 20);
      let dr = n;
      let dg = n;
      let db = n;
      if (style === 'flannel') {
        const stripeX = x % 4 === 0 ? -24 : x % 4 === 2 ? -10 : 6;
        const stripeY = y % 4 === 0 ? -22 : y % 4 === 2 ? -8 : 4;
        dr += Math.round((stripeX + stripeY) * 0.65);
        dg += Math.round((stripeX + stripeY) * 0.55);
        db += Math.round((stripeX + stripeY) * 0.5);
      } else if (style === 'denim') {
        const twill = ((x + y) % 3 === 0 ? 10 : -8) + (y % 8 === 0 ? -12 : 0);
        dr += twill;
        dg += twill;
        db += twill + 4;
      } else if (style === 'leather') {
        const crease = y % 5 === 0 ? -14 : 4;
        dr += crease;
        dg += crease;
        db += crease - 2;
      } else if (style === 'clinic') {
        const seam = x === 7 || x === 8 ? -18 : (y & 1) === 0 ? 4 : -4;
        dr += seam;
        dg += seam;
        db += seam;
      } else {
        const weave = ((x ^ y) & 1) === 0 ? 7 : -7;
        dr += weave;
        dg += weave;
        db += weave;
      }
      ctx.fillStyle = `rgb(${Math.max(0, Math.min(255, br + dr))},${Math.max(0, Math.min(255, bg + dg))},${Math.max(0, Math.min(255, bb + db))})`;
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

export class NpcSceneRenderer {
  private readonly parentGroup = new THREE.Group();
  private readonly nodes = new Map<string, NpcVisualNode>();
  private readonly activeIds = new Set<string>();

  constructor(scene: THREE.Scene) {
    scene.add(this.parentGroup);
  }

  private disposeNode(node: NpcVisualNode): void {
    this.parentGroup.remove(node.root);
    for (const t of node.ownedTextures) t.dispose();
    for (const m of node.ownedMaterials) m.dispose();
    const uniqueGeos = new Set<THREE.BufferGeometry>(node.ownedGeos);
    for (const g of uniqueGeos) g.dispose();
    node.ownedTextures.length = 0;
    node.ownedMaterials.length = 0;
    node.ownedGeos.length = 0;
  }

  private buildNode(npc: FrontierNpc): NpcVisualNode {
    const root = new THREE.Group();
    const ownedTextures: THREE.CanvasTexture[] = [];
    const ownedMaterials: THREE.Material[] = [];
    const ownedGeos: THREE.BufferGeometry[] = [];
    const trackMat = <T extends THREE.Material>(m: T): T => {
      ownedMaterials.push(m);
      return m;
    };

    const idSeed = npc.id.split('').reduce((a, ch) => a * 31 + ch.charCodeAt(0), 17);
    const roleLower = npc.role.toLowerCase();
    const isSheriff = roleLower.includes('sheriff') || roleLower.includes('marshal') || roleLower.includes('guard');
    const isMedic = roleLower.includes('doc') || roleLower.includes('medic') || roleLower.includes('clinic') || roleLower.includes('nurse');
    const hasBeard = !npc.name.toLowerCase().includes('carol') && !npc.name.toLowerCase().includes('clara') && !npc.name.toLowerCase().includes('mae') && (idSeed % 3 !== 0);
    const hairPalette = [0x3d2a1d, 0x5c3e26, 0x26211e, 0x7b6a58, 0x6b3a24];
    const hairHex = hairPalette[Math.abs(idSeed) % hairPalette.length];

    const shirtStyle = isMedic ? 'clinic' : isSheriff ? 'canvas' : 'flannel';
    const shirtTex = makeDetailedClothTex(npc.shirtHex, idSeed + 11, shirtStyle);
    const vestTex = makeDetailedClothTex(isSheriff ? 0x3b352c : isMedic ? 0xd9d6ce : 0x5a432d, idSeed + 23, isMedic ? 'clinic' : 'leather');
    const pantsTex = makeDetailedClothTex(npc.pantsHex, idSeed + 37, 'denim');
    const bootTex = makeDetailedClothTex(0x3a281c, idSeed + 51, 'leather');
    const beltTex = makeDetailedClothTex(0x2e2016, idSeed + 67, 'leather');
    const faceTex = makeFrontierFaceTex(idSeed + 79, hairHex, hasBeard);
    const hairTex = makeHairBackTex(idSeed + 91, hairHex);
    const metalTex = makeDetailedClothTex(0x30363c, idSeed + 103, 'canvas');
    const woodTex = makeDetailedClothTex(0x6e4729, idSeed + 117, 'leather');
    ownedTextures.push(shirtTex, vestTex, pantsTex, bootTex, beltTex, faceTex, hairTex, metalTex, woodTex);

    const shirtMat = trackMat(new THREE.MeshStandardMaterial({ map: shirtTex, roughness: 0.88 }));
    const vestMat = trackMat(new THREE.MeshStandardMaterial({ map: vestTex, roughness: 0.82 }));
    const pantsMat = trackMat(new THREE.MeshStandardMaterial({ map: pantsTex, roughness: 0.9 }));
    const bootMat = trackMat(new THREE.MeshStandardMaterial({ map: bootTex, roughness: 0.86 }));
    const beltMat = trackMat(new THREE.MeshStandardMaterial({ map: beltTex, roughness: 0.78 }));
    const skinMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xd2a884, roughness: 0.84 }));
    const faceMat = trackMat(new THREE.MeshStandardMaterial({ map: faceTex, roughness: 0.82 }));
    const hairMat = trackMat(new THREE.MeshStandardMaterial({ map: hairTex, roughness: 0.9 }));
    const badgeMat = trackMat(new THREE.MeshStandardMaterial({ color: isMedic ? 0xc4362e : 0xd8b454, roughness: 0.35, metalness: isMedic ? 0.1 : 0.72 }));
    const gunMetalMat = trackMat(new THREE.MeshStandardMaterial({ map: metalTex, roughness: 0.44, metalness: 0.65 }));
    const woodMat = trackMat(new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.8 }));

    // Layered frontier torso: base flannel/shirt + jacket/vest lapels + leather belt + buckle/holster + badge!
    const torso = makeWorldBox(0.42, 0.54, 0.24, shirtMat, true, ownedGeos);
    torso.position.set(0, 1.07, 0);
    root.add(torso);

    const vestLeft = makeWorldBox(0.15, 0.48, 0.26, vestMat, false, ownedGeos);
    vestLeft.position.set(-0.145, 1.08, 0);
    const vestRight = makeWorldBox(0.15, 0.48, 0.26, vestMat, false, ownedGeos);
    vestRight.position.set(0.145, 1.08, 0);
    const vestBack = makeWorldBox(0.43, 0.48, 0.08, vestMat, false, ownedGeos);
    vestBack.position.set(0, 1.08, -0.095);
    root.add(vestLeft, vestRight, vestBack);

    const belt = makeWorldBox(0.44, 0.075, 0.265, beltMat, false, ownedGeos);
    belt.position.set(0, 0.82, 0);
    const buckle = makeWorldBox(0.08, 0.065, 0.03, badgeMat, false, ownedGeos);
    buckle.position.set(0, 0.82, 0.13);
    root.add(belt, buckle);

    if (isSheriff || isMedic) {
      const emblem = makeWorldBox(0.06, 0.06, 0.025, badgeMat, false, ownedGeos);
      emblem.position.set(0.13, 1.22, 0.132);
      root.add(emblem);
    }

    // Neck + detailed 16x16 pixel portrait head
    const neck = makeWorldBox(0.12, 0.08, 0.12, skinMat, false, ownedGeos);
    neck.position.set(0, 1.36, 0);
    root.add(neck);

    const head = makeHeadBox(0.25, 0.26, 0.25, [hairMat, hairMat, hairMat, skinMat, faceMat, hairMat], ownedGeos);
    head.position.set(0, 1.51, 0);
    root.add(head);

    if (npc.hatHex) {
      const hatTex = makeDetailedClothTex(npc.hatHex, idSeed + 131, 'leather');
      ownedTextures.push(hatTex);
      const hatMat = trackMat(new THREE.MeshStandardMaterial({ map: hatTex, roughness: 0.84 }));
      const brim = makeWorldBox(0.44, 0.036, 0.44, hatMat, false, ownedGeos);
      brim.position.set(0, 1.64, 0);
      const crown = makeWorldBox(0.26, 0.13, 0.26, hatMat, false, ownedGeos);
      crown.position.set(0, 1.72, 0);
      const band = makeWorldBox(0.27, 0.032, 0.27, beltMat, false, ownedGeos);
      band.position.set(0, 1.67, 0);
      root.add(brim, crown, band);
    }

    // Articulated arms with sleeves, cuffs, and skin hands
    const leftArm = new THREE.Group();
    leftArm.position.set(-0.28, 1.28, 0);
    const lSleeve = makeWorldBox(0.135, 0.41, 0.135, shirtMat, false, ownedGeos);
    lSleeve.position.set(0, -0.18, 0);
    const lHand = makeWorldBox(0.11, 0.12, 0.11, skinMat, false, ownedGeos);
    lHand.position.set(0, -0.43, 0);
    leftArm.add(lSleeve, lHand);
    root.add(leftArm);

    const rightArm = new THREE.Group();
    rightArm.position.set(0.28, 1.28, 0);
    const rSleeve = makeWorldBox(0.135, 0.41, 0.135, shirtMat, false, ownedGeos);
    rSleeve.position.set(0, -0.18, 0);
    const rHand = makeWorldBox(0.11, 0.12, 0.11, skinMat, false, ownedGeos);
    rHand.position.set(0, -0.43, 0);
    rightArm.add(rSleeve, rHand);

    // Frontier lever carbine defense weapon
    const receiver = makeWorldBox(0.056, 0.08, 0.22, gunMetalMat, false, ownedGeos);
    receiver.position.set(-0.04, -0.35, 0.08);
    const barrel = makeWorldBox(0.038, 0.042, 0.54, gunMetalMat, false, ownedGeos);
    barrel.position.set(-0.04, -0.34, 0.42);
    const forend = makeWorldBox(0.048, 0.055, 0.26, woodMat, false, ownedGeos);
    forend.position.set(-0.04, -0.36, 0.28);
    const stock = makeWorldBox(0.052, 0.10, 0.26, woodMat, false, ownedGeos);
    stock.position.set(-0.04, -0.38, -0.12);
    rightArm.add(receiver, barrel, forend, stock);

    const muzzleFlash = makeWorldBox(
      0.11,
      0.11,
      0.16,
      trackMat(new THREE.MeshBasicMaterial({ color: 0xffd57e })),
      false,
      ownedGeos,
    );
    muzzleFlash.position.set(-0.04, -0.34, 0.72);
    muzzleFlash.visible = false;
    rightArm.add(muzzleFlash);
    root.add(rightArm);

    // Articulated denim legs + stitched frontier leather boots!
    const buildLeg = (sideX: number) => {
      const leg = new THREE.Group();
      leg.position.set(sideX, 0.78, 0);
      const pants = makeWorldBox(0.165, 0.56, 0.165, pantsMat, false, ownedGeos);
      pants.position.set(0, -0.28, 0);
      const boot = makeWorldBox(0.175, 0.22, 0.21, bootMat, false, ownedGeos);
      boot.position.set(0, -0.67, 0.02);
      leg.add(pants, boot);
      return leg;
    };
    const leftLeg = buildLeg(-0.11);
    const rightLeg = buildLeg(0.11);
    root.add(leftLeg, rightLeg);

    // Soft grounded contact shadow disc beneath feet with polygonOffset (zero Z-fighting!)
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

    const pipMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xe6be5a }));
    const questPip = makeWorldBox(0.1, 0.22, 0.1, pipMat, false, ownedGeos);
    questPip.position.set(0, 2.06, 0);
    questPip.visible = false;
    root.add(questPip);

    this.parentGroup.add(root);
    return { root, head, leftArm, rightArm, leftLeg, rightLeg, muzzleFlash, questPip, shadow, ownedTextures, ownedMaterials, ownedGeos };
  }

  sync(npcs: FrontierNpc[], quests: FrontierQuest[], playerX: number, playerZ: number, timeSec: number): void {
    this.activeIds.clear();
    for (const npc of npcs) {
      this.activeIds.add(npc.id);
      let node = this.nodes.get(npc.id);
      if (!node) {
        node = this.buildNode(npc);
        this.nodes.set(npc.id, node);
      }
      node.root.position.set(npc.x, npc.y, npc.z);
      const ext = npc as FrontierNpc & {
        alive?: boolean;
        isAiming?: boolean;
        muzzleFlashTimer?: number;
        stridePhase?: number;
        moveSpeed?: number;
      };
      if (ext.alive === false) {
        node.root.position.set(npc.x, npc.y + 0.18, npc.z);
        node.root.rotation.set(Math.PI * 0.48, npc.yaw, 0.12);
        node.muzzleFlash.visible = false;
        node.questPip.visible = false;
        if (node.shadow) {
          node.shadow.visible = true;
          // In root's rotated frame (rotation.x ≈ +PI/2), local Y lies flat along world Z and local Z points straight down toward ground!
          node.shadow.rotation.set(0, 0, 0);
          node.shadow.position.set(0, 0.72, 0.158);
          node.shadow.scale.set(1.18, 2.35, 1);
        }
        continue;
      }
      if (node.shadow) {
        node.shadow.visible = true;
        node.shadow.rotation.set(-Math.PI * 0.5, 0, 0);
        node.shadow.position.set(0, 0.016, 0);
        node.shadow.scale.set(1, 1, 1);
      }
      node.root.rotation.set(0, 0, 0);
      const dx = playerX - npc.x;
      const dz = playerZ - npc.z;
      if (!ext.isAiming && dx * dx + dz * dz < 8.5 * 8.5) {
        const lookYaw = Math.atan2(dx, dz);
        node.root.rotation.y = lookYaw;
      } else {
        node.root.rotation.y = npc.yaw;
      }
      node.head.rotation.y = ext.isAiming ? 0 : Math.sin(timeSec * 0.8 + npc.x) * 0.15;

      const stride = Math.sin(ext.stridePhase ?? 0) * Math.min(1, (ext.moveSpeed ?? 0) / 1.4);
      node.leftLeg.rotation.x = stride * 0.45;
      node.rightLeg.rotation.x = -stride * 0.45;

      const firingFlash = (ext.muzzleFlashTimer ?? 0) > 0;
      node.muzzleFlash.visible = firingFlash;
      if (ext.isAiming) {
        node.rightArm.rotation.x = -1.38 + (firingFlash ? -0.14 : 0);
        node.leftArm.rotation.x = -1.22;
        node.leftArm.rotation.z = 0.34;
      } else {
        node.rightArm.rotation.x = -0.58;
        node.leftArm.rotation.x = -0.32 + stride * 0.22;
        node.leftArm.rotation.z = 0.08;
      }

      const hasPending = npc.questIds.some((qid) => {
        const q = quests.find((item) => item.id === qid);
        return q && q.status !== 'completed';
      });
      node.questPip.visible = hasPending;
      if (hasPending) {
        node.questPip.position.y = 2.06 + Math.sin(timeSec * 3.0) * 0.06;
        node.questPip.rotation.y = timeSec * 1.4;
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