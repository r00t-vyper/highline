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
    seat: THREE.Mesh;
    ownedGeos: THREE.BufferGeometry[];
  }>();
  private readonly activeIds = new Set<number>();

  private readonly frameMat: THREE.MeshStandardMaterial;
  private readonly tireMat: THREE.MeshStandardMaterial;
  private readonly spokeMat: THREE.MeshStandardMaterial;
  private readonly seatMat: THREE.MeshStandardMaterial;
  private readonly metalMat: THREE.MeshStandardMaterial;

  constructor(scene: THREE.Scene) {
    this.frameMat = new THREE.MeshStandardMaterial({
      map: this.makePixelTex(16, [132, 46, 38], 14, 101),
      roughness: 0.48,
      metalness: 0.32,
    });
    this.tireMat = new THREE.MeshStandardMaterial({
      map: this.makePixelTex(16, [34, 36, 38], 10, 202),
      roughness: 0.9,
    });
    this.spokeMat = new THREE.MeshStandardMaterial({
      map: this.makePixelTex(16, [170, 176, 182], 12, 303),
      roughness: 0.36,
      metalness: 0.72,
    });
    this.seatMat = new THREE.MeshStandardMaterial({
      map: this.makePixelTex(16, [30, 28, 28], 10, 404),
      roughness: 0.82,
    });
    this.metalMat = new THREE.MeshStandardMaterial({
      map: this.makePixelTex(16, [196, 200, 204], 14, 505),
      roughness: 0.38,
      metalness: 0.68,
    });
    scene.add(this.group);
  }

  private makePixelTex(
    size: number,
    baseRgb: [number, number, number],
    variance: number,
    seed: number,
  ): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;
    let s = seed | 0;
    const rnd = () => {
      s = (Math.imul(s, 1664525) + 1013904223) | 0;
      return ((s >>> 0) % 1000) / 1000;
    };
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const d = Math.round((rnd() - 0.5) * variance * 2);
        const r = Math.max(0, Math.min(255, baseRgb[0] + d));
        const g = Math.max(0, Math.min(255, baseRgb[1] + d));
        const b = Math.max(0, Math.min(255, baseRgb[2] + d));
        ctx.fillStyle = `rgb(${r},${g},${b})`;
        ctx.fillRect(x, y, 1, 1);
      }
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestMipmapLinearFilter;
    return tex;
  }

  private makeBox(
    w: number,
    h: number,
    d: number,
    mat: THREE.Material,
    castShadow = false,
    geoOut?: THREE.BufferGeometry[],
  ): THREE.Mesh {
    const geo = new THREE.BoxGeometry(w, h, d);
    const uv = geo.attributes.uv as THREE.BufferAttribute;
    // Match 32 texels/m (0.5m per 16px tile) so pixels never stretch or shrink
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
    if (geoOut) geoOut.push(geo);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = castShadow;
    mesh.receiveShadow = true;
    return mesh;
  }

  private buildWheel(geoOut: THREE.BufferGeometry[]): THREE.Group {
    const wheel = new THREE.Group();
    // Blocky 8-sided voxel-style knobby tire ring (no overly smooth round wheel)
    const tireGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.065, 8);
    geoOut.push(tireGeo);
    const tire = new THREE.Mesh(tireGeo, this.tireMat);
    tire.rotation.z = Math.PI / 2;
    tire.castShadow = false;
    wheel.add(tire);

    const hub = this.makeBox(0.085, 0.065, 0.065, this.metalMat, false, geoOut);
    wheel.add(hub);

    // Blocky spokes (crossbars)
    for (let i = 0; i < 4; i++) {
      const sp = this.makeBox(0.016, 0.58, 0.016, this.spokeMat, false, geoOut);
      sp.rotation.x = (i * Math.PI) / 4;
      wheel.add(sp);
    }
    return wheel;
  }

  /** Welds a rectangular pixel-scaled frame tube cleanly between exact 3D joints a and b */
  private connectTube(
    a: THREE.Vector3,
    b: THREE.Vector3,
    thick: number,
    mat: THREE.Material,
    castShadow = false,
    geoOut?: THREE.BufferGeometry[],
  ): THREE.Mesh {
    const dir = new THREE.Vector3().subVectors(b, a);
    const len = dir.length();
    const mesh = this.makeBox(thick, len + thick * 0.35, thick, mat, castShadow, geoOut);
    mesh.position.addVectors(a, b).multiplyScalar(0.5);
    if (len > 1e-5) {
      mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    }
    return mesh;
  }

  private createBikeMesh(): {
    root: THREE.Group;
    frontWheel: THREE.Group;
    rearWheel: THREE.Group;
    pedalAssembly: THREE.Group;
    handlebarAssembly: THREE.Group;
    seat: THREE.Mesh;
    ownedGeos: THREE.BufferGeometry[];
  } {
    const root = new THREE.Group();
    const ownedGeos: THREE.BufferGeometry[] = [];

    // Shared exact 3D structural joint coordinates (all tubes weld cleanly with ZERO gaps!)
    const rearAxle = new THREE.Vector3(0, 0.32, -0.58);
    const rearAxleL = new THREE.Vector3(-0.055, 0.32, -0.58);
    const rearAxleR = new THREE.Vector3(0.055, 0.32, -0.58);
    const bb = new THREE.Vector3(0, 0.32, -0.10);
    const bbL = new THREE.Vector3(-0.048, 0.32, -0.10);
    const bbR = new THREE.Vector3(0.048, 0.32, -0.10);
    const seatCluster = new THREE.Vector3(0, 0.68, -0.24);
    const seatClusterL = new THREE.Vector3(-0.036, 0.66, -0.24);
    const seatClusterR = new THREE.Vector3(0.036, 0.66, -0.24);
    const seatTop = new THREE.Vector3(0, 0.80, -0.28);
    const headTop = new THREE.Vector3(0, 0.72, 0.38);
    const headBottom = new THREE.Vector3(0, 0.56, 0.43);
    const forkCrownL = new THREE.Vector3(-0.055, 0.56, 0.43);
    const forkCrownR = new THREE.Vector3(0.055, 0.56, 0.43);
    const frontAxle = new THREE.Vector3(0, 0.32, 0.54);
    const frontAxleL = new THREE.Vector3(-0.055, 0.32, 0.54);
    const frontAxleR = new THREE.Vector3(0.055, 0.32, 0.54);
    const stemTop = new THREE.Vector3(0, 0.87, 0.34);

    // Welded Diamond Main Triangle + Head Tube + Seat Post
    root.add(this.connectTube(seatCluster, headTop, 0.042, this.frameMat, true, ownedGeos)); // Top tube
    root.add(this.connectTube(bb, headBottom, 0.044, this.frameMat, true, ownedGeos)); // Down tube
    root.add(this.connectTube(bb, seatCluster, 0.042, this.frameMat, true, ownedGeos)); // Seat tube
    root.add(this.connectTube(headBottom, headTop, 0.048, this.frameMat, false, ownedGeos)); // Head tube
    root.add(this.connectTube(seatCluster, seatTop, 0.03, this.metalMat, false, ownedGeos)); // Seat post

    // Bottom bracket shell & rear triangle (dual chainstays + dual seatstays!)
    const bbShell = this.makeBox(0.11, 0.06, 0.06, this.metalMat, false, ownedGeos);
    bbShell.position.copy(bb);
    root.add(bbShell);
    root.add(this.connectTube(bbL, rearAxleL, 0.026, this.frameMat, false, ownedGeos));
    root.add(this.connectTube(bbR, rearAxleR, 0.026, this.frameMat, false, ownedGeos));
    root.add(this.connectTube(seatClusterL, rearAxleL, 0.024, this.frameMat, false, ownedGeos));
    root.add(this.connectTube(seatClusterR, rearAxleR, 0.024, this.frameMat, false, ownedGeos));

    // Fork crown + dual front fork blades welded right into the front axle!
    const forkCrown = this.makeBox(0.13, 0.042, 0.046, this.metalMat, false, ownedGeos);
    forkCrown.position.copy(headBottom);
    root.add(forkCrown);
    root.add(this.connectTube(forkCrownL, frontAxleL, 0.028, this.metalMat, false, ownedGeos));
    root.add(this.connectTube(forkCrownR, frontAxleR, 0.028, this.metalMat, false, ownedGeos));

    // Saddle / Seat seated directly atop seatTop
    const seat = this.makeBox(0.14, 0.052, 0.24, this.seatMat, false, ownedGeos);
    seat.position.set(seatTop.x, seatTop.y + 0.02, seatTop.z + 0.02);
    root.add(seat);

    // Knobby Blocky Wheels anchored cleanly on rearAxle & frontAxle
    const rearWheel = this.buildWheel(ownedGeos);
    rearWheel.position.copy(rearAxle);
    root.add(rearWheel);

    const frontWheel = this.buildWheel(ownedGeos);
    frontWheel.position.copy(frontAxle);
    root.add(frontWheel);

    // Connected Handlebar & Stem Assembly (hidden when mounted so FP viewmodel is the ONLY handlebar)
    const handlebarAssembly = new THREE.Group();
    handlebarAssembly.add(this.connectTube(headTop, stemTop, 0.032, this.metalMat, false, ownedGeos));

    const bar = this.makeBox(0.58, 0.032, 0.032, this.metalMat, false, ownedGeos);
    bar.position.copy(stemTop);
    handlebarAssembly.add(bar);

    const leftGrip = this.makeBox(0.125, 0.044, 0.044, this.seatMat, false, ownedGeos);
    leftGrip.position.set(stemTop.x - 0.24, stemTop.y, stemTop.z);
    const rightGrip = this.makeBox(0.125, 0.044, 0.044, this.seatMat, false, ownedGeos);
    rightGrip.position.set(stemTop.x + 0.24, stemTop.y, stemTop.z);
    handlebarAssembly.add(leftGrip, rightGrip);
    root.add(handlebarAssembly);

    // Pedals & Crank anchored directly onto the Bottom Bracket!
    const pedalAssembly = new THREE.Group();
    pedalAssembly.position.copy(bb);
    const chainRing = this.makeBox(0.018, 0.14, 0.14, this.metalMat, false, ownedGeos);
    chainRing.position.set(0.056, 0, 0);
    const leftCrank = this.makeBox(0.02, 0.14, 0.024, this.metalMat, false, ownedGeos);
    leftCrank.position.set(-0.072, 0.055, 0);
    const rightCrank = this.makeBox(0.02, 0.14, 0.024, this.metalMat, false, ownedGeos);
    rightCrank.position.set(0.072, -0.055, 0);
    const leftPedal = this.makeBox(0.09, 0.026, 0.07, this.seatMat, false, ownedGeos);
    leftPedal.position.set(-0.115, 0.11, 0);
    const rightPedal = this.makeBox(0.09, 0.026, 0.07, this.seatMat, false, ownedGeos);
    rightPedal.position.set(0.115, -0.11, 0);
    pedalAssembly.add(chainRing, leftCrank, rightCrank, leftPedal, rightPedal);
    root.add(pedalAssembly);

    return { root, frontWheel, rearWheel, pedalAssembly, handlebarAssembly, seat, ownedGeos };
  }

  sync(bicycles: BicycleEntity[]): void {
    this.activeIds.clear();
    for (const b of bicycles) {
      this.activeIds.add(b.id);
      let meshData = this.bikeMeshes.get(b.id);
      if (!meshData) {
        meshData = this.createBikeMesh();
        this.group.add(meshData.root);
        this.bikeMeshes.set(b.id, meshData);
      }

      meshData.root.position.set(b.x, b.y, b.z);
      meshData.root.rotation.set(0, b.yaw, b.leanRoll, 'YXZ');

      // Eliminate double handlebars when mounted: first-person viewmodel renders the handlebars & hands
      meshData.handlebarAssembly.visible = !b.mounted;
      meshData.seat.visible = !b.mounted;

      // Rotate wheels with spokePhase
      meshData.frontWheel.rotation.x = b.spokePhase;
      meshData.rearWheel.rotation.x = b.spokePhase;

      // Rotate pedals with pedalPhase
      meshData.pedalAssembly.rotation.x = b.pedalPhase;
    }

    // Cleanup despawned bikes
    for (const [id, m] of this.bikeMeshes.entries()) {
      if (!this.activeIds.has(id)) {
        this.group.remove(m.root);
        for (const g of m.ownedGeos) g.dispose();
        m.ownedGeos.length = 0;
        this.bikeMeshes.delete(id);
      }
    }
  }

  dispose(): void {
    for (const m of this.bikeMeshes.values()) {
      this.group.remove(m.root);
      for (const g of m.ownedGeos) g.dispose();
      m.ownedGeos.length = 0;
    }
    this.bikeMeshes.clear();
    this.activeIds.clear();
    const sharedMats = [this.frameMat, this.tireMat, this.spokeMat, this.seatMat, this.metalMat];
    for (const mat of sharedMats) {
      mat.map?.dispose();
      mat.dispose();
    }
    this.group.parent?.remove(this.group);
  }
}