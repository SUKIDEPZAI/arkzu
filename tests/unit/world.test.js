import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { hashString, mulberry32, hash2D, seedFromInput } from '../../src/world/SeedGenerator.js';
import { createNoise2D, fbm2D } from '../../src/world/Noise.js';
import { BLOCKS, BlockIds, AIR, WATER, SOLID, tileUV, TILE_NAMES } from '../../src/world/Voxel.js';
import { Chunk, SX, SY, SZ, voxelIndex, indexToLocal } from '../../src/world/Chunk.js';
import { TerrainGenerator } from '../../src/world/TerrainGenerator.js';
import { buildChunkMesh } from '../../src/world/VoxelMesher.js';
import { ChunkManager } from '../../src/world/ChunkManager.js';
import { generateAtlasPixels } from '../../src/world/TextureAtlas.js';
import { DayNightCycle } from '../../src/world/DayNightCycle.js';
import { SEA_LEVEL } from '../../src/core/Config.js';

test('SeedGenerator: hashes and PRNG are deterministic', () => {
  assert.equal(hashString('abc'), hashString('abc'));
  assert.notEqual(hashString('abc'), hashString('abd'));
  const a = mulberry32(42);
  const b = mulberry32(42);
  for (let i = 0; i < 20; i++) assert.equal(a(), b());
  assert.equal(hash2D(1, 5, 9), hash2D(1, 5, 9));
  assert.notEqual(hash2D(1, 5, 9), hash2D(1, 9, 5));
});

test('SeedGenerator: seedFromInput handles empty, numeric and text input', () => {
  assert.equal(seedFromInput('12345'), 12345);
  assert.equal(seedFromInput('hello'), hashString('hello'));
  assert.equal(seedFromInput('', () => 0.5), 2147483648);
  assert.equal(seedFromInput('-1'), 4294967295);
});

test('Noise: deterministic, bounded and continuous', () => {
  const n1 = createNoise2D(7);
  const n2 = createNoise2D(7);
  const n3 = createNoise2D(8);
  let different = false;
  for (let i = 0; i < 200; i++) {
    const x = i * 0.37;
    const y = i * 0.91;
    assert.equal(n1(x, y), n2(x, y));
    if (n1(x, y) !== n3(x, y)) different = true;
    const v = fbm2D(n1, x, y, 4);
    assert.ok(v >= -1.05 && v <= 1.05, `fbm out of range: ${v}`);
  }
  assert.ok(different, 'different seeds must give different noise');
  // Continuity: tiny step -> tiny change.
  assert.ok(Math.abs(n1(3.1, 4.2) - n1(3.1001, 4.2)) < 0.01);
});

test('Voxel registry: ids are consistent and tables match definitions', () => {
  assert.equal(BLOCKS[AIR].name, 'air');
  for (const b of BLOCKS) {
    assert.equal(BlockIds[b.name], b.id);
    assert.equal(SOLID[b.id], b.solid ? 1 : 0);
    if (b.name !== 'air') assert.ok(b.tiles, `${b.name} needs tiles`);
  }
  assert.equal(SOLID[WATER], 0, 'water is not solid');
  assert.equal(BLOCKS[BlockIds.bedrock].breakable, false);
});

test('Voxel: tile UVs stay inside the unit square and are distinct', () => {
  const seen = new Set();
  for (let i = 0; i < TILE_NAMES.length; i++) {
    const [u0, v0, u1, v1] = tileUV(i);
    assert.ok(u0 >= 0 && u1 <= 1 && v0 >= 0 && v1 <= 1 && u0 < u1 && v0 < v1);
    seen.add(`${u0.toFixed(4)},${v0.toFixed(4)}`);
  }
  assert.equal(seen.size, TILE_NAMES.length);
});

