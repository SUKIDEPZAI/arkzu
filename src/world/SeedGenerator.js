// Noise 2D xác định theo seed (không phụ thuộc Math.random) để thế giới tái lập được.
function hash2(x, z, seed) {
  let h = (x * 374761393 + z * 668265263 + seed * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967295;
}
const smooth = (t) => t * t * (3 - 2 * t);

export class SeedGenerator {
  constructor(seed) { this.seed = seed | 0; }
  random(x, z) { return hash2(x, z, this.seed); }
  value(x, z) {
    const x0 = Math.floor(x), z0 = Math.floor(z);
    const fx = smooth(x - x0), fz = smooth(z - z0);
    const a = hash2(x0, z0, this.seed), b = hash2(x0 + 1, z0, this.seed);
    const c = hash2(x0, z0 + 1, this.seed), d = hash2(x0 + 1, z0 + 1, this.seed);
    return (a + (b - a) * fx) + ((c + (d - c) * fx) - (a + (b - a) * fx)) * fz;
  }
  fbm(x, z, octaves = 4) {
    let amp = 1, freq = 1, sum = 0, norm = 0;
    for (let i = 0; i < octaves; i++) {
      sum += this.value(x * freq, z * freq) * amp; norm += amp; amp *= 0.5; freq *= 2;
    }
    return sum / norm; // 0..1
  }
}
