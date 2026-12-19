/**
 * Articulated Third-Person Remote Player Renderer & Floating Nameplates
 *
 * Matches NPC & Raider voxel-parity exactly (32 px/m world-scaled UVs, 16x16 nearest-neighbor
 * canvas textures for denim, rugged jacket, rig, leather boots, helmet, backpack & weathered portrait).
 * Supports distinct outfit colors, full animation states (idle, walk, sprint, crouch, aim, swing,
 * hurt, dead, sleep), visible held items, and crisp floating nameplates that scale by distance,
 * fade past 36m, and hide cleanly behind solid terrain/walls!
 */

import * as THREE from 'three';
import type { NetPlayerState } from '../sim/netProtocol';
import type { HalfVoxelWorld } from '../sim/voxelWorld';

interface RemotePlayerNode {
  id: string;
  root: THREE.Group;
  bodyGroup: THREE.Group;
  head: THREE.Mesh;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  heldGun: THREE.Group;
  heldMelee: THREE.Group;
  heldBlock: THREE.Mesh;
  nameSprite: THREE.Sprite;
  nameCanvas: HTMLCanvasElement;
  nameCtx: CanvasRenderingContext2D;
  nameTex: THREE.CanvasTexture;
  lastNameKey: string;
  outfitHex: number;
  materials: THREE.Material[];
  textures: THREE.CanvasTexture[];
  // Interpolation state
  renderX: number;
  renderY: number;
  renderZ: number;
  renderYaw: number;
  targetX: number;
  targetY: number;
  targetZ: number;
  targetYaw: number;
  targetPitch: number;
  latest: NetPlayerState;
  stridePhase: number;
  hitFlash: number;
  swingPhase: number;
  losVisible: boolean;
  losCheckTimer: number;
}

function createSeededRng(seed: number): () => number {
  let s = (seed ^ 0x9e3779b9) >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return ((s >>> 0) % 1000) / 1000;
  };
}

