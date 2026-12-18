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
  HalfVoxelWorld,
  SUBCHUNK_SIZE,
  VOXEL_SIZE,
  VoxelSubchunk,
  unpackEnvField,
} from '../sim/voxelWorld';

export const ATLAS_COLS = 8;
export const ATLAS_ROWS = 13; // 8 * 13 = 104 tiles

export interface WytexGpuResources {
  binary: Uint8Array;
  archive: DecodedWytexArchive;
  albedoTexture: THREE.DataTexture;
  normalTexture: THREE.DataTexture;
  roughnessTexture: THREE.DataTexture;
  waterNormalTexture: THREE.DataTexture;
  waterRoughnessTexture: THREE.DataTexture;
  solidMaterial: THREE.MeshStandardMaterial;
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
function createWaterWaveMaps(): { normalTex: THREE.DataTexture; roughTex: THREE.DataTexture } {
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

      // Roughness breaks up mirror reflection on wave crests & ripples (0.20..0.46)
      const crest = Math.abs(heights[y * size + x] - 0.5) * 2;
      const rByte = Math.round((0.22 + crest * 0.28) * 255);
      roughData[o] = rByte;
      roughData[o + 1] = rByte;
      roughData[o + 2] = rByte;
      roughData[o + 3] = 255;
    }
  }

  const normalTex = new THREE.DataTexture(normData, size, size, THREE.RGBAFormat);
  normalTex.colorSpace = THREE.NoColorSpace;
  normalTex.wrapS = THREE.RepeatWrapping;
  normalTex.wrapT = THREE.RepeatWrapping;
  normalTex.magFilter = THREE.LinearFilter;
  normalTex.minFilter = THREE.LinearMipmapLinearFilter;
  normalTex.generateMipmaps = true;
  normalTex.needsUpdate = true;

  const roughTex = new THREE.DataTexture(roughData, size, size, THREE.RGBAFormat);
  roughTex.colorSpace = THREE.NoColorSpace;
  roughTex.wrapS = THREE.RepeatWrapping;
  roughTex.wrapT = THREE.RepeatWrapping;
  roughTex.magFilter = THREE.LinearFilter;
  roughTex.minFilter = THREE.LinearMipmapLinearFilter;
  roughTex.generateMipmaps = true;
  roughTex.needsUpdate = true;

  return { normalTex, roughTex };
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

  const albedoTexture = new THREE.DataTexture(albedoData, atlasW, atlasH, THREE.RGBAFormat);
  albedoTexture.colorSpace = THREE.SRGBColorSpace;
  albedoTexture.magFilter = THREE.NearestFilter;
  albedoTexture.minFilter = THREE.NearestFilter;
  albedoTexture.generateMipmaps = false;
  albedoTexture.anisotropy = Math.min(8, maxAnisotropy);
  albedoTexture.needsUpdate = true;

  const normalTexture = new THREE.DataTexture(normalData, atlasW, atlasH, THREE.RGBAFormat);
  normalTexture.colorSpace = THREE.NoColorSpace;
  normalTexture.magFilter = THREE.NearestFilter;
  normalTexture.minFilter = THREE.NearestFilter;
  normalTexture.generateMipmaps = false;
  normalTexture.needsUpdate = true;

  const roughnessTexture = new THREE.DataTexture(roughData, atlasW, atlasH, THREE.RGBAFormat);
  roughnessTexture.colorSpace = THREE.NoColorSpace;
  roughnessTexture.magFilter = THREE.NearestFilter;
  roughnessTexture.minFilter = THREE.NearestFilter;
  roughnessTexture.generateMipmaps = false;
  roughnessTexture.needsUpdate = true;

  const { normalTex: waterNormalTexture, roughTex: waterRoughnessTexture } = createWaterWaveMaps();

  const solidMaterial = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: albedoTexture,
    normalMap: normalTexture,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughnessMap: roughnessTexture,
    roughness: 1.0,
    metalness: 0.06,
    vertexColors: true,
    envMapIntensity: 0.45,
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
    envMapIntensity: 0.35,
  });

  // Translucent stained & clear glass material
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
    side: THREE.DoubleSide,
    depthWrite: false,
    envMapIntensity: 0.9,
  });

  // Textured rippling Wyoming snowmelt water (non-smooth broken specular highlights!)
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
    side: THREE.DoubleSide,
    depthWrite: false,
    envMapIntensity: 0.68,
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

