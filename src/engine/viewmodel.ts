/**
 * Physical First-Person Arms-on-Guns, Tools, Bow, Ladder, Swimming & Off-Hand Light Viewmodel Rig
 *
 * - Crisp 16x16 pixel-art procedural textures on steel, walnut, olive polymer, sleeves & leather gloves.
 * - Uses the SAME first-person survival arm/sleeve/glove model from swimming/ladder climbing,
 *   ergonomically positioned holding EVERY firearm, bow, melee tool, block, and empty hand!
 * - Supports all 13 hero weapons + all 9 melee/tools (Empty Hand, Crowbar, Hatchet, Fire Axe,
 *   Spiked Bat, Machete, Pickaxe, Shovel, Handsaw) + Build Block (8x14 112-tile atlas) + Medkit + Bicycle.
 * - Animations: Sprint low-ready, Hold-to-charge cleave, Bow draw + arrow pullback, Handsaw rhythmic
 *   push-pull sawing, Multi-stage reload, Alternating ladder climb, Breaststroke swim, and [L] off-hand light.
 */

import * as THREE from 'three';
import { HandheldLightId } from '../sim/progression';
import { ATLAS_COLS, ATLAS_ROWS } from './voxelMesher';

export type HotbarSlotMode =
  | 'empty_hand'
  | 'rifle_3006'
  | 'carbine_300blk'
  | 'shotgun_12ga'
  | 'lever_3030'
  | 'revolver_357'
  | 'carbine_556'
  | 'pistol_9mm'
  | 'mp5_smg'
  | 'dbl_12ga'
  | 'trail_22lr'
  | 'trench_1897'
  | 'akm_762'
  | 'hunting_bow'
  | 'crowbar'
  | 'hatchet'
  | 'fire_axe'
  | 'spiked_bat'
  | 'machete'
  | 'pickaxe'
  | 'shovel'
  | 'handsaw'
  | 'stone_knife'
  | 'stone_hatchet'
  | 'stone_pickaxe'
  | 'wooden_spear'
  | 'axe'
  | 'build'
  | 'medkit'
  | 'bicycle';

interface ArmGripPose {
  rightPos: [number, number, number];
  rightRot: [number, number, number];
  leftPos: [number, number, number];
  leftRot: [number, number, number];
  leftVisible: boolean;
  adsY: number;
}

function makePixelMatTex(baseHex: number, accentHex: number, pattern: 'steel' | 'wood' | 'cloth' | 'skin' | 'glove'): THREE.CanvasTexture {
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
        const h = (((x * 73 + y * 139) ^ (x * y * 17)) & 31) / 31;
        let mix = 0;
        if (pattern === 'wood') {
          mix = ((y + Math.floor(Math.sin(x * 0.6) * 2)) % 4 === 0) ? 0.42 : h * 0.18;
        } else if (pattern === 'cloth') {
          mix = (x % 4 === 0 || y % 4 === 0) ? 0.36 : h * 0.15;
        } else if (pattern === 'steel') {
          mix = (y % 5 === 0 ? 0.25 : 0) + (h > 0.85 ? 0.35 : h * 0.14);
        } else if (pattern === 'glove') {
          mix = (y === 4 || y === 11) ? 0.38 : h * 0.18;
        } else {
          mix = h * 0.14;
        }
        const r = Math.min(255, Math.max(0, Math.round(br * (1 - mix) + ar * mix + (h - 0.5) * 14)));
        const g = Math.min(255, Math.max(0, Math.round(bg * (1 - mix) + ag * mix + (h - 0.5) * 14)));
        const b = Math.min(255, Math.max(0, Math.round(bb * (1 - mix) + ab * mix + (h - 0.5) * 14)));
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
  return tex;
}

function applyBoxUVs(
  geo: THREE.BoxGeometry,
  w: number,
  h: number,
  d: number,
  metersPerTile = 0.12,
): THREE.BoxGeometry {
  const uv = geo.attributes.uv as THREE.BufferAttribute;
  const scales: Array<[number, number]> = [
    [d / metersPerTile, h / metersPerTile], // +X
    [d / metersPerTile, h / metersPerTile], // -X
    [w / metersPerTile, d / metersPerTile], // +Y
    [w / metersPerTile, d / metersPerTile], // -Y
    [w / metersPerTile, h / metersPerTile], // +Z
    [w / metersPerTile, h / metersPerTile], // -Z
  ];
  for (let f = 0; f < 6; f++) {
    const [su, sv] = scales[f];
    for (let k = 0; k < 4; k++) {
      const idx = f * 4 + k;
      uv.setXY(idx, uv.getX(idx) * su, uv.getY(idx) * sv);
    }
  }
  uv.needsUpdate = true;
  return geo;
}

export interface ViewmodelUpdateParams {
  dt: number;
  ads: boolean;
  wallDistanceM: number;
  bobOffsetX: number;
  bobOffsetY: number;
  bobRoll: number;
  heartRateBpm: number;
  leanAmount: number;
  timeSec: number;
  isSwimming: boolean;
  swimPhase: number;
  onLadder?: boolean;
  ladderPhase?: number;
  isSprinting?: boolean;
  reloadAlpha?: number; // 0..1 during reload
  chargeAlpha?: number; // 0..1 during melee heavy charge
  bowDrawAlpha?: number; // 0..1 during bow draw
  sawingActive?: boolean;
  miningActive?: boolean;
  activeLight?: HandheldLightId;
  lightOn?: boolean;
  scopedHideViewmodel?: boolean;
  /** Rider head look offset (rad) while on bicycle so handlebars stay locked to frame! */
  bikeHeadYawOffset?: number;
  /** Bicycle steering angle (-1..+1) for handlebar turn */
  bikeSteerAngle?: number;
  /** Shows 3D field wristwatch strapped on left wrist */
  watchEquipped?: boolean;
}

export class ViewmodelRig {
  readonly root = new THREE.Group();
  private readonly weaponPivot = new THREE.Group();
  private readonly swimHandsGroup = new THREE.Group();
  private readonly leftSwimArm: THREE.Group;
  private readonly rightSwimArm: THREE.Group;
  private readonly leftGripArm: THREE.Group;
  private readonly rightGripArm: THREE.Group;
  private readonly offhandLightGroup = new THREE.Group();
  private readonly lightBodyMesh: THREE.Mesh;
  private readonly lightTipMesh: THREE.Mesh;
  private readonly muzzleFlash: THREE.Mesh;
  private readonly bowArrowGroup = new THREE.Group();
  private readonly wristWatchGroup = new THREE.Group();

  private readonly models: Record<HotbarSlotMode, THREE.Group>;
  private readonly armPoses: Record<HotbarSlotMode, ArmGripPose>;
  private readonly buildCube: THREE.Mesh;
  private readonly buildCubeMat: THREE.MeshStandardMaterial;
  private activeMode: HotbarSlotMode = 'crowbar';

  private adsAlpha = 0;
  private coverTuck = 0;
  private swimAlpha = 0;
  private ladderAlpha = 0;
  private sprintAlpha = 0;
  private recoilZ = 0;
  private recoilPitch = 0;
  private swingAlpha = 0;
  private swingHeavy = false;
  private muzzleFlashTimer = 0;
  private sawPhase = 0;
  private minePhase = 0;
  private drawDelayTimer = 0;
  private wasInHandsMode = false;

