/**
 * .wytex PBR Texture Atlas GPU Builder & Multi-Pass Culled Half-Voxel Subchunk Mesher
 *
 * Studio-grade voxel surface pipeline:
 * - Full PBR maps generated for all 56 16×16 .wytex tiles (8×7 atlas):
 *   1. Albedo RGBA (sRGB, NearestFilter for crisp voxel aesthetic + Fancy alpha cutouts)
 *   2. Sobel Tangent-Space Normal Map (linear, per-tile clamped so atlas neighbors never bleed)
 *   3. Per-Tile PBR Roughness Map (linear: matte duff/soil vs weathered timber vs metallic iron/tin)
 * - Full 6-face 3-neighbor Voxel Ambient Occlusion (with anisotropy-free quad diagonal flip)
 * - Animated Seamless Multi-Octave Rippling Water Normal Map + Roughness Map + World-Space UVs
 *   (eliminating flat smooth water reflections; shimmering directional sun glints + bank foam!)
 * - Smart Jamb-Aware Double Door Open Geometry: left & right door leaves tuck flush against
 *   their respective wall jambs, leaving the entire double doorway wide open!
 */

import * as THREE from 'three';
import { BLOCK_IDS, getBlockTrait } from '../sim/catalog';
import {
  DecodedWytexArchive,
  WYTEX_TILE_RES,
  buildWyomingWytexBinary,
  decodeWytexBinary,
  evaluateWytexSurface,
  unpackWytexChannel,
} from '../sim/wytex';
import {
  CHUNKS_Y,
  HalfVoxelWorld,
  SUBCHUNK_SIZE,
  VOXEL_SIZE,
  VoxelSubchunk,
  isWaterPermeableBlock,
  unpackEnvField,
} from '../sim/voxelWorld';
import { LodStructureHint } from '../sim/worldGen';

export const ATLAS_COLS = 8;
export const ATLAS_ROWS = 16; // 8 * 16 = 128 tile slots (exact 128x256 power-of-2 WebGL mipmap atlas)

export interface WytexGpuResources {
  binary: Uint8Array;
  archive: DecodedWytexArchive;
  albedoTexture: THREE.DataTexture;
  normalTexture: THREE.DataTexture;
  roughnessTexture: THREE.DataTexture;
  waterNormalTexture: THREE.DataTexture;
  waterRoughnessTexture: THREE.DataTexture;
  solidMaterial: THREE.MeshStandardMaterial;
  debrisMaterial: THREE.MeshStandardMaterial;
  lodMaterial: THREE.MeshStandardMaterial;
  lodNoShadowMaterial: THREE.MeshStandardMaterial;
  cutoutMaterial: THREE.MeshStandardMaterial;
  glassMaterial: THREE.MeshStandardMaterial;
  waterMaterial: THREE.MeshStandardMaterial;
  updateWater: (dt: number, windX: number, windZ: number) => void;
  dispose: () => void;
}

const iconCache = new Map<string, string>();

/**
 * Renders a crisp 16×16 .wytex tile (with true alpha transparency) to an upscaled pixel-art PNG data URL
 * for the Minecraft-style Visual Icon Block Picker and hotbar thumbnails.
 */
export function renderWytexTileDataUrl(
  archive: DecodedWytexArchive,
  tileId: number,
  displaySize = 48,
): string {
  const key = `${tileId}_${displaySize}`;
  const cached = iconCache.get(key);
  if (cached) return cached;

  const res = WYTEX_TILE_RES;
  const srcCanvas = document.createElement('canvas');
  srcCanvas.width = res;
  srcCanvas.height = res;
  const sctx = srcCanvas.getContext('2d');
  if (!sctx) return '';

  const img = sctx.createImageData(res, res);
  const clampedTile = Math.max(0, Math.min(archive.header.tileCount - 1, tileId));
  for (let ty = 0; ty < res; ty++) {
    for (let tx = 0; tx < res; tx++) {
      const px = evaluateWytexSurface(archive, clampedTile, tx, ty, {
        wetness: 0,
        snowDust: 0,
        fireChar: 0,
        bloodSplatter: 0,
        isUpwardFace: true,
      });
      const o = (ty * res + tx) * 4;
      img.data[o] = px.r;
      img.data[o + 1] = px.g;
      img.data[o + 2] = px.b;
      img.data[o + 3] = px.a;
    }
  }
  sctx.putImageData(img, 0, 0);

  const outCanvas = document.createElement('canvas');
  outCanvas.width = displaySize;
  outCanvas.height = displaySize;
  const octx = outCanvas.getContext('2d');
  if (!octx) return '';
  octx.imageSmoothingEnabled = false;
  octx.drawImage(srcCanvas, 0, 0, displaySize, displaySize);
  const url = outCanvas.toDataURL('image/png');
  iconCache.set(key, url);
  return url;
}

/**
 * Generates a seamlessly tileable 128×128 procedural water wave normal & roughness texture pair
 * so rivers and streams ripple crisply under golden-hour sunlight instead of looking flat/smooth.
 */
function createWaterWaveMaps(maxAnisotropy: number): { normalTex: THREE.DataTexture; roughTex: THREE.DataTexture } {
  const size = 128;
  const heights = new Float32Array(size * size);
  const tau = Math.PI * 2;

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      // Layered periodic wave octaves (guaranteed 100% seamless wrap on [0, 1])
      const w1 = Math.sin(tau * (u * 3 + v * 2)) * 0.34;
      const w2 = Math.cos(tau * (u * 5 - v * 4) + 1.1) * 0.24;
      const w3 = Math.sin(tau * (u * 9 + v * 7) + 2.3) * 0.16;
      const w4 = Math.cos(tau * (u * 13 - v * 11) + 0.5) * 0.11;
      const w5 = Math.sin(tau * (u * 21 + v * 17)) * 0.06;
      // Quantize subtly to match the tactile crisp voxel art direction
      const h = 0.5 + (w1 + w2 + w3 + w4 + w5) * 0.5;
      heights[y * size + x] = h;
    }
  }

  const normData = new Uint8Array(size * size * 4);
  const roughData = new Uint8Array(size * size * 4);
  const strength = 2.6;

  for (let y = 0; y < size; y++) {
    const ym = (y - 1 + size) % size;
    const yp = (y + 1) % size;
    for (let x = 0; x < size; x++) {
      const xm = (x - 1 + size) % size;
      const xp = (x + 1) % size;

      const hL = heights[y * size + xm];
      const hR = heights[y * size + xp];
      const hD = heights[ym * size + x];
      const hU = heights[yp * size + x];

      const dx = (hL - hR) * strength;
      const dy = (hD - hU) * strength;
      const dz = 1.0;
      const inv = 1 / Math.hypot(dx, dy, dz);

      const o = (y * size + x) * 4;
      normData[o] = Math.max(0, Math.min(255, Math.round((dx * inv * 0.5 + 0.5) * 255)));
      normData[o + 1] = Math.max(0, Math.min(255, Math.round((dy * inv * 0.5 + 0.5) * 255)));
      normData[o + 2] = Math.max(0, Math.min(255, Math.round((dz * inv * 0.5 + 0.5) * 255)));
      normData[o + 3] = 255;

      // Roughness breaks up mirror reflection on wave crests & ripples (0.22..0.50)
      const crest = Math.abs(heights[y * size + x] - 0.5) * 2;
      const rByte = Math.round((0.22 + crest * 0.28) * 255);
      roughData[o] = rByte;
      roughData[o + 1] = rByte;
      roughData[o + 2] = rByte;
      roughData[o + 3] = 255;
    }
  }

  const aniso = Math.max(1, Math.min(16, maxAnisotropy));

  const normalTex = new THREE.DataTexture(normData, size, size, THREE.RGBAFormat);
  normalTex.colorSpace = THREE.NoColorSpace;
  normalTex.wrapS = THREE.RepeatWrapping;
  normalTex.wrapT = THREE.RepeatWrapping;
  normalTex.magFilter = THREE.LinearFilter;
  normalTex.minFilter = THREE.LinearMipmapLinearFilter;
  normalTex.anisotropy = aniso;
  normalTex.generateMipmaps = true;
  normalTex.needsUpdate = true;

  const roughTex = new THREE.DataTexture(roughData, size, size, THREE.RGBAFormat);
  roughTex.colorSpace = THREE.NoColorSpace;
  roughTex.wrapS = THREE.RepeatWrapping;
  roughTex.wrapT = THREE.RepeatWrapping;
  roughTex.magFilter = THREE.LinearFilter;
  roughTex.minFilter = THREE.LinearMipmapLinearFilter;
  roughTex.anisotropy = aniso;
  roughTex.generateMipmaps = true;
  roughTex.needsUpdate = true;

  return { normalTex, roughTex };
}

/**
 * Generates a full power-of-2 mipmap chain for the 128×256 voxel atlas.
 * Levels 0..4 (16×16 down to 1×1 per tile) downsample strictly inside each tile boundary:
 * - Albedo uses alpha-weighted RGB averaging + cutout coverage boost (zero dark fringes or distant shimmer!)
 * - Normals re-normalize averaged tangent vectors per mip level
 * - Roughness adds mild Toksvig anti-aliasing bump on coarser mips (eliminates distant specular flicker)
 */
function buildTileClampedMipmaps(
  base: Uint8Array,
  width: number,
  height: number,
  mode: 'albedo' | 'normal' | 'roughness',
): Array<{ data: Uint8Array; width: number; height: number }> {
  const levels: Array<{ data: Uint8Array; width: number; height: number }> = [
    { data: base, width, height },
  ];
  let prev = base;
  let pw = width;
  let ph = height;
  let mipIdx = 0;

  while (pw > 1 || ph > 1) {
    const nw = Math.max(1, pw >> 1);
    const nh = Math.max(1, ph >> 1);
    const next = new Uint8Array(nw * nh * 4);
    mipIdx++;

    for (let y = 0; y < nh; y++) {
      const sy0 = Math.min(ph - 1, y * 2);
      const sy1 = Math.min(ph - 1, y * 2 + 1);
      for (let x = 0; x < nw; x++) {
        const sx0 = Math.min(pw - 1, x * 2);
        const sx1 = Math.min(pw - 1, x * 2 + 1);

        const o00 = (sy0 * pw + sx0) * 4;
        const o10 = (sy0 * pw + sx1) * 4;
        const o01 = (sy1 * pw + sx0) * 4;
        const o11 = (sy1 * pw + sx1) * 4;
        const dst = (y * nw + x) * 4;

        if (mode === 'albedo') {
          const a00 = prev[o00 + 3];
          const a10 = prev[o10 + 3];
          const a01 = prev[o01 + 3];
          const a11 = prev[o11 + 3];
          const aSum = a00 + a10 + a01 + a11;
          if (aSum > 0) {
            next[dst] = Math.round((prev[o00] * a00 + prev[o10] * a10 + prev[o01] * a01 + prev[o11] * a11) / aSum);
            next[dst + 1] = Math.round((prev[o00 + 1] * a00 + prev[o10 + 1] * a10 + prev[o01 + 1] * a01 + prev[o11 + 1] * a11) / aSum);
            next[dst + 2] = Math.round((prev[o00 + 2] * a00 + prev[o10 + 2] * a10 + prev[o01 + 2] * a01 + prev[o11 + 2] * a11) / aSum);
            // Mild alpha-coverage preservation on partial cutouts so leaves/grass stay crisp at mid-range
            const avgA = aSum * 0.25;
            next[dst + 3] = aSum === 1020 ? 255 : Math.min(255, Math.round(avgA * (mipIdx <= 3 ? 1.14 : 1.0)));
          } else {
            next[dst] = prev[o00];
            next[dst + 1] = prev[o00 + 1];
            next[dst + 2] = prev[o00 + 2];
            next[dst + 3] = 0;
          }
        } else if (mode === 'normal') {
          const nx =
            (prev[o00] + prev[o10] + prev[o01] + prev[o11]) / (255 * 2) - 2.0;
          const ny =
            (prev[o00 + 1] + prev[o10 + 1] + prev[o01 + 1] + prev[o11 + 1]) / (255 * 2) - 2.0;
          const nz =
            (prev[o00 + 2] + prev[o10 + 2] + prev[o01 + 2] + prev[o11 + 2]) / (255 * 2) - 2.0;
          const len = Math.hypot(nx, ny, nz) || 1;
          next[dst] = Math.max(0, Math.min(255, Math.round((nx / len * 0.5 + 0.5) * 255)));
          next[dst + 1] = Math.max(0, Math.min(255, Math.round((ny / len * 0.5 + 0.5) * 255)));
          next[dst + 2] = Math.max(0, Math.min(255, Math.round((nz / len * 0.5 + 0.5) * 255)));
          next[dst + 3] = 255;
        } else {
          // Roughness + mild Toksvig anti-aliasing so distant micro-facets don't sparkle
          const avg = (prev[o00] + prev[o10] + prev[o01] + prev[o11]) * 0.25;
          const bumped = Math.min(250, Math.round(avg + (mipIdx <= 4 ? 7 : 4)));
          next[dst] = bumped;
          next[dst + 1] = bumped;
          next[dst + 2] = bumped;
          next[dst + 3] = 255;
        }
      }
    }

    levels.push({ data: next, width: nw, height: nh });
    prev = next;
    pw = nw;
    ph = nh;
  }

  return levels;
}

