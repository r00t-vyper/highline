/**
 * Lightweight 3D Ground Loot & Dropped Firearm Renderer
 *
 * - Shares geometries & materials across all world pickups for minimal draw calls
 * - Renders recognizable 3D rifles, lever carbines, shotguns, revolvers, olive ammo cans,
 *   red trauma IFAKs, rations, and scrap resting naturally on floors/porches/ground
 * - Adds a subtle warm glint beacon ring only for nearby items (< 14m) so loot is easy to spot
 *   in dark gritty interiors without breaking immersion!
 */

import * as THREE from 'three';
import { WorldLootItem } from '../sim/worldLoot';

interface LootNode {
  root: THREE.Group;
  ring: THREE.Mesh;
  baseY: number;
}

function makePixelLootTex(draw: (ctx: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 16;
  c.height = 16;
  const ctx = c.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  draw(ctx);
  const tex = new THREE.CanvasTexture(c);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestMipmapLinearFilter;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export class WorldLootRenderer {
  private readonly parentGroup = new THREE.Group();
  private readonly nodes = new Map<number, LootNode>();

  // Shared geometries & crisp pixel-art gritty PBR materials
  private readonly stockGeo = new THREE.BoxGeometry(0.06, 0.08, 0.34);
  private readonly barrelGeo = new THREE.CylinderGeometry(0.015, 0.017, 0.56, 7);
  private readonly scopeGeo = new THREE.CylinderGeometry(0.018, 0.018, 0.2, 6);
  private readonly magGeo = new THREE.BoxGeometry(0.03, 0.10, 0.055);
  private readonly pistolGripGeo = new THREE.BoxGeometry(0.045, 0.11, 0.065);
  private readonly pistolSlideGeo = new THREE.BoxGeometry(0.042, 0.05, 0.22);
  private readonly ammoBoxGeo = new THREE.BoxGeometry(0.28, 0.15, 0.16);
  private readonly ammoLidGeo = new THREE.BoxGeometry(0.295, 0.032, 0.175);
  private readonly handleGeo = new THREE.BoxGeometry(0.11, 0.018, 0.022);
  private readonly medkitGeo = new THREE.BoxGeometry(0.25, 0.11, 0.20);
  private readonly medStrapGeo = new THREE.BoxGeometry(0.036, 0.116, 0.206);
  private readonly bandageGeo = new THREE.CylinderGeometry(0.062, 0.062, 0.125, 10);
  private readonly bandageCoreGeo = new THREE.CylinderGeometry(0.026, 0.026, 0.132, 8);
  private readonly canGeo = new THREE.CylinderGeometry(0.058, 0.058, 0.12, 10);
  private readonly canRimGeo = new THREE.CylinderGeometry(0.063, 0.063, 0.016, 10);
  private readonly rationPackGeo = new THREE.BoxGeometry(0.21, 0.065, 0.16);
  private readonly scrapGeo = new THREE.BoxGeometry(0.22, 0.035, 0.15);
  private readonly boltGeo = new THREE.CylinderGeometry(0.018, 0.018, 0.05, 6);
  private readonly ringGeo = new THREE.RingGeometry(0.24, 0.30, 18);

  private readonly textures: THREE.CanvasTexture[] = [];
  private readonly bluedSteel: THREE.MeshStandardMaterial;
  private readonly tinSteel: THREE.MeshStandardMaterial;
  private readonly walnutWood: THREE.MeshStandardMaterial;
  private readonly tacticPolymer: THREE.MeshStandardMaterial;
  private readonly brassMat: THREE.MeshStandardMaterial;
  private readonly ammoOlive: THREE.MeshStandardMaterial;
  private readonly medRed: THREE.MeshStandardMaterial;
  private readonly clothWhite: THREE.MeshStandardMaterial;
  private readonly rationLabel: THREE.MeshStandardMaterial;
  private readonly rationTan: THREE.MeshStandardMaterial;
  private readonly rustSteel: THREE.MeshStandardMaterial;
  private readonly ringMat = new THREE.MeshBasicMaterial({
    color: 0xd99b4e,
    transparent: true,
    opacity: 0.42,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  constructor(scene: THREE.Scene) {
    this.barrelGeo.rotateX(Math.PI / 2);
    this.scopeGeo.rotateX(Math.PI / 2);
    this.ringGeo.rotateX(-Math.PI / 2);

    const ammoTex = makePixelLootTex((ctx) => {
      ctx.fillStyle = '#435036';
      ctx.fillRect(0, 0, 16, 16);
      ctx.fillStyle = '#36412b';
      ctx.fillRect(0, 0, 16, 2);
      ctx.fillRect(0, 14, 16, 2);
      ctx.fillStyle = '#c8ad55';
      ctx.fillRect(3, 6, 10, 1);
      ctx.fillRect(4, 8, 8, 2);
      ctx.fillRect(5, 11, 6, 1);
    });
    const medTex = makePixelLootTex((ctx) => {
      ctx.fillStyle = '#8b2722';
      ctx.fillRect(0, 0, 16, 16);
      ctx.fillStyle = '#6f1d19';
      ctx.fillRect(0, 0, 16, 2);
      ctx.fillRect(0, 14, 16, 2);
      ctx.fillStyle = '#e6ded0';
      ctx.fillRect(6, 3, 4, 10);
      ctx.fillRect(3, 6, 10, 4);
    });
    const labelTex = makePixelLootTex((ctx) => {
      ctx.fillStyle = '#7e6547';
      ctx.fillRect(0, 0, 16, 16);
      ctx.fillStyle = '#9a3a2c';
      ctx.fillRect(0, 3, 16, 4);
      ctx.fillStyle = '#d4c39b';
      ctx.fillRect(0, 7, 16, 5);
      ctx.fillStyle = '#433524';
      ctx.fillRect(2, 9, 12, 1);
      ctx.fillRect(4, 11, 8, 1);
    });
    const scrapTex = makePixelLootTex((ctx) => {
      ctx.fillStyle = '#4a4e54';
      ctx.fillRect(0, 0, 16, 16);
      ctx.fillStyle = '#6a442d';
      ctx.fillRect(2, 2, 4, 5);
      ctx.fillRect(10, 9, 5, 4);
      ctx.fillStyle = '#2d3136';
      ctx.fillRect(0, 7, 16, 1);
      ctx.fillRect(7, 0, 1, 16);
    });
    const gauzeTex = makePixelLootTex((ctx) => {
      ctx.fillStyle = '#d6cfc2';
      ctx.fillRect(0, 0, 16, 16);
      ctx.fillStyle = '#c1b9ab';
      for (let y = 0; y < 16; y += 3) ctx.fillRect(0, y, 16, 1);
      ctx.fillStyle = '#9f2a24';
      ctx.fillRect(0, 6, 16, 2);
    });
    const woodTex = makePixelLootTex((ctx) => {
      ctx.fillStyle = '#5c3c22';
      ctx.fillRect(0, 0, 16, 16);
      ctx.fillStyle = '#492e19';
      for (let y = 1; y < 16; y += 3) ctx.fillRect(0, y, 16, 1);
      ctx.fillStyle = '#6f4b2c';
      ctx.fillRect(0, 5, 16, 1);
      ctx.fillRect(0, 11, 16, 1);
    });
    this.textures.push(ammoTex, medTex, labelTex, scrapTex, gauzeTex, woodTex);

    this.bluedSteel = new THREE.MeshStandardMaterial({ color: 0x25282c, roughness: 0.36, metalness: 0.78 });
    this.tinSteel = new THREE.MeshStandardMaterial({ color: 0x9aa0a6, roughness: 0.34, metalness: 0.82 });
    this.walnutWood = new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.78, metalness: 0.04 });
    this.tacticPolymer = new THREE.MeshStandardMaterial({ color: 0x2c302b, roughness: 0.62, metalness: 0.22 });
    this.brassMat = new THREE.MeshStandardMaterial({ color: 0xc29a48, roughness: 0.32, metalness: 0.84 });
    this.ammoOlive = new THREE.MeshStandardMaterial({ map: ammoTex, roughness: 0.82, metalness: 0.2 });
    this.medRed = new THREE.MeshStandardMaterial({ map: medTex, roughness: 0.72, metalness: 0.08 });
    this.clothWhite = new THREE.MeshStandardMaterial({ map: gauzeTex, roughness: 0.9, metalness: 0.02 });
    this.rationLabel = new THREE.MeshStandardMaterial({ map: labelTex, roughness: 0.78, metalness: 0.08 });
    this.rationTan = new THREE.MeshStandardMaterial({ color: 0x7c674a, roughness: 0.86, metalness: 0.04 });
    this.rustSteel = new THREE.MeshStandardMaterial({ map: scrapTex, roughness: 0.72, metalness: 0.56 });

    scene.add(this.parentGroup);
  }

  private buildNode(item: WorldLootItem): LootNode {
    const root = new THREE.Group();
    const visual = new THREE.Group();
    root.add(visual);

    if (item.kind === 'gun') {
      const isRevolver = item.weaponCode === 'wpn_357_revolver';
      const isTactical = item.weaponCode === 'wpn_300blk_suppressed' || item.weaponCode === 'wpn_ar15_556';
      const isScoped = item.weaponCode === 'wpn_308_bolt' || item.weaponCode === 'wpn_300blk_suppressed';
      if (isRevolver) {
        const grip = new THREE.Mesh(this.pistolGripGeo, this.walnutWood);
        grip.position.set(0, 0.05, 0.06);
        grip.rotation.x = 0.25;
        const frame = new THREE.Mesh(this.pistolSlideGeo, this.bluedSteel);
        frame.position.set(0, 0.09, -0.04);
        const cyl = new THREE.Mesh(this.boltGeo, this.brassMat);
        cyl.rotation.x = Math.PI / 2;
        cyl.scale.set(1.5, 1.2, 1.5);
        cyl.position.set(0, 0.09, -0.01);
        visual.add(grip, frame, cyl);
      } else {
        const stock = new THREE.Mesh(this.stockGeo, isTactical ? this.tacticPolymer : this.walnutWood);
        stock.position.set(0, 0.05, 0.18);
        const barrel = new THREE.Mesh(this.barrelGeo, this.bluedSteel);
        barrel.position.set(0, 0.08, -0.14);
        const receiver = new THREE.Mesh(this.pistolSlideGeo, isTactical ? this.bluedSteel : this.brassMat);
        receiver.scale.set(1.15, 0.95, 0.9);
        receiver.position.set(0, 0.08, 0.02);
        visual.add(stock, barrel, receiver);
        if (isTactical) {
          const mag = new THREE.Mesh(this.magGeo, this.tacticPolymer);
          mag.position.set(0, 0.02, -0.02);
          mag.rotation.x = 0.18;
          visual.add(mag);
        }
        if (isScoped) {
          const scope = new THREE.Mesh(this.scopeGeo, this.bluedSteel);
          scope.position.set(0, 0.125, -0.02);
          visual.add(scope);
        }
      }
      // Lay firearm naturally flat on the ground/porch
      visual.rotation.z = Math.PI * 0.42;
      visual.position.y = 0.04;
    } else if (item.kind === 'ammo') {
      const box = new THREE.Mesh(this.ammoBoxGeo, this.ammoOlive);
      box.position.y = 0.075;
      const lid = new THREE.Mesh(this.ammoLidGeo, this.ammoOlive);
      lid.position.y = 0.15;
      const latch = new THREE.Mesh(this.boltGeo, this.brassMat);
      latch.scale.set(1.4, 0.9, 0.6);
      latch.position.set(0, 0.14, 0.085);
      const handle = new THREE.Mesh(this.handleGeo, this.bluedSteel);
      handle.position.set(0, 0.175, 0);
      visual.add(box, lid, latch, handle);
    } else if (item.kind === 'medkit') {
      const bag = new THREE.Mesh(this.medkitGeo, this.medRed);
      bag.position.y = 0.055;
      const strapL = new THREE.Mesh(this.medStrapGeo, this.tacticPolymer);
      strapL.position.set(-0.075, 0.056, 0);
      const strapR = new THREE.Mesh(this.medStrapGeo, this.tacticPolymer);
      strapR.position.set(0.075, 0.056, 0);
      const handle = new THREE.Mesh(this.handleGeo, this.tacticPolymer);
      handle.position.set(0, 0.12, 0);
      visual.add(bag, strapL, strapR, handle);
    } else if (item.kind === 'bandage') {
      const roll = new THREE.Mesh(this.bandageGeo, this.clothWhite);
      roll.position.set(0, 0.062, 0);
      const core = new THREE.Mesh(this.bandageCoreGeo, this.rationTan);
      core.position.set(0, 0.062, 0);
      const sideRoll = new THREE.Mesh(this.bandageGeo, this.clothWhite);
      sideRoll.rotation.z = Math.PI / 2;
      sideRoll.scale.set(0.76, 0.76, 0.76);
      sideRoll.position.set(0.095, 0.048, 0.03);
      visual.add(roll, core, sideRoll);
    } else if (item.kind === 'ration') {
      // Paired canned ration tin + field meal pouch
      const can = new THREE.Mesh(this.canGeo, this.rationLabel);
      can.position.set(-0.05, 0.06, 0.02);
      const rimTop = new THREE.Mesh(this.canRimGeo, this.tinSteel);
      rimTop.position.set(-0.05, 0.118, 0.02);
      const rimBot = new THREE.Mesh(this.canRimGeo, this.tinSteel);
      rimBot.position.set(-0.05, 0.008, 0.02);
      const pack = new THREE.Mesh(this.rationPackGeo, this.rationTan);
      pack.scale.set(0.66, 0.9, 0.8);
      pack.position.set(0.075, 0.03, -0.02);
      pack.rotation.y = 0.32;
      visual.add(can, rimTop, rimBot, pack);
    } else {
      // Layered rusted steel plate + pipe/bolt cluster
      const p1 = new THREE.Mesh(this.scrapGeo, this.rustSteel);
      p1.position.set(0, 0.018, 0);
      p1.rotation.y = 0.18;
      const p2 = new THREE.Mesh(this.scrapGeo, this.bluedSteel);
      p2.scale.set(0.72, 1.0, 0.65);
      p2.position.set(0.04, 0.045, -0.03);
      p2.rotation.set(0.06, -0.5, 0.08);
      const bolt1 = new THREE.Mesh(this.boltGeo, this.brassMat);
      bolt1.position.set(-0.06, 0.045, 0.04);
      bolt1.rotation.z = Math.PI * 0.48;
      const bolt2 = new THREE.Mesh(this.boltGeo, this.tinSteel);
      bolt2.position.set(0.06, 0.045, 0.05);
      visual.add(p1, p2, bolt1, bolt2);
    }

    const ring = new THREE.Mesh(this.ringGeo, this.ringMat);
    ring.position.y = 0.02;
    root.add(ring);

    root.position.set(item.x, item.y, item.z);
    root.rotation.y = item.yaw;
    this.parentGroup.add(root);

    return { root, ring, baseY: item.y };
  }

  sync(items: WorldLootItem[], playerX: number, playerZ: number, timeSec: number): void {
    const activeIds = new Set<number>();
    const pulse = 0.92 + Math.sin(timeSec * 3.0) * 0.12;

    for (const item of items) {
      if (item.pickedUp) continue;
      activeIds.add(item.id);
      let node = this.nodes.get(item.id);
      if (!node) {
        node = this.buildNode(item);
        this.nodes.set(item.id, node);
      }
      const distSq = (item.x - playerX) * (item.x - playerX) + (item.z - playerZ) * (item.z - playerZ);
      node.root.visible = distSq < 68 * 68;
      if (node.root.visible) {
        node.ring.visible = distSq < 15 * 15;
        if (node.ring.visible) {
          node.ring.scale.setScalar(pulse);
        }
      }
    }

    for (const [id, node] of this.nodes.entries()) {
      if (!activeIds.has(id)) {
        this.parentGroup.remove(node.root);
        this.nodes.delete(id);
      }
    }
  }

  dispose(): void {
    this.stockGeo.dispose();
    this.barrelGeo.dispose();
    this.scopeGeo.dispose();
    this.magGeo.dispose();
    this.pistolGripGeo.dispose();
    this.pistolSlideGeo.dispose();
    this.ammoBoxGeo.dispose();
    this.ammoLidGeo.dispose();
    this.handleGeo.dispose();
    this.medkitGeo.dispose();
    this.medStrapGeo.dispose();
    this.bandageGeo.dispose();
    this.bandageCoreGeo.dispose();
    this.canGeo.dispose();
    this.canRimGeo.dispose();
    this.rationPackGeo.dispose();
    this.scrapGeo.dispose();
    this.boltGeo.dispose();
    this.ringGeo.dispose();
    for (const t of this.textures) t.dispose();
    this.bluedSteel.dispose();
    this.tinSteel.dispose();
    this.walnutWood.dispose();
    this.tacticPolymer.dispose();
    this.brassMat.dispose();
    this.ammoOlive.dispose();
    this.medRed.dispose();
    this.clothWhite.dispose();
    this.rationLabel.dispose();
    this.rationTan.dispose();
    this.rustSteel.dispose();
    this.ringMat.dispose();
    this.nodes.clear();
  }
}