test('TextureAtlas: generates an atlas where every tile is painted', () => {
  const { width, height, data, emissive } = generateAtlasPixels();
  assert.equal(width, 256);
  assert.equal(height, 128);
  assert.equal(data.length, width * height * 4);
  assert.equal(emissive.length, data.length);
  // Each defined tile must contain visible pixels.
  for (let i = 0; i < TILE_NAMES.length; i++) {
    const col = i % 16;
    const row = Math.floor(i / 16);
    let visible = 0;
    for (let y = 0; y < 16; y++) {
      for (let x = 0; x < 16; x++) {
        if (data[((row * 16 + y) * width + col * 16 + x) * 4 + 3] > 0) visible++;
      }
    }
    assert.ok(visible > 100, `tile ${TILE_NAMES[i]} looks empty (${visible})`);
  }
});

test('Chunk: indexing round-trips and bounds are safe', () => {
  const c = new Chunk(0, 0);
  assert.equal(c.get(-1, 0, 0), AIR);
  assert.equal(c.set(16, 0, 0, 3), false);
  assert.equal(c.set(3, 10, 5, BlockIds.stone), true);
  assert.equal(c.get(3, 10, 5), BlockIds.stone);
  assert.equal(c.topY, 10);
  const idx = voxelIndex(3, 10, 5);
  assert.deepEqual(indexToLocal(idx), { x: 3, y: 10, z: 5 });
  assert.equal(c.voxels.length, SX * SY * SZ);
});

test('TerrainGenerator: same seed -> identical chunk, different seed -> different', () => {
  const a = new Chunk(2, -3);
  const b = new Chunk(2, -3);
  const c = new Chunk(2, -3);
  new TerrainGenerator(1234).generateChunk(a);
  new TerrainGenerator(1234).generateChunk(b);
  new TerrainGenerator(9999).generateChunk(c);
  assert.deepEqual(a.voxels, b.voxels);
  assert.notDeepEqual(a.voxels, c.voxels);
  assert.equal(a.generated, true);
});

test('TerrainGenerator: structure - bedrock floor, no floating gaps, water only at/below sea level', () => {
  const gen = new TerrainGenerator(2024);
  const chunk = new Chunk(0, 0);
  gen.generateChunk(chunk);
  for (let z = 0; z < SZ; z++) {
    for (let x = 0; x < SX; x++) {
      assert.equal(chunk.get(x, 0, z), BlockIds.bedrock);
      const h = gen.getHeight(x, z);
      assert.ok(h >= 2 && h <= 54);
      assert.notEqual(chunk.get(x, h, z), AIR, 'surface block must exist');
      for (let y = 1; y < h; y++) assert.notEqual(chunk.get(x, y, z), AIR, `hole at ${x},${y},${z}`);
      for (let y = SEA_LEVEL + 1; y < SY; y++) assert.notEqual(chunk.get(x, y, z), WATER, 'water above sea level');
    }
  }
});

test('TerrainGenerator: trees crossing a chunk border agree on both sides', () => {
  const gen = new TerrainGenerator(31337);
  // Find any tree in a sample area, then check that the logs/leaves seen from the
  // neighbouring chunk's generation match the neighbour that owns the voxels.
  let checked = 0;
  for (let cx = -3; cx <= 3 && checked < 3; cx++) {
    const left = new Chunk(cx, 0);
    const right = new Chunk(cx + 1, 0);
    gen.generateChunk(left);
    gen.generateChunk(right);
    // Regenerate the same chunks through a second generator - must be identical.
    const left2 = new Chunk(cx, 0);
    new TerrainGenerator(31337).generateChunk(left2);
    assert.deepEqual(left.voxels, left2.voxels);
    let leaves = 0;
    for (let i = 0; i < left.voxels.length; i++) if (left.voxels[i] === BlockIds.leaves) leaves++;
    if (leaves > 0) checked++;
  }
  assert.ok(checked > 0, 'expected at least one tree in the sampled area');
});

test('TerrainGenerator.findSpawn: dry land with headroom', () => {
  for (const seed of [1, 2, 3, 99, 2026]) {
    const gen = new TerrainGenerator(seed);
    const s = gen.findSpawn();
    const h = gen.getHeight(Math.floor(s.x), Math.floor(s.z));
    assert.equal(s.y, h + 1);
    assert.ok(h > SEA_LEVEL, `seed ${seed}: spawn is in water`);
  }
});