export function createWytexGpuResources(maxAnisotropy: number): WytexGpuResources {
  const binary = buildWyomingWytexBinary();
  const archive = decodeWytexBinary(binary);

  const res = WYTEX_TILE_RES;
  const atlasW = ATLAS_COLS * res;
  const atlasH = ATLAS_ROWS * res;
  const albedoData = new Uint8Array(atlasW * atlasH * 4);
  const normalData = new Uint8Array(atlasW * atlasH * 4);
  const roughData = new Uint8Array(atlasW * atlasH * 4);

  const tileHeights = new Float32Array(res * res);

  for (let tileId = 0; tileId < archive.header.tileCount; tileId++) {
    const col = tileId % ATLAS_COLS;
    const row = Math.floor(tileId / ATLAS_COLS);
    const meta = archive.tileMeta[tileId] ?? { baseRoughness: 0.85, baseMetallic: 0.04 };

    // Pass 1: Sample albedo + tile-local heightfield + roughness
    for (let ty = 0; ty < res; ty++) {
      for (let tx = 0; tx < res; tx++) {
        const px = evaluateWytexSurface(archive, tileId, tx, ty, {
          wetness: 0,
          snowDust: 0,
          fireChar: 0,
          bloodSplatter: 0,
          isUpwardFace: false,
        });
        const idx = tileId * res * res + ty * res + tx;
        const ch = unpackWytexChannel(archive.texelPackedChannels[idx]);
        // Combine microHeight and luminance so wood planks, bricks, stone cracks pop cleanly in normal map
        const luma = (px.r * 0.299 + px.g * 0.587 + px.b * 0.114) / 255;
        tileHeights[ty * res + tx] = ch.microHeight * 0.65 + luma * 0.35;

        const ax = col * res + tx;
        const ay = (ATLAS_ROWS - 1 - row) * res + (res - 1 - ty);
        const dst = (ay * atlasW + ax) * 4;

        albedoData[dst] = px.r;
        albedoData[dst + 1] = px.g;
        albedoData[dst + 2] = px.b;
        albedoData[dst + 3] = px.a;

        // Per-texel PBR roughness (clamped 0.12..0.98)
        const rough = Math.max(0.12, Math.min(0.98, px.roughness * 0.72 + meta.baseRoughness * 0.28 + (0.5 - ch.microHeight) * 0.14));
        const rByte = Math.round(rough * 255);
        roughData[dst] = rByte;
        roughData[dst + 1] = rByte;
        roughData[dst + 2] = rByte;
        roughData[dst + 3] = 255;
      }
    }

    // Pass 2: Sobel tangent-space normal map (wrapped cleanly inside each 16×16 tile!)
    const normalStrength = meta.baseRoughness < 0.35 ? 1.45 : 2.35;
    for (let ty = 0; ty < res; ty++) {
      const ym = (ty - 1 + res) % res;
      const yp = (ty + 1) % res;
      for (let tx = 0; tx < res; tx++) {
        const xm = (tx - 1 + res) % res;
        const xp = (tx + 1) % res;

        const tl = tileHeights[ym * res + xm];
        const tc = tileHeights[ym * res + tx];
        const tr = tileHeights[ym * res + xp];
        const ml = tileHeights[ty * res + xm];
        const mr = tileHeights[ty * res + xp];
        const bl = tileHeights[yp * res + xm];
        const bc = tileHeights[yp * res + tx];
        const br = tileHeights[yp * res + xp];

        const dX = (tr + 2 * mr + br - (tl + 2 * ml + bl)) * normalStrength;
        const dY = (bl + 2 * bc + br - (tl + 2 * tc + tr)) * normalStrength;
        const dZ = 1.0;
        const inv = 1 / Math.hypot(dX, dY, dZ);

        const ax = col * res + tx;
        const ay = (ATLAS_ROWS - 1 - row) * res + (res - 1 - ty);
        const dst = (ay * atlasW + ax) * 4;

        normalData[dst] = Math.max(0, Math.min(255, Math.round((-dX * inv * 0.5 + 0.5) * 255)));
        normalData[dst + 1] = Math.max(0, Math.min(255, Math.round((dY * inv * 0.5 + 0.5) * 255)));
        normalData[dst + 2] = Math.max(0, Math.min(255, Math.round((dZ * inv * 0.5 + 0.5) * 255)));
        normalData[dst + 3] = 255;
      }
    }
  }

  const aniso = Math.max(1, Math.min(16, maxAnisotropy));

  const albedoTexture = new THREE.DataTexture(albedoData, atlasW, atlasH, THREE.RGBAFormat);
  albedoTexture.colorSpace = THREE.SRGBColorSpace;
  albedoTexture.magFilter = THREE.NearestFilter;
  albedoTexture.minFilter = THREE.NearestMipmapLinearFilter;
  albedoTexture.generateMipmaps = false;
  albedoTexture.mipmaps = buildTileClampedMipmaps(albedoData, atlasW, atlasH, 'albedo');
  albedoTexture.anisotropy = aniso;
  albedoTexture.needsUpdate = true;

  const normalTexture = new THREE.DataTexture(normalData, atlasW, atlasH, THREE.RGBAFormat);
  normalTexture.colorSpace = THREE.NoColorSpace;
  normalTexture.magFilter = THREE.NearestFilter;
  normalTexture.minFilter = THREE.NearestMipmapLinearFilter;
  normalTexture.generateMipmaps = false;
  normalTexture.mipmaps = buildTileClampedMipmaps(normalData, atlasW, atlasH, 'normal');
  normalTexture.anisotropy = aniso;
  normalTexture.needsUpdate = true;

  const roughnessTexture = new THREE.DataTexture(roughData, atlasW, atlasH, THREE.RGBAFormat);
  roughnessTexture.colorSpace = THREE.NoColorSpace;
  roughnessTexture.magFilter = THREE.NearestFilter;
  roughnessTexture.minFilter = THREE.NearestMipmapLinearFilter;
  roughnessTexture.generateMipmaps = false;
  roughnessTexture.mipmaps = buildTileClampedMipmaps(roughData, atlasW, atlasH, 'roughness');
  roughnessTexture.anisotropy = aniso;
  roughnessTexture.needsUpdate = true;

  const { normalTex: waterNormalTexture, roughTex: waterRoughnessTexture } = createWaterWaveMaps(maxAnisotropy);

  const solidMaterial = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: albedoTexture,
    normalMap: normalTexture,
    normalScale: new THREE.Vector2(0.36, 0.36),
    roughnessMap: roughnessTexture,
    roughness: 1.0,
    metalness: 0.03,
    vertexColors: true,
    envMapIntensity: 0.34,
  });

  // Real-time dynamic terrain texture blending (coplanar top faces, mip-safe UV clamp, smooth zero-shimmer feathering)
  solidMaterial.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
attribute vec2 aBlendUv;
attribute float aBlendWeight;
varying vec2 vBlendUv;
varying float vBlendWeight;
varying vec3 vTerrainWorldPos;`,
      )
      .replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
vBlendUv = aBlendUv;
vBlendWeight = aBlendWeight;
vTerrainWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;`,
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec2 vBlendUv;
varying float vBlendWeight;
varying vec3 vTerrainWorldPos;

float wyHash21(vec2 p) {
  p = fract(p * vec2(234.34, 435.345));
  p += dot(p, p + 34.23);
  return fract(p.x * p.y);
}

float wyValueNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = wyHash21(i);
  float b = wyHash21(i + vec2(1.0, 0.0));
  float c = wyHash21(i + vec2(0.0, 1.0));
  float d = wyHash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}`,
      )
      .replace(
        '#include <map_fragment>',
        `#ifdef USE_MAP
  vec4 sampledDiffuseColor = texture2D( map, vMapUv );
  if (vBlendWeight > 0.02) {
    // Distance fade checked FIRST so mid/distant terrain fragments skip 2x noise + extra texture fetch!
    float distFade = 1.0 - smoothstep(18.0, 34.0, length(cameraPosition - vTerrainWorldPos));
    if (distFade > 0.01) {
      vec4 nbColor = texture2D( map, vBlendUv );
      float macroN = wyValueNoise(vTerrainWorldPos.xz * 2.2);
      float microN = wyValueNoise(vTerrainWorldPos.xz * 5.8 + 13.7);
      float organic = macroN * 0.65 + microN * 0.35;
      float edgeW = smoothstep(0.04, 0.96, vBlendWeight);
      float perturbed = clamp(edgeW + (organic - 0.5) * 0.28 * edgeW, 0.0, 0.78);
      sampledDiffuseColor = mix(sampledDiffuseColor, nbColor, perturbed * distFade);
    }
  }
  diffuseColor *= sampledDiffuseColor;
#endif`,
      );
  };
  solidMaterial.customProgramCacheKey = () => 'wytex-terrain-blend-v4';

  // Dedicated Z-fight-free LOD terrain material (polygonOffset pushes distant rings strictly behind LOD0)
  const lodMaterial = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: albedoTexture,
    roughnessMap: roughnessTexture,
    roughness: 0.96,
    metalness: 0.02,
    vertexColors: true,
    envMapIntensity: 0.32,
    polygonOffset: true,
    polygonOffsetFactor: 3,
    polygonOffsetUnits: 3,
  });

  // Dedicated 1/8 far-horizon LOD material (zero shadow map cost for maximum distant draw distance!)
  const lodNoShadowMaterial = new THREE.MeshLambertMaterial({
    color: 0xffffff,
    map: albedoTexture,
    vertexColors: true,
    polygonOffset: true,
    polygonOffsetFactor: 4,
    polygonOffsetUnits: 4,
  }) as unknown as THREE.MeshStandardMaterial;

  // Dedicated crisp pixel-art material for detached collapsing physics bodies (NO terrain-blend attributes, zero Z-fighting!)
  const debrisMaterial = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: albedoTexture,
    normalMap: normalTexture,
    normalScale: new THREE.Vector2(0.32, 0.32),
    roughnessMap: roughnessTexture,
    roughness: 1.0,
    metalness: 0.03,
    vertexColors: true,
    envMapIntensity: 0.34,
    polygonOffset: true,
    polygonOffsetFactor: 1,
    polygonOffsetUnits: 1,
  });

  // Minecraft "Fancy" cutout material for see-through tree leaves, crisp grass blades & berry bushes
  const cutoutMaterial = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: albedoTexture,
    normalMap: normalTexture,
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughnessMap: roughnessTexture,
    roughness: 1.0,
    metalness: 0.02,
    vertexColors: true,
    alphaTest: 0.5,
    side: THREE.DoubleSide,
    envMapIntensity: 0.32,
  });

  // Translucent stained & clear glass material (all 6 faces outward-wound FrontSide to cut overdraw)
  const glassMaterial = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: albedoTexture,
    normalMap: normalTexture,
    normalScale: new THREE.Vector2(0.35, 0.35),
    vertexColors: true,
    transparent: true,
    opacity: 0.84,
    roughness: 0.14,
    metalness: 0.16,
    depthWrite: false,
    envMapIntensity: 0.9,
  });

  // Textured rippling Highline snowmelt water (outward-wound FrontSide + polygonOffset stops shoreline Z-fighting & cuts overdraw!)
  const waterMaterial = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    normalMap: waterNormalTexture,
    normalScale: new THREE.Vector2(0.95, 0.95),
    roughnessMap: waterRoughnessTexture,
    roughness: 0.88, // modulated by roughnessMap (0.20..0.46) for realistic crisp water glints!
    metalness: 0.08,
    vertexColors: true,
    transparent: true,
    opacity: 0.82,
    depthWrite: false,
    envMapIntensity: 0.68,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });

  const updateWater = (dt: number, windX: number, windZ: number) => {
    const flowU = (0.045 + windX * 0.008) * dt;
    const flowV = (0.11 + windZ * 0.008) * dt;
    waterNormalTexture.offset.x = (waterNormalTexture.offset.x + flowU) % 1;
    waterNormalTexture.offset.y = (waterNormalTexture.offset.y + flowV) % 1;
    waterRoughnessTexture.offset.x = (waterRoughnessTexture.offset.x - flowU * 0.65) % 1;
    waterRoughnessTexture.offset.y = (waterRoughnessTexture.offset.y + flowV * 0.72) % 1;
  };

  return {
    binary,
    archive,
    albedoTexture,
    normalTexture,
    roughnessTexture,
    waterNormalTexture,
    waterRoughnessTexture,
    solidMaterial,
    debrisMaterial,
    lodMaterial,
    lodNoShadowMaterial,
    cutoutMaterial,
    glassMaterial,
    waterMaterial,
    updateWater,
    dispose: () => {
      albedoTexture.dispose();
      normalTexture.dispose();
      roughnessTexture.dispose();
      waterNormalTexture.dispose();
      waterRoughnessTexture.dispose();
      solidMaterial.dispose();
      debrisMaterial.dispose();
      lodMaterial.dispose();
      lodNoShadowMaterial.dispose();
      cutoutMaterial.dispose();
      glassMaterial.dispose();
      waterMaterial.dispose();
    },
  };
}

interface FaceDef {
  dir: [number, number, number];
  tangentU: [number, number, number];
  tangentV: [number, number, number];
  corners: [[number, number, number], [number, number, number], [number, number, number], [number, number, number]];
  shade: number;
}

const FACES: readonly FaceDef[] = [
  // +Y Top
  { dir: [0, 1, 0], tangentU: [1, 0, 0], tangentV: [0, 0, 1], corners: [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]], shade: 0.96 },
  // -Y Bottom
  { dir: [0, -1, 0], tangentU: [1, 0, 0], tangentV: [0, 0, 1], corners: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]], shade: 0.34 },
  // +X East
  { dir: [1, 0, 0], tangentU: [0, 0, 1], tangentV: [0, 1, 0], corners: [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]], shade: 0.78 },
  // -X West
  { dir: [-1, 0, 0], tangentU: [0, 0, 1], tangentV: [0, 1, 0], corners: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]], shade: 0.56 },
  // +Z South
  { dir: [0, 0, 1], tangentU: [1, 0, 0], tangentV: [0, 1, 0], corners: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]], shade: 0.82 },
  // -Z North
  { dir: [0, 0, -1], tangentU: [1, 0, 0], tangentV: [0, 1, 0], corners: [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]], shade: 0.50 },
];

const PAD_DIM = 18;
const PAD_PLANE = PAD_DIM * PAD_DIM; // 324
// Reusable 18×18×18 padded block scratch buffer eliminates thousands of world.getBlock() Map lookups per subchunk
const _paddedBlocks = new Uint16Array(PAD_DIM * PAD_DIM * PAD_DIM);
const _blendWeights = new Float32Array(4);
const SLAB_FACE_IDS = [0, 2, 3, 4, 5] as const;

function isBlockIdOpaqueForCulling(bId: number): boolean {
  if (bId === BLOCK_IDS.AIR) return false;
  if (bId === BLOCK_IDS.CAMPFIRE_HEARTH || bId === BLOCK_IDS.WHITE_PICKET_FENCE) return false;
  const tr = getBlockTrait(bId);
  if (!tr) return false;
  if (
    tr.isCutout ||
    tr.isGlass ||
    tr.isLiquid ||
    tr.isDoor ||
    tr.isLadder ||
    tr.isTrapdoor ||
    tr.isStair ||
    tr.isPickupNode
  ) {
    return false;
  }
  return tr.isSolid;
}

function getPaddedBlock(
  world: HalfVoxelWorld,
  baseVx: number,
  baseVy: number,
  baseVz: number,
  vx: number,
  vy: number,
  vz: number,
): number {
  if (vy < 0 || vy >= world.sizeY) return BLOCK_IDS.AIR;
  const lx = vx - baseVx;
  const ly = vy - baseVy;
  const lz = vz - baseVz;
  if (lx >= -1 && lx <= 16 && ly >= -1 && ly <= 16 && lz >= -1 && lz <= 16) {
    return _paddedBlocks[(ly + 1) * PAD_PLANE + (lz + 1) * PAD_DIM + (lx + 1)];
  }
  return world.getBlock(vx, vy, vz);
}

function isOpaquePadded(
  world: HalfVoxelWorld,
  baseVx: number,
  baseVy: number,
  baseVz: number,
  vx: number,
  vy: number,
  vz: number,
): boolean {
  if (vy < 0) return true;
  if (vy >= world.sizeY) return false;
  const lx = vx - baseVx;
  const ly = vy - baseVy;
  const lz = vz - baseVz;
  const bId =
    lx >= -1 && lx <= 16 && ly >= -1 && ly <= 16 && lz >= -1 && lz <= 16
      ? _paddedBlocks[(ly + 1) * PAD_PLANE + (lz + 1) * PAD_DIM + (lx + 1)]
      : world.getBlock(vx, vy, vz);
  return isBlockIdOpaqueForCulling(bId);
}

function isSolidPadded(
  world: HalfVoxelWorld,
  baseVx: number,
  baseVy: number,
  baseVz: number,
  vx: number,
  vy: number,
  vz: number,
): boolean {
  const bId = getPaddedBlock(world, baseVx, baseVy, baseVz, vx, vy, vz);
  if (bId === BLOCK_IDS.AIR) return false;
  const tr = getBlockTrait(bId);
  return tr ? tr.isSolid : true;
}

/**
 * Exact 3-neighbor voxel Ambient Occlusion (side1, side2, corner) using the padded 18³ buffer!
 */
function sampleCornerAOPadded(
  world: HalfVoxelWorld,
  baseVx: number,
  baseVy: number,
  baseVz: number,
  vx: number,
  vy: number,
  vz: number,
  face: FaceDef,
  corner: [number, number, number],
): number {
  const nx = vx + face.dir[0];
  const ny = vy + face.dir[1];
  const nz = vz + face.dir[2];

  // Signed step (-1 or +1) along face's tangentU and tangentV axes for this vertex corner
  const su =
    face.tangentU[0] !== 0
      ? corner[0] === 0 ? -1 : 1
      : face.tangentU[1] !== 0
        ? corner[1] === 0 ? -1 : 1
        : corner[2] === 0 ? -1 : 1;
  const sv =
    face.tangentV[0] !== 0
      ? corner[0] === 0 ? -1 : 1
      : face.tangentV[1] !== 0
        ? corner[1] === 0 ? -1 : 1
        : corner[2] === 0 ? -1 : 1;

  const udx = face.tangentU[0] * su;
  const udy = face.tangentU[1] * su;
  const udz = face.tangentU[2] * su;

  const vdx = face.tangentV[0] * sv;
  const vdy = face.tangentV[1] * sv;
  const vdz = face.tangentV[2] * sv;

  const side1 = isOpaquePadded(world, baseVx, baseVy, baseVz, nx + udx, ny + udy, nz + udz) ? 1 : 0;
  const side2 = isOpaquePadded(world, baseVx, baseVy, baseVz, nx + vdx, ny + vdy, nz + vdz) ? 1 : 0;
  const diag =
    side1 && side2
      ? 1
      : isOpaquePadded(world, baseVx, baseVy, baseVz, nx + udx + vdx, ny + udy + vdy, nz + udz + vdz)
        ? 1
        : 0;

  const occ = side1 + side2 + diag; // 0..3
  return occ === 0 ? 1.0 : occ === 1 ? 0.78 : occ === 2 ? 0.58 : 0.40;
}

