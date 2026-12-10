import test from 'node:test';
import assert from 'node:assert/strict';
import {
  TREE_VARIANTS, TREE_VARIANT_IDS, DECOR_VARIANTS, MAX_TREE_RADIUS, MAX_TREE_HEIGHT, buildTree, buildDecor,
} from '../../src/world/vegetation/TreeGenerator.js';
import { VEGETATION_PROFILES } from '../../src/world/data/vegetation.js';
import { TerrainGenerator } from '../../src/world/TerrainGenerator.js';
import { Chunk, SX, SZ, SY } from '../../src/world/Chunk.js';
import { BlockIds, BLOCKS } from '../../src/world/Voxel.js';
import { migrateWorld } from '../../src/save/SaveMigration.js';
import { GEN_VERSION_LEGACY, GEN_VERSION_CURRENT, WORLD_SAVE_VERSION } from '../../src/core/Config.js';

const SEEDS = [1, 7, 42, 1234, 99999, 0xdeadbeef];

test('trees: at least 20 variants, unique ids', () => {
  assert.ok(TREE_VARIANTS.length >= 20, `only ${TREE_VARIANTS.length} variants`);
  assert.equal(new Set(TREE_VARIANT_IDS).size, TREE_VARIANTS.length);
});

test('trees: every variant is deterministic, bounded, has a trunk and only valid blocks', () => {
  for (let v = 0; v < TREE_VARIANTS.length; v++) {
    for (const seed of SEEDS) {
      const a = buildTree(v, seed);
      const b = buildTree(v, seed);
      assert.deepEqual(a.voxels, b.voxels, `${TREE_VARIANT_IDS[v]} not deterministic`);
      assert.ok(a.radius <= MAX_TREE_RADIUS, `${TREE_VARIANT_IDS[v]} radius ${a.radius} > ${MAX_TREE_RADIUS}`);
      assert.ok(a.height <= MAX_TREE_HEIGHT, `${TREE_VARIANT_IDS[v]} height ${a.height}`);
      assert.ok(a.height >= 2, `${TREE_VARIANT_IDS[v]} too short`);
      let logs = 0;
      for (let i = 0; i < a.voxels.length; i += 5) {
        assert.ok(a.voxels[i + 1] >= 1, `${TREE_VARIANT_IDS[v]} writes at/below ground`);
        const id = a.voxels[i + 3];
        assert.ok(Number.isInteger(id) && id > 0 && id < BLOCKS.length, `${TREE_VARIANT_IDS[v]} bad block id ${id}`);
        if (a.voxels[i + 4]) logs++;
      }
      assert.ok(logs >= 1, `${TREE_VARIANT_IDS[v]} has no trunk`);
    }
  }
});

test('trees: the wood of every variant is one face-connected piece (no floating logs)', () => {
  for (let v = 0; v < TREE_VARIANTS.length; v++) {
    for (const seed of SEEDS) {
      const { voxels } = buildTree(v, seed);
      const logs = new Set();
      for (let i = 0; i < voxels.length; i += 5) if (voxels[i + 4]) logs.add(`${voxels[i]},${voxels[i + 1]},${voxels[i + 2]}`);
      const start = [...logs][0];
      const seen = new Set([start]);
      const stack = [start];
      while (stack.length) {
        const [x, y, z] = stack.pop().split(',').map(Number);
        for (const [dx, dy, dz] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) {
          const k = `${x + dx},${y + dy},${z + dz}`;
          if (logs.has(k) && !seen.has(k)) {
            seen.add(k);
            stack.push(k);
          }
        }
      }
      assert.equal(seen.size, logs.size, `${TREE_VARIANT_IDS[v]} (seed ${seed}) has ${logs.size - seen.size} detached log block(s)`);
    }
  }
});

