/**
 * Textured & Multi-Joint Articulated 3D Renderer for All 10 Wyoming Infected Archetypes
 *
 * - Procedural 16x16 crisp pixel-art CanvasTextures per archetype (sunken zombie face,
 *   weathered flannel/camo/hi-vis/workshirt/denim fabrics, dirt & dried blood stains) — ZERO flat solid colors!
 * - True hierarchical skeletal joints:
 *   pelvis -> torsoPivot -> neckPivot -> head
 *   shoulder -> upperArm -> elbowPivot -> forearm
 *   hip -> thigh -> kneePivot -> shin
 * - Realistic asymmetrical limping gait, elbow/knee bend, creeping crawler pose,
 *   raised lunge telegraph, and natural crumpled KO fall.
 */

import * as THREE from 'three';
import { INFECTED_ARCHETYPES, InfectedArchetypeId, InfectedEntity, ZOMBIE_OUTFITS, ZombieOutfitId } from '../sim/infected';
import { applyWorldBoxUVs } from './propsRenderer';

interface InfectedTextures {
  face: THREE.CanvasTexture;
  skin: THREE.CanvasTexture;
  shirt: THREE.CanvasTexture;
  pants: THREE.CanvasTexture;
  gear: THREE.CanvasTexture;
}

interface InfectedVisualNode {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  pelvis: THREE.Group;
  torsoPivot: THREE.Group;
  neckPivot: THREE.Group;
  leftShoulder: THREE.Group;
  leftElbow: THREE.Group;
  rightShoulder: THREE.Group;
  rightElbow: THREE.Group;
  leftHip: THREE.Group;
  leftKnee: THREE.Group;
  rightHip: THREE.Group;
  rightKnee: THREE.Group;
  hitMeshes: THREE.Mesh[];
  ownedMaterials: THREE.Material[];
  shadowDisc: THREE.Mesh;
  limpSide: number;
  lastEmissiveState: number;
}

function hexToRgb(hex: number): [number, number, number] {
  return [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255];
}

function makePixelTex(draw: (ctx: CanvasRenderingContext2D) => void, repeat = true): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 16;
  c.height = 16;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.imageSmoothingEnabled = false;
    draw(ctx);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  if (repeat) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
  }
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