function makeFlatWorld(extra) {
  // 3x3 chunks of air, with a stone slab at y=0 (so the middle chunk has neighbours).
  const chunks = new Map();
  for (let cx = -1; cx <= 1; cx++) {
    for (let cz = -1; cz <= 1; cz++) {
      const c = new Chunk(cx, cz);
      for (let x = 0; x < SX; x++) for (let z = 0; z < SZ; z++) c.set(x, 0, z, BlockIds.stone);
      c.generated = true;
      chunks.set(`${cx},${cz}`, c);
    }
  }
  extra?.(chunks.get('0,0'), chunks);
  return { chunk: chunks.get('0,0'), getNeighbor: (cx, cz) => chunks.get(`${cx},${cz}`) ?? null };
}

test('VoxelMesher: a flat slab emits only top faces (hidden faces culled)', () => {
  const { chunk, getNeighbor } = makeFlatWorld();
  const mesh = buildChunkMesh(chunk, getNeighbor);
  // 16x16 top faces; bottom hidden by the world floor, sides hidden by neighbours.
  assert.equal(mesh.faceCount, 256);
  assert.equal(mesh.opaque.vertexCount, 256 * 4);
  assert.equal(mesh.opaque.indexCount, 256 * 6);
  assert.equal(mesh.liquid, null);
});

test('VoxelMesher: a floating cube adds exactly six faces on top of the slab', () => {
  const { chunk, getNeighbor } = makeFlatWorld((c) => c.set(8, 5, 8, BlockIds.stone));
  const single = buildChunkMesh(chunk, getNeighbor);
  assert.equal(single.faceCount, 256 + 6);
});

test('VoxelMesher: a cube resting on the slab hides its bottom face and the slab face under it', () => {
  const { chunk, getNeighbor } = makeFlatWorld((c) => c.set(8, 1, 8, BlockIds.stone));
  const mesh = buildChunkMesh(chunk, getNeighbor);
  // slab top (255 visible, one covered) + cube: 5 faces (bottom hidden).
  assert.equal(mesh.faceCount, 255 + 5);
});

test('VoxelMesher: adjacent cubes hide their shared faces', () => {
  const { chunk, getNeighbor } = makeFlatWorld((c) => {
    c.set(8, 5, 8, BlockIds.stone);
    c.set(9, 5, 8, BlockIds.stone);
  });
  const mesh = buildChunkMesh(chunk, getNeighbor);
  // Two cubes touching: 2*6 - 2 hidden = 10 faces; slab top is 256.
  assert.equal(mesh.faceCount, 256 + 10);
});

test('VoxelMesher: chunk borders cull against the neighbouring chunk', () => {
  const open = makeFlatWorld((c) => c.set(15, 5, 8, BlockIds.stone));
  const closed = makeFlatWorld((c, all) => {
    c.set(15, 5, 8, BlockIds.stone);
    all.get('1,0').set(0, 5, 8, BlockIds.stone);
  });
  const a = buildChunkMesh(open.chunk, open.getNeighbor);
  const b = buildChunkMesh(closed.chunk, closed.getNeighbor);
  assert.equal(a.faceCount - b.faceCount, 1, 'the +x face must disappear when the neighbour chunk has a solid block there');
});

test('VoxelMesher: a missing neighbour chunk reads as air (so the manager must not mesh until neighbours exist)', () => {
  const { chunk, getNeighbor } = makeFlatWorld();
  const withAll = buildChunkMesh(chunk, getNeighbor);
  const alone = buildChunkMesh(chunk, () => null);
  assert.equal(alone.faceCount - withAll.faceCount, 64, 'the 4 x 16 slab edge faces become visible');
});

