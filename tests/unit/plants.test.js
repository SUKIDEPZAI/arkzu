import test from 'node:test';
import assert from 'node:assert/strict';
import { generatePlantPixels, PLANT_TILES, PLANT_TILE, PLANT_COLS, PLANT_ROWS } from '../../src/world/vegetation/PlantAtlas.js';
import { scatterPlants, STRIDE } from '../../src/world/vegetation/PlantScatter.js';
import { TerrainGenerator } from '../../src/world/TerrainGenerator.js';
import { Chunk, SX, SZ, voxelIndex } from '../../src/world/Chunk.js';
import { BlockIds } from '../../src/world/Voxel.js';
import { GRAPHICS_PRESETS } from '../../src/core/Config.js';

test('plant atlas: 16 tiles, each partly transparent and partly painted, deterministic', () => {
  const a = generatePlantPixels();
  const b = generatePlantPixels();
  assert.deepEqual(a.data, b.data);
  assert.equal(PLANT_TILES.length, PLANT_COLS * PLANT_ROWS);
  assert.equal(a.width, PLANT_COLS * PLANT_TILE);
  PLANT_TILES.forEach((name, i) => {
    const tx = (i % PLANT_COLS) * PLANT_TILE;
    const ty = Math.floor(i / PLANT_COLS) * PLANT_TILE;
    let opaque = 0;
    let bottomRow = 0;
    for (let y = 0; y < PLANT_TILE; y++) {
      for (let x = 0; x < PLANT_TILE; x++) {
        const alpha = a.data[((ty + y) * a.width + tx + x) * 4 + 3];
        assert.ok(alpha === 0 || alpha === 255, `${name}: soft alpha`);
        if (alpha === 255) {
          opaque++;
          if (y === PLANT_TILE - 1) bottomRow++;
        }
      }
    }
    assert.ok(opaque >= 12, `${name} is nearly empty (${opaque} px)`);
    assert.ok(opaque <= PLANT_TILE * PLANT_TILE * 0.6, `${name} is not a cut-out (${opaque} px)`);
    assert.ok(bottomRow >= 1, `${name} does not touch the ground`);
  });
});

function worldOf(seed) {
  const gen = new TerrainGenerator(seed);
  const chunks = new Map();
  const get = (cx, cz) => {
    const k = `${cx},${cz}`;
    if (!chunks.has(k)) {
      const c = new Chunk(cx, cz);
      gen.generateChunk(c);
      chunks.set(k, c);
    }
    return chunks.get(k);
  };
  const getVoxel = (x, y, z) => (y < 0 || y >= 64 ? 0 : get(Math.floor(x / SX), Math.floor(z / SZ)).voxels[voxelIndex(x - Math.floor(x / SX) * SX, y, z - Math.floor(z / SZ) * SZ)]);
  return { gen, get, getVoxel };
}

test('plant scatter: deterministic, plants stand on grass with air above, tiles valid', () => {
  const w = worldOf(2024);
  let total = 0;
  const seenTiles = new Set();
  for (let cx = -2; cx <= 2; cx++) {
    for (let cz = -2; cz <= 2; cz++) {
      const chunk = w.get(cx, cz);
      const a = scatterPlants(chunk, 2024, w.getVoxel);
      const b = scatterPlants(chunk, 2024, w.getVoxel);
      assert.deepEqual(a, b);
      assert.equal(a.length % STRIDE, 0);
      for (let i = 0; i < a.length; i += STRIDE) {
        total++;
        const x = a[i], y = a[i + 1], z = a[i + 2], tile = a[i + 3];
        seenTiles.add(tile);
        assert.ok(Number.isInteger(tile) && tile >= 0 && tile < PLANT_TILES.length);
        assert.ok(x >= chunk.cx * SX - 0.01 && x <= chunk.cx * SX + SX + 0.01, 'plant outside its chunk (x)');
        assert.ok(z >= chunk.cz * SZ - 0.01 && z <= chunk.cz * SZ + SZ + 0.01, 'plant outside its chunk (z)');
        assert.equal(w.getVoxel(Math.floor(x), y, Math.floor(z)), BlockIds.air, 'plant inside a block');
        assert.notEqual(w.getVoxel(Math.floor(x), y - 1, Math.floor(z)), BlockIds.air, 'plant floating');
        assert.ok(a[i + 8] >= 0 && a[i + 8] < 1);
      }
    }
  }
  assert.ok(total > 500, `too few plants: ${total}`);
  assert.ok(seenTiles.size >= 6, `only ${seenTiles.size} plant kinds appeared`);
});

test('plant scatter: a different seed gives a different meadow; digging the ground removes the plant', () => {
  const w = worldOf(7);
  const chunk = w.get(0, 0);
  const a = scatterPlants(chunk, 7, w.getVoxel);
  const b = scatterPlants(chunk, 8, w.getVoxel);
  assert.notDeepEqual(a, b);
  // Cover the ground under the first plant: it must vanish.
  const x = Math.floor(a[0]);
  const y = a[1];
  const z = Math.floor(a[2]);
  chunk.voxels[voxelIndex(x - chunk.cx * SX, y, z - chunk.cz * SZ)] = BlockIds.stone;
  const c = scatterPlants(chunk, 7, w.getVoxel);
  for (let i = 0; i < c.length; i += STRIDE) assert.ok(!(Math.floor(c[i]) === x && Math.floor(c[i + 2]) === z), 'plant survived a block placed on it');
});

test('plant scatter: reeds appear next to water on sand', () => {
  const w = worldOf(31337);
  let reeds = 0;
  for (let cx = -6; cx <= 6; cx++) {
    for (let cz = -6; cz <= 6; cz++) {
      const a = scatterPlants(w.get(cx, cz), 31337, w.getVoxel);
      for (let i = 0; i < a.length; i += STRIDE) if (a[i + 3] === PLANT_TILES.indexOf('reed')) reeds++;
    }
  }
  assert.ok(reeds > 0, 'no reeds in a 169-chunk sample');
});

test('graphics presets define vegetation quality, thinner on lower presets', () => {
  const { low, medium, high } = GRAPHICS_PRESETS;
  for (const p of [low, medium, high]) {
    assert.ok(p.vegetation.radius >= 1 && p.vegetation.density > 0 && p.vegetation.density <= 1 && p.vegetation.maxInstances > 0);
  }
  assert.ok(low.vegetation.density < medium.vegetation.density && medium.vegetation.density <= high.vegetation.density);
  assert.ok(low.vegetation.radius < high.vegetation.radius);
  assert.equal(low.vegetation.wind, false);
});