function buildArchetypeTextures(arch: InfectedArchetypeId, outfitId: ZombieOutfitId): InfectedTextures {
  const outfit = ZOMBIE_OUTFITS[outfitId];
  const [sr, sg, sb] = hexToRgb(outfit.shirtColor);
  const [pr, pg, pb] = hexToRgb(outfit.pantsColor);
  const [gr, gg, gb] = hexToRgb(outfit.gearAccentColor);

  const hash = (x: number, y: number, salt: number) => {
    let n = (x * 374761 + y * 668265 + salt * 9173) | 0;
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  };

  // 1. World-scale 8x8 pixel zombie face (0.25m head / 8px = exact 32 px/m matching dirt blocks!)
  const face = makePixelTex((ctx) => {
    const isGhoul = arch === 'uranium_ghoul';
    const pale = arch === 'winter_trapper' ? -12 : arch === 'frail_exposed' ? 8 : 0;
    for (let y = 0; y < 8; y++) {
      for (let x = 0; x < 8; x++) {
        const n = hash(x, y, 11);
        let r = Math.min(255, Math.max(0, (isGhoul ? 96 : 126) + pale + Math.floor((n - 0.5) * 24)));
        let g = Math.min(255, Math.max(0, (isGhoul ? 168 : 134) + (arch === 'winter_trapper' ? 14 : 0) + Math.floor((n - 0.5) * 22)));
        let b = Math.min(255, Math.max(0, (isGhoul ? 88 : 112) + (arch === 'winter_trapper' ? 28 : 0) + Math.floor((n - 0.5) * 20)));
        if (!isGhoul && (y < 2 || (y === 2 && (x === 0 || x === 7)))) {
          r = 42 + Math.floor(n * 18); g = 36 + Math.floor(n * 14); b = 32 + Math.floor(n * 12);
        }
        if (y === 3 && (x === 1 || x === 2 || x === 5 || x === 6)) {
          r = 34; g = isGhoul ? 68 : 28; b = 26;
          if (x === 2 || x === 5) {
            r = isGhoul ? 150 : 165; g = isGhoul ? 245 : 158; b = isGhoul ? 110 : 132;
          }
        }
        if (y === 4 && (x === 3 || x === 4)) { r -= 22; g -= 22; b -= 20; }
        if (y === 6 && x >= 2 && x <= 5) {
          r = 52; g = 22; b = 22;
          if (x === 3 || x === 5) { r = 186; g = 176; b = 152; }
        }
        if (y === 7 && x >= 2 && x <= 5 && n > 0.42) {
          r = isGhoul ? 82 : 98; g = isGhoul ? 158 : 22; b = isGhoul ? 54 : 22;
        }
        ctx.fillStyle = `rgb(${Math.max(0, r)},${Math.max(0, g)},${Math.max(0, b)})`;
        ctx.fillRect(x * 2, y * 2, 2, 2);
      }
    }
  }, false);

  // 2. Mottled necrotic skin (back/sides of head & hands)
  const skin = makePixelTex((ctx) => {
    const isGhoul = arch === 'uranium_ghoul';
    for (let y = 0; y < 16; y++) {
      for (let x = 0; x < 16; x++) {
        const n = hash(x, y, 23);
        const r = Math.min(255, Math.max(0, (isGhoul ? 94 : 120) + Math.floor((n - 0.5) * 28)));
        const g = Math.min(255, Math.max(0, (isGhoul ? 164 : 128) + Math.floor((n - 0.5) * 24)));
        const b = Math.min(255, Math.max(0, (isGhoul ? 82 : 106) + Math.floor((n - 0.5) * 22)));
        ctx.fillStyle = `rgb(${r},${g},${b})`;
        ctx.fillRect(x, y, 1, 1);
      }
    }
  });

  // 3. Distinct visible lootable clothing texture (flannel plaid, camo, hi-vis, leather coat, sheriff uniform)
  const shirt = makePixelTex((ctx) => {
    const isFlannel = outfit.pattern === 'flannel';
    const isCamo = outfit.pattern === 'camo';
    const isHiVis = outfit.pattern === 'hivis';
    const isCoat = outfit.pattern === 'coat';
    for (let y = 0; y < 16; y++) {
      for (let x = 0; x < 16; x++) {
        const n = hash(x, y, 37 + outfitId.length * 7);
        let r = sr + Math.floor((n - 0.5) * 26);
        let g = sg + Math.floor((n - 0.5) * 26);
        let b = sb + Math.floor((n - 0.5) * 26);

        if (isFlannel) {
          if (x % 4 === 0 || y % 4 === 0) {
            r -= 32; g -= 32; b -= 30;
          } else if (x % 4 === 2 && y % 4 === 2) {
            r += 24; g += 18; b += 14;
          }
        } else if (isCamo) {
          const blob = hash(x >> 1, y >> 1, 91);
          if (blob < 0.35) { r -= 26; g -= 22; b -= 18; }
          else if (blob > 0.72) { r += 18; g += 16; b += 10; }
        } else if (isHiVis && (y === 5 || y === 6 || y === 11 || y === 12)) {
          r = 212; g = 216; b = 152; // reflective safety strip
        } else if (isCoat && (y === 0 || y === 1 || x === 7 || x === 8)) {
          r -= 20; g -= 18; b -= 16; // heavy leather lapel & stitch seam
        }

        if (x === 7 || x === 8) {
          r -= 14; g -= 14; b -= 14;
        }
        if (y > 9 && n > 0.8) {
          r = 86; g = 26; b = 24; // dried grime/blood stain
        }
        ctx.fillStyle = `rgb(${Math.min(255, Math.max(0, r))},${Math.min(255, Math.max(0, g))},${Math.min(255, Math.max(0, b))})`;
        ctx.fillRect(x, y, 1, 1);
      }
    }
  });

  // 4. Denim / tactical cargo pants with mud splatters & leather boot cuff at bottom
  const pants = makePixelTex((ctx) => {
    for (let y = 0; y < 16; y++) {
      for (let x = 0; x < 16; x++) {
        const n = hash(x, y, 59);
        let r = pr + Math.floor((n - 0.5) * 22);
        let g = pg + Math.floor((n - 0.5) * 22);
        let b = pb + Math.floor((n - 0.5) * 24);
        // Diagonal denim twill weave
        if (((x + y) & 3) === 0) { r += 10; g += 10; b += 12; }
        // Mud-caked lower cuffs & heavy leather boots
        if (y >= 12) {
          r = 46 + Math.floor(n * 16);
          g = 36 + Math.floor(n * 14);
          b = 28 + Math.floor(n * 12);
        } else if (y >= 9 && n > 0.65) {
          r = 78; g = 64; b = 48;
        }
        ctx.fillStyle = `rgb(${Math.min(255, Math.max(0, r))},${Math.min(255, Math.max(0, g))},${Math.min(255, Math.max(0, b))})`;
        ctx.fillRect(x, y, 1, 1);
      }
    }
  });

  // 5. Scratched helmet / Kevlar / armor plate texture
  const gear = makePixelTex((ctx) => {
    for (let y = 0; y < 16; y++) {
      for (let x = 0; x < 16; x++) {
        const n = hash(x, y, 73);
        let r = gr + Math.floor((n - 0.5) * 24);
        let g = gg + Math.floor((n - 0.5) * 24);
        let b = gb + Math.floor((n - 0.5) * 24);
        // MOLLE webbing / wear scratches
        if (y % 4 === 1) { r -= 18; g -= 18; b -= 18; }
        if (n > 0.9) { r += 36; g += 36; b += 34; }
        ctx.fillStyle = `rgb(${Math.min(255, Math.max(0, r))},${Math.min(255, Math.max(0, g))},${Math.min(255, Math.max(0, b))})`;
        ctx.fillRect(x, y, 1, 1);
      }
    }
  });

  return { face, skin, shirt, pants, gear };
}

