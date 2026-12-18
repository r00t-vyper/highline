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

export class WorldLootRenderer {
  private readonly parentGroup = new THREE.Group();
  private readonly nodes = new Map<number, LootNode>();

  // Shared geometries & gritty PBR materials
  private readonly stockGeo = new THREE.BoxGeometry(0.06, 0.08, 0.34);
  private readonly barrelGeo = new THREE.CylinderGeometry(0.015, 0.017, 0.56, 7);
  private readonly pistolGripGeo = new THREE.BoxGeometry(0.045, 0.11, 0.065);
  private readonly pistolSlideGeo = new THREE.BoxGeometry(0.042, 0.05, 0.22);
  private readonly ammoBoxGeo = new THREE.BoxGeometry(0.28, 0.16, 0.16);
  private readonly medkitGeo = new THREE.BoxGeometry(0.24, 0.11, 0.19);
  private readonly bandageGeo = new THREE.CylinderGeometry(0.065, 0.065, 0.12, 8);
  private readonly rationGeo = new THREE.BoxGeometry(0.20, 0.09, 0.15);
  private readonly scrapGeo = new THREE.BoxGeometry(0.22, 0.06, 0.18);
  private readonly ringGeo = new THREE.RingGeometry(0.24, 0.30, 18);

  private readonly bluedSteel = new THREE.MeshStandardMaterial({ color: 0x25282c, roughness: 0.36, metalness: 0.78 });
  private readonly walnutWood = new THREE.MeshStandardMaterial({ color: 0x5d3d22, roughness: 0.76, metalness: 0.04 });
  private readonly tacticPolymer = new THREE.MeshStandardMaterial({ color: 0x2c302b, roughness: 0.62, metalness: 0.22 });
  private readonly brassMat = new THREE.MeshStandardMaterial({ color: 0xc29a48, roughness: 0.32, metalness: 0.84 });
  private readonly ammoOlive = new THREE.MeshStandardMaterial({ color: 0x465239, roughness: 0.82, metalness: 0.18 });
  private readonly medRed = new THREE.MeshStandardMaterial({ color: 0x8f2822, roughness: 0.78, metalness: 0.05 });
  private readonly clothWhite = new THREE.MeshStandardMaterial({ color: 0xcfc7b8, roughness: 0.9, metalness: 0.02 });
  private readonly rationTan = new THREE.MeshStandardMaterial({ color: 0x8a7352, roughness: 0.86, metalness: 0.04 });
  private readonly ringMat = new THREE.MeshBasicMaterial({
    color: 0xd99b4e,
    transparent: true,
    opacity: 0.48,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  constructor(scene: THREE.Scene) {
    this.barrelGeo.rotateX(Math.PI / 2);
    this.ringGeo.rotateX(-Math.PI / 2);
    scene.add(this.parentGroup);
  }

  private buildNode(item: WorldLootItem): LootNode {
    const root = new THREE.Group();
    const visual = new THREE.Group();
    root.add(visual);

    if (item.kind === 'gun') {
      const isRevolver = item.weaponCode === 'wpn_357_revolver';
      const isTactical = item.weaponCode === 'wpn_300blk_suppressed' || item.weaponCode === 'wpn_ar15_556';
      if (isRevolver) {
        const grip = new THREE.Mesh(this.pistolGripGeo, this.walnutWood);
        grip.position.set(0, 0.05, 0.06);
        grip.rotation.x = 0.25;
        const frame = new THREE.Mesh(this.pistolSlideGeo, this.bluedSteel);
        frame.position.set(0, 0.09, -0.04);
        visual.add(grip, frame);
      } else {
        const stock = new THREE.Mesh(this.stockGeo, isTactical ? this.tacticPolymer : this.walnutWood);
        stock.position.set(0, 0.05, 0.18);
        const barrel = new THREE.Mesh(this.barrelGeo, this.bluedSteel);
        barrel.position.set(0, 0.08, -0.14);
        const accent = new THREE.Mesh(this.pistolSlideGeo, isTactical ? this.bluedSteel : this.brassMat);
        accent.scale.set(1.1, 0.9, 0.85);
        accent.position.set(0, 0.08, 0.02);
        visual.add(stock, barrel, accent);
      }
      // Lay firearm naturally flat on the ground/porch
      visual.rotation.z = Math.PI * 0.42;
      visual.position.y = 0.04;
    } else if (item.kind === 'ammo') {
      const box = new THREE.Mesh(this.ammoBoxGeo, this.ammoOlive);
      box.position.y = 0.08;
      const latch = new THREE.Mesh(this.scrapGeo, this.brassMat);
      latch.scale.set(0.32, 0.5, 0.25);
      latch.position.set(0, 0.16, 0.07);
      visual.add(box, latch);
    } else if (item.kind === 'medkit') {
      const bag = new THREE.Mesh(this.medkitGeo, this.medRed);
      bag.position.y = 0.055;
      const crossH = new THREE.Mesh(this.scrapGeo, this.clothWhite);
      crossH.scale.set(0.45, 0.3, 0.18);
      crossH.position.set(0, 0.115, 0);
      const crossV = new THREE.Mesh(this.scrapGeo, this.clothWhite);
      crossV.scale.set(0.16, 0.3, 0.55);
      crossV.position.set(0, 0.115, 0);
      visual.add(bag, crossH, crossV);
    } else if (item.kind === 'bandage') {
      const roll = new THREE.Mesh(this.bandageGeo, this.clothWhite);
      roll.position.y = 0.06;
      visual.add(roll);
    } else if (item.kind === 'ration') {
      const tin = new THREE.Mesh(this.rationGeo, this.rationTan);
      tin.position.y = 0.045;
      visual.add(tin);
    } else {
      const metal = new THREE.Mesh(this.scrapGeo, this.bluedSteel);
      metal.position.y = 0.03;
      visual.add(metal);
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
    this.pistolGripGeo.dispose();
    this.pistolSlideGeo.dispose();
    this.ammoBoxGeo.dispose();
    this.medkitGeo.dispose();
    this.bandageGeo.dispose();
    this.rationGeo.dispose();
    this.scrapGeo.dispose();
    this.ringGeo.dispose();
    this.bluedSteel.dispose();
    this.walnutWood.dispose();
    this.tacticPolymer.dispose();
    this.brassMat.dispose();
    this.ammoOlive.dispose();
    this.medRed.dispose();
    this.clothWhite.dispose();
    this.rationTan.dispose();
    this.ringMat.dispose();
    this.nodes.clear();
  }
}