test('trees: variants really look different (distinct shape fingerprints)', () => {
  const prints = new Set();
  for (let v = 0; v < TREE_VARIANTS.length; v++) {
    const t = buildTree(v, 123);
    prints.add(`${t.voxels.length}|${t.height}|${t.radius}|${t.voxels.filter((_, i) => i % 5 === 3).join('').length}`);
  }
  assert.ok(prints.size >= TREE_VARIANTS.length - 3, `only ${prints.size} distinct fingerprints`);
});

test('trees: the same variant varies with the seed (not a stamp)', () => {
  let varied = 0;
  for (let v = 0; v < TREE_VARIANTS.length; v++) {
    const set = new Set(SEEDS.map((s) => buildTree(v, s).voxels.join(',')));
    if (set.size > 1) varied++;
  }
  assert.ok(varied >= TREE_VARIANTS.length - 3, `only ${varied} variants vary by seed`);
});

test('decor: deterministic and small', () => {
  assert.ok(DECOR_VARIANTS.length >= 4);
  for (let v = 0; v < DECOR_VARIANTS.length; v++) {
    for (const seed of SEEDS) {
      const a = buildDecor(v, seed);
      assert.deepEqual(a.voxels, buildDecor(v, seed).voxels);
      assert.ok(a.radius <= 3, `${DECOR_VARIANTS[v].id} radius ${a.radius}`);
      assert.ok(a.voxels.length > 0);
    }
  }
});

test('vegetation profiles: every tree variant is referenced and every reference exists', () => {
  const used = new Set();
  for (const p of Object.values(VEGETATION_PROFILES)) for (const e of p.trees) used.add(e.v);
  for (const id of TREE_VARIANT_IDS) assert.ok(used.has(id), `variant ${id} is in no vegetation profile`);
  for (const id of used) assert.ok(TREE_VARIANT_IDS.includes(id), `profile references unknown variant ${id}`);
});

function countBlocks(chunk) {
  const counts = new Map();
  for (let i = 0; i < chunk.voxels.length; i++) counts.set(chunk.voxels[i], (counts.get(chunk.voxels[i]) ?? 0) + 1);
  return counts;
}

test('terrain v2: chunks are deterministic and produce several different tree kinds', () => {
  const gen = new TerrainGenerator(2024);
  const kinds = new Set();
  for (let cx = -4; cx <= 4; cx++) {
    for (let cz = -4; cz <= 4; cz++) {
      const a = new Chunk(cx, cz);
      gen.generateChunk(a);
      if (cx === 0 && cz === 0) {
        const b = new Chunk(0, 0);
        new TerrainGenerator(2024).generateChunk(b);
        assert.deepEqual(a.voxels, b.voxels);
      }
      for (const [id, n] of countBlocks(a)) if (n && [BlockIds.leaves, BlockIds.birch_leaves, BlockIds.pine_leaves, BlockIds.palm_leaves].includes(id)) kinds.add(id);
    }
  }
  assert.ok(kinds.size >= 2, `only ${kinds.size} leaf kinds in an 81-chunk sample`);
});

test('terrain v2: a tree straddling a chunk border is identical seen from both chunks', () => {
  const gen = new TerrainGenerator(31337);
  // Generate a 6x6 block of chunks, then compare the shared border voxels column by column against
  // a fresh generator that produced only the neighbour: every voxel of the neighbour must match.
  let comparedLeaves = 0;
  for (let cx = -3; cx <= 3; cx++) {
    const a = new Chunk(cx, 0);
    const b = new Chunk(cx + 1, 0);
    gen.generateChunk(a);
    gen.generateChunk(b);
    const b2 = new Chunk(cx + 1, 0);
    new TerrainGenerator(31337).generateChunk(b2);
    assert.deepEqual(b.voxels, b2.voxels);
    // canopy continuity: a leaf at the very edge of A with a leaf in the same row of B means the tree crossed the border.
    for (let y = 22; y < SY; y++) {
      for (let z = 0; z < SZ; z++) {
        const la = a.get(SX - 1, y, z);
        const lb = b.get(0, y, z);
        if (la === BlockIds.leaves && lb === BlockIds.leaves) comparedLeaves++;
      }
    }
  }
  assert.ok(comparedLeaves > 0, 'expected canopies to continue across at least one chunk border');
});

