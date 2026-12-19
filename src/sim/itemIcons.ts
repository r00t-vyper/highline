/**
 * Crisp 32×32 Pixel-Art Raster Item Icon Generator & Cache
 *
 * Generates distinct, dark-outlined 32×32 PNG sprites (via HTMLCanvasElement in browser,
 * with crisp SVG data-URI fallback when running headless in Node.js tests) for every firearm,
 * melee tool, hand slot, ammo box, medical item, food, material, equipable, and quest item.
 */

export type ItemIconKey =
  | 'empty_hand'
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
  | 'wpn_ranch_3006_bolt'
  | 'wpn_300blk_suppressed'
  | 'wpn_12ga_pump'
  | 'wpn_3030_lever'
  | 'wpn_357_revolver'
  | 'wpn_ar15_556'
  | 'wpn_9mm_pistol'
  | 'wpn_mp5_smg'
  | 'wpn_dbl_12ga'
  | 'wpn_22lr_trail'
  | 'wpn_trench_1897'
  | 'wpn_akm_762'
  | 'wpn_hunting_bow'
  | 'ammo_rifle3006'
  | 'ammo_carbine300blk'
  | 'ammo_shotgun12ga'
  | 'ammo_pistol9mm'
  | 'ammo_rimfire22'
  | 'ammo_arrows'
  | 'med_bandage'
  | 'med_splint'
  | 'med_ki_tablet'
  | 'med_painkillers'
  | 'med_cbd_oil'
  | 'med_rolled_joint'
  | 'food_psilocybin'
  | 'food_ration'
  | 'food_huckleberries'
  | 'food_cooked_meat'
  | 'food_water_bottle'
  | 'eq_watch'
  | 'eq_pack_day'
  | 'eq_pack_hemp'
  | 'eq_pack_tactical'
  | 'eq_pack_alpine'
  | 'eq_armor_flannel'
  | 'eq_armor_duster'
  | 'eq_armor_kevlar'
  | 'eq_armor_plate'
  | 'eq_armor_hazmat'
  | 'eq_light_flashlight'
  | 'eq_light_torch'
  | 'eq_light_glow_green'
  | 'eq_light_glow_amber'
  | 'mat_wood'
  | 'mat_lumber'
  | 'mat_stone'
  | 'mat_iron'
  | 'mat_coal'
  | 'mat_lead'
  | 'mat_brass'
  | 'mat_cloth'
  | 'mat_hemp'
  | 'mat_herb'
  | 'mat_hide'
  | 'mat_feathers'
  | 'mat_glass'
  | 'quest_case'
  | 'generic_crate';

export interface ItemIconTarget {
  kind?: string;
  code?: string;
  category?: string;
  weaponCode?: string;
  meleeId?: string;
  ammoKey?: string;
  equipKind?: string;
  equipValue?: string;
  effectKind?: string;
  resourceKey?: string;
  id?: string;
}

const SIZE = 32;
const iconUrlCache = new Map<string, string>();

class PixelGrid {
  readonly buf = new Uint32Array(SIZE * SIZE); // 0xAABBGGRR or 0 for empty; stored as #RRGGBB string map or int
  readonly colors: Array<string | null> = new Array(SIZE * SIZE).fill(null);

  px(x: number, y: number, color: string): void {
    const ix = Math.round(x);
    const iy = Math.round(y);
    if (ix < 0 || ix >= SIZE || iy < 0 || iy >= SIZE) return;
    this.colors[iy * SIZE + ix] = color;
  }

  rect(x: number, y: number, w: number, h: number, color: string): void {
    const x0 = Math.round(x);
    const y0 = Math.round(y);
    const rw = Math.round(w);
    const rh = Math.round(h);
    for (let dy = 0; dy < rh; dy++) {
      for (let dx = 0; dx < rw; dx++) {
        this.px(x0 + dx, y0 + dy, color);
      }
    }
  }

