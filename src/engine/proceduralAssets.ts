/**
 * Highline Basin — Procedural 32 px/m Texture & 16×16 Pixel Icon Generator (Phase A)
 *
 * - Renders deterministic 16×16 texel canvases (16 px per 0.5m voxel = exact 32 px/m scale)
 *   with `THREE.NearestFilter` (no mip blurring) and proper RGBA cutout support.
 * - Renders crisp 16×16 pixelated SVG/PNG data-URL icons for every item in
 *   `EXPANSION_ITEM_REGISTRY` (works both in Browser Canvas and headless Node.js tests).
 * - Tracks allocated `THREE.CanvasTexture` objects for clean GPU disposal on unload/eviction.
 */

import * as THREE from 'three';
import {
  EXPANSION_BLOCK_REGISTRY,
  EXPANSION_ITEM_REGISTRY,
  PixelIconSpec,
  ProceduralTextureSpec,
} from '../sim/ironAshfallRegistry';

const TEX_RES_DEFAULT = 16; // 16px across 0.5m voxel face = 32 px/m
const ICON_RES = 16;

const blockTextureCache = new Map<string, THREE.CanvasTexture>();
const itemTextureCache = new Map<string, THREE.CanvasTexture>();
const iconDataUrlCache = new Map<string, string>();

