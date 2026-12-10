import { mulberry32, hashString } from './SeedGenerator.js';

/**
 * Pixel-art painting toolkit for block tiles (pure JS, no DOM, runs in Node).
 *
 * Everything that is "random" is seeded from the tile name + variant, so the
 * atlas is identical on every run and every device. All noise is PERIODIC
 * (it wraps at the tile border) so a block repeated next to itself shows no seam.
 *
 * A tile spec (see data/tiles.js) names a painter `kind` and passes a config.
 * Painters write colour into `P.data` (RGBA) and, for glowing materials, into
 * `P.emissive` (RGB; added on top of lighting by the material's emissiveMap).
 */

export const TILE = 16;

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const clamp255 = (v) => (v < 0 ? 0 : v > 255 ? 255 : Math.round(v));
const smooth = (t) => t * t * (3 - 2 * t);
const rgb = (h) => [(h >> 16) & 255, (h >> 8) & 255, h & 255];
const mod = (a, n) => ((a % n) + n) % n;

/** Periodic value noise with a `period` x `period` lattice, sampled in tile pixel space. */
function periodicNoise(rng, period) {
  const table = new Float32Array(period * period);
  for (let i = 0; i < table.length; i++) table[i] = rng();
  return (x, y) => {
    const fx = (x * period) / TILE;
    const fy = (y * period) / TILE;
    const i0 = Math.floor(fx);
    const j0 = Math.floor(fy);
    const tx = smooth(fx - i0);
    const ty = smooth(fy - j0);
    const a = mod(i0, period);
    const b = mod(i0 + 1, period);
    const c = mod(j0, period);
    const d = mod(j0 + 1, period);
    const top = table[c * period + a] * (1 - tx) + table[c * period + b] * tx;
    const bot = table[d * period + a] * (1 - tx) + table[d * period + b] * tx;
    return top * (1 - ty) + bot * ty;
  };
}

/** Context handed to every painter for one tile variant. */
export function createPaintContext(name, variant) {
  const seed = hashString(`tile:${name}:${variant}`);
  const rng = mulberry32(seed);
  const data = new Uint8ClampedArray(TILE * TILE * 4);
  const emissive = new Uint8ClampedArray(TILE * TILE * 4);
  const n2 = periodicNoise(rng, 2);
  const n4 = periodicNoise(rng, 4);
  const n8 = periodicNoise(rng, 8);
  const P = {
    S: TILE,
    rng,
    data,
    emissive,
    rgb,
    clamp01,
    mod,
    /** Blended periodic noise, 0..1, stretched so ramps use their whole range. */
    field(x, y, gain = 2.2) {
      const v = 0.18 * n2(x, y) + 0.42 * n4(x, y) + 0.3 * n8(x, y) + 0.1 * rng();
      return clamp01((v - 0.5) * gain + 0.5);
    },
    n4,
    n8,
    px(x, y, c, a = 255) {
      if (x < 0 || y < 0 || x >= TILE || y >= TILE) return;
      const i = (y * TILE + x) * 4;
      data[i] = clamp255(c[0]);
      data[i + 1] = clamp255(c[1]);
      data[i + 2] = clamp255(c[2]);
      data[i + 3] = a;
    },
    /** Glow: also lights this pixel in the emissive map (strength 0..1 of colour c). */
    glow(x, y, c, k = 1) {
      if (x < 0 || y < 0 || x >= TILE || y >= TILE) return;
      const i = (y * TILE + x) * 4;
      emissive[i] = clamp255(c[0] * k);
      emissive[i + 1] = clamp255(c[1] * k);
      emissive[i + 2] = clamp255(c[2] * k);
      emissive[i + 3] = 255;
    },
    get(x, y) {
      const i = (mod(y, TILE) * TILE + mod(x, TILE)) * 4;
      return [data[i], data[i + 1], data[i + 2], data[i + 3]];
    },
    ramp(colors, t) {
      return colors[Math.min(colors.length - 1, Math.floor(clamp01(t) * colors.length))];
    },
    pick(arr) {
      return arr[Math.floor(rng() * arr.length)];
    },
    each(fn) {
      for (let y = 0; y < TILE; y++) for (let x = 0; x < TILE; x++) fn(x, y);
    },
    scatter(color, count, alpha = 255) {
      for (let k = 0; k < count; k++) P.px(Math.floor(rng() * TILE), Math.floor(rng() * TILE), color, alpha);
    },
  };
  return P;
}

const ramps = (list) => list.map(rgb);