  line(x0: number, y0: number, x1: number, y1: number, color: string, thickness = 1): void {
    const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1) * 2;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const cx = x0 + (x1 - x0) * t;
      const cy = y0 + (y1 - y0) * t;
      if (thickness <= 1) {
        this.px(cx, cy, color);
      } else {
        this.rect(cx - (thickness - 1) * 0.5, cy - (thickness - 1) * 0.5, thickness, thickness, color);
      }
    }
  }

  circle(cx: number, cy: number, r: number, color: string): void {
    const r2 = r * r;
    for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++) {
      for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++) {
        const dx = x - cx;
        const dy = y - cy;
        if (dx * dx + dy * dy <= r2) this.px(x, y, color);
      }
    }
  }

  /** Adds a crisp 1px dark silhouette outline around all filled pixels. */
  applyOutline(outlineColor = '#111418'): void {
    const snapshot = this.colors.slice();
    const dirs = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ];
    for (let y = 0; y < SIZE; y++) {
      for (let x = 0; x < SIZE; x++) {
        if (snapshot[y * SIZE + x] !== null) continue;
        for (const [dx, dy] of dirs) {
          const nx = x + dx;
          const ny = y + dy;
          if (nx >= 0 && nx < SIZE && ny >= 0 && ny < SIZE && snapshot[ny * SIZE + nx] !== null) {
            this.colors[y * SIZE + x] = outlineColor;
            break;
          }
        }
      }
    }
  }

  toDataUrl(): string {
    if (typeof document !== 'undefined') {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = SIZE;
        canvas.height = SIZE;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          for (let y = 0; y < SIZE; y++) {
            for (let x = 0; x < SIZE; x++) {
              const col = this.colors[y * SIZE + x];
              if (!col) continue;
              ctx.fillStyle = col;
              ctx.fillRect(x, y, 1, 1);
            }
          }
          return canvas.toDataURL('image/png');
        }
      } catch {
        // fallback to SVG below
      }
    }
    const rects: string[] = [];
    for (let y = 0; y < SIZE; y++) {
      let x = 0;
      while (x < SIZE) {
        const col = this.colors[y * SIZE + x];
        if (!col) {
          x++;
          continue;
        }
        let w = 1;
        while (x + w < SIZE && this.colors[y * SIZE + x + w] === col) w++;
        rects.push(`<rect x="${x}" y="${y}" width="${w}" height="1" fill="${col}"/>`);
        x += w;
      }
    }
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${SIZE} ${SIZE}" shape-rendering="crispEdges">${rects.join('')}</svg>`;
    return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
  }
}