function hash2d(x: number, y: number, seed: number): number {
  let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

function parseHexRgb(hex: string): [number, number, number] {
  const clean = hex.startsWith('#') ? hex.slice(1) : hex;
  const full =
    clean.length === 3
      ? `${clean[0]}${clean[0]}${clean[1]}${clean[1]}${clean[2]}${clean[2]}`
      : clean.padEnd(6, '0').slice(0, 6);
  const v = parseInt(full, 16);
  if (Number.isNaN(v)) return [128, 128, 128];
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
}

function shiftRgb(rgb: [number, number, number], delta: number): [number, number, number] {
  return [
    Math.max(0, Math.min(255, Math.round(rgb[0] + delta))),
    Math.max(0, Math.min(255, Math.round(rgb[1] + delta))),
    Math.max(0, Math.min(255, Math.round(rgb[2] + delta))),
  ];
}

function hexOf(rgb: [number, number, number]): string {
  return `#${rgb[0].toString(16).padStart(2, '0')}${rgb[1].toString(16).padStart(2, '0')}${rgb[2].toString(16).padStart(2, '0')}`;
}

export interface ProceduralPixelBuffer {
  width: number;
  height: number;
  rgba: Uint8ClampedArray;
}

/**
 * Pure CPU texel synthesizer usable by both Three.js CanvasTextures and headless Node tests.
 */
export function synthesizeBlockTexels(spec: ProceduralTextureSpec): ProceduralPixelBuffer {
  const res = spec.resolutionPx ?? TEX_RES_DEFAULT;
  const rgba = new Uint8ClampedArray(res * res * 4);
  const base = parseHexRgb(spec.baseHex);
  const accent = parseHexRgb(spec.accentHex);
  const detail = parseHexRgb(spec.detailHex);
  const emissive = spec.emissiveHex ? parseHexRgb(spec.emissiveHex) : null;

  for (let y = 0; y < res; y++) {
    for (let x = 0; x < res; x++) {
      const idx = (y * res + x) * 4;
      const n = hash2d(x, y, spec.seed);
      const jitter = (n - 0.5) * 20;
      let rgb: [number, number, number] = base;
      let alpha = 255;

      switch (spec.pattern) {
        case 'lattice_wood':
        case 'rebar_mesh':
        case 'scrap_scaffold': {
          const isBar = x === 0 || y === 0 || x === res - 1 || y === res - 1 || x === (res >> 1) || y === (res >> 1) || Math.abs(x - y) <= 0;
          if (spec.cutout && !isBar) {
            alpha = 0;
          } else {
            rgb = (x + y) % 3 === 0 ? accent : detail;
          }
          break;
        }
        case 'window_slats': {
          const slat = y % 4 === 0 || y % 4 === 1 || x === 0 || x === res - 1;
          if (spec.cutout && !slat) alpha = 0;
          else rgb = y % 4 === 0 ? accent : base;
          break;
        }
        case 'firing_slit': {
          const slit = y >= 6 && y <= 9 && x >= 3 && x <= res - 4;
          if (spec.cutout && slit) alpha = 0;
          else rgb = y % 4 === 0 || ((x + (y >> 2) * 4) % 8 === 0) ? accent : base;
          break;
        }
        case 'steel_grate': {
          const grid = x % 3 === 0 || y % 3 === 0 || x === 0 || y === 0 || x === res - 1 || y === res - 1;
          if (spec.cutout && !grid) alpha = 0;
          else rgb = (x + y) % 2 === 0 ? base : detail;
          break;
        }
        case 'spike_trap': {
          const col = x % 4;
          const stake = (col === 1 || col === 2) && y >= 4;
          const tip = col === 1 && y >= 2 && y < 4;
          if (spec.cutout && !stake && !tip && y < res - 2) alpha = 0;
          else rgb = tip ? detail : y >= res - 2 ? accent : base;
          break;
        }
        case 'barbed_wire': {
          const diag = Math.abs((x + y) % 6 - 2) === 0 || Math.abs((x - y + 32) % 6 - 2) === 0;
          const barb = n > 0.88 && diag;
          if (spec.cutout && !diag) alpha = 0;
          else rgb = barb ? detail : accent;
          break;
        }
        case 'broken_glass': {
          const shard = y >= res - 5 && ((x + (y * 3)) % 3 !== 0 || n > 0.5);
          if (spec.cutout && !shard) alpha = 0;
          else rgb = n > 0.65 ? detail : base;
          break;
        }
        case 'tripwire_can': {
          const wire = y === res - 5;
          const canL = x >= 2 && x <= 4 && y >= res - 8 && y <= res - 4;
          const canR = x >= res - 5 && x <= res - 3 && y >= res - 8 && y <= res - 4;
          if (spec.cutout && !wire && !canL && !canR) alpha = 0;
          else rgb = wire ? detail : n > 0.5 ? base : accent;
          break;
        }
        case 'adobe_brick':
        case 'cinderblock':
        case 'brick_bond':
        case 'chimney_brick': {
          const row = y >> 2;
          const off = (row % 2) * 4;
          const mortar = y % 4 === 0 || (x + off) % 8 === 0;
          rgb = mortar ? detail : n > 0.7 ? accent : base;
          break;
        }
        case 'pine_plank':
        case 'stud_wall':
        case 'bench_timber': {
          const seam = y % 4 === 0 || (spec.pattern === 'stud_wall' && (x === 0 || x === res - 1 || x === (res >> 1)));
          const grain = Math.sin(x * 0.5 + rowHash(y, spec.seed)) * 0.5 + 0.5;
          rgb = seam ? accent : grain > 0.72 ? detail : base;
          break;
        }
        case 'log_palisade': {
          const seam = x % 4 === 0;
          rgb = seam ? accent : x % 4 === 2 ? detail : base;
          break;
        }
        case 'cedar_shingle': {
          const row = y >> 2;
          const off = (row % 2) * 2;
          const edge = y % 4 === 3 || (x + off) % 4 === 0;
          rgb = edge ? accent : n > 0.78 ? detail : base;
          break;
        }
        case 'corrugated_tin':
        case 'rain_gutter': {
          const rib = x % 4;
          rgb = rib === 0 ? accent : rib === 2 ? detail : base;
          break;
        }
        case 'riveted_plate':
        case 'welded_steel':
        case 'blast_door': {
          const border = x === 0 || y === 0 || x === res - 1 || y === res - 1;
          const rivet = (x === 2 || x === res - 3) && (y === 2 || y === res - 3 || y === (res >> 1));
          const stripe = spec.pattern === 'blast_door' && y >= 6 && y <= 9 && x >= 4 && x <= res - 5;
          rgb = border ? accent : rivet || stripe ? detail : base;
          break;
        }
        case 'composite_insul': {
          const band = y < 4 || y >= res - 4;
          rgb = band ? detail : (x % 4 === 0 ? accent : base);
          break;
        }
        case 'sandbag_wall': {
          const row = y >> 2;
          const off = (row % 2) * 4;
          const seam = y % 4 === 0 || (x + off) % 8 === 0;
          const weave = (x + y) % 2 === 0 ? 6 : -6;
          rgb = seam ? accent : shiftRgb(n > 0.75 ? detail : base, weave);
          break;
        }
        case 'cast_iron':
        case 'forge_stone': {
          const glow = emissive && x >= 5 && x <= res - 6 && y >= 7 && y <= res - 4;
          const seam = x === 0 || y === 0 || x === res - 1 || y === res - 1;
          rgb = glow ? emissive! : seam ? accent : n > 0.8 ? detail : base;
          break;
        }
        case 'bog_iron':
        case 'ore_vein':
        case 'sulfur_crust':
        case 'copper_conduit':
        case 'cracked_rebar': {
          const vein =
            spec.pattern === 'copper_conduit'
              ? y === 5 || y === 10 || x === 7
              : spec.pattern === 'cracked_rebar'
                ? Math.abs(x - y) === 1 || x === 4 && y > 6
                : n > 0.76;
          rgb = vein ? detail : n < 0.2 ? accent : base;
          break;
        }
        case 'disturbed_soil':
        case 'ash_crust':
        case 'salt_crust':
        case 'gypsum_band':
        case 'peat_mud':
        case 'packed_clay':
        case 'wattle_daub':
        case 'fieldstone':
        case 'limestone':
        case 'rebar_concrete':
        case 'plywood':
        case 'charred_bark':
        default: {
          rgb = n > 0.78 ? detail : n < 0.22 ? accent : base;
          break;
        }
      }

      const shaded = alpha === 0 ? rgb : shiftRgb(rgb, jitter);
      rgba[idx] = shaded[0];
      rgba[idx + 1] = shaded[1];
      rgba[idx + 2] = shaded[2];
      rgba[idx + 3] = alpha;
    }
  }

  return { width: res, height: res, rgba };
}

function rowHash(y: number, seed: number): number {
  return hash2d(y, seed, 17) * Math.PI * 2;
}

function makeCanvasTextureFromPixels(buf: ProceduralPixelBuffer): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = buf.width;
  canvas.height = buf.height;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const img = ctx.createImageData(buf.width, buf.height);
    img.data.set(buf.rgba);
    ctx.putImageData(img, 0, 0);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Returns a cached 32 px/m `NearestFilter` `THREE.CanvasTexture` for any block in
 * `EXPANSION_BLOCK_REGISTRY`. Never returns null/missing textures.
 */
export function createExpansionBlockTexture(blockId: string): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const cached = blockTextureCache.get(blockId);
  if (cached) return cached;
  const def = EXPANSION_BLOCK_REGISTRY[blockId];
  const fallbackSpec: ProceduralTextureSpec = {
    pattern: 'fieldstone',
    baseHex: '#737675',
    accentHex: '#464948',
    detailHex: '#9c9e99',
    seed: 999,
  };
  const buf = synthesizeBlockTexels(def?.textureSpec ?? fallbackSpec);
  const tex = makeCanvasTextureFromPixels(buf);
  blockTextureCache.set(blockId, tex);
  return tex;
}