/** Optional overlays shared by several painters. */
function applySpeckles(P, c) {
  if (c.dark) P.scatter(rgb(c.dark[0]), c.dark[1]);
  if (c.light) P.scatter(rgb(c.light[0]), c.light[1]);
  if (c.sparks) {
    // Glowing specks: coloured AND emissive.
    const col = rgb(c.sparks[0]);
    for (let k = 0; k < c.sparks[1]; k++) {
      const x = Math.floor(P.rng() * TILE);
      const y = Math.floor(P.rng() * TILE);
      P.px(x, y, col);
      P.glow(x, y, col, 1);
    }
  }
}

function applyMoss(P, c) {
  if (!c.moss) return;
  const ramp = ramps(c.moss.ramp);
  const nf = P.n8;
  P.each((x, y) => {
    const v = nf(x + 3, y + 5) * 0.6 + P.n4(x, y) * 0.4;
    if (v > 1 - c.moss.amount && P.get(x, y)[3] > 0) P.px(x, y, ramp[Math.min(ramp.length - 1, Math.floor(P.rng() * ramp.length))]);
  });
}

/** Distance helper for tileable cell patterns. */
function torusDelta(a, b) {
  let d = Math.abs(a - b);
  if (d > TILE / 2) d = TILE - d;
  return d;
}

