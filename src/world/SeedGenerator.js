/**
 * Deterministic seeding utilities. Everything procedural in the world derives
 * from a single 32-bit seed so a world can be rebuilt from (seed + edits).
 */

/** FNV-1a 32-bit hash of a string. */
export function hashString(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** Small fast seeded PRNG returning floats in [0, 1). */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Integer hash of (seed, x, z) -> uint32. Stateless, so any chunk can ask
 * "is there a tree at this column?" without generating its neighbours.
 */
export function hash2D(seed, x, z) {
  let h = (seed ^ Math.imul(x | 0, 0x27d4eb2d) ^ Math.imul(z | 0, 0x165667b1)) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  h ^= h >>> 16;
  return h >>> 0;
}

/** hash2D mapped to [0, 1). */
export function hash2DFloat(seed, x, z) {
  return hash2D(seed, x, z) / 4294967296;
}

/**
 * Turns whatever a player typed into a seed.
 * - empty -> random seed
 * - plain integer text -> that integer (mod 2^32)
 * - anything else -> string hash
 */
export function seedFromInput(input, rng = Math.random) {
  const text = String(input ?? '').trim();
  if (text === '') return Math.floor(rng() * 4294967296) >>> 0;
  if (/^-?\d{1,15}$/.test(text)) return Number(text) >>> 0;
  return hashString(text);
}

const WORDS_A = ['Wild', 'Misty', 'Ember', 'Moss', 'Iron', 'Amber', 'Frost', 'Verdant', 'Silent', 'Golden'];
const WORDS_B = ['Valley', 'Ridge', 'Hollow', 'Plains', 'Reach', 'Basin', 'Glade', 'Crest', 'Fen', 'Wilds'];

/** Fun default world names so quick-play worlds are distinguishable. */
export function randomWorldName(rng = Math.random) {
  const a = WORDS_A[Math.floor(rng() * WORDS_A.length)];
  const b = WORDS_B[Math.floor(rng() * WORDS_B.length)];
  return `${a} ${b}`;
}