function isOpaqueForCulling(world: HalfVoxelWorld, vx: number, vy: number, vz: number): boolean {
  const bId = world.getBlock(vx, vy, vz);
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

/**
 * Exact 3-neighbor voxel Ambient Occlusion (side1, side2, corner) for ANY of the 6 block faces!
 * Creates rich natural crevice darkening in building corners, doorways, cliff ledges & forest floors.
 */
function sampleCornerAO(
  world: HalfVoxelWorld,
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

  const side1 = isOpaqueForCulling(world, nx + udx, ny + udy, nz + udz) ? 1 : 0;
  const side2 = isOpaqueForCulling(world, nx + vdx, ny + vdy, nz + vdz) ? 1 : 0;
  const diag =
    side1 && side2
      ? 1
      : isOpaqueForCulling(world, nx + udx + vdx, ny + udy + vdy, nz + udz + vdz)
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
  indices: number[];
  vCount: number;
}

function makeAccum(): GeoAccum {
  return { positions: [], normals: [], uvs: [], colors: [], indices: [], vCount: 0 };
}

function finishAccum(acc: GeoAccum): THREE.BufferGeometry | null {
  if (acc.vCount === 0) return null;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(acc.positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(acc.normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(acc.uvs, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(acc.colors, 3));
  geo.setIndex(acc.indices);
  geo.computeBoundingSphere();
  return geo;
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

  const solid = makeAccum();
  const cutout = makeAccum();
  const glass = makeAccum();
  const water = makeAccum();

  const baseVx = sc.cx * SUBCHUNK_SIZE;
  const baseVy = sc.cy * SUBCHUNK_SIZE;
  const baseVz = sc.cz * SUBCHUNK_SIZE;

  const uStep = 1 / ATLAS_COLS;
  const vStep = 1 / ATLAS_ROWS;
  const pad = 0.0012;

  for (let ly = 0; ly < SUBCHUNK_SIZE; ly++) {
    const vy = baseVy + ly;
    for (let lz = 0; lz < SUBCHUNK_SIZE; lz++) {
      const vz = baseVz + lz;
      for (let lx = 0; lx < SUBCHUNK_SIZE; lx++) {
        const vx = baseVx + lx;
        const blockId = sc.getBlock(lx, ly, lz);

        // 0. Dynamic 0.25m Half-Height Terrain Slabs bridging natural hill & slope transitions!
        if (blockId === BLOCK_IDS.AIR) {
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
          const slabFaceIds = [0, 2, 3, 4, 5];
          for (let fi = 0; fi < slabFaceIds.length; fi++) {
            const fIdx = slabFaceIds[fi];
            const face = FACES[fIdx];
            if (fIdx !== 0) {
              const nbx = vx + face.dir[0];
              const nbz = vz + face.dir[2];
              if (isOpaqueForCulling(world, nbx, vy, nbz)) continue;
              if (world.getDynamicTerrainSlabBlock(nbx, vy, nbz) !== BLOCK_IDS.AIR) continue;
            }
            const snowBlend =
              fIdx === 0 && slabId !== BLOCK_IDS.SNOW_DRIFT ? Math.min(0.82, globalSnowDust * 0.78) : 0;
            const baseBright = face.shade * wetDark * charDark;
            const cr = baseBright * (1 - snowBlend) + 0.96 * snowBlend;
            const cg = baseBright * (1 - snowBlend) + 0.97 * snowBlend;
            const cb = baseBright * (1 - snowBlend) + 0.99 * snowBlend;

            const aoVals = [1, 1, 1, 1];
            for (let c = 0; c < 4; c++) {
              const corner = face.corners[c];
              solid.positions.push(
                wx + corner[0] * VOXEL_SIZE,
                wy + corner[1] * slabH,
                wz + corner[2] * VOXEL_SIZE,
              );
              solid.normals.push(face.dir[0], face.dir[1], face.dir[2]);
              const ao = fIdx === 0 ? sampleCornerAO(world, vx, vy, vz, face, corner) : 0.88;
              aoVals[c] = ao;
              solid.colors.push(cr * ao, cg * ao, cb * ao);
            }
            if (fIdx === 0) {
              solid.uvs.push(su0, sv0, su1, sv0, su1, sv1, su0, sv1);
            } else {
              solid.uvs.push(su0, sv0, su1, sv0, su1, svMid, su0, svMid);
            }
            if (aoVals[0] + aoVals[2] > aoVals[1] + aoVals[3]) {
              solid.indices.push(solid.vCount, solid.vCount + 1, solid.vCount + 2, solid.vCount, solid.vCount + 2, solid.vCount + 3);
            } else {
              solid.indices.push(solid.vCount + 1, solid.vCount + 2, solid.vCount + 3, solid.vCount + 1, solid.vCount + 3, solid.vCount);
            }
            solid.vCount += 4;
          }
          continue;
        }

        const trait = getBlockTrait(blockId);
        if (!trait) continue;

        // 1. Rippling Flowing Water Mesh (with world-space UVs for animated normal/roughness maps + bank foam!)
        if (trait.isLiquid) {
          const wl = world.getWaterLevel(vx, vy, vz);
          const aboveId = world.getBlock(vx, vy + 1, vz);
          const aboveLiquid = getBlockTrait(aboveId)?.isLiquid ?? false;
          const hFrac = aboveLiquid ? 1.0 : Math.max(0.22, 0.24 + (wl / 7) * 0.66);
          const wx = vx * VOXEL_SIZE;
          const wyBot = vy * VOXEL_SIZE;
          const wyTop = (vy + hFrac) * VOXEL_SIZE;
          const wz = vz * VOXEL_SIZE;

          const nearBank =
            world.isSolid(vx + 1, vy, vz) ||
            world.isSolid(vx - 1, vy, vz) ||
            world.isSolid(vx, vy, vz + 1) ||
            world.isSolid(vx, vy, vz - 1);
          const shallow = world.isSolid(vx, vy - 1, vz);
          const isSludge = Boolean(trait.isSludge);
          const rCol = isSludge ? 0.36 : nearBank ? 0.42 : shallow ? 0.26 : 0.16;
          const gCol = isSludge ? 1.18 : nearBank ? 0.64 : shallow ? 0.50 : 0.37;
          const bCol = isSludge ? 0.26 : nearBank ? 0.72 : shallow ? 0.60 : 0.48;

          const uvScale = 0.38;
          if (!aboveLiquid) {
            water.positions.push(
              wx, wyTop, wz + VOXEL_SIZE,
              wx + VOXEL_SIZE, wyTop, wz + VOXEL_SIZE,
              wx + VOXEL_SIZE, wyTop, wz,
              wx, wyTop, wz,
            );
            water.uvs.push(
              wx * uvScale, (wz + VOXEL_SIZE) * uvScale,
              (wx + VOXEL_SIZE) * uvScale, (wz + VOXEL_SIZE) * uvScale,
              (wx + VOXEL_SIZE) * uvScale, wz * uvScale,
              wx * uvScale, wz * uvScale,
            );
            for (let k = 0; k < 4; k++) {
              water.normals.push(0, 1, 0);
              water.colors.push(rCol, gCol, bCol);
            }
            water.indices.push(
              water.vCount, water.vCount + 1, water.vCount + 2,
              water.vCount, water.vCount + 2, water.vCount + 3,
            );
            water.vCount += 4;
          }

          // Side faces (waterfalls & stepped flowing edges) with whitewater tint
          const sideDirs: Array<[number, number, number, number, number, number, number, number]> = [
            [1, 0, wx + VOXEL_SIZE, wz + VOXEL_SIZE, wx + VOXEL_SIZE, wz, 1, 0],
            [-1, 0, wx, wz, wx, wz + VOXEL_SIZE, -1, 0],
            [0, 1, wx, wz + VOXEL_SIZE, wx + VOXEL_SIZE, wz + VOXEL_SIZE, 0, 1],
            [0, -1, wx + VOXEL_SIZE, wz, wx, wz, 0, -1],
          ];
          for (const [dx, dz, x0, z0, x1, z1, nx, nz] of sideDirs) {
            const nb = world.getBlock(vx + dx, vy, vz + dz);
            if (nb === BLOCK_IDS.AIR) {
              water.positions.push(x0, wyBot, z0, x1, wyBot, z1, x1, wyTop, z1, x0, wyTop, z0);
              water.uvs.push(
                0, wyBot * uvScale,
                VOXEL_SIZE * uvScale, wyBot * uvScale,
                VOXEL_SIZE * uvScale, wyTop * uvScale,
                0, wyTop * uvScale,
              );
              for (let k = 0; k < 4; k++) {
                water.normals.push(nx, 0, nz);
                water.colors.push(0.56, 0.74, 0.82); // foamy waterfall sheen
              }
              water.indices.push(
                water.vCount, water.vCount + 1, water.vCount + 2,
                water.vCount, water.vCount + 2, water.vCount + 3,
              );
              water.vCount += 4;
            }
          }
          continue;
        }

        const tileId = trait.wytexTileId;
        const col = tileId % ATLAS_COLS;
        const row = Math.floor(tileId / ATLAS_COLS);
        const u0 = col * uStep + pad;
        const u1 = (col + 1) * uStep - pad;
        const v0 = (ATLAS_ROWS - 1 - row) * vStep + pad;
        const v1 = (ATLAS_ROWS - row) * vStep - pad;

        // 2a. Vertical Climbing Ladders (crisp 3D flush-mounted or freestanding center-shaft rungs)
        if (trait.isLadder) {
          const wx = vx * VOXEL_SIZE;
          const wy = vy * VOXEL_SIZE;
          const wz = vz * VOXEL_SIZE;
          const solidN = world.isSolid(vx, vy, vz - 1);
          const solidS = world.isSolid(vx, vy, vz + 1);
          const solidW = world.isSolid(vx - 1, vy, vz);
          const solidE = world.isSolid(vx + 1, vy, vz);
          const off = 0.05;
          let x0 = wx;
          let z0 = wz + VOXEL_SIZE * 0.5;
          let x1 = wx + VOXEL_SIZE;
          let z1 = wz + VOXEL_SIZE * 0.5;
          let nx = 0;
          let nz = 1;
          if (solidN && !solidS) {
            z0 = wz + off;
            z1 = wz + off;
            nx = 0;
            nz = 1;
          } else if (solidS && !solidN) {
            z0 = wz + VOXEL_SIZE - off;
            z1 = wz + VOXEL_SIZE - off;
            nx = 0;
            nz = -1;
          } else if (solidW && !solidE) {
            x0 = wx + off;
            x1 = wx + off;
            z0 = wz;
            z1 = wz + VOXEL_SIZE;
            nx = 1;
            nz = 0;
          } else if (solidE && !solidW) {
            x0 = wx + VOXEL_SIZE - off;
            x1 = wx + VOXEL_SIZE - off;
            z0 = wz;
            z1 = wz + VOXEL_SIZE;
            nx = -1;
            nz = 0;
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

        // 2b. Hinged Floor Trapdoors (horizontal hatch slab when closed, vertical swung-open panel when open)
        if (trait.isTrapdoor) {
          const wx = vx * VOXEL_SIZE;
          const wy = vy * VOXEL_SIZE;
          const wz = vz * VOXEL_SIZE;
          const thick = VOXEL_SIZE * 0.18;
          const minX = wx;
          const maxX = wx + VOXEL_SIZE;
          const minY = trait.trapdoorOpen ? wy : wy + VOXEL_SIZE - thick;
          const maxY = wy + VOXEL_SIZE;
          const minZ = wz;
          const maxZ = trait.trapdoorOpen ? wz + thick : wz + VOXEL_SIZE;
          const spanX = maxX - minX;
          const spanY = maxY - minY;
          const spanZ = maxZ - minZ;
          for (let fIdx = 0; fIdx < 6; fIdx++) {
            const face = FACES[fIdx];
            for (let c = 0; c < 4; c++) {
              const corner = face.corners[c];
              solid.positions.push(
                minX + corner[0] * spanX,
                minY + corner[1] * spanY,
                minZ + corner[2] * spanZ,
              );
              solid.normals.push(face.dir[0], face.dir[1], face.dir[2]);
              solid.colors.push(face.shade * 0.95, face.shade * 0.95, face.shade * 0.95);
            }
            solid.uvs.push(u0, v0, u1, v0, u1, v1, u0, v1);
            solid.indices.push(solid.vCount, solid.vCount + 1, solid.vCount + 2, solid.vCount, solid.vCount + 2, solid.vCount + 3);
            solid.vCount += 4;
          }
          continue;
        }

        // 2c. Real Stepped 3D Stairs (explicit facing 0=N/-Z, 1=S/+Z, 2=E/+X, 3=W/-X with solid-neighbor fallback)
        if (trait.isStair) {
          const wx = vx * VOXEL_SIZE;
          const wy = vy * VOXEL_SIZE;
          const wz = vz * VOXEL_SIZE;
          const half = VOXEL_SIZE * 0.5;
          const emitBox = (x0: number, y0: number, z0: number, sx: number, sy: number, sz: number) => {
            for (let fIdx = 0; fIdx < 6; fIdx++) {
              const face = FACES[fIdx];
              for (let c = 0; c < 4; c++) {
                const corner = face.corners[c];
                solid.positions.push(x0 + corner[0] * sx, y0 + corner[1] * sy, z0 + corner[2] * sz);
                solid.normals.push(face.dir[0], face.dir[1], face.dir[2]);
                solid.colors.push(face.shade * 0.92, face.shade * 0.92, face.shade * 0.92);
              }
              solid.uvs.push(u0, v0, u1, v0, u1, v1, u0, v1);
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
            const upN = world.isSolid(vx, vy, vz - 1) || world.isSolid(vx, vy + 1, vz - 1);
            const upS = world.isSolid(vx, vy, vz + 1) || world.isSolid(vx, vy + 1, vz + 1);
            const upW = world.isSolid(vx - 1, vy, vz) || world.isSolid(vx - 1, vy + 1, vz);
            const upE = world.isSolid(vx + 1, vy, vz) || world.isSolid(vx + 1, vy + 1, vz);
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

        // 2d. Cross-quad foliage, crops, traps, torches & ground pickup nodes (grounded strictly over solid terrain!)
        if (trait.isCutout && !trait.isTreeLeaf) {
          const requiresGround = Boolean(
            trait.isFoliage || trait.isPickupNode || trait.isCrop || trait.isBurntCrop || trait.isBerryBush,
          );
          if (requiresGround && (vy <= 0 || !world.isSolid(vx, vy - 1, vz))) {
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
          for (let fIdx = 0; fIdx < 6; fIdx++) {
            const face = FACES[fIdx];
            for (let c = 0; c < 4; c++) {
              const corner = face.corners[c];
              solid.positions.push(wx + corner[0] * span, wy + corner[1] * ashH, wz + corner[2] * span);
              solid.normals.push(face.dir[0], face.dir[1], face.dir[2]);
              solid.colors.push(0.28 * face.shade, 0.25 * face.shade, 0.23 * face.shade);
            }
            solid.uvs.push(u0, v0, u1, v0, u1, v1, u0, v1);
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
          const emitFenceBox = (x0: number, y0: number, z0: number, sx: number, sy: number, sz: number, shadeTint = 1.0) => {
            for (let fIdx = 0; fIdx < 6; fIdx++) {
              const face = FACES[fIdx];
              for (let c = 0; c < 4; c++) {
                const corner = face.corners[c];
                solid.positions.push(x0 + corner[0] * sx, y0 + corner[1] * sy, z0 + corner[2] * sz);
                solid.normals.push(face.dir[0], face.dir[1], face.dir[2]);
                const sh = face.shade * shadeTint;
                solid.colors.push(0.95 * sh, 0.94 * sh, 0.91 * sh);
              }
              solid.uvs.push(u0, v0, u1, v0, u1, v1, u0, v1);
              solid.indices.push(solid.vCount, solid.vCount + 1, solid.vCount + 2, solid.vCount, solid.vCount + 2, solid.vCount + 3);
              solid.vCount += 4;
            }
          };
          const conn = (dx: number, dz: number) => {
            const nb = world.getBlock(vx + dx, vy, vz + dz);
            return nb === BLOCK_IDS.WHITE_PICKET_FENCE || isOpaqueForCulling(world, vx + dx, vy, vz + dz);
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

          const nbId = world.getBlock(nx, ny, nz);
          if (isGlass) {
            if (nbId === blockId || isOpaqueForCulling(world, nx, ny, nz)) continue;
          } else if (isLeaf) {
            if (isOpaqueForCulling(world, nx, ny, nz)) continue;
            const nbTrait = getBlockTrait(nbId);
            if (nbTrait?.isTreeLeaf && ((vx + vy + vz + fIdx) & 1) === 0) continue;
          } else {
            if (isOpaqueForCulling(world, nx, ny, nz)) continue;
          }

          const isTop = fIdx === 0;
          const snowBlend =
            isTop && !isGlass && !trait.emitsHeatK && blockId !== BLOCK_IDS.SNOW_DRIFT
              ? Math.min(0.82, globalSnowDust * (isLeaf ? 0.6 : 0.78))
              : 0;

          const baseBright = face.shade * wetDark * charDark * dmgDark * (trait.emitsLight ? 1.42 : 1.0);
          const cr = baseBright * (1 - snowBlend) + 0.96 * snowBlend;
          const cg = baseBright * (1 - snowBlend) + 0.97 * snowBlend;
          const cb = baseBright * (1 - snowBlend) + 0.99 * snowBlend;

          const aos: [number, number, number, number] = [1, 1, 1, 1];
          for (let c = 0; c < 4; c++) {
            const corner = face.corners[c];
            target.positions.push(
              (vx + corner[0]) * VOXEL_SIZE,
              (vy + corner[1]) * VOXEL_SIZE,
              (vz + corner[2]) * VOXEL_SIZE,
            );
            target.normals.push(face.dir[0], face.dir[1], face.dir[2]);

            const ao = !isGlass && !isLeaf ? sampleCornerAO(world, vx, vy, vz, face, corner) : isLeaf ? 0.92 : 1.0;
            aos[c] = ao;
            target.colors.push(cr * ao, cg * ao, cb * ao);
          }

          target.uvs.push(u0, v0, u1, v0, u1, v1, u0, v1);

          // Anisotropy-free AO diagonal triangulation
          const base = target.vCount;
          if (aos[0] + aos[2] < aos[1] + aos[3]) {
            target.indices.push(base + 1, base + 2, base + 3, base + 1, base + 3, base);
          } else {
            target.indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
          }
          target.vCount += 4;
        }

        // 5. BetterLeaves Protruding Leafy Fronds on every tree canopy voxel (lush organic silhouette!)
        if (isLeaf) {
          const wx = vx * VOXEL_SIZE;
          const wy = vy * VOXEL_SIZE;
          const wz = vz * VOXEL_SIZE;
          const overhang = 0.11;
          const shadeF = 0.86 + (((vx * 13 + vy * 7 + vz * 23) & 7) / 7) * 0.14;
          const leafQuads: Array<[number, number, number, number, number, number]> = [
            [wx - overhang, wz - overhang, wx + VOXEL_SIZE + overhang, wz + VOXEL_SIZE + overhang, 0.7, 0.7],
            [wx + VOXEL_SIZE + overhang, wz - overhang, wx - overhang, wz + VOXEL_SIZE + overhang, -0.7, 0.7],
          ];
          for (const [x0, z0, x1, z1, nx, nz] of leafQuads) {
            cutout.positions.push(
              x0, wy - overhang * 0.6, z0,
              x1, wy - overhang * 0.6, z1,
              x1, wy + VOXEL_SIZE + overhang * 0.8, z1,
              x0, wy + VOXEL_SIZE + overhang * 0.8, z0,
            );
            for (let k = 0; k < 4; k++) {
              cutout.normals.push(nx, 0.4, nz);
              cutout.colors.push(shadeF, shadeF, shadeF);
            }
            cutout.uvs.push(u0, v0, u1, v0, u1, v1, u0, v1);
            cutout.indices.push(cutout.vCount, cutout.vCount + 1, cutout.vCount + 2, cutout.vCount, cutout.vCount + 2, cutout.vCount + 3);
            cutout.vCount += 4;
          }
        }

        // 6. Subtle Grass Tuft Patches on exposed natural meadow/loam tops (removed automatically if foliage sits above!)
        if (
          world.isNaturalTerrainBlock(blockId) &&
          (blockId === BLOCK_IDS.HIGH_PLAINS_LOAM || blockId === BLOCK_IDS.MEADOW_SOD) &&
          world.getBlock(vx, vy + 1, vz) === BLOCK_IDS.AIR &&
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
    solidGeo: finishAccum(solid),
    cutoutGeo: finishAccum(cutout),
    glassGeo: finishAccum(glass),
    waterGeo: finishAccum(water),
  };
}