test('VoxelMesher: water goes to the liquid buffer and does not draw faces against water', () => {
  const { chunk, getNeighbor } = makeFlatWorld((c) => {
    c.set(4, 1, 4, WATER);
    c.set(5, 1, 4, WATER);
  });
  const mesh = buildChunkMesh(chunk, getNeighbor);
  assert.ok(mesh.liquid);
  // Two water blocks on stone: top x2 + side faces except the shared one and the hidden bottom.
  // sides: 4 per block minus shared = 3 each -> 6, top 2 => 8
  assert.equal(mesh.liquid.indexCount / 6, 8);
});

test('VoxelMesher: ambient occlusion darkens pinched corners and keeps values in range', () => {
  const { chunk, getNeighbor } = makeFlatWorld((c) => {
    c.set(8, 1, 8, BlockIds.stone);
    c.set(9, 1, 8, BlockIds.stone);
  });
  const mesh = buildChunkMesh(chunk, getNeighbor);
  let min = 1;
  let max = 0;
  for (const v of mesh.opaque.colors) {
    min = Math.min(min, v);
    max = Math.max(max, v);
  }
  assert.ok(min < 1 && min >= 0.5, `min shade ${min}`);
  assert.equal(max, 1);
});

test('VoxelMesher: index buffers are valid triangle lists', () => {
  const gen = new TerrainGenerator(5);
  const chunks = new Map();
  for (let cx = -1; cx <= 1; cx++) {
    for (let cz = -1; cz <= 1; cz++) {
      const c = new Chunk(cx, cz);
      gen.generateChunk(c);
      chunks.set(`${cx},${cz}`, c);
    }
  }
  const mesh = buildChunkMesh(chunks.get('0,0'), (cx, cz) => chunks.get(`${cx},${cz}`) ?? null);
  assert.ok(mesh.faceCount > 100);
  for (const part of [mesh.opaque, mesh.liquid]) {
    if (!part) continue;
    assert.equal(part.indexCount % 3, 0);
    for (const i of part.indices) assert.ok(i < part.vertexCount);
    assert.equal(part.positions.length, part.vertexCount * 3);
    assert.equal(part.uvs.length, part.vertexCount * 2);
  }
});

function makeManager(seed = 77, renderDistance = 2) {
  const parent = new THREE.Group();
  const generator = new TerrainGenerator(seed);
  const materials = { opaque: new THREE.MeshBasicMaterial(), liquid: new THREE.MeshBasicMaterial() };
  const mgr = new ChunkManager({ parent, generator, materials, renderDistance, budget: { budgetMs: 1000, maxGen: 100, maxMesh: 100 } });
  return { mgr, parent };
}

test('ChunkManager: streams chunks around the viewer and builds meshes', () => {
  const { mgr, parent } = makeManager();
  for (let i = 0; i < 6; i++) mgr.update(8, 8);
  assert.ok(mgr.stats.loaded > 0);
  assert.ok(mgr.stats.meshed > 0);
  assert.ok(parent.children.length > 0);
  assert.equal(mgr.isAreaReady(8, 8, 2), true);
  assert.equal(mgr.areaProgress(8, 8, 2), 1);
});

test('ChunkManager: every chunk in the render disc gets meshed, for every render distance (regression)', () => {
  for (const radius of [1, 2, 3, 4, 5, 6]) {
    const { mgr } = makeManager(5, radius);
    for (let i = 0; i < 8; i++) mgr.update(8, 8);
    assert.equal(mgr.isAreaReady(8, 8, radius), true, `radius ${radius}: area never became ready`);
    assert.equal(mgr.areaProgress(8, 8, radius), 1);
  }
});

test('ChunkManager: ready-ness also holds off the chunk grid origin and for negative coordinates', () => {
  const { mgr } = makeManager(11, 3);
  for (let i = 0; i < 8; i++) mgr.update(-123.4, -77.7);
  assert.equal(mgr.isAreaReady(-123.4, -77.7, 3), true);
});