interface GeoAccum {
  positions: number[];
  normals: number[];
  uvs: number[];
  colors: number[];
  blendUvs: number[];
  blendWeights: number[];
  indices: number[];
  vCount: number;
}

function makeAccum(): GeoAccum {
  return { positions: [], normals: [], uvs: [], colors: [], blendUvs: [], blendWeights: [], indices: [], vCount: 0 };
}

function resetAccum(acc: GeoAccum): GeoAccum {
  acc.positions.length = 0;
  acc.normals.length = 0;
  acc.uvs.length = 0;
  acc.colors.length = 0;
  acc.blendUvs.length = 0;
  acc.blendWeights.length = 0;
  acc.indices.length = 0;
  acc.vCount = 0;
  return acc;
}

// Reusable module-level accumulators eliminate 28 JS array allocations per subchunk rebuild
const _scSolid = makeAccum();
const _scCutout = makeAccum();
const _scGlass = makeAccum();
const _scWater = makeAccum();
const _lodSampleCache = new Map<number, { vy: number; tileId: number; tintR: number; tintG: number; tintB: number }>();

function padBlendDefaults(acc: GeoAccum): void {
  const missing = acc.vCount - acc.blendWeights.length;
  if (missing <= 0) return;
  const uvStart = acc.blendWeights.length * 2;
  for (let i = 0; i < missing; i++) {
    acc.blendUvs.push(acc.uvs[uvStart + i * 2] ?? 0, acc.uvs[uvStart + i * 2 + 1] ?? 0);
    acc.blendWeights.push(0);
  }
}

function finishAccum(acc: GeoAccum, includeBlend = false): THREE.BufferGeometry | null {
  if (acc.vCount === 0) return null;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(acc.positions), 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(acc.normals), 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(acc.uvs), 2));
  geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(acc.colors), 3));
  if (includeBlend) {
    padBlendDefaults(acc);
    geo.setAttribute('aBlendUv', new THREE.BufferAttribute(new Float32Array(acc.blendUvs), 2));
    geo.setAttribute('aBlendWeight', new THREE.BufferAttribute(new Float32Array(acc.blendWeights), 1));
  }
  const idxArr = acc.vCount <= 65535 ? new Uint16Array(acc.indices) : new Uint32Array(acc.indices);
  geo.setIndex(new THREE.BufferAttribute(idxArr, 1));
  geo.computeBoundingSphere();
  return geo;
}

/**
 * Deterministic geological continuity priority so higher-cover soils (snow > grass > pine duff > loam >
 * sage > sand > clay > gravel > scree > bedrock) feather one-way over lower materials — eliminating
 * conflicting border transitions and Z-fighting along shared terrain seams!
 */
export function getTerrainBlendPriority(blockId: number): number {
  switch (blockId) {
    case BLOCK_IDS.SNOW_DRIFT:
      return 100;
    case BLOCK_IDS.MEADOW_SOD:
      return 90;
    case BLOCK_IDS.PINE_DUFF:
      return 82;
    case BLOCK_IDS.HIGH_PLAINS_LOAM:
      return 74;
    case BLOCK_IDS.SANDY_SAGE_SOIL:
      return 66;
    case BLOCK_IDS.RED_DESERT_SAND:
      return 58;
    case BLOCK_IDS.WET_BENTONITE_CLAY:
    case BLOCK_IDS.DRY_BENTONITE_CLAY:
      return 50;
    case BLOCK_IDS.CREEK_GRAVEL:
      return 42;
    case BLOCK_IDS.ALPINE_SCREE:
      return 34;
    case BLOCK_IDS.RED_DESERT_SANDSTONE:
      return 24;
    case BLOCK_IDS.WIND_RIVER_GRANITE:
    case BLOCK_IDS.CAVE_STONE:
    case BLOCK_IDS.WET_LIMESTONE:
    case BLOCK_IDS.MOSSY_CAVE_STONE:
      return 16;
    default:
      return 10;
  }
}

/**
 * Computes a consistent, priority-ordered dominant natural terrain neighbor tile + per-corner blend weights [0..0.72]
 * for seamless real-time GPU terrain blending across grass, loam, sand, snow, duff, clay & stone with ZERO Z-fighting!
 */
// Reusable scratch arrays for zero-allocation terrain blend priority tallying (major chunk-meshing FPS gain!)
const _blendIds = new Int32Array(8);
const _blendCounts = new Int32Array(8);

function computeTerrainBlendForFacePadded(
  world: HalfVoxelWorld,
  baseVx: number,
  baseVy: number,
  baseVz: number,
  vx: number,
  vy: number,
  vz: number,
  selfBlockId: number,
  face: FaceDef,
): number {
  if (!world.isNaturalTerrainBlock(selfBlockId)) return -1;
  const selfPrio = getTerrainBlendPriority(selfBlockId);

  let bestBlock: number = BLOCK_IDS.AIR;
  let bestScore = -1;
  let used = 0;
  for (let oz = -1; oz <= 1; oz++) {
    for (let ox = -1; ox <= 1; ox++) {
      if (ox === 0 && oz === 0) continue;
      const b0 = getPaddedBlock(world, baseVx, baseVy, baseVz, vx + ox, vy, vz + oz);
      if (b0 === BLOCK_IDS.AIR || b0 === selfBlockId || !world.isNaturalTerrainBlock(b0)) continue;
      const nbPrio = getTerrainBlendPriority(b0);
      // Strict one-way priority dominance eliminates seam fighting and inverted borders
      if (nbPrio <= selfPrio) continue;
      const w = ox === 0 || oz === 0 ? 2 : 1;
      let slot = -1;
      for (let i = 0; i < used; i++) {
        if (_blendIds[i] === b0) {
          slot = i;
          break;
        }
      }
      if (slot === -1) {
        slot = used++;
        _blendIds[slot] = b0;
        _blendCounts[slot] = w;
      } else {
        _blendCounts[slot] += w;
      }
      const score = nbPrio * 16 + _blendCounts[slot];
      if (score > bestScore) {
        bestScore = score;
        bestBlock = b0;
      }
    }
  }
  if (bestBlock === BLOCK_IDS.AIR) return -1;
  const nbTrait = getBlockTrait(bestBlock);
  if (!nbTrait) return -1;

  for (let c = 0; c < 4; c++) {
    const corner = face.corners[c];
    const sx = corner[0] === 0 ? -1 : 1;
    const sz = corner[2] === 0 ? -1 : 1;
    const n1 = getPaddedBlock(world, baseVx, baseVy, baseVz, vx + sx, vy, vz) === bestBlock ? 1 : 0;
    const n2 = getPaddedBlock(world, baseVx, baseVy, baseVz, vx, vy, vz + sz) === bestBlock ? 1 : 0;
    const n3 = getPaddedBlock(world, baseVx, baseVy, baseVz, vx + sx, vy, vz + sz) === bestBlock ? 1 : 0;
    const hits = n1 + n2 + n3;
    _blendWeights[c] = hits === 0 ? 0 : hits === 1 ? 0.34 : hits === 2 ? 0.52 : 0.68;
  }
  return nbTrait.wytexTileId;
}

export interface SubchunkGeometries {
  solidGeo: THREE.BufferGeometry | null;
  cutoutGeo: THREE.BufferGeometry | null;
  glassGeo: THREE.BufferGeometry | null;
  waterGeo: THREE.BufferGeometry | null;
}

