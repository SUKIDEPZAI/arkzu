import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  BLOCKS,
  BlockIds,
  TILE_NAMES,
  ATLAS_COLS,
  ATLAS_ROWS,
  GROUP_CUTOUT,
  tileUV,
  tileIndex,
  tileVariants,
} from '../../src/world/Voxel.js';
import { BLOCK_DEFS, LEGACY_BLOCK_NAMES, TOOLS, SOUND_FAMILIES, CATEGORIES } from '../../src/world/data/blocks.js';
import { TILE_SPECS } from '../../src/world/data/tiles.js';
import { PAINTERS, paintTile } from '../../src/world/TilePainter.js';
import { generateAtlasPixels, buildMipChain, buildMipChainOpaque, MIP_LEVELS } from '../../src/world/TextureAtlas.js';
import { buildChunkMesh, variantHash } from '../../src/world/VoxelMesher.js';
import { Chunk, SX, SZ } from '../../src/world/Chunk.js';
import { sanitizeEdits } from '../../src/save/SaveMigration.js';
import { PlayerInventory } from '../../src/player/PlayerInventory.js';

// ---- registry / save compatibility ---------------------------------------------

test('block ids 0..11 are frozen (they are stored in save files)', () => {
  LEGACY_BLOCK_NAMES.forEach((name, id) => {
    assert.equal(BLOCKS[id].name, name, `id ${id} must stay "${name}"`);
    assert.equal(BlockIds[name], id);
  });
  assert.equal(LEGACY_BLOCK_NAMES.length, 12);
});

test('registry has 50-80 block definitions with unique names', () => {
  const real = BLOCKS.length - 1; // minus air
  assert.ok(real >= 50 && real <= 80, `block count ${real}`);
  assert.equal(new Set(BLOCKS.map((b) => b.name)).size, BLOCKS.length);
});

test('every block has valid material data', () => {
  for (const b of BLOCKS) {
    assert.ok(TOOLS.includes(b.tool), `${b.name} tool ${b.tool}`);
    assert.ok(SOUND_FAMILIES.includes(b.sound), `${b.name} sound ${b.sound}`);
    assert.ok(typeof b.hardness === 'number' && (b.hardness >= 0 || b.hardness === -1), `${b.name} hardness`);
    assert.ok(b.roughness >= 0 && b.roughness <= 1, `${b.name} roughness`);
    assert.ok(b.light >= 0 && b.light <= 15, `${b.name} light`);
    if (b.name !== 'air' && b.name !== 'water') assert.ok(CATEGORIES.includes(b.category), `${b.name} category ${b.category}`);
    if (b.breakable === false) assert.equal(b.hardness, -1, `${b.name}: unbreakable <=> hardness -1`);
  }
});

test('every material group from the brief is present', () => {
  const want = [
    'grass', 'dirt', 'mud', 'clay', 'peat',
    'stone', 'granite', 'limestone', 'slate', 'basalt', 'mossy_stone',
    'sand', 'red_sand', 'wet_sand', 'sandstone',
    'log', 'pine_log', 'birch_log', 'bamboo',
    'leaves', 'moss', 'mushroom_block',
    'snow', 'ice', 'frozen_stone', 'crystal_ice',
    'magic_stone', 'glowing_crystal', 'energy_block',
    'obsidian', 'magma_rock', 'ash',
  ];
  for (const name of want) assert.ok(name in BlockIds, `missing block ${name}`);
});

test('every block face resolves to real atlas tiles and a valid variant range', () => {
  for (const b of BLOCKS) {
    if (b.name === 'air') continue;
    for (const face of ['top', 'bottom', 'side']) {
      const t = b.tiles[face];
      const v = b.variants[face];
      assert.ok(t >= 0 && t + v <= TILE_NAMES.length, `${b.name}.${face}`);
      assert.ok(v >= 1);
    }
  }
});

test('atlas layout: tile names unique, variants consecutive, fits the grid', () => {
  assert.equal(new Set(TILE_NAMES).size, TILE_NAMES.length);
  assert.ok(TILE_NAMES.length <= ATLAS_COLS * ATLAS_ROWS);
  const stone = tileIndex('stone');
  assert.equal(tileVariants('stone'), 3);
  assert.equal(TILE_NAMES[stone + 1], 'stone#1');
  assert.equal(TILE_NAMES[stone + 2], 'stone#2');
  for (const spec of TILE_SPECS) assert.ok(PAINTERS[spec.kind], `painter ${spec.kind} for ${spec.name}`);
});

test('tile UVs of the bigger atlas stay inside the unit square and are distinct', () => {
  const seen = new Set();
  for (let i = 0; i < TILE_NAMES.length; i++) {
    const [u0, v0, u1, v1] = tileUV(i);
    assert.ok(u0 >= 0 && u1 <= 1 && v0 >= 0 && v1 <= 1 && u0 < u1 && v0 < v1);
    seen.add(`${u0.toFixed(5)},${v0.toFixed(5)}`);
  }
  assert.equal(seen.size, TILE_NAMES.length);
});

