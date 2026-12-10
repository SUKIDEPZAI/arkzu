import { BlockIds } from '../Voxel.js';
import { mulberry32 } from '../SeedGenerator.js';

/**
 * Procedural voxel trees. Every tree is a pure function of a seed: the same
 * (variant, seed) always yields the same voxels, which is what keeps trees
 * stable across chunk borders, unload/reload and world reloads.
 *
 * A builder writes voxels RELATIVE to the tree root: (0, 0, 0) is the ground
 * block under the trunk, so the first trunk block is y = 1. Horizontal extent is
 * limited to MAX_TREE_RADIUS (a unit test checks this for every variant), which
 * is the margin the terrain generator needs to stamp trees across chunk borders.
 *
 * Shapes: rounded canopies built from overlapping ellipsoid "blobs" (chunky
 * clusters), tiered cones for conifers, radiating fronds for palms, plus dead,
 * swamp, magic, golden, frozen and dark trees, bamboo and cacti.
 */

export const MAX_TREE_RADIUS = 7;
export const MAX_TREE_HEIGHT = 22;

const B = (name) => BlockIds[name];

/** Block sets per wood family. `leaf` may be null (dead trees). */
const WOOD = {
  oak: { log: B('log'), leaf: B('leaves') },
  birch: { log: B('birch_log'), leaf: B('birch_leaves') },
  pine: { log: B('pine_log'), leaf: B('pine_leaves') },
  frozen: { log: B('pine_log'), leaf: B('frozen_leaves') },
  palm: { log: B('palm_log'), leaf: B('palm_leaves') },
  bamboo: { log: B('bamboo'), leaf: B('birch_leaves') },
  dead: { log: B('dead_log'), leaf: null },
  swamp: { log: B('log'), leaf: B('swamp_leaves') },
  magic: { log: B('magic_log'), leaf: B('magic_leaves') },
  golden: { log: B('golden_log'), leaf: B('golden_leaves') },
  dark: { log: B('pine_log'), leaf: B('dark_leaves') },
  cactus: { log: B('cactus'), leaf: null },
};

/** Builder helpers bound to one tree. Output is a flat list [x,y,z,blockId,isLog, ...]. */
function makeCtx(rng, wood, out) {
  const ctx = {
    rng,
    wood,
    rand: (a, b) => a + Math.floor(rng() * (b - a + 1)),
    chance: (p) => rng() < p,
    log(x, y, z) {
      out.push(x, y, z, wood.log, 1);
    },
    leaf(x, y, z) {
      if (wood.leaf !== null) out.push(x, y, z, wood.leaf, 0);
    },
    /** Vertical trunk of `w` x `w` (1 or 2) from y=1..h, optionally leaning. Returns the top offset. */
    trunk(h, { w = 1, lean = null } = {}) {
      let ox = 0;
      let oz = 0;
      const column = (cx, cz, y) => {
        for (let dx = 0; dx < w; dx++) for (let dz = 0; dz < w; dz++) ctx.log(cx + dx, y, cz + dz);
      };
      for (let y = 1; y <= h; y++) {
        const px = ox;
        const pz = oz;
        if (lean) {
          const k = (y / h) ** 2;
          ox = Math.round(lean[0] * k);
          oz = Math.round(lean[1] * k);
        }
        // When the trunk steps sideways, also fill the cell it stepped from (and the corner of a diagonal step) so layers stay face-connected.
        if (px !== ox || pz !== oz) {
          column(px, pz, y);
          if (px !== ox && pz !== oz) column(ox, pz, y);
        }
        column(ox, oz, y);
      }
      return { x: ox, z: oz };
    },
    /**
     * Face-connected 3D voxel line (inclusive): every step changes exactly one axis, so logs placed
     * along it touch face to face and never leave diagonal gaps.
     */
    line(x0, y0, z0, x1, y1, z1, place) {
      let x = x0;
      let y = y0;
      let z = z0;
      place(x, y, z);
      while (x !== x1 || y !== y1 || z !== z1) {
        const dx = x1 - x;
        const dy = y1 - y;
        const dz = z1 - z;
        const ax = Math.abs(dx);
        const ay = Math.abs(dy);
        const az = Math.abs(dz);
        if (ax >= ay && ax >= az) x += Math.sign(dx);
        else if (az >= ay) z += Math.sign(dz);
        else y += Math.sign(dy);
        place(x, y, z);
      }
    },
    /** Fluffy ellipsoid of leaves; the outer shell is randomly thinned for an organic edge. */
    blob(cx, cy, cz, rx, ry, rz, fluff = 0.18) {
      const ex = Math.ceil(rx);
      const ey = Math.ceil(ry);
      const ez = Math.ceil(rz);
      for (let dy = -ey; dy <= ey; dy++) {
        for (let dz = -ez; dz <= ez; dz++) {
          for (let dx = -ex; dx <= ex; dx++) {
            const d = (dx / rx) ** 2 + (dy / ry) ** 2 + (dz / rz) ** 2;
            if (d > 1) continue;
            if (d > 0.55 && rng() < fluff) continue;
            ctx.leaf(cx + dx, cy + dy, cz + dz);
          }
        }
      }
    },
    /** A flat disc of leaves at height y. */
    disc(cx, y, cz, r, hole = 0) {
      for (let dz = -r; dz <= r; dz++) {
        for (let dx = -r; dx <= r; dx++) {
          const d = dx * dx + dz * dz;
          if (d > r * r + r * 0.5) continue;
          if (hole && d > 1 && rng() < hole) continue;
          ctx.leaf(cx + dx, y, cz + dz);
        }
      }
    },
  };
  return ctx;
}

