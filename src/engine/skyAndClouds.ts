/**
 * Atmospheric Skybox Dome, Sculpted Volumetric Voxel Clouds, 8-Phase Moon & Frontier Lighting
 *
 * - Procedural atmospheric gradient sky dome with solar disc, twilight horizon band, twinkling stars,
 *   and 8-phase Wyoming moon disc (`uMoonPhaseIdx`, `uMoonIllum`, `uNightFactor`).
 * - Sculpted multi-tiered volumetric voxel clouds that wrap seamlessly around the infinite world.
 * - Full support for all 9 WeatherPreset lighting/fog states: clear (gritty dusk), dawn, noon, fog,
 *   chinook, squall, blizzard, night, and eerie full_moon!
 */

import * as THREE from 'three';
import { MoonPhaseInfo } from '../sim/progression';
import { ClimateState } from '../sim/worldGen';

const _skyScratchColor = new THREE.Color();

interface CloudPuff {
  ox: number;
  oy: number;
  oz: number;
  sx: number;
  sy: number;
  sz: number;
  isTop: boolean;
}

interface CloudCluster {
  x: number;
  y: number;
  z: number;
  speedMult: number;
  topPuffs: CloudPuff[];
  basePuffs: CloudPuff[];
}

const _cloudMat4 = new THREE.Matrix4();
const _cloudPos = new THREE.Vector3();
const _cloudScale = new THREE.Vector3();
const _cloudQuat = new THREE.Quaternion();

export type CloudQuality = 'off' | 'low' | 'medium' | 'high';

export class WyomingSkyAndClouds {
  readonly skyMesh: THREE.Mesh;
  readonly cloudGroup = new THREE.Group();
  private readonly skyUniforms: {
    uZenithColor: { value: THREE.Color };
    uHorizonColor: { value: THREE.Color };
    uGroundColor: { value: THREE.Color };
    uSunDir: { value: THREE.Vector3 };
    uSunColor: { value: THREE.Color };
    uMoonDir: { value: THREE.Vector3 };
    uNightFactor: { value: number };
    uMoonIllum: { value: number };
    uMoonPhaseIdx: { value: number };
    uTime: { value: number };
    uStarVisibility: { value: number };
  };
  private readonly clouds: CloudCluster[] = [];
  private readonly cloudTopMat: THREE.MeshStandardMaterial;
  private readonly cloudBaseMat: THREE.MeshStandardMaterial;
  private readonly cloudTopInst: THREE.InstancedMesh;
  private readonly cloudBaseInst: THREE.InstancedMesh;
  private readonly unitBoxGeo = new THREE.BoxGeometry(1, 1, 1);
  private cloudQuality: CloudQuality = 'high';
  private hasInitialized = false;
  private skyElapsed = 0;
  private cloudFlushAccum = 0;

