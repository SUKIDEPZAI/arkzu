import { mulberry32 } from './SeedGenerator.js';

const SQRT1_2 = Math.SQRT1_2;
const GRADS = [
  [SQRT1_2, SQRT1_2],
  [-SQRT1_2, SQRT1_2],
  [SQRT1_2, -SQRT1_2],
  [-SQRT1_2, -SQRT1_2],
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10);

/**
 * Seeded 2D gradient (Perlin) noise. Returns a function (x, y) -> roughly [-1, 1].
 * Pure and allocation-free per call.
 */
export function createNoise2D(seed) {
  const rng = mulberry32(seed);
  const p = new Uint8Array(256);
  for (let i = 0; i < 256; i++) p[i] = i;
  for (let i = 255; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = p[i];
    p[i] = p[j];
    p[j] = tmp;
  }
  const perm = new Uint8Array(512);
  for (let i = 0; i < 512; i++) perm[i] = p[i & 255];

  return function noise2D(x, y) {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const xf = x - xi;
    const yf = y - yi;
    const X = xi & 255;
    const Y = yi & 255;

    const g00 = GRADS[perm[X + perm[Y]] & 7];
    const g10 = GRADS[perm[X + 1 + perm[Y]] & 7];
    const g01 = GRADS[perm[X + perm[Y + 1]] & 7];
    const g11 = GRADS[perm[X + 1 + perm[Y + 1]] & 7];

    const n00 = g00[0] * xf + g00[1] * yf;
    const n10 = g10[0] * (xf - 1) + g10[1] * yf;
    const n01 = g01[0] * xf + g01[1] * (yf - 1);
    const n11 = g11[0] * (xf - 1) + g11[1] * (yf - 1);

    const u = fade(xf);
    const v = fade(yf);
    const nx0 = n00 + u * (n10 - n00);
    const nx1 = n01 + u * (n11 - n01);
    // Perlin with unit gradients peaks near +/-0.707; scale to ~[-1, 1].
    return (nx0 + v * (nx1 - nx0)) * 1.4142;
  };
}

/**
 * Fractal Brownian motion: layered octaves of `noise`. Output stays within ~[-1, 1].
 */
export function fbm2D(noise, x, y, octaves = 4, lacunarity = 2, gain = 0.5) {
  let amp = 1;
  let freq = 1;
  let sum = 0;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += noise(x * freq, y * freq) * amp;
    norm += amp;
    amp *= gain;
    freq *= lacunarity;
  }
  return sum / norm;
}
