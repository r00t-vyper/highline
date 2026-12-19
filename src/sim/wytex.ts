/**
 * Proprietary Binary Texture Format (.wytex) & Constrained Wyoming LUT Renderer
 *
 * Binary layout:
 * [Header: 32 bytes]
 *   magic[4]         = "WYTX"
 *   version          = uint16 (1)
 *   flags            = uint16
 *   tile_resolution  = uint16 (16)
 *   tile_count       = uint16
 *   mip_count        = uint8  (1)
 *   lut_id           = uint8  (1 = Wyoming Rockies & High Plains)
 *   reserved[18]
 *
 * [Master Wyoming LUT Chunk: 768 bytes]
 *   256 entries × 3 bytes (bounded RGB8: grounded Wyoming granite, ironstone, sage,
 *   weathered timber, bentonite clay, snow/ash — zero oversaturated neon RGB)
 *
 * [Per-Tile Metadata Table: tile_count × 8 bytes]
 *   base_roughness (u8), base_porosity (u8), hardness (u8), normal_strength (u8), flags (u8), reserved[3]
 *
 * [Texel Payload: tile_count × tileRes × tileRes × 2 bytes]
 *   Byte 0: uint8 palette_index (0..255)
 *   Byte 1: uint8 packed_channels:
 *           [bits 0..2] local_roughness_offset (0..7)
 *           [bits 3..4] local_porosity         (0..3)
 *           [bits 5..6] micro_height / AO      (0..3)
 *           [bit  7]    emissive/cutout flag   (0..1)
 */

import { WYTEX_TILES } from './catalog';

export const WYTEX_MAGIC = 'WYTX';
export const WYTEX_HEADER_BYTES = 32;
export const WYTEX_LUT_BYTES = 256 * 3;
export const WYTEX_TILE_RES = 16;
export const WYTEX_TILE_COUNT = 112;
export const WYTEX_FLAG_EMISSIVE = 1;
export const WYTEX_FLAG_CUTOUT = 2;
export const WYTEX_FLAG_GLASS = 4;

export interface WytexHeader {
  magic: string;
  version: number;
  flags: number;
  tileResolution: number;
  tileCount: number;
  mipCount: number;
  lutId: number;
}

export interface WytexTileMeta {
  baseRoughness: number; // 0..1
  basePorosity: number; // 0..1
  hardness: number; // 0..1
  normalStrength: number; // 0..1
  flags: number;
}

export interface DecodedWytexArchive {
  header: WytexHeader;
  lut: Uint8Array; // 256 * 3 RGB8
  tileMeta: WytexTileMeta[];
  texelPaletteIndices: Uint8Array; // tileCount * res * res
  texelPackedChannels: Uint8Array; // tileCount * res * res
  totalBytes: number;
}

export interface DynamicSurfaceEnv {
  wetness: number; // 0..1
  snowDust: number; // 0..1
  fireChar: number; // 0..1
  bloodSplatter: number; // 0..1
  isUpwardFace: boolean;
}