export class InfectedSceneRenderer {
  private readonly nodes = new Map<number, InfectedVisualNode>();
  private readonly activeIds = new Set<number>();
  private readonly parentGroup = new THREE.Group();
  private readonly textureCache = new Map<string, InfectedTextures>();

  // Shared articulated limb segment geometries matched to exact 32 px/m world voxel pixel density!
  private readonly headGeo = new THREE.BoxGeometry(0.25, 0.25, 0.25);
  private readonly pelvisGeo = applyWorldBoxUVs(new THREE.BoxGeometry(0.36, 0.16, 0.22), 0.36, 0.16, 0.22, 0.5);
  private readonly torsoGeo = applyWorldBoxUVs(new THREE.BoxGeometry(0.41, 0.48, 0.23), 0.41, 0.48, 0.23, 0.5);
  private readonly upperArmGeo = applyWorldBoxUVs(new THREE.BoxGeometry(0.13, 0.29, 0.13), 0.13, 0.29, 0.13, 0.5);
  private readonly forearmGeo = applyWorldBoxUVs(new THREE.BoxGeometry(0.115, 0.28, 0.115), 0.115, 0.28, 0.115, 0.5);
  private readonly thighGeo = applyWorldBoxUVs(new THREE.BoxGeometry(0.16, 0.35, 0.16), 0.16, 0.35, 0.16, 0.5);
  private readonly shinGeo = applyWorldBoxUVs(new THREE.BoxGeometry(0.14, 0.36, 0.15), 0.14, 0.36, 0.15, 0.5);
  private readonly helmetGeo = applyWorldBoxUVs(new THREE.BoxGeometry(0.3, 0.13, 0.3), 0.3, 0.13, 0.3, 0.5);
  private readonly vestGeo = applyWorldBoxUVs(new THREE.BoxGeometry(0.45, 0.42, 0.28), 0.45, 0.42, 0.28, 0.5);
  private readonly shadowGeo = new THREE.PlaneGeometry(0.72, 0.72);
  private readonly shadowMat = new THREE.MeshBasicMaterial({
    color: 0x0d0c0b,
    transparent: true,
    opacity: 0.38,
    depthWrite: false,
  });

