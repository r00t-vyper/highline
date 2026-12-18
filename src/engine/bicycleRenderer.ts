/**
 * 3D Blocky Mountain Bicycle Scene Renderer
 *
 * Renders textured diamond-frame bicycles with rotating blocky knobby tires,
 * handlebars, seat, pedals, and dynamic cornering tilt roll.
 */

import * as THREE from 'three';
import { BicycleEntity } from '../sim/bicycles';

export class BicycleSceneRenderer {
  readonly group = new THREE.Group();
  private readonly bikeMeshes = new Map<number, {
    root: THREE.Group;
    frontWheel: THREE.Group;
    rearWheel: THREE.Group;
    pedalAssembly: THREE.Group;
    handlebarAssembly: THREE.Group;
  }>();

  private readonly frameMat = new THREE.MeshStandardMaterial({
    color: 0x9b322a, // Frontier red enamel
    roughness: 0.42,
    metalness: 0.35,
  });
  private readonly tireMat = new THREE.MeshStandardMaterial({
    color: 0x222426,
    roughness: 0.88,
  });
  private readonly spokeMat = new THREE.MeshStandardMaterial({
    color: 0xb5bac0,
    roughness: 0.3,
    metalness: 0.8,
  });
  private readonly seatMat = new THREE.MeshStandardMaterial({
    color: 0x1a1a1a,
    roughness: 0.75,
  });
  private readonly metalMat = new THREE.MeshStandardMaterial({
    color: 0xd8dde2,
    roughness: 0.32,
    metalness: 0.75,
  });

  constructor(scene: THREE.Scene) {
    scene.add(this.group);
  }

  private buildWheel(): THREE.Group {
    const wheel = new THREE.Group();
    // Blocky polygonal rim + knobby tire
    const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.065, 12), this.tireMat);
    tire.rotation.z = Math.PI / 2;
    tire.castShadow = true;
    wheel.add(tire);

    // Hub
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.08, 8), this.metalMat);
    hub.rotation.z = Math.PI / 2;
    wheel.add(hub);

    // Blocky spokes (crossbars)
    for (let i = 0; i < 4; i++) {
      const sp = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.58, 0.012), this.spokeMat);
      sp.rotation.x = (i * Math.PI) / 4;
      wheel.add(sp);
    }
    return wheel;
  }

  private createBikeMesh(): {
    root: THREE.Group;
    frontWheel: THREE.Group;
    rearWheel: THREE.Group;
    pedalAssembly: THREE.Group;
    handlebarAssembly: THREE.Group;
  } {
    const root = new THREE.Group();

    // Diamond Frame Tubes
    const topTube = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 0.58), this.frameMat);
    topTube.position.set(0, 0.65, 0.04);
    topTube.rotation.x = 0.08;
    root.add(topTube);

    const downTube = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 0.64), this.frameMat);
    downTube.position.set(0, 0.48, 0.06);
    downTube.rotation.x = -0.68;
    root.add(downTube);

    const seatTube = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 0.52), this.frameMat);
    seatTube.position.set(0, 0.52, -0.22);
    seatTube.rotation.x = 0.32;
    root.add(seatTube);

    const chainStays = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.03, 0.45), this.frameMat);
    chainStays.position.set(0, 0.32, -0.42);
    root.add(chainStays);

    // Saddle / Seat
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.05, 0.22), this.seatMat);
    seat.position.set(0, 0.78, -0.26);
    seat.castShadow = true;
    root.add(seat);

    // Wheels
    const rearWheel = this.buildWheel();
    rearWheel.position.set(0, 0.32, -0.62);
    root.add(rearWheel);

    const frontFork = new THREE.Group();
    frontFork.position.set(0, 0.32, 0.58);
    const frontWheel = this.buildWheel();
    frontFork.add(frontWheel);

    const forkBlades = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.48, 0.03), this.metalMat);
    forkBlades.position.set(0, 0.22, 0);
    frontFork.add(forkBlades);
    root.add(frontFork);

    // Handlebars
    const handlebarAssembly = new THREE.Group();
    handlebarAssembly.position.set(0, 0.88, 0.42);

    const stem = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.16, 0.03), this.metalMat);
    stem.position.set(0, -0.06, 0);
    handlebarAssembly.add(stem);

    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.03, 0.03), this.metalMat);
    handlebarAssembly.add(bar);

    const leftGrip = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.04, 0.04), this.seatMat);
    leftGrip.position.set(-0.24, 0, 0);
    const rightGrip = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.04, 0.04), this.seatMat);
    rightGrip.position.set(0.24, 0, 0);
    handlebarAssembly.add(leftGrip, rightGrip);
    root.add(handlebarAssembly);

    // Pedals & Crank
    const pedalAssembly = new THREE.Group();
    pedalAssembly.position.set(0, 0.32, -0.12);
    const crank = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.18, 0.03), this.metalMat);
    const leftPedal = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.02, 0.07), this.seatMat);
    leftPedal.position.set(-0.11, 0.08, 0);
    const rightPedal = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.02, 0.07), this.seatMat);
    rightPedal.position.set(0.11, -0.08, 0);
    pedalAssembly.add(crank, leftPedal, rightPedal);
    root.add(pedalAssembly);

    return { root, frontWheel, rearWheel, pedalAssembly, handlebarAssembly };
  }

  sync(bicycles: BicycleEntity[]): void {
    const activeIds = new Set<number>();
    for (const b of bicycles) {
      activeIds.add(b.id);
      let meshData = this.bikeMeshes.get(b.id);
      if (!meshData) {
        meshData = this.createBikeMesh();
        this.group.add(meshData.root);
        this.bikeMeshes.set(b.id, meshData);
      }

      meshData.root.position.set(b.x, b.y, b.z);
      meshData.root.rotation.set(0, b.yaw, b.leanRoll, 'YXZ');

      // Rotate wheels with spokePhase
      meshData.frontWheel.rotation.x = b.spokePhase;
      meshData.rearWheel.rotation.x = b.spokePhase;

      // Rotate pedals with pedalPhase
      meshData.pedalAssembly.rotation.x = b.pedalPhase;
    }

    // Cleanup despawned bikes
    for (const [id, m] of this.bikeMeshes.entries()) {
      if (!activeIds.has(id)) {
        this.group.remove(m.root);
        this.bikeMeshes.delete(id);
      }
    }
  }

  dispose(): void {
    for (const m of this.bikeMeshes.values()) {
      this.group.remove(m.root);
    }
    this.bikeMeshes.clear();
    this.group.parent?.remove(this.group);
  }
}