export function buildSubchunkGeometry(
  world: HalfVoxelWorld,
  sc: VoxelSubchunk,
  archive: DecodedWytexArchive,
  globalWetness: number,
  globalSnowDust: number,
): SubchunkGeometries {
  if (sc.isHomogeneous() && sc.uniformBlockId === BLOCK_IDS.AIR) {
    return { solidGeo: null, cutoutGeo: null, glassGeo: null, waterGeo: null };
  }

  const solid = resetAccum(_scSolid);
  const cutout = resetAccum(_scCutout);
  const glass = resetAccum(_scGlass);
  const water = resetAccum(_scWater);

  const baseVx = sc.cx * SUBCHUNK_SIZE;
  const baseVy = sc.cy * SUBCHUNK_SIZE;
  const baseVz = sc.cz * SUBCHUNK_SIZE;

  // Populate 18×18×18 flat Uint16Array cache once per subchunk so all neighbor culling, AO, blend & water checks are zero-Map-lookup
  _paddedBlocks.fill(BLOCK_IDS.AIR);
  let scHasNaturalTerrain = false;
  if (sc.isHomogeneous()) {
    const u = sc.uniformBlockId;
    if (u !== BLOCK_IDS.AIR) {
      if (world.isNaturalTerrainBlock(u)) scHasNaturalTerrain = true;
      for (let ly = 0; ly < SUBCHUNK_SIZE; ly++) {
        const pyOff = (ly + 1) * PAD_PLANE + 1;
        for (let lz = 0; lz < SUBCHUNK_SIZE; lz++) {
          const rowOff = pyOff + (lz + 1) * PAD_DIM;
          _paddedBlocks.fill(u, rowOff, rowOff + SUBCHUNK_SIZE);
        }
      }
    }
  } else {
    const pal = sc.palette;
    const indices = sc.localIndices!;
    for (let ly = 0; ly < SUBCHUNK_SIZE; ly++) {
      const pyOff = (ly + 1) * PAD_PLANE + 1;
      const lyIdx = ly << 8;
      for (let lz = 0; lz < SUBCHUNK_SIZE; lz++) {
        const pOff = pyOff + (lz + 1) * PAD_DIM;
        const lzIdx = lyIdx | (lz << 4);
        for (let lx = 0; lx < SUBCHUNK_SIZE; lx++) {
          const b = pal[indices[lzIdx | lx]] ?? BLOCK_IDS.AIR;
          _paddedBlocks[pOff + lx] = b;
          if (!scHasNaturalTerrain && b !== BLOCK_IDS.AIR && world.isNaturalTerrainBlock(b)) {
            scHasNaturalTerrain = true;
          }
        }
      }
    }
  }

  let belowHasNonAir = false;
  for (let oy = -1; oy <= 1; oy++) {
    const ncy = sc.cy + oy;
    if (ncy < 0 || ncy >= CHUNKS_Y) continue;
    const lyStart = oy === -1 ? -1 : oy === 0 ? 0 : 16;
    const lyEnd = oy === -1 ? -1 : oy === 0 ? 15 : 16;
    for (let oz = -1; oz <= 1; oz++) {
      const lzStart = oz === -1 ? -1 : oz === 0 ? 0 : 16;
      const lzEnd = oz === -1 ? -1 : oz === 0 ? 15 : 16;
      for (let ox = -1; ox <= 1; ox++) {
        if (ox === 0 && oy === 0 && oz === 0) continue;
        const nbSc = world.getSubchunk(sc.cx + ox, ncy, sc.cz + oz);
        if (!nbSc) continue;
        if (nbSc.isHomogeneous() && nbSc.uniformBlockId === BLOCK_IDS.AIR) continue;
        if (ox === 0 && oy === -1 && oz === 0) belowHasNonAir = true;
        const lxStart = ox === -1 ? -1 : ox === 0 ? 0 : 16;
        const lxEnd = ox === -1 ? -1 : ox === 0 ? 15 : 16;
        for (let ly = lyStart; ly <= lyEnd; ly++) {
          const nly = ((ly % 16) + 16) % 16;
          const pyOff = (ly + 1) * PAD_PLANE;
          for (let lz = lzStart; lz <= lzEnd; lz++) {
            const nlz = ((lz % 16) + 16) % 16;
            const pOff = pyOff + (lz + 1) * PAD_DIM;
            for (let lx = lxStart; lx <= lxEnd; lx++) {
              const nlx = ((lx % 16) + 16) % 16;
              _paddedBlocks[pOff + (lx + 1)] = nbSc.getBlock(nlx, nly, nlz);
            }
          }
        }
      }
    }
  }
  const canHaveTerrainSlabs = scHasNaturalTerrain || belowHasNonAir;

  const uStep = 1 / ATLAS_COLS;
  const vStep = 1 / ATLAS_ROWS;
  const pad = 0.002;

  for (let ly = 0; ly < SUBCHUNK_SIZE; ly++) {
    const vy = baseVy + ly;
    const pyOff = (ly + 1) * PAD_PLANE;
    const belowYOff = ly * PAD_PLANE;
    for (let lz = 0; lz < SUBCHUNK_SIZE; lz++) {
      const vz = baseVz + lz;
      const pzOff = (lz + 1) * PAD_DIM;
      const rowOff = pyOff + pzOff + 1;
      for (let lx = 0; lx < SUBCHUNK_SIZE; lx++) {
        const vx = baseVx + lx;
        const blockId = _paddedBlocks[rowOff + lx];

        // 0. Dynamic 0.25m Half-Height Terrain Slabs (skip entirely if neither this subchunk nor the one below has non-air ground)
        if (blockId === BLOCK_IDS.AIR) {
          if (!canHaveTerrainSlabs) continue;
          if (ly === 0 && !belowHasNonAir) continue;
          const belowLocal = _paddedBlocks[belowYOff + pzOff + lx + 1];
          if (belowLocal === BLOCK_IDS.AIR || !world.isNaturalTerrainBlock(belowLocal)) continue;
          const slabId = world.getDynamicTerrainSlabBlock(vx, vy, vz);
          if (slabId === BLOCK_IDS.AIR) continue;
          const slabTrait = getBlockTrait(slabId);
          if (!slabTrait) continue;

          const stId = slabTrait.wytexTileId;
          const sCol = stId % ATLAS_COLS;
          const sRow = Math.floor(stId / ATLAS_COLS);
          const su0 = sCol * uStep + pad;
          const su1 = (sCol + 1) * uStep - pad;
          const sv0 = (ATLAS_ROWS - 1 - sRow) * vStep + pad;
          const sv1 = (ATLAS_ROWS - sRow) * vStep - pad;
          const svMid = sv0 + (sv1 - sv0) * 0.5;

          const wx = vx * VOXEL_SIZE;
          const wy = vy * VOXEL_SIZE;
          const wz = vz * VOXEL_SIZE;
          const slabH = VOXEL_SIZE * 0.5;

          const envPacked = world.getEnvPacked(vx, vy - 1, vz);
          const env = unpackEnvField(envPacked);
          const meta = archive.tileMeta[stId] ?? { basePorosity: 0.5 };
          const effWet = Math.max(env.moisture, globalWetness * 0.85);
          const wetDark = 1 - effWet * meta.basePorosity * 0.34;
          const charDark = 1 - env.char * 0.72;

          // Emit top (+Y) and exposed half-height side faces (0, 2, 3, 4, 5)
          for (let fi = 0; fi < SLAB_FACE_IDS.length; fi++) {
            const fIdx = SLAB_FACE_IDS[fi];
            const face = FACES[fIdx];
            if (fIdx !== 0) {
              const nbx = vx + face.dir[0];
              const nbz = vz + face.dir[2];
              if (isOpaquePadded(world, baseVx, baseVy, baseVz, nbx, vy, nbz)) continue;
              if (world.getDynamicTerrainSlabBlock(nbx, vy, nbz) !== BLOCK_IDS.AIR) continue;
            }
            const snowBlend =
              fIdx === 0 && slabId !== BLOCK_IDS.SNOW_DRIFT ? Math.min(0.82, globalSnowDust * 0.78) : 0;
            const baseBright = face.shade * wetDark * charDark;
            const cr = baseBright * (1 - snowBlend) + 0.96 * snowBlend;
            const cg = baseBright * (1 - snowBlend) + 0.97 * snowBlend;
            const cb = baseBright * (1 - snowBlend) + 0.99 * snowBlend;

            let ao0 = 1, ao1 = 1, ao2 = 1, ao3 = 1;
            // Restrict slab terrain blend strictly to top face with exact slab elevation vy (no cliff/side bleed!)
            const slabBlendTile =
              fIdx === 0 ? computeTerrainBlendForFacePadded(world, baseVx, baseVy, baseVz, vx, vy, vz, slabId, face) : -1;
            for (let c = 0; c < 4; c++) {
              const corner = face.corners[c];
              solid.positions.push(
                wx + corner[0] * VOXEL_SIZE,
                wy + corner[1] * slabH,
                wz + corner[2] * VOXEL_SIZE,
              );
              solid.normals.push(face.dir[0], face.dir[1], face.dir[2]);
              const ao = fIdx === 0 ? sampleCornerAOPadded(world, baseVx, baseVy, baseVz, vx, vy, vz, face, corner) : 0.88;
              if (c === 0) ao0 = ao;
              else if (c === 1) ao1 = ao;
              else if (c === 2) ao2 = ao;
              else ao3 = ao;
              solid.colors.push(cr * ao, cg * ao, cb * ao);
            }
            if (fIdx === 0) {
              solid.uvs.push(su0, sv0, su1, sv0, su1, sv1, su0, sv1);
            } else {
              solid.uvs.push(su0, sv0, su1, sv0, su1, svMid, su0, svMid);
            }
            if (slabBlendTile >= 0) {
              padBlendDefaults(solid);
              const bCol = slabBlendTile % ATLAS_COLS;
              const bRow = Math.floor(slabBlendTile / ATLAS_COLS);
              const safePad = pad + uStep * 0.04;
              const safePadV = pad + vStep * 0.04;
              const bu0 = bCol * uStep + safePad;
              const bu1 = (bCol + 1) * uStep - safePad;
              const bv0 = (ATLAS_ROWS - 1 - bRow) * vStep + safePadV;
              const bv1 = (ATLAS_ROWS - bRow) * vStep - safePadV;
              solid.blendUvs.push(bu0, bv0, bu1, bv0, bu1, bv1, bu0, bv1);
              solid.blendWeights.push(_blendWeights[0], _blendWeights[1], _blendWeights[2], _blendWeights[3]);
            }
            if (ao0 + ao2 > ao1 + ao3) {
              solid.indices.push(solid.vCount, solid.vCount + 1, solid.vCount + 2, solid.vCount, solid.vCount + 2, solid.vCount + 3);
            } else {
              solid.indices.push(solid.vCount + 1, solid.vCount + 2, solid.vCount + 3, solid.vCount + 1, solid.vCount + 3, solid.vCount);
            }
            solid.vCount += 4;
            if (slabBlendTile < 0) padBlendDefaults(solid);
          }
          continue;
        }

        const trait = getBlockTrait(blockId);
        if (!trait) continue;

        // 1. Minecraft-Style Sloped Flowing Water Mesh (interpolated corner heights, directional flow UVs & seamless waterfalls!)
        // Also emits water around & through waterlogged cave formations (stalagmites, stalactites, quartz clusters)!
        const isWaterloggedFormation =
          isWaterPermeableBlock(blockId) && sc.getWaterLevel(lx, ly, lz) > 0;
        if (trait.isLiquid || isWaterloggedFormation) {
          const wx = vx * VOXEL_SIZE;
          const wyBot = vy * VOXEL_SIZE;
          const wz = vz * VOXEL_SIZE;
          const isSludge = Boolean(trait.isSludge);
          const isLiquidAt = (qx: number, qy: number, qz: number): boolean => {
            const qId = getPaddedBlock(world, baseVx, baseVy, baseVz, qx, qy, qz);
            const qTr = getBlockTrait(qId);
            if (qTr?.isLiquid) return true;
            return isWaterPermeableBlock(qId) && world.getWaterLevel(qx, qy, qz) > 0;
          };
          const aboveLiquid = isLiquidAt(vx, vy + 1, vz);

          // Helper: fluid top fraction (0..1) for a single cell
          const cellLiquidHeight = (qx: number, qy: number, qz: number): number => {
            if (!isLiquidAt(qx, qy, qz)) return -1;
            if (isLiquidAt(qx, qy + 1, qz)) return 1.0;
            const ql = world.getWaterLevel(qx, qy, qz);
            if (ql >= 8) return 1.0; // falling waterfall column
            if (ql === 7) return 0.88; // stationary source
            return Math.max(0.14, 0.14 + (ql / 7) * 0.74);
          };

          // Smooth Minecraft corner height averaging across the 4 voxels sharing each corner (cxOff, czOff in {0, 1})
          const sampleCornerTopY = (cxOff: number, czOff: number): number => {
            if (aboveLiquid) return (vy + 1) * VOXEL_SIZE;
            let sum = 0;
            let weight = 0;
            for (let dx = -1; dx <= 0; dx++) {
              for (let dz = -1; dz <= 0; dz++) {
                const nx = vx + cxOff + dx;
                const nz = vz + czOff + dz;
                const hAbove = cellLiquidHeight(nx, vy + 1, nz);
                if (hAbove > 0) return (vy + 1) * VOXEL_SIZE;
                const h = cellLiquidHeight(nx, vy, nz);
                if (h > 0) {
                  const w = h >= 0.87 ? 8 : 1;
                  sum += h * w;
                  weight += w;
                } else if (!isSolidPadded(world, baseVx, baseVy, baseVz, nx, vy, nz)) {
                  weight += 1;
                }
              }
            }
            const frac = weight > 0 ? Math.max(0.12, Math.min(1.0, sum / weight)) : 0.88;
            return (vy + frac) * VOXEL_SIZE;
          };

          const y01 = sampleCornerTopY(0, 1);
          const y11 = sampleCornerTopY(1, 1);
          const y10 = sampleCornerTopY(1, 0);
          const y00 = sampleCornerTopY(0, 0);

          const nearBank =
            isSolidPadded(world, baseVx, baseVy, baseVz, vx + 1, vy, vz) ||
            isSolidPadded(world, baseVx, baseVy, baseVz, vx - 1, vy, vz) ||
            isSolidPadded(world, baseVx, baseVy, baseVz, vx, vy, vz + 1) ||
            isSolidPadded(world, baseVx, baseVy, baseVz, vx, vy, vz - 1);
          const shallow = isSolidPadded(world, baseVx, baseVy, baseVz, vx, vy - 1, vz);
          const rCol = isSludge ? 0.36 : nearBank ? 0.42 : shallow ? 0.25 : 0.15;
          const gCol = isSludge ? 1.18 : nearBank ? 0.65 : shallow ? 0.50 : 0.37;
          const bCol = isSludge ? 0.26 : nearBank ? 0.74 : shallow ? 0.61 : 0.49;

          const slopeX = (y00 + y01) * 0.5 - (y10 + y11) * 0.5;
          const slopeZ = (y00 + y10) * 0.5 - (y01 + y11) * 0.5;
          const slopeLen = Math.hypot(slopeX, slopeZ);
          const uvScale = 0.42;

          if (!aboveLiquid) {
            const nx = (slopeX / VOXEL_SIZE) * 0.6;
            const nz = (slopeZ / VOXEL_SIZE) * 0.6;
            const nLen = Math.hypot(nx, 1, nz) || 1;
            const fnx = nx / nLen;
            const fny = 1 / nLen;
            const fnz = nz / nLen;

            water.positions.push(
              wx, y01, wz + VOXEL_SIZE,
              wx + VOXEL_SIZE, y11, wz + VOXEL_SIZE,
              wx + VOXEL_SIZE, y10, wz,
              wx, y00, wz,
            );

            if (slopeLen > 0.015) {
              const fdx = slopeX / slopeLen;
              const fdz = slopeZ / slopeLen;
              const rx = -fdz;
              const rz = fdx;
              const cornersXZ: ReadonlyArray<[number, number]> = [
                [wx, wz + VOXEL_SIZE],
                [wx + VOXEL_SIZE, wz + VOXEL_SIZE],
                [wx + VOXEL_SIZE, wz],
                [wx, wz],
              ];
              for (const [cxw, czw] of cornersXZ) {
                water.uvs.push((cxw * rx + czw * rz) * uvScale, (cxw * fdx + czw * fdz) * uvScale);
              }
            } else {
              water.uvs.push(
                wx * uvScale, (wz + VOXEL_SIZE) * uvScale,
                (wx + VOXEL_SIZE) * uvScale, (wz + VOXEL_SIZE) * uvScale,
                (wx + VOXEL_SIZE) * uvScale, wz * uvScale,
                wx * uvScale, wz * uvScale,
              );
            }

            const foamBoost = Math.min(0.24, slopeLen * 1.15);
            for (let k = 0; k < 4; k++) {
              water.normals.push(fnx, fny, fnz);
              water.colors.push(
                Math.min(1, rCol + foamBoost),
                Math.min(1, gCol + foamBoost * 0.85),
                Math.min(1, bCol + foamBoost * 0.7),
              );
            }
            water.indices.push(
              water.vCount, water.vCount + 1, water.vCount + 2,
              water.vCount, water.vCount + 2, water.vCount + 3,
            );
            water.vCount += 4;
          }

          const sideDefs: ReadonlyArray<[number, number, number, number, number, number, number, number, number, number]> = [
            [1, 0, wx + VOXEL_SIZE, wz + VOXEL_SIZE, wx + VOXEL_SIZE, wz, y11, y10, 1, 0],
            [-1, 0, wx, wz, wx, wz + VOXEL_SIZE, y00, y01, -1, 0],
            [0, 1, wx, wz + VOXEL_SIZE, wx + VOXEL_SIZE, wz + VOXEL_SIZE, y01, y11, 0, 1],
            [0, -1, wx + VOXEL_SIZE, wz, wx, wz, y10, y00, 0, -1],
          ];
          for (const [dx, dz, x0, z0, x1, z1, topY0, topY1, nx, nz] of sideDefs) {
            if (
              !isLiquidAt(vx + dx, vy, vz + dz) &&
              !isOpaquePadded(world, baseVx, baseVy, baseVz, vx + dx, vy, vz + dz)
            ) {
              water.positions.push(x0, wyBot, z0, x1, wyBot, z1, x1, topY1, z1, x0, topY0, z0);
              water.uvs.push(
                0, wyBot * uvScale,
                VOXEL_SIZE * uvScale, wyBot * uvScale,
                VOXEL_SIZE * uvScale, topY1 * uvScale,
                0, topY0 * uvScale,
              );
              for (let k = 0; k < 4; k++) {
                water.normals.push(nx, 0, nz);
                water.colors.push(isSludge ? 0.42 : 0.56, isSludge ? 1.15 : 0.74, isSludge ? 0.30 : 0.84);
              }
              water.indices.push(
                water.vCount, water.vCount + 1, water.vCount + 2,
                water.vCount, water.vCount + 2, water.vCount + 3,
              );
              water.vCount += 4;
            }
          }
          if (trait.isLiquid) continue;
        }

        const tileId = trait.wytexTileId;
        const col = tileId % ATLAS_COLS;
        const row = Math.floor(tileId / ATLAS_COLS);
        const u0 = col * uStep + pad;
        const u1 = (col + 1) * uStep - pad;
        const v0 = (ATLAS_ROWS - 1 - row) * vStep + pad;
        const v1 = (ATLAS_ROWS - row) * vStep - pad;

        // 2a. Vertical Climbing Ladders (column-consistent flush wall attachment so rungs NEVER float or jump!)
        if (trait.isLadder) {
          const wx = vx * VOXEL_SIZE;
          const wy = vy * VOXEL_SIZE;
          const wz = vz * VOXEL_SIZE;
          // Resolve dominant wall face across the whole vertical ladder column (vy-6 .. vy+6)
          let cntN = 0;
          let cntS = 0;
          let cntW = 0;
          let cntE = 0;
          for (let dy = -6; dy <= 6; dy++) {
            const cy = vy + dy;
            if (cy < 0 || cy >= world.sizeY) continue;
            const cb = dy === 0 ? blockId : world.getBlock(vx, cy, vz);
            if (cb !== blockId) {
              // Stop scanning across breaks above/below if already beyond adjacent cell
              if (dy > 0 && dy > 1) break;
              continue;
            }
            if (world.isSolid(vx, cy, vz - 1)) cntN++;
            if (world.isSolid(vx, cy, vz + 1)) cntS++;
            if (world.isSolid(vx - 1, cy, vz)) cntW++;
            if (world.isSolid(vx + 1, cy, vz)) cntE++;
          }
          const off = 0.05;
          let x0 = wx;
          let z0 = wz + VOXEL_SIZE * 0.5;
          let x1 = wx + VOXEL_SIZE;
          let z1 = wz + VOXEL_SIZE * 0.5;
          let nx = 0;
          let nz = 1;
          const best = Math.max(cntN, cntS, cntW, cntE);
          if (best > 0) {
            if (cntN === best) {
              z0 = wz + off;
              z1 = wz + off;
              nx = 0;
              nz = 1;
            } else if (cntS === best) {
              z0 = wz + VOXEL_SIZE - off;
              z1 = wz + VOXEL_SIZE - off;
              nx = 0;
              nz = -1;
            } else if (cntW === best) {
              x0 = wx + off;
              x1 = wx + off;
              z0 = wz;
              z1 = wz + VOXEL_SIZE;
              nx = 1;
              nz = 0;
            } else {
              x0 = wx + VOXEL_SIZE - off;
              x1 = wx + VOXEL_SIZE - off;
              z0 = wz;
              z1 = wz + VOXEL_SIZE;
              nx = -1;
              nz = 0;
            }
          }
          cutout.positions.push(x0, wy, z0, x1, wy, z1, x1, wy + VOXEL_SIZE, z1, x0, wy + VOXEL_SIZE, z0);
          for (let k = 0; k < 4; k++) {
            cutout.normals.push(nx, 0, nz);
            cutout.colors.push(0.92, 0.92, 0.92);
          }
          cutout.uvs.push(u0, v0, u1, v0, u1, v1, u0, v1);
          cutout.indices.push(cutout.vCount, cutout.vCount + 1, cutout.vCount + 2, cutout.vCount, cutout.vCount + 2, cutout.vCount + 3);
          cutout.vCount += 4;
          continue;
        }

        // 2b. Hinged Floor Trapdoors (rendered smoothly as full 2x2 animated hatches by DoorSceneRenderer!)
        if (trait.isTrapdoor) {
          continue;
        }

        // 2c. Real Stepped 3D Stairs (explicit facing 0=N/-Z, 1=S/+Z, 2=E/+X, 3=W/-X with uniform UV texel scaling)
        if (trait.isStair) {
          const wx = vx * VOXEL_SIZE;
          const wy = vy * VOXEL_SIZE;
          const wz = vz * VOXEL_SIZE;
          const half = VOXEL_SIZE * 0.5;
          const du = u1 - u0;
          const dv = v1 - v0;
          const emitBox = (x0: number, y0: number, z0: number, sx: number, sy: number, sz: number) => {
            for (let fIdx = 0; fIdx < 6; fIdx++) {
              const face = FACES[fIdx];
              const fSpanU = face.tangentU[0] !== 0 ? sx : face.tangentU[1] !== 0 ? sy : sz;
              const fSpanV = face.tangentV[0] !== 0 ? sx : face.tangentV[1] !== 0 ? sy : sz;
              const fu1 = u0 + du * Math.min(1, fSpanU / VOXEL_SIZE);
              const fv1 = v0 + dv * Math.min(1, fSpanV / VOXEL_SIZE);
              for (let c = 0; c < 4; c++) {
                const corner = face.corners[c];
                solid.positions.push(x0 + corner[0] * sx, y0 + corner[1] * sy, z0 + corner[2] * sz);
                solid.normals.push(face.dir[0], face.dir[1], face.dir[2]);
                solid.colors.push(face.shade * 0.92, face.shade * 0.92, face.shade * 0.92);
              }
              solid.uvs.push(u0, v0, fu1, v0, fu1, fv1, u0, fv1);
              solid.indices.push(solid.vCount, solid.vCount + 1, solid.vCount + 2, solid.vCount, solid.vCount + 2, solid.vCount + 3);
              solid.vCount += 4;
            }
          };
          // Bottom full slab
          emitBox(wx, wy, wz, VOXEL_SIZE, half, VOXEL_SIZE);

          const explicitFacing = world.getBlockFacing(vx, vy, vz);
          if (explicitFacing !== undefined) {
            if (explicitFacing === 0) {
              emitBox(wx, wy + half, wz, VOXEL_SIZE, half, half); // -Z North high riser
            } else if (explicitFacing === 1) {
              emitBox(wx, wy + half, wz + half, VOXEL_SIZE, half, half); // +Z South high riser
            } else if (explicitFacing === 2) {
              emitBox(wx + half, wy + half, wz, half, half, VOXEL_SIZE); // +X East high riser
            } else {
              emitBox(wx, wy + half, wz, half, half, VOXEL_SIZE); // -X West high riser
            }
          } else {
            // Fallback: orient upper step toward adjacent higher solid or stair neighbor
            const upN =
              isSolidPadded(world, baseVx, baseVy, baseVz, vx, vy, vz - 1) ||
              isSolidPadded(world, baseVx, baseVy, baseVz, vx, vy + 1, vz - 1);
            const upS =
              isSolidPadded(world, baseVx, baseVy, baseVz, vx, vy, vz + 1) ||
              isSolidPadded(world, baseVx, baseVy, baseVz, vx, vy + 1, vz + 1);
            const upW =
              isSolidPadded(world, baseVx, baseVy, baseVz, vx - 1, vy, vz) ||
              isSolidPadded(world, baseVx, baseVy, baseVz, vx - 1, vy + 1, vz);
            const upE =
              isSolidPadded(world, baseVx, baseVy, baseVz, vx + 1, vy, vz) ||
              isSolidPadded(world, baseVx, baseVy, baseVz, vx + 1, vy + 1, vz);
            if (upN && !upS) {
              emitBox(wx, wy + half, wz, VOXEL_SIZE, half, half);
            } else if (upS && !upN) {
              emitBox(wx, wy + half, wz + half, VOXEL_SIZE, half, half);
            } else if (upW && !upE) {
              emitBox(wx, wy + half, wz, half, half, VOXEL_SIZE);
            } else if (upE && !upW) {
              emitBox(wx + half, wy + half, wz, half, half, VOXEL_SIZE);
            } else {
              emitBox(wx, wy + half, wz, VOXEL_SIZE, half, half);
            }
          }
          continue;
        }

        // 2c-0. Half-height Root Flare & Timber Log Slabs (VOXEL_SIZE * 0.5 tall, tinted via trait.tintHex)
        if (trait.isSlab) {
          const wx = vx * VOXEL_SIZE;
          const wy = vy * VOXEL_SIZE;
          const wz = vz * VOXEL_SIZE;
          const slabH = VOXEL_SIZE * 0.5;
          const svMid = v0 + (v1 - v0) * 0.5;
          const tR = trait.tintHex !== undefined ? ((trait.tintHex >> 16) & 255) / 255 : 1;
          const tG = trait.tintHex !== undefined ? ((trait.tintHex >> 8) & 255) / 255 : 1;
          const tB = trait.tintHex !== undefined ? (trait.tintHex & 255) / 255 : 1;
          const env = unpackEnvField(sc.getEnvPacked(lx, ly, lz));
          const integrity = sc.getIntegrity(lx, ly, lz);
          const meta = archive.tileMeta[tileId] ?? { basePorosity: 0.5 };
          const effWet = Math.max(env.moisture, globalWetness * 0.85);
          const wetDark = 1 - effWet * meta.basePorosity * 0.34;
          const charDark = 1 - env.char * 0.72;
          const dmgDark = 0.65 + integrity * 0.35;

          for (let fIdx = 0; fIdx < 6; fIdx++) {
            const face = FACES[fIdx];
            const nx = vx + face.dir[0];
            const ny = vy + face.dir[1];
            const nz = vz + face.dir[2];
            if (fIdx !== 0 && isOpaquePadded(world, baseVx, baseVy, baseVz, nx, ny, nz)) continue;
            if (fIdx !== 0 && fIdx !== 1) {
              const nbId = getPaddedBlock(world, baseVx, baseVy, baseVz, nx, ny, nz);
              const nbTr = getBlockTrait(nbId);
              if (nbTr?.isSlab) continue;
            }
            const snowBlend = fIdx === 0 ? Math.min(0.72, globalSnowDust * 0.7) : 0;
            const baseBright = face.shade * wetDark * charDark * dmgDark;
            const cr = baseBright * tR * (1 - snowBlend) + 0.96 * snowBlend;
            const cg = baseBright * tG * (1 - snowBlend) + 0.97 * snowBlend;
            const cb = baseBright * tB * (1 - snowBlend) + 0.99 * snowBlend;

            padBlendDefaults(solid);
            let ao0 = 1, ao1 = 1, ao2 = 1, ao3 = 1;
            for (let c = 0; c < 4; c++) {
              const corner = face.corners[c];
              solid.positions.push(
                wx + corner[0] * VOXEL_SIZE,
                wy + corner[1] * slabH,
                wz + corner[2] * VOXEL_SIZE,
              );
              solid.normals.push(face.dir[0], face.dir[1], face.dir[2]);
              const ao = fIdx === 0 ? sampleCornerAOPadded(world, baseVx, baseVy, baseVz, vx, vy, vz, face, corner) : 0.9;
              if (c === 0) ao0 = ao;
              else if (c === 1) ao1 = ao;
              else if (c === 2) ao2 = ao;
              else ao3 = ao;
              solid.colors.push(cr * ao, cg * ao, cb * ao);
            }
            if (fIdx === 0 || fIdx === 1) {
              solid.uvs.push(u0, v0, u1, v0, u1, v1, u0, v1);
            } else {
              solid.uvs.push(u0, v0, u1, v0, u1, svMid, u0, svMid);
            }
            const base = solid.vCount;
            if (ao0 + ao2 > ao1 + ao3) {
              solid.indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
            } else {
              solid.indices.push(base + 1, base + 2, base + 3, base + 1, base + 3, base);
            }
            solid.vCount += 4;
            padBlendDefaults(solid);
          }
          continue;
        }

        // 2c-i. True 3D Non-Block Cave Formations (Tapered Stalagmites, Hanging Stalactites & 3-Shard Quartz Clusters!)
        // Exact 32 px/m world-matched UV scaling + water-permeable so cave streams flow right around & through them!
        if (
          blockId === BLOCK_IDS.STALAGMITE ||
          blockId === BLOCK_IDS.STALACTITE ||
          blockId === BLOCK_IDS.CAVE_CRYSTAL
        ) {
          const wx = vx * VOXEL_SIZE;
          const wy = vy * VOXEL_SIZE;
          const wz = vz * VOXEL_SIZE;
          const du = u1 - u0;
          const dv = v1 - v0;
          const hashF = (((vx * 374761393 + vy * 668265263 + vz * 1442695041) >>> 0) % 1000) / 1000;
          const emitTaperBox = (
            cx: number,
            y0: number,
            cz: number,
            sx: number,
            sy: number,
            sz: number,
            tint = 1.0,
            glow = false,
          ) => {
            padBlendDefaults(solid);
            const x0 = cx - sx * 0.5;
            const z0 = cz - sz * 0.5;
            for (let fIdx = 0; fIdx < 6; fIdx++) {
              const face = FACES[fIdx];
              const fSpanU = face.tangentU[0] !== 0 ? sx : face.tangentU[1] !== 0 ? sy : sz;
              const fSpanV = face.tangentV[0] !== 0 ? sx : face.tangentV[1] !== 0 ? sy : sz;
              const fu1 = u0 + du * Math.max(0.125, Math.min(1, fSpanU / VOXEL_SIZE));
              const fv1 = v0 + dv * Math.max(0.125, Math.min(1, fSpanV / VOXEL_SIZE));
              const br = (glow ? 1.28 : 0.94) * face.shade * tint;
              for (let c = 0; c < 4; c++) {
                const corner = face.corners[c];
                solid.positions.push(x0 + corner[0] * sx, y0 + corner[1] * sy, z0 + corner[2] * sz);
                solid.normals.push(face.dir[0], face.dir[1], face.dir[2]);
                solid.colors.push(br, br * (glow ? 1.04 : 1.0), br * (glow ? 1.12 : 1.0));
              }
              solid.uvs.push(u0, v0, fu1, v0, fu1, fv1, u0, fv1);
              solid.indices.push(solid.vCount, solid.vCount + 1, solid.vCount + 2, solid.vCount, solid.vCount + 2, solid.vCount + 3);
              solid.vCount += 4;
              padBlendDefaults(solid);
            }
          };

          const jx = (hashF - 0.5) * 0.08;
          const jz = (((hashF * 7.3) % 1) - 0.5) * 0.08;
          const mx = wx + VOXEL_SIZE * 0.5 + jx;
          const mz = wz + VOXEL_SIZE * 0.5 + jz;

          if (blockId === BLOCK_IDS.STALAGMITE) {
            // 3-tier tapered stone cone rising from cave floor (plus secondary nubbin)
            emitTaperBox(mx, wy, mz, 0.28, 0.16, 0.28, 0.96);
            emitTaperBox(mx, wy + 0.16, mz, 0.18, 0.18, 0.18, 1.0);
            emitTaperBox(mx, wy + 0.34, mz, 0.09, 0.14, 0.09, 1.05);
            if (hashF > 0.42) {
              emitTaperBox(mx + 0.12, wy, mz - 0.10, 0.12, 0.14, 0.12, 0.92);
              emitTaperBox(mx + 0.12, wy + 0.14, mz - 0.10, 0.06, 0.09, 0.06, 0.98);
            }
          } else if (blockId === BLOCK_IDS.STALACTITE) {
            // 3-tier tapered limestone icicle hanging from cave ceiling
            emitTaperBox(mx, wy + 0.34, mz, 0.26, 0.16, 0.26, 0.94);
            emitTaperBox(mx, wy + 0.16, mz, 0.16, 0.18, 0.16, 0.98);
            emitTaperBox(mx, wy + 0.03, mz, 0.08, 0.13, 0.08, 1.04);
            if (hashF > 0.45) {
              emitTaperBox(mx - 0.11, wy + 0.36, mz + 0.09, 0.11, 0.14, 0.11, 0.9);
            }
          } else {
            // 3D Faceted Glowing Cave Quartz Cluster (4 crystalline prisms of varying heights — NOT a cube!)
            emitTaperBox(mx, wy, mz, 0.24, 0.08, 0.24, 0.85, false);
            emitTaperBox(mx, wy + 0.06, mz, 0.12, 0.34, 0.12, 1.06, true);
            emitTaperBox(mx, wy + 0.40, mz, 0.06, 0.08, 0.06, 1.15, true);
            emitTaperBox(mx + 0.10, wy + 0.04, mz + 0.07, 0.09, 0.24, 0.09, 1.0, true);
            emitTaperBox(mx - 0.09, wy + 0.04, mz - 0.08, 0.08, 0.20, 0.08, 0.98, true);
            emitTaperBox(mx - 0.07, wy + 0.03, mz + 0.10, 0.07, 0.14, 0.07, 0.95, true);
          }
          continue;
        }

        // 2c-ii. Real 3D Blocky Ground Rock Cluster (NO flat 2-sided X-quad plant texture!)
        if (blockId === BLOCK_IDS.GROUND_ROCK_NODE) {
          if (vy <= 0 || !isSolidPadded(world, baseVx, baseVy, baseVz, vx, vy - 1, vz)) continue;
          const underId = getPaddedBlock(world, baseVx, baseVy, baseVz, vx, vy - 1, vz);
          const rockTileId = underId === BLOCK_IDS.RED_DESERT_SAND || underId === BLOCK_IDS.RED_DESERT_SANDSTONE
            ? 1 // SANDSTONE
            : underId === BLOCK_IDS.CREEK_GRAVEL || underId === BLOCK_IDS.WET_BENTONITE_CLAY
              ? 2 // BASALT
              : 0; // GRANITE
          const rCol = rockTileId % ATLAS_COLS;
          const rRow = Math.floor(rockTileId / ATLAS_COLS);
          const ru0 = rCol * uStep + pad;
          const ru1 = (rCol + 1) * uStep - pad;
          const rv0 = (ATLAS_ROWS - 1 - rRow) * vStep + pad;
          const rv1 = (ATLAS_ROWS - rRow) * vStep - pad;
          const rdu = ru1 - ru0;
          const rdv = rv1 - rv0;
          const wx = vx * VOXEL_SIZE;
          const wy = vy * VOXEL_SIZE;
          const wz = vz * VOXEL_SIZE;
          const seedHash = ((vx * 73 + vz * 151) & 15) / 15;
          const jx = (seedHash - 0.5) * 0.08;
          const jz = ((((vx * 31 + vz * 97) & 15) / 15) - 0.5) * 0.08;
          const emitRockBox = (x0: number, y0: number, z0: number, sx: number, sy: number, sz: number, shadeBias: number) => {
            padBlendDefaults(solid);
            for (let fIdx = 0; fIdx < 6; fIdx++) {
              const face = FACES[fIdx];
              const fSpanU = face.tangentU[0] !== 0 ? sx : face.tangentU[1] !== 0 ? sy : sz;
              const fSpanV = face.tangentV[0] !== 0 ? sx : face.tangentV[1] !== 0 ? sy : sz;
              const fu1 = ru0 + rdu * Math.min(1, fSpanU / VOXEL_SIZE);
              const fv1 = rv0 + rdv * Math.min(1, fSpanV / VOXEL_SIZE);
              for (let c = 0; c < 4; c++) {
                const corner = face.corners[c];
                solid.positions.push(x0 + corner[0] * sx, y0 + corner[1] * sy, z0 + corner[2] * sz);
                solid.normals.push(face.dir[0], face.dir[1], face.dir[2]);
                const b = face.shade * shadeBias;
                solid.colors.push(b, b, b);
              }
              solid.uvs.push(ru0, rv0, fu1, rv0, fu1, fv1, ru0, fv1);
              solid.indices.push(solid.vCount, solid.vCount + 1, solid.vCount + 2, solid.vCount, solid.vCount + 2, solid.vCount + 3);
              solid.vCount += 4;
              padBlendDefaults(solid);
            }
          };
          // Grounded multi-cobble 3D cluster seated flush at wy with exact 32 px/m world pixel scale
          emitRockBox(wx + 0.11 + jx, wy, wz + 0.12 + jz, 0.22, 0.14, 0.19, 0.94);
          emitRockBox(wx + 0.15 + jx, wy + 0.12, wz + 0.16 + jz, 0.14, 0.06, 0.12, 0.98);
          emitRockBox(wx + 0.28 + jx, wy, wz + 0.25 + jz, 0.13, 0.09, 0.13, 0.86);
          emitRockBox(wx + 0.06 + jx, wy, wz + 0.29 + jz, 0.11, 0.07, 0.10, 0.9);
          continue;
        }

        // 2c-iii. Real 3D Blocky Fallen Sticks/Twigs under trees (NO flat X-quad plant texture!)
        if (blockId === BLOCK_IDS.FALLEN_BRANCH_NODE) {
          if (vy <= 0 || !isSolidPadded(world, baseVx, baseVy, baseVz, vx, vy - 1, vz)) continue;
          const barkTile = 15; // WYTEX_TILES.LODGEPOLE_BARK
          const bCol = barkTile % ATLAS_COLS;
          const bRow = Math.floor(barkTile / ATLAS_COLS);
          const bu0 = bCol * uStep + pad;
          const bu1 = (bCol + 1) * uStep - pad;
          const bv0 = (ATLAS_ROWS - 1 - bRow) * vStep + pad;
          const bv1 = (ATLAS_ROWS - bRow) * vStep - pad;
          const bdu = bu1 - bu0;
          const bdv = bv1 - bv0;
          const wx = vx * VOXEL_SIZE;
          const wy = vy * VOXEL_SIZE;
          const wz = vz * VOXEL_SIZE;
          const emitStick = (cx: number, cy: number, cz: number, len: number, thick: number, ang: number) => {
            padBlendDefaults(solid);
            const ca = Math.cos(ang);
            const sa = Math.sin(ang);
            const hl = len * 0.5;
            const ht = thick * 0.5;
            const rotPt = (lx: number, ly: number, lz: number): [number, number, number] => [
              cx + lx * ca - lz * sa,
              cy + ly,
              cz + lx * sa + lz * ca,
            ];
            for (let fIdx = 0; fIdx < 6; fIdx++) {
              const face = FACES[fIdx];
              const fSpanU = face.tangentU[0] !== 0 ? len : face.tangentU[1] !== 0 ? thick : thick;
              const fSpanV = face.tangentV[0] !== 0 ? len : face.tangentV[1] !== 0 ? thick : thick;
              const fu1 = bu0 + bdu * Math.min(1, fSpanU / VOXEL_SIZE);
              const fv1 = bv0 + bdv * Math.min(1, fSpanV / VOXEL_SIZE);
              const nrx = face.dir[0] * ca - face.dir[2] * sa;
              const nrz = face.dir[0] * sa + face.dir[2] * ca;
              for (let c = 0; c < 4; c++) {
                const corner = face.corners[c];
                const [px, py, pz] = rotPt(
                  (corner[0] - 0.5) * 2 * hl,
                  corner[1] * thick,
                  (corner[2] - 0.5) * 2 * ht,
                );
                solid.positions.push(px, py, pz);
                solid.normals.push(nrx, face.dir[1], nrz);
                const sh = face.shade * 0.9;
                solid.colors.push(sh, sh * 0.96, sh * 0.9);
              }
              solid.uvs.push(bu0, bv0, fu1, bv0, fu1, fv1, bu0, fv1);
              solid.indices.push(solid.vCount, solid.vCount + 1, solid.vCount + 2, solid.vCount, solid.vCount + 2, solid.vCount + 3);
              solid.vCount += 4;
              padBlendDefaults(solid);
            }
          };
          const baseAng = (((vx * 41 + vz * 83) & 15) / 15) * Math.PI;
          emitStick(wx + 0.25, wy, wz + 0.24, 0.42, 0.045, baseAng);
          emitStick(wx + 0.22, wy + 0.03, wz + 0.28, 0.30, 0.038, baseAng + 0.95);
          emitStick(wx + 0.30, wy, wz + 0.18, 0.20, 0.032, baseAng - 0.6);
          continue;
        }

        // 2d. Cross-quad foliage, crops, traps & torches (grounded strictly over solid terrain!)
        if (trait.isCutout && !trait.isTreeLeaf) {
          const requiresGround = Boolean(
            trait.isFoliage || trait.isPickupNode || trait.isCrop || trait.isBurntCrop || trait.isBerryBush,
          );
          if (requiresGround && (vy <= 0 || !isSolidPadded(world, baseVx, baseVy, baseVz, vx, vy - 1, vz))) {
            continue;
          }
          const wx = vx * VOXEL_SIZE;
          const wy = vy * VOXEL_SIZE;
          const wz = vz * VOXEL_SIZE;
          const isBush = Boolean(trait.isBerryBush);
          const isCrop = Boolean(trait.isCrop || trait.isBurntCrop);
          const isPickup = Boolean(trait.isPickupNode);
          const h = VOXEL_SIZE * (isCrop ? 1.32 : isPickup ? 0.62 : isBush ? 1.06 : 1.02);
          const inset = isPickup ? 0.08 : isBush ? 0.03 : 0.04;

          const jitterX = (((vx * 37 + vz * 17) & 7) - 3.5) * 0.012;
          const jitterZ = (((vx * 13 + vz * 53) & 7) - 3.5) * 0.012;

          const quads: Array<[number, number, number, number, number, number]> = [
            [wx + inset + jitterX, wz + inset + jitterZ, wx + VOXEL_SIZE - inset + jitterX, wz + VOXEL_SIZE - inset + jitterZ, 0.7, 0.7],
            [wx + VOXEL_SIZE - inset + jitterX, wz + inset + jitterZ, wx + inset + jitterX, wz + VOXEL_SIZE - inset + jitterZ, -0.7, 0.7],
          ];
          const shadeVar = 0.88 + (((vx * 19 + vz * 29) & 7) / 7) * 0.16;
          const emissiveBoost = trait.emitsLight ? 1.4 : 1.0;
          for (const [x0, z0, x1, z1, nx, nz] of quads) {
            cutout.positions.push(x0, wy, z0, x1, wy, z1, x1, wy + h, z1, x0, wy + h, z0);
            for (let k = 0; k < 4; k++) {
              const tipBright = (k >= 2 ? 1.05 : 0.72) * emissiveBoost;
              cutout.normals.push(nx, 0.35, nz);
              cutout.colors.push(shadeVar * tipBright, shadeVar * tipBright, shadeVar * tipBright * 0.96);
            }
            cutout.uvs.push(u0, v0, u1, v0, u1, v1, u0, v1);
            cutout.indices.push(cutout.vCount, cutout.vCount + 1, cutout.vCount + 2, cutout.vCount, cutout.vCount + 2, cutout.vCount + 3);
            cutout.vCount += 4;
          }
          continue;
        }

        // 2e. Campfire Hearth thin ash pad (keeps solid raycast target while PropsRenderer draws the 3D ring, logs & flames!)
        if (blockId === BLOCK_IDS.CAMPFIRE_HEARTH) {
          const wx = vx * VOXEL_SIZE + 0.05;
          const wy = vy * VOXEL_SIZE;
          const wz = vz * VOXEL_SIZE + 0.05;
          const span = VOXEL_SIZE - 0.1;
          const ashH = 0.065;
          const du = u1 - u0;
          const dv = v1 - v0;
          for (let fIdx = 0; fIdx < 6; fIdx++) {
            const face = FACES[fIdx];
            const fSpanU = face.tangentU[0] !== 0 ? span : face.tangentU[1] !== 0 ? ashH : span;
            const fSpanV = face.tangentV[0] !== 0 ? span : face.tangentV[1] !== 0 ? ashH : span;
            const fu1 = u0 + du * Math.min(1, fSpanU / VOXEL_SIZE);
            const fv1 = v0 + dv * Math.min(1, fSpanV / VOXEL_SIZE);
            for (let c = 0; c < 4; c++) {
              const corner = face.corners[c];
              solid.positions.push(wx + corner[0] * span, wy + corner[1] * ashH, wz + corner[2] * span);
              solid.normals.push(face.dir[0], face.dir[1], face.dir[2]);
              solid.colors.push(0.28 * face.shade, 0.25 * face.shade, 0.23 * face.shade);
            }
            solid.uvs.push(u0, v0, fu1, v0, fu1, fv1, u0, fv1);
            solid.indices.push(solid.vCount, solid.vCount + 1, solid.vCount + 2, solid.vCount, solid.vCount + 2, solid.vCount + 3);
            solid.vCount += 4;
          }
          continue;
        }

        // 2f. White Picket Fence (center post + pointed pickets + horizontal stringer rails connecting to neighbors)
        if (blockId === BLOCK_IDS.WHITE_PICKET_FENCE) {
          const wx = vx * VOXEL_SIZE;
          const wy = vy * VOXEL_SIZE;
          const wz = vz * VOXEL_SIZE;
          const du = u1 - u0;
          const dv = v1 - v0;
          const emitFenceBox = (x0: number, y0: number, z0: number, sx: number, sy: number, sz: number, shadeTint = 1.0) => {
            for (let fIdx = 0; fIdx < 6; fIdx++) {
              const face = FACES[fIdx];
              const fSpanU = face.tangentU[0] !== 0 ? sx : face.tangentU[1] !== 0 ? sy : sz;
              const fSpanV = face.tangentV[0] !== 0 ? sx : face.tangentV[1] !== 0 ? sy : sz;
              const fu1 = u0 + du * Math.min(1, fSpanU / VOXEL_SIZE);
              const fv1 = v0 + dv * Math.min(1, fSpanV / VOXEL_SIZE);
              for (let c = 0; c < 4; c++) {
                const corner = face.corners[c];
                solid.positions.push(x0 + corner[0] * sx, y0 + corner[1] * sy, z0 + corner[2] * sz);
                solid.normals.push(face.dir[0], face.dir[1], face.dir[2]);
                const sh = face.shade * shadeTint;
                solid.colors.push(0.95 * sh, 0.94 * sh, 0.91 * sh);
              }
              solid.uvs.push(u0, v0, fu1, v0, fu1, fv1, u0, fv1);
              solid.indices.push(solid.vCount, solid.vCount + 1, solid.vCount + 2, solid.vCount, solid.vCount + 2, solid.vCount + 3);
              solid.vCount += 4;
            }
          };
          const conn = (dx: number, dz: number) => {
            const nb = getPaddedBlock(world, baseVx, baseVy, baseVz, vx + dx, vy, vz + dz);
            return nb === BLOCK_IDS.WHITE_PICKET_FENCE || isBlockIdOpaqueForCulling(nb);
          };
          const nConn = conn(0, -1);
          const sConn = conn(0, 1);
          const wConn = conn(-1, 0);
          const eConn = conn(1, 0);
          // Main upright picket post & chamfer cap
          emitFenceBox(wx + 0.19, wy, wz + 0.19, 0.12, 0.56, 0.12, 1.0);
          emitFenceBox(wx + 0.21, wy + 0.56, wz + 0.21, 0.08, 0.06, 0.08, 1.02);
          if (wConn) {
            emitFenceBox(wx, wy + 0.14, wz + 0.22, 0.22, 0.05, 0.06, 0.94);
            emitFenceBox(wx, wy + 0.36, wz + 0.22, 0.22, 0.05, 0.06, 0.94);
            emitFenceBox(wx + 0.04, wy + 0.02, wz + 0.20, 0.08, 0.46, 0.09, 0.98);
          }
          if (eConn) {
            emitFenceBox(wx + 0.28, wy + 0.14, wz + 0.22, 0.22, 0.05, 0.06, 0.94);
            emitFenceBox(wx + 0.28, wy + 0.36, wz + 0.22, 0.22, 0.05, 0.06, 0.94);
            emitFenceBox(wx + 0.38, wy + 0.02, wz + 0.20, 0.08, 0.46, 0.09, 0.98);
          }
          if (nConn) {
            emitFenceBox(wx + 0.22, wy + 0.14, wz, 0.06, 0.05, 0.22, 0.94);
            emitFenceBox(wx + 0.22, wy + 0.36, wz, 0.06, 0.05, 0.22, 0.94);
            emitFenceBox(wx + 0.20, wy + 0.02, wz + 0.04, 0.09, 0.46, 0.08, 0.98);
          }
          if (sConn) {
            emitFenceBox(wx + 0.22, wy + 0.14, wz + 0.28, 0.06, 0.05, 0.22, 0.94);
            emitFenceBox(wx + 0.22, wy + 0.36, wz + 0.28, 0.06, 0.05, 0.22, 0.94);
            emitFenceBox(wx + 0.20, wy + 0.02, wz + 0.38, 0.09, 0.46, 0.08, 0.98);
          }
          continue;
        }

        // 3. Hinged Doors are rendered smoothly in 3D by DoorSceneRenderer
        if (trait.isDoor) {
          continue;
        }

        // 3b. Bespoke 3x2x2 Workbenches are rendered by WorkbenchSceneRenderer
        if (trait.workstationKind) {
          continue;
        }

        // 4. Fancy See-Through Tree Leaves, Translucent Glass, or Standard Solid Block
        const isLeaf = Boolean(trait.isTreeLeaf);
        const isGlass = Boolean(trait.isGlass);
        const target = isLeaf ? cutout : isGlass ? glass : solid;

        const env = unpackEnvField(sc.getEnvPacked(lx, ly, lz));
        const integrity = sc.getIntegrity(lx, ly, lz);
        const meta = archive.tileMeta[tileId] ?? { basePorosity: 0.5 };
        const effWet = Math.max(env.moisture, globalWetness * 0.85);
        const wetDark = isGlass ? 1.0 : 1 - effWet * meta.basePorosity * 0.34;
        const charDark = 1 - env.char * 0.72;
        const dmgDark = 0.65 + integrity * 0.35;

        for (let fIdx = 0; fIdx < 6; fIdx++) {
          const face = FACES[fIdx];
          const nx = vx + face.dir[0];
          const ny = vy + face.dir[1];
          const nz = vz + face.dir[2];

          const nbId = getPaddedBlock(world, baseVx, baseVy, baseVz, nx, ny, nz);
          const nbOpaque = ny < 0 ? true : isBlockIdOpaqueForCulling(nbId);
          if (isGlass) {
            if (nbId === blockId || nbOpaque) continue;
          } else if (isLeaf) {
            if (nbOpaque) continue;
            // Cull strictly interior faces between identical adjacent leaves so crowns stay crisp & fast!
            if (nbId === blockId) continue;
          } else {
            if (nbOpaque) continue;
          }

          const isTop = fIdx === 0;
          const snowBlend =
            isTop && !isGlass && !trait.emitsHeatK && blockId !== BLOCK_IDS.SNOW_DRIFT
              ? Math.min(0.82, globalSnowDust * (isLeaf ? 0.6 : 0.78))
              : 0;

          const tR = trait.tintHex !== undefined ? ((trait.tintHex >> 16) & 255) / 255 : 1;
          const tG = trait.tintHex !== undefined ? ((trait.tintHex >> 8) & 255) / 255 : 1;
          const tB = trait.tintHex !== undefined ? (trait.tintHex & 255) / 255 : 1;
          const baseBright = (isLeaf ? 0.82 + (isTop ? 0.18 : 0.06) : face.shade) * wetDark * charDark * dmgDark * (trait.emitsLight ? 1.42 : 1.0);
          const cr = baseBright * tR * (1 - snowBlend) + 0.96 * snowBlend;
          const cg = baseBright * tG * (1 - snowBlend) + 0.97 * snowBlend;
          const cb = baseBright * tB * (1 - snowBlend) + 0.99 * snowBlend;

          // Only blend strictly coplanar top terrain faces (zero vertical cliff smearing or seam fighting!)
          const solidBlendTile =
            target === solid &&
            fIdx === 0 &&
            world.isNaturalTerrainBlock(blockId)
              ? computeTerrainBlendForFacePadded(world, baseVx, baseVy, baseVz, vx, vy, vz, blockId, face)
              : -1;

          if (target === solid) padBlendDefaults(solid);

          let ao0 = 1, ao1 = 1, ao2 = 1, ao3 = 1;
          for (let c = 0; c < 4; c++) {
            const corner = face.corners[c];
            target.positions.push(
              (vx + corner[0]) * VOXEL_SIZE,
              (vy + corner[1]) * VOXEL_SIZE,
              (vz + corner[2]) * VOXEL_SIZE,
            );
            if (isLeaf) {
              // Softened outward-upward leaf normals eliminate harsh faceted dark sides on tree canopies
              target.normals.push(face.dir[0] * 0.45, Math.max(0.35, face.dir[1] * 0.65 + 0.45), face.dir[2] * 0.45);
            } else {
              target.normals.push(face.dir[0], face.dir[1], face.dir[2]);
            }

            const ao = !isGlass && !isLeaf ? sampleCornerAOPadded(world, baseVx, baseVy, baseVz, vx, vy, vz, face, corner) : isLeaf ? 0.95 : 1.0;
            if (c === 0) ao0 = ao;
            else if (c === 1) ao1 = ao;
            else if (c === 2) ao2 = ao;
            else ao3 = ao;
            target.colors.push(cr * ao, cg * ao, cb * ao);
          }

          target.uvs.push(u0, v0, u1, v0, u1, v1, u0, v1);

          if (target === solid && solidBlendTile >= 0) {
            const bCol = solidBlendTile % ATLAS_COLS;
            const bRow = Math.floor(solidBlendTile / ATLAS_COLS);
            // Extra interior half-texel safe pad prevents mipmap bleed from neighboring atlas tiles
            const safePad = pad + uStep * 0.04;
            const safePadV = pad + vStep * 0.04;
            const bu0 = bCol * uStep + safePad;
            const bu1 = (bCol + 1) * uStep - safePad;
            const bv0 = (ATLAS_ROWS - 1 - bRow) * vStep + safePadV;
            const bv1 = (ATLAS_ROWS - bRow) * vStep - safePadV;
            solid.blendUvs.push(bu0, bv0, bu1, bv0, bu1, bv1, bu0, bv1);
            solid.blendWeights.push(_blendWeights[0], _blendWeights[1], _blendWeights[2], _blendWeights[3]);
          }

          // Anisotropy-free AO diagonal triangulation
          const base = target.vCount;
          if (ao0 + ao2 < ao1 + ao3) {
            target.indices.push(base + 1, base + 2, base + 3, base + 1, base + 3, base);
          } else {
            target.indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
          }
          target.vCount += 4;
          if (target === solid && solidBlendTile < 0) padBlendDefaults(solid);
        }

        // 5. Crisp Blocky Outer Foliage Tufts only on outer canopy voxels (clean silhouette, zero inner clutter!)
        if (isLeaf) {
          const exposedAir =
            getPaddedBlock(world, baseVx, baseVy, baseVz, vx, vy + 1, vz) === BLOCK_IDS.AIR ||
            getPaddedBlock(world, baseVx, baseVy, baseVz, vx + 1, vy, vz) === BLOCK_IDS.AIR ||
            getPaddedBlock(world, baseVx, baseVy, baseVz, vx - 1, vy, vz) === BLOCK_IDS.AIR ||
            getPaddedBlock(world, baseVx, baseVy, baseVz, vx, vy, vz + 1) === BLOCK_IDS.AIR ||
            getPaddedBlock(world, baseVx, baseVy, baseVz, vx, vy, vz - 1) === BLOCK_IDS.AIR;
          if (exposedAir && ((vx * 7 + vy * 13 + vz * 19) & 3) === 0) {
            const wx = vx * VOXEL_SIZE;
            const wy = vy * VOXEL_SIZE;
            const wz = vz * VOXEL_SIZE;
            const overhang = 0.075;
            const shadeF = 0.90 + (((vx * 13 + vy * 7 + vz * 23) & 7) / 7) * 0.1;
            const leafQuads: Array<[number, number, number, number]> = [
              [wx - overhang, wz - overhang, wx + VOXEL_SIZE + overhang, wz + VOXEL_SIZE + overhang],
              [wx + VOXEL_SIZE + overhang, wz - overhang, wx - overhang, wz + VOXEL_SIZE + overhang],
            ];
            for (const [x0, z0, x1, z1] of leafQuads) {
              cutout.positions.push(
                x0, wy - overhang * 0.4, z0,
                x1, wy - overhang * 0.4, z1,
                x1, wy + VOXEL_SIZE + overhang * 0.55, z1,
                x0, wy + VOXEL_SIZE + overhang * 0.55, z0,
              );
              for (let k = 0; k < 4; k++) {
                cutout.normals.push(0, 1, 0);
                cutout.colors.push(shadeF, shadeF, shadeF);
              }
              cutout.uvs.push(u0, v0, u1, v0, u1, v1, u0, v1);
              cutout.indices.push(cutout.vCount, cutout.vCount + 1, cutout.vCount + 2, cutout.vCount, cutout.vCount + 2, cutout.vCount + 3);
              cutout.vCount += 4;
            }
          }
        }

        // 6. Subtle Grass Tuft Patches on exposed natural meadow/loam tops (removed automatically if foliage sits above!)
        if (
          world.isNaturalTerrainBlock(blockId) &&
          (blockId === BLOCK_IDS.HIGH_PLAINS_LOAM || blockId === BLOCK_IDS.MEADOW_SOD) &&
          getPaddedBlock(world, baseVx, baseVy, baseVz, vx, vy + 1, vz) === BLOCK_IDS.AIR &&
          world.getDynamicTerrainSlabBlock(vx, vy + 1, vz) === BLOCK_IDS.AIR &&
          (((vx * 73 + vz * 151) & 7) === 0 || ((vx * 31 + vz * 97) & 11) === 0)
        ) {
          const gtTile = 95; // WYTEX_TILES.GRASS_TUFT
          const gtCol = gtTile % ATLAS_COLS;
          const gtRow = Math.floor(gtTile / ATLAS_COLS);
          const gu0 = gtCol * uStep + pad;
          const gu1 = (gtCol + 1) * uStep - pad;
          const gv0 = (ATLAS_ROWS - 1 - gtRow) * vStep + pad;
          const gv1 = (ATLAS_ROWS - gtRow) * vStep - pad;
          const wx = vx * VOXEL_SIZE;
          const wy = (vy + 1) * VOXEL_SIZE;
          const wz = vz * VOXEL_SIZE;
          const gh = 0.24;
          const inset = 0.08;
          cutout.positions.push(
            wx + inset, wy, wz + inset,
            wx + VOXEL_SIZE - inset, wy, wz + VOXEL_SIZE - inset,
            wx + VOXEL_SIZE - inset, wy + gh, wz + VOXEL_SIZE - inset,
            wx + inset, wy + gh, wz + inset,
          );
          for (let k = 0; k < 4; k++) {
            cutout.normals.push(0.7, 0.4, 0.7);
            cutout.colors.push(0.86, 0.9, 0.82);
          }
          cutout.uvs.push(gu0, gv0, gu1, gv0, gu1, gv1, gu0, gv1);
          cutout.indices.push(cutout.vCount, cutout.vCount + 1, cutout.vCount + 2, cutout.vCount, cutout.vCount + 2, cutout.vCount + 3);
          cutout.vCount += 4;
        }
      }
    }
  }

  return {
    solidGeo: finishAccum(solid, true),
    cutoutGeo: finishAccum(cutout, false),
    glassGeo: finishAccum(glass, false),
    waterGeo: finishAccum(water, false),
  };
}