function drawSpritePixels(key: ItemIconKey): PixelGrid {
  const g = new PixelGrid();

  switch (key) {
    case 'empty_hand': {
      g.rect(11, 21, 9, 6, '#3f4a56'); // sleeve cuff
      g.rect(12, 22, 7, 1, '#586675');
      g.rect(10, 13, 10, 9, '#d6a47c'); // palm
      g.rect(12, 14, 6, 6, '#e5b790');
      g.rect(7, 14, 3, 5, '#cc9870'); // thumb
      g.rect(7, 14, 2, 2, '#e5b790');
      g.rect(10, 7, 2, 7, '#e5b790'); // fingers
      g.rect(13, 5, 2, 9, '#ebbf99');
      g.rect(16, 6, 2, 8, '#e5b790');
      g.rect(19, 9, 2, 6, '#d6a47c');
      break;
    }

    case 'mat_glass': {
      g.rect(7, 7, 18, 18, '#88a8b8');
      g.rect(8, 8, 16, 16, '#b8d8e6');
      g.line(9, 19, 19, 9, '#eef8ff', 2);
      g.line(13, 21, 21, 13, '#d6eef8', 1);
      g.rect(7, 7, 18, 2, '#5c7280');
      g.rect(7, 23, 18, 2, '#5c7280');
      break;
    }

    case 'crowbar': {
      g.line(7, 25, 22, 10, '#a83c32', 3); // shaft
      g.line(7, 25, 21, 11, '#cb5246', 1); // highlight
      g.line(21, 10, 24, 6, '#9098a2', 3); // curved claw
      g.line(24, 6, 20, 5, '#c8d1da', 2);
      g.line(5, 27, 8, 24, '#b8c2cc', 2); // chisel end
      break;
    }

    case 'hatchet': {
      g.line(8, 25, 21, 11, '#7a5233', 2); // hickory handle
      g.line(9, 24, 20, 12, '#9c6c46', 1);
      g.rect(17, 7, 7, 7, '#58626b'); // head
      g.rect(22, 8, 3, 7, '#8e9aa6');
      g.line(25, 8, 25, 15, '#dce4ec', 1); // honed edge
      break;
    }

    case 'fire_axe': {
      g.line(6, 27, 22, 10, '#b33d32', 2); // long red handle
      g.line(7, 26, 12, 21, '#2f353b', 2); // grip wrap
      g.rect(16, 6, 8, 7, '#b53a2e'); // painted head poll
      g.rect(21, 7, 5, 8, '#95a1ad'); // blade
      g.line(26, 7, 26, 15, '#e2e9f0', 1); // edge
      g.line(16, 7, 13, 5, '#b8c2cc', 2); // rear spike
      break;
    }

    case 'spiked_bat': {
      g.line(6, 26, 24, 8, '#8a623c', 2);
      g.line(15, 17, 25, 7, '#a87b4e', 3);
      g.line(16, 16, 24, 8, '#c29666', 1);
      g.px(19, 10, '#dce4ed');
      g.px(23, 13, '#dce4ed');
      g.px(22, 6, '#dce4ed');
      g.px(26, 10, '#dce4ed');
      break;
    }

    case 'machete': {
      g.line(6, 25, 10, 21, '#4f3827', 3); // walnut handle
      g.px(7, 24, '#c4a468'); // brass rivet
      g.line(10, 21, 25, 6, '#76828d', 3); // blade
      g.line(11, 22, 26, 8, '#c8d2dc', 2); // bright cutting edge
      g.rect(22, 6, 4, 3, '#a9b5c2');
      break;
    }

    case 'pickaxe': {
      g.line(7, 25, 22, 10, '#7c5534', 2);
      g.rect(19, 8, 4, 4, '#5a636b'); // eye socket
      g.line(13, 7, 21, 9, '#6e7984', 2); // left arm
      g.line(21, 9, 25, 17, '#6e7984', 2); // right arm
      g.px(12, 7, '#dce4ec');
      g.px(25, 18, '#dce4ec');
      break;
    }

    case 'shovel': {
      g.rect(6, 23, 4, 4, '#6e492c'); // D grip
      g.line(9, 23, 19, 13, '#8c613e', 2);
      g.line(18, 12, 26, 6, '#6f7982', 4); // spade blade
      g.line(22, 10, 27, 5, '#b6c1cc', 2);
      break;
    }

    case 'handsaw': {
      g.rect(5, 14, 6, 7, '#754b2c'); // wood grip
      g.rect(7, 16, 2, 3, '#1e2429'); // finger cutout
      g.rect(11, 13, 16, 5, '#9eaab5'); // saw steel plate
      g.line(11, 13, 27, 14, '#ced8e2', 1);
      for (let x = 12; x <= 26; x += 2) {
        g.px(x, 18, '#d4dde6'); // serrated teeth
      }
      break;
    }

    case 'stone_knife': {
      g.line(6, 25, 12, 19, '#7a5735', 3); // lashed stick handle
      g.line(11, 20, 14, 17, '#a89c6a', 2); // fiber lashing
      g.line(13, 18, 24, 7, '#6f7470', 3); // knapped flint blade
      g.line(14, 19, 25, 9, '#b5bab2', 1); // sharp edge
      break;
    }

    case 'stone_hatchet': {
      g.line(7, 25, 21, 11, '#7a5634', 2);
      g.rect(18, 7, 7, 6, '#767a75'); // river stone head
      g.line(23, 8, 24, 13, '#aeb4ad', 1); // chipped cutting edge
      g.line(17, 13, 21, 9, '#9f9462', 2); // plant fiber binding
      break;
    }

    case 'stone_pickaxe': {
      g.line(7, 25, 21, 11, '#7a5634', 2);
      g.line(13, 7, 21, 9, '#767973', 3); // stone head left
      g.line(21, 9, 25, 17, '#767973', 3); // stone head right
      g.px(12, 7, '#c2c6be');
      g.px(25, 18, '#c2c6be');
      g.line(18, 12, 22, 8, '#a39765', 2); // fiber lashing
      break;
    }

    case 'wooden_spear': {
      g.line(5, 26, 24, 7, '#8f6439', 2); // long sharpened shaft
      g.line(22, 9, 27, 4, '#c29c6a', 2); // fire-hardened tip
      g.px(27, 4, '#e0c7a0');
      g.line(20, 11, 22, 9, '#a39765', 1); // sinew wrap
      break;
    }

    // --- FIREARMS ---
    case 'wpn_ranch_3006_bolt':
    case 'wpn_22lr_trail': {
      const hasScope = key === 'wpn_ranch_3006_bolt';
      const stockCol = key === 'wpn_22lr_trail' ? '#7b5030' : '#8b5732';
      g.line(4, 21, 14, 15, stockCol, 3); // buttstock & forend
      g.rect(12, 14, 9, 3, stockCol);
      g.rect(13, 13, 15, 2, '#414a52'); // long barrel
      g.rect(14, 12, 6, 2, '#5a6670'); // receiver
      g.px(16, 15, '#c4ccd4'); // bolt handle
      if (hasScope) {
        g.rect(13, 9, 9, 2, '#2a3036'); // 4x hunting scope
        g.px(12, 9, '#5e88a3'); // glass lens
        g.px(22, 9, '#5e88a3');
      }
      break;
    }

    case 'wpn_3030_lever': {
      g.line(4, 21, 13, 15, '#7e4827', 3); // walnut stock
      g.rect(12, 14, 6, 3, '#b88f4c'); // brass/blued receiver
      g.rect(17, 13, 11, 2, '#3d464f'); // octagon barrel
      g.rect(17, 15, 9, 1, '#58646e'); // mag tube
      g.rect(11, 17, 4, 2, '#626f7a'); // lever loop
      break;
    }

    case 'wpn_300blk_suppressed':
    case 'wpn_ar15_556': {
      const sup = key === 'wpn_300blk_suppressed';
      g.rect(4, 14, 6, 4, '#2d333a'); // collapsible stock
      g.rect(10, 13, 9, 3, '#465059'); // upper/lower receiver
      g.rect(12, 16, 3, 5, '#353d45'); // pistol grip
      g.line(15, 16, 17, 22, '#282f36', 3); // 30rd curved magazine
      g.rect(18, 13, 6, 3, '#3b434b'); // handguard
      g.rect(24, 13, sup ? 5 : 4, sup ? 3 : 2, sup ? '#23282e' : '#57636e'); // barrel / suppressor can
      g.rect(13, 11, 4, 2, '#5c6670'); // optic/sight
      break;
    }

    case 'wpn_akm_762': {
      g.line(4, 19, 11, 14, '#8b4e27', 3); // wood buttstock
      g.rect(11, 13, 8, 3, '#454e57'); // stamped receiver
      g.rect(11, 16, 2, 4, '#6e3d20'); // grip
      g.line(15, 16, 19, 23, '#b86336', 3); // iconic curved bakelite mag
      g.rect(19, 13, 5, 3, '#9c5a30'); // wood handguard
      g.rect(24, 13, 5, 2, '#3d464e'); // barrel
      break;
    }

    case 'wpn_12ga_pump':
    case 'wpn_trench_1897':
    case 'wpn_dbl_12ga': {
      const stockCol = key === 'wpn_trench_1897' ? '#7a4b2a' : key === 'wpn_dbl_12ga' ? '#6c4023' : '#2f353b';
      const pumpCol = key === 'wpn_12ga_pump' ? '#2c3238' : '#85532f';
      g.line(4, 21, 13, 15, stockCol, 3);
      g.rect(12, 13, 6, 3, '#4f5963');
      g.rect(17, 13, 12, 2, '#3e4750'); // barrel
      if (key !== 'wpn_dbl_12ga') {
        g.rect(18, 15, 8, 2, pumpCol); // pump forend
      } else {
        g.rect(17, 15, 11, 1, '#58646e'); // twin barrel
      }
      if (key === 'wpn_trench_1897') {
        g.rect(18, 12, 6, 1, '#8c99a6'); // perforated heatshield
      }
      break;
    }

    case 'wpn_mp5_smg': {
      g.rect(5, 14, 5, 2, '#363e47'); // sliding stock
      g.rect(10, 13, 10, 3, '#2b3238'); // receiver
      g.rect(11, 16, 3, 5, '#252b30'); // grip
      g.line(15, 16, 17, 23, '#3b444d', 2); // curved MP5 mag
      g.rect(20, 14, 5, 2, '#22282e'); // forearm
      g.rect(25, 13, 3, 2, '#4f5963'); // muzzle
      break;
    }

    case 'wpn_357_revolver': {
      g.line(7, 22, 11, 15, '#7c4b2b', 3); // walnut grip
      g.rect(11, 12, 6, 4, '#8d98a4'); // cylinder frame
      g.rect(12, 13, 4, 2, '#b6c1cc'); // fluted cylinder highlight
      g.rect(17, 12, 9, 2, '#7d8894'); // ribbed barrel
      g.px(10, 11, '#a2adb8'); // hammer spur
      g.px(13, 17, '#646e78'); // trigger guard
      break;
    }

    case 'wpn_9mm_pistol': {
      g.line(8, 22, 12, 15, '#2c3238', 3); // angled grip
      g.rect(10, 11, 13, 3, '#46505a'); // steel slide
      g.rect(11, 11, 11, 1, '#798591'); // top bevel
      g.rect(11, 14, 9, 2, '#2e353c'); // polymer frame
      g.px(14, 17, '#5a6570'); // trigger guard
      break;
    }

    case 'wpn_hunting_bow': {
      g.line(10, 5, 16, 12, '#698556', 2); // upper limb
      g.rect(15, 12, 3, 8, '#4f3a29'); // riser grip
      g.line(16, 20, 10, 27, '#698556', 2); // lower limb
      g.line(10, 6, 10, 26, '#d9d4c7', 1); // bowstring
      g.line(9, 16, 25, 16, '#b58d5a', 1); // arrow shaft
      g.px(25, 15, '#ced8e2'); // broadhead
      g.px(26, 16, '#ced8e2');
      g.px(25, 17, '#ced8e2');
      g.px(10, 15, '#c94c42'); // fletching
      g.px(10, 17, '#c94c42');
      break;
    }

    // --- AMMO ---
    case 'ammo_rifle3006':
    case 'ammo_carbine300blk':
    case 'ammo_pistol9mm':
    case 'ammo_rimfire22': {
      const boxCol =
        key === 'ammo_rifle3006'
          ? '#4b5c42'
          : key === 'ammo_carbine300blk'
            ? '#525b49'
            : key === 'ammo_pistol9mm'
              ? '#8f6b43'
              : '#9c7c3e';
      g.rect(6, 14, 20, 12, boxCol);
      g.rect(7, 17, 18, 4, '#d9c79c'); // cardboard stripe
      for (const bx of [9, 15, 21]) {
        g.rect(bx, 8, 2, 6, '#d1a44a'); // brass casings
        g.rect(bx, 6, 2, 2, key === 'ammo_carbine300blk' ? '#6ea858' : '#b86842'); // bullet tip
      }
      break;
    }

    case 'ammo_shotgun12ga': {
      for (const sx of [9, 17]) {
        g.rect(sx, 8, 6, 12, '#b83c32'); // red plastic hull
        g.rect(sx + 1, 9, 2, 10, '#db5448'); // rib highlight
        g.rect(sx, 20, 6, 4, '#d4aa4c'); // brass base
      }
      break;
    }

    case 'ammo_arrows': {
      for (let i = 0; i < 3; i++) {
        const ox = i * 4;
        g.line(7 + ox, 24, 20 + ox, 8, '#a67b4d', 1);
        g.px(21 + ox, 7, '#cfd8e3'); // broadhead
        g.px(7 + ox, 25, '#649e56'); // fletching
      }
      break;
    }

    // --- MEDICAL & CONSUMABLES ---
    case 'med_bandage': {
      g.rect(6, 10, 20, 13, '#e8e2d6');
      g.rect(8, 12, 16, 9, '#f6f2ea');
      g.rect(14, 12, 4, 9, '#cf443a'); // red cross vertical
      g.rect(11, 15, 10, 3, '#cf443a'); // red cross horizontal
      break;
    }

    case 'med_splint': {
      g.rect(7, 8, 18, 16, '#d97e38');
      g.rect(9, 10, 14, 12, '#e8964f');
      g.rect(6, 13, 20, 3, '#333b44'); // velcro strap
      g.rect(14, 13, 4, 3, '#a8b5c2'); // buckle
      break;
    }

    case 'med_ki_tablet': {
      g.rect(7, 8, 18, 16, '#c8d1d8'); // foil card
      g.rect(9, 10, 14, 12, '#dfe6ec');
      for (const py of [12, 17]) {
        for (const px of [11, 15, 19]) {
          g.rect(px, py, 2, 2, '#73b35c'); // tablets
        }
      }
      break;
    }

    case 'med_painkillers': {
      g.rect(11, 6, 10, 4, '#eee8dc'); // white cap
      g.rect(10, 10, 12, 15, '#c9762c'); // amber bottle
      g.rect(11, 13, 10, 8, '#f0eadf'); // label
      g.rect(15, 14, 2, 6, '#c94c42');
      g.rect(13, 16, 6, 2, '#c94c42');
      break;
    }

    case 'med_cbd_oil': {
      g.rect(14, 5, 4, 4, '#24292e'); // dropper bulb
      g.rect(13, 9, 6, 2, '#b8c2cc'); // collar
      g.rect(10, 11, 12, 15, '#2b6b3f'); // green glass bottle
      g.rect(12, 14, 8, 9, '#d6a442'); // golden oil label
      g.px(13, 15, '#f2cf72');
      break;
    }

    case 'med_rolled_joint': {
      g.line(7, 23, 23, 9, '#ede6d8', 3); // rolled cone
      g.rect(22, 8, 3, 2, '#629c52'); // green tip / ember
      g.px(25, 7, '#eb6838');
      break;
    }

    case 'food_psilocybin': {
      g.rect(14, 15, 4, 10, '#dfd6c8'); // stem
      g.circle(16, 12, 6, '#7b54a8'); // cap
      g.rect(12, 9, 8, 4, '#9a6ecc');
      g.px(13, 10, '#e3c888'); // speckles
      g.px(18, 11, '#e3c888');
      g.px(16, 8, '#e3c888');
      break;
    }

    case 'food_ration': {
      g.rect(9, 8, 14, 16, '#929ba3'); // tin can
      g.rect(10, 11, 12, 10, '#b56e3c'); // ranch stew label
      g.rect(11, 13, 10, 3, '#e6d6b5');
      g.rect(10, 7, 12, 2, '#cfd8e2'); // lid rim
      break;
    }

    case 'food_huckleberries': {
      g.rect(13, 8, 6, 3, '#588c4a'); // leaves
      g.circle(12, 16, 4, '#4c4088');
      g.circle(19, 17, 4, '#5a4b9e');
      g.circle(16, 21, 4, '#3e3375');
      g.px(11, 15, '#9588db'); // berry highlights
      g.px(18, 16, '#9588db');
      g.px(15, 20, '#8475c9');
      break;
    }

    case 'food_cooked_meat': {
      g.circle(14, 16, 6, '#8c4430');
      g.circle(19, 15, 5, '#9e4f38');
      g.rect(10, 13, 11, 5, '#ad5b42');
      g.line(11, 13, 15, 17, '#3d1c14', 1); // grill char marks
      g.line(16, 12, 20, 16, '#3d1c14', 1);
      g.rect(19, 16, 3, 2, '#ede0cc'); // bone/marbling
      break;
    }

    case 'food_water_bottle': {
      g.rect(13, 5, 6, 3, '#4e5962'); // cap
      g.rect(9, 8, 14, 17, '#427ba3'); // canteen body
      g.rect(11, 10, 4, 12, '#6ba8d1'); // reflection
      g.rect(9, 16, 14, 4, '#586e4c'); // canvas pouch sleeve
      break;
    }

    // --- EQUIPABLES ---
    case 'eq_watch': {
      g.rect(13, 4, 6, 7, '#4b5944'); // strap top
      g.rect(13, 21, 6, 7, '#4b5944'); // strap bottom
      g.rect(10, 10, 12, 12, '#8b96a1'); // bezel
      g.rect(12, 12, 8, 8, '#1b2229'); // dial
      g.line(16, 16, 16, 13, '#e3b55c', 1); // minute hand
      g.line(16, 16, 19, 16, '#e3b55c', 1); // hour hand
      break;
    }

    case 'eq_pack_day':
    case 'eq_pack_hemp':
    case 'eq_pack_tactical':
    case 'eq_pack_alpine': {
      const body =
        key === 'eq_pack_day'
          ? '#9e7d54'
          : key === 'eq_pack_hemp'
            ? '#7c8f5e'
            : key === 'eq_pack_tactical'
              ? '#4c5c44'
              : '#3b6d7c';
      const trim =
        key === 'eq_pack_alpine' ? '#d98842' : '#c9a659';
      g.rect(12, 5, 8, 3, body); // handle
      g.rect(8, 8, 16, 18, body); // main pack
      g.rect(9, 8, 14, 7, trim); // top flap / trim
      g.rect(10, 17, 12, 7, body); // front pocket
      g.rect(11, 14, 2, 3, '#d9b562'); // brass buckles
      g.rect(19, 14, 2, 3, '#d9b562');
      break;
    }

    case 'eq_armor_flannel':
    case 'eq_armor_duster':
    case 'eq_armor_kevlar':
    case 'eq_armor_plate':
    case 'eq_armor_hazmat': {
      const base =
        key === 'eq_armor_flannel'
          ? '#9c3e36'
          : key === 'eq_armor_duster'
            ? '#6e492e'
            : key === 'eq_armor_kevlar'
              ? '#36465c'
              : key === 'eq_armor_plate'
                ? '#4c5e44'
                : '#cf9e32';
      g.rect(9, 7, 14, 18, base);
      if (key === 'eq_armor_flannel' || key === 'eq_armor_duster' || key === 'eq_armor_hazmat') {
        g.rect(5, 8, 5, 11, base); // sleeves
        g.rect(22, 8, 5, 11, base);
      }
      g.rect(13, 6, 6, 3, '#111418'); // collar cutout
      if (key === 'eq_armor_plate' || key === 'eq_armor_kevlar') {
        g.rect(11, 11, 10, 9, '#2c343c'); // chest plate / MOLLE
        g.rect(12, 13, 8, 2, '#5a6670');
      } else if (key === 'eq_armor_hazmat') {
        g.rect(12, 7, 8, 5, '#5da6bf'); // face visor
      }
      break;
    }

    case 'eq_light_flashlight': {
      g.line(7, 23, 19, 11, '#2b3238', 4);
      g.line(18, 12, 23, 7, '#4f5a64', 5); // head bezel
      g.rect(21, 6, 4, 4, '#ffe688'); // lens glow
      break;
    }

    case 'eq_light_torch': {
      g.line(8, 25, 18, 15, '#7a5230', 3); // wooden shaft
      g.rect(16, 12, 4, 4, '#9c8b75'); // oil cloth wrap
      g.circle(21, 10, 4, '#ff7b2e'); // outer flame
      g.circle(21, 9, 2, '#ffe066'); // inner flame
      break;
    }

    case 'eq_light_glow_green':
    case 'eq_light_glow_amber': {
      const glow = key === 'eq_light_glow_green' ? '#66ff88' : '#ffbf4a';
      g.rect(13, 5, 6, 3, '#22282e'); // lanyard cap
      g.rect(13, 8, 6, 17, glow); // glowing chem tube
      g.rect(14, 10, 2, 13, '#ffffff'); // bright highlight
      break;
    }

    // --- MATERIALS & QUEST ---
    case 'mat_wood': {
      g.rect(7, 10, 18, 12, '#69472c');
      g.rect(8, 11, 16, 3, '#8c613e');
      g.circle(22, 16, 4, '#d4af7a'); // cut ring end
      g.px(22, 16, '#8a5d36');
      break;
    }

    case 'mat_lumber': {
      g.rect(6, 10, 20, 5, '#c4965a');
      g.rect(6, 16, 20, 5, '#b0824a');
      g.rect(8, 11, 16, 2, '#dba86e');
      break;
    }

    case 'mat_stone': {
      g.circle(16, 16, 7, '#767f88');
      g.rect(11, 11, 8, 5, '#99a3ad');
      g.rect(15, 17, 6, 4, '#5a626b');
      break;
    }

    case 'mat_iron':
    case 'mat_lead':
    case 'mat_brass': {
      const bar =
        key === 'mat_brass' ? '#c99e42' : key === 'mat_lead' ? '#586475' : '#9aa6b2';
      const hi =
        key === 'mat_brass' ? '#f0cb75' : key === 'mat_lead' ? '#7b8aa1' : '#d2dce6';
      g.rect(7, 12, 18, 9, bar);
      g.rect(9, 10, 14, 4, hi);
      break;
    }

    case 'mat_coal': {
      g.circle(14, 17, 5, '#25292e');
      g.circle(19, 15, 4, '#2e343b');
      g.px(13, 14, '#56606b');
      g.px(19, 13, '#56606b');
      break;
    }

    case 'mat_cloth':
    case 'mat_hide': {
      const col = key === 'mat_cloth' ? '#cfc4af' : '#9e6c44';
      const hi = key === 'mat_cloth' ? '#ebe3d3' : '#bd8456';
      g.rect(8, 9, 16, 14, col);
      g.rect(10, 11, 12, 5, hi);
      break;
    }

    case 'mat_hemp':
    case 'mat_herb': {
      g.line(16, 25, 16, 9, '#4c7a3e', 2);
      g.line(16, 18, 9, 12, key === 'mat_hemp' ? '#5c9c48' : '#73a656', 2);
      g.line(16, 18, 23, 12, key === 'mat_hemp' ? '#5c9c48' : '#73a656', 2);
      if (key === 'mat_herb') {
        g.rect(13, 7, 6, 3, '#f0e27d'); // yarrow blossom
      }
      break;
    }

    case 'mat_feathers': {
      g.line(8, 24, 24, 8, '#ebe6da', 2);
      g.line(13, 18, 22, 9, '#b5ac9e', 4);
      g.line(14, 17, 23, 8, '#f4efe6', 2);
      break;
    }

    case 'quest_case': {
      g.rect(12, 6, 8, 3, '#525b63'); // carry handle
      g.rect(6, 9, 20, 16, '#c76432'); // field hard case
      g.rect(8, 11, 16, 12, '#db7a44');
      g.rect(14, 13, 4, 8, '#f5efe6'); // medical cross
      g.rect(12, 15, 8, 4, '#f5efe6');
      break;
    }

    default: {
      g.rect(8, 8, 16, 16, '#7b684f');
      g.rect(10, 10, 12, 12, '#998262');
      g.line(8, 8, 23, 23, '#594a36', 1);
      break;
    }
  }

  g.applyOutline('#111418');
  return g;
}

