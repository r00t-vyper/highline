/**
 * Physical First-Person Arms-on-Guns, Tools, Bow, Ladder, Swimming & Off-Hand Light Viewmodel Rig
 *
 * - Crisp 16x16 pixel-art procedural textures on steel, walnut, olive polymer, sleeves & leather gloves.
 * - Uses the SAME first-person survival arm/sleeve/glove model from swimming/ladder climbing,
 *   ergonomically positioned holding EVERY firearm, bow, melee tool, block, and empty hand!
 * - Supports all 13 hero weapons + all 9 melee/tools (Empty Hand, Crowbar, Hatchet, Fire Axe,
 *   Spiked Bat, Machete, Pickaxe, Shovel, Handsaw) + Build Block (8x13 104-tile atlas) + Medkit.
 * - Animations: Sprint low-ready, Hold-to-charge cleave, Bow draw + arrow pullback, Handsaw rhythmic
 *   push-pull sawing, Multi-stage reload, Alternating ladder climb, Breaststroke swim, and [L] off-hand light.
 */

import * as THREE from 'three';
import { HandheldLightId } from '../sim/progression';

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
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  return tex;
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
  private muzzleFlashTimer = 0;
  private sawPhase = 0;
  private minePhase = 0;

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

    // --- 6. M4A1 5.56mm Guard Carbine ---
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

    // --- Builder Block (104-tile 8x13 atlas) ---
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
      axe,
      build,
      medkit,
      bicycle: bikeBars,
    };

    // Ergonomic per-weapon Arm Grip Poses!
    const riflePose: ArmGripPose = {
      rightPos: [0.05, -0.09, 0.18],
      rightRot: [0.18, -0.18, 0.08],
      leftPos: [-0.075, -0.075, -0.11],
      leftRot: [0.22, 0.44, -0.18],
      leftVisible: true,
      adsY: -0.066,
    };
    const shotgunPose: ArmGripPose = {
      rightPos: [0.05, -0.095, 0.19],
      rightRot: [0.16, -0.16, 0.08],
      leftPos: [-0.07, -0.065, -0.16],
      leftRot: [0.2, 0.42, -0.14],
      leftVisible: true,
      adsY: -0.056,
    };
    const pistolPose: ArmGripPose = {
      rightPos: [0.03, -0.11, 0.13],
      rightRot: [0.24, -0.14, 0.05],
      leftPos: [-0.045, -0.125, 0.12],
      leftRot: [0.26, 0.28, -0.08],
      leftVisible: true,
      adsY: -0.048,
    };
    const oneHandToolPose: ArmGripPose = {
      rightPos: [0.03, -0.15, -0.04],
      rightRot: [0.34, -0.12, 0.06],
      leftPos: [-0.28, -0.22, 0.04],
      leftRot: [0.1, 0.25, 0],
      leftVisible: false,
      adsY: -0.07,
    };
    const twoHandToolPose: ArmGripPose = {
      rightPos: [0.04, -0.15, -0.03],
      rightRot: [0.32, -0.15, 0.08],
      leftPos: [-0.05, -0.19, -0.01],
      leftRot: [0.36, 0.34, -0.12],
      leftVisible: true,
      adsY: -0.07,
    };

    this.armPoses = {
      empty_hand: {
        rightPos: [0.06, -0.16, -0.02],
        rightRot: [0.14, -0.2, 0.08],
        leftPos: [-0.36, -0.16, -0.02],
        leftRot: [0.14, 0.2, -0.08],
        leftVisible: true,
        adsY: -0.12,
      },
      rifle_3006: { ...riflePose, adsY: -0.068 },
      carbine_300blk: { ...riflePose, adsY: -0.064 },
      shotgun_12ga: shotgunPose,
      lever_3030: { ...riflePose, adsY: -0.052 },
      revolver_357: pistolPose,
      carbine_556: { ...riflePose, adsY: -0.066 },
      pistol_9mm: pistolPose,
      mp5_smg: { ...riflePose, leftPos: [-0.07, -0.075, -0.14], adsY: -0.056 },
      dbl_12ga: shotgunPose,
      trail_22lr: { ...riflePose, adsY: -0.032 },
      trench_1897: shotgunPose,
      akm_762: { ...riflePose, leftPos: [-0.075, -0.072, -0.13], adsY: -0.055 },
      hunting_bow: {
        rightPos: [0.02, -0.02, 0.04],
        rightRot: [0.08, -0.35, 0.12],
        leftPos: [-0.14, -0.06, -0.11],
        leftRot: [0.12, 0.18, -0.06],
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
        rightRot: [0.18, -0.1, 0.04],
        leftPos: [-0.26, -0.18, 0.02],
        leftRot: [0.1, 0.25, 0],
        leftVisible: false,
        adsY: -0.07,
      },
      axe: twoHandToolPose,
      build: {
        rightPos: [0.06, -0.12, -0.09],
        rightRot: [0.22, -0.25, 0.1],
        leftPos: [-0.09, -0.12, -0.09],
        leftRot: [0.22, 0.25, -0.1],
        leftVisible: true,
        adsY: -0.07,
      },
      medkit: {
        rightPos: [0.05, -0.12, -0.09],
        rightRot: [0.22, -0.22, 0.08],
        leftPos: [-0.08, -0.12, -0.09],
        leftRot: [0.22, 0.22, -0.08],
        leftVisible: true,
        adsY: -0.07,
      },
      bicycle: {
        rightPos: [0.18, -0.06, -0.08],
        rightRot: [0.2, -0.15, 0.1],
        leftPos: [-0.18, -0.06, -0.08],
        leftRot: [0.2, 0.15, -0.1],
        leftVisible: true,
        adsY: 0,
      },
    };

    for (const grp of Object.values(this.models)) {
      grp.visible = false;
      this.weaponPivot.add(grp);
    }
    this.models[this.activeMode].visible = true;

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
    const cols = 8;
    const rows = 13; // Synced to 104-tile .wytex atlas!
    const col = tileId % cols;
    const row = Math.floor(tileId / cols);
    const pad = 0.002;
    const u0 = col / cols + pad;
    const u1 = (col + 1) / cols - pad;
    const v0 = row / rows + pad;
    const v1 = (row + 1) / rows - pad;

    const uvAttr = this.buildCube.geometry.getAttribute('uv') as THREE.BufferAttribute;
    for (let f = 0; f < 6; f++) {
      const base = f * 4;
      uvAttr.setXY(base + 0, u0, v0);
      uvAttr.setXY(base + 1, u1, v0);
      uvAttr.setXY(base + 2, u0, v1);
      uvAttr.setXY(base + 3, u1, v1);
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

  triggerSwing(): void {
    this.swingAlpha = 1.0;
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
    } = params;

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

    this.swimAlpha += ((isSwimming ? 1 : 0) - this.swimAlpha) * (1 - Math.exp(-7 * dt));
    this.ladderAlpha += ((onLadder && !isSwimming ? 1 : 0) - this.ladderAlpha) * (1 - Math.exp(-9 * dt));
    this.sprintAlpha += ((isSprinting && !ads && !isSwimming && !onLadder ? 1 : 0) - this.sprintAlpha) * (1 - Math.exp(-8 * dt));

    const targetAds = ads && isFirearm && !isSwimming && !onLadder && reloadAlpha <= 0 ? 1 : 0;
    this.adsAlpha += (targetAds - this.adsAlpha) * (1 - Math.exp(-14 * dt));

    const barrelReach = isFirearm && this.activeMode !== 'hunting_bow' ? 0.78 : 0.0;
    const targetTuck =
      barrelReach > 0 && wallDistanceM < barrelReach
        ? Math.max(0, Math.min(1, (barrelReach - wallDistanceM) / 0.45))
        : 0;
    this.coverTuck += (targetTuck - this.coverTuck) * (1 - Math.exp(-14 * dt));

    this.recoilZ *= Math.exp(-13 * dt);
    this.recoilPitch *= Math.exp(-11 * dt);
    if (this.swingAlpha > 0) this.swingAlpha = Math.max(0, this.swingAlpha - dt * 3.8);

    if (sawingActive) this.sawPhase += dt * 15.5;
    else this.sawPhase *= Math.exp(-10 * dt);

    if (miningActive) this.minePhase += dt * 11.5;
    else this.minePhase *= Math.exp(-10 * dt);

    if (this.muzzleFlashTimer > 0) {
      this.muzzleFlashTimer -= dt;
      if (this.muzzleFlashTimer <= 0) this.muzzleFlash.visible = false;
    }

    const pose = this.armPoses[this.activeMode];
    const hideHands = Math.max(this.swimAlpha, this.ladderAlpha);

    // Organic gait & heart-rate breathing sway (smoothed during sprint to avoid harsh jitter)
    const adsDamp = 1 - this.adsAlpha * 0.82;
    const sprintBobDamp = 1 - this.sprintAlpha * 0.35;
    const bobX = bobOffsetX * 0.36 * adsDamp * sprintBobDamp;
    const bobY = bobOffsetY * 0.30 * adsDamp * sprintBobDamp;
    const hrMult = 1 + Math.max(0, (heartRateBpm - 70) / 88);
    const breathY = Math.sin(timeSec * 1.45) * 0.0028 * hrMult * (1 - this.adsAlpha * 0.55);
    const breathX = Math.cos(timeSec * 0.85) * 0.0022 * hrMult * (1 - this.adsAlpha * 0.55);

    const hipX = 0.21;
    const hipY = -0.19;
    const hipZ = -0.36;
    const adsX = 0.0;
    const adsY = pose.adsY;
    const adsZ = -0.24;

    let px = hipX + (adsX - hipX) * this.adsAlpha + bobX + breathX;
    let py = hipY + (adsY - hipY) * this.adsAlpha + bobY + breathY - hideHands * 0.36;
    let pz = hipZ + (adsZ - hipZ) * this.adsAlpha + this.recoilZ;

    // Controlled sprint carry pose (no exaggerated snapping or crowbar twisting)
    const spX = isFirearm ? -0.045 : -0.025;
    const spY = isFirearm ? -0.05 : -0.032;
    const spZ = isFirearm ? 0.025 : 0.015;
    px += this.sprintAlpha * spX;
    py += this.sprintAlpha * spY;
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

    // Mining progressive chip rhythm!
    const mineStroke = miningActive ? Math.max(0, Math.sin(this.minePhase)) * 0.65 : 0;

    pz += this.coverTuck * 0.16;
    py -= this.coverTuck * 0.06;

    const swingArc = Math.sin(this.swingAlpha * Math.PI);
    const spRotX = isFirearm ? -0.13 : -0.06;
    const spRotY = isFirearm ? 0.24 : 0.08;
    const spRotZ = isFirearm ? 0.06 : 0.03;

    const rotX =
      this.recoilPitch +
      this.coverTuck * 0.58 -
      swingArc * 0.95 -
      mineStroke -
      hideHands * 0.55 +
      this.sprintAlpha * spRotX +
      chargeAlpha * 0.52 -
      reloadArc * 0.32;
    const rotY =
      -this.coverTuck * 0.42 +
      swingArc * 0.28 +
      this.sprintAlpha * spRotY +
      reloadArc * 0.35;
    const rotZ =
      -leanAmount * 0.12 +
      bobRoll * 1.15 * adsDamp * sprintBobDamp +
      this.coverTuck * 0.18 +
      this.sprintAlpha * spRotZ +
      reloadArc * 0.42;

    this.weaponPivot.position.set(px, py, pz);
    this.weaponPivot.rotation.set(rotX, rotY, rotZ);
    this.weaponPivot.visible = hideHands < 0.82 && !scopedHideViewmodel;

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
    this.offhandLightGroup.visible = showOffLight;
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

    // Swimming Breaststroke OR Alternating Ladder Climbing Arms
    this.swimHandsGroup.visible = hideHands > 0.08;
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
}
