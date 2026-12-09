import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FootstepEmitter, STRIDE } from '../../src/player/FootstepEmitter.js';
import { EventBus } from '../../src/core/EventBus.js';
import { BlockIds } from '../../src/world/Voxel.js';

function setup(blockUnderfoot = BlockIds.grass) {
  const bus = new EventBus();
  const steps = [];
  bus.on('player:step', (e) => steps.push(e.id));
  const player = { body: { position: { x: 0, y: 10, z: 0 }, onGround: true, inWater: false } };
  const looked = [];
  const em = new FootstepEmitter(bus, (x, y, z) => {
    looked.push([x, y, z]);
    return blockUnderfoot;
  });
  const walk = (dist, per = 0.1) => {
    for (let d = 0; d < dist; d += per) {
      player.body.position.x += per;
      em.update(player);
    }
  };
  return { em, player, steps, walk, looked };
}

test('FootstepEmitter: one step per stride of ground travel, with the block underfoot', () => {
  const t = setup(BlockIds.sand);
  t.em.update(t.player); // first call only records the position
  t.walk(STRIDE * 3 + 0.05);
  assert.equal(t.steps.length, 3);
  assert.ok(t.steps.every((id) => id === BlockIds.sand));
  assert.deepEqual(t.looked[0], [Math.floor(t.looked[0][0]), 9, 0], 'looks at the block just below the feet');
});

test('FootstepEmitter: silent while airborne or swimming, and standing still', () => {
  const t = setup();
  t.em.update(t.player);
  t.player.body.onGround = false;
  t.walk(10);
  assert.equal(t.steps.length, 0);
  t.player.body.onGround = true;
  t.player.body.inWater = true;
  t.walk(10);
  assert.equal(t.steps.length, 0);
  t.player.body.inWater = false;
  for (let i = 0; i < 100; i++) t.em.update(t.player);
  assert.equal(t.steps.length, 0);
});

test('FootstepEmitter: a teleport is not counted as walking; reset clears the stride', () => {
  const t = setup();
  t.em.update(t.player);
  t.player.body.position.x += 500;
  t.em.update(t.player);
  assert.equal(t.steps.length, 0);
  t.walk(STRIDE - 0.3);
  t.em.reset();
  t.em.update(t.player);
  t.walk(0.5);
  assert.equal(t.steps.length, 0);
});

test('FootstepEmitter: nothing is emitted when there is no block underfoot (air)', () => {
  const t = setup(0);
  t.em.update(t.player);
  t.walk(STRIDE * 2);
  assert.equal(t.steps.length, 0);
});
