/**
 * Articulated 3D Renderer for Biome-Matched Wyoming Wildlife & Animated Flapping Sky Birds
 *
 * - Textured fur & plumage pixel-art skins matching the 16x16 voxel aesthetic
 * - Articulated quadruped legs, grazing neck-dip animation, antlers (Elk/Mule Deer),
 *   curved horns (Bighorn Sheep), long ears (Snowshoe Hare), bushy tail (Coyote)
 * - Flapping hinged wings on soaring Red-Tailed Hawks, Mountain Ravens & River Mallards
 */

import * as THREE from 'three';
import { ANIMAL_SPECS, AnimalSpecies, BIRD_SPECS, BirdSpecies, SkyBirdEntity, WildlifeEntity } from '../sim/wildlife';
import { applyWorldBoxUVs } from './propsRenderer';

interface AnimalNode {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  neckPivot: THREE.Group;
  legs: THREE.Group[];
  meshes: THREE.Mesh[];
  geometries: THREE.BufferGeometry[];
  ownedMaterials: THREE.Material[];
  shadowMesh: THREE.Mesh;
  lastFlash: boolean;
}

interface BirdNode {
  root: THREE.Group;
  leftWing: THREE.Group;
  rightWing: THREE.Group;
  meshes: THREE.Mesh[];
  geometries: THREE.BufferGeometry[];
  ownedMaterials: THREE.Material[];
}