/**
 * Multi-tier skirted radial clipmap LOD terrain mesh builder (2x2, 4x4, 8x8, 16x16 voxel stride rings)
 * strictly skipping any chunk column already rendered by LOD0 subchunks + continuous downward skirts
 * on ring borders and height drops so LOD transitions have ZERO cracks, holes, or Z-fighting!
 */
export function buildLodTerrainRing(
  sampleHeightAndTile: (vx: number, vz: number) => { vy: number; tileId: number; tintR: number; tintG: number; tintB: number },
  centerVx: number,
  centerVz: number,
  innerRadiusVox: number,
  outerRadiusVox: number,
  strideVox: number,
  isColumnLoaded?: (cx: number, cz: number) => boolean,
  ySinkM = 0.04,
  waterLevelVy = 10,
): THREE.BufferGeometry | null {
  const acc = resetAccum(_scSolid);
  const uStep = 1 / ATLAS_COLS;
  const vStep = 1 / ATLAS_ROWS;
  const pad = 0.0028;
  const step = Math.max(1, strideVox);

  const alignedCenterX = Math.floor(centerVx / step) * step;
  const alignedCenterZ = Math.floor(centerVz / step) * step;
  const spanM = step * VOXEL_SIZE;

  const sampleCache = _lodSampleCache;
  if (sampleCache.size > 24000) {
    let evicted = 0;
    for (const oldKey of sampleCache.keys()) {
      sampleCache.delete(oldKey);
      if (++evicted >= 6000) break;
    }
  }
  const sampleCached = (sx: number, sz: number) => {
    const key = (sx + 2097152) * 4194304 + (sz + 2097152);
    let hit = sampleCache.get(key);
    if (!hit) {
      hit = sampleHeightAndTile(sx, sz);
      sampleCache.set(key, hit);
    }
    return hit;
  };

  const isCellActive = (dx: number, dz: number): boolean => {
    const dist = Math.hypot(dx + step * 0.5, dz + step * 0.5);
    if (dist < innerRadiusVox || dist >= outerRadiusVox) return false;
    if (!isColumnLoaded) return true;
    const vx = alignedCenterX + dx;
    const vz = alignedCenterZ + dz;
    const cx0 = Math.floor(vx / SUBCHUNK_SIZE);
    const cz0 = Math.floor(vz / SUBCHUNK_SIZE);
    const cx1 = Math.floor((vx + step - 1) / SUBCHUNK_SIZE);
    const cz1 = Math.floor((vz + step - 1) / SUBCHUNK_SIZE);
    return !(
      isColumnLoaded(cx0, cz0) ||
      isColumnLoaded(cx1, cz0) ||
      isColumnLoaded(cx0, cz1) ||
      isColumnLoaded(cx1, cz1)
    );
  };

  for (let dz = -outerRadiusVox; dz < outerRadiusVox; dz += step) {
    const vz = alignedCenterZ + dz;
    for (let dx = -outerRadiusVox; dx < outerRadiusVox; dx += step) {
      if (!isCellActive(dx, dz)) continue;

      const vx = alignedCenterX + dx;
      const sample = sampleCached(vx + (step >> 1), vz + (step >> 1));
      const isWaterCell = sample.vy < waterLevelVy;
      const effVy = isWaterCell ? waterLevelVy : sample.vy;
      const topY = (effVy + (isWaterCell ? 0.88 : 1.0)) * VOXEL_SIZE - ySinkM;
      const botY = Math.max(0, effVy - Math.max(6, step * 2)) * VOXEL_SIZE;
      const wx = vx * VOXEL_SIZE;
      const wz = vz * VOXEL_SIZE;

      const tId = isWaterCell ? 4 : sample.tileId;
      const col = tId % ATLAS_COLS;
      const row = Math.floor(tId / ATLAS_COLS);
      const u0 = col * uStep + pad;
      const u1 = (col + 1) * uStep - pad;
      const v0 = (ATLAS_ROWS - 1 - row) * vStep + pad;
      const v1 = (ATLAS_ROWS - row) * vStep - pad;

      const tr = isWaterCell ? 0.24 : sample.tintR;
      const tg = isWaterCell ? 0.50 : sample.tintG;
      const tb = isWaterCell ? 0.62 : sample.tintB;

      // Top face
      const topShade = isWaterCell ? 0.96 : 0.92;
      acc.positions.push(
        wx, topY, wz + spanM,
        wx + spanM, topY, wz + spanM,
        wx + spanM, topY, wz,
        wx, topY, wz,
      );
      for (let k = 0; k < 4; k++) {
        acc.normals.push(0, 1, 0);
        acc.colors.push(tr * topShade, tg * topShade, tb * topShade);
      }
      acc.uvs.push(u0, v0, u1, v0, u1, v1, u0, v1);
      acc.indices.push(acc.vCount, acc.vCount + 1, acc.vCount + 2, acc.vCount, acc.vCount + 2, acc.vCount + 3);
      acc.vCount += 4;

      // Downward skirts where neighbor drops below OR crosses a ring/LOD0 boundary (zero horizon cracks!)
      const sideDefs: ReadonlyArray<[number, number, number, number, number, number, number, number, number]> = [
        [0, step, wx, wz + spanM, wx + spanM, wz + spanM, 0, 0, 1],
        [0, -step, wx + spanM, wz, wx, wz, 0, 0, -1],
        [step, 0, wx + spanM, wz + spanM, wx + spanM, wz, 1, 0, 0],
        [-step, 0, wx, wz, wx, wz + spanM, -1, 0, 0],
      ];
      for (const [ox, oz, x0, z0, x1, z1, nx, ny, nz] of sideDefs) {
        const nbActive = isCellActive(dx + ox, dz + oz);
        const nb = sampleCached(vx + ox + (step >> 1), vz + oz + (step >> 1));
        const nbEffVy = nb.vy < waterLevelVy ? waterLevelVy : nb.vy;
        const nbTopY = (nbEffVy + (nb.vy < waterLevelVy ? 0.88 : 1.0)) * VOXEL_SIZE - ySinkM;
        if (!nbActive || nbTopY < topY - 0.01) {
          const dropY = !nbActive
            ? Math.max(0, topY - Math.max(2.0, step * VOXEL_SIZE * 0.8))
            : Math.max(botY, nbTopY - VOXEL_SIZE * 1.5);
          const sShade = nx !== 0 ? (nx > 0 ? 0.72 : 0.56) : nz > 0 ? 0.78 : 0.52;
          acc.positions.push(x0, dropY, z0, x1, dropY, z1, x1, topY, z1, x0, topY, z0);
          for (let k = 0; k < 4; k++) {
            acc.normals.push(nx, ny, nz);
            acc.colors.push(tr * sShade, tg * sShade, tb * sShade);
          }
          acc.uvs.push(u0, v0, u1, v0, u1, v1, u0, v1);
          acc.indices.push(acc.vCount, acc.vCount + 1, acc.vCount + 2, acc.vCount, acc.vCount + 2, acc.vCount + 3);
          acc.vCount += 4;
        }
      }
    }
  }

  return finishAccum(acc, false);
}