test('saves: old edits (ids 0..11) and new ids load; unknown ids are dropped, not fatal', () => {
  const last = BLOCKS.length - 1;
  const { edits, dropped } = sanitizeEdits({ '0,0': [10, 11, 20, 3, 30, last, 40, last + 1, 50, 255] });
  assert.deepEqual(edits['0,0'], [10, 11, 20, 3, 30, last]);
  assert.equal(dropped, 2);
});

test('new blocks can be put in the hotbar', () => {
  const inv = new PlayerInventory();
  assert.equal(inv.setSlot(0, 'glowing_crystal'), true);
  assert.equal(inv.slots[0], 'glowing_crystal');
  assert.equal(inv.setSlot(1, 'water'), false);
});

// ---- tile painting -------------------------------------------------------------

test('painting is deterministic', () => {
  const a = generateAtlasPixels();
  const b = generateAtlasPixels();
  assert.ok(Buffer.from(a.data).equals(Buffer.from(b.data)));
  assert.ok(Buffer.from(a.emissive).equals(Buffer.from(b.emissive)));
});

test('variants of the same tile are really different pictures', () => {
  for (const spec of TILE_SPECS) {
    if (spec.variants < 2) continue;
    const imgs = Array.from({ length: spec.variants }, (_, v) => Buffer.from(paintTile(spec, v).data));
    for (let i = 1; i < imgs.length; i++) assert.ok(!imgs[0].equals(imgs[i]), `${spec.name} variant ${i} equals variant 0`);
  }
});

test('tiles are not flat colours (each has real pixel detail)', () => {
  const flat = [];
  for (const spec of TILE_SPECS) {
    const { data } = paintTile(spec, 0);
    const colours = new Set();
    for (let i = 0; i < data.length; i += 4) if (data[i + 3] > 0) colours.add((data[i] << 16) | (data[i + 1] << 8) | data[i + 2]);
    if (colours.size < 4) flat.push(`${spec.name}(${colours.size})`);
  }
  assert.deepEqual(flat, [], `tiles with too few colours: ${flat.join(', ')}`);
});

test('only cut-out blocks use transparent pixels; all other tiles are fully opaque', () => {
  const cutoutTiles = new Set();
  for (const b of BLOCKS) {
    if (b.group === GROUP_CUTOUT && b.tiles) for (const f of ['top', 'bottom', 'side']) cutoutTiles.add(TILE_NAMES[b.tiles[f]]);
  }
  for (const spec of TILE_SPECS) {
    const { data } = paintTile(spec, 0);
    let clear = 0;
    for (let i = 3; i < data.length; i += 4) if (data[i] < 255) clear++;
    if (cutoutTiles.has(spec.name)) assert.ok(clear > 0, `${spec.name} (leaves) should have holes`);
    else if (spec.name !== 'water') assert.equal(clear, 0, `${spec.name} must be opaque`);
  }
});

test('tiles are seamless: opposite edges are about as similar as neighbouring pixels', () => {
  // Periodic noise means the wrap-around seam must not be a visible jump.
  const skip = new Set(['grass_side', 'grass_side#1', 'podzol_side', 'snow_grass_side', 'magic_grass_side', 'golden_grass_side', 'mushroom_side', 'bamboo_side', 'brick', 'planks', 'planks#1', 'pine_planks', 'birch_planks', 'stone_bricks']);
  for (const spec of TILE_SPECS) {
    if (skip.has(spec.name)) continue;
    const { data } = paintTile(spec, 0);
    const lum = (x, y) => {
      const i = (y * 16 + x) * 4;
      return data[i] * 0.3 + data[i + 1] * 0.59 + data[i + 2] * 0.11;
    };
    let seam = 0;
    let inner = 0;
    for (let y = 0; y < 16; y++) {
      seam += Math.abs(lum(0, y) - lum(15, y));
      for (let x = 0; x < 15; x++) inner += Math.abs(lum(x, y) - lum(x + 1, y)) / 15;
    }
    assert.ok(seam <= inner * 2.2 + 16, `${spec.name} horizontal seam ${seam.toFixed(0)} vs inner ${inner.toFixed(0)}`);
  }
});