  constructor(scene: THREE.Scene) {
    this.shadowGeo.rotateX(-Math.PI / 2);
    scene.add(this.parentGroup);
  }

  private getTextures(arch: InfectedArchetypeId, outfitId: ZombieOutfitId): InfectedTextures {
    const key = `${arch}:${outfitId}`;
    let cached = this.textureCache.get(key);
    if (!cached) {
      cached = buildArchetypeTextures(arch, outfitId);
      this.textureCache.set(key, cached);
    }
    return cached;
  }

  private buildNode(inf: InfectedEntity): InfectedVisualNode {
    const spec = INFECTED_ARCHETYPES[inf.archetype];
    const tex = this.getTextures(inf.archetype, inf.outfitId);

    const root = new THREE.Group();
    const bodyGroup = new THREE.Group();
    root.add(bodyGroup);

    const scaleXZ = inf.archetype === 'ranch_heavy' ? 1.18 : inf.archetype === 'frail_exposed' ? 0.87 : 1.0;
    const scaleY = inf.archetype === 'ranch_heavy' ? 1.06 : inf.archetype === 'frail_exposed' ? 0.96 : 1.0;
    bodyGroup.scale.set(scaleXZ, scaleY, scaleXZ);

    const skinMat = new THREE.MeshStandardMaterial({ map: tex.skin, roughness: 0.88, metalness: 0.02 });
    const faceMat = new THREE.MeshStandardMaterial({ map: tex.face, roughness: 0.86, metalness: 0.02 });
    const shirtMat = new THREE.MeshStandardMaterial({ map: tex.shirt, roughness: 0.9, metalness: 0.02 });
    const pantsMat = new THREE.MeshStandardMaterial({ map: tex.pants, roughness: 0.92, metalness: 0.02 });
    const gearMat = new THREE.MeshStandardMaterial({
      map: tex.gear,
      roughness: spec.hasHelmet ? 0.42 : 0.74,
      metalness: spec.hasHelmet === 'ballistic' ? 0.34 : 0.1,
    });
    const ownedMaterials: THREE.Material[] = [skinMat, faceMat, shirtMat, pantsMat, gearMat];

    // Multi-face head materials so +Z front displays detailed zombie face texture!
    const headMats = [skinMat, skinMat, skinMat, skinMat, faceMat, skinMat];

    // Pelvis root at y = 0.74m
    const pelvis = new THREE.Group();
    pelvis.position.set(0, 0.74, 0);
    bodyGroup.add(pelvis);

    const pelvisMesh = new THREE.Mesh(this.pelvisGeo, pantsMat);
    pelvisMesh.castShadow = false;
    pelvis.add(pelvisMesh);

    // Torso pivots cleanly from waist
    const torsoPivot = new THREE.Group();
    torsoPivot.position.set(0, 0.08, 0);
    pelvis.add(torsoPivot);

    const torsoMesh = new THREE.Mesh(this.torsoGeo, shirtMat);
    torsoMesh.position.set(0, 0.24, 0);
    torsoMesh.castShadow = true;
    torsoPivot.add(torsoMesh);

    // Neck -> Head pivot
    const neckPivot = new THREE.Group();
    neckPivot.position.set(0, 0.5, 0.02);
    torsoPivot.add(neckPivot);

    const headMesh = new THREE.Mesh(this.headGeo, headMats);
    headMesh.position.set(0, 0.14, 0);
    headMesh.castShadow = true;
    neckPivot.add(headMesh);

    const hitMeshes: THREE.Mesh[] = [pelvisMesh, torsoMesh, headMesh];

    // Optional armored helmet & vest attached to articulated neck/torso
    if (spec.hasHelmet) {
      const helm = new THREE.Mesh(this.helmetGeo, gearMat);
      helm.position.set(0, 0.26, 0);
      neckPivot.add(helm);
      hitMeshes.push(helm);
    }
    if (spec.hasVest) {
      const vest = new THREE.Mesh(this.vestGeo, gearMat);
      vest.position.set(0, 0.25, 0);
      if (spec.hasVest === 'parka') vest.scale.set(1.12, 1.24, 1.18);
      torsoPivot.add(vest);
      hitMeshes.push(vest);
    }

    // Left Arm: Shoulder -> UpperArm -> Elbow -> Forearm
    const leftShoulder = new THREE.Group();
    leftShoulder.position.set(-0.27, 0.44, 0);
    torsoPivot.add(leftShoulder);
    const lUpper = new THREE.Mesh(this.upperArmGeo, shirtMat);
    lUpper.position.set(0, -0.14, 0);
    lUpper.castShadow = false;
    leftShoulder.add(lUpper);

    const leftElbow = new THREE.Group();
    leftElbow.position.set(0, -0.28, 0);
    leftShoulder.add(leftElbow);
    const lFore = new THREE.Mesh(this.forearmGeo, skinMat);
    lFore.position.set(0, -0.13, 0);
    lFore.castShadow = false;
    leftElbow.add(lFore);
    hitMeshes.push(lUpper, lFore);

    // Right Arm: Shoulder -> UpperArm -> Elbow -> Forearm
    const rightShoulder = new THREE.Group();
    rightShoulder.position.set(0.27, 0.44, 0);
    torsoPivot.add(rightShoulder);
    const rUpper = new THREE.Mesh(this.upperArmGeo, shirtMat);
    rUpper.position.set(0, -0.14, 0);
    rUpper.castShadow = false;
    rightShoulder.add(rUpper);

    const rightElbow = new THREE.Group();
    rightElbow.position.set(0, -0.28, 0);
    rightShoulder.add(rightElbow);
    const rFore = new THREE.Mesh(this.forearmGeo, skinMat);
    rFore.position.set(0, -0.13, 0);
    rFore.castShadow = false;
    rightElbow.add(rFore);
    hitMeshes.push(rUpper, rFore);

    // Left Leg: Hip -> Thigh -> Knee -> Shin
    const leftHip = new THREE.Group();
    leftHip.position.set(-0.11, -0.04, 0);
    pelvis.add(leftHip);
    const lThigh = new THREE.Mesh(this.thighGeo, pantsMat);
    lThigh.position.set(0, -0.17, 0);
    lThigh.castShadow = false;
    leftHip.add(lThigh);

    const leftKnee = new THREE.Group();
    leftKnee.position.set(0, -0.34, 0);
    leftHip.add(leftKnee);
    const lShin = new THREE.Mesh(this.shinGeo, pantsMat);
    lShin.position.set(0, -0.18, 0);
    lShin.castShadow = false;
    leftKnee.add(lShin);
    hitMeshes.push(lThigh, lShin);

    // Right Leg: Hip -> Thigh -> Knee -> Shin
    const rightHip = new THREE.Group();
    rightHip.position.set(0.11, -0.04, 0);
    pelvis.add(rightHip);
    const rThigh = new THREE.Mesh(this.thighGeo, pantsMat);
    rThigh.position.set(0, -0.17, 0);
    rThigh.castShadow = false;
    rightHip.add(rThigh);

    const rightKnee = new THREE.Group();
    rightKnee.position.set(0, -0.34, 0);
    rightHip.add(rightKnee);
    const rShin = new THREE.Mesh(this.shinGeo, pantsMat);
    rShin.position.set(0, -0.18, 0);
    rShin.castShadow = false;
    rightKnee.add(rShin);
    hitMeshes.push(rThigh, rShin);

    const shadowDisc = new THREE.Mesh(this.shadowGeo, this.shadowMat);
    shadowDisc.position.set(0, 0.02, 0);
    root.add(shadowDisc);

    this.parentGroup.add(root);

    return {
      root,
      bodyGroup,
      pelvis,
      torsoPivot,
      neckPivot,
      leftShoulder,
      leftElbow,
      rightShoulder,
      rightElbow,
      leftHip,
      leftKnee,
      rightHip,
      rightKnee,
      hitMeshes,
      ownedMaterials,
      shadowDisc,
      limpSide: (inf.id & 1) === 0 ? 1 : -1,
      lastEmissiveState: 0,
    };
  }