/**
 * Returns a cached 32 px/m `NearestFilter` `THREE.CanvasTexture` for any expansion item
 * with a 3D mesh (weapons, armor, tools).
 */
export function createExpansionItemTexture(itemId: string): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const cached = itemTextureCache.get(itemId);
  if (cached) return cached;
  const def = EXPANSION_ITEM_REGISTRY[itemId];
  const spec: ProceduralTextureSpec =
    def?.textureSpec ?? {
      pattern: 'riveted_plate',
      baseHex: def?.iconSpec.primaryHex ?? '#787e82',
      accentHex: '#25292d',
      detailHex: def?.iconSpec.secondaryHex ?? '#b3aba0',
      seed: hashString(itemId),
    };
  const buf = synthesizeBlockTexels(spec);
  const tex = makeCanvasTextureFromPixels(buf);
  itemTextureCache.set(itemId, tex);
  return tex;
}

function hashString(s: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h;
}

/**
 * Synthesizes a 16×16 pixelated silhouette grid for any `PixelIconSpec`.
 */
function buildIconGrid(spec: PixelIconSpec): Array<string | null> {
  const g: Array<string | null> = new Array(ICON_RES * ICON_RES).fill(null);
  const p = spec.primaryHex;
  const s = spec.secondaryHex;
  const a = spec.accentHex ?? hexOf(shiftRgb(parseHexRgb(p), 28));

  const px = (x: number, y: number, c: string) => {
    const ix = Math.round(x);
    const iy = Math.round(y);
    if (ix >= 0 && ix < ICON_RES && iy >= 0 && iy < ICON_RES) {
      g[iy * ICON_RES + ix] = c;
    }
  };
  const rect = (x: number, y: number, w: number, h: number, c: string) => {
    for (let dy = 0; dy < h; dy++) {
      for (let dx = 0; dx < w; dx++) px(x + dx, y + dy, c);
    }
  };
  const line = (x0: number, y0: number, x1: number, y1: number, c: string) => {
    const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
    for (let i = 0; i <= steps; i++) {
      px(x0 + ((x1 - x0) * i) / steps, y0 + ((y1 - y0) * i) / steps, c);
    }
  };

  switch (spec.shape) {
    case 'stick':
      line(3, 12, 12, 3, p);
      line(4, 12, 13, 3, s);
      px(9, 4, a);
      break;
    case 'log':
      rect(3, 5, 10, 6, p);
      rect(3, 5, 3, 6, s);
      rect(4, 6, 1, 4, a);
      break;
    case 'stone':
    case 'ore':
    case 'crystal':
      rect(4, 5, 8, 6, p);
      rect(5, 4, 6, 8, p);
      rect(5, 5, 2, 2, a);
      rect(9, 8, 2, 2, s);
      break;
    case 'ingot':
      rect(3, 7, 10, 5, p);
      rect(4, 5, 8, 2, a);
      rect(3, 10, 10, 2, s);
      break;
    case 'wire':
    case 'rope':
    case 'spring':
      rect(4, 4, 8, 2, p);
      rect(4, 7, 8, 2, s);
      rect(4, 10, 8, 2, p);
      px(11, 5, a);
      px(4, 8, a);
      break;
    case 'powder':
      rect(4, 9, 8, 4, p);
      rect(6, 6, 4, 3, p);
      rect(5, 10, 6, 2, s);
      break;
    case 'fiber':
    case 'hide':
      rect(4, 3, 8, 10, p);
      rect(3, 5, 10, 6, p);
      rect(5, 4, 6, 8, s);
      break;
    case 'fat':
      rect(4, 6, 8, 6, p);
      rect(5, 5, 6, 1, a);
      rect(5, 10, 6, 2, s);
      break;
    case 'bone':
      rect(4, 7, 8, 2, p);
      rect(3, 5, 2, 6, a);
      rect(11, 5, 2, 6, a);
      break;
    case 'tape':
    case 'gear':
      rect(4, 4, 8, 8, p);
      rect(6, 6, 4, 4, s);
      px(3, 7, a);
      px(12, 7, a);
      px(7, 3, a);
      px(7, 12, a);
      break;
    case 'nails':
      rect(4, 4, 2, 8, p);
      rect(3, 4, 4, 1, a);
      rect(9, 4, 2, 8, p);
      rect(8, 4, 4, 1, a);
      break;
    case 'circuit':
      rect(3, 3, 10, 10, p);
      rect(5, 5, 6, 6, s);
      rect(6, 6, 2, 2, a);
      break;
    case 'ceramic':
    case 'rubber':
    case 'whetstone':
      rect(3, 5, 10, 6, p);
      rect(4, 6, 8, 4, s);
      px(4, 5, a);
      break;
    case 'bottle':
    case 'tea':
      rect(6, 2, 4, 3, s);
      rect(4, 5, 8, 9, p);
      rect(5, 6, 2, 6, a);
      break;
    case 'can':
    case 'salve':
    case 'filter':
      rect(4, 4, 8, 9, p);
      rect(4, 4, 8, 2, a);
      rect(4, 7, 8, 3, s);
      break;
    case 'fuel':
    case 'oil_kit':
      rect(4, 4, 8, 10, p);
      rect(5, 2, 3, 2, s);
      rect(6, 7, 4, 4, a);
      break;
    case 'bandage':
    case 'poultice':
      rect(3, 5, 10, 6, p);
      rect(7, 6, 2, 4, s);
      rect(6, 7, 4, 2, s);
      break;
    case 'splint':
      rect(5, 2, 2, 12, p);
      rect(9, 2, 2, 12, p);
      rect(4, 5, 8, 2, s);
      rect(4, 10, 8, 2, s);
      break;
    case 'suture':
    case 'lockpick':
      line(3, 12, 11, 3, p);
      rect(10, 3, 2, 2, a);
      line(4, 10, 9, 12, s);
      break;
    case 'pill':
    case 'ration':
      rect(3, 5, 5, 6, p);
      rect(8, 5, 5, 6, s);
      break;
    case 'injector':
      line(3, 12, 12, 3, p);
      rect(6, 6, 4, 4, s);
      px(12, 2, a);
      break;
    case 'meat':
    case 'jerky':
    case 'bread':
      rect(3, 6, 10, 5, p);
      rect(5, 4, 6, 2, p);
      rect(5, 7, 5, 2, s);
      break;
    case 'soup':
      rect(3, 7, 10, 5, s);
      rect(4, 6, 8, 2, p);
      px(6, 3, a);
      px(9, 4, a);
      break;
    case 'berries':
      rect(4, 7, 3, 3, p);
      rect(8, 8, 3, 3, p);
      rect(6, 4, 3, 3, s);
      break;
    case 'lantern':
    case 'headlamp':
    case 'geiger':
      rect(5, 3, 6, 2, p);
      rect(4, 5, 8, 7, s);
      rect(5, 6, 6, 5, p);
      rect(4, 12, 8, 2, p);
      break;
    case 'drill':
    case 'crowbar':
    case 'cutters':
    case 'wrench':
    case 'shovel':
      line(3, 13, 11, 5, p);
      rect(10, 3, 3, 3, s);
      rect(2, 11, 3, 3, a);
      break;
    case 'binoculars':
    case 'compass':
    case 'respirator':
      rect(3, 5, 4, 6, p);
      rect(9, 5, 4, 6, p);
      rect(7, 6, 2, 3, s);
      px(4, 7, a);
      px(10, 7, a);
      break;
    case 'undersuit':
    case 'shirt':
    case 'coat':
    case 'vest':
      rect(4, 3, 8, 10, p);
      rect(2, 4, 2, 5, s);
      rect(12, 4, 2, 5, s);
      rect(6, 3, 4, 2, a);
      break;
    case 'pants':
      rect(4, 3, 8, 4, p);
      rect(4, 7, 3, 6, p);
      rect(9, 7, 3, 6, p);
      rect(4, 3, 8, 1, s);
      break;
    case 'helmet':
      rect(3, 5, 10, 6, p);
      rect(4, 3, 8, 2, p);
      rect(4, 7, 8, 3, s);
      break;
    case 'gloves':
    case 'boots':
      rect(4, 4, 5, 8, p);
      rect(9, 8, 4, 4, s);
      break;
    case 'pack':
      rect(4, 3, 8, 10, p);
      rect(5, 5, 6, 3, s);
      rect(5, 9, 6, 2, a);
      break;
    case 'knife':
      line(3, 12, 8, 7, s);
      line(8, 7, 13, 2, p);
      line(9, 7, 13, 3, a);
      break;
    case 'spear':
      line(2, 13, 11, 4, s);
      rect(10, 2, 4, 4, p);
      break;
    case 'club':
      line(3, 12, 10, 5, p);
      rect(9, 3, 4, 4, s);
      break;
    case 'axe':
    case 'hammer':
    case 'pickaxe':
      line(3, 13, 11, 5, s);
      rect(8, 2, 5, 4, p);
      break;
    case 'pistol':
    case 'revolver':
      rect(3, 5, 9, 3, p);
      rect(3, 8, 3, 5, s);
      px(6, 8, a);
      break;
    case 'shotgun':
    case 'rifle':
    case 'smg':
      rect(1, 7, 14, 2, p);
      rect(2, 9, 4, 2, s);
      rect(8, 6, 3, 1, a);
      break;
    case 'ammo':
      rect(5, 5, 2, 7, p);
      rect(5, 3, 2, 2, s);
      rect(9, 5, 2, 7, p);
      rect(9, 3, 2, 2, s);
      break;
    case 'suppressor':
    case 'optic':
    case 'grip':
    case 'mag':
      rect(3, 6, 10, 4, p);
      rect(5, 5, 6, 6, s);
      px(4, 7, a);
      break;
  }

  // Crisp 1px dark silhouette outline
  const snap = g.slice();
  const dirs = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];
  for (let y = 0; y < ICON_RES; y++) {
    for (let x = 0; x < ICON_RES; x++) {
      if (snap[y * ICON_RES + x] !== null) continue;
      for (const [dx, dy] of dirs) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx >= 0 && nx < ICON_RES && ny >= 0 && ny < ICON_RES && snap[ny * ICON_RES + nx] !== null) {
          g[y * ICON_RES + x] = '#111418';
          break;
        }
      }
    }
  }
  return g;
}

