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

interface AnimalNode {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  neckPivot: THREE.Group;
  legs: THREE.Group[];
  meshes: THREE.Mesh[];
  shadowMesh: THREE.Mesh;
}

interface BirdNode {
  root: THREE.Group;
  leftWing: THREE.Group;
  rightWing: THREE.Group;
  meshes: THREE.Mesh[];
}

function makeSoftShadowTex(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(32, 32, 4, 32, 32, 30);
    grad.addColorStop(0, 'rgba(8, 10, 14, 0.56)');
    grad.addColorStop(0.55, 'rgba(8, 10, 14, 0.28)');
    grad.addColorStop(1, 'rgba(8, 10, 14, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 64, 64);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

function makeFurTexture(baseHex: number, accentHex: number, salt: number): THREE.CanvasTexture {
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
        let h = (x * 374761 + y * 668265 + salt * 9173) | 0;
        h = Math.imul(h ^ (h >>> 13), 1274126177);
        const n = ((h ^ (h >>> 16)) >>> 0) / 4294967296;
        const mix = y > 11 ? 0.55 : n > 0.78 ? 0.35 : 0;
        const r = Math.min(255, Math.max(0, Math.round(br * (1 - mix) + ar * mix + (n - 0.5) * 24)));
        const g = Math.min(255, Math.max(0, Math.round(bg * (1 - mix) + ag * mix + (n - 0.5) * 22)));
        const b = Math.min(255, Math.max(0, Math.round(bb * (1 - mix) + ab * mix + (n - 0.5) * 20)));
        ctx.fillStyle = `rgb(${r},${g},${b})`;
        ctx.fillRect(x, y, 1, 1);
      }
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

export class WildlifeSceneRenderer {
  private readonly parentGroup = new THREE.Group();
  private readonly animalNodes = new Map<number, AnimalNode>();
  private readonly birdNodes = new Map<number, BirdNode>();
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

  private getFurTex(key: string, baseHex: number, accentHex: number, salt: number): THREE.CanvasTexture {
    let t = this.furTexCache.get(key);
    if (!t) {
      t = makeFurTexture(baseHex, accentHex, salt);
      this.furTexCache.set(key, t);
    }
    return t;
  }

  private buildAnimalNode(a: WildlifeEntity): AnimalNode {
    const spec = ANIMAL_SPECS[a.species];
    const tex = this.getFurTex(a.species, spec.coatColor, spec.accentColor, a.species.length * 13);
    const coatMat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.92, metalness: 0.02 });
    const darkMat = new THREE.MeshStandardMaterial({ color: spec.accentColor, roughness: 0.88, metalness: 0.02 });
    const antlerMat = new THREE.MeshStandardMaterial({ color: 0xcabaa0, roughness: 0.78, metalness: 0.05 });

    const root = new THREE.Group();
    const bodyGroup = new THREE.Group();
    root.add(bodyGroup);
    const meshes: THREE.Mesh[] = [];

    // Distinct 8-Legged Articulated Giant Spider model!
    if (a.species === 'giant_spider') {
      const chitinMat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.55, metalness: 0.14 });
      const eyeMat = new THREE.MeshStandardMaterial({
        color: 0xe6382e,
        emissive: 0x991a14,
        emissiveIntensity: 0.72,
        roughness: 0.35,
      });
      eyeMat.userData.baseEmissive = 0x991a14;
      eyeMat.userData.baseEmissiveInt = 0.72;

      const ceph = new THREE.Mesh(this.unitBox, chitinMat);
      ceph.scale.set(0.46, 0.28, 0.44);
      ceph.position.set(0, 0.34, 0.16);
      bodyGroup.add(ceph);
      meshes.push(ceph);

      const abdo = new THREE.Mesh(this.unitBox, chitinMat);
      abdo.scale.set(0.58, 0.42, 0.64);
      abdo.position.set(0, 0.4, -0.34);
      bodyGroup.add(abdo);
      meshes.push(abdo);

      // 4 glowing crimson spider eyes
      const neckPivot = new THREE.Group();
      neckPivot.position.set(0, 0.36, 0.38);
      bodyGroup.add(neckPivot);
      for (const ex of [-0.14, -0.05, 0.05, 0.14]) {
        const eye = new THREE.Mesh(this.unitBox, eyeMat);
        eye.scale.set(0.05, 0.05, 0.05);
        eye.position.set(ex, 0.03, 0.02);
        neckPivot.add(eye);
        meshes.push(eye);
      }

      // 8 angled arachnid legs (4 per side)
      const legs: THREE.Group[] = [];
      for (let i = 0; i < 4; i++) {
        const zOff = 0.22 - i * 0.17;
        for (const side of [-1, 1]) {
          const pivot = new THREE.Group();
          pivot.position.set(side * 0.22, 0.34, zOff);
          const upper = new THREE.Mesh(this.unitBox, darkMat);
          upper.scale.set(0.42, 0.07, 0.07);
          upper.position.set(side * 0.18, 0.08, 0);
          upper.rotation.z = side * 0.42;
          pivot.add(upper);

          const lower = new THREE.Mesh(this.unitBox, chitinMat);
          lower.scale.set(0.06, 0.46, 0.06);
          lower.position.set(side * 0.38, -0.1, 0);
          lower.rotation.z = -side * 0.25;
          pivot.add(lower);

          bodyGroup.add(pivot);
          legs.push(pivot);
          meshes.push(upper, lower);
        }
      }

      const shadowMesh = new THREE.Mesh(this.shadowGeo, this.shadowMat);
      shadowMesh.position.set(0, 0.03, 0);
      shadowMesh.scale.set(1.2, 1, 1.3);
      root.add(shadowMesh);
      this.parentGroup.add(root);
      return { root, bodyGroup, neckPivot, legs, meshes, shadowMesh };
    }

    const isHare = a.species === 'snowshoe_hare';
    const legH = isHare ? 0.14 : spec.bodyHeight * 0.52;
    const torsoW = spec.bodyRadius * 1.15;
    const torsoH = isHare ? 0.22 : spec.bodyHeight * 0.36;
    const torsoL = spec.bodyLength * 0.78;

    const torso = new THREE.Mesh(this.unitBox, coatMat);
    torso.scale.set(torsoW, torsoH, torsoL);
    torso.position.set(0, legH + torsoH * 0.5, 0);
    torso.castShadow = true;
    bodyGroup.add(torso);
    meshes.push(torso);

    // Cow dark patches & belly accent for instant pasture cow silhouette
    if (a.species === 'cow') {
      const spot1 = new THREE.Mesh(this.unitBox, darkMat);
      spot1.scale.set(torsoW + 0.02, torsoH * 0.58, torsoL * 0.34);
      spot1.position.set(0, legH + torsoH * 0.56, torsoL * 0.14);
      bodyGroup.add(spot1);
      meshes.push(spot1);

      const spot2 = new THREE.Mesh(this.unitBox, darkMat);
      spot2.scale.set(torsoW + 0.02, torsoH * 0.42, torsoL * 0.26);
      spot2.position.set(0, legH + torsoH * 0.38, -torsoL * 0.24);
      bodyGroup.add(spot2);
      meshes.push(spot2);
    }

    // Tail
    const tail = new THREE.Mesh(this.unitBox, darkMat);
    const tailLen = a.species === 'coyote' || a.species === 'timber_wolf' ? 0.42 : a.species === 'cow' ? 0.38 : 0.14;
    tail.scale.set(0.08, 0.08, tailLen);
    tail.position.set(0, legH + torsoH * 0.65, -torsoL * 0.52 - tailLen * 0.3);
    tail.rotation.x = a.species === 'coyote' || a.species === 'timber_wolf' ? -0.45 : a.species === 'cow' ? -1.1 : 0.3;
    bodyGroup.add(tail);
    meshes.push(tail);

    // Neck & Head pivot
    const neckPivot = new THREE.Group();
    neckPivot.position.set(0, legH + torsoH * 0.68, torsoL * 0.44);
    bodyGroup.add(neckPivot);

    const neckH = isHare ? 0.1 : spec.bodyHeight * 0.28;
    const neck = new THREE.Mesh(this.unitBox, a.species === 'elk' ? darkMat : coatMat);
    neck.scale.set(torsoW * 0.45, neckH, torsoW * 0.5);
    neck.position.set(0, neckH * 0.42, 0.06);
    neck.rotation.x = 0.28;
    neckPivot.add(neck);
    meshes.push(neck);

    const head = new THREE.Mesh(this.unitBox, coatMat);
    const headS = isHare ? 0.16 : torsoW * 0.52;
    head.scale.set(headS * 0.85, headS * 0.78, headS * 1.35);
    head.position.set(0, neckH * 0.85, headS * 0.55);
    neckPivot.add(head);
    meshes.push(head);

    // Ears
    for (const side of [-1, 1]) {
      const ear = new THREE.Mesh(this.unitBox, darkMat);
      ear.scale.set(0.04, isHare ? 0.18 : 0.12, 0.05);
      ear.position.set(side * headS * 0.36, neckH * 0.85 + headS * 0.55, headS * 0.25);
      ear.rotation.z = -side * 0.22;
      neckPivot.add(ear);
      meshes.push(ear);
    }

    // Antlers for Elk & Mule Deer
    if (spec.hasAntlers) {
      const antScale = a.species === 'elk' ? 1.35 : 0.82;
      for (const side of [-1, 1]) {
        const beam = new THREE.Mesh(this.unitBox, antlerMat);
        beam.scale.set(0.04, 0.46 * antScale, 0.04);
        beam.position.set(side * 0.14 * antScale, neckH * 0.85 + 0.28 * antScale, headS * 0.2);
        beam.rotation.z = -side * 0.55;
        beam.rotation.x = -0.35;
        neckPivot.add(beam);
        meshes.push(beam);

        const tine = new THREE.Mesh(this.unitBox, antlerMat);
        tine.scale.set(0.03, 0.24 * antScale, 0.03);
        tine.position.set(side * 0.24 * antScale, neckH * 0.85 + 0.42 * antScale, headS * 0.35);
        tine.rotation.z = -side * 0.25;
        tine.rotation.x = 0.25;
        neckPivot.add(tine);
        meshes.push(tine);
      }
    }

    // Curved horns for Bighorn Sheep
    if (spec.hasCurvedHorns) {
      for (const side of [-1, 1]) {
        const horn = new THREE.Mesh(this.unitBox, antlerMat);
        horn.scale.set(0.08, 0.24, 0.22);
        horn.position.set(side * 0.16, neckH * 0.9 + 0.1, headS * 0.22);
        horn.rotation.z = -side * 0.35;
        neckPivot.add(horn);
        meshes.push(horn);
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
      const legMesh = new THREE.Mesh(this.unitBox, darkMat);
      const legThick = isHare ? 0.06 : Math.max(0.08, torsoW * 0.2);
      legMesh.scale.set(legThick, legH, legThick);
      legMesh.position.set(0, -legH * 0.5, 0);
      legMesh.castShadow = true;
      pivot.add(legMesh);
      bodyGroup.add(pivot);
      legs.push(pivot);
      meshes.push(legMesh);
    }

    for (const m of meshes) {
      m.castShadow = true;
      m.receiveShadow = true;
    }

    const shadowMesh = new THREE.Mesh(this.shadowGeo, this.shadowMat);
    shadowMesh.position.set(0, 0.03, 0);
    shadowMesh.scale.set(spec.bodyRadius * 2.5, 1, spec.bodyLength * 1.45);
    root.add(shadowMesh);

    this.parentGroup.add(root);
    return { root, bodyGroup, neckPivot, legs, meshes, shadowMesh };
  }

  private buildBirdNode(b: SkyBirdEntity): BirdNode {
    const spec = BIRD_SPECS[b.species];
    const tex = this.getFurTex(`bird_${b.species}`, spec.plumageColor, spec.accentColor, b.species.length * 29);
    const bodyMat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.85, metalness: 0.02 });
    const beakMat = new THREE.MeshStandardMaterial({ color: 0xd4a448, roughness: 0.6 });

    const root = new THREE.Group();
    const meshes: THREE.Mesh[] = [];

    const body = new THREE.Mesh(this.unitBox, bodyMat);
    body.scale.set(0.18, 0.14, 0.42);
    root.add(body);
    meshes.push(body);

    const head = new THREE.Mesh(this.unitBox, bodyMat);
    head.scale.set(0.14, 0.13, 0.16);
    head.position.set(0, 0.04, 0.26);
    root.add(head);
    meshes.push(head);

    const beak = new THREE.Mesh(this.unitBox, beakMat);
    beak.scale.set(0.05, 0.04, 0.1);
    beak.position.set(0, 0.02, 0.37);
    root.add(beak);
    meshes.push(beak);

    const tail = new THREE.Mesh(this.unitBox, bodyMat);
    tail.scale.set(0.24, 0.03, 0.26);
    tail.position.set(0, 0.02, -0.3);
    root.add(tail);
    meshes.push(tail);

    const wingLen = spec.wingSpanM * 0.52;
    const leftWing = new THREE.Group();
    leftWing.position.set(-0.08, 0.04, 0.02);
    const lwMesh = new THREE.Mesh(this.unitBox, bodyMat);
    lwMesh.scale.set(wingLen, 0.035, 0.26);
    lwMesh.position.set(-wingLen * 0.5, 0, 0);
    leftWing.add(lwMesh);
    root.add(leftWing);
    meshes.push(lwMesh);

    const rightWing = new THREE.Group();
    rightWing.position.set(0.08, 0.04, 0.02);
    const rwMesh = new THREE.Mesh(this.unitBox, bodyMat);
    rwMesh.scale.set(wingLen, 0.035, 0.26);
    rwMesh.position.set(wingLen * 0.5, 0, 0);
    rightWing.add(rwMesh);
    root.add(rightWing);
    meshes.push(rwMesh);

    this.parentGroup.add(root);
    return { root, leftWing, rightWing, meshes };
  }

  sync(animals: WildlifeEntity[], birds: SkyBirdEntity[], sunDir?: THREE.Vector3): void {
    const sunElev = sunDir ? Math.max(0.14, sunDir.y) : 0.45;
    const sunStretch = Math.min(2.6, 0.72 / sunElev);
    const shadowAngleWorld = sunDir ? Math.atan2(-sunDir.x, -sunDir.z) : 0.6;

    const activeAnimals = new Set<number>();
    for (const a of animals) {
      if (a.harvested) continue;
      activeAnimals.add(a.id);
      let node = this.animalNodes.get(a.id);
      if (!node) {
        node = this.buildAnimalNode(a);
        this.animalNodes.set(a.id, node);
      }

      const spec = ANIMAL_SPECS[a.species];
      node.root.position.set(a.x, a.y, a.z);
      node.root.rotation.y = a.yaw;

      // Dynamic sun-projected directional ground shadow under every animal
      const relShadowYaw = shadowAngleWorld - a.yaw;
      const baseW = spec.bodyRadius * 2.3;
      const baseL = spec.bodyLength * (a.alive ? 1.15 * sunStretch : 1.1);
      const offsetDist = a.alive ? spec.bodyHeight * 0.28 * sunStretch : 0.1;
      node.shadowMesh.rotation.y = relShadowYaw;
      node.shadowMesh.scale.set(baseW, 1, baseL);
      node.shadowMesh.position.set(
        Math.sin(relShadowYaw) * offsetDist,
        0.028,
        Math.cos(relShadowYaw) * offsetDist,
      );

      const flash = a.hitFlashTimer > 0;
      for (const m of node.meshes) {
        const mats = Array.isArray(m.material) ? m.material : [m.material];
        for (const raw of mats) {
          if ('emissive' in raw && raw.emissive && typeof (raw.emissive as THREE.Color).setHex === 'function') {
            const mat = raw as THREE.MeshStandardMaterial;
            const baseHex = typeof mat.userData.baseEmissive === 'number' ? mat.userData.baseEmissive : 0x000000;
            const baseInt = typeof mat.userData.baseEmissiveInt === 'number' ? mat.userData.baseEmissiveInt : 0;
            mat.emissive.setHex(flash ? 0xe0d2c0 : baseHex);
            mat.emissiveIntensity = flash ? 0.65 : baseInt;
          }
        }
      }

      if (!a.alive) {
        const eased = 1 - (1 - a.fallTimer) * (1 - a.fallTimer);
        node.bodyGroup.rotation.z = eased * (Math.PI / 2 - 0.08);
        node.bodyGroup.position.y = eased * 0.16;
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
        node.bodyGroup.position.y = Math.abs(s) * (a.state === 'flee' || a.state === 'hunt' ? 0.07 : 0.025);
      }
    }

    for (const [id, node] of this.animalNodes.entries()) {
      if (!activeAnimals.has(id)) {
        this.parentGroup.remove(node.root);
        this.animalNodes.delete(id);
      }
    }

    const activeBirds = new Set<number>();
    for (const b of birds) {
      if (b.harvested) continue;
      activeBirds.add(b.id);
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
      if (!activeBirds.has(id)) {
        this.parentGroup.remove(node.root);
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
      for (const m of n.meshes) (m.material as THREE.Material).dispose();
    }
    for (const n of this.birdNodes.values()) {
      for (const m of n.meshes) (m.material as THREE.Material).dispose();
    }
    this.animalNodes.clear();
    this.birdNodes.clear();
  }
}