function makeSoftShadowTex(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 16;
  c.height = 16;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.imageSmoothingEnabled = false;
    for (let y = 0; y < 16; y++) {
      for (let x = 0; x < 16; x++) {
        const dx = (x - 7.5) / 7.5;
        const dy = (y - 7.5) / 7.5;
        const r = Math.hypot(dx, dy);
        const falloff = Math.max(0, 1 - r);
        const alpha = falloff * falloff * 0.42;
        if (alpha > 0.01) {
          ctx.fillStyle = `rgba(8, 10, 12, ${alpha.toFixed(3)})`;
          ctx.fillRect(x, y, 1, 1);
        }
      }
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

function makeFurTexture(baseHex: number, accentHex: number, salt: number, accentWeight = 0.24): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 16;
  c.height = 16;
  const ctx = c.getContext('2d');
  if (ctx) {
    const br = (baseHex >> 16) & 255;
    const bg = (baseHex >> 8) & 255;
    const bb = baseHex & 255;
    const ar = (accentHex >> 16) & 255;
    const ag = (accentHex >> 8) & 255;
    const ab = accentHex & 255;
    for (let y = 0; y < 16; y++) {
      for (let x = 0; x < 16; x++) {
        // Soft directional hair-tuft noise (2-texel vertical bias along fur lay) with zero harsh bands
        let h = (x * 374761 + y * 668265 + salt * 9173) | 0;
        h = Math.imul(h ^ (h >>> 13), 1274126177);
        const n = ((h ^ (h >>> 16)) >>> 0) / 4294967296;
        let h2 = (x * 19349663 + (y >> 1) * 83492791 + salt * 3137) | 0;
        h2 = Math.imul(h2 ^ (h2 >>> 13), 1274126177);
        const strand = ((h2 ^ (h2 >>> 16)) >>> 0) / 4294967296;
        const mix = strand > 0.72 ? accentWeight * (0.5 + 0.5 * n) : n > 0.84 ? accentWeight * 0.45 : 0;
        const shade = (n - 0.5) * 18 + (strand - 0.5) * 10;
        const r = Math.min(255, Math.max(0, Math.round(br * (1 - mix) + ar * mix + shade)));
        const g = Math.min(255, Math.max(0, Math.round(bg * (1 - mix) + ag * mix + shade)));
        const b = Math.min(255, Math.max(0, Math.round(bb * (1 - mix) + ab * mix + shade)));
        ctx.fillStyle = `rgb(${r},${g},${b})`;
        ctx.fillRect(x, y, 1, 1);
      }
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

function darkenHex(hex: number, factor: number): number {
  const r = Math.max(0, Math.min(255, Math.round(((hex >> 16) & 255) * factor)));
  const g = Math.max(0, Math.min(255, Math.round(((hex >> 8) & 255) * factor)));
  const b = Math.max(0, Math.min(255, Math.round((hex & 255) * factor)));
  return (r << 16) | (g << 8) | b;
}

function lerpHex(hexA: number, hexB: number, t: number): number {
  const r = Math.round(((hexA >> 16) & 255) * (1 - t) + ((hexB >> 16) & 255) * t);
  const g = Math.round(((hexA >> 8) & 255) * (1 - t) + ((hexB >> 8) & 255) * t);
  const b = Math.round((hexA & 255) * (1 - t) + (hexB & 255) * t);
  return (r << 16) | (g << 8) | b;
}

export class WildlifeSceneRenderer {
  private readonly parentGroup = new THREE.Group();
  private readonly animalNodes = new Map<number, AnimalNode>();
  private readonly birdNodes = new Map<number, BirdNode>();
  private readonly activeAnimalIds = new Set<number>();
  private readonly activeBirdIds = new Set<number>();
  private readonly furTexCache = new Map<string, THREE.CanvasTexture>();
  private readonly unitBox = new THREE.BoxGeometry(1, 1, 1);
  private readonly shadowGeo = new THREE.PlaneGeometry(1, 1);
  private readonly shadowTex = makeSoftShadowTex();
  private readonly shadowMat: THREE.MeshBasicMaterial;

  constructor(scene: THREE.Scene) {
    scene.add(this.parentGroup);
    this.shadowGeo.rotateX(-Math.PI / 2);
    this.shadowMat = new THREE.MeshBasicMaterial({
      map: this.shadowTex,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
  }

  private getFurTex(key: string, baseHex: number, accentHex: number, salt: number, accentWeight = 0.24): THREE.CanvasTexture {
    let t = this.furTexCache.get(key);
    if (!t) {
      t = makeFurTexture(baseHex, accentHex, salt, accentWeight);
      this.furTexCache.set(key, t);
    }
    return t;
  }

  private buildAnimalNode(a: WildlifeEntity): AnimalNode {
    const spec = ANIMAL_SPECS[a.species];
    // For high-contrast species (e.g. piebald cow), keep coat/leg textures naturally toned so UVs never speckle or stripe sharply
    const coatHex = a.species === 'cow' ? 0xcfc7b8 : spec.coatColor;
    const coatAccent = a.species === 'cow' ? 0xb8ae9c : lerpHex(spec.coatColor, spec.accentColor, 0.55);
    const legHex = a.species === 'cow' ? 0x3b352f : lerpHex(spec.accentColor, spec.coatColor, 0.25);
    const legAccent = darkenHex(legHex, 0.78);
    const tex = this.getFurTex(`${a.species}_coat_v2`, coatHex, coatAccent, a.species.length * 13, 0.22);
    const accentTex = this.getFurTex(`${a.species}_acc_v2`, legHex, legAccent, a.species.length * 31 + 7, 0.26);
    const patchTex = this.getFurTex(`${a.species}_patch_v2`, spec.accentColor, darkenHex(spec.accentColor, 0.8), a.species.length * 47 + 3, 0.2);
    const coatMat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.94, metalness: 0.0 });
    const darkMat = new THREE.MeshStandardMaterial({ map: accentTex, roughness: 0.92, metalness: 0.0 });
    const patchMat = new THREE.MeshStandardMaterial({ map: patchTex, roughness: 0.93, metalness: 0.0 });
    const antlerMat = new THREE.MeshStandardMaterial({ color: 0xcabaa0, roughness: 0.78, metalness: 0.05 });
    const ownedMaterials: THREE.Material[] = [coatMat, darkMat, patchMat, antlerMat];

    const root = new THREE.Group();
    const bodyGroup = new THREE.Group();
    root.add(bodyGroup);
    const meshes: THREE.Mesh[] = [];
    const geometries: THREE.BufferGeometry[] = [];
    const makeBox = (w: number, h: number, d: number, mat: THREE.Material): THREE.Mesh => {
      const geo = applyWorldBoxUVs(new THREE.BoxGeometry(w, h, d), w, h, d, 0.5);
      geometries.push(geo);
      const m = new THREE.Mesh(geo, mat);
      meshes.push(m);
      return m;
    };

    // Distinct realistic small arachnid & insect models!
    if (
      a.species === 'giant_spider' ||
      a.species === 'bark_scorpion' ||
      a.species === 'darkling_beetle' ||
      a.species === 'dragonfly'
    ) {
      const chitinMat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.45, metalness: 0.22 });
      ownedMaterials.push(chitinMat);
      const neckPivot = new THREE.Group();
      const legs: THREE.Group[] = [];

      if (a.species === 'giant_spider') {
        bodyGroup.scale.setScalar(0.32); // Realistic small ground spider (~32cm span max -> ~0.3m total!)
        const eyeMat = new THREE.MeshStandardMaterial({
          color: 0xcc382e,
          emissive: 0x66120c,
          emissiveIntensity: 0.4,
          roughness: 0.35,
        });
        ownedMaterials.push(eyeMat);
        const ceph = makeBox(0.36, 0.22, 0.34, chitinMat);
        ceph.position.set(0, 0.24, 0.14);
        bodyGroup.add(ceph);
        const abdo = makeBox(0.46, 0.3, 0.5, chitinMat);
        abdo.position.set(0, 0.28, -0.26);
        bodyGroup.add(abdo);
        neckPivot.position.set(0, 0.26, 0.3);
        bodyGroup.add(neckPivot);
        for (const ex of [-0.1, -0.03, 0.03, 0.1]) {
          const eye = makeBox(0.04, 0.04, 0.04, eyeMat);
          eye.position.set(ex, 0.02, 0.02);
          neckPivot.add(eye);
        }
        for (let i = 0; i < 4; i++) {
          const zOff = 0.18 - i * 0.14;
          for (const side of [-1, 1]) {
            const pivot = new THREE.Group();
            pivot.position.set(side * 0.18, 0.22, zOff);
            const upper = makeBox(0.34, 0.055, 0.055, darkMat);
            upper.position.set(side * 0.15, 0.06, 0);
            upper.rotation.z = side * 0.42;
            const lower = makeBox(0.045, 0.34, 0.045, chitinMat);
            lower.position.set(side * 0.31, -0.08, 0);
            lower.rotation.z = -side * 0.24;
            pivot.add(upper, lower);
            bodyGroup.add(pivot);
            legs.push(pivot);
          }
        }
      } else if (a.species === 'bark_scorpion') {
        const body = makeBox(0.11, 0.05, 0.18, chitinMat);
        body.position.set(0, 0.05, 0);
        bodyGroup.add(body);
        // Curved stinger tail
        const tail1 = makeBox(0.04, 0.04, 0.14, chitinMat);
        tail1.position.set(0, 0.1, -0.12);
        tail1.rotation.x = 0.7;
        const stinger = makeBox(0.03, 0.04, 0.08, darkMat);
        stinger.position.set(0, 0.17, -0.11);
        stinger.rotation.x = -0.6;
        bodyGroup.add(tail1, stinger);
        // Front pincers
        neckPivot.position.set(0, 0.05, 0.1);
        bodyGroup.add(neckPivot);
        for (const side of [-1, 1]) {
          const pincer = makeBox(0.04, 0.03, 0.1, darkMat);
          pincer.position.set(side * 0.07, 0.01, 0.04);
          pincer.rotation.y = side * -0.35;
          neckPivot.add(pincer);
        }
        for (let i = 0; i < 4; i++) {
          for (const side of [-1, 1]) {
            const pivot = new THREE.Group();
            pivot.position.set(side * 0.05, 0.04, 0.06 - i * 0.045);
            const leg = makeBox(0.08, 0.02, 0.02, darkMat);
            leg.position.set(side * 0.04, -0.02, 0);
            leg.rotation.z = side * -0.35;
            pivot.add(leg);
            bodyGroup.add(pivot);
            legs.push(pivot);
          }
        }
      } else if (a.species === 'darkling_beetle') {
        const shell = makeBox(0.11, 0.07, 0.16, chitinMat);
        shell.position.set(0, 0.045, 0);
        bodyGroup.add(shell);
        neckPivot.position.set(0, 0.04, 0.08);
        bodyGroup.add(neckPivot);
        const head = makeBox(0.065, 0.045, 0.055, darkMat);
        neckPivot.add(head);
        for (let i = 0; i < 3; i++) {
          for (const side of [-1, 1]) {
            const pivot = new THREE.Group();
            pivot.position.set(side * 0.05, 0.03, 0.045 - i * 0.045);
            const leg = makeBox(0.055, 0.018, 0.018, darkMat);
            leg.position.set(side * 0.028, -0.015, 0);
            pivot.add(leg);
            bodyGroup.add(pivot);
            legs.push(pivot);
          }
        }
      } else {
        // Hovering Creek Dragonfly
        const wingMat = new THREE.MeshBasicMaterial({
          color: 0xbfe7f0,
          transparent: true,
          opacity: 0.55,
          side: THREE.DoubleSide,
        });
        ownedMaterials.push(wingMat);
        const thorax = makeBox(0.04, 0.04, 0.07, chitinMat);
        thorax.position.set(0, 0.55, 0.02);
        const tail = makeBox(0.024, 0.024, 0.18, chitinMat);
        tail.position.set(0, 0.55, -0.1);
        bodyGroup.add(thorax, tail);
        neckPivot.position.set(0, 0.55, 0.06);
        bodyGroup.add(neckPivot);
        for (const side of [-1, 1]) {
          const wp = new THREE.Group();
          wp.position.set(side * 0.02, 0.56, 0.02);
          const wing = makeBox(0.22, 0.006, 0.055, wingMat);
          wing.position.set(side * 0.11, 0, 0);
          wp.add(wing);
          bodyGroup.add(wp);
          legs.push(wp);
        }
      }

      const shadowMesh = new THREE.Mesh(this.shadowGeo, this.shadowMat);
      shadowMesh.position.set(0, 0.02, 0);
      shadowMesh.scale.set(0.32, 1, 0.34);
      root.add(shadowMesh);
      this.parentGroup.add(root);
      return { root, bodyGroup, neckPivot, legs, meshes, geometries, ownedMaterials, shadowMesh, lastFlash: false };
    }

    const isRabbit = a.species === 'rabbit' || a.species === 'snowshoe_hare';
    const isSquirrel = a.species === 'squirrel';
    const isDeer = a.species === 'deer' || a.species === 'mule_deer';

    // Dedicated blocky 3D Wyoming Pine Squirrel with iconic upright curved bushy tail!
    if (isSquirrel) {
      const neckPivot = new THREE.Group();
      const legs: THREE.Group[] = [];
      const body = makeBox(0.14, 0.12, 0.24, coatMat);
      body.position.set(0, 0.13, 0);
      bodyGroup.add(body);

      const belly = makeBox(0.12, 0.05, 0.18, darkMat);
      belly.position.set(0, 0.085, 0.01);
      bodyGroup.add(belly);

      // Upright curved blocky bushy tail
      const tailBase = makeBox(0.08, 0.16, 0.09, coatMat);
      tailBase.position.set(0, 0.2, -0.14);
      tailBase.rotation.x = -0.35;
      bodyGroup.add(tailBase);
      const tailPlume = makeBox(0.1, 0.15, 0.11, darkMat);
      tailPlume.position.set(0, 0.3, -0.11);
      tailPlume.rotation.x = 0.28;
      bodyGroup.add(tailPlume);

      neckPivot.position.set(0, 0.16, 0.12);
      bodyGroup.add(neckPivot);
      const head = makeBox(0.11, 0.1, 0.12, coatMat);
      head.position.set(0, 0.02, 0.04);
      neckPivot.add(head);
      for (const side of [-1, 1]) {
        const ear = makeBox(0.03, 0.045, 0.03, darkMat);
        ear.position.set(side * 0.042, 0.08, 0.02);
        neckPivot.add(ear);
      }

      const legPts: Array<[number, number]> = [[-0.055, 0.08], [0.055, 0.08], [-0.06, -0.08], [0.06, -0.08]];
      for (const [lx, lz] of legPts) {
        const p = new THREE.Group();
        p.position.set(lx, 0.08, lz);
        const lm = makeBox(0.038, 0.08, 0.045, darkMat);
        lm.position.set(0, -0.04, 0);
        p.add(lm);
        bodyGroup.add(p);
        legs.push(p);
      }

      for (const m of meshes) { m.castShadow = false; m.receiveShadow = true; }
      body.castShadow = true;
      const shadowMesh = new THREE.Mesh(this.shadowGeo, this.shadowMat);
      shadowMesh.position.set(0, 0.025, 0);
      shadowMesh.scale.set(0.28, 1, 0.38);
      root.add(shadowMesh);
      this.parentGroup.add(root);
      return { root, bodyGroup, neckPivot, legs, meshes, geometries, ownedMaterials, shadowMesh, lastFlash: false };
    }

    // Dedicated blocky 3D Cottontail Rabbit & Snowshoe Hare with tall ears & fluffy white cottontail!
    if (isRabbit) {
      const neckPivot = new THREE.Group();
      const legs: THREE.Group[] = [];
      const torso = makeBox(0.21, 0.18, 0.32, coatMat);
      torso.position.set(0, 0.18, 0);
      bodyGroup.add(torso);

      const haunch = makeBox(0.23, 0.16, 0.16, coatMat);
      haunch.position.set(0, 0.16, -0.09);
      bodyGroup.add(haunch);

      const cottonTail = makeBox(0.09, 0.09, 0.09, darkMat);
      cottonTail.position.set(0, 0.17, -0.19);
      bodyGroup.add(cottonTail);

      neckPivot.position.set(0, 0.23, 0.15);
      bodyGroup.add(neckPivot);
      const head = makeBox(0.15, 0.14, 0.18, coatMat);
      head.position.set(0, 0.04, 0.06);
      neckPivot.add(head);
      for (const side of [-1, 1]) {
        const ear = makeBox(0.038, 0.18, 0.045, coatMat);
        ear.position.set(side * 0.048, 0.17, 0.02);
        ear.rotation.z = -side * 0.16;
        ear.rotation.x = -0.14;
        neckPivot.add(ear);
      }

      const legPts: Array<[number, number, number]> = [
        [-0.075, 0.1, 0.045],
        [0.075, 0.1, 0.045],
        [-0.09, -0.09, 0.06],
        [0.09, -0.09, 0.06],
      ];
      for (const [lx, lz, thick] of legPts) {
        const p = new THREE.Group();
        p.position.set(lx, 0.11, lz);
        const lm = makeBox(thick, 0.11, lz < 0 ? 0.11 : 0.06, darkMat);
        lm.position.set(0, -0.055, lz < 0 ? 0.02 : 0);
        p.add(lm);
        bodyGroup.add(p);
        legs.push(p);
      }

      for (const m of meshes) { m.castShadow = false; m.receiveShadow = true; }
      torso.castShadow = true;
      const shadowMesh = new THREE.Mesh(this.shadowGeo, this.shadowMat);
      shadowMesh.position.set(0, 0.018, 0);
      shadowMesh.scale.set(0.32, 1, 0.40);
      root.add(shadowMesh);
      this.parentGroup.add(root);
      return { root, bodyGroup, neckPivot, legs, meshes, geometries, ownedMaterials, shadowMesh, lastFlash: false };
    }

    // Dedicated Authentic Wyoming Timber Wolf & Prairie Coyote Model:
    // Broad shoulder ruff, lean tucked ribcage/flank, elongated wolf snout with dark nose & jaw,
    // tall pointed upright ears, piercing amber eyes, long articulated legs/paws & bushy angled tail!
    if (a.species === 'timber_wolf' || a.species === 'coyote') {
      const s = a.species === 'timber_wolf' ? 1.0 : 0.78;
      const bellyTex = this.getFurTex(`${a.species}_belly`, a.species === 'timber_wolf' ? 0xb8b5ae : 0xc8b48e, spec.coatColor, a.species.length * 41);
      const bellyMat = new THREE.MeshStandardMaterial({ map: bellyTex, roughness: 0.9, metalness: 0.02 });
      const noseMat = new THREE.MeshStandardMaterial({ color: 0x161718, roughness: 0.42, metalness: 0.08 });
      const eyeMat = new THREE.MeshStandardMaterial({
        color: a.species === 'timber_wolf' ? 0xe8b948 : 0xd6a642,
        emissive: a.species === 'timber_wolf' ? 0x8a6412 : 0x5c420a,
        emissiveIntensity: 0.45,
        roughness: 0.3,
      });
      ownedMaterials.push(bellyMat, noseMat, eyeMat);

      const legH = 0.46 * s;
      // Muscular front chest & thick timber shoulder ruff
      const chest = makeBox(0.38 * s, 0.36 * s, 0.44 * s, coatMat);
      chest.position.set(0, legH + 0.18 * s, 0.20 * s);
      bodyGroup.add(chest);

      const ruff = makeBox(0.42 * s, 0.32 * s, 0.24 * s, darkMat);
      ruff.position.set(0, legH + 0.22 * s, 0.34 * s);
      bodyGroup.add(ruff);

      const underChest = makeBox(0.30 * s, 0.10 * s, 0.42 * s, bellyMat);
      underChest.position.set(0, legH + 0.03 * s, 0.16 * s);
      bodyGroup.add(underChest);

      // Lean tucked canine waist & athletic hindquarters
      const flank = makeBox(0.31 * s, 0.28 * s, 0.46 * s, coatMat);
      flank.position.set(0, legH + 0.19 * s, -0.18 * s);
      bodyGroup.add(flank);

      const spineStripe = makeBox(0.18 * s, 0.05 * s, 0.72 * s, darkMat);
      spineStripe.position.set(0, legH + 0.36 * s, 0.02 * s);
      bodyGroup.add(spineStripe);

      // Bushy angled Timber Wolf tail with dark tip
      const tailBase = makeBox(0.12 * s, 0.13 * s, 0.34 * s, coatMat);
      tailBase.position.set(0, legH + 0.22 * s, -0.52 * s);
      tailBase.rotation.x = -0.42;
      bodyGroup.add(tailBase);
      const tailTip = makeBox(0.10 * s, 0.11 * s, 0.22 * s, darkMat);
      tailTip.position.set(0, legH + 0.11 * s, -0.74 * s);
      tailTip.rotation.x = -0.26;
      bodyGroup.add(tailTip);

      // Forward-angled Neck & Sculpted Lupine Head Pivot
      const neckPivot = new THREE.Group();
      neckPivot.position.set(0, legH + 0.26 * s, 0.42 * s);
      bodyGroup.add(neckPivot);

      const neck = makeBox(0.24 * s, 0.22 * s, 0.24 * s, coatMat);
      neck.position.set(0, 0.07 * s, 0.07 * s);
      neck.rotation.x = 0.34;
      neckPivot.add(neck);

      // Cranium + cheek ruff
      const cranium = makeBox(0.25 * s, 0.22 * s, 0.26 * s, coatMat);
      cranium.position.set(0, 0.15 * s, 0.22 * s);
      neckPivot.add(cranium);

      const cheekRuff = makeBox(0.29 * s, 0.13 * s, 0.14 * s, bellyMat);
      cheekRuff.position.set(0, 0.10 * s, 0.19 * s);
      neckPivot.add(cheekRuff);

      // Elongated blocky Wolf Muzzle + Lower Jaw + Black Nose Tip
      const snout = makeBox(0.14 * s, 0.11 * s, 0.24 * s, coatMat);
      snout.position.set(0, 0.12 * s, 0.44 * s);
      neckPivot.add(snout);

      const lowerJaw = makeBox(0.12 * s, 0.055 * s, 0.20 * s, bellyMat);
      lowerJaw.position.set(0, 0.055 * s, 0.42 * s);
      neckPivot.add(lowerJaw);

      const nose = makeBox(0.065 * s, 0.055 * s, 0.05 * s, noseMat);
      nose.position.set(0, 0.145 * s, 0.56 * s);
      neckPivot.add(nose);

      // Amber predator eyes & tall upright pointed wolf ears
      for (const side of [-1, 1]) {
        const eye = makeBox(0.042 * s, 0.036 * s, 0.03 * s, eyeMat);
        eye.position.set(side * 0.088 * s, 0.195 * s, 0.345 * s);
        neckPivot.add(eye);

        const earBase = makeBox(0.072 * s, 0.13 * s, 0.065 * s, darkMat);
        earBase.position.set(side * 0.088 * s, 0.30 * s, 0.17 * s);
        earBase.rotation.z = -side * 0.12;
        earBase.rotation.x = 0.14;
        neckPivot.add(earBase);

        const earTip = makeBox(0.042 * s, 0.06 * s, 0.045 * s, darkMat);
        earTip.position.set(side * 0.095 * s, 0.38 * s, 0.18 * s);
        neckPivot.add(earTip);
      }

      // 4 Long Articulated Lupine Legs with distinct darker paws
      const legs: THREE.Group[] = [];
      const legOffsets: Array<[number, number, boolean]> = [
        [-0.13 * s, 0.28 * s, true],
        [0.13 * s, 0.28 * s, true],
        [-0.12 * s, -0.30 * s, false],
        [0.12 * s, -0.30 * s, false],
      ];
      for (const [lx, lz, isFront] of legOffsets) {
        const pivot = new THREE.Group();
        pivot.position.set(lx, legH, lz);
        const upper = makeBox(0.095 * s, legH * 0.52, isFront ? 0.105 * s : 0.13 * s, coatMat);
        upper.position.set(0, -legH * 0.25, isFront ? 0 : -0.02 * s);
        pivot.add(upper);

        const lower = makeBox(0.075 * s, legH * 0.48, 0.085 * s, darkMat);
        lower.position.set(0, -legH * 0.72, 0.01 * s);
        pivot.add(lower);

        const paw = makeBox(0.09 * s, 0.055 * s, 0.125 * s, bellyMat);
        paw.position.set(0, -legH + 0.028 * s, 0.03 * s);
        pivot.add(paw);

        bodyGroup.add(pivot);
        legs.push(pivot);
      }

      for (const m of meshes) { m.castShadow = false; m.receiveShadow = true; }
      chest.castShadow = true;
      const shadowMesh = new THREE.Mesh(this.shadowGeo, this.shadowMat);
      shadowMesh.position.set(0, 0.018, 0);
      shadowMesh.scale.set(0.54 * s, 1, 1.08 * s);
      root.add(shadowMesh);
      this.parentGroup.add(root);
      return { root, bodyGroup, neckPivot, legs, meshes, geometries, ownedMaterials, shadowMesh, lastFlash: false };
    }

    const legH = spec.bodyHeight * 0.52;
    const torsoW = spec.bodyRadius * 1.15;
    const torsoH = spec.bodyHeight * 0.36;
    const torsoL = spec.bodyLength * 0.78;

    const torso = makeBox(torsoW, torsoH, torsoL, coatMat);
    torso.position.set(0, legH + torsoH * 0.5, 0);
    bodyGroup.add(torso);

    // Cow dark patches seated cleanly proud of torso surface (zero z-fighting or smeared edges)
    if (a.species === 'cow') {
      const spot1 = makeBox(torsoW + 0.036, torsoH * 0.56, torsoL * 0.32, patchMat);
      spot1.position.set(0, legH + torsoH * 0.58, torsoL * 0.14);
      bodyGroup.add(spot1);

      const spot2 = makeBox(torsoW + 0.036, torsoH * 0.44, torsoL * 0.24, patchMat);
      spot2.position.set(0, legH + torsoH * 0.40, -torsoL * 0.24);
      bodyGroup.add(spot2);
    }

    // Tail (Whitetail / Mule Deer get iconic white underside flag!)
    const tailLen = a.species === 'cow' ? 0.38 : isDeer ? 0.18 : 0.14;
    const tail = makeBox(isDeer ? 0.1 : 0.08, isDeer ? 0.14 : 0.08, tailLen, darkMat);
    tail.position.set(0, legH + torsoH * 0.65, -torsoL * 0.5 - tailLen * 0.25);
    tail.rotation.x = a.species === 'cow' ? -1.1 : 0.35;
    bodyGroup.add(tail);

    // Neck & Head pivot
    const neckPivot = new THREE.Group();
    neckPivot.position.set(0, legH + torsoH * 0.68, torsoL * 0.44);
    bodyGroup.add(neckPivot);

    const neckH = spec.bodyHeight * 0.28;
    const neck = makeBox(torsoW * 0.45, neckH, torsoW * 0.5, a.species === 'elk' ? darkMat : coatMat);
    neck.position.set(0, neckH * 0.42, 0.06);
    neck.rotation.x = 0.28;
    neckPivot.add(neck);

    const headS = torsoW * 0.52;
    const head = makeBox(headS * 0.85, headS * 0.78, headS * 1.35, coatMat);
    head.position.set(0, neckH * 0.85, headS * 0.55);
    neckPivot.add(head);

    // Ears
    for (const side of [-1, 1]) {
      const ear = makeBox(0.045, isDeer ? 0.15 : 0.12, 0.055, darkMat);
      ear.position.set(side * headS * 0.36, neckH * 0.85 + headS * 0.55, headS * 0.25);
      ear.rotation.z = -side * 0.24;
      neckPivot.add(ear);
    }

    // Antlers for Elk, Whitetail Deer & Mule Deer
    if (spec.hasAntlers) {
      const antScale = a.species === 'elk' ? 1.35 : 0.88;
      for (const side of [-1, 1]) {
        const beam = makeBox(0.04, 0.46 * antScale, 0.04, antlerMat);
        beam.position.set(side * 0.14 * antScale, neckH * 0.85 + 0.28 * antScale, headS * 0.2);
        beam.rotation.z = -side * 0.55;
        beam.rotation.x = -0.35;
        neckPivot.add(beam);

        const tine = makeBox(0.032, 0.24 * antScale, 0.032, antlerMat);
        tine.position.set(side * 0.24 * antScale, neckH * 0.85 + 0.42 * antScale, headS * 0.35);
        tine.rotation.z = -side * 0.25;
        tine.rotation.x = 0.25;
        neckPivot.add(tine);
      }
    }

    // Curved horns for Bighorn Sheep
    if (spec.hasCurvedHorns) {
      for (const side of [-1, 1]) {
        const horn = makeBox(0.08, 0.24, 0.22, antlerMat);
        horn.position.set(side * 0.16, neckH * 0.9 + 0.1, headS * 0.22);
        horn.rotation.z = -side * 0.35;
        neckPivot.add(horn);
      }
    }

    // 4 Articulated Legs
    const legs: THREE.Group[] = [];
    const legOffsets: Array<[number, number]> = [
      [-torsoW * 0.34, torsoL * 0.35],
      [torsoW * 0.34, torsoL * 0.35],
      [-torsoW * 0.34, -torsoL * 0.35],
      [torsoW * 0.34, -torsoL * 0.35],
    ];
    for (const [lx, lz] of legOffsets) {
      const pivot = new THREE.Group();
      pivot.position.set(lx, legH, lz);
      const legThick = Math.max(0.08, torsoW * 0.2);
      const legMesh = makeBox(legThick, legH, legThick, darkMat);
      legMesh.position.set(0, -legH * 0.5, 0);
      pivot.add(legMesh);
      bodyGroup.add(pivot);
      legs.push(pivot);
    }

    for (const m of meshes) {
      m.castShadow = false;
      m.receiveShadow = true;
    }
    torso.castShadow = true;

    const shadowMesh = new THREE.Mesh(this.shadowGeo, this.shadowMat);
    shadowMesh.position.set(0, 0.03, 0);
    shadowMesh.scale.set(spec.bodyRadius * 2.5, 1, spec.bodyLength * 1.45);
    root.add(shadowMesh);

    this.parentGroup.add(root);
    return { root, bodyGroup, neckPivot, legs, meshes, geometries, ownedMaterials, shadowMesh, lastFlash: false };
  }

  private buildBirdNode(b: SkyBirdEntity): BirdNode {
    const spec = BIRD_SPECS[b.species];
    const tex = this.getFurTex(`bird_${b.species}`, spec.plumageColor, spec.accentColor, b.species.length * 29);
    const bodyMat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.85, metalness: 0.02 });
    const beakMat = new THREE.MeshStandardMaterial({ color: 0xd4a448, roughness: 0.6 });
    const ownedMaterials: THREE.Material[] = [bodyMat, beakMat];

    const root = new THREE.Group();
    const meshes: THREE.Mesh[] = [];
    const geometries: THREE.BufferGeometry[] = [];
    const makeBirdBox = (w: number, h: number, d: number, mat: THREE.Material): THREE.Mesh => {
      const geo = applyWorldBoxUVs(new THREE.BoxGeometry(w, h, d), w, h, d, 0.35);
      geometries.push(geo);
      const m = new THREE.Mesh(geo, mat);
      meshes.push(m);
      return m;
    };

    const body = makeBirdBox(0.18, 0.14, 0.42, bodyMat);
    root.add(body);

    const head = makeBirdBox(0.14, 0.13, 0.16, bodyMat);
    head.position.set(0, 0.04, 0.26);
    root.add(head);

    const beak = makeBirdBox(0.05, 0.04, 0.1, beakMat);
    beak.position.set(0, 0.02, 0.37);
    root.add(beak);

    const tail = makeBirdBox(0.24, 0.03, 0.26, bodyMat);
    tail.position.set(0, 0.02, -0.3);
    root.add(tail);

    const wingLen = spec.wingSpanM * 0.52;
    const leftWing = new THREE.Group();
    leftWing.position.set(-0.08, 0.04, 0.02);
    const lwMesh = makeBirdBox(wingLen, 0.035, 0.26, bodyMat);
    lwMesh.position.set(-wingLen * 0.5, 0, 0);
    leftWing.add(lwMesh);
    root.add(leftWing);

    const rightWing = new THREE.Group();
    rightWing.position.set(0.08, 0.04, 0.02);
    const rwMesh = makeBirdBox(wingLen, 0.035, 0.26, bodyMat);
    rwMesh.position.set(wingLen * 0.5, 0, 0);
    rightWing.add(rwMesh);
    root.add(rightWing);

    this.parentGroup.add(root);
    return { root, leftWing, rightWing, meshes, geometries, ownedMaterials };
  }

  private applyEmissiveFlash(raw: THREE.Material, flash: boolean): void {
    if ('emissive' in raw && raw.emissive && typeof (raw.emissive as THREE.Color).setHex === 'function') {
      const mat = raw as THREE.MeshStandardMaterial;
      const baseHex = typeof mat.userData.baseEmissive === 'number' ? mat.userData.baseEmissive : 0x000000;
      const baseInt = typeof mat.userData.baseEmissiveInt === 'number' ? mat.userData.baseEmissiveInt : 0;
      mat.emissive.setHex(flash ? 0xe0d2c0 : baseHex);
      mat.emissiveIntensity = flash ? 0.65 : baseInt;
    }
  }

  sync(animals: WildlifeEntity[], birds: SkyBirdEntity[], _sunDir?: THREE.Vector3): void {
    this.activeAnimalIds.clear();
    for (const a of animals) {
      if (a.harvested) continue;
      this.activeAnimalIds.add(a.id);
      let node = this.animalNodes.get(a.id);
      if (!node) {
        node = this.buildAnimalNode(a);
        this.animalNodes.set(a.id, node);
      }

      const spec = ANIMAL_SPECS[a.species];
      node.root.position.set(a.x, a.y, a.z);
      node.root.rotation.y = a.yaw;

      // Tight grounded soft contact shadow directly under paws/hooves (never stretches into mid-air off slopes!)
      const baseW = Math.min(1.15, spec.bodyRadius * 2.0);
      const baseL = Math.min(1.65, spec.bodyLength * (a.alive ? 1.02 : 1.08));
      node.shadowMesh.rotation.y = 0;
      node.shadowMesh.scale.set(baseW, 1, baseL);
      node.shadowMesh.position.set(0, 0.018, 0);

      const flash = a.hitFlashTimer > 0;
      if (flash !== node.lastFlash) {
        node.lastFlash = flash;
        for (const m of node.meshes) {
          if (Array.isArray(m.material)) {
            for (const raw of m.material) this.applyEmissiveFlash(raw, flash);
          } else {
            this.applyEmissiveFlash(m.material, flash);
          }
        }
      }

      if (!a.alive) {
        const eased = 1 - (1 - a.fallTimer) * (1 - a.fallTimer);
        const sideHalfW = Math.max(0.12, spec.bodyRadius * 0.62);
        node.bodyGroup.rotation.z = eased * (Math.PI / 2 - 0.06);
        node.bodyGroup.position.y = eased * (sideHalfW + 0.03);
        continue;
      }

      node.bodyGroup.rotation.z = 0;
      node.bodyGroup.position.y = 0;

      if (a.state === 'graze') {
        node.neckPivot.rotation.x =
          a.species === 'giant_spider' ? 0 : 0.72 + Math.sin(a.id + performance.now() * 0.002) * 0.12;
        for (const leg of node.legs) leg.rotation.x = 0;
      } else {
        const s = Math.sin(a.stridePhase);
        const amp = a.state === 'flee' || a.state === 'hunt' ? 0.72 : 0.38;
        node.neckPivot.rotation.x = a.species === 'giant_spider' ? 0 : a.state === 'flee' || a.state === 'hunt' ? -0.12 : 0.1;
        for (let li = 0; li < node.legs.length; li++) {
          const sign = li % 2 === 0 ? 1 : -1;
          const pairSign = Math.floor(li / 2) % 2 === 0 ? 1 : -1;
          node.legs[li].rotation.x = s * amp * sign * pairSign * (a.species === 'giant_spider' ? 0.55 : 1.0);
        }
        const hopBoost = a.species === 'rabbit' || a.species === 'snowshoe_hare' ? 0.14 : a.species === 'squirrel' ? 0.09 : (a.state === 'flee' || a.state === 'hunt' ? 0.07 : 0.025);
        node.bodyGroup.position.y = Math.abs(s) * hopBoost;
      }
    }

    for (const [id, node] of this.animalNodes.entries()) {
      if (!this.activeAnimalIds.has(id)) {
        this.parentGroup.remove(node.root);
        for (const g of node.geometries) g.dispose();
        for (const mat of node.ownedMaterials) mat.dispose();
        node.geometries.length = 0;
        node.ownedMaterials.length = 0;
        this.animalNodes.delete(id);
      }
    }

    this.activeBirdIds.clear();
    for (const b of birds) {
      if (b.harvested) continue;
      this.activeBirdIds.add(b.id);
      let node = this.birdNodes.get(b.id);
      if (!node) {
        node = this.buildBirdNode(b);
        this.birdNodes.set(b.id, node);
      }

      node.root.position.set(b.x, b.y, b.z);
      node.root.rotation.y = b.yaw;

      if (!b.alive) {
        node.root.rotation.z = b.grounded ? Math.PI * 0.45 : b.y * 1.4;
        node.root.rotation.x = b.grounded ? 0.1 : 0.8;
        node.leftWing.rotation.z = 0.25;
        node.rightWing.rotation.z = -0.25;
      } else {
        const flap = Math.sin(b.wingPhase);
        const glideBoost = b.species === 'hawk' && Math.sin(b.orbitAngle * 2) > 0.3 && b.spookTimer <= 0 ? 0.18 : 0.68;
        node.leftWing.rotation.z = flap * glideBoost;
        node.rightWing.rotation.z = -flap * glideBoost;
        node.root.rotation.z = Math.sin(b.orbitAngle) * 0.22;
        node.root.rotation.x = b.spookTimer > 0 ? -0.24 : 0;
      }
    }

    for (const [id, node] of this.birdNodes.entries()) {
      if (!this.activeBirdIds.has(id)) {
        this.parentGroup.remove(node.root);
        for (const mat of node.ownedMaterials) mat.dispose();
        node.ownedMaterials.length = 0;
        this.birdNodes.delete(id);
      }
    }
  }

  dispose(): void {
    this.unitBox.dispose();
    this.shadowGeo.dispose();
    this.shadowTex.dispose();
    this.shadowMat.dispose();
    for (const t of this.furTexCache.values()) t.dispose();
    this.furTexCache.clear();
    for (const n of this.animalNodes.values()) {
      this.parentGroup.remove(n.root);
      for (const g of n.geometries) g.dispose();
      for (const mat of n.ownedMaterials) mat.dispose();
      n.geometries.length = 0;
      n.ownedMaterials.length = 0;
    }
    for (const n of this.birdNodes.values()) {
      this.parentGroup.remove(n.root);
      for (const g of n.geometries) g.dispose();
      for (const mat of n.ownedMaterials) mat.dispose();
      n.geometries.length = 0;
      n.ownedMaterials.length = 0;
    }
    this.animalNodes.clear();
    this.birdNodes.clear();
    this.activeAnimalIds.clear();
    this.activeBirdIds.clear();
  }
}