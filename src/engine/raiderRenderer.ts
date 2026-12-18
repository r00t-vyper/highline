/**
 * Articulated Pixel-Textured 3D Renderer for Frontier Raiders
 *
 * - Weathered canvas duster/jacket, crimson bandana mask, tactical rig, and shouldered rifle.
 * - Clean KO topple animation when defeated so players can open their EFT corpse loot menu.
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
}

function makeRaiderTex(base: number, accent: number, isFace = false): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 16;
  c.height = 16;
  const ctx = c.getContext('2d');
  if (ctx) {
    const br = (base >> 16) & 255;
    const bg = (base >> 8) & 255;
    const bb = base & 255;
    const ar = (accent >> 16) & 255;
    const ag = (accent >> 8) & 255;
    const ab = accent & 255;
    for (let y = 0; y < 16; y++) {
      for (let x = 0; x < 16; x++) {
        const n = (((x * 37 + y * 91) ^ (x * y)) & 15) / 15;
        let r = Math.min(255, Math.max(0, br + Math.round((n - 0.5) * 24)));
        let g = Math.min(255, Math.max(0, bg + Math.round((n - 0.5) * 22)));
        let b = Math.min(255, Math.max(0, bb + Math.round((n - 0.5) * 20)));
        if (isFace) {
          if (y < 4) {
            r = 46; g = 38; b = 34; // beanie/hat
          } else if (y >= 9) {
            // Crimson frontier bandana mask
            r = ar + Math.round((n - 0.5) * 20);
            g = ag + Math.round((n - 0.5) * 14);
            b = ab + Math.round((n - 0.5) * 14);
          } else if ((y === 6 || y === 7) && ((x >= 4 && x <= 5) || (x >= 10 && x <= 11))) {
            r = 32; g = 30; b = 28; // narrowed eyes
          }
        } else if (y % 5 === 0) {
          r = Math.round(r * 0.72 + ar * 0.28);
          g = Math.round(g * 0.72 + ag * 0.28);
          b = Math.round(b * 0.72 + ab * 0.28);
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

export class RaiderSceneRenderer {
  private readonly parentGroup = new THREE.Group();
  private readonly nodes = new Map<number, RaiderVisualNode>();
  private readonly unitBox = new THREE.BoxGeometry(1, 1, 1);
  private readonly faceTex = makeRaiderTex(0xc69e7a, 0x8f2c24, true);
  private readonly coatTex = makeRaiderTex(0x4a4339, 0x2c2721, false);
  private readonly pantsTex = makeRaiderTex(0x333840, 0x23262b, false);

  constructor(scene: THREE.Scene) {
    scene.add(this.parentGroup);
  }

  private buildNode(): RaiderVisualNode {
    const root = new THREE.Group();
    const bodyGroup = new THREE.Group();
    root.add(bodyGroup);

    const coatMat = new THREE.MeshStandardMaterial({ map: this.coatTex, roughness: 0.88 });
    const pantsMat = new THREE.MeshStandardMaterial({ map: this.pantsTex, roughness: 0.9 });
    const faceMat = new THREE.MeshStandardMaterial({ map: this.faceTex, roughness: 0.84 });
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xb9916d, roughness: 0.85 });
    const gunMat = new THREE.MeshStandardMaterial({ color: 0x2c3034, roughness: 0.45, metalness: 0.6 });
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x6e4a2d, roughness: 0.82 });

    const hitMeshes: THREE.Mesh[] = [];

    const torso = new THREE.Mesh(this.unitBox, coatMat);
    torso.scale.set(0.42, 0.56, 0.24);
    torso.position.set(0, 1.06, 0);
    torso.castShadow = true;
    bodyGroup.add(torso);
    hitMeshes.push(torso);

    const head = new THREE.Mesh(this.unitBox, [skinMat, skinMat, skinMat, skinMat, faceMat, skinMat]);
    head.scale.set(0.25, 0.27, 0.25);
    head.position.set(0, 1.5, 0);
    head.castShadow = true;
    bodyGroup.add(head);
    hitMeshes.push(head);

    const leftArm = new THREE.Group();
    leftArm.position.set(-0.27, 1.28, 0);
    const lArmM = new THREE.Mesh(this.unitBox, coatMat);
    lArmM.scale.set(0.13, 0.52, 0.13);
    lArmM.position.set(0, -0.22, 0);
    leftArm.add(lArmM);
    bodyGroup.add(leftArm);
    hitMeshes.push(lArmM);

    const rightArm = new THREE.Group();
    rightArm.position.set(0.27, 1.28, 0);
    const rArmM = new THREE.Mesh(this.unitBox, coatMat);
    rArmM.scale.set(0.13, 0.52, 0.13);
    rArmM.position.set(0, -0.22, 0);
    rightArm.add(rArmM);
    // Shouldered rifle attached to right arm
    const barrel = new THREE.Mesh(this.unitBox, gunMat);
    barrel.scale.set(0.055, 0.06, 0.72);
    barrel.position.set(-0.04, -0.36, 0.32);
    rightArm.add(barrel);
    const stock = new THREE.Mesh(this.unitBox, woodMat);
    stock.scale.set(0.06, 0.11, 0.26);
    stock.position.set(-0.04, -0.38, -0.1);
    rightArm.add(stock);
    const flashMat = new THREE.MeshBasicMaterial({ color: 0xffd27a });
    const muzzleFlash = new THREE.Mesh(this.unitBox, flashMat);
    muzzleFlash.scale.set(0.11, 0.11, 0.18);
    muzzleFlash.position.set(-0.04, -0.36, 0.74);
    muzzleFlash.visible = false;
    rightArm.add(muzzleFlash);
    bodyGroup.add(rightArm);
    hitMeshes.push(rArmM);

    const leftLeg = new THREE.Group();
    leftLeg.position.set(-0.11, 0.74, 0);
    const lLegM = new THREE.Mesh(this.unitBox, pantsMat);
    lLegM.scale.set(0.16, 0.74, 0.16);
    lLegM.position.set(0, -0.37, 0);
    leftLeg.add(lLegM);
    bodyGroup.add(leftLeg);
    hitMeshes.push(lLegM);

    const rightLeg = new THREE.Group();
    rightLeg.position.set(0.11, 0.74, 0);
    const rLegM = new THREE.Mesh(this.unitBox, pantsMat);
    rLegM.scale.set(0.16, 0.74, 0.16);
    rLegM.position.set(0, -0.37, 0);
    rightLeg.add(rLegM);
    bodyGroup.add(rightLeg);
    hitMeshes.push(rLegM);

    const pipMat = new THREE.MeshBasicMaterial({ color: 0xe6a23c });
    const alertPip = new THREE.Mesh(this.unitBox, pipMat);
    alertPip.scale.set(0.09, 0.24, 0.09);
    alertPip.position.set(0, 1.92, 0);
    alertPip.visible = false;
    root.add(alertPip);

    this.parentGroup.add(root);
    return { root, bodyGroup, leftArm, rightArm, leftLeg, rightLeg, hitMeshes, alertPip, muzzleFlash };
  }

  sync(raiders: RaiderEntity[]): void {
    const active = new Set<number>();
    for (const r of raiders) {
      active.add(r.id);
      let node = this.nodes.get(r.id);
      if (!node) {
        node = this.buildNode();
        this.nodes.set(r.id, node);
      }
      node.root.position.set(r.x, r.y, r.z);
      node.root.rotation.y = r.yaw;

      const flash = r.hitFlashTimer > 0;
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

      if (!r.alive) {
        const e = 1 - (1 - r.koTimer) * (1 - r.koTimer);
        node.bodyGroup.rotation.x = -e * (Math.PI / 2 - 0.08);
        node.bodyGroup.position.y = e * 0.18;
        node.alertPip.visible = false;
        node.muzzleFlash.visible = false;
        continue;
      }

      const inCover = Boolean((r as RaiderEntity & { inCover?: boolean }).inCover);
      const fireFlash = ((r as RaiderEntity & { muzzleFlashTimer?: number }).muzzleFlashTimer ?? 0) > 0;
      node.muzzleFlash.visible = fireFlash;
      node.bodyGroup.rotation.x = inCover ? 0.22 : 0;
      node.bodyGroup.position.y = inCover ? -0.32 : 0;

      const spd = Math.hypot(r.vx, r.vz);
      const s = Math.sin(r.stridePhase) * Math.min(1, spd / 1.9);
      node.leftLeg.rotation.x = (inCover ? -0.65 : 0) + s * 0.55;
      node.rightLeg.rotation.x = (inCover ? -0.55 : 0) - s * 0.55;

      const aiming = r.state === 'combat' || r.state === 'suspicious';
      const recoilLift = fireFlash ? -0.14 : 0;
      node.rightArm.rotation.x = (aiming ? -1.42 : -0.58) + recoilLift;
      node.rightArm.rotation.y = aiming ? 0.12 : 0;
      node.leftArm.rotation.x = (aiming ? -1.28 : -0.35 + s * 0.25) + recoilLift * 0.7;
      node.leftArm.rotation.z = aiming ? 0.36 : 0;

      node.alertPip.visible = r.detectionMeter > 0.15;
      if (node.alertPip.visible) {
        const pm = node.alertPip.material as THREE.MeshBasicMaterial;
        pm.color.setHex(r.state === 'combat' ? 0xd94436 : 0xe8a838);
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
    this.coatTex.dispose();
    this.pantsTex.dispose();
    this.nodes.clear();
  }
}
