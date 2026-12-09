import * as THREE from 'three';
import { TILE_SPECS } from './data/tiles.js';
import { TILE_NAMES, TILE_PIXELS, ATLAS_COLS, ATLAS_ROWS } from './Voxel.js';
import { paintTile } from './TilePainter.js';

/**
 * Procedural pixel-art texture atlas. Every tile is generated from code
 * (no image files), so the game has zero asset-loading dependencies, nothing
 * licensed, and every tile is identical on every device.
 *
 * Two layers share one layout:
 *   colour    the albedo (alpha 0 = cut-out hole, used by leaves)
 *   emissive  extra light added after lighting (crystals, magma, energy...)
 */

/**
 * Number of mip levels kept. A tile is 16 px, so down to level 3 (2 px per tile)
 * every mip texel still lies inside ONE tile and colours never bleed between
 * neighbouring tiles. Level 4 would be 1 px per tile; we stop before that.
 */
export const MIP_LEVELS = 4;

/**
 * Builds the whole atlas as raw RGBA pixels. Pure (no DOM), so it is testable in Node.
 * @returns {{width:number,height:number,data:Uint8ClampedArray,emissive:Uint8ClampedArray}}
 */
export function generateAtlasPixels() {
  const width = ATLAS_COLS * TILE_PIXELS;
  const height = ATLAS_ROWS * TILE_PIXELS;
  const data = new Uint8ClampedArray(width * height * 4);
  const emissive = new Uint8ClampedArray(width * height * 4);
  let index = 0;
  for (const spec of TILE_SPECS) {
    for (let variant = 0; variant < spec.variants; variant++, index++) {
      const tile = paintTile(spec, variant);
      const col = index % ATLAS_COLS;
      const row = Math.floor(index / ATLAS_COLS);
      for (let y = 0; y < TILE_PIXELS; y++) {
        const src = y * TILE_PIXELS * 4;
        const dst = ((row * TILE_PIXELS + y) * width + col * TILE_PIXELS) * 4;
        data.set(tile.data.subarray(src, src + TILE_PIXELS * 4), dst);
        emissive.set(tile.emissive.subarray(src, src + TILE_PIXELS * 4), dst);
      }
    }
  }
  if (index !== TILE_NAMES.length) throw new Error('Atlas layout out of sync with TILE_NAMES');
  return { width, height, data, emissive };
}

/**
 * 2x2 box-filter mip chain (level 0 first). Colour is alpha-weighted so cut-out
 * holes do not darken the edges of leaves in the distance.
 * @param {Uint8ClampedArray} data RGBA
 * @param {number} levels
 */
export function buildMipChain(data, width, height, levels = MIP_LEVELS) {
  const chain = [{ data, width, height }];
  for (let l = 1; l < levels; l++) {
    const prev = chain[l - 1];
    const w = Math.max(1, prev.width >> 1);
    const h = Math.max(1, prev.height >> 1);
    const out = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        let r = 0;
        let g = 0;
        let b = 0;
        let a = 0;
        for (let dy = 0; dy < 2; dy++) {
          for (let dx = 0; dx < 2; dx++) {
            const i = ((y * 2 + dy) * prev.width + (x * 2 + dx)) * 4;
            const al = prev.data[i + 3];
            r += prev.data[i] * al;
            g += prev.data[i + 1] * al;
            b += prev.data[i + 2] * al;
            a += al;
          }
        }
        const o = (y * w + x) * 4;
        if (a > 0) {
          out[o] = r / a;
          out[o + 1] = g / a;
          out[o + 2] = b / a;
        }
        out[o + 3] = a / 4;
      }
    }
    chain.push({ data: out, width: w, height: h });
  }
  return chain;
}

/** Plain 2x2 average (for the emissive layer, which has no meaningful alpha). */
export function buildMipChainOpaque(data, width, height, levels = MIP_LEVELS) {
  const chain = [{ data, width, height }];
  for (let l = 1; l < levels; l++) {
    const prev = chain[l - 1];
    const w = Math.max(1, prev.width >> 1);
    const h = Math.max(1, prev.height >> 1);
    const out = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        for (let c = 0; c < 4; c++) {
          let sum = 0;
          for (let dy = 0; dy < 2; dy++) for (let dx = 0; dx < 2; dx++) sum += prev.data[((y * 2 + dy) * prev.width + (x * 2 + dx)) * 4 + c];
          out[(y * w + x) * 4 + c] = sum / 4;
        }
      }
    }
    chain.push({ data: out, width: w, height: h });
  }
  return chain;
}

/** WebGL's first uploaded row is V=0 (bottom), so rows are flipped for upload. */
function flipRows(level) {
  const { data, width, height } = level;
  const out = new Uint8Array(data.length);
  const stride = width * 4;
  for (let y = 0; y < height; y++) out.set(data.subarray((height - 1 - y) * stride, (height - y) * stride), y * stride);
  return { data: out, width, height };
}

function makeTexture(chain, srgb) {
  const levels = chain.map(flipRows);
  const texture = new THREE.DataTexture(levels[0].data, levels[0].width, levels[0].height, THREE.RGBAFormat, THREE.UnsignedByteType);
  texture.mipmaps = levels;
  texture.generateMipmaps = false;
  texture.flipY = false;
  texture.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  texture.magFilter = THREE.NearestFilter; // crisp pixel art up close
  texture.minFilter = THREE.NearestMipmapLinearFilter; // smooth, flicker-free in the distance
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.anisotropy = 1;
  texture.needsUpdate = true;
  return texture;
}

/**
 * Browser only: uploads the atlas as Three.js textures and returns the source
 * canvas so the HUD can draw block icons from the very same artwork.
 */
export function createAtlasTexture() {
  const { width, height, data, emissive } = generateAtlasPixels();
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  canvas.getContext('2d').putImageData(new ImageData(data, width, height), 0, 0);

  const texture = makeTexture(buildMipChain(data, width, height), true);
  const emissiveTexture = makeTexture(buildMipChainOpaque(emissive, width, height), true);
  return { texture, emissiveTexture, canvas, width, height };
}