/** Conifer: tiers of discs that widen toward the bottom, on a straight trunk. */
function conifer(ctx, { h, tiers, maxR, spacing }) {
  ctx.trunk(h);
  const top = h + 2;
  ctx.leaf(0, top, 0);
  for (let t = 0; t < tiers; t++) {
    const r = 1 + Math.floor((t * (maxR - 1)) / Math.max(1, tiers - 1));
    const y = top - 1 - t * spacing;
    if (y < 3) break;
    ctx.disc(0, y, 0, r, 0.06);
    if (spacing > 1) ctx.disc(0, y - 1, 0, Math.max(1, r - 1), 0.1);
  }
}

/** Palm: leaning trunk with fronds that radiate and droop. */
function palm(ctx, { h, lean, fronds, length }) {
  const top = ctx.trunk(h, { lean });
  const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
  const start = ctx.rand(0, 7);
  for (let k = 0; k < fronds; k++) {
    const [dx, dz] = dirs[(start + k * Math.floor(8 / fronds)) % 8];
    for (let i = 1; i <= length; i++) {
      const droop = i > 2 ? Math.floor((i - 2) * 0.7) : 0;
      ctx.leaf(top.x + dx * i, h + 1 - droop, top.z + dz * i);
      if (i > 1 && i < length && (dx === 0 || dz === 0)) {
        ctx.leaf(top.x + dx * i + (dx === 0 ? 1 : 0), h + 1 - droop, top.z + dz * i + (dz === 0 ? 1 : 0));
        ctx.leaf(top.x + dx * i - (dx === 0 ? 1 : 0), h + 1 - droop, top.z + dz * i - (dz === 0 ? 1 : 0));
      }
    }
  }
  ctx.leaf(top.x, h + 2, top.z);
  ctx.leaf(top.x, h + 1, top.z);
}

/** A branch of logs from the trunk outward and up, ending in a leaf blob. */
function branch(ctx, fromY, dx, dz, up, blobR) {
  ctx.line(0, fromY, 0, dx, fromY + up, dz, (x, y, z) => ctx.log(x, y, z));
  if (blobR > 0) ctx.blob(dx, fromY + up + 1, dz, blobR, blobR * 0.85, blobR, 0.2);
}

/**
 * Every variant: id, family, wood blocks, builder. Order is part of the world
 * (variant choice hashes into this list), so only ever append.
 */