function makeWorldBox(w: number, h: number, d: number, mat: THREE.Material | THREE.Material[]): THREE.Mesh {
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
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function makeClothTex(hex: number, seed: number, pattern: 'jacket' | 'denim' | 'leather' | 'rig'): THREE.CanvasTexture {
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
      let d = n;
      if (pattern === 'jacket') {
        const seam = x === 7 || x === 8 ? -16 : y % 5 === 0 ? -10 : 4;
        d += seam;
      } else if (pattern === 'denim') {
        d += (x + y) % 3 === 0 ? 9 : -7;
      } else if (pattern === 'rig') {
        d += y % 4 === 0 || x % 5 === 0 ? -18 : 4;
      } else {
        d += y % 5 === 0 ? -14 : 3;
      }
      const r = Math.max(0, Math.min(255, br + d));
      const g = Math.max(0, Math.min(255, bg + d));
      const b = Math.max(0, Math.min(255, bb + d));
      ctx.fillStyle = `rgb(${r},${g},${b})`;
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

function makeSurvivorFaceTex(seed: number, helmetHex: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 16;
  c.height = 16;
  const ctx = c.getContext('2d')!;
  const rnd = createSeededRng(seed);
  const hr = (helmetHex >> 16) & 255;
  const hg = (helmetHex >> 8) & 255;
  const hb = helmetHex & 255;
  for (let y = 0; y < 16; y++) {
    for (let x = 0; x < 16; x++) {
      const grain = Math.round((rnd() - 0.5) * 16);
      let r = 216 + grain;
      let g = 172 + grain;
      let b = 138 + grain;
      if (y <= 3 || (y === 4 && (x <= 1 || x >= 14))) {
        r = hr + grain;
        g = hg + grain;
        b = hb + grain;
      } else if (y === 5 && ((x >= 3 && x <= 5) || (x >= 10 && x <= 12))) {
        r = 62; g = 46; b = 34;
      } else if (y === 7 && (x === 4 || x === 11)) {
        r = 30; g = 38; b = 46;
      } else if (y === 7 && (x === 5 || x === 10)) {
        r = 232; g = 230; b = 224;
      } else if ((y === 8 || y === 9) && (x === 7 || x === 8)) {
        r -= 16; g -= 16; b -= 14;
      } else if (y === 11 && x >= 6 && x <= 9) {
        r = 148; g = 92; b = 82;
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

export class RemotePlayerRenderer {
  private readonly group = new THREE.Group();
  private readonly nodes = new Map<string, RemotePlayerNode>();

  constructor(scene: THREE.Scene) {
    scene.add(this.group);
  }

  private drawNameplate(node: RemotePlayerNode): void {
    const p = node.latest;
    const statusTag = !p.alive ? ' [DOWN]' : p.sleeping ? ' [ZZZ]' : '';
    const key = `${p.name}|${p.outfitHex}|${Math.round(p.hp / 5)}|${statusTag}`;
    if (key === node.lastNameKey) return;
    node.lastNameKey = key;

    const ctx = node.nameCtx;
    const w = node.nameCanvas.width;
    const h = node.nameCanvas.height;
    ctx.clearRect(0, 0, w, h);

    // Subtle dark backing plaque
    ctx.fillStyle = 'rgba(10, 14, 18, 0.78)';
    ctx.fillRect(8, 8, w - 16, h - 16);

    // Outfit color accent stripe on left edge
    const hexStr = `#${(p.outfitHex & 0xffffff).toString(16).padStart(6, '0')}`;
    ctx.fillStyle = hexStr;
    ctx.fillRect(8, 8, 6, h - 16);

    ctx.font = 'bold 20px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = !p.alive ? '#e2847a' : p.sleeping ? '#d4a259' : '#f2ede2';
    ctx.fillText(`${p.name}${statusTag}`.slice(0, 20), w / 2 + 2, p.hp < 99 && p.alive ? 24 : h / 2);

    // Thin health bar when injured
    if (p.alive && p.hp < 99) {
      const bx = 26;
      const bw = w - 52;
      ctx.fillStyle = 'rgba(30, 36, 42, 0.9)';
      ctx.fillRect(bx, 40, bw, 6);
      ctx.fillStyle = p.hp > 50 ? '#74b86a' : p.hp > 25 ? '#e3b469' : '#de5b50';
      ctx.fillRect(bx, 40, Math.max(2, (bw * Math.max(0, Math.min(100, p.hp))) / 100), 6);
    }

    node.nameTex.needsUpdate = true;
  }

  private buildNode(p: NetPlayerState): RemotePlayerNode {
    const root = new THREE.Group();
    const bodyGroup = new THREE.Group();
    root.add(bodyGroup);

    const idSeed = p.id.split('').reduce((a, ch) => a * 31 + ch.charCodeAt(0), 29);
    const jacketTex = makeClothTex(p.outfitHex, idSeed + 3, 'jacket');
    const accentHex = new THREE.Color(p.outfitHex).multiplyScalar(0.66).getHex();
    const packTex = makeClothTex(accentHex, idSeed + 11, 'rig');
    const pantsTex = makeClothTex(0x364250, idSeed + 19, 'denim');
    const bootTex = makeClothTex(0x2b221c, idSeed + 27, 'leather');
    const faceTex = makeSurvivorFaceTex(idSeed + 41, p.outfitHex);
    const textures = [jacketTex, packTex, pantsTex, bootTex, faceTex];

    const jacketMat = new THREE.MeshStandardMaterial({ map: jacketTex, roughness: 0.86 });
    const packMat = new THREE.MeshStandardMaterial({ map: packTex, roughness: 0.82 });
    const pantsMat = new THREE.MeshStandardMaterial({ map: pantsTex, roughness: 0.9 });
    const bootMat = new THREE.MeshStandardMaterial({ map: bootTex, roughness: 0.88 });
    const faceMat = new THREE.MeshStandardMaterial({ map: faceTex, roughness: 0.82 });
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xd2a884, roughness: 0.84 });
    const gunMat = new THREE.MeshStandardMaterial({ color: 0x262a2e, roughness: 0.44, metalness: 0.65 });
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x6e472a, roughness: 0.82 });
    const blockMat = new THREE.MeshStandardMaterial({ color: 0x9b7c54, roughness: 0.88 });
    const materials: THREE.Material[] = [
      jacketMat,
      packMat,
      pantsMat,
      bootMat,
      faceMat,
      skinMat,
      gunMat,
      woodMat,
      blockMat,
    ];

    // Torso, tactical harness, backpack & belt (exact NPC/Raider proportions)
    const torso = makeWorldBox(0.42, 0.56, 0.24, jacketMat);
    torso.position.set(0, 1.07, 0);
    bodyGroup.add(torso);

    const vest = makeWorldBox(0.36, 0.34, 0.27, packMat);
    vest.position.set(0, 1.12, 0);
    bodyGroup.add(vest);

    const pack = makeWorldBox(0.28, 0.36, 0.14, packMat);
    pack.position.set(0, 1.12, -0.18);
    bodyGroup.add(pack);

    const belt = makeWorldBox(0.44, 0.075, 0.265, bootMat);
    belt.position.set(0, 0.81, 0);
    bodyGroup.add(belt);

    // Head + tinted frontier helmet brim
    const headGeo = new THREE.BoxGeometry(0.25, 0.26, 0.25);
    const head = new THREE.Mesh(headGeo, [packMat, packMat, packMat, packMat, faceMat, packMat]);
    head.position.set(0, 1.49, 0);
    head.castShadow = true;
    head.receiveShadow = true;
    bodyGroup.add(head);

    const helmet = makeWorldBox(0.29, 0.11, 0.29, jacketMat);
    helmet.position.set(0, 1.60, -0.005);
    bodyGroup.add(helmet);

    // Articulated arms
    const leftArm = new THREE.Group();
    leftArm.position.set(-0.27, 1.29, 0);
    const lSleeve = makeWorldBox(0.14, 0.44, 0.15, jacketMat);
    lSleeve.position.set(0, -0.20, 0);
    const lHand = makeWorldBox(0.12, 0.12, 0.12, skinMat);
    lHand.position.set(0, -0.46, 0);
    leftArm.add(lSleeve, lHand);
    bodyGroup.add(leftArm);

    const rightArm = new THREE.Group();
    rightArm.position.set(0.27, 1.29, 0);
    const rSleeve = makeWorldBox(0.14, 0.44, 0.15, jacketMat);
    rSleeve.position.set(0, -0.20, 0);
    const rHand = makeWorldBox(0.12, 0.12, 0.12, skinMat);
    rHand.position.set(0, -0.46, 0);
    rightArm.add(rSleeve, rHand);

    // Visible held weapon / melee / block props on right hand
    const heldGun = new THREE.Group();
    const gunBody = makeWorldBox(0.06, 0.08, 0.48, gunMat);
    gunBody.position.set(0, -0.44, 0.24);
    const gunStock = makeWorldBox(0.05, 0.09, 0.16, woodMat);
    gunStock.position.set(0, -0.46, -0.02);
    heldGun.add(gunBody, gunStock);
    heldGun.visible = false;
    rightArm.add(heldGun);

    const heldMelee = new THREE.Group();
    const bar = makeWorldBox(0.04, 0.46, 0.04, gunMat);
    bar.position.set(0, -0.48, 0.18);
    bar.rotation.x = Math.PI * 0.4;
    heldMelee.add(bar);
    heldMelee.visible = false;
    rightArm.add(heldMelee);

    const heldBlock = makeWorldBox(0.18, 0.18, 0.18, blockMat);
    heldBlock.position.set(0, -0.46, 0.16);
    heldBlock.visible = false;
    rightArm.add(heldBlock);

    bodyGroup.add(rightArm);

    // Articulated legs + boots
    const leftLeg = new THREE.Group();
    leftLeg.position.set(-0.11, 0.78, 0);
    const lThigh = makeWorldBox(0.17, 0.58, 0.18, pantsMat);
    lThigh.position.set(0, -0.29, 0);
    const lBoot = makeWorldBox(0.18, 0.20, 0.24, bootMat);
    lBoot.position.set(0, -0.68, 0.03);
    leftLeg.add(lThigh, lBoot);
    bodyGroup.add(leftLeg);

    const rightLeg = new THREE.Group();
    rightLeg.position.set(0.11, 0.78, 0);
    const rThigh = makeWorldBox(0.17, 0.58, 0.18, pantsMat);
    rThigh.position.set(0, -0.29, 0);
    const rBoot = makeWorldBox(0.18, 0.20, 0.24, bootMat);
    rBoot.position.set(0, -0.68, 0.03);
    rightLeg.add(rThigh, rBoot);
    bodyGroup.add(rightLeg);

    // Floating crisp nameplate sprite
    const nameCanvas = document.createElement('canvas');
    nameCanvas.width = 256;
    nameCanvas.height = 56;
    const nameCtx = nameCanvas.getContext('2d')!;
    const nameTex = new THREE.CanvasTexture(nameCanvas);
    nameTex.colorSpace = THREE.SRGBColorSpace;
    const nameMat = new THREE.SpriteMaterial({
      map: nameTex,
      transparent: true,
      depthTest: true,
      depthWrite: false,
    });
    const nameSprite = new THREE.Sprite(nameMat);
    nameSprite.position.set(0, 1.98, 0);
    nameSprite.scale.set(1.55, 0.34, 1);
    root.add(nameSprite);

    this.group.add(root);

    const node: RemotePlayerNode = {
      id: p.id,
      root,
      bodyGroup,
      head,
      leftArm,
      rightArm,
      leftLeg,
      rightLeg,
      heldGun,
      heldMelee,
      heldBlock,
      nameSprite,
      nameCanvas,
      nameCtx,
      nameTex,
      lastNameKey: '',
      outfitHex: p.outfitHex,
      materials,
      textures,
      renderX: p.x,
      renderY: p.y,
      renderZ: p.z,
      renderYaw: p.yaw,
      targetX: p.x,
      targetY: p.y,
      targetZ: p.z,
      targetYaw: p.yaw,
      targetPitch: p.pitch,
      latest: p,
      stridePhase: 0,
      hitFlash: 0,
      swingPhase: 0,
      losVisible: true,
      losCheckTimer: 0,
    };
    this.drawNameplate(node);
    return node;
  }

  syncState(players: ReadonlyArray<NetPlayerState>, localPlayerId: string | null): void {
    const seen = new Set<string>();
    for (let i = 0; i < players.length; i++) {
      const p = players[i];
      if (p.id === localPlayerId) continue;
      seen.add(p.id);
      let node = this.nodes.get(p.id);
      if (!node) {
        node = this.buildNode(p);
        this.nodes.set(p.id, node);
      } else {
        if (p.hp < node.latest.hp) node.hitFlash = 0.22;
        node.latest = p;
        node.targetX = p.x;
        node.targetY = p.y;
        node.targetZ = p.z;
        node.targetYaw = p.yaw;
        node.targetPitch = p.pitch;
        this.drawNameplate(node);
      }
    }
    for (const [id, node] of Array.from(this.nodes.entries())) {
      if (!seen.has(id)) {
        this.removeNode(id, node);
      }
    }
  }

  private removeNode(id: string, node: RemotePlayerNode): void {
    this.group.remove(node.root);
    node.root.traverse((obj) => {
      if (obj instanceof THREE.Mesh) obj.geometry.dispose();
    });
    node.nameTex.dispose();
    (node.nameSprite.material as THREE.SpriteMaterial).dispose();
    for (const m of node.materials) m.dispose();
    for (const t of node.textures) t.dispose();
    this.nodes.delete(id);
  }

  clear(): void {
    for (const [id, node] of Array.from(this.nodes.entries())) {
      this.removeNode(id, node);
    }
  }

  update(
    dt: number,
    camX: number,
    camY: number,
    camZ: number,
    world: HalfVoxelWorld | null,
    timeSec: number,
  ): void {
    const lerpK = Math.min(1, dt * 13);
    for (const node of this.nodes.values()) {
      // Smooth interpolation for remote movement & shortest-angle yaw blend
      const snapDist = Math.hypot(node.targetX - node.renderX, node.targetZ - node.renderZ);
      if (snapDist > 12) {
        node.renderX = node.targetX;
        node.renderY = node.targetY;
        node.renderZ = node.targetZ;
      } else {
        node.renderX += (node.targetX - node.renderX) * lerpK;
        node.renderY += (node.targetY - node.renderY) * lerpK;
        node.renderZ += (node.targetZ - node.renderZ) * lerpK;
      }
      let dy = node.targetYaw - node.renderYaw;
      while (dy > Math.PI) dy -= Math.PI * 2;
      while (dy < -Math.PI) dy += Math.PI * 2;
      node.renderYaw += dy * lerpK;

      node.root.position.set(node.renderX, node.renderY, node.renderZ);
      node.bodyGroup.rotation.y = node.renderYaw;

      const p = node.latest;
      const horizSpeed = Math.hypot(p.vx, p.vz);

      // Held item visual switching
      const isGun = p.heldItem.startsWith('wpn_');
      const isBlock = p.heldItem.startsWith('block:');
      const isMelee = !isGun && !isBlock && p.heldItem !== 'empty_hand' && p.heldItem !== '';
      node.heldGun.visible = isGun;
      node.heldBlock.visible = isBlock;
      node.heldMelee.visible = isMelee;

      if (node.hitFlash > 0) {
        node.hitFlash = Math.max(0, node.hitFlash - dt);
      }

      // Reset default pose
      node.bodyGroup.position.set(0, 0, 0);
      node.bodyGroup.rotation.x = 0;
      node.bodyGroup.rotation.z = 0;
      node.head.rotation.x = Math.max(-0.55, Math.min(0.55, -node.targetPitch * 0.65));

      if (!p.alive) {
        node.bodyGroup.position.y = 0.22;
        node.bodyGroup.rotation.x = Math.PI * 0.5;
        node.leftArm.rotation.x = 0.2;
        node.rightArm.rotation.x = -0.3;
        node.leftLeg.rotation.x = 0;
        node.rightLeg.rotation.x = 0;
      } else if (p.sleeping || p.anim === 'sleep') {
        node.bodyGroup.position.y = 0.20;
        node.bodyGroup.rotation.x = -Math.PI * 0.5;
        node.leftArm.rotation.x = 0;
        node.rightArm.rotation.x = 0;
        node.leftLeg.rotation.x = 0;
        node.rightLeg.rotation.x = 0;
      } else {
        const isCrouch = p.stance === 'crouch' || p.anim === 'crouch';
        const isSprint = p.anim === 'sprint' || horizSpeed > 4.4;
        const moving = horizSpeed > 0.35 || p.anim === 'walk' || isSprint;
        if (isCrouch) {
          node.bodyGroup.position.y = -0.26;
          node.bodyGroup.rotation.x = 0.14;
        }
        if (moving) {
          node.stridePhase += dt * (isSprint ? 12.5 : 7.8);
          const swing = Math.sin(node.stridePhase) * (isSprint ? 0.72 : 0.45);
          node.leftLeg.rotation.x = swing;
          node.rightLeg.rotation.x = -swing;
          node.leftArm.rotation.x = -swing * 0.8;
          node.rightArm.rotation.x = p.anim === 'aim' ? -1.35 : swing * 0.7;
          if (isSprint) node.bodyGroup.rotation.x = Math.max(node.bodyGroup.rotation.x, 0.18);
        } else {
          const breathe = Math.sin(timeSec * 2.2 + node.renderX * 0.3) * 0.03;
          node.leftLeg.rotation.x *= 0.82;
          node.rightLeg.rotation.x *= 0.82;
          node.leftArm.rotation.x = breathe;
          node.rightArm.rotation.x = p.anim === 'aim' ? -1.38 : -breathe;
        }
        if (p.anim === 'aim' || isGun) {
          node.rightArm.rotation.x = -1.25 - node.targetPitch * 0.4;
          node.leftArm.rotation.x = -0.95 - node.targetPitch * 0.25;
        }
        if (p.anim === 'swing') {
          node.swingPhase += dt * 15;
          node.rightArm.rotation.x = -1.5 + Math.sin(node.swingPhase) * 1.1;
        }
        if (node.hitFlash > 0) {
          node.bodyGroup.rotation.z = Math.sin(node.hitFlash * 45) * 0.18;
        }
      }

      // Nameplate distance scaling, range fade & terrain LOS occlusion
      const dist = Math.hypot(node.renderX - camX, node.renderY + 1.98 - camY, node.renderZ - camZ);
      node.losCheckTimer -= dt;
      if (world && node.losCheckTimer <= 0) {
        node.losCheckTimer = 0.18;
        if (dist > 62) {
          node.losVisible = false;
        } else {
          const dx = node.renderX - camX;
          const dy = node.renderY + 1.65 - camY;
          const dz = node.renderZ - camZ;
          const len = Math.hypot(dx, dy, dz) || 1;
          const hit = world.raycast(camX, camY, camZ, dx / len, dy / len, dz / len, Math.max(0.2, len - 0.5), true);
          node.losVisible = !hit;
        }
      }

      const fade = dist < 34 ? 1.0 : Math.max(0, 1 - (dist - 34) / 28);
      node.nameSprite.visible = node.losVisible && fade > 0.04;
      if (node.nameSprite.visible) {
        const sMat = node.nameSprite.material as THREE.SpriteMaterial;
        sMat.opacity = fade;
        const scaleMult = Math.max(0.85, Math.min(2.6, dist * 0.10));
        node.nameSprite.scale.set(1.55 * scaleMult, 0.34 * scaleMult, 1);
      }
    }
  }

  getHitMeshes(): Array<{ playerId: string; mesh: THREE.Object3D }> {
    const out: Array<{ playerId: string; mesh: THREE.Object3D }> = [];
    for (const node of this.nodes.values()) {
      if (node.latest.alive) out.push({ playerId: node.id, mesh: node.bodyGroup });
    }
    return out;
  }

  dispose(): void {
    this.clear();
    if (this.group.parent) this.group.parent.remove(this.group);
  }
}
