/**
 * Voxel (block) registry. All block behaviour is data: solidity, occlusion,
 * render group, texture tiles. Systems read the flat lookup tables below, so
 * adding a block means adding one entry here (and a tile in TextureAtlas.js).
 */

/** Texture tile names, in atlas order (see TextureAtlas.js for drawing). */
export const TILE_NAMES = Object.freeze([
  'grass_top',
  'grass_side',
  'dirt',
  'stone',
  'sand',
  'water',
  'log_top',
  'log_side',
  'leaves',
  'planks',
  'cobblestone',
  'brick',
  'bedrock',
]);

export const ATLAS_COLS = 4;
export const ATLAS_ROWS = 4;
export const TILE_PIXELS = 16;

export const tileIndex = (name) => {
  const i = TILE_NAMES.indexOf(name);
  if (i < 0) throw new Error(`Unknown texture tile: ${name}`);
  return i;
};

/** Render groups. */
export const GROUP_SOLID = 0; // opaque, fully occludes neighbours
export const GROUP_CUTOUT = 1; // alpha-tested (leaves), drawn in the opaque pass
export const GROUP_LIQUID = 2; // transparent, separate mesh

const DEFS = [
  { name: 'air', display: 'Air', solid: false, opaque: false, group: GROUP_SOLID, tiles: null },
  {
    name: 'grass',
    display: 'Grass Block',
    solid: true,
    opaque: true,
    group: GROUP_SOLID,
    tiles: { top: 'grass_top', bottom: 'dirt', side: 'grass_side' },
  },
  { name: 'dirt', display: 'Dirt', solid: true, opaque: true, group: GROUP_SOLID, tiles: 'dirt' },
  { name: 'stone', display: 'Stone', solid: true, opaque: true, group: GROUP_SOLID, tiles: 'stone' },
  { name: 'sand', display: 'Sand', solid: true, opaque: true, group: GROUP_SOLID, tiles: 'sand' },
  {
    name: 'water',
    display: 'Water',
    solid: false,
    opaque: false,
    group: GROUP_LIQUID,
    cullSame: true,
    tiles: 'water',
    breakable: false,
    placeable: false,
  },
  {
    name: 'log',
    display: 'Log',
    solid: true,
    opaque: true,
    group: GROUP_SOLID,
    tiles: { top: 'log_top', bottom: 'log_top', side: 'log_side' },
  },
  {
    name: 'leaves',
    display: 'Leaves',
    solid: true,
    opaque: false,
    group: GROUP_CUTOUT,
    cullSame: true,
    tiles: 'leaves',
  },
  { name: 'planks', display: 'Planks', solid: true, opaque: true, group: GROUP_SOLID, tiles: 'planks' },
  {
    name: 'cobblestone',
    display: 'Cobblestone',
    solid: true,
    opaque: true,
    group: GROUP_SOLID,
    tiles: 'cobblestone',
  },
  { name: 'brick', display: 'Bricks', solid: true, opaque: true, group: GROUP_SOLID, tiles: 'brick' },
  {
    name: 'bedrock',
    display: 'Bedrock',
    solid: true,
    opaque: true,
    group: GROUP_SOLID,
    tiles: 'bedrock',
    breakable: false,
    placeable: false,
  },
];

/**
 * @typedef {Object} BlockDef
 * @property {number} id
 * @property {string} name
 * @property {string} display
 * @property {boolean} solid       blocks movement
 * @property {boolean} opaque      hides faces of neighbours
 * @property {number} group        GROUP_*
 * @property {boolean} cullSame    hides faces against identical neighbours (water, leaves)
 * @property {boolean} breakable
 * @property {boolean} placeable
 * @property {{top:number,bottom:number,side:number}|null} tiles  atlas tile indices
 */

/** @type {BlockDef[]} */
export const BLOCKS = DEFS.map((d, id) => {
  let tiles = null;
  if (d.tiles) {
    const t = typeof d.tiles === 'string' ? { top: d.tiles, bottom: d.tiles, side: d.tiles } : d.tiles;
    tiles = { top: tileIndex(t.top), bottom: tileIndex(t.bottom), side: tileIndex(t.side) };
  }
  return Object.freeze({
    id,
    name: d.name,
    display: d.display,
    solid: d.solid,
    opaque: d.opaque,
    group: d.group,
    cullSame: d.cullSame ?? false,
    breakable: d.breakable ?? true,
    placeable: d.placeable ?? true,
    tiles,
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
for (const b of BLOCKS) {
  SOLID[b.id] = b.solid ? 1 : 0;
  OPAQUE[b.id] = b.opaque ? 1 : 0;
  GROUP[b.id] = b.group;
  CULL_SAME[b.id] = b.cullSame ? 1 : 0;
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