export const PAINTERS = {
  /** Plain clustered noise through a colour ramp (dark -> light). */
  noise(P, c) {
    const ramp = ramps(c.ramp);
    P.each((x, y) => P.px(x, y, P.ramp(ramp, P.field(x, y, c.gain ?? 2.2))));
    applySpeckles(P, c);
    applyMoss(P, c);
  },

  /** Horizontal bands (sandstone, slate, terracotta, peat). `rows` must divide 16. */
  strata(P, c) {
    const ramp = ramps(c.ramp);
    const rows = c.rows ?? 2;
    const bands = TILE / rows;
    const bandVal = Array.from({ length: bands }, () => P.rng());
    P.each((x, y) => {
      const wob = Math.round(Math.sin((x / TILE) * Math.PI * 2) * (c.wobble ?? 1));
      const b = bandVal[mod(Math.floor((y + wob) / rows), bands)];
      const t = (c.bandWeight ?? 0.6) * b + (1 - (c.bandWeight ?? 0.6)) * P.field(x, y, 2.6);
      P.px(x, y, P.ramp(ramp, t));
    });
    applySpeckles(P, c);
  },

  /** Stone with a few small ore clusters. */
  ore(P, c) {
    const base = ramps(c.base);
    P.each((x, y) => P.px(x, y, P.ramp(base, P.field(x, y, 2))));
    const dark = rgb(c.ore.dark);
    const mid = rgb(c.ore.mid);
    const light = rgb(c.ore.light);
    for (let k = 0; k < (c.blobs ?? 5); k++) {
      const cx = 2 + Math.floor(P.rng() * 12);
      const cy = 2 + Math.floor(P.rng() * 12);
      const cells = [[0, 0], [1, 0], [0, 1], [1, 1], [-1, 0], [0, -1]];
      const n = 3 + Math.floor(P.rng() * 3);
      for (let i = 0; i < n; i++) {
        const [dx, dy] = cells[i];
        P.px(cx + dx, cy + dy, i === 0 ? light : i === n - 1 ? dark : mid);
        if (c.ore.glow) P.glow(cx + dx, cy + dy, light, c.ore.glow);
      }
    }
  },

  /** Dirt-like body with a ragged coloured fringe on top (grass/snow/podzol sides). */
  sideFringe(P, c) {
    const base = ramps(c.base);
    const fringe = ramps(c.fringe);
    P.each((x, y) => P.px(x, y, P.ramp(base, P.field(x, y, 2))));
    const [d0, d1] = c.depth ?? [3, 5];
    for (let x = 0; x < TILE; x++) {
      const depth = d0 + Math.floor(P.rng() * (d1 - d0 + 1));
      for (let y = 0; y < depth; y++) P.px(x, y, P.ramp(fringe, 0.15 + 0.85 * P.field(x, y + 2, 1.6) * (1 - y / (depth + 2))));
      if (P.rng() < (c.drip ?? 0.3)) P.px(x, depth, P.ramp(fringe, 0.1));
    }
    if (c.sparks) applySpeckles(P, { sparks: c.sparks });
    if (c.dark) applySpeckles(P, { dark: c.dark });
  },

  /** Top of a grass-like block: bright clustered ramp with blade strokes. */
  grassTop(P, c) {
    const ramp = ramps(c.ramp);
    P.each((x, y) => P.px(x, y, P.ramp(ramp, P.field(x, y, 2.4))));
    const tuft = ramps(c.tuft ?? [c.ramp[0], c.ramp[c.ramp.length - 1]]);
    for (let k = 0; k < 14; k++) {
      const x = Math.floor(P.rng() * TILE);
      const y = Math.floor(P.rng() * (TILE - 1));
      P.px(x, y, tuft[tuft.length - 1]);
      P.px(x, y + 1, tuft[0]);
    }
    applySpeckles(P, c);
  },

  /** Vertical bark with cracks. */
  bark(P, c) {
    const ramp = ramps(c.ramp);
    const col = Array.from({ length: TILE }, () => P.rng());
    P.each((x, y) => {
      const t = 0.5 * col[x] + 0.5 * P.field(x, y * 0.35 + (x % 3), 2.6);
      P.px(x, y, P.ramp(ramp, t));
    });
    for (let k = 0; k < 3; k++) {
      const x = Math.floor(P.rng() * TILE);
      const y0 = Math.floor(P.rng() * TILE);
      for (let y = 0; y < 5; y++) P.px(x, mod(y0 + y, TILE), ramp[0]);
    }
    applySpeckles(P, c);
  },

  /** White birch bark with dark dashes. */
  birchBark(P, c) {
    const ramp = ramps(c.ramp);
    P.each((x, y) => P.px(x, y, P.ramp(ramp, P.field(x, y * 0.6, 1.8))));
    const dash = rgb(c.dash);
    for (let k = 0; k < 7; k++) {
      const x = Math.floor(P.rng() * (TILE - 4));
      const y = Math.floor(P.rng() * TILE);
      const len = 2 + Math.floor(P.rng() * 3);
      for (let i = 0; i < len; i++) P.px(x + i, y, dash);
      if (P.rng() < 0.5) P.px(x + 1, y + 1, dash);
    }
  },

  /** Bamboo: segmented stalks. */
  bamboo(P, c) {
    const ramp = ramps(c.ramp);
    P.each((x, y) => {
      const lane = x % 8;
      let t = lane < 2 ? 0.1 : lane < 3 ? 0.9 : lane < 6 ? 0.55 + 0.2 * P.rng() : 0.3;
      if (y % 8 === 0) t = 0.05; // node ring
      else if (y % 8 === 1) t *= 0.7;
      P.px(x, y, P.ramp(ramp, t));
    });
  },

  /** End grain of a log: growth rings inside a bark border. */
  rings(P, c) {
    const wood = ramps(c.wood);
    const bark = ramps(c.bark);
    P.each((x, y) => {
      const d = Math.max(Math.abs(x - 7.5), Math.abs(y - 7.5));
      if (d > 6.4) {
        P.px(x, y, P.ramp(bark, P.field(x, y, 2)));
      } else {
        const ring = Math.floor(d * 0.75) % 2 === 0 ? 0.25 : 0.7;
        P.px(x, y, P.ramp(wood, ring + (P.rng() - 0.5) * 0.25));
      }
    });
    if (c.sparks) applySpeckles(P, { sparks: c.sparks });
  },

  /** Cutout leaves: clustered holes, shaded by depth. Alpha 0 = hole. */
  leaves(P, c) {
    const ramp = ramps(c.ramp);
    const hole = c.hole ?? 0.27;
    P.each((x, y) => {
      const h = 0.65 * P.n4(x + 7, y + 3) + 0.35 * P.n8(x, y);
      const t = P.field(x, y, 2.4);
      if (h < hole) {
        P.px(x, y, ramp[0], 0);
        return;
      }
      P.px(x, y, P.ramp(ramp, t * 0.85 + (h < hole + 0.07 ? -0.25 : 0.1)));
    });
    for (let k = 0; k < 10; k++) {
      const x = Math.floor(P.rng() * TILE);
      const y = Math.floor(P.rng() * TILE);
      if (P.get(x, y)[3] > 0) P.px(x, y, ramp[ramp.length - 1]);
    }
    applySpeckles(P, c);
  },

  planks(P, c) {
    const ramp = ramps(c.ramp);
    const h = c.h ?? 4;
    const rows = TILE / h;
    const rowVal = Array.from({ length: rows }, () => P.rng());
    const joint = Array.from({ length: rows }, () => 2 + Math.floor(P.rng() * 12));
    P.each((x, y) => {
      const r = Math.floor(y / h);
      let t = 0.5 * rowVal[r] + 0.5 * P.field(x + r * 5, y, 1.4);
      if (y % h === h - 1) t = 0;
      else if (x === joint[r]) t *= 0.35;
      P.px(x, y, P.ramp(ramp, t));
    });
  },

  bricks(P, c) {
    const ramp = ramps(c.ramp);
    const mortar = ramps(c.mortar);
    const rows = TILE / 4;
    const rowOff = Array.from({ length: rows }, (_, r) => (r % 2) * 4);
    const brickVal = {};
    P.each((x, y) => {
      const r = Math.floor(y / 4);
      const isMortar = y % 4 === 0 || (x + rowOff[r]) % 8 === 0;
      if (isMortar) {
        P.px(x, y, P.ramp(mortar, P.rng()));
        return;
      }
      const key = `${r},${Math.floor((x + rowOff[r]) / 8)}`;
      brickVal[key] ??= P.rng();
      P.px(x, y, P.ramp(ramp, 0.65 * brickVal[key] + 0.35 * P.rng()));
    });
  },

  /** Voronoi cells (cobblestone, gravel, stone bricks-ish). Tileable on a torus. */
  cobble(P, c) {
    const ramp = ramps(c.ramp);
    const mortar = c.mortar ? ramps(c.mortar) : null;
    const n = c.cells ?? 4;
    const size = TILE / n;
    const pts = [];
    for (let j = 0; j < n; j++) {
      for (let i = 0; i < n; i++) {
        pts.push({ x: (i + 0.2 + 0.6 * P.rng()) * size, y: (j + 0.2 + 0.6 * P.rng()) * size, v: P.rng() });
      }
    }
    P.each((x, y) => {
      let d1 = 1e9;
      let d2 = 1e9;
      let best = pts[0];
      for (const p of pts) {
        const dx = torusDelta(x + 0.5, p.x);
        const dy = torusDelta(y + 0.5, p.y);
        const d = Math.hypot(dx, dy);
        if (d < d1) {
          d2 = d1;
          d1 = d;
          best = p;
        } else if (d < d2) d2 = d;
      }
      if (mortar && d2 - d1 < (c.mortarWidth ?? 0.9)) P.px(x, y, P.ramp(mortar, P.rng()));
      else P.px(x, y, P.ramp(ramp, 0.75 * best.v + 0.25 * P.rng() + (d2 - d1 < 1.6 ? -0.08 : 0.06)));
    });
    applySpeckles(P, c);
    applyMoss(P, c);
  },

  /** Faceted crystal: diamond lattice, bright cells glow. Period-4 lattice => seamless. */
  crystal(P, c) {
    const ramp = ramps(c.ramp);
    const glow = rgb(c.glow);
    const cell = Array.from({ length: 16 }, () => P.rng());
    P.each((x, y) => {
      const i = ((x + y) >> 2) & 3;
      const j = ((x - y + 16) >> 2) & 3;
      const edge = ((x + y) & 3) === 0 || ((x - y + 16) & 3) === 0;
      let t = cell[j * 4 + i];
      if (edge) t = Math.max(0, t - 0.25);
      else if (((x + y) & 3) === 1) t = Math.min(1, t + 0.12);
      P.px(x, y, P.ramp(ramp, t));
      if (t > 0.55) P.glow(x, y, glow, (c.strength ?? 0.9) * clamp01((t - 0.45) * 1.8));
    });
  },

  /** Energy block: concentric pulses around a bright core. */
  energy(P, c) {
    const ramp = ramps(c.ramp);
    const glow = rgb(c.glow);
    P.each((x, y) => {
      const d = Math.max(Math.abs(x - 7.5), Math.abs(y - 7.5));
      let t;
      if (d < 2) t = 1;
      else if (d < 3.5) t = 0.55;
      else if (d < 5) t = 0.8;
      else if (d < 6.5) t = 0.3;
      else t = 0.1;
      if ((x === 0 || y === 0 || x === 15 || y === 15) && d > 7) t = 0.05;
      t = clamp01(t + (P.rng() - 0.5) * 0.12);
      P.px(x, y, P.ramp(ramp, t));
      if (t > 0.5) P.glow(x, y, glow, 0.5 + 0.5 * t);
    });
  },

  /** Dark rock with glowing cracks. */
  magma(P, c) {
    const rock = ramps(c.rock);
    const lava = ramps(c.lava);
    P.each((x, y) => {
      const crack = Math.abs(P.n4(x, y) - 0.5) + Math.abs(P.n8(x + 5, y + 2) - 0.5) * 0.5;
      if (crack < (c.width ?? 0.085)) {
        const t = clamp01(0.45 + P.rng() * 0.55);
        const col = P.ramp(lava, t);
        P.px(x, y, col);
        P.glow(x, y, col, 1);
      } else P.px(x, y, P.ramp(rock, P.field(x, y, 2)));
    });
  },

  /** Ice: pale blue with streaks and cracks. */
  ice(P, c) {
    const ramp = ramps(c.ramp);
    P.each((x, y) => {
      let t = P.field(x, y, 1.5);
      if (((x * 2 + y * 3) % 13) === 0) t = Math.min(1, t + 0.35);
      if (Math.abs(P.n4(x + 9, y + 1) - 0.5) < 0.04) t = Math.max(0, t - 0.35);
      P.px(x, y, P.ramp(ramp, t));
    });
    applySpeckles(P, c);
  },

  /** Obsidian: near-black glass with a diagonal sheen. */
  obsidian(P, c) {
    const ramp = ramps(c.ramp);
    P.each((x, y) => {
      let t = P.field(x, y, 1.8) * 0.6;
      const sheen = (x + y) % 11;
      if (sheen === 0) t = 0.95;
      else if (sheen === 1) t = 0.75;
      P.px(x, y, P.ramp(ramp, t));
    });
  },

  /** Cactus: vertical ridges with pale spines. */
  cactus(P, c) {
    const ramp = ramps(c.ramp);
    P.each((x, y) => {
      const ridge = x % 4;
      const t = ridge === 0 ? 0.05 : ridge === 1 ? 0.45 : ridge === 2 ? 0.95 : 0.6;
      P.px(x, y, P.ramp(ramp, t + (P.rng() - 0.5) * 0.12));
    });
    const spine = rgb(c.spine);
    for (let k = 0; k < 9; k++) {
      const x = Math.floor(P.rng() * 4) * 4 + 2;
      P.px(x, Math.floor(P.rng() * TILE), spine);
    }
  },

  moss(P, c) {
    const ramp = ramps(c.ramp);
    P.each((x, y) => P.px(x, y, P.ramp(ramp, P.field(x, y, 2.6))));
    for (let k = 0; k < 18; k++) {
      const x = Math.floor(P.rng() * TILE);
      const y = Math.floor(P.rng() * TILE);
      P.px(x, y, ramp[0]);
      P.px(x + 1, y, ramp[1]);
    }
  },

  mushroomTop(P, c) {
    const ramp = ramps(c.ramp);
    P.each((x, y) => P.px(x, y, P.ramp(ramp, P.field(x, y, 1.8))));
    const spot = rgb(c.spot);
    for (let k = 0; k < 4; k++) {
      const x = 1 + Math.floor(P.rng() * 12);
      const y = 1 + Math.floor(P.rng() * 12);
      for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) P.px(x + dx, y + dy, spot);
    }
  },

  mushroomSide(P, c) {
    const ramp = ramps(c.ramp);
    P.each((x, y) => P.px(x, y, P.ramp(ramp, 0.35 + 0.5 * P.field(x * 0.5, y, 1.6))));
    for (let x = 0; x < TILE; x++) P.px(x, 0, rgb(c.cap));
  },

  water(P, c) {
    const ramp = ramps(c.ramp);
    P.each((x, y) => {
      const wave = Math.sin(((x + y * 0.6) / TILE) * Math.PI * 4) * 0.5 + 0.5;
      P.px(x, y, P.ramp(ramp, 0.55 * wave + 0.45 * P.field(x, y, 1.4)));
    });
    P.scatter(rgb(c.sparkle), 6);
  },

  bedrock(P, c) {
    const ramp = ramps(c.ramp);
    P.each((x, y) => P.px(x, y, P.ramp(ramp, P.field(x, y, 2.6))));
    P.scatter(ramp[0], 22);
    P.scatter(ramp[ramp.length - 1], 8);
  },
};

/** Paints one tile variant. Returns {data, emissive} (RGBA, TILE x TILE). */
export function paintTile(spec, variant) {
  const painter = PAINTERS[spec.kind];
  if (!painter) throw new Error(`Unknown tile painter "${spec.kind}" for tile ${spec.name}`);
  const P = createPaintContext(spec.name, variant);
  painter(P, spec.cfg ?? {});
  return { data: P.data, emissive: P.emissive };
}