export const TREE_VARIANTS = Object.freeze([
  // ---- oak family: round, chunky canopies ---------------------------------------
  {
    id: 'oak_round',
    family: 'oak',
    wood: WOOD.oak,
    build(c) {
      const h = c.rand(5, 7);
      c.trunk(h);
      c.blob(0, h + 1, 0, 3.2, 2.7, 3.2);
      c.blob(0, h + 3, 0, 1.8, 1.2, 1.8, 0.1);
    },
  },
  {
    id: 'oak_cluster',
    family: 'oak',
    wood: WOOD.oak,
    build(c) {
      const h = c.rand(5, 6);
      c.trunk(h);
      branch(c, h - 2, 2, 0, 2, 2);
      branch(c, h - 2, -2, 1, 2, 2);
      branch(c, h - 1, 0, -2, 1, 2);
      c.blob(0, h + 1, 0, 2.6, 2.2, 2.6);
    },
  },
  {
    id: 'oak_tall',
    family: 'oak',
    wood: WOOD.oak,
    build(c) {
      const h = c.rand(8, 10);
      c.trunk(h);
      c.blob(0, h, 0, 2.6, 3.6, 2.6);
      c.blob(0, h + 4, 0, 1.6, 1.4, 1.6, 0.1);
      c.blob(1, h - 3, 1, 1.8, 1.2, 1.8, 0.25);
    },
  },
  {
    id: 'oak_big',
    family: 'oak',
    wood: WOOD.oak,
    build(c) {
      const h = c.rand(9, 11);
      c.trunk(h, { w: 2 });
      branch(c, h - 3, 3, 0, 2, 2.8);
      branch(c, h - 3, -2, 1, 2, 2.8);
      branch(c, h - 2, 1, 3, 2, 2.8);
      branch(c, h - 2, 0, -2, 2, 2.8);
      c.blob(0, h + 2, 0, 3.6, 3, 3.6);
      c.blob(1, h + 4, 1, 2.2, 1.6, 2.2, 0.1);
    },
  },
  {
    id: 'oak_young',
    family: 'oak',
    wood: WOOD.oak,
    build(c) {
      const h = c.rand(3, 4);
      c.trunk(h);
      c.blob(0, h + 1, 0, 2.2, 1.9, 2.2);
    },
  },

  // ---- birch --------------------------------------------------------------------
  {
    id: 'birch_slim',
    family: 'birch',
    wood: WOOD.birch,
    build(c) {
      const h = c.rand(7, 9);
      c.trunk(h);
      c.blob(0, h, 0, 2.2, 3.2, 2.2);
      c.blob(0, h + 3, 0, 1.2, 1.1, 1.2, 0.1);
    },
  },
  {
    id: 'birch_double',
    family: 'birch',
    wood: WOOD.birch,
    build(c) {
      const h = c.rand(7, 8);
      c.trunk(h);
      for (let y = 1; y <= 4; y++) c.log(1, y, 0);
      c.line(1, 4, 0, 2, 5, 1, (x, y, z) => c.log(x, y, z));
      for (let y = 5; y <= h - 2; y++) c.log(2, y, 1);
      c.blob(0, h, 0, 2.2, 2.8, 2.2);
      c.blob(2, h - 1, 1, 2, 2.4, 2, 0.2);
    },
  },

  // ---- conifers -----------------------------------------------------------------
  { id: 'pine_small', family: 'pine', wood: WOOD.pine, build: (c) => conifer(c, { h: c.rand(6, 8), tiers: 4, maxR: 3, spacing: 2 }) },
  { id: 'pine_tall', family: 'pine', wood: WOOD.pine, build: (c) => conifer(c, { h: c.rand(11, 14), tiers: 6, maxR: 3, spacing: 2 }) },
  { id: 'pine_fat', family: 'pine', wood: WOOD.pine, build: (c) => conifer(c, { h: c.rand(9, 11), tiers: 5, maxR: 4, spacing: 2 }) },
  { id: 'frozen_pine', family: 'frozen', wood: WOOD.frozen, build: (c) => conifer(c, { h: c.rand(8, 10), tiers: 5, maxR: 3, spacing: 2 }) },

  // ---- palms --------------------------------------------------------------------
  {
    id: 'palm_curved',
    family: 'palm',
    wood: WOOD.palm,
    build(c) {
      const lean = [c.chance(0.5) ? 2 : -2, c.chance(0.5) ? 1 : -1];
      palm(c, { h: c.rand(6, 8), lean, fronds: 8, length: 4 });
    },
  },
  { id: 'palm_tall', family: 'palm', wood: WOOD.palm, build: (c) => palm(c, { h: c.rand(9, 11), lean: [1, 0], fronds: 4, length: 5 }) },

  // ---- bamboo -------------------------------------------------------------------
  {
    id: 'bamboo_clump',
    family: 'bamboo',
    wood: WOOD.bamboo,
    build(c) {
      const n = c.rand(4, 6);
      const spots = [[0, 0], [1, 0], [0, 1], [-1, 0], [0, -1], [1, 1], [-1, -1]];
      for (let i = 0; i < n; i++) {
        const [sx, sz] = spots[i];
        const h = c.rand(5, 9);
        for (let y = 1; y <= h; y++) c.log(sx, y, sz);
        c.leaf(sx, h + 1, sz);
        c.leaf(sx + 1, h, sz);
        c.leaf(sx - 1, h, sz);
        c.leaf(sx, h, sz + 1);
        c.leaf(sx, h, sz - 1);
      }
    },
  },

  // ---- dead ---------------------------------------------------------------------
  {
    id: 'dead_tree',
    family: 'dead',
    wood: WOOD.dead,
    build(c) {
      const h = c.rand(5, 8);
      c.trunk(h);
      const arms = c.rand(2, 3);
      for (let i = 0; i < arms; i++) {
        const dir = [[1, 0], [-1, 0], [0, 1], [0, -1]][(i * 2 + c.rand(0, 1)) % 4];
        const len = c.rand(2, 3);
        const y = h - c.rand(0, 3);
        c.line(0, y, 0, dir[0] * len, y + c.rand(1, 2), dir[1] * len, (x, yy, z) => c.log(x, yy, z));
      }
    },
  },
  {
    id: 'dead_stump',
    family: 'dead',
    wood: WOOD.dead,
    build(c) {
      const h = c.rand(2, 3);
      c.trunk(h);
      c.log(1, 1, 0);
      if (c.chance(0.6)) c.log(1, 2, 0);
      if (c.chance(0.5)) c.log(0, 1, 1);
    },
  },

  // ---- swamp --------------------------------------------------------------------
  {
    id: 'swamp_willow',
    family: 'swamp',
    wood: WOOD.swamp,
    build(c) {
      const h = c.rand(5, 7);
      c.trunk(h, { lean: [1, 1] });
      c.blob(1, h + 1, 1, 3.4, 1.6, 3.4, 0.1);
      // hanging curtains from the rim of the canopy
      for (let a = 0; a < 12; a++) {
        const ang = (a / 12) * Math.PI * 2;
        const x = 1 + Math.round(Math.cos(ang) * 3);
        const z = 1 + Math.round(Math.sin(ang) * 3);
        const drop = c.rand(2, 4);
        for (let k = 1; k <= drop; k++) c.leaf(x, h + 1 - k, z);
      }
    },
  },
  {
    id: 'swamp_mangrove',
    family: 'swamp',
    wood: WOOD.swamp,
    build(c) {
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        c.log(dx, 1, dz);
        c.log(dx * 2, 1, dz * 2);
        c.log(dx, 2, dz);
      }
      const h = c.rand(5, 6);
      for (let y = 1; y <= h; y++) c.log(0, y, 0);
      c.blob(0, h + 1, 0, 3.4, 1.9, 3.4, 0.15);
      c.blob(0, h + 3, 0, 1.8, 1.1, 1.8, 0.1);
    },
  },

  // ---- magic --------------------------------------------------------------------
  {
    id: 'magic_twisted',
    family: 'magic',
    wood: WOOD.magic,
    build(c) {
      const h = c.rand(7, 9);
      let prev = [Math.round(Math.sin(0.9)), 1, Math.round(Math.cos(0.9))];
      c.log(prev[0], prev[1], prev[2]);
      for (let y = 2; y <= h; y++) {
        const cur = [Math.round(Math.sin(y * 0.9)), y, Math.round(Math.cos(y * 0.9))];
        c.line(prev[0], prev[1], prev[2], cur[0], cur[1], cur[2], (x, yy, z) => c.log(x, yy, z));
        prev = cur;
      }
      c.blob(0, h + 1, 0, 2.5, 2.1, 2.5);
      for (let k = 0; k < 6; k++) {
        const ang = (k / 6) * Math.PI * 2;
        c.blob(Math.round(Math.cos(ang) * 3.3), h - 1 + (k % 3), Math.round(Math.sin(ang) * 3.3), 1.5, 1.3, 1.5, 0.2);
      }
    },
  },
  {
    id: 'magic_round',
    family: 'magic',
    wood: WOOD.magic,
    build(c) {
      const h = c.rand(5, 7);
      c.trunk(h);
      c.blob(0, h + 1, 0, 3, 2.6, 3);
      c.blob(2, h + 3, 1, 1.6, 1.4, 1.6, 0.15);
    },
  },

  // ---- golden -------------------------------------------------------------------
  {
    id: 'golden_grand',
    family: 'golden',
    wood: WOOD.golden,
    build(c) {
      const h = c.rand(9, 11);
      c.trunk(h, { w: 2 });
      branch(c, h - 3, 3, 0, 2, 2.6);
      branch(c, h - 3, -2, 1, 2, 2.6);
      branch(c, h - 2, 1, 3, 2, 2.6);
      c.blob(0, h + 2, 0, 3.8, 3, 3.8);
    },
  },
  {
    id: 'golden_slim',
    family: 'golden',
    wood: WOOD.golden,
    build(c) {
      const h = c.rand(7, 9);
      c.trunk(h);
      c.blob(0, h, 0, 2.4, 3.3, 2.4);
      c.blob(0, h + 3, 0, 1.3, 1.1, 1.3, 0.1);
    },
  },

  // ---- dark forest --------------------------------------------------------------
  {
    id: 'dark_oak',
    family: 'dark',
    wood: WOOD.dark,
    build(c) {
      const h = c.rand(6, 8);
      c.trunk(h, { w: 2 });
      c.blob(0, h + 1, 0, 4.6, 2.1, 4.6, 0.12);
      c.blob(1, h + 3, 1, 2.6, 1.4, 2.6, 0.1);
    },
  },
  { id: 'dark_spire', family: 'dark', wood: WOOD.dark, build: (c) => conifer(c, { h: c.rand(10, 13), tiers: 6, maxR: 2, spacing: 2 }) },

  // ---- desert -------------------------------------------------------------------
  {
    id: 'cactus_single',
    family: 'cactus',
    wood: WOOD.cactus,
    build(c) {
      const h = c.rand(3, 5);
      for (let y = 1; y <= h; y++) c.log(0, y, 0);
    },
  },
  {
    id: 'cactus_branch',
    family: 'cactus',
    wood: WOOD.cactus,
    build(c) {
      const h = c.rand(4, 6);
      for (let y = 1; y <= h; y++) c.log(0, y, 0);
      const side = c.chance(0.5) ? 1 : -1;
      const ay = h - 2;
      c.log(side, ay, 0);
      c.log(side * 2, ay, 0);
      for (let y = ay + 1; y <= ay + c.rand(1, 2); y++) c.log(side * 2, y, 0);
      if (c.chance(0.6)) {
        c.log(0, ay - 1, -side);
        c.log(0, ay - 1, -side * 2);
        c.log(0, ay, -side * 2);
      }
    },
  },
]);