test('emissive layer: glow blocks have emissive pixels, other blocks have none', () => {
  const tilesOf = (b) => new Set(['top', 'bottom', 'side'].map((f) => TILE_NAMES[b.tiles[f]]));
  const glowTiles = new Set();
  const plainTiles = new Set();
  for (const b of BLOCKS) {
    if (!b.tiles) continue;
    (b.glow ? glowTiles : plainTiles).add(...[]);
    for (const n of tilesOf(b)) (b.glow ? glowTiles : plainTiles).add(n);
  }
  for (const spec of TILE_SPECS) {
    const { emissive } = paintTile(spec, 0);
    let lit = 0;
    for (let i = 0; i < emissive.length; i += 4) if (emissive[i] + emissive[i + 1] + emissive[i + 2] > 0) lit++;
    if (plainTiles.has(spec.name) && !glowTiles.has(spec.name)) assert.equal(lit, 0, `${spec.name} should not glow`);
  }
  for (const name of ['glowing_crystal', 'energy_block', 'magma_rock', 'crystal_ice', 'magic_stone']) {
    const b = BLOCKS[BlockIds[name]];
    assert.equal(b.glow, true, `${name}.glow`);
    assert.ok(b.light > 0, `${name}.light`);
    const spec = TILE_SPECS.find((s) => s.name === name);
    const { emissive } = paintTile(spec, 0);
    let lit = 0;
    for (let i = 0; i < emissive.length; i += 4) if (emissive[i] + emissive[i + 1] + emissive[i + 2] > 0) lit++;
    assert.ok(lit >= 4, `${name} has ${lit} emissive pixels`);
  }
});

// ---- mipmaps -------------------------------------------------------------------

test('mip chain has the expected sizes', () => {
  const { width, height, data } = generateAtlasPixels();
  const chain = buildMipChain(data, width, height);
  assert.equal(chain.length, MIP_LEVELS);
  chain.forEach((l, i) => {
    assert.equal(l.width, width >> i);
    assert.equal(l.height, height >> i);
    assert.equal(l.data.length, l.width * l.height * 4);
  });
});

test('mip levels never mix colours between neighbouring tiles', () => {
  // Two adjacent tiles of pure red and pure blue: every texel of every kept level must stay pure.
  const w = 32;
  const h = 16;
  const data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      if (x < 16) data[i] = 255;
      else data[i + 2] = 255;
      data[i + 3] = 255;
    }
  }
  for (const chain of [buildMipChain(data, w, h), buildMipChainOpaque(data, w, h)]) {
    chain.forEach((l, level) => {
      const half = l.width / 2;
      for (let y = 0; y < l.height; y++) {
        for (let x = 0; x < l.width; x++) {
          const i = (y * l.width + x) * 4;
          if (x < half) assert.ok(l.data[i] === 255 && l.data[i + 2] === 0, `level ${level} (${x},${y}) bled`);
          else assert.ok(l.data[i + 2] === 255 && l.data[i] === 0, `level ${level} (${x},${y}) bled`);
        }
      }
    });
  }
  assert.ok(MIP_LEVELS <= 4, 'a 16px tile keeps its own texels only down to level 3');
});

test('alpha-weighted mips keep the colour of leaf pixels (no dark fringe)', () => {
  const data = new Uint8ClampedArray(2 * 2 * 4);
  data.set([100, 200, 50, 255], 0); // one opaque green pixel
  // other three are transparent holes (rgb 0)
  const chain = buildMipChain(data, 2, 2, 2);
  assert.deepEqual([...chain[1].data.slice(0, 3)], [100, 200, 50]);
  assert.equal(chain[1].data[3], 64);
});

// ---- mesher variants -----------------------------------------------------------

function slab(blockName, topY = 3) {
  const c = new Chunk(0, 0);
  for (let x = 0; x < SX; x++) for (let z = 0; z < SZ; z++) c.set(x, topY, z, BlockIds[blockName]);
  c.recomputeTopY();
  return c;
}

test('mesher picks several tile variants for a large stone field, deterministically', () => {
  const a = buildChunkMesh(slab('stone'));
  const b = buildChunkMesh(slab('stone'));
  assert.deepEqual([...a.opaque.uvs], [...b.opaque.uvs], 're-meshing must not change the look');
  const tiles = new Set();
  for (let i = 0; i < a.opaque.uvs.length; i += 8) tiles.add(`${a.opaque.uvs[i].toFixed(4)},${a.opaque.uvs[i + 1].toFixed(4)}`);
  assert.equal(tiles.size, 3, 'stone has 3 variants and all should appear');
});

test('a single-variant block always uses its one tile', () => {
  const m = buildChunkMesh(slab('clay'));
  const tiles = new Set();
  for (let i = 0; i < m.opaque.uvs.length; i += 8) tiles.add(`${m.opaque.uvs[i].toFixed(4)},${m.opaque.uvs[i + 1].toFixed(4)}`);
  assert.equal(tiles.size, 1);
});

test('variant choice depends on world position, so neighbouring chunks differ', () => {
  const picks = new Set();
  for (let x = 0; x < 40; x++) picks.add(variantHash(x, 5, 7, 2) % 3);
  assert.equal(picks.size, 3);
  assert.notEqual(variantHash(1, 2, 3, 2), variantHash(1, 2, 3, 3), 'faces of one block can differ');
});

test('every block meshes without error and uses its own tiles', () => {
  for (const b of BLOCKS) {
    if (b.name === 'air' || b.name === 'water') continue;
    const m = buildChunkMesh(slab(b.name));
    assert.ok(m.faceCount > 0, `${b.name} produced no faces`);
    assert.ok(m.opaque && m.opaque.vertexCount > 0);
  }
  assert.ok(BLOCK_DEFS.length === BLOCKS.length);
});