// Deterministic hash for procedural texel detail
function hash2d(x: number, y: number, seed: number): number {
  let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

function clampByte(v: number): number {
  return Math.max(0, Math.min(255, Math.round(v)));
}

/**
 * Generates the 256-entry Constrained Wyoming LUT.
 * Organized into 16 coherent geological/ecological ramps of 16 shades each,
 * perceptually bounded to eliminate garish/neon RGB saturation.
 */
export function buildWyomingMasterLUT(): Uint8Array {
  const lut = new Uint8Array(256 * 3);
  // 16 DayZ-grounded Wyoming geological/ecological ramps (desaturated filmic olive-slate & weathered earth)
  const ramps: Array<[number, number, number, number, number, number]> = [
    [38, 41, 44, 152, 154, 150],   // 0: Wind River Granite (cool overcast slate stone)
    [82, 56, 44, 166, 124, 94],    // 1: Red Desert Sandstone / Ironstone (earthy muted ochre)
    [24, 27, 30, 88, 93, 98],      // 2: Columbia Basalt / Asphalt / Charcoal
    [48, 54, 53, 114, 120, 116],   // 3: Mowry Shale / Wet Bentonite Slate
    [114, 113, 104, 192, 190, 178],// 4: Madison Limestone / Alkaline Crust
    [86, 46, 38, 152, 82, 62],     // 5: Powder River Scoria / Hematite Iron
    [52, 46, 37, 118, 102, 81],    // 6: High Plains Loam / Ranch Dirt (rich damp earth)
    [80, 76, 60, 148, 138, 112],   // 7: Sandy Sage Soil / Sandbag Burlap
    [46, 58, 45, 104, 118, 94],    // 8: Big Sagebrush / Dry Steppe Olive (DayZ Chernarus olive)
    [26, 42, 30, 72, 92, 64],      // 9: Lodgepole & Spruce Conifer Needles (deep moody pine)
    [86, 88, 46, 158, 148, 82],    // 10: Quaking Aspen Autumn Gold / Yarrow
    [60, 46, 34, 138, 108, 78],    // 11: Weathered Pine Lumber & Bark
    [144, 146, 144, 212, 214, 210],// 12: Aspen White Bark / Snow / Alkali (overcast snow)
    [34, 58, 72, 92, 126, 140],    // 13: Rocky Mountain Snowmelt Creek (cold mountain teal-slate)
    [60, 82, 56, 128, 146, 78],    // 14: Roll-Front Uranium / Malachite Mineral
    [126, 54, 26, 206, 138, 62],   // 15: Campfire Ember / Dried Blood / Gold Vein
  ];

  for (let r = 0; r < 16; r++) {
    const [r0, g0, b0, r1, g1, b1] = ramps[r];
    for (let s = 0; s < 16; s++) {
      const t = s / 15;
      const idx = (r * 16 + s) * 3;
      lut[idx] = clampByte(r0 + (r1 - r0) * t);
      lut[idx + 1] = clampByte(g0 + (g1 - g0) * t);
      lut[idx + 2] = clampByte(b0 + (b1 - b0) * t);
    }
  }
  return lut;
}

export function packWytexChannel(
  roughOffset: number,
  porosity: number,
  microHeight: number,
  flag: number,
): number {
  return (
    (roughOffset & 0x07) |
    ((porosity & 0x03) << 3) |
    ((microHeight & 0x03) << 5) |
    ((flag & 0x01) << 7)
  );
}

export function unpackWytexChannel(packed: number): {
  roughnessOffset: number;
  porosity: number;
  microHeight: number;
  flag: number;
} {
  return {
    roughnessOffset: (packed & 0x07) / 7,
    porosity: ((packed >> 3) & 0x03) / 3,
    microHeight: ((packed >> 5) & 0x03) / 3,
    flag: (packed >> 7) & 0x01,
  };
}

/**
 * Procedurally synthesizes all 40 core Wyoming tiles into a single packed .wytex binary buffer.
 */
export function buildWyomingWytexBinary(): Uint8Array {
  const res = WYTEX_TILE_RES;
  const tileCount = WYTEX_TILE_COUNT;
  const lut = buildWyomingMasterLUT();

  const metaBytes = tileCount * 8;
  const payloadBytes = tileCount * res * res * 2;
  const totalBytes = WYTEX_HEADER_BYTES + WYTEX_LUT_BYTES + metaBytes + payloadBytes;
  const buffer = new Uint8Array(totalBytes);
  const view = new DataView(buffer.buffer);

  // 1. Header (32 bytes)
  for (let i = 0; i < 4; i++) buffer[i] = WYTEX_MAGIC.charCodeAt(i);
  view.setUint16(4, 1, true); // version
  view.setUint16(6, 0x0001, true); // flags (tiling)
  view.setUint16(8, res, true);
  view.setUint16(10, tileCount, true);
  buffer[12] = 1; // mip_count
  buffer[13] = 1; // lut_id = Wyoming Master

  // 2. Master LUT (768 bytes)
  buffer.set(lut, WYTEX_HEADER_BYTES);

  // Helper to write a tile's metadata + 16x16 texels
  const metaStart = WYTEX_HEADER_BYTES + WYTEX_LUT_BYTES;
  const payloadStart = metaStart + metaBytes;

  const writeTile = (
    tileId: number,
    meta: [number, number, number, number, number],
    gen: (x: number, y: number) => [number, number, number, number, number],
  ) => {
    const mOff = metaStart + tileId * 8;
    buffer[mOff] = clampByte(meta[0] * 255);
    buffer[mOff + 1] = clampByte(meta[1] * 255);
    buffer[mOff + 2] = clampByte(meta[2] * 255);
    buffer[mOff + 3] = clampByte(meta[3] * 255);
    buffer[mOff + 4] = meta[4];

    const pBase = payloadStart + tileId * res * res * 2;
    for (let y = 0; y < res; y++) {
      for (let x = 0; x < res; x++) {
        const [palIdx, rOff, poro, mh, flg] = gen(x, y);
        const o = pBase + (y * res + x) * 2;
        buffer[o] = palIdx & 0xff;
        buffer[o + 1] = packWytexChannel(rOff, poro, mh, flg);
      }
    }
  };

  const rampIdx = (ramp: number, shade01: number) =>
    ramp * 16 + Math.max(0, Math.min(15, Math.floor(shade01 * 15.99)));

  // 0: Granite (crisp quartz/mica crystal speckles + weathered fracture micro-relief)
  writeTile(WYTEX_TILES.GRANITE, [0.82, 0.25, 0.9, 0.78, 0], (x, y) => {
    const n = hash2d(x, y, 10) * 0.55 + hash2d(x >> 1, y >> 1, 11) * 0.45;
    const crack = ((x + (y >> 1)) % 11 === 0) && n < 0.36;
    const quartz = hash2d(x, y, 12) > 0.86 ? 0.18 : hash2d(x, y, 13) < 0.12 ? -0.14 : 0;
    const shade = crack ? 0.14 : Math.max(0.14, Math.min(0.92, 0.28 + n * 0.52 + quartz));
    return [rampIdx(0, shade), Math.floor(n * 6), 1, crack ? 0 : Math.floor(shade * 3.8), 0];
  });

  // 1: Red Desert Sandstone (stratified horizontal sedimentary ledges + iron-oxide banding)
  writeTile(WYTEX_TILES.SANDSTONE, [0.88, 0.72, 0.65, 0.74, 0], (x, y) => {
    const strata = y % 4 === 0 ? -0.14 : y % 4 === 1 ? 0.08 : 0;
    const band = Math.sin(y * 0.85 + hash2d(x >> 2, y, 20) * 0.9) * 0.22 + 0.54 + strata;
    const grain = hash2d(x, y, 21) * 0.2;
    const shade = Math.max(0.12, Math.min(0.94, band + grain - 0.1));
    return [rampIdx(1, shade), Math.floor(grain * 24), 3, y % 4 === 0 ? 0 : Math.floor(shade * 3.6), 0];
  });

  // 2: Basalt
  writeTile(WYTEX_TILES.BASALT, [0.75, 0.2, 0.95, 0.8, 0], (x, y) => {
    const n = hash2d(x, y, 30) * 0.45 + hash2d(x >> 1, y >> 1, 31) * 0.55;
    const crack = (x === 7 || y === 11) && n < 0.45 ? 0.1 : 0.3 + n * 0.45;
    return [rampIdx(2, crack), 4, 1, Math.floor(crack * 3.8), 0];
  });

  // 3: Mowry Shale
  writeTile(WYTEX_TILES.SHALE, [0.8, 0.55, 0.55, 0.72, 0], (x, y) => {
    const plate = ((y % 3 === 0 ? 0.22 : 0.48) + hash2d(x, y >> 1, 40) * 0.35);
    return [rampIdx(3, plate), 5, 2, y % 3 === 0 ? 0 : 2, 0];
  });

  // 4: Limestone
  writeTile(WYTEX_TILES.LIMESTONE, [0.84, 0.6, 0.7, 0.65, 0], (x, y) => {
    const n = hash2d(x >> 1, y >> 1, 50) * 0.4 + hash2d(x, y, 51) * 0.25 + 0.35;
    return [rampIdx(4, n), 5, 2, Math.floor(n * 3.5), 0];
  });

  // 5: Scoria
  writeTile(WYTEX_TILES.SCORIA, [0.92, 0.75, 0.6, 0.85, 0], (x, y) => {
    const n = hash2d(x, y, 60);
    return [rampIdx(5, 0.22 + n * 0.62), 6, 3, Math.floor(n * 3.9), 0];
  });

  // 6: High Plains Loam (rich organic prairie soil with tufts & tiny river pebbles)
  writeTile(WYTEX_TILES.LOAM, [0.9, 0.85, 0.3, 0.64, 0], (x, y) => {
    const n = hash2d(x, y, 70) * 0.52 + hash2d(x >> 1, y >> 1, 71) * 0.48;
    const grass = hash2d(x, y, 72) > 0.68;
    const pebble = !grass && hash2d(x, y, 73) > 0.91;
    if (pebble) return [rampIdx(0, 0.48 + n * 0.22), 5, 1, 3, 0];
    return [grass ? rampIdx(8, 0.32 + n * 0.46) : rampIdx(6, 0.24 + n * 0.52), 6, 3, Math.floor(n * 3.6), 0];
  });

  // 7: Sandy Sage Soil
  writeTile(WYTEX_TILES.SAGE_SOIL, [0.92, 0.78, 0.32, 0.55, 0], (x, y) => {
    const n = hash2d(x, y, 80) * 0.6 + hash2d(x >> 1, y >> 1, 81) * 0.4;
    return [rampIdx(7, 0.3 + n * 0.55), 6, 3, Math.floor(n * 3.5), 0];
  });

  // 8: Bentonite Clay (crisp matte 16x16 mud/clay with pixel drying cracks — matches voxel pixel-art aesthetic)
  writeTile(WYTEX_TILES.WET_BENTONITE, [0.76, 0.78, 0.35, 0.62, 0], (x, y) => {
    const n = hash2d(x, y, 91) * 0.58 + hash2d(x >> 1, y >> 1, 90) * 0.42;
    const crack = ((x + y * 2) % 7 === 0 && hash2d(x, y, 93) > 0.42) || ((x * 3 - y) % 11 === 0 && hash2d(x, y, 94) > 0.62);
    const pebble = !crack && hash2d(x, y, 95) > 0.90;
    if (crack) return [rampIdx(3, 0.14 + n * 0.16), 6, 3, 0, 0];
    if (pebble) return [rampIdx(0, 0.42 + n * 0.2), 5, 2, 3, 0];
    return [rampIdx(3, 0.28 + n * 0.36), 5, 3, Math.floor(n * 3.5), 0];
  });

  // 9: Alkaline Crust
  writeTile(WYTEX_TILES.ALKALINE_CRUST, [0.85, 0.65, 0.4, 0.5, 0], (x, y) => {
    const n = hash2d(x, y, 100);
    return [rampIdx(4, 0.62 + n * 0.36), 5, 2, Math.floor(n * 3.5), 0];
  });

  // 10: Alpine Scree
  writeTile(WYTEX_TILES.ALPINE_SCREE, [0.88, 0.45, 0.7, 0.88, 0], (x, y) => {
    const n = hash2d(x, y, 110);
    return [rampIdx(0, 0.15 + n * 0.75), 6, 2, Math.floor(n * 3.9), 0];
  });

  // 11: Creek Gravel
  writeTile(WYTEX_TILES.CREEK_GRAVEL, [0.82, 0.5, 0.65, 0.85, 0], (x, y) => {
    const pebble = hash2d(x >> 1, y >> 1, 120);
    const r = pebble > 0.6 ? 0 : pebble > 0.3 ? 6 : 7;
    return [rampIdx(r, 0.25 + hash2d(x, y, 121) * 0.6), 5, 2, Math.floor(pebble * 3.9), 0];
  });

  // 12: Snow
  writeTile(WYTEX_TILES.SNOW, [0.78, 0.4, 0.15, 0.35, 0], (x, y) => {
    const n = hash2d(x, y, 130) * 0.3 + hash2d(x >> 1, y >> 1, 131) * 0.2;
    return [rampIdx(12, 0.7 + n * 0.3), 4, 1, Math.floor(n * 3.5), 0];
  });

  // 13: Snowmelt Water
  writeTile(WYTEX_TILES.WATER, [0.12, 0.0, 0.05, 0.2, 0], (x, y) => {
    const ripple = Math.sin(x * 0.6 + y * 0.4) * 0.2 + 0.55;
    return [rampIdx(13, ripple), 0, 0, Math.floor(ripple * 3), 0];
  });

  // 14: Lodgepole Bark (vertical striations)
  writeTile(WYTEX_TILES.LODGEPOLE_BARK, [0.88, 0.65, 0.45, 0.8, 0], (x, y) => {
    const ridge = (x % 3 === 0 ? 0.18 : 0.42) + hash2d(x, y >> 2, 150) * 0.28;
    return [rampIdx(11, ridge * 0.72), 6, 2, x % 3 === 0 ? 0 : 2, 0];
  });

  // 15: Aspen Bark (chalky white with dark knots)
  writeTile(WYTEX_TILES.ASPEN_BARK, [0.8, 0.45, 0.4, 0.55, 0], (x, y) => {
    const knot = hash2d(x >> 1, y >> 2, 160) > 0.86;
    return [knot ? rampIdx(2, 0.22) : rampIdx(12, 0.62 + hash2d(x, y, 161) * 0.3), 5, 1, knot ? 0 : 2, 0];
  });

  // 16: Pine Needles — Minecraft Fancy Leaves style (alpha cutout sky gaps between dark conifer needles!)
  writeTile(WYTEX_TILES.PINE_NEEDLES, [0.86, 0.55, 0.2, 0.78, WYTEX_FLAG_CUTOUT], (x, y) => {
    const cluster = hash2d(x >> 1, y >> 1, 170) * 0.5 + hash2d(x, y, 171) * 0.5;
    const hole = cluster < 0.27 && !((x === 0 || x === 15) && (y === 0 || y === 15));
    const n = hash2d(x, y, 172);
    return [rampIdx(9, 0.16 + n * 0.72), 6, 2, hole ? 0 : Math.floor(n * 3.9), hole ? 1 : 0];
  });

  // 17: Aspen Leaves — Fancy cutout golden-olive Wyoming autumn canopy
  writeTile(WYTEX_TILES.ASPEN_LEAVES, [0.8, 0.45, 0.18, 0.7, WYTEX_FLAG_CUTOUT], (x, y) => {
    const cluster = hash2d(x >> 1, y >> 1, 180) * 0.45 + hash2d(x, y, 181) * 0.55;
    const hole = cluster < 0.30;
    const n = hash2d(x, y, 182);
    return [rampIdx(10, 0.30 + n * 0.66), 5, 2, hole ? 0 : Math.floor(n * 3.9), hole ? 1 : 0];
  });

  // 18: Sagebrush — Transparent cutout branching silvery-sage steppe shrub (zero solid rectangle!)
  writeTile(WYTEX_TILES.SAGEBRUSH, [0.88, 0.5, 0.2, 0.75, WYTEX_FLAG_CUTOUT], (x, y) => {
    // y=15 is bottom ground, y=0 is top
    const dx = Math.abs(x - 7.5);
    const stem = y >= 11 && dx < 1.6;
    const bushDist = Math.hypot((x - 7.5) * 0.9, (y - 8.5) * 1.1);
    const n = hash2d(x, y, 190);
    const visible = stem || (y >= 3 && y <= 14 && bushDist < 5.2 + n * 2.1 && n > 0.26);
    if (!visible) return [rampIdx(8, 0.3), 6, 2, 0, 1];
    if (stem) return [rampIdx(11, 0.26 + n * 0.18), 6, 2, 1, 0];
    return [rampIdx(8, 0.32 + n * 0.62), 6, 2, Math.floor(n * 3.9), 0];
  });

  // 19: Medicinal Flower (Western Yarrow — crisp cutout stem + golden-cream flower umbel)
  writeTile(WYTEX_TILES.FLOWER_YARROW, [0.82, 0.4, 0.15, 0.6, WYTEX_FLAG_CUTOUT], (x, y) => {
    const n = hash2d(x, y, 200);
    const stem1 = y >= 6 && Math.abs(x - 7) < 0.9;
    const stem2 = y >= 9 && Math.abs(x - 10) < 0.9;
    const leaf = y >= 10 && y <= 14 && Math.abs(x - 8) <= 3 && n > 0.48;
    const bloom1 = y >= 3 && y <= 6 && Math.hypot(x - 7, y - 4.5) < 2.6;
    const bloom2 = y >= 6 && y <= 9 && Math.hypot(x - 10.5, y - 7.5) < 2.2;
    if (bloom1 || bloom2) return [rampIdx(10, 0.74 + n * 0.24), 4, 1, 3, 0];
    if (stem1 || stem2 || leaf) return [rampIdx(9, 0.36 + n * 0.35), 5, 2, 2, 0];
    return [rampIdx(8, 0.3), 5, 2, 0, 1];
  });

  // 20..25: Ores (host stone + mineral pockets)
  const oreSpecs: Array<[number, number, number]> = [
    [WYTEX_TILES.IRON_ORE, 5, 210],
    [WYTEX_TILES.COPPER_ORE, 14, 220],
    [WYTEX_TILES.COAL_ORE, 2, 230],
    [WYTEX_TILES.URANIUM_ORE, 14, 240],
    [WYTEX_TILES.LEAD_ORE, 0, 250],
    [WYTEX_TILES.GOLD_ORE, 15, 260],
  ];
  for (const [tid, oreRamp, seed] of oreSpecs) {
    const isRad = tid === WYTEX_TILES.URANIUM_ORE;
    writeTile(tid, [0.76, 0.35, 0.85, 0.82, isRad ? 1 : 0], (x, y) => {
      const pocket = hash2d(x >> 1, y >> 1, seed) > 0.62;
      const n = hash2d(x, y, seed + 1);
      if (pocket) {
        return [rampIdx(oreRamp, tid === WYTEX_TILES.COAL_ORE ? 0.05 + n * 0.2 : 0.45 + n * 0.5), 3, 1, 3, isRad ? 1 : 0];
      }
      return [rampIdx(tid === WYTEX_TILES.URANIUM_ORE ? 1 : 0, 0.25 + n * 0.4), 5, 2, 1, 0];
    });
  }

  // 26: Milled Pine Lumber (horizontal clapboard seams)
  writeTile(WYTEX_TILES.PINE_LUMBER, [0.82, 0.68, 0.45, 0.72, 0], (x, y) => {
    const seam = y % 4 === 0;
    const grain = hash2d(x >> 1, y, 270) * 0.25;
    return [rampIdx(11, seam ? 0.16 : 0.42 + grain + ((y >> 2) % 2) * 0.08), 5, 2, seam ? 0 : 2, 0];
  });

  // 27: Load-Bearing Timber Post
  writeTile(WYTEX_TILES.TIMBER_POST, [0.85, 0.62, 0.55, 0.78, 0], (x, y) => {
    const edge = x === 0 || x === 15;
    const grain = hash2d(x, y >> 2, 280) * 0.26;
    return [rampIdx(11, edge ? 0.14 : 0.26 + grain), 6, 2, edge ? 0 : 2, 0];
  });

  // 28: Cedar Shingle Roof (layered shake bevel highlights + crisp shadow underlap)
  writeTile(WYTEX_TILES.SHINGLE_ROOF, [0.86, 0.7, 0.45, 0.84, 0], (x, y) => {
    const rowLip = y % 4 === 0;
    const rowHighlight = y % 4 === 1;
    const col = ((x + ((y >> 2) * 2)) % 4) === 0;
    const shakeVar = hash2d((x + ((y >> 2) * 2)) >> 2, y >> 2, 290) * 0.26;
    const fine = hash2d(x, y, 291) * 0.1;
    const shade = rowLip || col ? 0.12 : Math.min(0.92, 0.3 + shakeVar + fine + (rowHighlight ? 0.1 : 0));
    return [rampIdx(6, shade), 6, 2, rowLip ? 0 : rowHighlight ? 3 : 2, 0];
  });

  // 29: Poured Concrete (crisp board-formed tie-rod dimples + subtle aggregate)
  writeTile(WYTEX_TILES.CONCRETE, [0.86, 0.55, 0.85, 0.64, 0], (x, y) => {
    const formLine = y === 0 || y === 8;
    const tieHole = (y === 4 || y === 12) && (x === 4 || x === 12);
    const n = hash2d(x, y, 300) * 0.2 + hash2d(x >> 2, y >> 2, 301) * 0.16;
    return [rampIdx(0, tieHole ? 0.22 : formLine ? 0.34 : 0.48 + n), 5, 2, formLine || tieHole ? 0 : 2, 0];
  });

  // 30: Structural Steel Beam
  writeTile(WYTEX_TILES.STEEL_BEAM, [0.42, 0.12, 0.96, 0.65, 0], (x, y) => {
    const flange = y < 3 || y > 12;
    const rivet = (x === 3 || x === 12) && (y === 1 || y === 14);
    return [rampIdx(2, rivet ? 0.82 : flange ? 0.55 : 0.34 + hash2d(x, y, 310) * 0.12), 2, 0, flange ? 3 : 1, 0];
  });

  // 31: Corrugated Tin Sheet (sharp sinusoidal ribs + weathered oxidized patina patches)
  writeTile(WYTEX_TILES.CORRUGATED_TIN, [0.48, 0.15, 0.6, 0.84, 0], (x, y) => {
    const wave = Math.sin(x * 1.57) * 0.28 + 0.52;
    const seam = y === 0;
    const rust = hash2d(x >> 1, y >> 1, 320) > 0.79;
    return [rust ? rampIdx(5, 0.34 + wave * 0.18) : rampIdx(0, seam ? 0.22 : wave), 3, 1, seam ? 0 : Math.floor(wave * 3.8), 0];
  });

  // 32: Lead Radiation Shielding
  writeTile(WYTEX_TILES.LEAD_SHIELDING, [0.55, 0.08, 0.78, 0.58, 0], (x, y) => {
    const seam = y % 8 === 0 || ((x + (y >= 8 ? 4 : 0)) % 8 === 0);
    return [rampIdx(3, seam ? 0.14 : 0.32 + hash2d(x, y, 330) * 0.16), 3, 0, seam ? 0 : 2, 0];
  });

  // 33: Sandbag Barricade
  writeTile(WYTEX_TILES.SANDBAG, [0.92, 0.82, 0.45, 0.78, 0], (x, y) => {
    const seam = y % 5 === 0 || ((x + (y % 10 >= 5 ? 4 : 0)) % 8 === 0);
    const weave = ((x + y) % 2) * 0.08;
    return [rampIdx(7, seam ? 0.22 : 0.52 + weave + hash2d(x, y, 340) * 0.15), 6, 3, seam ? 0 : 2, 0];
  });

  // 34: Asphalt Highway
  writeTile(WYTEX_TILES.ASPHALT, [0.84, 0.42, 0.8, 0.72, 0], (x, y) => {
    const n = hash2d(x, y, 350);
    return [rampIdx(2, 0.14 + n * 0.24), 5, 2, Math.floor(n * 3.5), 0];
  });

  // 35: Campfire Hearth
  writeTile(WYTEX_TILES.CAMPFIRE, [0.85, 0.5, 0.5, 0.85, 1], (x, y) => {
    const dx = x - 7.5;
    const dy = y - 7.5;
    const dist = Math.hypot(dx, dy);
    if (dist < 4.5) {
      return [rampIdx(15, 0.55 + hash2d(x, y, 360) * 0.44), 3, 1, 3, 1];
    }
    return [rampIdx(0, 0.25 + hash2d(x, y, 361) * 0.35), 6, 2, 2, 0];
  });

  // 36: Rubble Debris
  writeTile(WYTEX_TILES.RUBBLE, [0.92, 0.65, 0.6, 0.9, 0], (x, y) => {
    const n = hash2d(x, y, 370);
    const ramp = n > 0.65 ? 11 : n > 0.35 ? 0 : 6;
    return [rampIdx(ramp, 0.2 + hash2d(x, y, 371) * 0.55), 6, 2, Math.floor(n * 3.9), 0];
  });

  // 37: Military Supply Crate
  writeTile(WYTEX_TILES.CRATE, [0.82, 0.52, 0.55, 0.72, 0], (x, y) => {
    const border = x < 2 || x > 13 || y < 2 || y > 13;
    const strap = x === 4 || x === 11;
    return [
      strap ? rampIdx(2, 0.22) : rampIdx(8, border ? 0.25 : 0.42 + hash2d(x, y, 380) * 0.14),
      5,
      2,
      border ? 3 : 1,
      0,
    ];
  });

  // 38: Pine Door Panel (cohesive tongue-and-groove vertical ranch planks + forged iron hinge strap)
  writeTile(WYTEX_TILES.PINE_DOOR, [0.8, 0.6, 0.5, 0.72, 0], (x, y) => {
    const stile = x === 0 || x === 15;
    const plankSeam = x === 5 || x === 10;
    const ironStrap = y === 13 && x >= 2 && x <= 13;
    const rivet = y === 13 && (x === 3 || x === 8 || x === 12);
    const grain = hash2d(x, y >> 1, 390) * 0.18;
    if (rivet) return [rampIdx(2, 0.72), 2, 0, 3, 0];
    if (ironStrap) return [rampIdx(2, 0.28 + grain * 0.3), 3, 0, 3, 0];
    if (stile) return [rampIdx(11, 0.22), 5, 2, 3, 0];
    if (plankSeam) return [rampIdx(11, 0.16), 5, 2, 0, 0];
    const boardShift = ((x / 5) | 0) % 2 === 0 ? 0.04 : -0.02;
    return [rampIdx(11, 0.42 + grain + boardShift), 5, 2, 2, 0];
  });

  // 39: Window Frame (solid pine muntins + translucent glass panes!)
  writeTile(WYTEX_TILES.WINDOW_FRAME, [0.22, 0.2, 0.5, 0.55, WYTEX_FLAG_GLASS], (x, y) => {
    const frame = x < 2 || x > 13 || y < 2 || y > 13 || x === 7 || x === 8 || y === 7 || y === 8;
    if (frame) return [rampIdx(11, 0.34 + hash2d(x, y, 400) * 0.15), 5, 2, 3, 0];
    const glint = (x === 4 && y === 4) || (x === 5 && y === 3) || (x === 11 && y === 10);
    return [glint ? rampIdx(12, 0.85) : rampIdx(13, 0.65), 0, 0, 1, 1];
  });

  // 40: Tall Prairie Grass — Crisp pixel-art individual swaying grass blades with alpha cutout!
  writeTile(WYTEX_TILES.TALL_GRASS, [0.86, 0.5, 0.15, 0.65, WYTEX_FLAG_CUTOUT], (x, y) => {
    const blades: Array<[number, number, number]> = [
      [2, 5, -0.15],
      [4, 2, 0.1],
      [6, 4, -0.08],
      [8, 1, 0.06],
      [10, 3, 0.14],
      [12, 5, -0.12],
      [14, 6, 0.18],
    ];
    let hit = false;
    let tipFade = 0;
    for (const [bx, topY, lean] of blades) {
      if (y < topY) continue;
      const cx = bx + (15 - y) * lean;
      const width = y > 11 ? 1.15 : 0.72;
      if (Math.abs(x - cx) <= width) {
        hit = true;
        tipFade = (15 - y) / 14;
        break;
      }
    }
    if (!hit) return [rampIdx(8, 0.2), 6, 2, 0, 1];
    const n = hash2d(x, y, 410);
    const ramp = tipFade > 0.72 && n > 0.45 ? 10 : n > 0.35 ? 8 : 9;
    return [rampIdx(ramp, 0.25 + tipFade * 0.45 + n * 0.2), 5, 2, 2, 0];
  });

  // 41: Ripe Chokecherry Berry Bush (Vintage Story forageable bush with deep crimson-violet berries!)
  writeTile(WYTEX_TILES.BERRY_BUSH_RIPE, [0.84, 0.52, 0.2, 0.78, WYTEX_FLAG_CUTOUT], (x, y) => {
    const dist = Math.hypot((x - 7.5) * 0.9, (y - 8.5) * 0.95);
    const n = hash2d(x, y, 420);
    const leaf = dist < 6.4 + n * 1.4 && n > 0.22;
    if (!leaf) return [rampIdx(9, 0.2), 6, 2, 0, 1];
    const berrySpots =
      (Math.abs(x - 4) <= 0.6 && Math.abs(y - 6) <= 0.6) ||
      (Math.abs(x - 10) <= 0.6 && Math.abs(y - 5) <= 0.6) ||
      (Math.abs(x - 7) <= 0.6 && Math.abs(y - 9) <= 0.6) ||
      (Math.abs(x - 12) <= 0.6 && Math.abs(y - 10) <= 0.6) ||
      (Math.abs(x - 5) <= 0.6 && Math.abs(y - 12) <= 0.6) ||
      (Math.abs(x - 9) <= 0.6 && Math.abs(y - 12) <= 0.6);
    if (berrySpots) return [rampIdx(5, 0.24 + n * 0.36), 2, 1, 3, 0];
    return [rampIdx(9, 0.22 + n * 0.56), 6, 2, Math.floor(n * 3.5), 0];
  });

  // 42: Harvested Bare Berry Bush (foliage without ripe berries)
  writeTile(WYTEX_TILES.BERRY_BUSH_BARE, [0.86, 0.52, 0.2, 0.76, WYTEX_FLAG_CUTOUT], (x, y) => {
    const dist = Math.hypot((x - 7.5) * 0.9, (y - 8.5) * 0.95);
    const n = hash2d(x, y, 420);
    const leaf = dist < 6.1 + n * 1.3 && n > 0.26;
    if (!leaf) return [rampIdx(9, 0.2), 6, 2, 0, 1];
    return [rampIdx(9, 0.2 + n * 0.52), 6, 2, Math.floor(n * 3.5), 0];
  });

  // 43..47: Translucent Clear & Colored Architectural Glass Panes (pixel-matched bevel frame + alpha center!)
  const glassSpecs: Array<[number, number, number, number]> = [
    [WYTEX_TILES.GLASS_CLEAR, 12, 13, 0.78],
    [WYTEX_TILES.GLASS_AMBER, 11, 15, 0.62],
    [WYTEX_TILES.GLASS_SAGE, 8, 9, 0.66],
    [WYTEX_TILES.GLASS_COBALT, 2, 13, 0.42],
    [WYTEX_TILES.GLASS_SMOKED, 2, 2, 0.26],
  ];
  for (const [tid, frameRamp, paneRamp, paneShade] of glassSpecs) {
    writeTile(tid, [0.1, 0.05, 0.45, 0.25, WYTEX_FLAG_GLASS], (x, y) => {
      const border = x === 0 || x === 15 || y === 0 || y === 15;
      const innerRim = x === 1 || x === 14 || y === 1 || y === 14;
      const glint = (x === 3 && y === 3) || (x === 4 && y === 2) || (x === 3 && y === 4) || (x === 12 && y === 11);
      if (border) return [rampIdx(frameRamp, 0.34), 2, 0, 3, 0];
      if (innerRim) return [rampIdx(paneRamp, Math.min(0.95, paneShade + 0.18)), 1, 0, 2, 1];
      return [glint ? rampIdx(12, 0.92) : rampIdx(paneRamp, paneShade), 0, 0, 1, 1];
    });
  }

  // 48: Carpentry Workbench (wood grain + dark tool vise + blueprint lines)
  writeTile(WYTEX_TILES.CARPENTRY_BENCH, [0.76, 0.55, 0.55, 0.74, 0], (x, y) => {
    const rim = x === 0 || x === 15 || y === 0 || y === 15;
    const blueprint = x >= 3 && x <= 10 && y >= 3 && y <= 9;
    const grid = blueprint && (x === 6 || y === 6);
    const vise = x >= 11 && x <= 14 && y >= 11 && y <= 14;
    if (vise) return [rampIdx(2, 0.42), 3, 0, 3, 0];
    if (blueprint) return [grid ? rampIdx(12, 0.85) : rampIdx(13, 0.45), 5, 1, 2, 0];
    return [rampIdx(11, rim ? 0.22 : 0.5 + hash2d(x, y, 480) * 0.16), 5, 2, rim ? 3 : 1, 0];
  });

  // 49: Smithing Forge & Anvil (dark stone + glowing coal bed + steel anvil)
  writeTile(WYTEX_TILES.SMITHING_FORGE, [0.78, 0.4, 0.88, 0.85, WYTEX_FLAG_EMISSIVE], (x, y) => {
    const coal = x >= 4 && x <= 11 && y >= 4 && y <= 10;
    const anvil = x >= 5 && x <= 10 && y >= 11 && y <= 14;
    const n = hash2d(x, y, 490);
    if (anvil) return [rampIdx(2, 0.5 + n * 0.2), 2, 0, 3, 0];
    if (coal) return [n > 0.35 ? rampIdx(15, 0.55 + n * 0.42) : rampIdx(2, 0.12), 4, 1, 3, n > 0.45 ? 1 : 0];
    return [rampIdx(0, 0.22 + n * 0.32), 6, 2, 2, 0];
  });

  // 50: Ammunition Reloading Bench (walnut top + brass shell tray + iron press)
  writeTile(WYTEX_TILES.RELOADING_BENCH, [0.72, 0.45, 0.62, 0.72, 0], (x, y) => {
    const press = x >= 2 && x <= 5 && y >= 2 && y <= 10;
    const brass = x >= 8 && x <= 13 && y >= 4 && y <= 11 && (x % 2 === 0 && y % 2 === 0);
    const tray = x >= 7 && x <= 14 && y >= 3 && y <= 12;
    if (press) return [rampIdx(5, 0.46), 3, 0, 3, 0];
    if (brass) return [rampIdx(15, 0.78), 2, 0, 3, 0];
    if (tray) return [rampIdx(2, 0.24), 4, 1, 1, 0];
    return [rampIdx(11, 0.36 + hash2d(x, y, 500) * 0.16), 5, 2, 2, 0];
  });

  // 51: Field Cooking & Herbal Bench (cast iron skillet + herb bundles + stone hearth)
  writeTile(WYTEX_TILES.COOKING_HERBAL_BENCH, [0.8, 0.55, 0.52, 0.74, 0], (x, y) => {
    const pan = Math.hypot(x - 5.5, y - 7.5) < 3.4;
    const herbs = x >= 10 && x <= 14 && y >= 3 && y <= 12;
    const n = hash2d(x, y, 510);
    if (pan) return [rampIdx(2, 0.18 + n * 0.14), 3, 0, 3, 0];
    if (herbs) return [n > 0.65 ? rampIdx(10, 0.74) : rampIdx(9, 0.38 + n * 0.3), 5, 2, 2, 0];
    return [rampIdx(11, 0.44 + n * 0.18), 6, 2, 1, 0];
  });

  // 52: Reinforced Iron Bunker Door (cohesive vertical heavy armor plate + horizontal rib & rivets)
  writeTile(WYTEX_TILES.IRON_DOOR, [0.38, 0.12, 0.94, 0.72, 0], (x, y) => {
    const edge = x === 0 || x === 15;
    const rib = y === 7 || y === 8;
    const rivet = (x === 2 || x === 13) && (y === 3 || y === 12);
    const grain = hash2d(x, y, 520) * 0.1;
    if (rivet) return [rampIdx(0, 0.8), 2, 0, 3, 0];
    if (rib) return [rampIdx(2, 0.3 + grain), 2, 0, 3, 0];
    return [rampIdx(2, edge ? 0.24 : 0.44 + grain), 3, 0, edge ? 3 : 1, 0];
  });

  // 53: Weathered Red Wyoming Barn Siding (vertical red barn boards)
  writeTile(WYTEX_TILES.BARN_SIDING, [0.84, 0.66, 0.48, 0.76, 0], (x, y) => {
    const seam = x % 4 === 0;
    const grain = hash2d(x, y >> 1, 530) * 0.22;
    return [rampIdx(5, seam ? 0.14 : 0.36 + grain + ((x >> 2) % 2) * 0.06), 6, 2, seam ? 0 : 2, 0];
  });

  // 54: Frontier Town Brick Masonry
  writeTile(WYTEX_TILES.BRICK_MASONRY, [0.86, 0.62, 0.78, 0.82, 0], (x, y) => {
    const row = y >> 2;
    const mortarY = y % 4 === 0;
    const mortarX = (x + (row % 2) * 4) % 8 === 0;
    if (mortarY || mortarX) return [rampIdx(4, 0.56), 6, 2, 0, 0];
    const n = hash2d(x >> 2, row, 540) * 0.22 + hash2d(x, y, 541) * 0.12;
    return [rampIdx(5, 0.26 + n), 5, 2, 2, 0];
  });

  // 55: Cottonwood Leaves (Fancy see-through lush riparian canopy)
  writeTile(WYTEX_TILES.COTTONWOOD_LEAVES, [0.82, 0.48, 0.18, 0.72, WYTEX_FLAG_CUTOUT], (x, y) => {
    const cluster = hash2d(x >> 1, y >> 1, 550) * 0.45 + hash2d(x, y, 551) * 0.55;
    const hole = cluster < 0.29;
    const n = hash2d(x, y, 552);
    const ramp = n > 0.6 ? 10 : 8;
    return [rampIdx(ramp, 0.34 + n * 0.55), 5, 2, hole ? 0 : Math.floor(n * 3.8), hole ? 1 : 0];
  });

  // 56: Barbed Wire Entanglement (criss-cross rusty wire strands with barbs, alpha cutout)
  writeTile(WYTEX_TILES.BARBED_WIRE, [0.58, 0.2, 0.85, 0.82, WYTEX_FLAG_CUTOUT], (x, y) => {
    const d1 = Math.abs(x - y) <= 1 || Math.abs(x + y - 15) <= 1;
    const d2 = y === 4 || y === 11;
    const barb = ((x + y) % 5 === 0) && (d1 || d2);
    if (!d1 && !d2) return [rampIdx(0, 0.2), 4, 1, 0, 1];
    const n = hash2d(x, y, 560);
    if (barb) return [rampIdx(5, 0.48 + n * 0.2), 3, 1, 3, 0];
    return [rampIdx(2, 0.42 + n * 0.28), 3, 1, 2, 0];
  });

  // 57: Punji Timber Spike Trap (sharpened wooden stakes angled upward, alpha cutout)
  writeTile(WYTEX_TILES.SPIKE_TRAP, [0.86, 0.65, 0.52, 0.78, WYTEX_FLAG_CUTOUT], (x, y) => {
    const spike1 = y > 2 && Math.abs(x - (3 + (15 - y) * 0.12)) < Math.max(0.6, (y - 1) * 0.14);
    const spike2 = y > 1 && Math.abs(x - 8) < Math.max(0.6, (y - 1) * 0.16);
    const spike3 = y > 2 && Math.abs(x - (13 - (15 - y) * 0.12)) < Math.max(0.6, (y - 1) * 0.14);
    const base = y >= 13;
    if (!spike1 && !spike2 && !spike3 && !base) return [rampIdx(11, 0.2), 5, 2, 0, 1];
    const tip = y <= 4;
    const n = hash2d(x, y, 570);
    if (tip) return [rampIdx(15, 0.42 + n * 0.16), 4, 1, 3, 0];
    return [rampIdx(11, 0.28 + n * 0.34), 6, 2, 2, 0];
  });

  // 58: Boarded-Up Window Planks (horizontal nailed boards over dark frame)
  writeTile(WYTEX_TILES.BOARDED_WINDOW, [0.88, 0.68, 0.54, 0.8, 0], (x, y) => {
    const gap = y === 4 || y === 10 || y === 15;
    const nail = (x === 2 || x === 13) && (y === 2 || y === 7 || y === 12);
    const n = hash2d(x >> 1, y, 580);
    if (gap) return [rampIdx(2, 0.12), 5, 2, 0, 0];
    if (nail) return [rampIdx(2, 0.56), 2, 0, 3, 0];
    return [rampIdx(11, 0.32 + n * 0.34 + ((y >> 2) % 2) * 0.08), 6, 2, 2, 0];
  });

  // 59: Radioactive Uranium Waste Drum (yellow hazard band + dark steel drum + glowing trefoil)
  writeTile(WYTEX_TILES.URANIUM_DRUM, [0.42, 0.15, 0.88, 0.8, WYTEX_FLAG_EMISSIVE], (x, y) => {
    const rim = y <= 1 || y >= 14 || y === 6 || y === 10;
    const band = y >= 6 && y <= 10;
    const trefoil = band && Math.hypot(x - 8, y - 8) < 2.2;
    const leak = y > 10 && x >= 6 && x <= 9 && hash2d(x, y, 591) > 0.52;
    const n = hash2d(x, y, 590);
    if (leak) return [rampIdx(14, 0.85 + n * 0.12), 2, 1, 3, 1];
    if (trefoil) return [rampIdx(2, 0.12), 3, 0, 2, 0];
    if (band) return [rampIdx(10, 0.72 + n * 0.18), 4, 1, 2, 0];
    return [rampIdx(2, rim ? 0.52 : 0.28 + n * 0.16), 3, 0, rim ? 3 : 1, 0];
  });

  // 60: Wild Hemp / Cannabis Crop (serrated palmate emerald leaves & flowering buds, cutout)
  writeTile(WYTEX_TILES.CANNABIS_CROP, [0.84, 0.55, 0.16, 0.7, WYTEX_FLAG_CUTOUT], (x, y) => {
    const stem = Math.abs(x - 8) <= 1 && y >= 5;
    const frond1 = y >= 3 && y <= 12 && Math.abs((x - 8) * 1.15 - (y - 7)) < 2.4 && Math.abs(x - 8) <= 6;
    const frond2 = y >= 3 && y <= 12 && Math.abs((8 - x) * 1.15 - (y - 7)) < 2.4 && Math.abs(x - 8) <= 6;
    const crown = y >= 1 && y <= 6 && Math.hypot(x - 8, y - 4) < 3.4;
    const n = hash2d(x, y, 600);
    if (!stem && !frond1 && !frond2 && !crown) return [rampIdx(9, 0.2), 5, 2, 0, 1];
    if (crown && n > 0.55) return [rampIdx(14, 0.55 + n * 0.28), 5, 2, 3, 0];
    return [rampIdx(9, 0.42 + n * 0.46), 5, 2, Math.floor(n * 3.5), 0];
  });

  // 61: Smoldering Burnt Crop (charred black stalks + glowing orange ember tips, cutout)
  writeTile(WYTEX_TILES.BURNT_CROP, [0.92, 0.75, 0.2, 0.74, WYTEX_FLAG_CUTOUT], (x, y) => {
    const stalk = (Math.abs(x - 8) <= 1 && y >= 5) || (Math.abs(x - 4) <= 1 && y >= 8) || (Math.abs(x - 12) <= 1 && y >= 9);
    const ash = y >= 13 && x >= 2 && x <= 13;
    const n = hash2d(x, y, 610);
    if (!stalk && !ash) return [rampIdx(2, 0.1), 6, 2, 0, 1];
    const ember = y <= 8 && n > 0.72;
    if (ember) return [rampIdx(15, 0.65 + n * 0.3), 4, 1, 3, 0];
    return [rampIdx(2, 0.04 + n * 0.16), 6, 2, 1, 0];
  });

  // 62: Galvanized Grain Silo Wall (vertical corrugated steel ribs + horizontal bolt seams)
  writeTile(WYTEX_TILES.SILO_METAL, [0.36, 0.1, 0.88, 0.84, 0], (x, y) => {
    const rib = (x % 3) === 0 ? 0.14 : (x % 3) === 1 ? 0.0 : -0.12;
    const seam = y === 7 || y === 15;
    const rivet = seam && (x % 4 === 1);
    const n = hash2d(x, y, 620) * 0.1;
    if (rivet) return [rampIdx(0, 0.88), 2, 0, 3, 0];
    return [rampIdx(0, Math.max(0.2, Math.min(0.92, (seam ? 0.36 : 0.62) + rib + n))), 2, 0, rib > 0 ? 3 : 1, 0];
  });

  // 63: Weathered Trailer Siding (pale horizontal ribbed aluminum mobile home panels + rust streaks)
  writeTile(WYTEX_TILES.TRAILER_SIDING, [0.52, 0.22, 0.68, 0.76, 0], (x, y) => {
    const groove = y % 4 === 0;
    const stripe = y >= 6 && y <= 8;
    const rust = hash2d(x >> 1, y >> 2, 631) > 0.84;
    const n = hash2d(x, y, 630) * 0.12;
    if (rust) return [rampIdx(5, 0.36 + n), 5, 1, 1, 0];
    if (stripe) return [rampIdx(13, 0.44 + n), 3, 0, 2, 0];
    return [rampIdx(4, groove ? 0.48 : 0.78 + n), 3, 0, groove ? 0 : 2, 0];
  });

  // 64: Frontier Store Counter (polished pine top + paneled display cabinet front)
  writeTile(WYTEX_TILES.STORE_COUNTER, [0.68, 0.42, 0.58, 0.74, 0], (x, y) => {
    const top = y <= 2;
    const glassBox = y >= 4 && y <= 9 && x >= 2 && x <= 13;
    const trim = x === 0 || x === 15 || y === 3 || y === 10;
    const n = hash2d(x, y, 640) * 0.14;
    if (top) return [rampIdx(11, 0.62 + n), 4, 1, 3, 0];
    if (glassBox) return [rampIdx(13, 0.56 + ((x + y) % 5 === 0 ? 0.16 : 0) + n * 0.5), 1, 0, 2, 0];
    if (trim) return [rampIdx(11, 0.28 + n), 5, 1, 3, 0];
    return [rampIdx(11, 0.44 + n), 5, 1, 1, 0];
  });

  // 65: Pitch-Soaked Torch Post (wooden post with glowing amber flame head, cutout)
  writeTile(WYTEX_TILES.TORCH_POST, [0.76, 0.48, 0.42, 0.72, WYTEX_FLAG_CUTOUT], (x, y) => {
    const post = x >= 7 && x <= 8 && y >= 5;
    const flame = y >= 1 && y <= 5 && Math.hypot(x - 7.5, y - 3.2) < 2.6;
    if (!post && !flame) return [rampIdx(11, 0.2), 5, 2, 0, 1];
    const n = hash2d(x, y, 650);
    if (flame) return [rampIdx(15, 0.74 + n * 0.24), 2, 0, 3, 0];
    return [rampIdx(11, 0.34 + n * 0.22), 6, 2, 2, 0];
  });

  // 66: Cracked Frontier Asphalt (dark road blacktop split by jagged cracks & grass weeds)
  writeTile(WYTEX_TILES.CRACKED_ASPHALT, [0.9, 0.52, 0.8, 0.86, 0], (x, y) => {
    const crack = Math.abs(x - y) <= 0.6 || (y > 8 && Math.abs(x - (15 - y * 0.6)) < 0.7);
    const n = hash2d(x, y, 660);
    if (crack) return [n > 0.62 ? rampIdx(8, 0.38) : rampIdx(2, 0.04), 6, 2, 0, 0];
    return [rampIdx(2, 0.16 + n * 0.24), 5, 1, Math.floor(n * 3), 0];
  });

  // 67: Ponderosa Pine Needles (warm olive-emerald BetterLeaves needles, cutout)
  writeTile(WYTEX_TILES.PONDEROSA_NEEDLES, [0.84, 0.46, 0.18, 0.78, WYTEX_FLAG_CUTOUT], (x, y) => {
    const cluster = hash2d(x >> 1, y >> 1, 670) * 0.44 + hash2d(x, y, 671) * 0.56;
    const hole = cluster < 0.27;
    const n = hash2d(x, y, 672);
    const ramp = n > 0.68 ? 8 : 9;
    return [rampIdx(ramp, 0.32 + n * 0.52), 5, 2, hole ? 0 : Math.floor(n * 3.8), hole ? 1 : 0];
  });

  // 68: Engelmann Spruce Needles (cool high-altitude blue-green needles, cutout)
  writeTile(WYTEX_TILES.SPRUCE_NEEDLES, [0.84, 0.46, 0.18, 0.78, WYTEX_FLAG_CUTOUT], (x, y) => {
    const cluster = hash2d(x >> 1, y >> 1, 680) * 0.45 + hash2d(x, y, 681) * 0.55;
    const hole = cluster < 0.26;
    const n = hash2d(x, y, 682);
    const ramp = n > 0.6 ? 13 : 9;
    return [rampIdx(ramp, 0.22 + n * 0.42), 5, 2, hole ? 0 : Math.floor(n * 3.8), hole ? 1 : 0];
  });

  // 69: Douglas Fir Needles (deep shaded montane forest needles, cutout)
  writeTile(WYTEX_TILES.DOUGLAS_FIR_NEEDLES, [0.86, 0.48, 0.18, 0.78, WYTEX_FLAG_CUTOUT], (x, y) => {
    const cluster = hash2d(x >> 1, y >> 1, 690) * 0.45 + hash2d(x, y, 691) * 0.55;
    const hole = cluster < 0.28;
    const n = hash2d(x, y, 692);
    return [rampIdx(9, 0.16 + n * 0.44), 5, 2, hole ? 0 : Math.floor(n * 3.8), hole ? 1 : 0];
  });

  // 70: Wood Ladder (twin timber rails + 4 horizontal rungs, cutout)
  writeTile(WYTEX_TILES.WOOD_LADDER, [0.82, 0.62, 0.52, 0.78, WYTEX_FLAG_CUTOUT], (x, y) => {
    const rail = (x >= 2 && x <= 3) || (x >= 12 && x <= 13);
    const rung = x >= 2 && x <= 13 && (y === 2 || y === 6 || y === 10 || y === 14);
    if (!rail && !rung) return [rampIdx(11, 0.2), 5, 2, 0, 1];
    const n = hash2d(x, y, 700);
    return [rampIdx(11, (rung ? 0.52 : 0.36) + n * 0.22), 5, 2, rung ? 3 : 2, 0];
  });

  // 71: Metal Ladder (galvanized bunker steel rails & knurled rungs, cutout)
  writeTile(WYTEX_TILES.METAL_LADDER, [0.38, 0.12, 0.9, 0.82, WYTEX_FLAG_CUTOUT], (x, y) => {
    const rail = (x >= 2 && x <= 3) || (x >= 12 && x <= 13);
    const rung = x >= 2 && x <= 13 && (y === 2 || y === 6 || y === 10 || y === 14);
    if (!rail && !rung) return [rampIdx(0, 0.2), 3, 0, 0, 1];
    const n = hash2d(x, y, 710);
    return [rampIdx(0, (rung ? 0.74 : 0.52) + n * 0.16), 2, 0, 3, 0];
  });

  // 72: Hinged Pine Trapdoor (framed planks + iron hinges & pull ring)
  writeTile(WYTEX_TILES.WOOD_TRAPDOOR, [0.82, 0.6, 0.56, 0.8, 0], (x, y) => {
    const border = x <= 1 || x >= 14 || y <= 1 || y >= 14;
    const hinge = (x >= 1 && x <= 3) && (y === 3 || y === 4 || y === 11 || y === 12);
    const ring = Math.hypot(x - 12, y - 8) < 1.8;
    const n = hash2d(x, y, 720) * 0.18;
    if (hinge || ring) return [rampIdx(2, 0.42 + n), 2, 0, 3, 0];
    if (border) return [rampIdx(11, 0.28 + n), 6, 2, 3, 0];
    const seam = y % 4 === 0;
    return [rampIdx(11, seam ? 0.2 : 0.48 + n), 5, 2, seam ? 0 : 2, 0];
  });

  // 73: Vault Steel Hatch Trapdoor (armored riveted bulkhead lid + central handwheel)
  writeTile(WYTEX_TILES.VAULT_TRAPDOOR, [0.36, 0.1, 0.94, 0.86, 0], (x, y) => {
    const rim = x <= 1 || x >= 14 || y <= 1 || y >= 14;
    const dist = Math.hypot(x - 7.5, y - 7.5);
    const wheel = Math.abs(dist - 4.0) < 0.9 || (dist < 4.2 && (x === 7 || x === 8 || y === 7 || y === 8));
    const n = hash2d(x, y, 730) * 0.12;
    if (wheel) return [rampIdx(10, 0.66 + n), 2, 0, 3, 0];
    if (rim) return [rampIdx(2, 0.34 + n), 2, 0, 3, 0];
    return [rampIdx(3, 0.44 + n), 3, 0, 1, 0];
  });

  // 74: Milled Pine Stairs (stepped tread planks with shadow risers)
  writeTile(WYTEX_TILES.PINE_STAIRS, [0.82, 0.58, 0.52, 0.8, 0], (x, y) => {
    const riser = y === 7 || y === 15;
    const n = hash2d(x >> 1, y, 740) * 0.18;
    return [rampIdx(11, riser ? 0.18 : 0.46 + n + (y < 7 ? 0.08 : 0)), 5, 2, riser ? 0 : 2, 0];
  });

  // 75: Stacked Cobblestone Wall (interlocking chiseled river & granite stones)
  writeTile(WYTEX_TILES.COBBLESTONE, [0.88, 0.54, 0.86, 0.9, 0], (x, y) => {
    const row = y >> 2;
    const mortarY = y % 4 === 0;
    const mortarX = (x + (row % 2) * 3) % 6 === 0;
    const n = hash2d(x >> 1, row, 750) * 0.28 + hash2d(x, y, 751) * 0.14;
    if (mortarY || mortarX) return [rampIdx(2, 0.24), 6, 2, 0, 0];
    return [rampIdx(0, 0.32 + n), 5, 1, 2, 0];
  });

  // 76: Mossy Cobblestone Wall (damp mountain cobblestone with lichen & emerald moss joints)
  writeTile(WYTEX_TILES.MOSSY_COBBLESTONE, [0.9, 0.62, 0.84, 0.88, 0], (x, y) => {
    const row = y >> 2;
    const mortarY = y % 4 === 0;
    const mortarX = (x + (row % 2) * 3) % 6 === 0;
    const moss = hash2d(x >> 1, y >> 1, 761) > 0.62;
    const n = hash2d(x, y, 760) * 0.22;
    if (moss && (mortarY || mortarX || hash2d(x, y, 762) > 0.52)) return [rampIdx(9, 0.36 + n), 6, 2, 2, 0];
    if (mortarY || mortarX) return [rampIdx(2, 0.22), 6, 2, 0, 0];
    return [rampIdx(0, 0.3 + n), 5, 1, 2, 0];
  });

  // 77: Concrete Cinderblock Wall (gray hollow-core CMU masonry)
  writeTile(WYTEX_TILES.CINDERBLOCK, [0.9, 0.62, 0.8, 0.84, 0], (x, y) => {
    const row = y >> 3;
    const seamY = y % 8 === 0;
    const seamX = (x + (row % 2) * 4) % 8 === 0;
    const n = hash2d(x, y, 770) * 0.16;
    if (seamY || seamX) return [rampIdx(0, 0.28), 6, 2, 0, 0];
    return [rampIdx(0, 0.54 + n), 6, 2, 2, 0];
  });

  // 78: Vault Reinforced Steel Wall (heavy dark slate armor plates + corner bolts + warning stripe)
  writeTile(WYTEX_TILES.VAULT_STEEL, [0.34, 0.08, 0.96, 0.86, 0], (x, y) => {
    const border = x === 0 || x === 15 || y === 0 || y === 15;
    const bolt = (x === 2 || x === 13) && (y === 2 || y === 13);
    const hazard = y === 13 && ((x >> 1) % 2 === 0);
    const n = hash2d(x, y, 780) * 0.1;
    if (bolt) return [rampIdx(0, 0.86), 2, 0, 3, 0];
    if (hazard) return [rampIdx(10, 0.7), 3, 0, 2, 0];
    return [rampIdx(3, border ? 0.22 : 0.42 + n), 2, 0, border ? 0 : 2, 0];
  });

  // 79: Vault Blast Door (thick steel bulkhead + vertical center seal + yellow wheel lock)
  writeTile(WYTEX_TILES.VAULT_BLAST_DOOR, [0.34, 0.08, 0.96, 0.88, 0], (x, y) => {
    const frame = x <= 1 || x >= 14 || y <= 1 || y >= 14;
    const wheel = Math.abs(Math.hypot(x - 8, y - 8) - 3.2) < 0.85;
    const n = hash2d(x, y, 790) * 0.1;
    if (wheel) return [rampIdx(15, 0.72), 2, 0, 3, 0];
    if (frame) return [rampIdx(2, 0.3 + n), 2, 0, 3, 0];
    return [rampIdx(2, 0.46 + n), 2, 0, 2, 0];
  });

  // 80: Weathered Shiplap Siding (horizontal lapped pale gray-tan clapboard)
  writeTile(WYTEX_TILES.SHIPLAP, [0.84, 0.62, 0.48, 0.78, 0], (x, y) => {
    const lap = y % 4 === 0;
    const n = hash2d(x >> 1, y, 800) * 0.16;
    return [rampIdx(4, lap ? 0.28 : 0.64 + n + ((y >> 2) % 2) * 0.04), 5, 2, lap ? 0 : 2, 0];
  });

  // 81: Split Slate Roof Tile (overlapping dark charcoal-blue quarried roof slates)
  writeTile(WYTEX_TILES.SLATE_ROOF, [0.76, 0.34, 0.78, 0.84, 0], (x, y) => {
    const row = y >> 2;
    const seamY = y % 4 === 0;
    const seamX = (x + (row % 2) * 2) % 4 === 0;
    const n = hash2d(x >> 1, row, 810) * 0.18;
    if (seamY || seamX) return [rampIdx(2, 0.12), 5, 1, 0, 0];
    return [rampIdx(13, 0.16 + n), 4, 1, 2, 0];
  });

  // 82: Timber Bookshelf Cabinet (pine shelves packed with weathered leather & cloth book spines)
  writeTile(WYTEX_TILES.BOOKSHELF, [0.82, 0.56, 0.48, 0.76, 0], (x, y) => {
    const shelf = y === 0 || y === 1 || y === 7 || y === 8 || y === 14 || y === 15 || x === 0 || x === 15;
    const n = hash2d(x, y, 820);
    if (shelf) return [rampIdx(11, 0.36 + n * 0.16), 5, 2, 3, 0];
    const spineSeed = hash2d(x, y < 7 ? 1 : 2, 821);
    const bookRamp = spineSeed < 0.25 ? 5 : spineSeed < 0.5 ? 13 : spineSeed < 0.75 ? 9 : 1;
    const gap = (x % 3 === 0) && spineSeed > 0.78;
    if (gap) return [rampIdx(2, 0.12), 5, 2, 0, 0];
    return [rampIdx(bookRamp, 0.34 + spineSeed * 0.42), 5, 2, 2, 0];
  });

  // 83: Cracked Frontier Brick (spalled weathered brick with diagonal fracture)
  writeTile(WYTEX_TILES.CRACKED_BRICK, [0.88, 0.64, 0.74, 0.86, 0], (x, y) => {
    const crack = Math.abs(x - y) <= 0.7 || (x > 7 && Math.abs(x + y - 20) < 0.7);
    if (crack) return [rampIdx(2, 0.08), 6, 2, 0, 0];
    const row = y >> 2;
    const mortar = y % 4 === 0 || (x + (row % 2) * 4) % 8 === 0;
    if (mortar) return [rampIdx(4, 0.48), 6, 2, 0, 0];
    const n = hash2d(x >> 2, row, 830) * 0.22 + hash2d(x, y, 831) * 0.12;
    return [rampIdx(5, 0.22 + n), 5, 2, 2, 0];
  });

  // 84: Bunker Fluorescent Fixture (industrial metal frame + bright cool-white tube)
  writeTile(WYTEX_TILES.FLUORESCENT_LIGHT, [0.22, 0.05, 0.6, 0.5, WYTEX_FLAG_EMISSIVE], (x, y) => {
    const housing = x <= 1 || x >= 14 || y <= 3 || y >= 12;
    if (housing) return [rampIdx(2, 0.46), 3, 0, 2, 0];
    const tube = y >= 5 && y <= 10;
    return [rampIdx(12, tube ? 0.98 : 0.82), 1, 0, 3, tube ? 1 : 0];
  });

  // 85: Loose Granite Field Rock (pickupable chunky rounded cobble stone, cutout)
  writeTile(WYTEX_TILES.GROUND_ROCK, [0.88, 0.5, 0.88, 0.86, WYTEX_FLAG_CUTOUT], (x, y) => {
    const d = Math.hypot((x - 7.5) * 0.9, (y - 10.5) * 1.25);
    if (d > 5.2) return [rampIdx(0, 0.2), 5, 1, 0, 1];
    const n = hash2d(x, y, 850);
    return [rampIdx(0, 0.34 + (1 - d / 5.5) * 0.42 + n * 0.12), 5, 1, 3, 0];
  });

  // 86: Fallen Dry Timber Branch (pickupable deadfall stick on forest floor, cutout)
  writeTile(WYTEX_TILES.FALLEN_BRANCH, [0.86, 0.62, 0.48, 0.78, WYTEX_FLAG_CUTOUT], (x, y) => {
    const main = Math.abs(y - (11 - x * 0.28)) < 1.3 && x >= 2 && x <= 14;
    const twig = Math.abs(y - (6 + (x - 8) * 0.65)) < 0.9 && x >= 8 && x <= 13;
    if (!main && !twig) return [rampIdx(11, 0.2), 5, 2, 0, 1];
    const n = hash2d(x, y, 860);
    return [rampIdx(11, 0.34 + n * 0.32), 6, 2, 2, 0];
  });

  // 87: Glowing Nuclear Sludge (bubbling radioactive green cave goop, emissive)
  writeTile(WYTEX_TILES.NUCLEAR_SLUDGE, [0.18, 0.08, 0.15, 0.68, WYTEX_FLAG_EMISSIVE], (x, y) => {
    const bubble = Math.hypot(x - 5, y - 5) < 2.2 || Math.hypot(x - 11, y - 11) < 2.6;
    const swirl = Math.sin(x * 0.6 + y * 0.4) * 0.14;
    const n = hash2d(x, y, 870) * 0.18;
    return [rampIdx(14, Math.min(0.99, (bubble ? 0.88 : 0.62) + swirl + n)), 1, 0, bubble ? 3 : 1, 1];
  });

  // 88: Explosive Red Fuel Barrel (crimson steel drum with white hazard stripe & flame icon)
  writeTile(WYTEX_TILES.EXPLOSIVE_BARREL, [0.38, 0.12, 0.82, 0.82, 0], (x, y) => {
    const rib = y === 0 || y === 1 || y === 5 || y === 10 || y === 14 || y === 15;
    const stripe = y >= 6 && y <= 9;
    const flame = stripe && Math.hypot(x - 7.5, y - 7.5) < 1.8;
    const n = hash2d(x, y, 880) * 0.12;
    if (flame) return [rampIdx(15, 0.92), 2, 0, 3, 0];
    if (stripe) return [rampIdx(12, 0.86 + n * 0.1), 3, 0, 2, 0];
    return [rampIdx(5, (rib ? 0.32 : 0.64) + n), 3, 0, rib ? 3 : 1, 0];
  });

  // 89: Wild Psilocybin Mushroom (slender pale stems + warm golden-ochre caps, cutout)
  writeTile(WYTEX_TILES.PSILOCYBIN_MUSHROOM, [0.76, 0.48, 0.15, 0.68, WYTEX_FLAG_CUTOUT], (x, y) => {
    const stem1 = (x === 6 || x === 7) && y >= 8 && y <= 14;
    const cap1 = y >= 5 && y <= 8 && Math.hypot((x - 6.5) * 0.85, (y - 8) * 1.1) < 3.0;
    const stem2 = x === 11 && y >= 10 && y <= 14;
    const cap2 = y >= 8 && y <= 10 && Math.hypot((x - 11) * 0.9, (y - 10) * 1.1) < 2.2;
    if (!stem1 && !cap1 && !stem2 && !cap2) return [rampIdx(10, 0.2), 5, 2, 0, 1];
    const n = hash2d(x, y, 890);
    if (cap1 || cap2) return [rampIdx(15, 0.56 + n * 0.28), 4, 1, 3, 0];
    return [rampIdx(12, 0.72 + n * 0.16), 5, 1, 2, 0];
  });

  // 90: Pasture Cow Patty (dark organic spiral meadow dung mound, cutout)
  writeTile(WYTEX_TILES.COW_PATTY, [0.88, 0.72, 0.2, 0.8, WYTEX_FLAG_CUTOUT], (x, y) => {
    const d = Math.hypot((x - 7.5) * 0.85, (y - 11) * 1.5);
    if (d > 5.0) return [rampIdx(6, 0.2), 6, 2, 0, 1];
    const n = hash2d(x, y, 900);
    return [rampIdx(6, 0.08 + (1 - d / 5.2) * 0.22 + n * 0.12), 6, 2, 2, 0];
  });

  // 91: Wild Huckleberry Bush (dark green foliage studded with deep purple-blue berries, cutout)
  writeTile(WYTEX_TILES.HUCKLEBERRY_BUSH, [0.84, 0.52, 0.2, 0.74, WYTEX_FLAG_CUTOUT], (x, y) => {
    const d = Math.hypot(x - 7.5, y - 9);
    const n = hash2d(x, y, 910);
    if (d > 6.8 || (d > 5.4 && n < 0.45)) return [rampIdx(9, 0.2), 5, 2, 0, 1];
    const berry = hash2d(x >> 1, y >> 1, 911) > 0.78 && y > 3 && y < 14;
    if (berry) return [rampIdx(13, 0.28 + n * 0.25), 2, 1, 3, 0];
    return [rampIdx(9, 0.3 + n * 0.44), 5, 2, 2, 0];
  });

  // 92: Silver Birch Bark (bright papery silver-white bark with crisp dark horizontal lenticels)
  writeTile(WYTEX_TILES.SILVER_BIRCH_BARK, [0.78, 0.52, 0.54, 0.8, 0], (x, y) => {
    const lenticel = (y % 4 === 1) && hash2d(x >> 2, y, 921) > 0.58;
    const n = hash2d(x, y, 920) * 0.14;
    if (lenticel) return [rampIdx(2, 0.18 + n), 6, 2, 0, 0];
    return [rampIdx(12, 0.68 + n), 5, 2, 2, 0];
  });

  // 93: Western Red Cedar Bark (fibrous warm cinnamon-reddish grooved bark)
  writeTile(WYTEX_TILES.RED_CEDAR_BARK, [0.88, 0.66, 0.56, 0.86, 0], (x, y) => {
    const ridge = (x % 3 === 0) ? -0.14 : 0.08;
    const n = hash2d(x, y >> 1, 930) * 0.2;
    return [rampIdx(5, Math.max(0.12, Math.min(0.74, 0.34 + ridge + n))), 6, 2, ridge > 0 ? 3 : 0, 0];
  });

  // 94: Colorado Blue Spruce Needles (frosty silvery-blue alpine spruce needles, cutout)
  writeTile(WYTEX_TILES.BLUE_SPRUCE_NEEDLES, [0.82, 0.44, 0.18, 0.78, WYTEX_FLAG_CUTOUT], (x, y) => {
    const cluster = hash2d(x >> 1, y >> 1, 940) * 0.44 + hash2d(x, y, 941) * 0.56;
    const hole = cluster < 0.27;
    const n = hash2d(x, y, 942);
    const ramp = n > 0.42 ? 13 : 8;
    return [rampIdx(ramp, 0.34 + n * 0.46), 5, 2, hole ? 0 : Math.floor(n * 3.8), hole ? 1 : 0];
  });

  // 95: Grass Tuft Patch (low subtle prairie grass blades for soil block tops, cutout)
  writeTile(WYTEX_TILES.GRASS_TUFT, [0.86, 0.54, 0.14, 0.68, WYTEX_FLAG_CUTOUT], (x, y) => {
    const blade =
      (y >= 8 && (x === 3 || x === 6 || x === 10 || x === 13)) ||
      (y >= 11 && (x === 2 || x === 7 || x === 9 || x === 14)) ||
      (y >= 13 && x >= 2 && x <= 14);
    if (!blade) return [rampIdx(8, 0.2), 5, 2, 0, 1];
    const n = hash2d(x, y, 950);
    return [rampIdx(8, 0.38 + (15 - y) * 0.05 + n * 0.2), 5, 2, 2, 0];
  });

  // 96: Bracken Fern (feathered forest-floor fern fronds, cutout)
  writeTile(WYTEX_TILES.BRACKEN_FERN, [0.84, 0.52, 0.15, 0.72, WYTEX_FLAG_CUTOUT], (x, y) => {
    const frond =
      (Math.abs(x - 8) <= 0.7 && y >= 4) ||
      (y >= 5 && y <= 14 && ((y % 2 === 0) && Math.abs(x - 8) <= Math.max(1, Math.floor((y - 3) * 0.65))));
    if (!frond) return [rampIdx(9, 0.2), 5, 2, 0, 1];
    const n = hash2d(x, y, 960);
    return [rampIdx(9, 0.34 + n * 0.46), 5, 2, 2, 0];
  });

  // 97: Concrete Stairs (cast concrete steps with edge nosing)
  writeTile(WYTEX_TILES.CONCRETE_STAIRS, [0.86, 0.54, 0.84, 0.84, 0], (x, y) => {
    const edge = y === 7 || y === 15;
    const n = hash2d(x, y, 970) * 0.14;
    return [rampIdx(0, edge ? 0.32 : 0.58 + n + (y < 7 ? 0.06 : 0)), 5, 1, edge ? 0 : 2, 0];
  });

  // 98: Brick Stairs (stepped frontier brick courses)
  writeTile(WYTEX_TILES.BRICK_STAIRS, [0.86, 0.6, 0.8, 0.84, 0], (x, y) => {
    const edge = y === 7 || y === 15;
    if (edge) return [rampIdx(4, 0.42), 6, 2, 0, 0];
    const n = hash2d(x >> 2, y >> 2, 980) * 0.22;
    return [rampIdx(5, 0.28 + n + (y < 7 ? 0.06 : 0)), 5, 2, 2, 0];
  });

  // 99: Cobblestone Stairs (stepped dry-laid mountain stone steps)
  writeTile(WYTEX_TILES.COBBLESTONE_STAIRS, [0.88, 0.56, 0.86, 0.88, 0], (x, y) => {
    const edge = y === 7 || y === 15 || x % 5 === 0;
    const n = hash2d(x >> 1, y >> 1, 990) * 0.22;
    return [rampIdx(0, edge ? 0.24 : 0.44 + n + (y < 7 ? 0.06 : 0)), 5, 1, edge ? 0 : 2, 0];
  });

  // 100: Hemp Bale (bundled dried hemp fibers tied with twine)
  writeTile(WYTEX_TILES.HEMP_BALE, [0.9, 0.72, 0.38, 0.78, 0], (x, y) => {
    const twine = x === 4 || x === 11;
    const n = hash2d(x, y >> 1, 1000) * 0.22;
    if (twine) return [rampIdx(7, 0.72), 6, 2, 3, 0];
    return [rampIdx(8, 0.36 + n), 6, 2, 2, 0];
  });

  // 101: Rusted Sign Metal (weathered yellow/rust Wyoming highway sign plate)
  writeTile(WYTEX_TILES.RUSTED_SIGN_METAL, [0.6, 0.28, 0.76, 0.8, 0], (x, y) => {
    const border = x === 1 || x === 14 || y === 1 || y === 14;
    const rust = hash2d(x >> 1, y >> 1, 1011) > 0.74;
    const n = hash2d(x, y, 1010) * 0.14;
    if (rust) return [rampIdx(5, 0.32 + n), 5, 1, 1, 0];
    if (border) return [rampIdx(2, 0.16), 4, 1, 2, 0];
    return [rampIdx(10, 0.68 + n), 4, 1, 2, 0];
  });

  // 102: Ambulance Panel (white emergency vehicle hull + crimson stripe)
  writeTile(WYTEX_TILES.AMBULANCE_PANEL, [0.42, 0.14, 0.74, 0.7, 0], (x, y) => {
    const stripe = y >= 6 && y <= 9;
    const n = hash2d(x, y, 1020) * 0.1;
    if (stripe) return [rampIdx(5, 0.62 + n), 3, 0, 2, 0];
    return [rampIdx(12, 0.76 + n), 3, 0, 2, 0];
  });

  // 103: Airplane Fuselage (riveted weathered aluminum bush-plane hull with burnt scorch)
  writeTile(WYTEX_TILES.AIRPLANE_FUSELAGE, [0.38, 0.12, 0.84, 0.82, 0], (x, y) => {
    const seam = y === 7 || x === 7;
    const rivet = (y === 6 || y === 8) && (x % 3 === 1);
    const scorch = hash2d(x >> 1, y >> 1, 1031) > 0.78;
    const n = hash2d(x, y, 1030) * 0.12;
    if (scorch) return [rampIdx(2, 0.16 + n), 5, 1, 1, 0];
    if (rivet) return [rampIdx(0, 0.88), 2, 0, 3, 0];
    return [rampIdx(0, (seam ? 0.38 : 0.66) + n), 2, 0, seam ? 0 : 2, 0];
  });

  // 104: Tree Side Branch (cutout deadwood pine limb extending laterally off trunks)
  writeTile(WYTEX_TILES.TREE_SIDE_BRANCH, [0.88, 0.42, 0.45, 0.72, WYTEX_FLAG_CUTOUT], (x, y) => {
    const mainStick = Math.abs(y - (8 + Math.round(Math.sin(x * 0.45) * 1.5))) <= (x < 6 ? 1.6 : 1.0);
    const twigUp = x >= 5 && x <= 11 && Math.abs((y - 7) + (x - 5) * 0.9) < 1.0;
    const twigDown = x >= 8 && x <= 13 && Math.abs((y - 9) - (x - 8) * 0.8) < 0.9;
    const knob = x <= 2 && y >= 6 && y <= 10;
    if (!mainStick && !twigUp && !twigDown && !knob) return [rampIdx(11, 0.25), 5, 1, 0, 1];
    const n = hash2d(x, y, 1040) * 0.16;
    return [rampIdx(11, (knob ? 0.22 : twigUp || twigDown ? 0.42 : 0.32) + n), 6, 2, 2, 0];
  });

  // 105: Cave Limestone Wall (stratified damp subterranean rock with dark fissure crevices)
  writeTile(WYTEX_TILES.CAVE_STONE, [0.82, 0.36, 0.88, 0.92, 0], (x, y) => {
    const strata = Math.sin(y * 0.55 + Math.sin(x * 0.4) * 1.1);
    const crack = (Math.abs((x + y * 0.6) % 9 - 4) < 0.45 && hash2d(x >> 1, y >> 1, 1051) > 0.38) || y % 6 === 0;
    const n = hash2d(x, y, 1050) * 0.18;
    if (crack) return [rampIdx(2, 0.08 + n * 0.4), 6, 3, 0, 0];
    if (strata > 0.35) return [rampIdx(0, 0.38 + n), 4, 2, 3, 0];
    return [rampIdx(3, 0.26 + n), 5, 2, 2, 0];
  });

  // 106: Cave Stalactite (cutout hanging mineral dripstone cone tapering downward)
  writeTile(WYTEX_TILES.STALACTITE, [0.58, 0.28, 0.72, 0.84, WYTEX_FLAG_CUTOUT], (x, y) => {
    const halfW = Math.max(0.7, (1 - y / 15) * 5.2 + (hash2d(0, y, 1062) - 0.5) * 0.8);
    if (Math.abs(x - 7.5) > halfW) return [rampIdx(4, 0.5), 4, 1, 0, 1];
    const rib = Math.abs(x - 7.5) < 1.2 ? 0.14 : 0;
    const wetTip = y >= 13;
    const n = hash2d(x, y, 1060) * 0.14;
    if (wetTip) return [rampIdx(13, 0.72 + n), 1, 0, 3, 0];
    return [rampIdx(4, 0.48 + rib + n), 3, 1, 2, 0];
  });

  // 107: Cave Stalagmite (crisp 16x16 mineral limestone/calcite grain matching world voxel texel scale)
  writeTile(WYTEX_TILES.STALAGMITE, [0.76, 0.34, 0.74, 0.86, 0], (x, y) => {
    const band = (y + ((x >> 1) % 2)) % 4 === 0 ? 0.10 : 0;
    const n = hash2d(x, y, 1070) * 0.22;
    const streak = x % 4 === 1 && hash2d(x, y, 1073) > 0.45 ? 0.12 : 0;
    return [rampIdx(y < 5 ? 4 : 0, 0.36 + band + streak + n), 5, 1, Math.floor((0.4 + n) * 3.6), 0];
  });

  // 108: Mossy Cave Stone (damp cavern stone mottled with cave lichen & mineral moss)
  writeTile(WYTEX_TILES.MOSSY_CAVE_STONE, [0.84, 0.46, 0.82, 0.88, 0], (x, y) => {
    const moss = hash2d(x >> 1, y >> 1, 1082) > 0.54 && y >= 4;
    const n = hash2d(x, y, 1080) * 0.16;
    if (moss) return [rampIdx(8, 0.28 + n), 6, 2, 2, 0];
    return [rampIdx(3, 0.28 + n), 5, 2, 2, 0];
  });

  // 109: Wet Cavern Limestone (mineral karst wall with crisp pixel strata)
  writeTile(WYTEX_TILES.WET_LIMESTONE, [0.64, 0.22, 0.88, 0.86, 0], (x, y) => {
    const streak = x % 4 === 1 && y > 2;
    const n = hash2d(x, y, 1090) * 0.16;
    if (streak) return [rampIdx(13, 0.34 + n), 4, 1, 3, 0];
    return [rampIdx(0, 0.36 + n), 5, 1, 2, 0];
  });

  // 110: Banded Dripstone Pillar (warm travertine calcite banding)
  writeTile(WYTEX_TILES.DRIPSTONE, [0.74, 0.26, 0.78, 0.86, 0], (x, y) => {
    const band = (y + Math.floor(Math.sin(x * 0.6) * 1.4)) % 4 === 0;
    const n = hash2d(x, y, 1100) * 0.14;
    return [rampIdx(band ? 7 : 4, (band ? 0.52 : 0.66) + n), 5, 1, 2, 0];
  });

  // 111: Cave Quartz Crystal (crisp 16x16 faceted quartz texture used on 3D crystal shard meshes)
  writeTile(WYTEX_TILES.CAVE_CRYSTAL, [0.38, 0.12, 0.8, 0.9, WYTEX_FLAG_EMISSIVE], (x, y) => {
    const facet = ((x + y) % 5 === 0) ? 0.16 : ((x * 2 - y + 16) % 7 === 0 ? -0.10 : 0);
    const tipGlow = y < 5 ? 0.14 : 0;
    const n = hash2d(x, y, 1110) * 0.14;
    const v = Math.max(0.45, Math.min(0.98, 0.68 + facet + tipGlow + n));
    const core = v > 0.86;
    return [rampIdx(13, v), 2, 0, core ? 3 : 2, core ? 1 : 0];
  });

  return buffer;
}

/**
 * Decodes a .wytex binary buffer back into structured header, LUT, metadata, and texel channels.
 */
export function decodeWytexBinary(binary: Uint8Array): DecodedWytexArchive {
  if (binary.byteLength < WYTEX_HEADER_BYTES + WYTEX_LUT_BYTES) {
    throw new Error('Invalid .wytex binary: truncated header/LUT');
  }
  const view = new DataView(binary.buffer, binary.byteOffset, binary.byteLength);
  const magic = String.fromCharCode(binary[0], binary[1], binary[2], binary[3]);
  if (magic !== WYTEX_MAGIC) {
    throw new Error(`Invalid .wytex magic "${magic}", expected "${WYTEX_MAGIC}"`);
  }

  const header: WytexHeader = {
    magic,
    version: view.getUint16(4, true),
    flags: view.getUint16(6, true),
    tileResolution: view.getUint16(8, true),
    tileCount: view.getUint16(10, true),
    mipCount: binary[12],
    lutId: binary[13],
  };

  const lut = binary.slice(WYTEX_HEADER_BYTES, WYTEX_HEADER_BYTES + WYTEX_LUT_BYTES);
  const metaStart = WYTEX_HEADER_BYTES + WYTEX_LUT_BYTES;
  const tileMeta: WytexTileMeta[] = [];
  for (let i = 0; i < header.tileCount; i++) {
    const o = metaStart + i * 8;
    tileMeta.push({
      baseRoughness: binary[o] / 255,
      basePorosity: binary[o + 1] / 255,
      hardness: binary[o + 2] / 255,
      normalStrength: binary[o + 3] / 255,
      flags: binary[o + 4],
    });
  }

  const texelCount = header.tileCount * header.tileResolution * header.tileResolution;
  const payloadStart = metaStart + header.tileCount * 8;
  const texelPaletteIndices = new Uint8Array(texelCount);
  const texelPackedChannels = new Uint8Array(texelCount);

  for (let i = 0; i < texelCount; i++) {
    texelPaletteIndices[i] = binary[payloadStart + i * 2];
    texelPackedChannels[i] = binary[payloadStart + i * 2 + 1];
  }

  return {
    header,
    lut,
    tileMeta,
    texelPaletteIndices,
    texelPackedChannels,
    totalBytes: binary.byteLength,
  };
}

/**
 * Evaluates a single texel with real-time dynamic surface overlays (wetness darkening
 * proportional to porosity, crevice snow dusting, fire char, and blood splatter)
 * without duplicating texture assets.
 */
export function evaluateWytexSurface(
  archive: DecodedWytexArchive,
  tileId: number,
  tx: number,
  ty: number,
  env: DynamicSurfaceEnv,
): { r: number; g: number; b: number; a: number; roughness: number; emissive: boolean } {
  const res = archive.header.tileResolution;
  const safeTile = Math.max(0, Math.min(archive.header.tileCount - 1, tileId));
  const idx = safeTile * res * res + (ty % res) * res + (tx % res);
  const pal = archive.texelPaletteIndices[idx];
  const ch = unpackWytexChannel(archive.texelPackedChannels[idx]);
  const meta = archive.tileMeta[safeTile];

  // Alpha opacity from packed channel flag + tile metadata mode
  let a = 255;
  if ((meta.flags & WYTEX_FLAG_CUTOUT) !== 0 && ch.flag === 1) {
    a = 0;
  } else if ((meta.flags & WYTEX_FLAG_GLASS) !== 0 && ch.flag === 1) {
    a = 96;
  }

  let r = archive.lut[pal * 3];
  let g = archive.lut[pal * 3 + 1];
  let b = archive.lut[pal * 3 + 2];
  let roughness = Math.max(0.06, Math.min(0.98, meta.baseRoughness + (ch.roughnessOffset - 0.5) * 0.16));

  // 1. Wetness: darken albedo proportional to porosity & lower roughness for slick sheen
  if (env.wetness > 0.01 && a > 0) {
    const porosity = 0.5 * meta.basePorosity + 0.5 * ch.porosity;
    const darken = 1 - env.wetness * porosity * 0.52;
    r *= darken;
    g *= darken;
    b *= darken;
    roughness = Math.max(0.08, roughness * (1 - env.wetness * 0.68));
  }

  // 2. Fire char: soot & carbon darkening
  if (env.fireChar > 0.01 && a > 0) {
    const c = Math.min(1, env.fireChar);
    r = r * (1 - c * 0.82) + 22 * c;
    g = g * (1 - c * 0.82) + 20 * c;
    b = b * (1 - c * 0.82) + 19 * c;
    roughness = Math.min(0.96, roughness + c * 0.25);
  }

  // 3. Snow dusting: settles into low micro_height crevices first on upward faces
  if (env.snowDust > 0.01 && env.isUpwardFace && a === 255) {
    const creviceBias = 1 - ch.microHeight * 0.55;
    const snowMask = Math.max(0, Math.min(1, env.snowDust * 1.35 * creviceBias));
    r = r * (1 - snowMask) + 224 * snowMask;
    g = g * (1 - snowMask) + 226 * snowMask;
    b = b * (1 - snowMask) + 230 * snowMask;
    roughness = roughness * (1 - snowMask) + 0.78 * snowMask;
  }

  // 4. Blood splatter
  if (env.bloodSplatter > 0.01 && a > 0) {
    const bl = Math.min(1, env.bloodSplatter);
    r = r * (1 - bl) + 92 * bl;
    g = g * (1 - bl) + 18 * bl;
    b = b * (1 - bl) + 16 * bl;
    roughness = Math.max(0.18, roughness * (1 - bl * 0.5));
  }

  return {
    r: clampByte(r),
    g: clampByte(g),
    b: clampByte(b),
    a,
    roughness,
    emissive: ch.flag === 1 && (meta.flags & WYTEX_FLAG_EMISSIVE) !== 0,
  };
}