export const TREE_VARIANT_IDS = Object.freeze(TREE_VARIANTS.map((v) => v.id));
export const treeVariantIndex = (id) => {
  const i = TREE_VARIANT_IDS.indexOf(id);
  if (i < 0) throw new Error(`Unknown tree variant: ${id}`);
  return i;
};

/**
 * Builds one tree. Deterministic in (variantIndex, seed).
 * @returns {{voxels:number[], height:number, radius:number}} voxels = flat [x,y,z,id,isLog,...]
 */
export function buildTree(variantIndex, seed) {
  const variant = TREE_VARIANTS[variantIndex];
  const out = [];
  const ctx = makeCtx(mulberry32(seed >>> 0), variant.wood, out);
  variant.build(ctx);
  let height = 0;
  let radius = 0;
  for (let i = 0; i < out.length; i += 5) {
    if (out[i + 1] > height) height = out[i + 1];
    radius = Math.max(radius, Math.abs(out[i]), Math.abs(out[i + 2]));
  }
  return { voxels: out, height, radius };
}

/** Number of trunk blocks of the variant for this seed (used for spawn clearance etc.). */
export function trunkHeightOf(variantIndex, seed) {
  const { voxels } = buildTree(variantIndex, seed);
  let h = 0;
  for (let i = 0; i < voxels.length; i += 5) if (voxels[i + 4] === 1 && voxels[i + 1] > h) h = voxels[i + 1];
  return h;
}