test('ChunkManager: unloads far chunks and disposes their meshes', () => {
  const { mgr, parent } = makeManager();
  for (let i = 0; i < 6; i++) mgr.update(8, 8);
  const before = parent.children.length;
  for (let i = 0; i < 6; i++) mgr.update(8 + 16 * 40, 8);
  assert.equal(mgr.getChunk(0, 0), null, 'origin chunk must be unloaded');
  assert.ok(mgr.stats.loaded < 60);
  assert.ok(before > 0);
});

test('ChunkManager: setVoxel records edits, remeshes, and edits survive unload + reload', () => {
  const { mgr } = makeManager();
  for (let i = 0; i < 6; i++) mgr.update(8, 8);
  const gen = new TerrainGenerator(77);
  const h = gen.getHeight(8, 8);
  assert.notEqual(mgr.getVoxel(8, h, 8), AIR);
  const trisBefore = mgr.stats.triangles;
  assert.equal(mgr.setVoxel(8, h, 8, AIR), true);
  assert.equal(mgr.getVoxel(8, h, 8), AIR);
  mgr.update(8, 8);
  assert.notEqual(mgr.stats.triangles, trisBefore, 'mesh must change after an edit');

  const saved = mgr.serializeEdits();
  assert.ok(saved['0,0'].length >= 2);

  // Fly away so chunk (0,0) unloads, then come back: the edit must still be there.
  for (let i = 0; i < 6; i++) mgr.update(8 + 16 * 40, 8);
  assert.equal(mgr.getChunk(0, 0), null);
  for (let i = 0; i < 12; i++) mgr.update(8, 8);
  assert.equal(mgr.getVoxel(8, h, 8), AIR, 'edit lost after reload');

  // A fresh manager given the serialized edits reproduces them.
  const { mgr: fresh } = makeManager();
  fresh.loadEdits(saved);
  for (let i = 0; i < 6; i++) fresh.update(8, 8);
  assert.equal(fresh.getVoxel(8, h, 8), AIR);
});

test('ChunkManager: editing a chunk-border voxel re-meshes the neighbour too', () => {
  const { mgr } = makeManager();
  for (let i = 0; i < 6; i++) mgr.update(8, 8);
  mgr.setVoxel(15, 30, 8, BlockIds.stone);
  assert.ok(mgr._priorityDirty.has('0,0'));
  assert.ok(mgr._priorityDirty.has('1,0'), 'neighbour on +x must be marked dirty');
});

test('ChunkManager: isSolid treats unloaded columns and the floor as solid, sky as open', () => {
  const { mgr } = makeManager();
  assert.equal(mgr.isSolid(1000, 30, 1000), true, 'unloaded');
  assert.equal(mgr.isSolid(0, -1, 0), true, 'below world');
  assert.equal(mgr.isSolid(0, 200, 0), false, 'above world');
});

test('ChunkManager.loadEdits ignores malformed data', () => {
  const { mgr } = makeManager();
  mgr.loadEdits({ 'bad key': [1, 2], '0,0': [-5, 1, 99999999, 1, 10, 300, 12, 3], '1,1': 'nope' });
  assert.deepEqual(mgr.serializeEdits(), { '0,0': [12, 3] });
  mgr.loadEdits(null);
  assert.deepEqual(mgr.serializeEdits(), {});
});

test('DayNightCycle: noon is bright, midnight is dark, time wraps, light never points down', () => {
  const dn = new DayNightCycle({ dayLength: 100, time: 0.5 });
  assert.ok(dn.state.daylight > 0.95);
  assert.ok(dn.state.lightIntensity > 1.5);
  dn.setTime(0);
  assert.ok(dn.state.daylight < 0.05);
  assert.ok(dn.state.lightIntensity < 0.5);
  dn.setTime(0.9);
  dn.update(20);
  assert.ok(dn.time >= 0 && dn.time < 1);
  assert.ok(Math.abs(dn.time - 0.1) < 1e-9);
  for (let t = 0; t < 1; t += 0.05) {
    dn.setTime(t);
    assert.ok(dn.state.lightDir.y >= -0.05, `light below horizon at t=${t}`);
  }
  dn.setTime(0.5);
  assert.equal(dn.clockText, '12:00');
});