  constructor() {
    this.root.add(this.weaponPivot);
    this.root.add(this.swimHandsGroup);
    this.root.add(this.offhandLightGroup);

    const steelTex = makePixelMatTex(0x3a4048, 0x22262c, 'steel');
    const darkSteelTex = makePixelMatTex(0x272b30, 0x15181c, 'steel');
    const walnutTex = makePixelMatTex(0x72492b, 0x4b2e18, 'wood');
    const hickoryTex = makePixelMatTex(0x98724b, 0x6b4c2f, 'wood');
    const oliveTex = makePixelMatTex(0x525d43, 0x38402e, 'cloth');
    const sleeveTex = makePixelMatTex(0x555f4a, 0x3b4434, 'cloth');
    const gloveTex = makePixelMatTex(0x47382c, 0x2c2119, 'glove');
    const skinTex = makePixelMatTex(0xc89e7c, 0xa87e5e, 'skin');
    const crowbarTex = makePixelMatTex(0x8c3a30, 0x45221e, 'steel');

    const bluedSteel = new THREE.MeshStandardMaterial({ map: steelTex, roughness: 0.44, metalness: 0.42 });
    const darkSteel = new THREE.MeshStandardMaterial({ map: darkSteelTex, roughness: 0.4, metalness: 0.5 });
    const matteAlloy = new THREE.MeshStandardMaterial({ map: steelTex, color: 0x8f948e, roughness: 0.52, metalness: 0.3 });
    const walnutWood = new THREE.MeshStandardMaterial({ map: walnutTex, roughness: 0.72, metalness: 0.04 });
    const hickoryWood = new THREE.MeshStandardMaterial({ map: hickoryTex, roughness: 0.78, metalness: 0.02 });
    const brassAccent = new THREE.MeshStandardMaterial({ color: 0xc9a354, roughness: 0.34, metalness: 0.58 });
    const lensGlass = new THREE.MeshStandardMaterial({ color: 0x2a4a60, roughness: 0.16, metalness: 0.48 });
    const oliveCrate = new THREE.MeshStandardMaterial({ map: oliveTex, roughness: 0.82, metalness: 0.06 });
    const medCloth = new THREE.MeshStandardMaterial({ color: 0x9c4236, roughness: 0.85, metalness: 0.04 });
    const crowbarRed = new THREE.MeshStandardMaterial({ map: crowbarTex, roughness: 0.46, metalness: 0.45 });
    const sleeveMat = new THREE.MeshStandardMaterial({ map: sleeveTex, roughness: 0.88, metalness: 0.02 });
    const gloveMat = new THREE.MeshStandardMaterial({ map: gloveTex, roughness: 0.82, metalness: 0.04 });
    const skinMat = new THREE.MeshStandardMaterial({ map: skinTex, roughness: 0.78, metalness: 0.02 });

    // Unified Survival Forearm + Flannel Cuff + Leather Fingerless Glove Builder
    // (Shared between Swimming, Ladder Climbing, AND Gripping EVERY Firearm/Tool/Bow!)
    const buildSurvivalArm = (withHandGrip = true): THREE.Group => {
      const g = new THREE.Group();
      const sleeve = new THREE.Mesh(new THREE.BoxGeometry(0.078, 0.074, 0.34), sleeveMat);
      sleeve.position.set(0, 0, 0.16);
      const cuff = new THREE.Mesh(new THREE.BoxGeometry(0.082, 0.078, 0.04), oliveCrate);
      cuff.position.set(0, 0, 0.0);
      const wrist = new THREE.Mesh(new THREE.BoxGeometry(0.066, 0.056, 0.055), skinMat);
      wrist.position.set(0, -0.002, -0.04);
      const hand = new THREE.Mesh(new THREE.BoxGeometry(0.076, 0.052, 0.105), gloveMat);
      hand.position.set(0, -0.004, -0.105);
      g.add(sleeve, cuff, wrist, hand);
      if (withHandGrip) {
        const fingers = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.036, 0.055), skinMat);
        fingers.position.set(0, -0.012, -0.16);
        g.add(fingers);
      }
      return g;
    };

    // Swimming / Ladder Arms
    this.leftSwimArm = buildSurvivalArm(true);
    this.rightSwimArm = buildSurvivalArm(true);
    this.leftSwimArm.position.set(-0.22, -0.24, -0.26);
    this.rightSwimArm.position.set(0.22, -0.24, -0.26);
    this.swimHandsGroup.add(this.leftSwimArm, this.rightSwimArm);
    this.swimHandsGroup.visible = false;

    // Weapon / Tool Holding Arms (attached directly to weaponPivot so they grip every weapon accurately!)
    this.leftGripArm = buildSurvivalArm(true);
    this.rightGripArm = buildSurvivalArm(true);
    this.weaponPivot.add(this.leftGripArm, this.rightGripArm);

    // 3D Wristwatch anchored cleanly onto the left wrist
    const strap = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.062, 0.026), darkSteel);
    const bezel = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.016, 0.044), matteAlloy);
    bezel.position.set(0, 0.034, 0);
    const dialMat = new THREE.MeshStandardMaterial({
      color: 0x3f644d,
      emissive: 0x1e402b,
      emissiveIntensity: 0.75,
      roughness: 0.28,
    });
    const dial = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.006, 0.034), dialMat);
    dial.position.set(0, 0.042, 0);
    this.wristWatchGroup.add(strap, bezel, dial);
    this.wristWatchGroup.position.set(0, 0.002, -0.042);
    this.wristWatchGroup.visible = false;
    this.leftGripArm.add(this.wristWatchGroup);

    // Off-hand [L] Handheld Light (Flashlight / Torch / Glowstick) on left side
    const offArm = buildSurvivalArm(true);
    offArm.position.set(0, -0.06, 0.16);
    offArm.rotation.set(0.18, 0.16, 0);
    this.lightBodyMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.022, 0.22, 8), darkSteel);
    this.lightBodyMesh.rotation.x = Math.PI / 2;
    this.lightBodyMesh.position.set(0, 0, -0.02);
    this.lightTipMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.024, 0.02, 0.045, 8),
      new THREE.MeshBasicMaterial({ color: 0xfff0c4 }),
    );
    this.lightTipMesh.rotation.x = Math.PI / 2;
    this.lightTipMesh.position.set(0, 0, -0.14);
    this.offhandLightGroup.add(offArm, this.lightBodyMesh, this.lightTipMesh);
    this.offhandLightGroup.position.set(-0.26, -0.17, -0.34);
    this.offhandLightGroup.visible = false;

    // --- 0. Empty Hands (arms only, no item mesh) ---
    const emptyHand = new THREE.Group();

    // --- 1. Model 70 Ranch .30-06 Bolt-Action ---
    const rifle = new THREE.Group();
    const rStock = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.09, 0.44), walnutWood);
    rStock.position.set(0, -0.025, 0.14);
    const rForend = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.055, 0.38), walnutWood);
    rForend.position.set(0, -0.015, -0.22);
    const rReceiver = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.052, 0.22), bluedSteel);
    rReceiver.position.set(0, 0.018, -0.04);
    const rBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.014, 0.58, 10), bluedSteel);
    rBarrel.rotation.x = Math.PI / 2;
    rBarrel.position.set(0, 0.024, -0.42);
    const rBolt = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.065, 8), brassAccent);
    rBolt.rotation.z = Math.PI / 2.6;
    rBolt.position.set(0.036, 0.018, 0.01);
    const rScopeTube = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.25, 10), matteAlloy);
    rScopeTube.rotation.x = Math.PI / 2;
    rScopeTube.position.set(0, 0.068, -0.06);
    const rScopeBell = new THREE.Mesh(new THREE.CylinderGeometry(0.023, 0.017, 0.07, 10), matteAlloy);
    rScopeBell.rotation.x = Math.PI / 2;
    rScopeBell.position.set(0, 0.068, -0.2);
    const rScopeLens = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.019, 0.008, 10), lensGlass);
    rScopeLens.rotation.x = Math.PI / 2;
    rScopeLens.position.set(0, 0.068, 0.066);
    rifle.add(rStock, rForend, rReceiver, rBarrel, rBolt, rScopeTube, rScopeBell, rScopeLens);

    // --- 2. Suppressed .300 BLK Subsonic Carbine ---
    const carbine = new THREE.Group();
    const cUpper = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.068, 0.28), matteAlloy);
    cUpper.position.set(0, 0.015, -0.02);
    const cStock = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.09, 0.26), darkSteel);
    cStock.position.set(0, -0.015, 0.22);
    const cHandguard = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.054, 0.28), oliveCrate);
    cHandguard.position.set(0, 0.018, -0.28);
    const cSuppressor = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.24, 12), darkSteel);
    cSuppressor.rotation.x = Math.PI / 2;
    cSuppressor.position.set(0, 0.022, -0.52);
    const cMag = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.14, 0.062), darkSteel);
    cMag.rotation.x = 0.16;
    cMag.position.set(0, -0.078, -0.09);
    const cOptic = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.042, 0.085), matteAlloy);
    cOptic.position.set(0, 0.068, -0.03);
    const cLens = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.026, 0.008), lensGlass);
    cLens.position.set(0, 0.068, 0.012);
    carbine.add(cUpper, cStock, cHandguard, cSuppressor, cMag, cOptic, cLens);

    // --- 3. 870 Ranch 12ga Pump Shotgun ---
    const shotgun = new THREE.Group();
    const sStock = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.088, 0.36), walnutWood);
    sStock.position.set(0, -0.026, 0.16);
    const sRec = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.062, 0.22), bluedSteel);
    sRec.position.set(0, 0.014, -0.04);
    const sBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.016, 0.56, 10), bluedSteel);
    sBarrel.rotation.x = Math.PI / 2;
    sBarrel.position.set(0, 0.032, -0.4);
    const sTube = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.013, 0.44, 10), matteAlloy);
    sTube.rotation.x = Math.PI / 2;
    sTube.position.set(0, 0.002, -0.34);
    const sPump = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.18, 10), walnutWood);
    sPump.rotation.x = Math.PI / 2;
    sPump.position.set(0, 0.002, -0.32);
    const sBead = new THREE.Mesh(new THREE.SphereGeometry(0.006, 6, 6), brassAccent);
    sBead.position.set(0, 0.052, -0.66);
    shotgun.add(sStock, sRec, sBarrel, sTube, sPump, sBead);

    // --- 4. Model 94 .30-30 Saddle Lever-Action ---
    const lever = new THREE.Group();
    const lStock = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.082, 0.36), walnutWood);
    lStock.position.set(0, -0.025, 0.15);
    const lRec = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.058, 0.19), brassAccent);
    lRec.position.set(0, 0.014, -0.03);
    const lForend = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.048, 0.26), walnutWood);
    lForend.position.set(0, -0.006, -0.25);
    const lBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.012, 0.52, 10), bluedSteel);
    lBarrel.rotation.x = Math.PI / 2;
    lBarrel.position.set(0, 0.026, -0.38);
    const lTube = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.44, 8), bluedSteel);
    lTube.rotation.x = Math.PI / 2;
    lTube.position.set(0, 0.002, -0.34);
    const lLoop = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.055, 0.11), bluedSteel);
    lLoop.position.set(0, -0.048, 0.01);
    const lSight = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.02, 0.012), brassAccent);
    lSight.position.set(0, 0.045, -0.62);
    lever.add(lStock, lRec, lForend, lBarrel, lTube, lLoop, lSight);

    // --- 5. Security-Six .357 Revolver ---
    const revolver = new THREE.Group();
    const rvGrip = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.11, 0.056), walnutWood);
    rvGrip.position.set(0, -0.055, -0.02);
    rvGrip.rotation.x = 0.28;
    const rvFrame = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.056, 0.15), matteAlloy);
    rvFrame.position.set(0, 0.012, -0.08);
    const rvCyl = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.068, 10), bluedSteel);
    rvCyl.rotation.x = Math.PI / 2;
    rvCyl.position.set(0, 0.016, -0.1);
    const rvBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.013, 0.22, 10), bluedSteel);
    rvBarrel.rotation.x = Math.PI / 2;
    rvBarrel.position.set(0, 0.028, -0.24);
    const rvSight = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.018, 0.016), brassAccent);
    rvSight.position.set(0, 0.044, -0.34);
    revolver.add(rvGrip, rvFrame, rvCyl, rvBarrel, rvSight);

    // --- 6. Guardline 5.56mm Carbine ---
    const carbine556 = new THREE.Group();
    const mUpper = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.072, 0.28), darkSteel);
    mUpper.position.set(0, 0.015, -0.02);
    const mStock = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.095, 0.25), matteAlloy);
    mStock.position.set(0, -0.012, 0.22);
    const mRail = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.054, 0.26), matteAlloy);
    mRail.position.set(0, 0.018, -0.28);
    const mBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.012, 0.24, 10), darkSteel);
    mBarrel.rotation.x = Math.PI / 2;
    mBarrel.position.set(0, 0.022, -0.49);
    const mMag = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.16, 0.062), oliveCrate);
    mMag.rotation.x = 0.18;
    mMag.position.set(0, -0.088, -0.09);
    const mOptic = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.11, 10), darkSteel);
    mOptic.rotation.x = Math.PI / 2;
    mOptic.position.set(0, 0.07, -0.03);
    const mLens = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.008, 10), lensGlass);
    mLens.rotation.x = Math.PI / 2;
    mLens.position.set(0, 0.07, 0.026);
    carbine556.add(mUpper, mStock, mRail, mBarrel, mMag, mOptic, mLens);

    // --- 7. M9 9mm Field Pistol ---
    const pistol9mm = new THREE.Group();
    const pGrip = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.11, 0.052), darkSteel);
    pGrip.position.set(0, -0.052, -0.02);
    pGrip.rotation.x = 0.24;
    const pSlide = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.044, 0.24), bluedSteel);
    pSlide.position.set(0, 0.016, -0.12);
    const pSight = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.012, 0.012), brassAccent);
    pSight.position.set(0, 0.042, -0.23);
    pistol9mm.add(pGrip, pSlide, pSight);

    // --- 8. MP5A3 9mm Submachine Gun ---
    const mp5Smg = new THREE.Group();
    const mpRec = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.064, 0.34), darkSteel);
    mpRec.position.set(0, 0.014, -0.08);
    const mpHand = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.048, 0.16), matteAlloy);
    mpHand.position.set(0, 0.002, -0.27);
    const mpBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.14, 10), darkSteel);
    mpBarrel.rotation.x = Math.PI / 2;
    mpBarrel.position.set(0, 0.018, -0.4);
    const mpMag = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.18, 0.042), darkSteel);
    mpMag.rotation.x = 0.22;
    mpMag.position.set(0, -0.095, -0.16);
    const mpStock = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.07, 0.2), darkSteel);
    mpStock.position.set(0, -0.008, 0.18);
    mp5Smg.add(mpRec, mpHand, mpBarrel, mpMag, mpStock);

    // --- 9. Coach 12ga Double-Barrel Shotgun ---
    const dbl12ga = new THREE.Group();
    const dStock = new THREE.Mesh(new THREE.BoxGeometry(0.054, 0.088, 0.34), walnutWood);
    dStock.position.set(0, -0.026, 0.15);
    const dRec = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.056, 0.14), brassAccent);
    dRec.position.set(0, 0.012, -0.03);
    const dFore = new THREE.Mesh(new THREE.BoxGeometry(0.054, 0.042, 0.22), walnutWood);
    dFore.position.set(0, -0.004, -0.2);
    for (const bx of [-0.015, 0.015]) {
      const b = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.015, 0.48, 10), bluedSteel);
      b.rotation.x = Math.PI / 2;
      b.position.set(bx, 0.026, -0.34);
      dbl12ga.add(b);
    }
    dbl12ga.add(dStock, dRec, dFore);

    // --- 10. .22 LR Trail Carbine (Clean Aligned Iron Sights, No Floating Scope!) ---
    const trail22 = new THREE.Group();
    const tStock = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.072, 0.36), hickoryWood);
    tStock.position.set(0, -0.02, 0.12);
    const tFore = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.042, 0.28), hickoryWood);
    tFore.position.set(0, -0.008, -0.18);
    const tBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.01, 0.54, 8), bluedSteel);
    tBarrel.rotation.x = Math.PI / 2;
    tBarrel.position.set(0, 0.02, -0.34);
    // Front bead sight
    const tFrontSight = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.012, 0.008), darkSteel);
    tFrontSight.position.set(0, 0.032, -0.58);
    // Rear notched sight block
    const tRearSight = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.009, 0.008), darkSteel);
    tRearSight.position.set(0, 0.029, -0.14);
    trail22.add(tStock, tFore, tBarrel, tFrontSight, tRearSight);

    // --- 11. Model 1897 Trench 12ga Shotgun (with perforated heat shield & bayonet lug) ---
    const trench1897 = shotgun.clone();
    const heatShield = new THREE.Mesh(new THREE.CylinderGeometry(0.021, 0.021, 0.34, 10), darkSteel);
    heatShield.rotation.x = Math.PI / 2;
    heatShield.position.set(0, 0.034, -0.44);
    trench1897.add(heatShield);

    // --- 12. AKM 7.62x39mm Rifle (curved banana mag + wood furniture) ---
    const akm762 = new THREE.Group();
    const akStock = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.088, 0.3), walnutWood);
    akStock.position.set(0, -0.02, 0.2);
    const akRec = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.068, 0.28), darkSteel);
    akRec.position.set(0, 0.014, -0.03);
    const akHand = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.056, 0.22), walnutWood);
    akHand.position.set(0, 0.012, -0.26);
    const akBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.012, 0.32, 10), darkSteel);
    akBarrel.rotation.x = Math.PI / 2;
    akBarrel.position.set(0, 0.02, -0.5);
    const akGas = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.22, 8), darkSteel);
    akGas.rotation.x = Math.PI / 2;
    akGas.position.set(0, 0.042, -0.34);
    const akMag = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.18, 0.064), crowbarRed);
    akMag.rotation.x = 0.34;
    akMag.position.set(0, -0.1, -0.11);
    const akSight = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.036, 0.014), darkSteel);
    akSight.position.set(0, 0.048, -0.62);
    akm762.add(akStock, akRec, akHand, akBarrel, akGas, akMag, akSight);

    // --- 13. Compound Hunting Bow + Nocked Broadhead Arrow ---
    const huntingBow = new THREE.Group();
    const bowRiser = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.36, 0.044), oliveCrate);
    bowRiser.position.set(-0.08, 0.02, -0.26);
    const topLimb = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.28, 0.032), darkSteel);
    topLimb.position.set(-0.08, 0.28, -0.2);
    topLimb.rotation.x = 0.42;
    const botLimb = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.28, 0.032), darkSteel);
    botLimb.position.set(-0.08, -0.24, -0.2);
    botLimb.rotation.x = -0.42;
    const bowString = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.68, 0.004), hickoryWood);
    bowString.position.set(-0.08, 0.02, -0.1);
    // Arrow moves back dynamically with bowDrawAlpha!
    const arrowShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.56, 6), hickoryWood);
    arrowShaft.rotation.x = Math.PI / 2;
    arrowShaft.position.set(-0.05, 0.04, -0.22);
    const arrowTip = new THREE.Mesh(new THREE.ConeGeometry(0.014, 0.05, 4), bluedSteel);
    arrowTip.rotation.x = -Math.PI / 2;
    arrowTip.position.set(-0.05, 0.04, -0.52);
    this.bowArrowGroup.add(arrowShaft, arrowTip);
    huntingBow.add(bowRiser, topLimb, botLimb, bowString, this.bowArrowGroup);

    // --- Melee & Tools ---
    const crowbar = new THREE.Group();
    const cbShaft = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.54, 0.026), crowbarRed);
    cbShaft.position.set(0, 0.02, -0.22);
    cbShaft.rotation.x = -0.25;
    const cbHook = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.04, 0.14), bluedSteel);
    cbHook.position.set(0, 0.28, -0.32);
    cbHook.rotation.x = 0.4;
    crowbar.add(cbShaft, cbHook);

    const axe = new THREE.Group();
    const aHaft = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.02, 0.58, 8), hickoryWood);
    aHaft.position.set(0, -0.04, -0.18);
    aHaft.rotation.x = -0.32;
    const aCollar = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.075, 0.095), bluedSteel);
    aCollar.position.set(0, 0.2, -0.28);
    const aBlade = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.105, 0.14), matteAlloy);
    aBlade.position.set(0, 0.2, -0.36);
    const aEdge = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.108, 0.028), brassAccent);
    aEdge.position.set(0, 0.2, -0.43);
    axe.add(aHaft, aCollar, aBlade, aEdge);

    const hatchet = axe.clone();
    hatchet.scale.set(0.84, 0.78, 0.84);

    const fireAxe = axe.clone();
    const faRed = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.11, 0.15), crowbarRed);
    faRed.position.set(0, 0.2, -0.35);
    fireAxe.add(faRed);

    const spikedBat = new THREE.Group();
    const batBody = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.016, 0.62, 10), walnutWood);
    batBody.position.set(0, 0.02, -0.2);
    batBody.rotation.x = -0.28;
    spikedBat.add(batBody);
    for (let i = 0; i < 6; i++) {
      const spk = new THREE.Mesh(new THREE.ConeGeometry(0.008, 0.048, 5), bluedSteel);
      spk.position.set((i % 2 === 0 ? 1 : -1) * 0.032, 0.12 + i * 0.032, -0.25 - i * 0.01);
      spk.rotation.z = (i % 2 === 0 ? -1 : 1) * 1.4;
      spikedBat.add(spk);
    }

    const machete = new THREE.Group();
    const mcGrip = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.14, 0.038), walnutWood);
    mcGrip.position.set(0, -0.12, -0.18);
    const mcBlade = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.44, 0.068), matteAlloy);
    mcBlade.position.set(0, 0.14, -0.24);
    mcBlade.rotation.x = -0.22;
    machete.add(mcGrip, mcBlade);

    const pickaxe = new THREE.Group();
    const pkHaft = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.019, 0.6, 8), hickoryWood);
    pkHaft.position.set(0, -0.04, -0.18);
    pkHaft.rotation.x = -0.3;
    const pkHead = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.045, 0.36), darkSteel);
    pkHead.position.set(0, 0.22, -0.28);
    pickaxe.add(pkHaft, pkHead);

    const shovel = new THREE.Group();
    const shHaft = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.018, 0.62, 8), hickoryWood);
    shHaft.position.set(0, -0.06, -0.18);
    shHaft.rotation.x = -0.3;
    const shScoop = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.18, 0.02), matteAlloy);
    shScoop.position.set(0, 0.24, -0.3);
    shScoop.rotation.x = -0.4;
    shovel.add(shHaft, shScoop);

    const handsaw = new THREE.Group();
    const swHandle = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.12, 0.09), walnutWood);
    swHandle.position.set(0, -0.04, -0.12);
    const swBlade = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.088, 0.44), matteAlloy);
    swBlade.position.set(0, -0.02, -0.36);
    const swTeeth = new THREE.Mesh(new THREE.BoxGeometry(0.009, 0.016, 0.42), darkSteel);
    swTeeth.position.set(0, -0.068, -0.36);
    handsaw.add(swHandle, swBlade, swTeeth);

    const stoneMat = new THREE.MeshStandardMaterial({ color: 0x7c7e76, roughness: 0.9, metalness: 0.05 });
    const lashingMat = new THREE.MeshStandardMaterial({ color: 0xa49664, roughness: 0.95, metalness: 0.02 });

    const stoneKnife = new THREE.Group();
    const skHandle = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.12, 0.03), hickoryWood);
    skHandle.position.set(0, -0.08, -0.16);
    const skLash = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.032, 0.036), lashingMat);
    skLash.position.set(0, -0.015, -0.16);
    const skBlade = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.16, 0.046), stoneMat);
    skBlade.position.set(0, 0.075, -0.175);
    skBlade.rotation.x = -0.15;
    stoneKnife.add(skHandle, skLash, skBlade);

    const stoneHatchet = new THREE.Group();
    const shH = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.018, 0.44, 7), hickoryWood);
    shH.position.set(0, -0.04, -0.18);
    shH.rotation.x = -0.32;
    const shStone = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.072, 0.12), stoneMat);
    shStone.position.set(0, 0.16, -0.26);
    const shLash = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.078, 0.048), lashingMat);
    shLash.position.set(0, 0.16, -0.23);
    stoneHatchet.add(shH, shStone, shLash);

    const stonePickaxe = new THREE.Group();
    const spH = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.018, 0.52, 7), hickoryWood);
    spH.position.set(0, -0.04, -0.18);
    spH.rotation.x = -0.3;
    const spHead = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.046, 0.28), stoneMat);
    spHead.position.set(0, 0.18, -0.26);
    const spLash = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.056, 0.056), lashingMat);
    spLash.position.set(0, 0.18, -0.26);
    stonePickaxe.add(spH, spHead, spLash);

    const woodenSpear = new THREE.Group();
    const wsShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.015, 1.15, 7), hickoryWood);
    wsShaft.rotation.x = Math.PI / 2 - 0.18;
    wsShaft.position.set(0, -0.02, -0.36);
    const wsTip = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.16, 5), stoneMat);
    wsTip.rotation.x = -Math.PI / 2 - 0.18;
    wsTip.position.set(0, 0.095, -0.96);
    const wsLash = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.032, 0.045), lashingMat);
    wsLash.position.set(0, 0.08, -0.88);
    woodenSpear.add(wsShaft, wsTip, wsLash);

    // --- Builder Block (112-tile 8x14 atlas) ---
    const build = new THREE.Group();
    this.buildCubeMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.82,
      metalness: 0.05,
    });
    this.buildCube = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.17, 0.17), this.buildCubeMat);
    this.buildCube.position.set(0, -0.02, -0.26);
    this.buildCube.rotation.set(0.24, 0.48, 0);
    build.add(this.buildCube);

    // --- Medkit ---
    const medkit = new THREE.Group();
    const mPouch = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.12, 0.07), medCloth);
    mPouch.position.set(0, -0.04, -0.24);
    mPouch.rotation.set(0.15, -0.35, 0.08);
    const mCrossH = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.018, 0.074), oliveCrate);
    mCrossH.position.copy(mPouch.position);
    mCrossH.rotation.copy(mPouch.rotation);
    const mCrossV = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.06, 0.074), oliveCrate);
    mCrossV.position.copy(mPouch.position);
    mCrossV.rotation.copy(mPouch.rotation);
    medkit.add(mPouch, mCrossH, mCrossV);

    // --- 25. First-Person Bicycle Handlebars ---
    const bikeBars = new THREE.Group();
    const bStem = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.16, 0.03), darkSteel);
    bStem.position.set(0, -0.06, 0);
    const bBar = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.028, 0.028), bluedSteel);
    const bGripL = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.036, 0.036), darkSteel);
    bGripL.position.set(-0.24, 0, 0);
    const bGripR = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.036, 0.036), darkSteel);
    bGripR.position.set(0.24, 0, 0);
    bikeBars.add(bStem, bBar, bGripL, bGripR);
    bikeBars.position.set(0, -0.04, -0.16);

    this.models = {
      empty_hand: emptyHand,
      rifle_3006: rifle,
      carbine_300blk: carbine,
      shotgun_12ga: shotgun,
      lever_3030: lever,
      revolver_357: revolver,
      carbine_556: carbine556,
      pistol_9mm: pistol9mm,
      mp5_smg: mp5Smg,
      dbl_12ga: dbl12ga,
      trail_22lr: trail22,
      trench_1897: trench1897,
      akm_762: akm762,
      hunting_bow: huntingBow,
      crowbar,
      hatchet,
      fire_axe: fireAxe,
      spiked_bat: spikedBat,
      machete,
      pickaxe,
      shovel,
      handsaw,
      stone_knife: stoneKnife,
      stone_hatchet: stoneHatchet,
      stone_pickaxe: stonePickaxe,
      wooden_spear: woodenSpear,
      axe,
      build,
      medkit,
      bicycle: bikeBars,
    };

    // Ergonomic per-weapon Arm Grip Poses:
    // Right forearm angles from right shoulder (+X,+Z) onto grip; left forearm angles from LEFT shoulder (-X,+Z)
    // (negative rotY swings the +Z sleeve toward -X left shoulder!) onto each weapon's actual handguard/forend.
    const riflePose: ArmGripPose = {
      rightPos: [0.036, -0.072, 0.145],
      rightRot: [0.14, -0.22, 0.06],
      leftPos: [-0.022, -0.056, -0.165],
      leftRot: [0.14, -0.58, 0.14],
      leftVisible: true,
      adsY: -0.066,
    };
    const shotgunPose: ArmGripPose = {
      rightPos: [0.038, -0.074, 0.155],
      rightRot: [0.13, -0.21, 0.06],
      leftPos: [-0.02, -0.058, -0.22],
      leftRot: [0.13, -0.54, 0.12],
      leftVisible: true,
      adsY: -0.056,
    };
    const pistolPose: ArmGripPose = {
      rightPos: [0.028, -0.082, 0.095],
      rightRot: [0.22, -0.20, 0.06],
      leftPos: [-0.028, -0.092, 0.08],
      leftRot: [0.22, -0.46, 0.12],
      leftVisible: true,
      adsY: -0.048,
    };
    const oneHandToolPose: ArmGripPose = {
      rightPos: [0.03, -0.12, -0.02],
      rightRot: [0.3, -0.18, 0.06],
      leftPos: [-0.28, -0.22, 0.04],
      leftRot: [0.1, -0.25, 0],
      leftVisible: false,
      adsY: -0.07,
    };
    const twoHandToolPose: ArmGripPose = {
      rightPos: [0.036, -0.125, -0.015],
      rightRot: [0.28, -0.2, 0.06],
      leftPos: [-0.03, -0.16, -0.025],
      leftRot: [0.28, -0.48, 0.12],
      leftVisible: true,
      adsY: -0.07,
    };

    this.armPoses = {
      empty_hand: {
        rightPos: [0.10, -0.25, 0.04],
        rightRot: [0.22, -0.24, 0.12],
        leftPos: [-0.42, -0.25, 0.04],
        leftRot: [0.22, -0.24, -0.12],
        leftVisible: true,
        adsY: -0.18,
      },
      rifle_3006: { ...riflePose, leftPos: [-0.02, -0.056, -0.155], leftRot: [0.14, -0.58, 0.14], adsY: -0.068 },
      carbine_300blk: { ...riflePose, leftPos: [-0.022, -0.052, -0.195], leftRot: [0.12, -0.60, 0.15], adsY: -0.064 },
      shotgun_12ga: shotgunPose,
      lever_3030: { ...riflePose, leftPos: [-0.02, -0.052, -0.175], leftRot: [0.14, -0.58, 0.14], adsY: -0.052 },
      revolver_357: pistolPose,
      carbine_556: { ...riflePose, leftPos: [-0.022, -0.052, -0.195], leftRot: [0.12, -0.60, 0.15], adsY: -0.066 },
      pistol_9mm: pistolPose,
      mp5_smg: { ...riflePose, leftPos: [-0.022, -0.06, -0.18], leftRot: [0.13, -0.58, 0.14], adsY: -0.056 },
      dbl_12ga: { ...shotgunPose, leftPos: [-0.02, -0.054, -0.165] },
      trail_22lr: { ...riflePose, leftPos: [-0.02, -0.05, -0.14], adsY: -0.032 },
      trench_1897: shotgunPose,
      akm_762: { ...riflePose, leftPos: [-0.022, -0.056, -0.185], leftRot: [0.13, -0.62, 0.15], adsY: -0.055 },
      hunting_bow: {
        rightPos: [0.02, -0.02, 0.04],
        rightRot: [0.08, -0.35, 0.12],
        leftPos: [-0.11, -0.06, -0.12],
        leftRot: [0.12, -0.28, 0.08],
        leftVisible: true,
        adsY: -0.04,
      },
      crowbar: oneHandToolPose,
      hatchet: oneHandToolPose,
      fire_axe: twoHandToolPose,
      spiked_bat: twoHandToolPose,
      machete: oneHandToolPose,
      pickaxe: twoHandToolPose,
      shovel: twoHandToolPose,
      handsaw: {
        rightPos: [0.03, -0.11, 0.04],
        rightRot: [0.18, -0.14, 0.04],
        leftPos: [-0.26, -0.18, 0.02],
        leftRot: [0.1, -0.25, 0],
        leftVisible: false,
        adsY: -0.07,
      },
      stone_knife: oneHandToolPose,
      stone_hatchet: oneHandToolPose,
      stone_pickaxe: twoHandToolPose,
      wooden_spear: twoHandToolPose,
      axe: twoHandToolPose,
      build: {
        rightPos: [0.06, -0.12, -0.09],
        rightRot: [0.22, -0.25, 0.1],
        leftPos: [-0.09, -0.12, -0.09],
        leftRot: [0.22, -0.25, -0.1],
        leftVisible: true,
        adsY: -0.07,
      },
      medkit: {
        rightPos: [0.05, -0.12, -0.09],
        rightRot: [0.22, -0.22, 0.08],
        leftPos: [-0.08, -0.12, -0.09],
        leftRot: [0.22, -0.22, -0.08],
        leftVisible: true,
        adsY: -0.07,
      },
      bicycle: {
        rightPos: [0.18, -0.06, -0.08],
        rightRot: [0.2, -0.18, 0.1],
        leftPos: [-0.18, -0.06, -0.08],
        leftRot: [0.2, -0.18, -0.1],
        leftVisible: true,
        adsY: 0,
      },
    };

    for (const grp of Object.values(this.models)) {
      grp.visible = false;
      this.weaponPivot.add(grp);
    }
    this.models[this.activeMode].visible = true;

    // Fix texture stretching across ALL held arms, firearms, tools & props by applying physical world-space UVs
    // to every unique BoxGeometry under this.root (skipping buildCube which uses 8x14 tile-atlas UVs).
    const scaledGeos = new Set<THREE.BufferGeometry>();
    this.root.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh) || obj === this.buildCube) return;
      if (obj.geometry instanceof THREE.BoxGeometry && !scaledGeos.has(obj.geometry)) {
        scaledGeos.add(obj.geometry);
        const p = obj.geometry.parameters;
        applyBoxUVs(obj.geometry, p.width, p.height, p.depth, 0.14);
      }
    });

    const flashMat = new THREE.MeshBasicMaterial({
      color: 0xffc470,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
    });
    this.muzzleFlash = new THREE.Mesh(new THREE.OctahedronGeometry(0.085, 0), flashMat);
    this.muzzleFlash.position.set(0, 0.025, -0.74);
    this.muzzleFlash.visible = false;
    this.weaponPivot.add(this.muzzleFlash);
  }

  setMode(mode: HotbarSlotMode): void {
    if (this.activeMode === mode) return;
    this.models[this.activeMode].visible = false;
    this.activeMode = mode;
    this.models[this.activeMode].visible = true;
  }

  setBuildBlockTile(
    albedoTex: THREE.Texture,
    normalTex: THREE.Texture,
    roughnessTex: THREE.Texture,
    tileId: number,
    isGlass = false,
  ): void {
    const cols = ATLAS_COLS;
    const rows = ATLAS_ROWS; // Exact 8x16 power-of-2 atlas match with voxelMesher.ts!
    const col = tileId % cols;
    const row = Math.floor(tileId / cols);
    const pad = 0.0014;
    const u0 = col / cols + pad;
    const u1 = (col + 1) / cols - pad;
    const v0 = (rows - 1 - row) / rows + pad;
    const v1 = (rows - row) / rows - pad;

    const uvAttr = this.buildCube.geometry.getAttribute('uv') as THREE.BufferAttribute;
    for (let f = 0; f < 6; f++) {
      const base = f * 4;
      uvAttr.setXY(base + 0, u0, v1);
      uvAttr.setXY(base + 1, u1, v1);
      uvAttr.setXY(base + 2, u0, v0);
      uvAttr.setXY(base + 3, u1, v0);
    }
    uvAttr.needsUpdate = true;

    this.buildCubeMat.map = albedoTex;
    this.buildCubeMat.normalMap = normalTex;
    this.buildCubeMat.roughnessMap = roughnessTex;
    this.buildCubeMat.normalScale.set(0.65, 0.65);
    this.buildCubeMat.transparent = isGlass;
    this.buildCubeMat.opacity = isGlass ? 0.72 : 1.0;
    this.buildCubeMat.needsUpdate = true;
  }

  triggerFire(recoilStrength: number, suppressed: boolean): void {
    this.recoilZ = Math.min(0.14, this.recoilZ + 0.048 * recoilStrength);
    this.recoilPitch = Math.min(0.28, this.recoilPitch + 0.095 * recoilStrength);
    if (!suppressed && this.activeMode !== 'hunting_bow') {
      this.muzzleFlashTimer = 0.048;
      this.muzzleFlash.visible = true;
      this.muzzleFlash.rotation.z = Math.random() * Math.PI;
    }
  }

  triggerSwing(heavy = false): void {
    this.swingAlpha = 1.0;
    this.swingHeavy = heavy;
  }

  update(params: ViewmodelUpdateParams): void {
    const {
      dt,
      ads,
      wallDistanceM,
      bobOffsetX,
      bobOffsetY,
      bobRoll,
      heartRateBpm,
      leanAmount,
      timeSec,
      isSwimming,
      swimPhase,
      onLadder = false,
      ladderPhase = 0,
      isSprinting = false,
      reloadAlpha = 0,
      chargeAlpha = 0,
      bowDrawAlpha = 0,
      sawingActive = false,
      miningActive = false,
      activeLight = 'none',
      lightOn = false,
      scopedHideViewmodel = false,
      bikeHeadYawOffset = 0,
      bikeSteerAngle = 0,
      watchEquipped = false,
    } = params;
    this.wristWatchGroup.visible = Boolean(watchEquipped);

    const isFirearm =
      this.activeMode === 'rifle_3006' ||
      this.activeMode === 'carbine_300blk' ||
      this.activeMode === 'shotgun_12ga' ||
      this.activeMode === 'lever_3030' ||
      this.activeMode === 'revolver_357' ||
      this.activeMode === 'carbine_556' ||
      this.activeMode === 'pistol_9mm' ||
      this.activeMode === 'mp5_smg' ||
      this.activeMode === 'dbl_12ga' ||
      this.activeMode === 'trail_22lr' ||
      this.activeMode === 'trench_1897' ||
      this.activeMode === 'akm_762' ||
      this.activeMode === 'hunting_bow';

    // Put swim/climb hands completely away before drawing a weapon (zero double-hands overlap!)
    const inHandsMode = isSwimming || onLadder;
    if (this.wasInHandsMode && !inHandsMode) {
      this.drawDelayTimer = 0.24;
    }
    this.wasInHandsMode = inHandsMode;
    if (this.drawDelayTimer > 0) this.drawDelayTimer = Math.max(0, this.drawDelayTimer - dt);

    this.swimAlpha += ((isSwimming ? 1 : 0) - this.swimAlpha) * (1 - Math.exp(-12 * dt));
    this.ladderAlpha += ((onLadder && !isSwimming ? 1 : 0) - this.ladderAlpha) * (1 - Math.exp(-14 * dt));
    // Faster, authoritative transition into & out of sprint carry pose for EVERY firearm!
    const sprintRate = isSprinting ? 11.5 : 14.0;
    this.sprintAlpha +=
      ((isSprinting && !ads && !isSwimming && !onLadder && reloadAlpha <= 0 ? 1 : 0) - this.sprintAlpha) *
      (1 - Math.exp(-sprintRate * dt));

    const targetAds = ads && isFirearm && !isSwimming && !onLadder && reloadAlpha <= 0 && this.drawDelayTimer <= 0 ? 1 : 0;
    this.adsAlpha += (targetAds - this.adsAlpha) * (1 - Math.exp(-14 * dt));

    const barrelReach = isFirearm && this.activeMode !== 'hunting_bow' ? 0.78 : 0.0;
    const targetTuck =
      barrelReach > 0 && wallDistanceM < barrelReach
        ? Math.max(0, Math.min(1, (barrelReach - wallDistanceM) / 0.45))
        : 0;
    this.coverTuck += (targetTuck - this.coverTuck) * (1 - Math.exp(-14 * dt));

    this.recoilZ *= Math.exp(-13 * dt);
    this.recoilPitch *= Math.exp(-11 * dt);
    if (this.swingAlpha > 0) this.swingAlpha = Math.max(0, this.swingAlpha - dt * (this.swingHeavy ? 2.15 : 2.85));

    if (sawingActive) this.sawPhase += dt * 15.5;
    else this.sawPhase *= Math.exp(-10 * dt);

    if (miningActive) this.minePhase += dt * 11.5;
    else this.minePhase *= Math.exp(-10 * dt);

    if (this.muzzleFlashTimer > 0) {
      this.muzzleFlashTimer -= dt;
      if (this.muzzleFlashTimer <= 0) this.muzzleFlash.visible = false;
    }

    const pose = this.armPoses[this.activeMode];
    const handsStow = this.drawDelayTimer > 0 ? Math.min(1, this.drawDelayTimer / 0.24) : 0;
    const hideHands = Math.max(this.swimAlpha, this.ladderAlpha, handsStow);

    // Heavily damp camera gait bob during sprint (90% damping) so firearms NEVER bounce erratically!
    const adsDamp = 1 - this.adsAlpha * 0.86;
    const sprintBobDamp = 1 - this.sprintAlpha * 0.90;
    const bobX = bobOffsetX * 0.26 * adsDamp * sprintBobDamp;
    const bobY = bobOffsetY * 0.20 * adsDamp * sprintBobDamp;
    const hrMult = 1 + Math.max(0, (heartRateBpm - 70) / 96);
    const breathY = Math.sin(timeSec * 1.45) * 0.0024 * hrMult * (1 - this.adsAlpha * 0.58) * (1 - this.sprintAlpha * 0.7);
    const breathX = Math.cos(timeSec * 0.85) * 0.0018 * hrMult * (1 - this.adsAlpha * 0.58) * (1 - this.sprintAlpha * 0.7);

    const hipX = 0.21;
    const hipY = -0.19;
    const hipZ = -0.36;
    const adsX = 0.0;
    const adsY = pose.adsY;
    const adsZ = -0.24;

    let px = hipX + (adsX - hipX) * this.adsAlpha + bobX + breathX;
    let py = hipY + (adsY - hipY) * this.adsAlpha + bobY + breathY - hideHands * 0.36;
    let pz = hipZ + (adsZ - hipZ) * this.adsAlpha + this.recoilZ;

    // Decisive, steady low-ready across-chest tactical sprint carry pose for EVERY gun (zero vertical bounce!)
    const isOneHandedGun = this.activeMode === 'revolver_357' || this.activeMode === 'pistol_9mm';
    const spX = isFirearm ? (isOneHandedGun ? -0.055 : -0.092) : -0.028;
    const spY = isFirearm ? (isOneHandedGun ? -0.115 : -0.128) : -0.042;
    const spZ = isFirearm ? 0.048 : 0.018;
    const spSwayX = this.sprintAlpha * Math.sin(timeSec * 6.2) * 0.0048;
    const spSwayY = this.sprintAlpha * Math.cos(timeSec * 12.4) * 0.0022;
    px += this.sprintAlpha * spX + spSwayX;
    py += this.sprintAlpha * spY + spSwayY;
    pz += this.sprintAlpha * spZ;

    // Multi-stage Reload tilt & dip
    const reloadArc = Math.sin(reloadAlpha * Math.PI);
    py -= reloadArc * 0.095;
    px -= reloadArc * 0.04;

    // Charged heavy melee pullback
    py += chargeAlpha * 0.08;
    pz += chargeAlpha * 0.1;

    // Handsaw rhythmic push-pull sawing stroke!
    const sawStroke = sawingActive ? Math.sin(this.sawPhase) * 0.085 : 0;
    pz += sawStroke;

    // Mining progressive chip rhythm (with distinct shovel scoop motion)
    const isShovel = this.activeMode === 'shovel';
    const mineStroke = miningActive ? Math.max(0, Math.sin(this.minePhase)) * (isShovel ? 0.5 : 0.65) : 0;
    const shovelScoopZ = isShovel && miningActive ? Math.sin(this.minePhase) * 0.095 : 0;
    const shovelScoopY = isShovel && miningActive ? Math.max(0, -Math.cos(this.minePhase)) * 0.045 : 0;

    pz += this.coverTuck * 0.16 + shovelScoopZ;
    py -= this.coverTuck * 0.06 - shovelScoopY;

    // Weighted tactile melee swing curve: brief wind-up -> snapped diagonal cleave -> heavy follow-through
    const swingT = this.swingAlpha > 0 ? 1 - this.swingAlpha : 0;
    let swingWindX = 0;
    let swingWindY = 0;
    let swingStrikeZ = 0;
    let swingRotX = 0;
    let swingRotY = 0;
    let swingRotZ = 0;
    if (swingT > 0) {
      const h = this.swingHeavy ? 1.28 : 1.0;
      if (swingT < 0.22) {
        // Wind-up draw back right & up
        const w = swingT / 0.22;
        const e = w * w;
        swingWindX = e * 0.085 * h;
        swingWindY = e * 0.075 * h;
        swingStrikeZ = e * 0.08 * h;
        swingRotX = e * 0.36 * h;
        swingRotY = -e * 0.28 * h;
        swingRotZ = -e * 0.24 * h;
      } else if (swingT < 0.52) {
        // Fast snapped diagonal cleave across strike zone
        const s = (swingT - 0.22) / 0.30;
        const e = 1 - Math.pow(1 - s, 3);
        swingWindX = (0.085 - e * 0.265) * h;
        swingWindY = (0.075 - e * 0.19) * h;
        swingStrikeZ = (0.08 - e * 0.22) * h;
        swingRotX = (0.36 - e * 1.48) * h;
        swingRotY = (-0.28 + e * 0.94) * h;
        swingRotZ = (-0.24 + e * 0.72) * h;
      } else {
        // Weighted follow-through recovery back to guard
        const r = (swingT - 0.52) / 0.48;
        const e = 1 - r * r;
        swingWindX = -0.18 * e * h;
        swingWindY = -0.115 * e * h;
        swingStrikeZ = -0.14 * e * h;
        swingRotX = -1.12 * e * h;
        swingRotY = 0.66 * e * h;
        swingRotZ = 0.48 * e * h;
      }
    }
    const spRotX = isFirearm ? (isOneHandedGun ? -0.44 : -0.38) : -0.12;
    const spRotY = isFirearm ? (isOneHandedGun ? 0.36 : 0.56) : 0.12;
    const spRotZ = isFirearm ? (isOneHandedGun ? 0.18 : 0.15) : 0.04;

    const isBike = this.activeMode === 'bicycle';
    if (isBike) {
      // Keep handlebars anchored to the bike's forward heading while the rider looks left/right!
      const barDist = 0.36;
      const counterYaw = -bikeHeadYawOffset;
      px = Math.sin(counterYaw) * barDist + bobOffsetX * 0.12;
      py = -0.23 + Math.abs(bobOffsetY) * 0.18;
      pz = -Math.cos(counterYaw) * barDist;
    } else {
      px += swingWindX;
      py += swingWindY;
      pz += swingStrikeZ;
    }

    const rotX = isBike
      ? -0.07 + Math.abs(bobOffsetY) * 0.15
      : this.recoilPitch +
        this.coverTuck * 0.58 +
        swingRotX -
        mineStroke -
        hideHands * 0.55 +
        this.sprintAlpha * spRotX +
        chargeAlpha * 0.52 -
        reloadArc * 0.32;
    const rotY = isBike
      ? -bikeHeadYawOffset - bikeSteerAngle * 0.28
      : -this.coverTuck * 0.42 +
        swingRotY +
        this.sprintAlpha * spRotY +
        reloadArc * 0.35;
    const rotZ = isBike
      ? -leanAmount * 0.16 + bobRoll * 1.45
      : -leanAmount * 0.12 +
        bobRoll * 0.85 * adsDamp * sprintBobDamp +
        this.coverTuck * 0.18 +
        swingRotZ +
        this.sprintAlpha * spRotZ +
        reloadArc * 0.42;

    this.weaponPivot.position.set(px, py, pz);
    this.weaponPivot.rotation.set(rotX, rotY, rotZ);
    // Strict mutual exclusion: never show weapon while swim/climb hands are visible or during draw delay!
    this.weaponPivot.visible = hideHands < 0.16 && Math.max(this.swimAlpha, this.ladderAlpha) < 0.12 && !scopedHideViewmodel;
    if (scopedHideViewmodel) {
      this.muzzleFlash.visible = false;
    }

    // Position the unified first-person arms on the active weapon/tool!
    this.rightGripArm.position.set(
      pose.rightPos[0],
      pose.rightPos[1],
      pose.rightPos[2] + (this.activeMode === 'hunting_bow' ? bowDrawAlpha * 0.2 : 0),
    );
    this.rightGripArm.rotation.set(pose.rightRot[0], pose.rightRot[1], pose.rightRot[2]);

    // Support hand drops during reload to simulate mag swap!
    const leftReloadDrop = reloadAlpha > 0.12 && reloadAlpha < 0.85 ? Math.sin(((reloadAlpha - 0.12) / 0.73) * Math.PI) * 0.14 : 0;
    this.leftGripArm.visible = pose.leftVisible && !(lightOn && activeLight !== 'none' && !isFirearm);
    this.leftGripArm.position.set(
      pose.leftPos[0],
      pose.leftPos[1] - leftReloadDrop,
      pose.leftPos[2],
    );
    this.leftGripArm.rotation.set(pose.leftRot[0] + leftReloadDrop * 2.2, pose.leftRot[1], pose.leftRot[2]);

    // Compound Bow arrow pullback
    if (this.activeMode === 'hunting_bow') {
      this.bowArrowGroup.position.set(0, 0, bowDrawAlpha * 0.2);
    }

    // Off-Hand [L] Handheld Light (Flashlight, Torch, Green/Amber Glowstick)
    const showOffLight = lightOn && activeLight !== 'none' && hideHands < 0.5 && !scopedHideViewmodel && this.adsAlpha < 0.6;
    this.offhandLightGroup.visible = false;
    if (showOffLight) {
      const tipMat = this.lightTipMesh.material as THREE.MeshBasicMaterial;
      if (activeLight === 'hand_torch') {
        tipMat.color.setHex(0xffa038);
        this.lightTipMesh.scale.set(1.3, 1.8 + Math.sin(timeSec * 18) * 0.25, 1.3);
      } else if (activeLight === 'glowstick_green') {
        tipMat.color.setHex(0x6dff8c);
        this.lightTipMesh.scale.set(0.75, 2.2, 0.75);
      } else if (activeLight === 'glowstick_amber') {
        tipMat.color.setHex(0xffc65c);
        this.lightTipMesh.scale.set(0.75, 2.2, 0.75);
      } else {
        tipMat.color.setHex(0xfff5dc);
        this.lightTipMesh.scale.set(1.1, 1.0, 1.1);
      }
      this.offhandLightGroup.position.set(-0.25 + bobX * 0.6, -0.18 + bobY * 0.6 + breathY, -0.34);
    }

    // Swimming Breaststroke OR Alternating Ladder Climbing Arms (strictly gone before weapon draws)
    const activeClimbOrSwim = Math.max(this.swimAlpha, this.ladderAlpha);
    this.swimHandsGroup.visible = activeClimbOrSwim > 0.08 && this.drawDelayTimer <= 0;
    if (this.swimHandsGroup.visible) {
      if (this.ladderAlpha > this.swimAlpha) {
        // Hand-over-hand ladder rung climbing!
        const lUp = Math.sin(ladderPhase);
        const rUp = -lUp;
        this.leftSwimArm.position.set(-0.19, -0.14 + lUp * 0.14, -0.34);
        this.leftSwimArm.rotation.set(0.42 + lUp * 0.25, 0.08, 0.05);
        this.rightSwimArm.position.set(0.19, -0.14 + rUp * 0.14, -0.34);
        this.rightSwimArm.rotation.set(0.42 + rUp * 0.25, -0.08, -0.05);
      } else {
        // Fluid breaststroke swim sweep
        const reach = Math.cos(swimPhase);
        const sweep = Math.sin(swimPhase);
        const liftY = -0.24 + (1 - this.swimAlpha) * -0.16 + Math.sin(swimPhase * 2) * 0.025;
        this.leftSwimArm.position.set(-0.16 - Math.max(0, sweep) * 0.14, liftY, -0.28 - reach * 0.13);
        this.leftSwimArm.rotation.set(-0.18 + reach * 0.22, 0.24 + sweep * 0.42, 0.12);
        this.rightSwimArm.position.set(0.16 + Math.max(0, sweep) * 0.14, liftY, -0.28 - reach * 0.13);
        this.rightSwimArm.rotation.set(-0.18 + reach * 0.22, -0.24 - sweep * 0.42, -0.12);
      }
    }
  }

  dispose(): void {
    const mats = new Set<THREE.Material>();
    const texs = new Set<THREE.Texture>();
    const geos = new Set<THREE.BufferGeometry>();
    this.root.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        geos.add(obj.geometry);
        const mList = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of mList) {
          mats.add(m);
          const std = m as THREE.MeshStandardMaterial;
          if (std.map) texs.add(std.map);
        }
      }
    });
    for (const g of geos) g.dispose();
    for (const m of mats) m.dispose();
    for (const t of texs) t.dispose();
    this.root.parent?.remove(this.root);
  }
}