/**
 * Face-culled compound debris geometry builder for detached collapsing physics structures!
 * Preserves exact block shapes (stairs/slabs/full blocks) and exact .wytex tile UVs with ZERO Z-fighting!
 */
export function buildDetachedBodyGeometry(
  cells: ReadonlyArray<{ lx: number; ly: number; lz: number; blockId: number }>,
): THREE.BufferGeometry | null {
  if (cells.length === 0) return null;
  const acc = resetAccum(_scSolid);
  const occupied = new Set<string>();
  for (const c of cells) {
    const tr = getBlockTrait(c.blockId);
    if (tr && tr.isSolid && !tr.isCutout && !tr.isStair) {
      occupied.add(`${c.lx},${c.ly},${c.lz}`);
    }
  }

  const uStep = 1 / ATLAS_COLS;
  const vStep = 1 / ATLAS_ROWS;
  const pad = 0.0014;

  const emitCellBox = (
    x0: number,
    y0: number,
    z0: number,
    sx: number,
    sy: number,
    sz: number,
    tileId: number,
    cullKey?: [number, number, number],
  ) => {
    const col = tileId % ATLAS_COLS;
    const row = Math.floor(tileId / ATLAS_COLS);
    const u0 = col * uStep + pad;
    const u1 = (col + 1) * uStep - pad;
    const v0 = (ATLAS_ROWS - 1 - row) * vStep + pad;
    const v1 = (ATLAS_ROWS - row) * vStep - pad;
    const du = u1 - u0;
    const dv = v1 - v0;

    for (let fIdx = 0; fIdx < 6; fIdx++) {
      const face = FACES[fIdx];
      if (cullKey) {
        const nk = `${cullKey[0] + face.dir[0]},${cullKey[1] + face.dir[1]},${cullKey[2] + face.dir[2]}`;
        if (occupied.has(nk)) continue;
      }
      const fSpanU = face.tangentU[0] !== 0 ? sx : face.tangentU[1] !== 0 ? sy : sz;
      const fSpanV = face.tangentV[0] !== 0 ? sx : face.tangentV[1] !== 0 ? sy : sz;
      const fu1 = u0 + du * Math.min(1, fSpanU / VOXEL_SIZE);
      const fv1 = v0 + dv * Math.min(1, fSpanV / VOXEL_SIZE);
      for (let k = 0; k < 4; k++) {
        const corner = face.corners[k];
        acc.positions.push(x0 + corner[0] * sx, y0 + corner[1] * sy, z0 + corner[2] * sz);
        acc.normals.push(face.dir[0], face.dir[1], face.dir[2]);
        acc.colors.push(face.shade * 0.94, face.shade * 0.94, face.shade * 0.94);
      }
      acc.uvs.push(u0, v0, fu1, v0, fu1, fv1, u0, fv1);
      acc.indices.push(acc.vCount, acc.vCount + 1, acc.vCount + 2, acc.vCount, acc.vCount + 2, acc.vCount + 3);
      acc.vCount += 4;
    }
  };

  for (const c of cells) {
    const tr = getBlockTrait(c.blockId);
    const tileId = tr?.wytexTileId ?? 0;
    const bx = c.lx * VOXEL_SIZE - VOXEL_SIZE * 0.5;
    const by = c.ly * VOXEL_SIZE - VOXEL_SIZE * 0.5;
    const bz = c.lz * VOXEL_SIZE - VOXEL_SIZE * 0.5;
    if (tr?.isStair) {
      const half = VOXEL_SIZE * 0.5;
      emitCellBox(bx, by, bz, VOXEL_SIZE, half, VOXEL_SIZE, tileId);
      emitCellBox(bx, by + half, bz, VOXEL_SIZE, half, half, tileId);
    } else {
      emitCellBox(bx, by, bz, VOXEL_SIZE, VOXEL_SIZE, VOXEL_SIZE, tileId, [c.lx, c.ly, c.lz]);
    }
  }

  return finishAccum(acc, false);
}

