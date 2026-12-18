/**
 * Pixel-Textured Articulated Renderer for Friendly Frontier Townsfolk NPCs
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
}

function makeFriendlyFaceTex(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 16;
  c.height = 16;
  const ctx = c.getContext('2d');
  if (ctx) {
    for (let y = 0; y < 16; y++) {
      for (let x = 0; x < 16; x++) {
        const n = (((x * 41 + y * 83) ^ (x + y)) & 7) / 7;
        let r = 212 + Math.round((n - 0.5) * 16);
        let g = 172 + Math.round((n - 0.5) * 14);
        let b = 138 + Math.round((n - 0.5) * 12);
        if (y < 3) {
          r = 76; g = 56; b = 40; // hair
        } else if ((y === 6 || y === 7) && ((x >= 4 && x <= 5) || (x >= 10 && x <= 11))) {
          r = 38; g = 34; b = 32; // friendly eyes
        } else if (y === 11 && x >= 5 && x <= 10) {
          r = 148; g = 92; b = 82; // calm mouth
        }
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
  return tex;
}

function makeClothTex(hex: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 16;
  c.height = 16;
  const ctx = c.getContext('2d');
  if (ctx) {
    const br = (hex >> 16) & 255;
    const bg = (hex >> 8) & 255;
    const bb = hex & 255;
    for (let y = 0; y < 16; y++) {
      for (let x = 0; x < 16; x++) {
        const plaid = x % 4 === 0 || y % 4 === 0 ? -18 : 6;
        const r = Math.min(255, Math.max(0, br + plaid));
        const g = Math.min(255, Math.max(0, bg + plaid));
        const b = Math.min(255, Math.max(0, bb + plaid));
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
  return tex;
}

export class NpcSceneRenderer {
  private readonly parentGroup = new THREE.Group();
  private readonly nodes = new Map<string, NpcVisualNode>();
  private readonly unitBox = new THREE.BoxGeometry(1, 1, 1);
  private readonly faceTex = makeFriendlyFaceTex();
  private readonly createdTextures: THREE.CanvasTexture[] = [];

  constructor(scene: THREE.Scene) {
    scene.add(this.parentGroup);
  }

  private buildNode(npc: FrontierNpc): NpcVisualNode {
    const root = new THREE.Group();
    const shirtTex = makeClothTex(npc.shirtHex);
    const pantsTex = makeClothTex(npc.pantsHex);
    this.createdTextures.push(shirtTex, pantsTex);

    const shirtMat = new THREE.MeshStandardMaterial({ map: shirtTex, roughness: 0.88 });
    const pantsMat = new THREE.MeshStandardMaterial({ map: pantsTex, roughness: 0.9 });
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xd1a986, roughness: 0.84 });
    const faceMat = new THREE.MeshStandardMaterial({ map: this.faceTex, roughness: 0.82 });
    const gunMetalMat = new THREE.MeshStandardMaterial({ color: 0x2a2f35, roughness: 0.44, metalness: 0.65 });
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x70492b, roughness: 0.8 });

    const torso = new THREE.Mesh(this.unitBox, shirtMat);
    torso.scale.set(0.42, 0.56, 0.24);
    torso.position.set(0, 1.06, 0);
    torso.castShadow = true;
    root.add(torso);

    const head = new THREE.Mesh(this.unitBox, [skinMat, skinMat, skinMat, skinMat, faceMat, skinMat]);
    head.scale.set(0.25, 0.27, 0.25);
    head.position.set(0, 1.5, 0);
    head.castShadow = true;
    root.add(head);

    if (npc.hatHex) {
      const hatMat = new THREE.MeshStandardMaterial({ color: npc.hatHex, roughness: 0.86 });
      const brim = new THREE.Mesh(this.unitBox, hatMat);
      brim.scale.set(0.42, 0.04, 0.42);
      brim.position.set(0, 1.64, 0);
      root.add(brim);
      const crown = new THREE.Mesh(this.unitBox, hatMat);
      crown.scale.set(0.26, 0.14, 0.26);
      crown.position.set(0, 1.72, 0);
      root.add(crown);
    }

    const leftArm = new THREE.Group();
    leftArm.position.set(-0.27, 1.28, 0);
    const lArmM = new THREE.Mesh(this.unitBox, shirtMat);
    lArmM.scale.set(0.13, 0.5, 0.13);
    lArmM.position.set(0, -0.22, 0);
    leftArm.add(lArmM);
    root.add(leftArm);

    const rightArm = new THREE.Group();
    rightArm.position.set(0.27, 1.28, 0);
    const rArmM = new THREE.Mesh(this.unitBox, shirtMat);
    rArmM.scale.set(0.13, 0.5, 0.13);
    rArmM.position.set(0, -0.22, 0);
    rightArm.add(rArmM);

    // Every frontier townsfolk carries a lever/carbine defense weapon
    const barrel = new THREE.Mesh(this.unitBox, gunMetalMat);
    barrel.scale.set(0.05, 0.055, 0.68);
    barrel.position.set(-0.04, -0.35, 0.28);
    rightArm.add(barrel);
    const stock = new THREE.Mesh(this.unitBox, woodMat);
    stock.scale.set(0.055, 0.1, 0.24);
    stock.position.set(-0.04, -0.37, -0.1);
    rightArm.add(stock);
    const muzzleFlash = new THREE.Mesh(
      this.unitBox,
      new THREE.MeshBasicMaterial({ color: 0xffd57e }),
    );
    muzzleFlash.scale.set(0.1, 0.1, 0.16);
    muzzleFlash.position.set(-0.04, -0.35, 0.68);
    muzzleFlash.visible = false;
    rightArm.add(muzzleFlash);
    root.add(rightArm);

    const leftLeg = new THREE.Group();
    leftLeg.position.set(-0.11, 0.74, 0);
    const lLegM = new THREE.Mesh(this.unitBox, pantsMat);
    lLegM.scale.set(0.16, 0.74, 0.16);
    lLegM.position.set(0, -0.37, 0);
    leftLeg.add(lLegM);
    root.add(leftLeg);

    const rightLeg = new THREE.Group();
    rightLeg.position.set(0.11, 0.74, 0);
    const rLegM = new THREE.Mesh(this.unitBox, pantsMat);
    rLegM.scale.set(0.16, 0.74, 0.16);
    rLegM.position.set(0, -0.37, 0);
    rightLeg.add(rLegM);
    root.add(rightLeg);

    const pipMat = new THREE.MeshBasicMaterial({ color: 0xe6be5a });
    const questPip = new THREE.Mesh(this.unitBox, pipMat);
    questPip.scale.set(0.1, 0.22, 0.1);
    questPip.position.set(0, 2.04, 0);
    questPip.visible = false;
    root.add(questPip);

    this.parentGroup.add(root);
    return { root, head, leftArm, rightArm, leftLeg, rightLeg, muzzleFlash, questPip };
  }

  sync(npcs: FrontierNpc[], quests: FrontierQuest[], playerX: number, playerZ: number, timeSec: number): void {
    const active = new Set<string>();
    for (const npc of npcs) {
      active.add(npc.id);
      let node = this.nodes.get(npc.id);
      if (!node) {
        node = this.buildNode(npc);
        this.nodes.set(npc.id, node);
      }
      node.root.position.set(npc.x, npc.y, npc.z);
      const ext = npc as FrontierNpc & {
        isAiming?: boolean;
        muzzleFlashTimer?: number;
        stridePhase?: number;
        moveSpeed?: number;
      };
      const dist = Math.hypot(playerX - npc.x, playerZ - npc.z);
      if (!ext.isAiming && dist < 8.5) {
        const lookYaw = Math.atan2(playerX - npc.x, playerZ - npc.z);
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
        node.questPip.position.y = 2.02 + Math.sin(timeSec * 3.0) * 0.06;
        node.questPip.rotation.y = timeSec * 1.4;
      }
    }

    for (const [id, node] of this.nodes.entries()) {
      if (!active.has(id)) {
        this.parentGroup.remove(node.root);
        this.nodes.delete(id);
      }
    }
  }

  dispose(): void {
    this.unitBox.dispose();
    this.faceTex.dispose();
    for (const t of this.createdTextures) t.dispose();
    this.createdTextures.length = 0;
    this.nodes.clear();
  }
}
