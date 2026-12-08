import { test } from 'node:test';
import assert from 'node:assert/strict';
import { raycastVoxels } from '../../src/engine/Raycast.js';
import { AABBBody, moveAxis, overlapsSolid, voxelIntersectsBody } from '../../src/engine/Collision.js';
import { stepBody } from '../../src/engine/Physics.js';
import { lookDirection } from '../../src/engine/Camera.js';
import { PLAYER } from '../../src/core/Config.js';
import { validatePlacement, PlacementResult } from '../../src/building/PlacementValidator.js';
import { BlockIds, AIR, WATER } from '../../src/world/Voxel.js';

/** Solid predicate from a set of "x,y,z" strings. */
const solidSet = (...cells) => {
  const s = new Set(cells.map((c) => c.join(',')));
  return (x, y, z) => s.has(`${x},${y},${z}`);
};

test('Raycast: hits the first solid cell with the right face normal and place cell', () => {
  const solid = solidSet([5, 0, 0]);
  const hit = raycastVoxels({ x: 0.5, y: 0.5, z: 0.5 }, { x: 1, y: 0, z: 0 }, 10, solid);
  assert.deepEqual([hit.x, hit.y, hit.z], [5, 0, 0]);
  assert.deepEqual([hit.nx, hit.ny, hit.nz], [-1, 0, 0]);
  assert.deepEqual([hit.px, hit.py, hit.pz], [4, 0, 0]);
  assert.ok(Math.abs(hit.distance - 4.5) < 1e-9);
});

test('Raycast: all six face directions', () => {
  const o = { x: 0.5, y: 0.5, z: 0.5 };
  const cases = [
    [{ x: 1, y: 0, z: 0 }, [3, 0, 0], [-1, 0, 0]],
    [{ x: -1, y: 0, z: 0 }, [-3, 0, 0], [1, 0, 0]],
    [{ x: 0, y: 1, z: 0 }, [0, 3, 0], [0, -1, 0]],
    [{ x: 0, y: -1, z: 0 }, [0, -3, 0], [0, 1, 0]],
    [{ x: 0, y: 0, z: 1 }, [0, 0, 3], [0, 0, -1]],
    [{ x: 0, y: 0, z: -1 }, [0, 0, -3], [0, 0, 1]],
  ];
  for (const [dir, cell, normal] of cases) {
    const hit = raycastVoxels(o, dir, 10, solidSet(cell));
    assert.deepEqual([hit.x, hit.y, hit.z], cell);
    assert.deepEqual([hit.nx, hit.ny, hit.nz], normal);
  }
});

test('Raycast: respects max distance and returns null on a miss', () => {
  const solid = solidSet([8, 0, 0]);
  assert.equal(raycastVoxels({ x: 0.5, y: 0.5, z: 0.5 }, { x: 1, y: 0, z: 0 }, 5, solid), null);
  assert.equal(raycastVoxels({ x: 0.5, y: 0.5, z: 0.5 }, { x: 0, y: 1, z: 0 }, 5, solid), null);
});

test('Raycast: diagonal rays do not skip cells and zero direction is safe', () => {
  const solid = solidSet([3, 3, 3]);
  const hit = raycastVoxels({ x: 0.1, y: 0.1, z: 0.1 }, { x: 1, y: 1, z: 1 }, 20, solid);
  assert.deepEqual([hit.x, hit.y, hit.z], [3, 3, 3]);
  assert.equal(raycastVoxels({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 0 }, 5, solid), null);
});

test('Raycast: negative coordinates work', () => {
  const solid = solidSet([-4, 2, -1]);
  const hit = raycastVoxels({ x: -0.5, y: 2.5, z: -0.5 }, { x: -1, y: 0, z: -0.1 }, 10, solid);
  assert.deepEqual([hit.x, hit.y, hit.z], [-4, 2, -1]);
});

test('lookDirection: yaw 0 looks toward -Z, positive yaw turns left, pitch looks up', () => {
  const d = { x: 0, y: 0, z: 0 };
  lookDirection(0, 0, d);
  assert.ok(Math.abs(d.x) < 1e-9 && Math.abs(d.y) < 1e-9 && Math.abs(d.z + 1) < 1e-9);
  lookDirection(Math.PI / 2, 0, d);
  assert.ok(Math.abs(d.x + 1) < 1e-9, 'yaw +90deg faces -X');
  lookDirection(0, Math.PI / 2 - 0.0001, d);
  assert.ok(d.y > 0.999);
  assert.ok(Math.abs(Math.hypot(d.x, d.y, d.z) - 1) < 1e-9);
});

const floor = (y) => (x, yy) => yy < y; // solid below y

test('Collision: a body falls, lands on the floor and reports landing', () => {
  const body = new AABBBody(0.6, 1.8);
  body.position = { x: 0.5, y: 10, z: 0.5 };
  const world = { isSolid: floor(5), isLiquid: () => false };
  let landed = false;
  for (let i = 0; i < 300 && !landed; i++) landed = stepBody(body, 1 / 60, world, PLAYER).landed;
  assert.equal(landed, true);
  assert.equal(body.onGround, true);
  assert.ok(Math.abs(body.position.y - 5) < 0.001, `y=${body.position.y}`);
  assert.equal(body.velocity.y, 0);
});