/**
 * 5-Tier Progressive LOD Specification:
 * - Tier 0: 3/4 detail (close low-LOD, 3/4 shadow quality)
 * - Tier 1: 1/2 detail (mid-near LOD, 1/2 shadow quality)
 * - Tier 2: 1/3 detail (mid LOD, 1/3 shadow quality)
 * - Tier 3: 1/4 detail (far LOD, 1/4 shadow quality)
 * - Tier 4: 1/8 detail (horizon LOD, NO shadow rendering!)
 */
export interface LodTierSpec {
  id: number;
  label: '3/4' | '1/2' | '1/3' | '1/4' | '1/8';
  detailFraction: number;
  strideVox: number;
  ringSpanVox: number;
  ySinkM: number;
  castShadow: boolean;
  receiveShadow: boolean;
  shadowQuality: number;
  treeStepVox: number;
}

export const LOD_TIER_SPECS: readonly LodTierSpec[] = [
  { id: 0, label: '3/4', detailFraction: 0.75, strideVox: 4, ringSpanVox: 48, ySinkM: 0.02, castShadow: true, receiveShadow: true, shadowQuality: 0.75, treeStepVox: 10 },
  { id: 1, label: '1/2', detailFraction: 0.5, strideVox: 6, ringSpanVox: 72, ySinkM: 0.04, castShadow: true, receiveShadow: true, shadowQuality: 0.5, treeStepVox: 14 },
  { id: 2, label: '1/3', detailFraction: 1 / 3, strideVox: 8, ringSpanVox: 96, ySinkM: 0.06, castShadow: true, receiveShadow: true, shadowQuality: 1 / 3, treeStepVox: 18 },
  { id: 3, label: '1/4', detailFraction: 0.25, strideVox: 12, ringSpanVox: 120, ySinkM: 0.09, castShadow: false, receiveShadow: true, shadowQuality: 0.25, treeStepVox: 24 },
  { id: 4, label: '1/8', detailFraction: 0.125, strideVox: 20, ringSpanVox: 180, ySinkM: 0.14, castShadow: false, receiveShadow: false, shadowQuality: 0, treeStepVox: 38 },
];

