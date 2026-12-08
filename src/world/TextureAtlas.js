import * as THREE from 'three';
import { TILE_NAMES, TILE_PIXELS, ATLAS_COLS, ATLAS_ROWS } from './Voxel.js';
import { mulberry32, hashString } from './SeedGenerator.js';

/**
 * Procedural pixel-art texture atlas. All block textures are generated from
 * code (no external image assets), so the game has zero asset-loading
 * dependencies and every tile stays crisp and consistent.
 */

const clamp255 = (v) => (v < 0 ? 0 : v > 255 ? 255 : Math.round(v));

/** Draws one tile into an RGBA buffer of size TILE_PIXELS^2. */
function drawTile(name) {
  const S = TILE_PIXELS;
  const data = new Uint8ClampedArray(S * S * 4);
  const rng = mulberry32(hashString(`tile:${name}`));
  const set = (x, y, r, g, b, a = 255) => {
    if (x < 0 || y < 0 || x >= S || y >= S) return;
    const i = (y * S + x) * 4;
    data[i] = clamp255(r);
    data[i + 1] = clamp255(g);
    data[i + 2] = clamp255(b);
    data[i + 3] = a;
  };
  const fillNoise = (base, variance, fn) => {
    for (let y = 0; y < S; y++) {
      for (let x = 0; x < S; x++) {
        const n = (rng() - 0.5) * 2 * variance;
        const c = fn ? fn(x, y, n) : [base[0] + n, base[1] + n, base[2] + n];
        set(x, y, c[0], c[1], c[2], c[3] ?? 255);
      }
    }
  };

  switch (name) {
    case 'grass_top':
      fillNoise([92, 158, 58], 16, (x, y, n) => [88 + n * 0.8, 156 + n, 56 + n * 0.6]);
      break;
    case 'grass_side': {
      fillNoise([121, 85, 52], 14);
      for (let x = 0; x < S; x++) {
        const depth = 3 + Math.floor(rng() * 3); // ragged grass fringe
        for (let y = 0; y < depth; y++) {
          const n = (rng() - 0.5) * 24;
          set(x, y, 88 + n * 0.8, 156 + n, 56 + n * 0.6);
        }
      }
      break;
    }
    case 'dirt':
      fillNoise([121, 85, 52], 16);
      for (let k = 0; k < 10; k++) set(Math.floor(rng() * S), Math.floor(rng() * S), 96, 66, 40);
      break;
    case 'stone':
      fillNoise([128, 128, 132], 14);
      for (let k = 0; k < 16; k++) {
        const x = Math.floor(rng() * S);
        const y = Math.floor(rng() * S);
        set(x, y, 98, 98, 104);
        set(x + 1, y, 104, 104, 110);
      }
      break;
    case 'sand':
      fillNoise([226, 208, 150], 10, (x, y, n) => [226 + n, 208 + n, 150 + n * 1.2]);
      break;
    case 'water':
      fillNoise([48, 98, 190], 8, (x, y, n) => {
        const wave = Math.sin((x + y * 0.6) * 0.9) * 8;
        return [44 + n + wave * 0.4, 100 + n + wave, 196 + n + wave];
      });
      break;
    case 'log_side':
      fillNoise([104, 76, 44], 8, (x, y, n) => {
        const stripe = x % 4 === 0 ? -22 : x % 4 === 2 ? 8 : 0;
        return [104 + n + stripe, 76 + n + stripe, 44 + n * 0.6 + stripe * 0.6];
      });
      break;
    case 'log_top':
      fillNoise([170, 130, 78], 6, (x, y, n) => {
        const d = Math.max(Math.abs(x - 7.5), Math.abs(y - 7.5));
        const ring = Math.floor(d) % 3 === 0 ? -20 : 0;
        const bark = d > 6.4 ? -55 : 0;
        return [170 + n + ring + bark, 130 + n + ring + bark, 78 + n * 0.6 + ring * 0.5 + bark * 0.4];
      });
      break;
    case 'leaves':
      for (let y = 0; y < S; y++) {
        for (let x = 0; x < S; x++) {
          const n = (rng() - 0.5) * 30;
          const hole = rng() < 0.18;
          set(x, y, 52 + n * 0.5, 124 + n, 44 + n * 0.4, hole ? 0 : 255);
        }
      }
      break;
    case 'planks':
      fillNoise([176, 134, 76], 8, (x, y, n) => {
        const seam = y % 4 === 3 ? -34 : 0;
        const knot = (x * 7 + y * 3) % 23 === 0 ? -18 : 0;
        return [176 + n + seam + knot, 134 + n + seam + knot, 76 + n * 0.6 + seam * 0.6];
      });
      break;
    case 'cobblestone':
      fillNoise([120, 120, 124], 12, (x, y, n) => {
        // Irregular stone cells separated by dark mortar lines.
        const cx = Math.floor((x + (Math.floor(y / 5) % 2) * 3) / 5);
        const edge = (x + (Math.floor(y / 5) % 2) * 3) % 5 === 0 || y % 5 === 0;
        const shade = ((cx * 31 + Math.floor(y / 5) * 17) % 5) * 5 - 10;
        const v = edge ? 70 : 128 + shade;
        return [v + n, v + n, v + 4 + n];
      });
      break;
    case 'brick':
      fillNoise([160, 70, 52], 10, (x, y, n) => {
        const row = Math.floor(y / 4);
        const offset = (row % 2) * 4;
        const mortar = y % 4 === 0 || (x + offset) % 8 === 0;
        return mortar ? [196 + n * 0.4, 190 + n * 0.4, 176 + n * 0.4] : [160 + n, 68 + n * 0.6, 50 + n * 0.5];
      });
      break;
    case 'bedrock':
      fillNoise([58, 58, 62], 26);
      for (let k = 0; k < 18; k++) set(Math.floor(rng() * S), Math.floor(rng() * S), 26, 26, 30);
      break;
    default:
      fillNoise([255, 0, 255], 0); // loud "missing texture" magenta
  }
  return data;
}

/**
 * Builds the whole atlas as raw RGBA pixels. Pure (no DOM), so it is testable
 * in Node.
 * @returns {{width:number,height:number,data:Uint8ClampedArray}}
 */
export function generateAtlasPixels() {
  const width = ATLAS_COLS * TILE_PIXELS;
  const height = ATLAS_ROWS * TILE_PIXELS;
  const data = new Uint8ClampedArray(width * height * 4);
  TILE_NAMES.forEach((name, index) => {
    const tile = drawTile(name);
    const col = index % ATLAS_COLS;
    const row = Math.floor(index / ATLAS_COLS);
    for (let y = 0; y < TILE_PIXELS; y++) {
      const srcStart = y * TILE_PIXELS * 4;
      const dst = ((row * TILE_PIXELS + y) * width + col * TILE_PIXELS) * 4;
      data.set(tile.subarray(srcStart, srcStart + TILE_PIXELS * 4), dst);
    }
  });
  return { width, height, data };
}

/**
 * Browser only: uploads the atlas as a Three.js texture and also returns the
 * source canvas so the HUD can draw block icons from the same artwork.
 */
export function createAtlasTexture() {
  const { width, height, data } = generateAtlasPixels();
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  ctx.putImageData(new ImageData(data, width, height), 0, 0);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.NearestMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 1;
  texture.needsUpdate = true;
  return { texture, canvas, width, height };
}