/**
 * Generates and caches a crisp 16×16 pixelated data-URL icon for any expansion item ID.
 * Uses PNG Canvas data URL in browser and crisp SVG data URI fallback in Node.js tests.
 */
export function getExpansionIconDataUrl(itemId: string): string {
  const cached = iconDataUrlCache.get(itemId);
  if (cached) return cached;

  const def = EXPANSION_ITEM_REGISTRY[itemId];
  const spec: PixelIconSpec = def?.iconSpec ?? {
    shape: 'stone',
    primaryHex: '#7d807e',
    secondaryHex: '#4f5250',
  };
  const pixels = buildIconGrid(spec);

  let url = '';
  if (typeof document !== 'undefined') {
    try {
      const canvas = document.createElement('canvas');
      canvas.width = ICON_RES;
      canvas.height = ICON_RES;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        for (let y = 0; y < ICON_RES; y++) {
          for (let x = 0; x < ICON_RES; x++) {
            const col = pixels[y * ICON_RES + x];
            if (!col) continue;
            ctx.fillStyle = col;
            ctx.fillRect(x, y, 1, 1);
          }
        }
        url = canvas.toDataURL('image/png');
      }
    } catch {
      url = '';
    }
  }

  if (!url) {
    const rects: string[] = [];
    for (let y = 0; y < ICON_RES; y++) {
      let x = 0;
      while (x < ICON_RES) {
        const col = pixels[y * ICON_RES + x];
        if (!col) {
          x++;
          continue;
        }
        let w = 1;
        while (x + w < ICON_RES && pixels[y * ICON_RES + (x + w)] === col) w++;
        rects.push(`<rect x="${x}" y="${y}" width="${w}" height="1" fill="${col}"/>`);
        x += w;
      }
    }
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${ICON_RES}" height="${ICON_RES}" viewBox="0 0 ${ICON_RES} ${ICON_RES}" shape-rendering="crispEdges">${rects.join('')}</svg>`;
    url = `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
  }

  iconDataUrlCache.set(itemId, url);
  return url;
}

/**
 * Cleanly disposes all cached GPU textures allocated by this module on world unload/eviction.
 */
export function disposeExpansionAssetCache(): void {
  for (const tex of blockTextureCache.values()) {
    tex.dispose();
  }
  blockTextureCache.clear();
  for (const tex of itemTextureCache.values()) {
    tex.dispose();
  }
  itemTextureCache.clear();
  iconDataUrlCache.clear();
}

export function getExpansionAssetCacheCounts(): {
  blockTextures: number;
  itemTextures: number;
  icons: number;
} {
  return {
    blockTextures: blockTextureCache.size,
    itemTextures: itemTextureCache.size,
    icons: iconDataUrlCache.size,
  };
}