  sync(infectedList: InfectedEntity[], _sunDir?: THREE.Vector3): void {
    this.activeIds.clear();

    for (const inf of infectedList) {
      this.activeIds.add(inf.id);
      let node = this.nodes.get(inf.id);
      if (!node) {
        node = this.buildNode(inf);
        this.nodes.set(inf.id, node);
      }

      node.root.position.set(inf.x, inf.y, inf.z);
      node.root.rotation.y = inf.yaw;

      const flash = inf.hitFlashTimer > 0;
      const windup = inf.alive && inf.state === 'windup';
      const emissiveState = flash ? 1 : windup ? 2 : inf.archetype === 'uranium_ghoul' && inf.alive ? 3 : 0;
      if (emissiveState !== node.lastEmissiveState) {
        node.lastEmissiveState = emissiveState;
        for (const m of node.hitMeshes) {
          const mats = Array.isArray(m.material) ? m.material : [m.material];
          for (const rawMat of mats) {
            if (!('emissive' in rawMat) || !rawMat.emissive || typeof (rawMat.emissive as THREE.Color).setHex !== 'function') {
              continue;
            }
            const mat = rawMat as THREE.MeshStandardMaterial;
            if (emissiveState === 1) {
              mat.emissive.setHex(0xe8dfd0);
              mat.emissiveIntensity = 0.65;
            } else if (emissiveState === 2) {
              mat.emissive.setHex(0x7c1d16);
              mat.emissiveIntensity = 0.42;
            } else if (emissiveState === 3) {
              mat.emissive.setHex(0x3a8c2c);
              mat.emissiveIntensity = 0.32;
            } else {
              mat.emissive.setHex(0x000000);
              mat.emissiveIntensity = 0;
            }
          }
        }
      }

      if (!inf.alive) {
        const fallT = Math.min(1, inf.koTimer);
        // Overshoot bounce easing for heavy ragdoll drop onto terrain
        const inv = 1 - fallT;
        const eased = 1 - inv * inv * inv;
        const bounce = fallT > 0.72 && fallT < 0.96 ? Math.sin((fallT - 0.72) * 26) * 0.08 * (1 - fallT) : 0;
        const sideDir = inf.id % 2 === 0 ? 1 : -1;
        const backRoll = (inf.id % 3 === 0 ? 1 : -1) * (Math.PI / 2 - 0.08);
        const splay = 0.55 + (inf.id % 5) * 0.14;
        node.bodyGroup.rotation.x = backRoll * eased + bounce;
        node.bodyGroup.rotation.z = sideDir * 0.28 * eased;
        node.bodyGroup.position.set(sideDir * 0.12 * eased, eased * 0.16 + Math.abs(bounce) * 0.15, 0);
        node.pelvis.rotation.set(0.18 * eased, sideDir * 0.35 * eased, sideDir * 0.14 * eased);
        node.torsoPivot.rotation.set(-0.22 * eased, -sideDir * 0.24 * eased, sideDir * 0.18 * eased);
        node.neckPivot.rotation.set(0.32 * eased, sideDir * 0.48 * eased, -sideDir * 0.25 * eased);
        node.leftShoulder.rotation.set(-0.6 * eased, 0, -splay * eased);
        node.rightShoulder.rotation.set(-0.85 * eased, 0, splay * 0.85 * eased);
        node.leftElbow.rotation.x = -0.85 * eased;
        node.rightElbow.rotation.x = -0.52 * eased;
        node.leftHip.rotation.set(0.18 * eased, 0, -0.22 * eased);
        node.rightHip.rotation.set(-0.24 * eased, 0, 0.28 * eased);
        node.leftKnee.rotation.x = (0.65 + (inf.id % 3) * 0.18) * eased;
        node.rightKnee.rotation.x = (0.28 + (inf.id % 2) * 0.3) * eased;
        const torsoShiftX = sideDir * 0.12 * eased;
        const torsoShiftZ = Math.sin(backRoll * eased) * 0.74;
        node.shadowDisc.visible = true;
        node.shadowDisc.rotation.set(-Math.PI / 2, 0, -sideDir * 0.28 * eased);
        node.shadowDisc.position.set(torsoShiftX, 0.02, torsoShiftZ);
        node.shadowDisc.scale.set(1.18, 1.72, 1);
        continue;
      }

      // Tight grounded soft contact shadow directly beneath feet (real directional PCF shadows cast long sun shadows!)
      const isCrawler = inf.archetype === 'crawler';
      node.shadowDisc.visible = true;
      node.shadowDisc.position.set(0, 0.018, isCrawler ? -0.18 : 0);
      node.shadowDisc.rotation.set(-Math.PI / 2, 0, 0);
      node.shadowDisc.scale.set(isCrawler ? 0.92 : 0.72, isCrawler ? 1.25 : 0.72, 1);

      node.bodyGroup.rotation.x = 0;
      node.bodyGroup.position.set(0, 0, 0);

      const p = inf.stridePhase;
      const s = Math.sin(p);
      const c = Math.cos(p);

      if (isCrawler) {
        // Properly elevated & centered prone crawler pose — ZERO limbs or torso sink below y = 0!
        node.bodyGroup.rotation.x = Math.PI / 2 - 0.14 + inf.groundPitch;
        node.bodyGroup.position.set(0, 0.26, -0.64);
        node.pelvis.position.y = 0.72;
        node.pelvis.rotation.set(0, 0, s * 0.12);
        node.torsoPivot.rotation.set(-0.22, 0, -s * 0.08);
        // Forearms reach forward ALONG the surface (y >= 0.06m) pulling body forward
        node.leftShoulder.rotation.x = -2.35 + s * 0.42;
        node.rightShoulder.rotation.x = -2.35 - s * 0.42;
        node.leftElbow.rotation.x = -0.32 - Math.max(0, s) * 0.28;
        node.rightElbow.rotation.x = -0.32 - Math.max(0, -s) * 0.28;
        // Legs trail cleanly above soil
        node.leftHip.rotation.x = 0.06 + s * 0.08;
        node.rightHip.rotation.x = 0.06 - s * 0.08;
        node.leftKnee.rotation.x = 0.18;
        node.rightKnee.rotation.x = 0.22;
        node.neckPivot.rotation.set(-0.92, s * 0.14, 0);
        continue;
      }

      const horizVel = Math.hypot(inf.vx, inf.vz);
      if (inf.state === 'eat') {
        const chew = Math.sin(p * 1.6);
        node.pelvis.position.y = 0.44;
        node.pelvis.rotation.set(0, 0, 0);
        node.torsoPivot.rotation.set(0.78 + chew * 0.08, 0, 0);
        node.neckPivot.rotation.set(0.45 + chew * 0.22, Math.sin(p * 0.9) * 0.12, 0);
        node.leftHip.rotation.x = -0.82;
        node.rightHip.rotation.x = -0.78;
        node.leftKnee.rotation.x = 1.42;
        node.rightKnee.rotation.x = 1.38;
        node.leftShoulder.rotation.x = -0.92 + chew * 0.16;
        node.rightShoulder.rotation.x = -0.88 - chew * 0.16;
        node.leftElbow.rotation.x = -0.75;
        node.rightElbow.rotation.x = -0.78;
        continue;
      }

      const isChasing = inf.state === 'chase';
      const amp = Math.min(1.0, horizVel / 1.8);

      // Grounded heavy shamble (ZERO cartoon vertical hop bounce — feet stay planted on terrain!)
      node.pelvis.position.y = 0.72 - (isChasing ? 0.035 : 0.01) - Math.max(0, c * 0.012 * amp);
      node.pelvis.rotation.z = s * 0.065 * amp + node.limpSide * 0.04;
      node.pelvis.rotation.y = c * 0.08 * amp;

      // Hunched spine & twitchy neck sway
      node.torsoPivot.rotation.x = (windup ? 0.42 : isChasing ? 0.28 : 0.14) + Math.sin(p * 0.5) * 0.03;
      node.torsoPivot.rotation.z = -s * 0.055 * amp + node.limpSide * 0.05;
      node.neckPivot.rotation.x = isChasing ? -0.18 : 0.08 + Math.sin(p * 0.35) * 0.06;
      node.neckPivot.rotation.z = node.limpSide * 0.15 + Math.cos(p * 0.45) * 0.07;

      // Articulated Hip + Knee bending (trailing leg drags slightly for eerie realism!)
      const lStride = s * 0.58 * amp;
      const rStride = -s * 0.50 * amp;
      node.leftHip.rotation.x = lStride;
      node.rightHip.rotation.x = rStride;
      node.leftKnee.rotation.x = Math.max(0.06, -c * 0.62 * amp + 0.14);
      node.rightKnee.rotation.x = Math.max(0.06, c * 0.58 * amp + 0.12);

      // Articulated Shoulder + Elbow bending
      if (windup) {
        node.leftShoulder.rotation.x = -2.15;
        node.rightShoulder.rotation.x = -2.05;
        node.leftElbow.rotation.x = -0.65;
        node.rightElbow.rotation.x = -0.72;
      } else if (isChasing) {
        node.leftShoulder.rotation.x = -1.15 + s * 0.35;
        node.rightShoulder.rotation.x = -1.05 - s * 0.35;
        node.leftElbow.rotation.x = -0.58 - Math.abs(c) * 0.28;
        node.rightElbow.rotation.x = -0.64 - Math.abs(s) * 0.25;
      } else {
        node.leftShoulder.rotation.x = -0.22 - s * 0.28 * amp;
        node.rightShoulder.rotation.x = -0.18 + s * 0.28 * amp;
        node.leftElbow.rotation.x = -0.45 - Math.abs(s) * 0.18 * amp;
        node.rightElbow.rotation.x = -0.38 - Math.abs(c) * 0.18 * amp;
      }
    }

    // Remove nodes from reset worlds
    for (const [id, node] of this.nodes.entries()) {
      if (!this.activeIds.has(id)) {
        this.parentGroup.remove(node.root);
        for (const mat of node.ownedMaterials) mat.dispose();
        node.ownedMaterials.length = 0;
        this.nodes.delete(id);
      }
    }
  }

  dispose(): void {
    this.headGeo.dispose();
    this.pelvisGeo.dispose();
    this.torsoGeo.dispose();
    this.upperArmGeo.dispose();
    this.forearmGeo.dispose();
    this.thighGeo.dispose();
    this.shinGeo.dispose();
    this.helmetGeo.dispose();
    this.vestGeo.dispose();
    this.shadowGeo.dispose();
    this.shadowMat.dispose();
    for (const tex of this.textureCache.values()) {
      tex.face.dispose();
      tex.skin.dispose();
      tex.shirt.dispose();
      tex.pants.dispose();
      tex.gear.dispose();
    }
    this.textureCache.clear();
    for (const n of this.nodes.values()) {
      this.parentGroup.remove(n.root);
      for (const mat of n.ownedMaterials) mat.dispose();
      n.ownedMaterials.length = 0;
    }
    this.nodes.clear();
    this.activeIds.clear();
  }
}