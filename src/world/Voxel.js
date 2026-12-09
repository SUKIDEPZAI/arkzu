import { TILE_SPECS } from './data/tiles.js';
import { BLOCK_DEFS, GROUP_SOLID, GROUP_CUTOUT, GROUP_LIQUID } from './data/blocks.js';

/**
 * Voxel (block) registry. All block behaviour is data (see data/blocks.js):
 * solidity, occlusion, render group, texture tiles, material properties.
 * Systems read the flat lookup tables below, so adding a block means adding one
 * entry to data/blocks.js (and its tile(s) to data/tiles.js).
 */

export { GROUP_SOLID, GROUP_CUTOUT, GROUP_LIQUID };

/**
 * Atlas tile names in atlas order. A tile with N variants occupies N consecutive
 * slots: `stone`, `stone#1`, `stone#2`.
 */
const names = [];
const firstIndex = new Map();
const variantCount = new Map();
for (const spec of TILE_SPECS) {
  firstIndex.set(spec.name, names.length);
  variantCount.set(spec.name, spec.variants);
  for (let v = 0; v < spec.variants; v++) names.push(v === 0 ? spec.name : `${spec.name}#${v}`);
}
export const TILE_NAMES = Object.freeze(names);

export const ATLAS_COLS = 16;
export const ATLAS_ROWS = 8;
export const TILE_PIXELS = 16;
if (TILE_NAMES.length > ATLAS_COLS * ATLAS_ROWS) throw new Error(`Too many tiles (${TILE_NAMES.length}) for the atlas`);

/** Atlas slot of a tile's FIRST variant. */
export const tileIndex = (name) => {
  const i = firstIndex.get(name);
  if (i === undefined) throw new Error(`Unknown texture tile: ${name}`);
  return i;
};

export const tileVariants = (name) => {
  const n = variantCount.get(name);
  if (n === undefined) throw new Error(`Unknown texture tile: ${name}`);
  return n;
};

/**
 * @typedef {Object} BlockDef
 * @property {number} id
 * @property {string} name
 * @property {string} display
 * @property {string} category
 * @property {boolean} solid       blocks movement
 * @property {boolean} opaque      hides faces of neighbours
 * @property {number} group        GROUP_*
 * @property {boolean} cullSame    hides faces against identical neighbours (water, leaves)
 * @property {boolean} breakable
 * @property {boolean} placeable
 * @property {number} hardness     -1 = unbreakable
 * @property {string} tool
 * @property {string} sound        sound family
 * @property {boolean} glow        has an emissive layer
 * @property {number} light        block light 0..15 (data for Phase I)
 * @property {number} roughness    0..1 (data for Phase I)
 * @property {{top:number,bottom:number,side:number}|null} tiles  atlas index of each face's FIRST variant
 * @property {{top:number,bottom:number,side:number}|null} variants variants available per face
 */

/** @type {BlockDef[]} */
export const BLOCKS = BLOCK_DEFS.map((d, id) => {
  let tiles = null;
  let variants = null;
  if (d.tiles) {
    const t = typeof d.tiles === 'string' ? { top: d.tiles, bottom: d.tiles, side: d.tiles } : d.tiles;
    tiles = { top: tileIndex(t.top), bottom: tileIndex(t.bottom), side: tileIndex(t.side) };
    variants = { top: tileVariants(t.top), bottom: tileVariants(t.bottom), side: tileVariants(t.side) };
  }
  return Object.freeze({
    id,
    name: d.name,
    display: d.display,
    category: d.category,
    solid: d.solid,
    opaque: d.opaque,
    group: d.group,
    cullSame: d.cullSame ?? false,
    breakable: d.breakable ?? true,
    placeable: d.placeable ?? true,
    hardness: d.hardness,
    tool: d.tool,
    sound: d.sound,
    glow: d.glow ?? false,
    light: d.light ?? 0,
    roughness: d.roughness,
    tiles,
    variants,
  });
});

export const BlockIds = Object.freeze(Object.fromEntries(BLOCKS.map((b) => [b.name, b.id])));

export const AIR = BlockIds.air;
export const WATER = BlockIds.water;
export const BEDROCK = BlockIds.bedrock;

if (BLOCKS.length > 255) throw new Error('Voxel ids must fit in a Uint8');

// Flat lookup tables for hot loops (mesher, physics).
export const SOLID = new Uint8Array(256);
export const OPAQUE = new Uint8Array(256);
export const GROUP = new Uint8Array(256);
export const CULL_SAME = new Uint8Array(256);
/** Per block and face kind: first atlas slot and number of look-alike variants. */
export const TILE_TOP = new Uint8Array(256);
export const TILE_BOTTOM = new Uint8Array(256);
export const TILE_SIDE = new Uint8Array(256);
export const VAR_TOP = new Uint8Array(256).fill(1);
export const VAR_BOTTOM = new Uint8Array(256).fill(1);
export const VAR_SIDE = new Uint8Array(256).fill(1);
for (const b of BLOCKS) {
  SOLID[b.id] = b.solid ? 1 : 0;
  OPAQUE[b.id] = b.opaque ? 1 : 0;
  GROUP[b.id] = b.group;
  CULL_SAME[b.id] = b.cullSame ? 1 : 0;
  if (b.tiles) {
    TILE_TOP[b.id] = b.tiles.top;
    TILE_BOTTOM[b.id] = b.tiles.bottom;
    TILE_SIDE[b.id] = b.tiles.side;
    VAR_TOP[b.id] = b.variants.top;
    VAR_BOTTOM[b.id] = b.variants.bottom;
    VAR_SIDE[b.id] = b.variants.side;
  }
}

export const getBlock = (id) => BLOCKS[id] ?? null;

export const getBlockByName = (name) => {
  const id = BlockIds[name];
  if (id === undefined) throw new Error(`Unknown block: ${name}`);
  return BLOCKS[id];
};

export const isSolid = (id) => SOLID[id] === 1;
export const isLiquid = (id) => id !== AIR && GROUP[id] === GROUP_LIQUID;

/**
 * UV rectangle of an atlas tile. A tiny inset keeps nearest-filtered samples
 * from bleeding into the neighbouring tile.
 * @returns {[number, number, number, number]} u0, v0, u1, v1
 */
export function tileUV(index) {
  const col = index % ATLAS_COLS;
  const row = Math.floor(index / ATLAS_COLS);
  const insetU = 0.05 / (ATLAS_COLS * TILE_PIXELS);
  const insetV = 0.05 / (ATLAS_ROWS * TILE_PIXELS);
  const u0 = col / ATLAS_COLS + insetU;
  const u1 = (col + 1) / ATLAS_COLS - insetU;
  // Canvas row 0 is the top of the image; texture V grows upward (flipY).
  const v1 = 1 - row / ATLAS_ROWS - insetV;
  const v0 = 1 - (row + 1) / ATLAS_ROWS + insetV;
  return [u0, v0, u1, v1];
}
