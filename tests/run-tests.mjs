// Test logic thuần (không cần trình duyệt/three): noise, địa hình, mesher, raycast, va chạm, validate settings.
import assert from 'node:assert/strict';
import { CONFIG } from '../src/core/Config.js';
import { Chunk } from '../src/world/Chunk.js';
import { TerrainGenerator } from '../src/world/TerrainGenerator.js';
import { buildChunkMeshData } from '../src/world/VoxelMesher.js';
import { BLOCK } from '../src/world/Voxel.js';
import { castRay } from '../src/engine/Raycast.js';
import { moveWithCollision } from '../src/engine/Collision.js';
import { SettingsManager } from '../src/save/SettingsManager.js';

let pass = 0;
const test = (name, fn) => { try { fn(); pass++; console.log('✓', name); } catch (e) { console.error('✗', name, '\n ', e.message); process.exitCode = 1; } };
const { sizeX: X, sizeY: Y, sizeZ: Z } = CONFIG.chunk;

// Thế giới phẳng nhỏ: sàn đá ở y<=9
const flat = (x, y) => (y <= 9 ? BLOCK.STONE : BLOCK.AIR);

test('terrain xác định theo seed', () => {
  const a = new Chunk(0, 0), b = new Chunk(0, 0), c = new Chunk(0, 0);
  new TerrainGenerator(42).generate(a); new TerrainGenerator(42).generate(b); new TerrainGenerator(43).generate(c);
  assert.deepEqual(a.data, b.data);
  assert.notDeepEqual(a.data, c.data);
});
test('mesher: 1 khối đơn → 6 mặt, 24 đỉnh, 36 chỉ số', () => {
  const ch = new Chunk(0, 0); ch.set(5, 5, 5, BLOCK.STONE);
  const m = buildChunkMeshData(ch, (x, y, z) => (x === 5 && y === 5 && z === 5 ? BLOCK.STONE : BLOCK.AIR));
  assert.equal(m.positions.length / 3, 24); assert.equal(m.indices.length, 36);
});
test('mesher: hai khối kề nhau ẩn mặt chung (10 mặt)', () => {
  const ch = new Chunk(0, 0); ch.set(5, 5, 5, 3); ch.set(6, 5, 5, 3);
  const g = (x, y, z) => (y === 5 && z === 5 && (x === 5 || x === 6) ? 3 : 0);
  assert.equal(buildChunkMeshData(ch, g).indices.length / 6, 10);
});
test('mesher: chunk rỗng → null', () => assert.equal(buildChunkMeshData(new Chunk(0, 0), () => 0), null));
test('mesher: pháp tuyến khớp chiều quay (winding CCW)', () => {
  const ch = new Chunk(0, 0); ch.set(1, 1, 1, 3);
  const m = buildChunkMeshData(ch, (x, y, z) => (x === 1 && y === 1 && z === 1 ? 3 : 0));
  for (let t = 0; t < m.indices.length; t += 3) {
    const v = [0, 1, 2].map((k) => m.indices[t + k] * 3).map((i) => [m.positions[i], m.positions[i + 1], m.positions[i + 2]]);
    const e1 = v[1].map((c, i) => c - v[0][i]), e2 = v[2].map((c, i) => c - v[0][i]);
    const cr = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
    const n = m.normals.slice(m.indices[t] * 3, m.indices[t] * 3 + 3);
    assert.ok(cr[0] * n[0] + cr[1] * n[1] + cr[2] * n[2] > 0, `tam giác ${t / 3} bị ngược mặt`);
  }
});
test('raycast: bắn xuống trúng sàn với pháp tuyến +Y', () => {
  const h = castRay(flat, { x: 0.5, y: 12.5, z: 0.5 }, { x: 0, y: -1, z: 0 }, 10);
  assert.equal(h.y, 9); assert.equal(h.ny, 1);
});
test('raycast: ngoài tầm với → null', () => assert.equal(castRay(flat, { x: 0.5, y: 30, z: 0.5 }, { x: 0, y: -1, z: 0 }, 5), null));
test('raycast: ngang trúng tường, pháp tuyến -X', () => {
  const wall = (x) => (x >= 5 ? 3 : 0);
  const h = castRay(wall, { x: 0.5, y: 0.5, z: 0.5 }, { x: 1, y: 0, z: 0 }, 10);
  assert.equal(h.x, 5); assert.equal(h.nx, -1);
});
test('va chạm: rơi xuống đứng yên trên sàn, onGround', () => {
  const pos = { x: 0.5, y: 14, z: 0.5 }, vel = { x: 0, y: 0, z: 0 }; let on = false;
  for (let i = 0; i < 120; i++) { vel.y -= 26 / 60; on = moveWithCollision(flat, pos, vel, 1 / 60, 0.3, 1.8).onGround; }
  assert.ok(Math.abs(pos.y - 10) < 0.01, `y=${pos.y}`); assert.ok(on);
});
test('va chạm: không xuyên tường khi đi nhanh', () => {
  const wall = (x, y) => (y <= 9 || x >= 5 ? 3 : 0);
  const pos = { x: 0.5, y: 10, z: 0.5 }, vel = { x: 30, y: 0, z: 0 };
  for (let i = 0; i < 30; i++) moveWithCollision(wall, pos, vel, 0.05, 0.3, 1.8);
  assert.ok(pos.x < 5 - 0.3 + 0.001, `x=${pos.x}`);
});
test('settings: dữ liệu hỏng → mặc định; giá trị ngoài khoảng bị kẹp', () => {
  assert.deepEqual(SettingsManager.validate(null), CONFIG.defaults);
  assert.deepEqual(SettingsManager.validate({ version: 99 }), CONFIG.defaults);
  const v = SettingsManager.validate({ version: 1, values: { graphics: 'ultra', fov: 500, sensitivity: -3 } });
  assert.equal(v.graphics, CONFIG.defaults.graphics); assert.equal(v.fov, 100); assert.equal(v.sensitivity, 0.3);
});
test('chunk kích thước theo cấu hình 16x16x64', () => assert.equal(new Chunk(0, 0).data.length, X * Y * Z));

console.log(`\n${pass} test đạt`);
