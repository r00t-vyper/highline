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

interface CloudCluster {
  group: THREE.Group;
  x: number;
  y: number;
  z: number;
  speedMult: number;
  topMeshes: THREE.Mesh[];
  baseMeshes: THREE.Mesh[];
}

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
  };
  private readonly clouds: CloudCluster[] = [];
  private readonly cloudTopMat: THREE.MeshStandardMaterial;
  private readonly cloudBaseMat: THREE.MeshStandardMaterial;
  private readonly unitBoxGeo = new THREE.BoxGeometry(1, 1, 1);

  constructor(scene: THREE.Scene) {
    this.skyUniforms = {
      uZenithColor: { value: new THREE.Color(0x101824) },
      uHorizonColor: { value: new THREE.Color(0x7d4c33) },
      uGroundColor: { value: new THREE.Color(0x2a221c) },
      uSunDir: { value: new THREE.Vector3(0.68, 0.34, -0.65).normalize() },
      uSunColor: { value: new THREE.Color(0xf09c52) },
      uMoonDir: { value: new THREE.Vector3(-0.55, 0.56, 0.62).normalize() },
      uNightFactor: { value: 0.15 },
      uMoonIllum: { value: 0.5 },
      uMoonPhaseIdx: { value: 4 },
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

          // Solar halo + disc (attenuated at night)
          float sunVisibility = clamp(uSunDir.y * 4.5 + 0.25, 0.0, 1.0) * (1.0 - uNightFactor * 0.88);
          float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
          float halo = pow(sunDot, 8.0) * 0.40 * sunVisibility;
          float core = smoothstep(0.996, 0.999, sunDot) * 1.40 * sunVisibility;
          col += uSunColor * (halo + core);

          // Crisp Frontier Stars when sky is darkened
          if (h > 0.05 && uNightFactor > 0.12) {
            vec3 cell = floor(dir * 165.0);
            float st = starHash(cell);
            if (st > 0.992) {
              float mag = (st - 0.992) * 125.0;
              col += vec3(0.84, 0.88, 0.95) * mag * smoothstep(0.05, 0.28, h) * uNightFactor * 0.9;
            }
          }

          // 8-Phase Moon Disc & cool silver halo
          vec3 mDir = normalize(uMoonDir);
          float moonDot = max(dot(dir, mDir), 0.0);
          float moonHalo = pow(moonDot, 16.0) * (0.14 + uMoonIllum * 0.24) * max(0.25, uNightFactor);
          float moonDisc = smoothstep(0.9982, 0.9989, moonDot);
          if (moonDisc > 0.01 && h > -0.02) {
            // Simple phase crescent shadow mask across moon disc tangent
            vec3 rightAxis = normalize(cross(vec3(0.0, 1.0, 0.0), mDir));
            float tx = dot(dir - mDir, rightAxis) / 0.055;
            float phaseNorm = uMoonPhaseIdx / 4.0 - 1.0; // -1 new .. 0 full .. +1 waning
            float shade = smoothstep(-0.35 + abs(phaseNorm) * 0.85, -0.15 + abs(phaseNorm) * 0.85, tx * (phaseNorm >= 0.0 ? -1.0 : 1.0) + 0.55);
            float litDisc = mix(shade, 1.0, clamp(uMoonIllum * 1.15 - 0.15, 0.0, 1.0));
            vec3 moonCol = mix(vec3(0.76, 0.83, 0.94), vec3(0.94, 0.96, 1.0), uMoonIllum);
            col += moonCol * moonDisc * litDisc * (0.45 + uNightFactor * 0.9);
          }
          col += vec3(0.45, 0.56, 0.72) * moonHalo;

          gl_FragColor = vec4(col, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
    });

    this.skyMesh = new THREE.Mesh(new THREE.SphereGeometry(210, 24, 16), skyMat);
    this.skyMesh.frustumCulled = false;
    scene.add(this.skyMesh);

    this.cloudTopMat = new THREE.MeshStandardMaterial({
      color: 0xa3785a,
      roughness: 0.95,
      metalness: 0.0,
      transparent: true,
      opacity: 0.86,
      fog: true,
    });
    this.cloudBaseMat = new THREE.MeshStandardMaterial({
      color: 0x24262e,
      roughness: 0.98,
      metalness: 0.0,
      transparent: true,
      opacity: 0.78,
      fog: true,
    });

    const cloudCount = 24;
    for (let i = 0; i < cloudCount; i++) {
      const grp = new THREE.Group();
      const topMeshes: THREE.Mesh[] = [];
      const baseMeshes: THREE.Mesh[] = [];

      const s1 = Math.sin(i * 12.9898) * 43758.5453;
      const r1 = s1 - Math.floor(s1);
      const s2 = Math.sin(i * 78.233 + 1.3) * 29873.12;
      const r2 = s2 - Math.floor(s2);
      const s3 = Math.sin(i * 39.42 + 4.7) * 18421.7;
      const r3 = s3 - Math.floor(s3);

      const cx = -40 + r1 * 210;
      const cz = -40 + r2 * 210;
      const cy = 38 + r3 * 18;

      const puffCount = 5 + (i % 4);
      for (let p = 0; p < puffCount; p++) {
        const ang = (p / puffCount) * Math.PI * 2 + r1 * 3;
        const rad = p === 0 ? 0 : 2.8 + ((p * 7) % 5) * 1.1;
        const px = Math.cos(ang) * rad * 1.3;
        const pz = Math.sin(ang) * rad * 0.9;
        const w = (p === 0 ? 9.5 : 5.2 + (p % 3) * 2.0) * (0.85 + r2 * 0.35);
        const d = (p === 0 ? 7.0 : 4.2 + ((p + 1) % 3) * 1.8) * (0.85 + r3 * 0.35);
        const hBase = 1.6 + (p % 2) * 0.7;

        const baseMesh = new THREE.Mesh(this.unitBoxGeo, this.cloudBaseMat);
        baseMesh.scale.set(w, hBase, d);
        baseMesh.position.set(px, 0, pz);
        grp.add(baseMesh);
        baseMeshes.push(baseMesh);

        const midMesh = new THREE.Mesh(this.unitBoxGeo, this.cloudTopMat);
        midMesh.scale.set(w * 0.82, hBase * 1.35, d * 0.82);
        midMesh.position.set(px * 0.85, hBase * 0.95, pz * 0.85);
        grp.add(midMesh);
        topMeshes.push(midMesh);

        if (p < 3) {
          const crown = new THREE.Mesh(this.unitBoxGeo, this.cloudTopMat);
          crown.scale.set(w * 0.52, hBase * 1.25, d * 0.54);
          crown.position.set(px * 0.65, hBase * 2.0, pz * 0.65);
          grp.add(crown);
          topMeshes.push(crown);
        }
      }

      grp.position.set(cx, cy, cz);
      this.cloudGroup.add(grp);
      this.clouds.push({
        group: grp,
        x: cx,
        y: cy,
        z: cz,
        speedMult: 0.65 + r3 * 0.75,
        topMeshes,
        baseMeshes,
      });
    }

    scene.add(this.cloudGroup);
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

    const moonIllum = moonPhase?.illumination ?? (isFullMoon ? 1.0 : 0.45);
    const moonIdx = moonPhase?.phaseIndex ?? (isFullMoon ? 4 : 2);
    const nightWeight = isNightHour ? 1.0 : hr > 17.5 ? Math.min(1, (hr - 17.5) / 2.2) : 0.08;

    this.skyUniforms.uNightFactor.value = nightWeight;
    this.skyUniforms.uMoonIllum.value = moonIllum;
    this.skyUniforms.uMoonPhaseIdx.value = moonIdx;

    // Solar arc + counter-hemisphere Moon arc
    const dayFrac = (hr - 5.5) / 14.5;
    const clampedSun = Math.max(0.04, Math.min(0.95, dayFrac));
    const sunElev = isNightHour ? 0.32 : isNoon ? 0.72 : Math.sin(clampedSun * Math.PI) * 0.46 + 0.14;
    const sunAzim = (clampedSun - 0.5) * 2.3 + 0.78;
    const sx = Math.cos(sunAzim) * Math.cos(sunElev);
    const sy = Math.sin(sunElev);
    const sz = Math.sin(sunAzim) * Math.cos(sunElev);
    this.skyUniforms.uSunDir.value.set(sx, sy, sz).normalize();

    const moonElev = 0.54;
    const moonAzim = sunAzim + Math.PI * 0.88;
    const mx = Math.cos(moonAzim) * Math.cos(moonElev);
    const my = Math.sin(moonElev);
    const mz = Math.sin(moonAzim) * Math.cos(moonElev);
    this.skyUniforms.uMoonDir.value.set(mx, my, mz).normalize();

    // Shadow-casting light follows Sun during day and bright Silver Moon at night
    const lx = isNightHour ? mx : sx;
    const ly = isNightHour ? my : sy;
    const lz = isNightHour ? mz : sz;

    const frustumSpan = sunLight.shadow.camera.right - sunLight.shadow.camera.left || 128;
    const mapRes = sunLight.shadow.mapSize.x || 2048;
    const texelWorld = frustumSpan / mapRes;
    const snapX = Math.round(cameraPos.x / texelWorld) * texelWorld;
    const snapY = Math.round(Math.max(4, cameraPos.y - 2) / texelWorld) * texelWorld;
    const snapZ = Math.round(cameraPos.z / texelWorld) * texelWorld;

    sunLight.position.set(snapX + lx * 95, snapY + ly * 95, snapZ + lz * 95);
    sunLight.target.position.set(snapX, snapY, snapZ);
    sunLight.target.updateMatrixWorld();

    let zenith = 0x3b6ea5;
    let horizon = 0xa9c4dc;
    let sunCol = 0xffe8c4;
    let hemiSky = 0x89abc9;
    let hemiGnd = 0x453b2e;
    let fogHex = 0x9ab2c4;
    let fogDensity = 0.0044;
    let sunInt = 2.85;
    let hemiInt = 0.92;
    let topHex = 0xebebe8;
    let baseHex = 0x6f7f91;

    if (isNightHour) {
      zenith = isFullMoon ? 0x091322 : 0x05080f;
      horizon = isFullMoon ? 0x1c2b3d : 0x101621;
      sunCol = isFullMoon ? 0x8eaad1 : 0x5c7291;
      hemiSky = isFullMoon ? 0x273a54 : 0x162030;
      hemiGnd = 0x0b0e13;
      fogHex = isFullMoon ? 0x16212e : 0x0c1118;
      fogDensity = isFullMoon ? 0.0105 : 0.0135;
      sunInt = isFullMoon ? 0.85 : 0.34 + moonIllum * 0.32;
      hemiInt = isFullMoon ? 0.38 : 0.24;
      topHex = isFullMoon ? 0x3f4e63 : 0x1c232e;
      baseHex = 0x0d1118;
    } else if (isBlizz) {
      zenith = 0x384654;
      horizon = 0x6a7885;
      sunCol = 0xa9bac9;
      hemiSky = 0x6d7f91;
      hemiGnd = 0x363d42;
      fogHex = 0x5f6b75;
      fogDensity = 0.022;
      sunInt = 1.05;
      hemiInt = 0.62;
      topHex = 0x7e8a94;
      baseHex = 0x454f59;
    } else if (isSquall) {
      zenith = 0x16202b;
      horizon = 0x33404f;
      sunCol = 0x778ca1;
      hemiSky = 0x425263;
      hemiGnd = 0x1e1d1c;
      fogHex = 0x2b3440;
      fogDensity = 0.014;
      sunInt = 0.86;
      hemiInt = 0.48;
      topHex = 0x3f4954;
      baseHex = 0x1e252e;
    } else if (isFog) {
      zenith = 0x4e5861;
      horizon = 0x879199;
      sunCol = 0xd2d6d0;
      hemiSky = 0x7e8891;
      hemiGnd = 0x383d40;
      fogHex = 0x768087;
      fogDensity = 0.025;
      sunInt = 1.15;
      hemiInt = 0.68;
      topHex = 0x939ba1;
      baseHex = 0x576069;
    } else if (isDawn) {
      zenith = 0x294466;
      horizon = 0xc97b54;
      sunCol = 0xf7b87c;
      hemiSky = 0x6e859e;
      hemiGnd = 0x36281f;
      fogHex = 0x735648;
      fogDensity = 0.0085;
      sunInt = 2.15;
      hemiInt = 0.68;
      topHex = 0xd69a76;
      baseHex = 0x444252;
    } else if (isNoon) {
      zenith = 0x386fa8;
      horizon = 0xa9c5de;
      sunCol = 0xfff0d4;
      hemiSky = 0x8eb3d4;
      hemiGnd = 0x4a4033;
      fogHex = 0x9ab3c7;
      fogDensity = 0.0040;
      sunInt = 3.0;
      hemiInt = 0.98;
      topHex = 0xf2f0eb;
      baseHex = 0x718194;
    } else if (isChinook) {
      zenith = 0x2d4a69;
      horizon = 0xa36e4c;
      sunCol = 0xf0aa6e;
      hemiSky = 0x6b839c;
      hemiGnd = 0x362b22;
      fogHex = 0x6d584b;
      fogDensity = 0.0078;
      sunInt = 2.25;
      hemiInt = 0.72;
      topHex = 0xc29374;
      baseHex = 0x4a4141;
    }

    const lerpRate = Math.min(1, dt * 1.4);
    const tmpCol = _skyScratchColor;
    this.skyUniforms.uZenithColor.value.lerp(tmpCol.setHex(zenith), lerpRate);
    this.skyUniforms.uHorizonColor.value.lerp(tmpCol.setHex(horizon), lerpRate);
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
      c.group.position.set(c.x, c.y, c.z);
    }
  }

  dispose(): void {
    this.skyMesh.geometry.dispose();
    (this.skyMesh.material as THREE.Material).dispose();
    this.unitBoxGeo.dispose();
    this.cloudTopMat.dispose();
    this.cloudBaseMat.dispose();
  }
}