export interface FirstPersonLegsParams {
  x: number;
  y: number;
  z: number;
  yaw: number;
  horizSpeed: number;
  vy: number;
  grounded: boolean;
  stance: 'stand' | 'crouch' | 'prone';
  isSprinting: boolean;
  onLadder: boolean;
  ladderPhase: number;
  isSwimming: boolean;
  swimPhase: number;
  gaitPhase: number;
  mountedBicycle: boolean;
  bikePedalPhase: number;
  /** Sampled real terrain/floor surface Y beneath boots so legs NEVER hover on slopes/slabs */
  footGroundY?: number | null;
  creativeFlying?: boolean;
  dt: number;
}

/**
 * Grounded First-Person 3D Survivor Legs, Waist & Boots Rig
 *
 * Connected seamlessly from lower frontier coat & leather belt through hips, thighs,
 * knees, shins, and boots, dynamically anchored onto the sampled surface directly
 * beneath the player's feet with a subtle boot contact shadow so legs never float.
 */
export class FirstPersonLegsRig {
  readonly group = new THREE.Group();
  private readonly pelvis = new THREE.Group();
  private readonly leftHip = new THREE.Group();
  private readonly rightHip = new THREE.Group();
  private readonly leftKnee = new THREE.Group();
  private readonly rightKnee = new THREE.Group();
  private readonly groundShadow: THREE.Mesh;
  private readonly mats: THREE.Material[] = [];