test('Collision: walking into a wall stops at the surface, never inside it', () => {
  const body = new AABBBody(0.6, 1.8);
  body.position = { x: 0.5, y: 0, z: 0.5 };
  const isSolid = (x, y) => (x >= 3 && y >= 0 && y < 5) || y < 0;
  moveAxis(body, 'x', 10, isSolid);
  assert.ok(body.position.x + 0.3 <= 3, `inside wall: ${body.position.x}`);
  assert.ok(body.position.x + 0.3 > 2.99);
  assert.equal(overlapsSolid(body, isSolid), false);
});

test('Collision: a very fast body cannot tunnel through a one-block wall', () => {
  const body = new AABBBody(0.6, 1.8);
  body.position = { x: 0.5, y: 0, z: 0.5 };
  const isSolid = (x, y) => x === 4 || y < 0;
  moveAxis(body, 'x', 50, isSolid);
  assert.ok(body.position.x < 4, `tunnelled to ${body.position.x}`);
});

test('Collision: jumping into a ceiling stops upward motion', () => {
  const body = new AABBBody(0.6, 1.8);
  body.position = { x: 0.5, y: 0, z: 0.5 };
  body.velocity.y = 20;
  const world = { isSolid: (x, y) => y < 0 || y >= 3, isLiquid: () => false };
  for (let i = 0; i < 30; i++) stepBody(body, 1 / 60, world, PLAYER);
  assert.ok(body.position.y + 1.8 <= 3.0001, `head inside ceiling: ${body.position.y}`);
});

test('Physics: jump apex clears one block but not two', () => {
  const body = new AABBBody(0.6, 1.8);
  body.position = { x: 0.5, y: 0, z: 0.5 };
  const world = { isSolid: (x, y) => y < 0, isLiquid: () => false };
  stepBody(body, 1 / 60, world, PLAYER); // settle
  body.velocity.y = PLAYER.jumpVelocity;
  body.onGround = false;
  let peak = 0;
  for (let i = 0; i < 120; i++) {
    stepBody(body, 1 / 60, world, PLAYER);
    peak = Math.max(peak, body.position.y);
  }
  assert.ok(peak > 1.1 && peak < 1.9, `jump peak ${peak}`);
});

test('Physics: water slows falling and flags inWater', () => {
  const body = new AABBBody(0.6, 1.8);
  body.position = { x: 0.5, y: 6, z: 0.5 };
  body.velocity.y = -20;
  const world = { isSolid: (x, y) => y < 0, isLiquid: (x, y) => y >= 0 && y < 10 };
  stepBody(body, 1 / 60, world, PLAYER);
  assert.equal(body.inWater, true);
  assert.ok(body.velocity.y >= -3.3, `water must cap sink speed, got ${body.velocity.y}`);
});

test('Physics: terminal velocity is enforced', () => {
  const body = new AABBBody(0.6, 1.8);
  body.position = { x: 0.5, y: 1000, z: 0.5 };
  const world = { isSolid: () => false, isLiquid: () => false };
  for (let i = 0; i < 300; i++) stepBody(body, 1 / 60, world, PLAYER);
  assert.ok(body.velocity.y >= -PLAYER.terminalVelocity - 1e-9);
});

test('voxelIntersectsBody: touching is not intersecting, overlapping is', () => {
  const body = new AABBBody(0.6, 1.8);
  body.position = { x: 0.5, y: 0, z: 0.5 };
  assert.equal(voxelIntersectsBody(body, 0, 0, 0), true);
  assert.equal(voxelIntersectsBody(body, 1, 0, 0), false);
  assert.equal(voxelIntersectsBody(body, 0, 2, 0), false);
  assert.equal(voxelIntersectsBody(body, 0, 1, 0), true, 'body is 1.8 tall');
});

test('PlacementValidator: ok, occupied, bounds, body overlap, unplaceable', () => {
  const grid = new Map([['1,5,1', BlockIds.stone], ['2,5,2', WATER]]);
  const world = { getVoxel: (x, y, z) => grid.get(`${x},${y},${z}`) ?? AIR };
  const body = new AABBBody(0.6, 1.8);
  body.position = { x: 10.5, y: 5, z: 10.5 };
  const stone = BlockIds.stone;
  assert.equal(validatePlacement(world, 3, 5, 3, stone, [body]), PlacementResult.OK);
  assert.equal(validatePlacement(world, 1, 5, 1, stone, [body]), PlacementResult.OCCUPIED);
  assert.equal(validatePlacement(world, 2, 5, 2, stone, [body]), PlacementResult.OK, 'can build over water');
  assert.equal(validatePlacement(world, 3, 0, 3, stone, [body]), PlacementResult.OUT_OF_WORLD);
  assert.equal(validatePlacement(world, 3, 64, 3, stone, [body]), PlacementResult.OUT_OF_WORLD);
  assert.equal(validatePlacement(world, 10, 5, 10, stone, [body]), PlacementResult.BLOCKED_BY_BODY);
  assert.equal(validatePlacement(world, 10, 6, 10, stone, [body]), PlacementResult.BLOCKED_BY_BODY, 'head height');
  assert.equal(validatePlacement(world, 3, 5, 3, BlockIds.bedrock, [body]), PlacementResult.NOT_PLACEABLE);
  assert.equal(validatePlacement(world, 3, 5, 3, AIR, [body]), PlacementResult.NOT_PLACEABLE);
});
