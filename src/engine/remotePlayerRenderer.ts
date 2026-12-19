/**
 * Articulated Third-Person Remote Player Renderer & Floating Nameplates
 *
 * Delegates articulated body, layered armor/clothing/backpack/wristwatch gear,
 * held items, and pose animation to the shared `PlayerRig`, while keeping
 * smooth network interpolation and LOS-occluded distance-scaled nameplates.
 */

import * as THREE from 'three';
import type { NetPlayerState } from '../sim/netProtocol';
import type { HalfVoxelWorld } from '../sim/voxelWorld';
import { PlayerRig } from './playerRig';

interface RemotePlayerNode {
  id: string;
  root: THREE.Group;
  rig: PlayerRig;
  nameSprite: THREE.Sprite;
  nameCanvas: HTMLCanvasElement;
  nameCtx: CanvasRenderingContext2D;
  nameTex: THREE.CanvasTexture;
  lastNameKey: string;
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

    ctx.fillStyle = 'rgba(10, 14, 18, 0.78)';
    ctx.fillRect(8, 8, w - 16, h - 16);

    const hexStr = `#${(p.outfitHex & 0xffffff).toString(16).padStart(6, '0')}`;
    ctx.fillStyle = hexStr;
    ctx.fillRect(8, 8, 6, h - 16);

    ctx.font = 'bold 20px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = !p.alive ? '#e2847a' : p.sleeping ? '#d4a259' : '#f2ede2';
    ctx.fillText(`${p.name}${statusTag}`.slice(0, 20), w / 2 + 2, p.hp < 99 && p.alive ? 24 : h / 2);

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
    const idSeed = p.id.split('').reduce((a, ch) => a * 31 + ch.charCodeAt(0), 29);
    const rig = new PlayerRig({
      seed: idSeed,
      outfitHex: p.outfitHex,
      gear: p.gear ?? null,
      showShadow: true,
    });
    root.add(rig.root);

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
      rig,
      nameSprite,
      nameCanvas,
      nameCtx,
      nameTex,
      lastNameKey: '',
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
        node.rig.applyGear(p.gear ?? null, p.outfitHex);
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
    node.rig.dispose();
    node.nameTex.dispose();
    (node.nameSprite.material as THREE.SpriteMaterial).dispose();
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
      node.rig.bodyGroup.rotation.y = node.renderYaw;

      const p = node.latest;
      const horizSpeed = Math.hypot(p.vx, p.vz);
      const isSprint = p.anim === 'sprint' || horizSpeed > 4.4;
      const moving = horizSpeed > 0.35 || p.anim === 'walk' || isSprint;
      if (moving) node.stridePhase += dt * (isSprint ? 12.5 : 7.8);
      if (p.anim === 'swing') node.swingPhase += dt * 15;
      if (node.hitFlash > 0) node.hitFlash = Math.max(0, node.hitFlash - dt);

      node.rig.setHeldItem(p.heldItem);
      node.rig.applyAnimation({
        anim: p.anim,
        stance: p.stance,
        pitch: node.targetPitch,
        stridePhase: node.stridePhase,
        swingPhase: node.swingPhase,
        timeSec,
        hitFlash: node.hitFlash,
        sleeping: p.sleeping,
        alive: p.alive,
      });
      // Restore yaw onto bodyGroup after applyAnimation resets rotation
      node.rig.bodyGroup.rotation.y = node.renderYaw;

      const dist = Math.hypot(node.renderX - camX, node.renderY + 1.98 - camY, node.renderZ - camZ);
      node.losCheckTimer -= dt;
      if (world && node.losCheckTimer <= 0) {
        node.losCheckTimer = 0.18;
        if (dist > 62) {
          node.losVisible = false;
        } else {
          const dx = node.renderX - camX;
          const dyCam = node.renderY + 1.65 - camY;
          const dz = node.renderZ - camZ;
          const len = Math.hypot(dx, dyCam, dz) || 1;
          const hit = world.raycast(camX, camY, camZ, dx / len, dyCam / len, dz / len, Math.max(0.2, len - 0.5), true);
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
      if (node.latest.alive) out.push({ playerId: node.id, mesh: node.rig.bodyGroup });
    }
    return out;
  }

  dispose(): void {
    this.clear();
    if (this.group.parent) this.group.parent.remove(this.group);
  }
}