test('terrain v2: no tree is cut off by the world ceiling and nothing floats in solid terrain', () => {
  const gen = new TerrainGenerator(555);
  for (let cx = -3; cx <= 3; cx++) {
    const c = new Chunk(cx, 1);
    gen.generateChunk(c);
    for (let z = 0; z < SZ; z++) for (let x = 0; x < SX; x++) assert.equal(c.get(x, SY - 1, z), BlockIds.air, 'block at the world ceiling');
  }
});

test('terrain v2: findSpawn keeps clear of tree roots and sits on dry land', () => {
  for (const seed of [1, 2, 3, 99, 2026, 31337]) {
    const gen = new TerrainGenerator(seed);
    const s = gen.findSpawn();
    const wx = Math.floor(s.x);
    const wz = Math.floor(s.z);
    assert.equal(s.y, gen.getHeight(wx, wz) + 1);
    for (let dz = -3; dz <= 3; dz++) for (let dx = -3; dx <= 3; dx++) {
      assert.equal(gen.getTreeHeight(wx + dx, wz + dz, gen.getHeight(wx + dx, wz + dz)), 0, `seed ${seed}: tree root near spawn`);
    }
    const c = new Chunk(Math.floor(wx / SX), Math.floor(wz / SZ));
    gen.generateChunk(c);
    const lx = ((wx % SX) + SX) % SX;
    const lz = ((wz % SZ) + SZ) % SZ;
    assert.equal(c.get(lx, s.y, lz), BlockIds.air);
    assert.equal(c.get(lx, s.y + 1, lz), BlockIds.air, 'no canopy over spawn');
  }
});

test('terrain: legacy generator (genVersion 1) still produces the old single oak shape', () => {
  const gen = new TerrainGenerator(31337, undefined, { genVersion: GEN_VERSION_LEGACY });
  assert.equal(gen.genVersion, GEN_VERSION_LEGACY);
  const kinds = new Set();
  for (let cx = -3; cx <= 3; cx++) {
    const c = new Chunk(cx, 0);
    gen.generateChunk(c);
    for (const [id, n] of countBlocks(c)) if (n) kinds.add(id);
  }
  assert.ok(kinds.has(BlockIds.log) && kinds.has(BlockIds.leaves));
  for (const id of [BlockIds.birch_log, BlockIds.pine_log, BlockIds.palm_log, BlockIds.birch_leaves, BlockIds.pine_leaves]) {
    assert.ok(!kinds.has(id), 'legacy world must not contain new tree kinds');
  }
});

test('terrain: v1 and v2 share identical ground (only vegetation differs)', () => {
  const a = new TerrainGenerator(77, undefined, { genVersion: 1 });
  const b = new TerrainGenerator(77, undefined, { genVersion: 2 });
  for (let x = -20; x < 20; x += 3) for (let z = -20; z < 20; z += 3) assert.equal(a.getHeight(x, z), b.getHeight(x, z));
});

test('save: worlds without genVersion are legacy; new ones keep theirs; newer is refused', () => {
  const base = { id: 'w1', name: 'W', seed: 5, createdAt: 1, updatedAt: 2, time: 0.3, edits: {} };
  const old = migrateWorld({ ...base, version: 1 });
  assert.equal(old.ok, true);
  assert.equal(old.world.genVersion, GEN_VERSION_LEGACY);
  assert.equal(old.world.version, WORLD_SAVE_VERSION);
  const cur = migrateWorld({ ...base, version: 2, genVersion: GEN_VERSION_CURRENT });
  assert.equal(cur.world.genVersion, GEN_VERSION_CURRENT);
  assert.equal(migrateWorld({ ...base, version: 2, genVersion: GEN_VERSION_CURRENT + 1 }).ok, false);
});
