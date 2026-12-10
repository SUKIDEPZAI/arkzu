import { mulberry32 } from '../SeedGenerator.js';

/**
 * Procedural pixel-art atlas for small plants (grass, flowers, ferns, mushrooms,
 * reeds ...). 4 x 4 tiles of 16 x 16 px with transparent backgrounds. Every plant
 * is drawn from original code, no external art.
 *
 * Pure data: `generatePlantPixels()` returns RGBA rows top-down, so it can be
 * tested without WebGL. `createPlantTexture()` wraps it for Three.js.
 */

export const PLANT_TILE = 16;
export const PLANT_COLS = 4;
export const PLANT_ROWS = 4;

/** Tile order is the instance `tile` value. Append only. */
export const PLANT_TILES = Object.freeze([
  'grass_short', 'grass_tall', 'grass_tuft', 'grass_dry',
  'fern', 'flower_red', 'flower_yellow', 'flower_blue',
  'flower_white', 'flower_pink', 'mushroom_red', 'mushroom_brown',
  'reed', 'dead_bush', 'snow_tuft', 'magic_flower',
]);
export const plantTile = (name) => {
  const i = PLANT_TILES.indexOf(name);
  if (i < 0) throw new Error(`Unknown plant tile: ${name}`);
  return i;
};

const rgb = (hex) => [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255];
const mix = (a, b, t) => [Math.round(a[0] + (b[0] - a[0]) * t), Math.round(a[1] + (b[1] - a[1]) * t), Math.round(a[2] + (b[2] - a[2]) * t)];

function makeTile(rng) {
  const px = new Uint8Array(PLANT_TILE * PLANT_TILE * 4);
  const api = {
    px,
    rng,
    set(x, y, c) {
      x = Math.round(x);
      y = Math.round(y);
      if (x < 0 || x >= PLANT_TILE || y < 0 || y >= PLANT_TILE) return;
      const i = (y * PLANT_TILE + x) * 4;
      px[i] = c[0];
      px[i + 1] = c[1];
      px[i + 2] = c[2];
      px[i + 3] = 255;
    },
    /** A blade from the ground (y = 15) up, leaning by `lean` pixels at the tip. Dark at the base, light at the tip. */
    blade(x, height, lean, dark, light, width = 1) {
      for (let k = 0; k < height; k++) {
        const t = k / Math.max(1, height - 1);
        const cx = x + lean * t * t;
        const c = mix(dark, light, 0.15 + 0.85 * t);
        api.set(cx, PLANT_TILE - 1 - k, c);
        if (width > 1 && k < height * 0.55) api.set(cx + 1, PLANT_TILE - 1 - k, mix(dark, light, 0.1 + 0.6 * t));
      }
    },
    disc(cx, cy, r, c) {
      for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) if (x * x + y * y <= r * r + r * 0.4) api.set(cx + x, cy + y, c);
    },
  };
  return api;
}

const GREENS = { dark: rgb(0x2b6420), light: rgb(0x8ed958), mid: rgb(0x4aa337) };
const DRY = { dark: rgb(0x8a7430), light: rgb(0xdccb6c) };
const SNOW = { dark: rgb(0x8fb4c8), light: rgb(0xf0fbff) };

function paintBlades(t, count, hMin, hMax, spread, pal, rng) {
  for (let i = 0; i < count; i++) {
    const x = 2 + Math.floor(((i + rng() * 0.8) / count) * (PLANT_TILE - 4 - spread)) + Math.floor(spread / 2);
    const h = hMin + Math.floor(rng() * (hMax - hMin + 1));
    const lean = Math.round((rng() - 0.5) * 5);
    t.blade(x, h, lean, pal.dark, pal.light, rng() < 0.3 ? 2 : 1);
  }
}

function paintFlower(t, x, headY, stemHeight, petal, center) {
  const stemDark = GREENS.dark;
  const stemLight = GREENS.mid;
  for (let k = 0; k < stemHeight; k++) t.set(x, PLANT_TILE - 1 - k, mix(stemDark, stemLight, k / stemHeight));
  t.set(x - 1, PLANT_TILE - 3, GREENS.mid);
  t.set(x - 2, PLANT_TILE - 4, GREENS.light);
  t.set(x + 1, PLANT_TILE - 5, GREENS.mid);
  t.set(x + 2, PLANT_TILE - 6, GREENS.light);
  const dark = mix(petal, [0, 0, 0], 0.25);
  for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) t.set(x + dx, headY + dy, petal);
  for (const [dx, dy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) t.set(x + dx, headY + dy, dark);
  t.set(x, headY, center);
}