// ------------------------------------------------------------------ ground decor
// Small voxel props scattered on the ground. They only ever write into AIR so they
// never replace terrain or tree trunks. Order is part of the world: only append.

const DECOR_WOOD = {
  bush: { log: B('log'), leaf: B('leaves') },
  rock: { log: B('stone'), leaf: B('mossy_stone') },
  pile: { log: B('granite'), leaf: B('stone') },
  fallen: { log: B('log'), leaf: B('mossy_stone') },
};

export const DECOR_VARIANTS = Object.freeze([
  {
    id: 'bush_round',
    wood: DECOR_WOOD.bush,
    build(c) {
      c.blob(0, 1, 0, 1.7, 1.3, 1.7, 0.2);
    },
  },
  {
    id: 'bush_low',
    wood: DECOR_WOOD.bush,
    build(c) {
      c.blob(0, 1, 0, 1.5, 0.9, 1.5, 0.25);
      if (c.chance(0.5)) c.blob(1, 1, 1, 1, 0.8, 1, 0.1);
    },
  },
  {
    id: 'rock_small',
    wood: DECOR_WOOD.rock,
    build(c) {
      c.log(0, 1, 0);
      if (c.chance(0.6)) c.log(1, 1, 0);
      if (c.chance(0.4)) c.leaf(0, 2, 0);
      if (c.chance(0.3)) c.leaf(0, 1, 1);
    },
  },
  {
    id: 'rock_pile',
    wood: DECOR_WOOD.pile,
    build(c) {
      for (let x = -1; x <= 1; x++) for (let z = -1; z <= 1; z++) if ((x * x + z * z <= 1 || c.chance(0.5)) && c.chance(0.85)) c.log(x, 1, z);
      c.log(0, 2, 0);
      if (c.chance(0.6)) c.leaf(1, 2, 0);
      if (c.chance(0.4)) c.leaf(0, 3, 0);
    },
  },
  {
    id: 'fallen_log',
    wood: DECOR_WOOD.fallen,
    build(c) {
      const len = c.rand(3, 4);
      const alongX = c.chance(0.5);
      for (let i = 0; i < len; i++) {
        if (alongX) c.log(i - 1, 1, 0);
        else c.log(0, 1, i - 1);
      }
      if (c.chance(0.5)) c.leaf(alongX ? 0 : 1, 1, alongX ? 1 : 0);
    },
  },
]);

export const DECOR_VARIANT_IDS = Object.freeze(DECOR_VARIANTS.map((v) => v.id));
export const decorVariantIndex = (id) => {
  const i = DECOR_VARIANT_IDS.indexOf(id);
  if (i < 0) throw new Error(`Unknown decor variant: ${id}`);
  return i;
};

export function buildDecor(variantIndex, seed) {
  const variant = DECOR_VARIANTS[variantIndex];
  const out = [];
  variant.build(makeCtx(mulberry32(seed >>> 0), variant.wood, out));
  let radius = 0;
  for (let i = 0; i < out.length; i += 5) radius = Math.max(radius, Math.abs(out[i]), Math.abs(out[i + 2]));
  return { voxels: out, radius };
}