  constructor(scene: THREE.Scene) {
    this.skyUniforms = {
      uZenithColor: { value: new THREE.Color(0x4c6b88) },
      uHorizonColor: { value: new THREE.Color(0x9eacb4) },
      uGroundColor: { value: new THREE.Color(0x94a3ab) },
      uSunDir: { value: new THREE.Vector3(0.68, 0.48, -0.55).normalize() },
      uSunColor: { value: new THREE.Color(0xf2ead9) },
      uMoonDir: { value: new THREE.Vector3(-0.68, -0.48, 0.55).normalize() },
      uNightFactor: { value: 0.0 },
      uMoonIllum: { value: 0.5 },
      uMoonPhaseIdx: { value: 4 },
      uTime: { value: 0.0 },
      uStarVisibility: { value: 0.0 },
    };

    const skyMat = new THREE.ShaderMaterial({
      uniforms: this.skyUniforms,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      vertexShader: `
        varying vec3 vWorldDir;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldDir = normalize(position);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 uZenithColor;
        uniform vec3 uHorizonColor;
        uniform vec3 uGroundColor;
        uniform vec3 uSunDir;
        uniform vec3 uSunColor;
        uniform vec3 uMoonDir;
        uniform float uNightFactor;
        uniform float uMoonIllum;
        uniform float uMoonPhaseIdx;
        uniform float uTime;
        uniform float uStarVisibility;
        varying vec3 vWorldDir;

        float starHash(vec3 p) {
          p = fract(p * 0.3183099 + 0.1);
          p *= 17.0;
          return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
        }

        void main() {
          vec3 dir = normalize(vWorldDir);
          float h = dir.y;
          vec3 col;
          if (h >= 0.0) {
            float t = pow(clamp(h, 0.0, 1.0), 0.52);
            col = mix(uHorizonColor, uZenithColor, t);
            float band = exp(-abs(h) * 8.5);
            col = mix(col, uHorizonColor * 1.12, band * 0.42);
          } else {
            float t = clamp(-h * 3.0, 0.0, 1.0);
            col = mix(uHorizonColor, uGroundColor, t);
          }

          // Realistic Solar Disc, Atmospheric Mie Scatter & Sunset/Sunrise Horizon Glow
          vec3 sDir = normalize(uSunDir);
          float sunAbove = smoothstep(-0.08, 0.08, sDir.y);
          float sunDot = max(dot(dir, sDir), 0.0);
          float lowSun = smoothstep(0.32, -0.04, sDir.y) * smoothstep(-0.18, 0.02, sDir.y);
          float twilightScatter = pow(sunDot, 3.0) * exp(-abs(h) * 5.2) * lowSun * 0.58;
          col += vec3(0.95, 0.48, 0.24) * twilightScatter;

          float halo = pow(sunDot, 10.0) * 0.44 * sunAbove * (1.0 - uNightFactor * 0.7);
          float corona = pow(sunDot, 96.0) * 0.72 * sunAbove;
          float core = smoothstep(0.9980, 0.9992, sunDot) * 1.85 * sunAbove;
          col += uSunColor * (halo + corona + core);

          // Rich Multi-Magnitude Twinkling Wyoming Night Starfield + Subtle Milky Way Band
          if (h > 0.02 && uStarVisibility > 0.04) {
            float elevFade = smoothstep(0.02, 0.24, h) * uStarVisibility;
            // Subtle galactic Milky Way ribbon arcing overhead
            float galPlane = abs(dot(dir, normalize(vec3(0.54, 0.42, -0.73))));
            float milky = exp(-galPlane * galPlane * 16.0) * 0.075 * elevFade;
            float dust = starHash(floor(dir * 26.0)) * 0.5 + 0.5;
            col += vec3(0.42, 0.50, 0.68) * milky * dust;

            // Layer 1: Primary bright navigational stars (colored warm/cool + gentle atmospheric scintillation)
            vec3 cellA = floor(dir * 135.0);
            float stA = starHash(cellA);
            if (stA > 0.986) {
              float mag = pow((stA - 0.986) / 0.014, 1.35);
              float twinkle = 0.72 + 0.28 * sin(uTime * (2.2 + fract(stA * 91.7) * 3.8) + stA * 628.0);
              vec3 starTint = mix(vec3(0.76, 0.86, 1.0), vec3(1.0, 0.90, 0.74), fract(stA * 37.3));
              col += starTint * mag * twinkle * elevFade * 1.15;
            }
            // Layer 2: Crisp fine star dust across dark sky
            vec3 cellB = floor(dir * 240.0);
            float stB = starHash(cellB + 11.3);
            if (stB > 0.990) {
              float magB = (stB - 0.990) / 0.010;
              float twinkleB = 0.78 + 0.22 * sin(uTime * 3.1 + stB * 412.0);
              col += vec3(0.84, 0.89, 0.98) * magB * twinkleB * elevFade * 0.68;
            }
          }

          // Accurate 180-deg Opposite Phased Moon Disc, Lunar Maria Texture & Silver Atmospheric Glow
          vec3 mDir = normalize(uMoonDir);
          float moonAbove = smoothstep(-0.06, 0.06, mDir.y);
          float moonDot = max(dot(dir, mDir), 0.0);
          float moonHalo = pow(moonDot, 18.0) * (0.14 + uMoonIllum * 0.26) * max(0.18, uNightFactor) * moonAbove;
          float moonDisc = smoothstep(0.9980, 0.9988, moonDot) * moonAbove;
          if (moonDisc > 0.01 && h > -0.02) {
            vec3 upRef = abs(mDir.y) > 0.95 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0);
            vec3 rightAxis = normalize(cross(upRef, mDir));
            vec3 upAxis = normalize(cross(mDir, rightAxis));
            vec2 mUv = vec2(dot(dir - mDir, rightAxis), dot(dir - mDir, upAxis)) / 0.056;
            float phaseNorm = uMoonPhaseIdx / 4.0 - 1.0; // -1 new .. 0 full .. +1 waning
            float shade = smoothstep(-0.32 + abs(phaseNorm) * 0.84, -0.10 + abs(phaseNorm) * 0.84, mUv.x * (phaseNorm >= 0.0 ? -1.0 : 1.0) + 0.55);
            float litDisc = mix(shade, 1.0, clamp(uMoonIllum * 1.15 - 0.15, 0.0, 1.0));
            // Subtle crisp pixel-like lunar maria craters across the face
            float maria = 0.86 + 0.14 * starHash(floor(vec3(mUv * 7.0, 1.0)));
            vec3 moonCol = mix(vec3(0.78, 0.85, 0.96), vec3(0.96, 0.97, 1.0), uMoonIllum) * maria;
            col = mix(col, moonCol * (0.55 + uNightFactor * 0.85), moonDisc * litDisc);
          }
          col += vec3(0.46, 0.58, 0.76) * moonHalo;

          gl_FragColor = vec4(col, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
    });

    this.skyMesh = new THREE.Mesh(new THREE.SphereGeometry(210, 24, 16), skyMat);
    this.skyMesh.frustumCulled = false;
    scene.add(this.skyMesh);

    this.cloudTopMat = new THREE.MeshLambertMaterial({
      color: 0xdadcd8,
      transparent: true,
      opacity: 0.86,
      depthWrite: false,
      fog: true,
    }) as unknown as THREE.MeshStandardMaterial;
    this.cloudBaseMat = new THREE.MeshLambertMaterial({
      color: 0x6c7a86,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
      fog: true,
    }) as unknown as THREE.MeshStandardMaterial;

    const cloudCount = 24;
    let totalTop = 0;
    let totalBase = 0;
    for (let i = 0; i < cloudCount; i++) {
      const topPuffs: CloudPuff[] = [];
      const basePuffs: CloudPuff[] = [];

      const s1 = Math.sin(i * 12.9898) * 43758.5453;
      const r1 = s1 - Math.floor(s1);
      const s2 = Math.sin(i * 78.233 + 1.3) * 29873.12;
      const r2 = s2 - Math.floor(s2);
      const s3 = Math.sin(i * 39.42 + 4.7) * 18421.7;
      const r3 = s3 - Math.floor(s3);

      const cx = -40 + r1 * 210;
      const cz = -40 + r2 * 210;
      const cy = 118 + r3 * 34;

      const puffCount = 5 + (i % 4);
      for (let p = 0; p < puffCount; p++) {
        const ang = (p / puffCount) * Math.PI * 2 + r1 * 3;
        const rad = p === 0 ? 0 : 2.8 + ((p * 7) % 5) * 1.1;
        const px = Math.cos(ang) * rad * 1.3;
        const pz = Math.sin(ang) * rad * 0.9;
        const w = (p === 0 ? 9.5 : 5.2 + (p % 3) * 2.0) * (0.85 + r2 * 0.35);
        const d = (p === 0 ? 7.0 : 4.2 + ((p + 1) % 3) * 1.8) * (0.85 + r3 * 0.35);
        const hBase = 1.6 + (p % 2) * 0.7;

        basePuffs.push({ ox: px, oy: 0, oz: pz, sx: w, sy: hBase, sz: d, isTop: false });
        totalBase++;
        topPuffs.push({ ox: px * 0.85, oy: hBase * 0.95, oz: pz * 0.85, sx: w * 0.82, sy: hBase * 1.35, sz: d * 0.82, isTop: true });
        totalTop++;
        if (p < 3) {
          topPuffs.push({ ox: px * 0.65, oy: hBase * 2.0, oz: pz * 0.65, sx: w * 0.52, sy: hBase * 1.25, sz: d * 0.54, isTop: true });
          totalTop++;
        }
      }

      this.clouds.push({
        x: cx,
        y: cy,
        z: cz,
        speedMult: 0.65 + r3 * 0.75,
        topPuffs,
        basePuffs,
      });
    }

    this.cloudBaseInst = new THREE.InstancedMesh(this.unitBoxGeo, this.cloudBaseMat, totalBase);
    this.cloudTopInst = new THREE.InstancedMesh(this.unitBoxGeo, this.cloudTopMat, totalTop);
    this.cloudBaseInst.frustumCulled = false;
    this.cloudTopInst.frustumCulled = false;
    this.cloudBaseInst.castShadow = false;
    this.cloudTopInst.castShadow = false;
    this.cloudBaseInst.receiveShadow = false;
    this.cloudTopInst.receiveShadow = false;
    this.cloudBaseInst.renderOrder = -2;
    this.cloudTopInst.renderOrder = -1;
    this.cloudGroup.add(this.cloudBaseInst, this.cloudTopInst);
    this.flushCloudInstances();

    scene.add(this.cloudGroup);
  }

  setCloudQuality(quality: CloudQuality): void {
    this.cloudQuality = quality;
    this.cloudGroup.visible = quality !== 'off';
    this.flushCloudInstances();
  }

  private flushCloudInstances(): void {
    const stride = this.cloudQuality === 'low' ? 3 : this.cloudQuality === 'medium' ? 2 : 1;
    let ti = 0;
    let bi = 0;
    for (let ci = 0; ci < this.clouds.length; ci++) {
      if (ci % stride !== 0) continue;
      const c = this.clouds[ci];
      for (let i = 0; i < c.basePuffs.length; i++) {
        const p = c.basePuffs[i];
        _cloudPos.set(c.x + p.ox, c.y + p.oy, c.z + p.oz);
        _cloudScale.set(p.sx, p.sy, p.sz);
        _cloudMat4.compose(_cloudPos, _cloudQuat, _cloudScale);
        this.cloudBaseInst.setMatrixAt(bi++, _cloudMat4);
      }
      for (let i = 0; i < c.topPuffs.length; i++) {
        const p = c.topPuffs[i];
        _cloudPos.set(c.x + p.ox, c.y + p.oy, c.z + p.oz);
        _cloudScale.set(p.sx, p.sy, p.sz);
        _cloudMat4.compose(_cloudPos, _cloudQuat, _cloudScale);
        this.cloudTopInst.setMatrixAt(ti++, _cloudMat4);
      }
    }
    this.cloudBaseInst.count = bi;
    this.cloudTopInst.count = ti;
    this.cloudBaseInst.instanceMatrix.needsUpdate = true;
    this.cloudTopInst.instanceMatrix.needsUpdate = true;
  }

  getSunDirection(): THREE.Vector3 {
    return this.skyUniforms.uSunDir.value;
  }

  update(
    dt: number,
    climate: ClimateState,
    cameraPos: THREE.Vector3,
    sunLight: THREE.DirectionalLight,
    hemiLight: THREE.HemisphereLight,
    fog: THREE.FogExp2,
    sceneBg: THREE.Color,
    moonPhase?: MoonPhaseInfo,
  ): void {
    this.skyMesh.position.copy(cameraPos);

    const hr = climate.timeOfDayHours;
    const isBlizz = climate.preset === 'blizzard';
    const isSquall = climate.preset === 'squall';
    const isChinook = climate.preset === 'chinook';
    const isFog = climate.preset === 'fog';
    const isDawn = climate.preset === 'dawn' || (hr >= 5.2 && hr < 7.6);
    const isNoon = climate.preset === 'noon' || (hr >= 9.5 && hr <= 15.2);
    const isNightHour = hr < 5.2 || hr >= 19.6 || climate.preset === 'night' || climate.preset === 'full_moon';
    const isFullMoon = climate.preset === 'full_moon' || Boolean(moonPhase?.isFullMoon);

    this.skyElapsed += dt;
    this.skyUniforms.uTime.value = this.skyElapsed;

    const moonIllum = moonPhase?.illumination ?? (isFullMoon ? 1.0 : 0.45);
    const moonIdx = moonPhase?.phaseIndex ?? (isFullMoon ? 4 : 2);
    const nightWeight = isNightHour
      ? 1.0
      : hr >= 18.0
        ? Math.min(1, (hr - 18.0) / 1.8)
        : hr < 6.4
          ? Math.min(1, (6.4 - hr) / 1.4)
          : 0.0;

    // Cloud/storm/fog attenuation dims night stars authentically during blizzards, squalls & thick fog
    const weatherClearness = isBlizz ? 0.06 : isSquall ? 0.14 : isFog ? 0.25 : 1.0;
    this.skyUniforms.uNightFactor.value = nightWeight;
    this.skyUniforms.uStarVisibility.value = nightWeight * weatherClearness;
    this.skyUniforms.uMoonIllum.value = moonIllum;
    this.skyUniforms.uMoonPhaseIdx.value = moonIdx;

    // True 360° Wyoming Solar Orbit (43°N latitude tilt: East rise at 6:00, Southern Noon apex at 12:30, West set at 19:00)
    // Moon orbits cleanly ~180° opposite the Sun so Moon rises as Sun sets and illuminates the night terrain!
    const orbitAngle = ((hr - 6.0) / 24.0) * Math.PI * 2; // 0 = East horizon, PI/2 = Noon zenith, PI = West horizon, 3PI/2 = Midnight nadir
    const latTilt = 0.42; // 43°N Wyoming southern arc inclination
    const sx = Math.cos(orbitAngle);
    const sy = Math.sin(orbitAngle) * Math.cos(latTilt);
    const sz = Math.sin(orbitAngle) * Math.sin(latTilt) + 0.18;
    this.skyUniforms.uSunDir.value.set(sx, sy, sz).normalize();

    // Moon sits opposite the Sun with slight lunar nodal inclination so full/gibbous moon shines clearly across the sky
    const moonAngle = orbitAngle + Math.PI + (moonIdx - 4) * 0.08;
    const mx = Math.cos(moonAngle);
    const my = Math.sin(moonAngle) * Math.cos(latTilt * 0.85);
    const mz = Math.sin(moonAngle) * Math.sin(latTilt * 0.85) - 0.14;
    this.skyUniforms.uMoonDir.value.set(mx, my, mz).normalize();

    // Quantize shadow-caster light direction gently (every ~2.5 min game time) and keep elevation >= 0.28 rad
    // so distant shadow frustums never slowly rotate/crawl across voxel edges every single frame!
    const qHr = Math.round(hr * 24) / 24;
    const qOrbit = ((qHr - 6.0) / 24.0) * Math.PI * 2;
    const activeOrbit = isNightHour ? qOrbit + Math.PI + (moonIdx - 4) * 0.08 : qOrbit;
    const activeX = Math.cos(activeOrbit);
    const activeY = Math.max(0.28, Math.sin(activeOrbit) * Math.cos(latTilt));
    const activeZ = Math.sin(activeOrbit) * Math.sin(latTilt) + (isNightHour ? -0.14 : 0.18);

    const lx = activeX;
    const ly = activeY;
    const lz = activeZ;

    // True light-view-space texel snapping: project camera focus onto directional light's (right, up, forward) basis
    // and snap right/up to exact shadow-map world texel increments -> zero shadow edge crawl/flicker!
    const lLen = Math.hypot(lx, ly, lz) || 1;
    const fx = lx / lLen;
    const fy = ly / lLen;
    const fz = lz / lLen;
    // right = normalize(cross(worldUp(0,1,0), forward)) = normalize(fz, 0, -fx)
    const rLen = Math.hypot(fz, fx) || 1;
    const rx = fz / rLen;
    const rz = -fx / rLen;
    // up = cross(forward, right)
    const ux = fy * rz;
    const uy = fz * rx - fx * rz;
    const uz = -fy * rx;

    const focusX = cameraPos.x;
    const focusY = Math.max(4, cameraPos.y - 2);
    const focusZ = cameraPos.z;

    const frustumSpan = sunLight.shadow.camera.right - sunLight.shadow.camera.left || 96;
    const mapRes = sunLight.shadow.mapSize.x || 2048;
    const texelWorld = frustumSpan / mapRes;

    const projR = Math.round((focusX * rx + focusZ * rz) / texelWorld) * texelWorld;
    const projU = Math.round((focusX * ux + focusY * uy + focusZ * uz) / texelWorld) * texelWorld;
    const projF = focusX * fx + focusY * fy + focusZ * fz;

    const snapX = rx * projR + ux * projU + fx * projF;
    const snapY = uy * projU + fy * projF;
    const snapZ = rz * projR + uz * projU + fz * projF;

    sunLight.target.position.set(snapX, snapY, snapZ);
    sunLight.position.set(snapX + fx * 92, snapY + fy * 92, snapZ + fz * 92);
    sunLight.target.updateMatrixWorld();
    sunLight.updateMatrixWorld();

    // DayZ-inspired atmospheric palette: desaturated cool overcast slate-blue zenith,
    // misty pale-gray horizon, and subtle exponential distance fog that smoothly veils
    // distant LOD transitions and blinds unloaded chunk edges (~75-120m).
    let zenith = 0x4c6b88;
    let horizon = 0x9eacb4;
    let sunCol = 0xf2ead9;
    let hemiSky = 0x92a8b8;
    let hemiGnd = 0x4c473d;
    let fogHex = 0x94a3ab;
    let fogDensity = 0.0114;
    let sunInt = 2.55;
    let hemiInt = 0.96;
    let topHex = 0xdcded9;
    let baseHex = 0x6c7a86;

    if (isNightHour) {
      zenith = isFullMoon ? 0x0b1420 : 0x060a10;
      horizon = isFullMoon ? 0x1b2733 : 0x10151d;
      sunCol = isFullMoon ? 0x869db8 : 0x55677c;
      hemiSky = isFullMoon ? 0x263547 : 0x151e29;
      hemiGnd = 0x0b0e12;
      fogHex = isFullMoon ? 0x17212b : 0x0d1218;
      fogDensity = isFullMoon ? 0.0145 : 0.0175;
      sunInt = isFullMoon ? 0.82 : 0.34 + moonIllum * 0.30;
      hemiInt = isFullMoon ? 0.36 : 0.24;
      topHex = isFullMoon ? 0x3b4857 : 0x1a212a;
      baseHex = 0x0d1117;
    } else if (isBlizz) {
      zenith = 0x3d4952;
      horizon = 0x6e7980;
      sunCol = 0xa8b5bd;
      hemiSky = 0x6f7d87;
      hemiGnd = 0x363b3e;
      fogHex = 0x677279;
      fogDensity = 0.024;
      sunInt = 1.02;
      hemiInt = 0.64;
      topHex = 0x7e888f;
      baseHex = 0x464f56;
    } else if (isSquall) {
      zenith = 0x1a232b;
      horizon = 0x37424b;
      sunCol = 0x788894;
      hemiSky = 0x44525e;
      hemiGnd = 0x1f201e;
      fogHex = 0x333e47;
      fogDensity = 0.0175;
      sunInt = 0.84;
      hemiInt = 0.50;
      topHex = 0x424b52;
      baseHex = 0x20272e;
    } else if (isFog) {
      zenith = 0x535d61;
      horizon = 0x868f92;
      sunCol = 0xc9ceca;
      hemiSky = 0x7c868a;
      hemiGnd = 0x3a3e3f;
      fogHex = 0x7f888b;
      fogDensity = 0.0265;
      sunInt = 1.10;
      hemiInt = 0.68;
      topHex = 0x8f979a;
      baseHex = 0x586167;
    } else if (isDawn) {
      zenith = 0x344659;
      horizon = 0x9e7a64;
      sunCol = 0xdfb184;
      hemiSky = 0x6e7f8e;
      hemiGnd = 0x362d26;
      fogHex = 0x7e6d61;
      fogDensity = 0.0128;
      sunInt = 1.95;
      hemiInt = 0.68;
      topHex = 0xbe9b82;
      baseHex = 0x474852;
    } else if (isNoon) {
      zenith = 0x48657f;
      horizon = 0x95a4aa;
      sunCol = 0xf0e5d0;
      hemiSky = 0x869aa8;
      hemiGnd = 0x433e34;
      fogHex = 0x8e9da3;
      fogDensity = 0.0108;
      sunInt = 2.65;
      hemiInt = 0.92;
      topHex = 0xdcded9;
      baseHex = 0x697682;
    } else if (isChinook) {
      zenith = 0x374b5e;
      horizon = 0x96765d;
      sunCol = 0xdba77a;
      hemiSky = 0x6b7e8d;
      hemiGnd = 0x383028;
      fogHex = 0x7a6a5e;
      fogDensity = 0.0122;
      sunInt = 2.08;
      hemiInt = 0.72;
      topHex = 0xb5957e;
      baseHex = 0x4c4747;
    }

    const lerpRate = this.hasInitialized ? Math.min(1, dt * 1.4) : 1.0;
    this.hasInitialized = true;
    const tmpCol = _skyScratchColor;
    this.skyUniforms.uZenithColor.value.lerp(tmpCol.setHex(zenith), lerpRate);
    this.skyUniforms.uHorizonColor.value.lerp(tmpCol.setHex(horizon), lerpRate);
    this.skyUniforms.uGroundColor.value.lerp(tmpCol.setHex(fogHex), lerpRate);
    this.skyUniforms.uSunColor.value.lerp(tmpCol.setHex(sunCol), lerpRate);

    sunLight.color.lerp(tmpCol.setHex(sunCol), lerpRate);
    sunLight.intensity += (sunInt - sunLight.intensity) * lerpRate;
    hemiLight.color.lerp(tmpCol.setHex(hemiSky), lerpRate);
    hemiLight.groundColor.lerp(tmpCol.setHex(hemiGnd), lerpRate);
    hemiLight.intensity += (hemiInt - hemiLight.intensity) * lerpRate;

    sceneBg.lerp(tmpCol.setHex(fogHex), lerpRate);
    fog.color.copy(sceneBg);
    fog.density += (fogDensity - fog.density) * lerpRate;

    this.cloudTopMat.color.lerp(tmpCol.setHex(topHex), lerpRate);
    this.cloudBaseMat.color.lerp(tmpCol.setHex(baseHex), lerpRate);
    this.cloudTopMat.opacity = isSquall || isBlizz || isFog ? 0.94 : 0.86;

    if (this.cloudQuality !== 'off') {
      const windX = climate.windX * 0.24 + 0.65;
      const windZ = climate.windZ * 0.24 + 0.2;
      const wrapHalf = 145;
      const wrapSpan = wrapHalf * 2;
      for (const c of this.clouds) {
        c.x += windX * c.speedMult * dt;
        c.z += windZ * c.speedMult * dt;
        while (c.x - cameraPos.x > wrapHalf) c.x -= wrapSpan;
        while (c.x - cameraPos.x < -wrapHalf) c.x += wrapSpan;
        while (c.z - cameraPos.z > wrapHalf) c.z -= wrapSpan;
        while (c.z - cameraPos.z < -wrapHalf) c.z += wrapSpan;
      }
      this.cloudFlushAccum += dt;
      if (this.cloudFlushAccum >= 0.05) {
        this.cloudFlushAccum = 0;
        this.flushCloudInstances();
      }
    }
  }

  dispose(): void {
    this.skyMesh.geometry.dispose();
    (this.skyMesh.material as THREE.Material).dispose();
    this.unitBoxGeo.dispose();
    this.cloudBaseInst.dispose();
    this.cloudTopInst.dispose();
    this.cloudTopMat.dispose();
    this.cloudBaseMat.dispose();
  }
}