const PAINTERS = {
  grass_short: (t, r) => paintBlades(t, 7, 5, 9, 3, GREENS, r),
  grass_tall: (t, r) => paintBlades(t, 8, 9, 14, 2, GREENS, r),
  grass_tuft: (t, r) => paintBlades(t, 11, 4, 8, 0, GREENS, r),
  grass_dry: (t, r) => paintBlades(t, 8, 5, 10, 2, DRY, r),
  snow_tuft: (t, r) => paintBlades(t, 8, 4, 8, 2, SNOW, r),
  fern(t) {
    const dark = GREENS.dark;
    const light = GREENS.light;
    for (let k = 0; k < 11; k++) t.set(8, 15 - k, mix(dark, GREENS.mid, k / 11));
    for (let side = -1; side <= 1; side += 2) {
      for (let k = 0; k < 6; k++) {
        const len = 6 - Math.abs(k - 2) - (k > 3 ? 1 : 0);
        const y0 = 14 - k * 2;
        for (let i = 1; i <= len; i++) {
          const droop = i > 3 ? 1 : 0;
          t.set(8 + side * i, y0 + droop - (i > 1 ? 1 : 0), mix(dark, light, (i / (len + 1)) * 0.9 + 0.1));
        }
      }
    }
    t.set(8, 3, light);
    t.set(8, 2, light);
  },
  flower_red: (t, r) => {
    paintBlades(t, 3, 4, 6, 5, GREENS, r);
    paintFlower(t, 5, 5, 9, rgb(0xd93a3a), rgb(0xffd54a));
    paintFlower(t, 11, 7, 7, rgb(0xe65c4a), rgb(0xffe27a));
  },
  flower_yellow: (t, r) => {
    paintBlades(t, 3, 4, 6, 5, GREENS, r);
    paintFlower(t, 6, 4, 10, rgb(0xf5d130), rgb(0xc77a1a));
    paintFlower(t, 11, 7, 7, rgb(0xffe266), rgb(0xd98a1f));
  },
  flower_blue: (t, r) => {
    paintBlades(t, 3, 4, 6, 5, GREENS, r);
    paintFlower(t, 5, 6, 8, rgb(0x4a7ae0), rgb(0xf5f0a0));
    paintFlower(t, 10, 4, 10, rgb(0x6a5ae0), rgb(0xf5f0a0));
  },
  flower_white: (t, r) => {
    paintBlades(t, 3, 4, 6, 5, GREENS, r);
    paintFlower(t, 6, 5, 9, rgb(0xf4f4f4), rgb(0xf5c542));
    paintFlower(t, 11, 8, 6, rgb(0xe8eef6), rgb(0xf5c542));
  },
  flower_pink: (t, r) => {
    paintBlades(t, 3, 4, 6, 5, GREENS, r);
    paintFlower(t, 5, 4, 10, rgb(0xe86fb0), rgb(0xffe08a));
    paintFlower(t, 10, 6, 8, rgb(0xf59ac8), rgb(0xffe08a));
  },
  mushroom_red(t) {
    const cap = rgb(0xd33a30);
    const capDark = rgb(0x9e2a24);
    const stem = rgb(0xf0e6cf);
    const stemDark = rgb(0xc9b99a);
    const draw = (cx, base, capW, stemH) => {
      for (let k = 0; k < stemH; k++) {
        t.set(cx, base - k, stem);
        t.set(cx + 1, base - k, stemDark);
      }
      const top = base - stemH;
      for (let dy = 0; dy < 3; dy++) {
        const w = capW - (dy === 0 ? 2 : dy === 1 ? 1 : 0);
        for (let dx = -w; dx <= w + 1; dx++) t.set(cx + dx, top - dy + 1, dy === 2 && dx > 0 ? capDark : cap);
      }
      t.set(cx - 1, top, rgb(0xffffff));
      t.set(cx + 2, top - 1, rgb(0xffffff));
      t.set(cx, top - 1, rgb(0xffffff));
    };
    draw(5, 15, 3, 4);
    draw(11, 15, 2, 3);
  },
  mushroom_brown(t) {
    const cap = rgb(0x9b6a3c);
    const capDark = rgb(0x6f4a28);
    const stem = rgb(0xe3d3b0);
    const draw = (cx, base, capW, stemH) => {
      for (let k = 0; k < stemH; k++) t.set(cx, base - k, stem);
      const top = base - stemH;
      for (let dy = 0; dy < 2; dy++) {
        const w = capW - (dy === 0 ? 1 : 0);
        for (let dx = -w; dx <= w; dx++) t.set(cx + dx, top - dy + 1, dy === 1 || dx < 0 ? cap : capDark);
      }
    };
    draw(4, 15, 3, 3);
    draw(9, 15, 2, 4);
    draw(12, 15, 2, 2);
  },
  reed(t, r) {
    for (let i = 0; i < 4; i++) {
      const x = 3 + i * 3 + Math.floor(r() * 2);
      const h = 12 + Math.floor(r() * 4);
      t.blade(x, h, (r() - 0.5) * 3, rgb(0x3d6b2a), rgb(0x9bc45a));
      if (i % 2 === 0) {
        for (let k = 0; k < 3; k++) {
          t.set(x, 15 - h + k + 1, rgb(0x6b4423));
          t.set(x + 1, 15 - h + k + 1, rgb(0x4a2f17));
        }
      }
    }
  },
  dead_bush(t, r) {
    const dark = rgb(0x5a3d22);
    const light = rgb(0x9a7a4a);
    for (let k = 0; k < 7; k++) t.set(8, 15 - k, mix(dark, light, k / 7));
    for (let side = -1; side <= 1; side += 2) {
      for (let b = 0; b < 3; b++) {
        const y0 = 14 - b * 2;
        const len = 3 + Math.floor(r() * 3);
        for (let i = 1; i <= len; i++) t.set(8 + side * i, y0 - Math.floor(i * 0.7), mix(dark, light, i / (len + 1)));
      }
    }
  },
  magic_flower(t) {
    const teal = rgb(0x1f9c8f);
    for (let k = 0; k < 9; k++) t.set(8, 15 - k, mix(rgb(0x1a6e66), rgb(0x4ee0c8), k / 9));
    t.set(7, 12, teal);
    t.set(6, 11, rgb(0x4ee0c8));
    t.set(9, 10, teal);
    t.set(10, 9, rgb(0x4ee0c8));
    const petal = rgb(0xc86bff);
    const glow = rgb(0xf0c8ff);
    for (const [dx, dy] of [[-2, 0], [2, 0], [0, -2], [-1, -1], [1, -1], [-1, 1], [1, 1], [0, 2]]) t.set(8 + dx, 4 + dy, petal);
    for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) t.set(8 + dx, 4 + dy, glow);
    t.set(8, 4, rgb(0xffffff));
  },
};

/**
 * @returns {{width:number,height:number,data:Uint8Array}} RGBA, row 0 = TOP of the image.
 */
export function generatePlantPixels() {
  const width = PLANT_COLS * PLANT_TILE;
  const height = PLANT_ROWS * PLANT_TILE;
  const data = new Uint8Array(width * height * 4);
  PLANT_TILES.forEach((name, i) => {
    const tile = makeTile(mulberry32(0x9e3779b9 ^ (i * 7919)));
    PAINTERS[name](tile, tile.rng);
    const tx = (i % PLANT_COLS) * PLANT_TILE;
    const ty = Math.floor(i / PLANT_COLS) * PLANT_TILE;
    for (let y = 0; y < PLANT_TILE; y++) {
      for (let x = 0; x < PLANT_TILE; x++) {
        const s = (y * PLANT_TILE + x) * 4;
        const d = ((ty + y) * width + (tx + x)) * 4;
        data[d] = tile.px[s];
        data[d + 1] = tile.px[s + 1];
        data[d + 2] = tile.px[s + 2];
        data[d + 3] = tile.px[s + 3];
      }
    }
  });
  return { width, height, data };
}