  private smoothYaw = 0;
  private smoothFootY = 0;
  private hasInitFootY = false;
  private leftHipAngle = 0;
  private rightHipAngle = 0;
  private leftKneeAngle = 0;
  private rightKneeAngle = 0;
  private crouchBlend = 0;
  private airBlend = 0;

  constructor(scene: THREE.Scene) {
    const makePixelCloth = (rgb: [number, number, number], variance: number, seed: number) => {
      const c = document.createElement('canvas');
      c.width = 16;
      c.height = 16;
      const ctx = c.getContext('2d')!;
      let s = seed | 0;
      const rnd = () => {
        s = (Math.imul(s, 1664525) + 1013904223) | 0;
        return ((s >>> 0) % 1000) / 1000;
      };
      for (let py = 0; py < 16; py++) {
        for (let px = 0; px < 16; px++) {
          const weave = (py & 1) === 0 ? 4 : -4;
          const n = Math.round((rnd() - 0.5) * variance * 2) + weave;
          const r = Math.max(0, Math.min(255, rgb[0] + n));
          const g = Math.max(0, Math.min(255, rgb[1] + n));
          const b = Math.max(0, Math.min(255, rgb[2] + n));
          ctx.fillStyle = `rgb(${r},${g},${b})`;
          ctx.fillRect(px, py, 1, 1);
        }
      }
      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.magFilter = THREE.NearestFilter;
      tex.minFilter = THREE.NearestMipmapLinearFilter;
      const m = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9, metalness: 0.04 });
      this.mats.push(m);
      return m;
    };

    const coatMat = makePixelCloth([84, 62, 44], 10, 710);
    const denimMat = makePixelCloth([56, 70, 84], 10, 711);
    const beltMat = makePixelCloth([52, 36, 24], 8, 712);
    const buckleMat = makePixelCloth([166, 146, 98], 8, 715);
    const bootMat = makePixelCloth([58, 41, 28], 10, 713);
    const soleMat = makePixelCloth([28, 26, 24], 6, 714);

    const makeBox = (w: number, h: number, d: number, mat: THREE.Material) => {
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
      mesh.castShadow = false;
      mesh.receiveShadow = true;
      return mesh;
    };

    // Connected torso/waist/pelvis core positioned naturally beneath & slightly behind eye pivot so
    // looking straight down (pitch = -1.52) NEVER shows floating/detached legs OR clips into the viewmodel!
    // Exact vertical chain: pelvisY (0.90) -> hip (-0.03) -> thigh (-0.43) -> knee -> boot sole bottom (-0.44) => 0.00m flush!
    this.pelvis.position.set(0, 0.90, -0.16);

    // Tapered upper waist / coat body rising smoothly upward to chest height behind eye pivot (zero hollow gap!)
    const upperWaist = makeBox(0.30, 0.28, 0.16, coatMat);
    upperWaist.position.set(0, 0.30, -0.025);
    this.pelvis.add(upperWaist);

    const lowerTorso = makeBox(0.32, 0.20, 0.19, coatMat);
    lowerTorso.position.set(0, 0.11, -0.01);
    this.pelvis.add(lowerTorso);

    const belt = makeBox(0.33, 0.068, 0.20, beltMat);
    belt.position.set(0, 0.005, -0.008);
    this.pelvis.add(belt);

    const buckle = makeBox(0.065, 0.056, 0.03, buckleMat);
    buckle.position.set(0, 0.005, 0.094);
    this.pelvis.add(buckle);

    const pelvisBlock = makeBox(0.31, 0.14, 0.185, denimMat);
    pelvisBlock.position.set(0, -0.055, 0);
    this.pelvis.add(pelvisBlock);

    const buildLeg = (hipGroup: THREE.Group, kneeGroup: THREE.Group, sideX: number) => {
      hipGroup.position.set(sideX, -0.03, 0.0);
      const thigh = makeBox(0.148, 0.46, 0.165, denimMat);
      thigh.position.set(0, -0.21, 0);
      hipGroup.add(thigh);

      kneeGroup.position.set(0, -0.43, 0);
      const shin = makeBox(0.134, 0.34, 0.15, denimMat);
      shin.position.set(0, -0.16, 0);
      kneeGroup.add(shin);

      const bootUpper = makeBox(0.146, 0.12, 0.23, bootMat);
      bootUpper.position.set(0, -0.355, 0.045);
      kneeGroup.add(bootUpper);

      const bootSole = makeBox(0.154, 0.036, 0.25, soleMat);
      bootSole.position.set(0, -0.422, 0.048);
      kneeGroup.add(bootSole);

      hipGroup.add(kneeGroup);
      this.pelvis.add(hipGroup);
    };

    buildLeg(this.leftHip, this.leftKnee, -0.084);
    buildLeg(this.rightHip, this.rightKnee, 0.084);
    this.group.add(this.pelvis);

    // Subtle soft radial contact shadow beneath boots with polygonOffset (zero Z-fighting!)
    const shadowMat = new THREE.MeshBasicMaterial({
      color: 0x090b0c,
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -2,
    });
    this.mats.push(shadowMat);
    this.groundShadow = new THREE.Mesh(new THREE.CircleGeometry(0.24, 14), shadowMat);
    this.groundShadow.rotation.x = -Math.PI * 0.5;
    this.groundShadow.position.set(0, 0.016, -0.12);
    this.group.add(this.groundShadow);

    scene.add(this.group);
  }

  update(p: FirstPersonLegsParams): void {
    const dt = Math.min(0.05, Math.max(0.001, p.dt));
    // Hide while prone, flying in Creative mode, or mounted on bicycle (bike view locks forward)
    this.group.visible = p.stance !== 'prone' && !p.creativeFlying && !p.mountedBicycle;
    if (!this.group.visible) return;

    // Smooth yaw follow so turning feels grounded like HL2/DayZ body inertia
    let yawDiff = p.yaw - this.smoothYaw;
    while (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
    while (yawDiff < -Math.PI) yawDiff += Math.PI * 2;
    this.smoothYaw += yawDiff * (1 - Math.exp(-18 * dt));

    // Anchor boots directly to real ground/slab surface when grounded (eliminates ALL floating!)
    const desiredFootY = p.grounded && p.footGroundY != null ? Math.min(p.y + 0.04, Math.max(p.y - 0.35, p.footGroundY)) : p.y;
    if (!this.hasInitFootY || Math.abs(desiredFootY - this.smoothFootY) > 1.5) {
      this.smoothFootY = desiredFootY;
      this.hasInitFootY = true;
    } else {
      this.smoothFootY += (desiredFootY - this.smoothFootY) * (1 - Math.exp(-22 * dt));
    }

    this.group.position.set(p.x, this.smoothFootY, p.z);
    // Align forward (+Z in rig local space) with camera facing direction (-sin(yaw), -cos(yaw))
    this.group.rotation.set(0, this.smoothYaw + Math.PI, 0);
    this.groundShadow.visible = p.grounded && !p.isSwimming && !p.onLadder;

    const targetCrouch = p.stance === 'crouch' ? 1 : 0;
    this.crouchBlend += (targetCrouch - this.crouchBlend) * (1 - Math.exp(-12 * dt));
    const targetAir = !p.grounded && !p.onLadder && !p.mountedBicycle && !p.isSwimming ? 1 : 0;
    this.airBlend += (targetAir - this.airBlend) * (1 - Math.exp(-10 * dt));

    let tLHip = 0;
    let tRHip = 0;
    let tLKnee = 0;
    let tRKnee = 0;
    let pelvisY = 0.90 - this.crouchBlend * 0.24;
    let pelvisZ = -0.16 - this.crouchBlend * 0.06;

    if (p.onLadder) {
      // Alternating rung-stepping climb animation
      const lStep = Math.sin(p.ladderPhase);
      const rStep = -lStep;
      pelvisZ = -0.15;
      tLHip = -0.35 - Math.max(0, lStep) * 0.55;
      tRHip = -0.35 - Math.max(0, rStep) * 0.55;
      tLKnee = 0.38 + Math.max(0, lStep) * 0.65;
      tRKnee = 0.38 + Math.max(0, rStep) * 0.65;
    } else if (p.isSwimming) {
      // Flutter kick while swimming
      const kick = Math.sin(p.swimPhase * 2.2) * 0.45;
      tLHip = 0.35 + kick;
      tRHip = 0.35 - kick;
      tLKnee = 0.22 + Math.max(0, -kick) * 0.4;
      tRKnee = 0.22 + Math.max(0, kick) * 0.4;
    } else {
      // Ground locomotion (idle, walk, jog/sprint) + crouch + airborne jump tuck
      const speedNorm = Math.min(1.25, p.horizSpeed / 4.2);
      const strideAmp = (p.isSprinting ? 0.66 : 0.44) * Math.min(1, speedNorm);
      const swing = Math.sin(p.gaitPhase) * strideAmp;
      const liftL = Math.max(0, Math.cos(p.gaitPhase)) * strideAmp;
      const liftR = Math.max(0, -Math.cos(p.gaitPhase)) * strideAmp;

      // Ground gait angles (negative hip X swings thigh forward +Z; positive knee X bends calf back)
      tLHip = -swing - this.crouchBlend * 0.52;
      tRHip = swing - this.crouchBlend * 0.52;
      tLKnee = liftL * 0.92 + this.crouchBlend * 0.96;
      tRKnee = liftR * 0.92 + this.crouchBlend * 0.96;

      // Jump / airborne leg tuck
      if (this.airBlend > 0.01) {
        const riseTuck = p.vy > 0 ? 0.48 : 0.24;
        tLHip = tLHip * (1 - this.airBlend) + (-riseTuck - 0.12) * this.airBlend;
        tRHip = tRHip * (1 - this.airBlend) + (-riseTuck + 0.1) * this.airBlend;
        tLKnee = tLKnee * (1 - this.airBlend) + (riseTuck * 1.4) * this.airBlend;
        tRKnee = tRKnee * (1 - this.airBlend) + (riseTuck * 1.1) * this.airBlend;
      }
    }

    const blend = 1 - Math.exp(-15 * dt);
    this.leftHipAngle += (tLHip - this.leftHipAngle) * blend;
    this.rightHipAngle += (tRHip - this.rightHipAngle) * blend;
    this.leftKneeAngle += (tLKnee - this.leftKneeAngle) * blend;
    this.rightKneeAngle += (tRKnee - this.rightKneeAngle) * blend;

    this.pelvis.position.set(0, pelvisY, pelvisZ);
    this.leftHip.rotation.x = this.leftHipAngle;
    this.rightHip.rotation.x = this.rightHipAngle;
    this.leftKnee.rotation.x = this.leftKneeAngle;
    this.rightKnee.rotation.x = this.rightKneeAngle;
  }

  dispose(): void {
    this.group.parent?.remove(this.group);
    for (const m of this.mats) m.dispose();
  }
}