/**
 * Builds crisp merged voxel LOD Trees (conifers, giant pines & golden aspens) AND LOD Structures
 * (red barns, frontier towns, cabins, watchtowers, silos, suburbs) across a given LOD ring!
 */
export function buildLodFoliageAndStructures(
  sampleHeightVy: (vx: number, vz: number) => number,
  sampleTreeHint: (vx: number, vz: number) => { kind: 'conifer' | 'aspen' | 'pine'; heightVox: number; crownR: number } | null,
  landmarks: ReadonlyArray<LodStructureHint>,
  centerVx: number,
  centerVz: number,
  innerRadiusVox: number,
  outerRadiusVox: number,
  treeStepVox: number,
  detailFraction: number,
  isColumnLoaded?: (cx: number, cz: number) => boolean,
  isLandmarkLoaded?: (lm: LodStructureHint) => boolean,
  includeInnerUnloaded = false,
): THREE.BufferGeometry | null {
  const acc = resetAccum(_scSolid);
  const uStep = 1 / ATLAS_COLS;
  const vStep = 1 / ATLAS_ROWS;
  const pad = 0.0022;

  const emitBox = (
    cx: number,
    y0: number,
    cz: number,
    sx: number,
    sy: number,
    sz: number,
    tileId: number,
    r: number,
    g: number,
    b: number,
  ) => {
    const col = tileId % ATLAS_COLS;
    const row = Math.floor(tileId / ATLAS_COLS);
    const u0 = col * uStep + pad;
    const u1 = (col + 1) * uStep - pad;
    const v0 = (ATLAS_ROWS - 1 - row) * vStep + pad;
    const v1 = (ATLAS_ROWS - row) * vStep - pad;
    const x0 = cx - sx * 0.5;
    const z0 = cz - sz * 0.5;
    for (let fIdx = 0; fIdx < 6; fIdx++) {
      if (fIdx === 1) continue; // skip underside on LOD trees/buildings for perf
      const face = FACES[fIdx];
      const sh = face.shade;
      for (let k = 0; k < 4; k++) {
        const corner = face.corners[k];
        acc.positions.push(x0 + corner[0] * sx, y0 + corner[1] * sy, z0 + corner[2] * sz);
        acc.normals.push(face.dir[0], face.dir[1], face.dir[2]);
        acc.colors.push(r * sh, g * sh, b * sh);
      }
      acc.uvs.push(u0, v0, u1, v0, u1, v1, u0, v1);
      acc.indices.push(acc.vCount, acc.vCount + 1, acc.vCount + 2, acc.vCount, acc.vCount + 2, acc.vCount + 3);
      acc.vCount += 4;
    }
  };

  // Pre-filter landmarks once for this LOD ring so the tree loop doesn't scan every landmark in the world
  let maxLmRadius = 0;
  for (const lm of landmarks) {
    if (lm.radiusVx > maxLmRadius) maxLmRadius = lm.radiusVx;
  }
  const step = Math.max(6, treeStepVox);
  const nearbySearchR = outerRadiusVox + maxLmRadius + step + 8;
  const nearbySearchRSq = nearbySearchR * nearbySearchR;
  const nearbyLandmarks: LodStructureHint[] = [];
  for (const lm of landmarks) {
    const ldx = lm.vx - centerVx;
    const ldz = lm.vz - centerVz;
    if (ldx * ldx + ldz * ldz <= nearbySearchRSq) {
      nearbyLandmarks.push(lm);
    }
  }

  // 1. LOD Trees across the ring (skipping already-loaded LOD0 chunk columns!)
  const alignedX = Math.floor(centerVx / step) * step;
  const alignedZ = Math.floor(centerVz / step) * step;
  const innerRadiusSq = innerRadiusVox * innerRadiusVox;
  const outerRadiusSq = outerRadiusVox * outerRadiusVox;
  for (let dz = -outerRadiusVox; dz < outerRadiusVox; dz += step) {
    const vz = alignedZ + dz;
    for (let dx = -outerRadiusVox; dx < outerRadiusVox; dx += step) {
      const distSq = dx * dx + dz * dz;
      if (distSq < innerRadiusSq || distSq >= outerRadiusSq) continue;
      const vx = alignedX + dx;
      const cx = Math.floor(vx / SUBCHUNK_SIZE);
      const cz = Math.floor(vz / SUBCHUNK_SIZE);
      if (isColumnLoaded && isColumnLoaded(cx, cz)) continue;

      const hint = sampleTreeHint(vx, vz);
      if (!hint) continue;
      // Avoid planting LOD trees right on top of a landmark site
      let onLandmark = false;
      for (const lm of nearbyLandmarks) {
        const ldx = vx - lm.vx;
        const ldz = vz - lm.vz;
        const clearR = lm.radiusVx + 6;
        if (ldx * ldx + ldz * ldz < clearR * clearR) {
          onLandmark = true;
          break;
        }
      }
      if (onLandmark) continue;

      const gy = sampleHeightVy(vx, vz);
      const wx = (vx + 0.5) * VOXEL_SIZE;
      const wy = (gy + 1) * VOXEL_SIZE - 0.1;
      const wz = (vz + 0.5) * VOXEL_SIZE;
      const hM = hint.heightVox * VOXEL_SIZE;
      const rM = hint.crownR * VOXEL_SIZE * (detailFraction <= 0.2 ? 1.35 : 1.15);

      const barkTile = hint.kind === 'aspen' ? 16 : 14; // ASPEN_BARK / LODGEPOLE_BARK
      const leafTile = hint.kind === 'aspen' ? 17 : 15; // ASPEN_LEAVES / PINE_NEEDLES
      const lr = hint.kind === 'aspen' ? 0.96 : 0.78;
      const lg = hint.kind === 'aspen' ? 0.92 : 0.88;
      const lb = hint.kind === 'aspen' ? 0.64 : 0.74;

      // Trunk + tiered crown matching tier detail fraction!
      const trunkW = Math.max(0.45, VOXEL_SIZE * (hint.kind === 'pine' ? 1.4 : 1.0));
      emitBox(wx, wy, wz, trunkW, hM * 0.55, trunkW, barkTile, 0.84, 0.8, 0.74);
      if (detailFraction >= 0.45) {
        // 3-tier crisp conifer/aspen canopy
        emitBox(wx, wy + hM * 0.28, wz, rM * 2.1, hM * 0.30, rM * 2.1, leafTile, lr, lg, lb);
        emitBox(wx, wy + hM * 0.54, wz, rM * 1.45, hM * 0.28, rM * 1.45, leafTile, lr * 1.04, lg * 1.04, lb * 1.04);
        emitBox(wx, wy + hM * 0.78, wz, rM * 0.78, hM * 0.24, rM * 0.78, leafTile, lr * 1.08, lg * 1.08, lb * 1.08);
      } else if (detailFraction >= 0.22) {
        // 2-tier medium LOD canopy
        emitBox(wx, wy + hM * 0.30, wz, rM * 2.0, hM * 0.38, rM * 2.0, leafTile, lr, lg, lb);
        emitBox(wx, wy + hM * 0.64, wz, rM * 1.15, hM * 0.34, rM * 1.15, leafTile, lr * 1.05, lg * 1.05, lb * 1.05);
      } else {
        // Ultra-fast 1-box distant horizon tree silhouette
        emitBox(wx, wy + hM * 0.32, wz, rM * 2.1, hM * 0.66, rM * 2.1, leafTile, lr, lg, lb);
      }
    }
  }

  // 2. LOD Structures / Distant Landmark Silhouettes (barns, towns, watchtowers, cabins, silos, suburbs!)
  for (const lm of nearbyLandmarks) {
    const ldx = lm.vx - centerVx;
    const ldz = lm.vz - centerVz;
    const distSq = ldx * ldx + ldz * ldz;
    if (distSq >= outerRadiusSq) continue;
    if (distSq < innerRadiusSq) {
      // Innermost ring covers unloaded structures right at the streaming boundary so buildings NEVER pop out
      if (!includeInnerUnloaded) continue;
      if (isLandmarkLoaded && isLandmarkLoaded(lm)) continue;
      if (!isLandmarkLoaded) {
        const cx = Math.floor(lm.vx / SUBCHUNK_SIZE);
        const cz = Math.floor(lm.vz / SUBCHUNK_SIZE);
        if (isColumnLoaded && isColumnLoaded(cx, cz)) continue;
      }
    } else {
      if (isLandmarkLoaded) {
        if (isLandmarkLoaded(lm)) continue;
      } else {
        const cx = Math.floor(lm.vx / SUBCHUNK_SIZE);
        const cz = Math.floor(lm.vz / SUBCHUNK_SIZE);
        if (isColumnLoaded && isColumnLoaded(cx, cz)) continue;
      }
    }

    const wx = lm.vx * VOXEL_SIZE;
    const wy = (lm.vy + 1) * VOXEL_SIZE - 0.15;
    const wz = lm.vz * VOXEL_SIZE;

    if (lm.kind === 'watchtower') {
      // Tall timber stilts + elevated lookout cab + pyramid roof
      emitBox(wx, wy, wz, 2.2, 9.5, 2.2, 20, 0.74, 0.66, 0.56);
      emitBox(wx, wy + 9.5, wz, 4.4, 3.0, 4.4, 21, 0.88, 0.82, 0.74);
      emitBox(wx, wy + 12.5, wz, 5.2, 1.4, 5.2, 23, 0.54, 0.44, 0.38);
    } else if (lm.kind === 'ranch_farm') {
      // Iconic Red Barn + Timber Farmhouse silhouette
      emitBox(wx - 5.5, wy, wz, 8.5, 5.2, 11.0, 29, 0.92, 0.32, 0.28);
      emitBox(wx - 5.5, wy + 5.2, wz, 9.2, 2.4, 11.4, 23, 0.44, 0.44, 0.46);
      emitBox(wx + 6.5, wy, wz + 2.0, 7.5, 4.2, 7.0, 20, 0.86, 0.76, 0.64);
      emitBox(wx + 6.5, wy + 4.2, wz + 2.0, 8.2, 1.8, 7.6, 23, 0.42, 0.36, 0.32);
    } else if (lm.kind === 'frontier_town' || lm.kind === 'suburb') {
      // Multi-building town block silhouette along main street
      const offsets: ReadonlyArray<[number, number, number, number, number, number, number]> = [
        [-11, -7, 7.0, 5.2, 6.5, 20, 0.84],
        [0, -8, 8.0, 6.4, 7.0, 22, 0.82],
        [11, -7, 7.5, 5.0, 6.5, 29, 0.86],
        [-10, 8, 7.2, 4.8, 6.4, 21, 0.85],
        [3, 8, 9.0, 5.8, 7.0, 20, 0.80],
        [13, 8, 6.5, 4.5, 6.0, 22, 0.84],
      ];
      for (const [ox, oz, sx, sy, sz, tile, tone] of offsets) {
        emitBox(wx + ox, wy, wz + oz, sx, sy, sz, tile, tone, tone * 0.96, tone * 0.9);
        emitBox(wx + ox, wy + sy, wz + oz, sx + 0.6, 1.6, sz + 0.6, 23, 0.42, 0.38, 0.36);
      }
    } else if (lm.kind === 'grain_silo') {
      emitBox(wx, wy, wz, 4.6, 12.0, 4.6, 25, 0.76, 0.78, 0.8);
      emitBox(wx, wy + 12.0, wz, 5.0, 2.2, 5.0, 25, 0.68, 0.7, 0.72);
    } else if (lm.kind === 'trailer_park') {
      for (let t = -1; t <= 1; t++) {
        emitBox(wx + t * 8.0, wy, wz, 5.6, 2.8, 10.0, 25, 0.82, 0.8, 0.76);
      }
    } else if (lm.kind === 'ranger_cabin' || lm.kind === 'weed_farm') {
      emitBox(wx, wy, wz, 7.0, 4.0, 6.0, 20, 0.84, 0.74, 0.62);
      emitBox(wx, wy + 4.0, wz, 7.8, 1.8, 6.8, 23, 0.42, 0.36, 0.32);
    } else if (lm.kind === 'uranium_mine') {
      emitBox(wx, wy, wz, 7.0, 4.5, 5.5, 25, 0.62, 0.62, 0.64);
    }
  }

  return finishAccum(acc, false);
}