export function resolveItemIconKey(target: ItemIconTarget | string): ItemIconKey {
  if (typeof target === 'string') {
    const valid = target as ItemIconKey;
    return valid;
  }

  if (target.kind === 'empty_hand' || target.meleeId === 'empty_hand' || target.id === 'slot_empty_hand') {
    return 'empty_hand';
  }

  const mId = target.meleeId;
  if (
    mId === 'crowbar' ||
    mId === 'hatchet' ||
    mId === 'fire_axe' ||
    mId === 'spiked_bat' ||
    mId === 'machete' ||
    mId === 'pickaxe' ||
    mId === 'shovel' ||
    mId === 'handsaw' ||
    mId === 'stone_knife' ||
    mId === 'stone_hatchet' ||
    mId === 'stone_pickaxe' ||
    mId === 'wooden_spear'
  ) {
    return mId;
  }

  const wc = target.weaponCode ?? (target.code?.startsWith('wpn_') ? target.code : undefined);
  if (wc) {
    if (
      wc === 'wpn_ranch_3006_bolt' ||
      wc === 'wpn_300blk_suppressed' ||
      wc === 'wpn_12ga_pump' ||
      wc === 'wpn_3030_lever' ||
      wc === 'wpn_357_revolver' ||
      wc === 'wpn_ar15_556' ||
      wc === 'wpn_9mm_pistol' ||
      wc === 'wpn_mp5_smg' ||
      wc === 'wpn_dbl_12ga' ||
      wc === 'wpn_22lr_trail' ||
      wc === 'wpn_trench_1897' ||
      wc === 'wpn_akm_762' ||
      wc === 'wpn_hunting_bow'
    ) {
      return wc;
    }
    const lower = wc.toLowerCase();
    if (lower.includes('bow')) return 'wpn_hunting_bow';
    if (lower.includes('12ga') || lower.includes('870') || lower.includes('coach')) return 'wpn_12ga_pump';
    if (lower.includes('44') || lower.includes('45') || lower.includes('revolver') || lower.includes('617')) {
      return 'wpn_357_revolver';
    }
    if (lower.includes('glock') || lower.includes('p226') || lower.includes('m17') || lower.includes('9mm')) {
      return 'wpn_9mm_pistol';
    }
    if (lower.includes('mini') || lower.includes('m110') || lower.includes('m1a') || lower.includes('ar')) {
      return 'wpn_ar15_556';
    }
    return 'wpn_ranch_3006_bolt';
  }

  if (target.ammoKey) {
    return `ammo_${target.ammoKey}` as ItemIconKey;
  }

  if (target.effectKind) {
    const map: Record<string, ItemIconKey> = {
      bandage: 'med_bandage',
      splint: 'med_splint',
      ki_tablet: 'med_ki_tablet',
      painkillers: 'med_painkillers',
      cbd_oil: 'med_cbd_oil',
      rolled_joint: 'med_rolled_joint',
      psilocybin_mushroom: 'food_psilocybin',
      ration: 'food_ration',
      huckleberries: 'food_huckleberries',
      cooked_meat: 'food_cooked_meat',
      water_bottle: 'food_water_bottle',
    };
    return map[target.effectKind] ?? 'med_bandage';
  }

  if (target.equipKind === 'watch') return 'eq_watch';
  if (target.equipKind === 'backpack') {
    if (target.equipValue === 'hemp_rucksack') return 'eq_pack_hemp';
    if (target.equipValue === 'tactical_pack') return 'eq_pack_tactical';
    if (target.equipValue === 'alpine_pack') return 'eq_pack_alpine';
    return 'eq_pack_day';
  }
  if (target.equipKind === 'armor') {
    if (target.equipValue === 'leather_duster') return 'eq_armor_duster';
    if (target.equipValue === 'kevlar_vest') return 'eq_armor_kevlar';
    if (target.equipValue === 'plate_carrier') return 'eq_armor_plate';
    if (target.equipValue === 'hazmat_suit') return 'eq_armor_hazmat';
    return 'eq_armor_flannel';
  }
  if (target.equipKind === 'light') {
    if (target.equipValue === 'hand_torch') return 'eq_light_torch';
    if (target.equipValue === 'glowstick_green') return 'eq_light_glow_green';
    if (target.equipValue === 'glowstick_amber') return 'eq_light_glow_amber';
    return 'eq_light_flashlight';
  }

  if (target.resourceKey) {
    const rMap: Record<string, ItemIconKey> = {
      wood: 'mat_wood',
      lumber: 'mat_lumber',
      stone: 'mat_stone',
      iron: 'mat_iron',
      coal: 'mat_coal',
      lead: 'mat_lead',
      brass: 'mat_brass',
      cloth: 'mat_cloth',
      hemp: 'mat_hemp',
      yarrowHerbs: 'mat_herb',
      berries: 'food_huckleberries',
      rawVenison: 'food_cooked_meat',
      hide: 'mat_hide',
      feathers: 'mat_feathers',
      glassPanes: 'mat_glass',
      rawPoultry: 'food_cooked_meat',
      cookedMeat: 'food_cooked_meat',
      mushrooms: 'food_psilocybin',
      sticks: 'mat_wood',
      thatch: 'mat_hemp',
      flint: 'mat_stone',
      fat: 'mat_hide',
      bone: 'mat_stone',
      seasonedWood: 'mat_lumber',
    };
    return rMap[target.resourceKey] ?? 'generic_crate';
  }

  if (target.category === 'quest') return 'quest_case';
  if (target.code?.startsWith('tool_')) {
    const raw = target.code.slice(5);
    return resolveItemIconKey({ meleeId: raw });
  }
  return 'generic_crate';
}

export function getItemIconUrl(target: ItemIconTarget | string): string {
  const key = resolveItemIconKey(target);
  const cached = iconUrlCache.get(key);
  if (cached) return cached;
  const grid = drawSpritePixels(key);
  const url = grid.toDataUrl();
  iconUrlCache.set(key, url);
  return url;
}
