import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PlayerStats } from '../../src/player/PlayerStats.js';
import { PlayerInventory } from '../../src/player/PlayerInventory.js';
import { PlayerController } from '../../src/player/PlayerController.js';
import { Player } from '../../src/player/Player.js';
import { EventBus } from '../../src/core/EventBus.js';
import { PLAYER, DEFAULT_HOTBAR } from '../../src/core/Config.js';

test('PlayerStats: damage clamps at zero and flags death; heal clamps at max', () => {
  const s = new PlayerStats();
  assert.equal(s.damage(30), 30);
  assert.equal(s.health, 70);
  s.heal(1000);
  assert.equal(s.health, s.maxHealth);
  s.damage(500);
  assert.equal(s.health, 0);
  assert.equal(s.dead, true);
  assert.equal(s.damage(5), 0, 'no damage after death');
  s.heal(50);
  assert.equal(s.health, 0, 'no healing the dead');
  s.reset();
  assert.equal(s.dead, false);
  assert.equal(s.health, s.maxHealth);
});

test('PlayerStats: sprinting drains stamina, exhaustion blocks sprint until recovered', () => {
  const s = new PlayerStats();
  assert.equal(s.canSprint(), true);
  for (let i = 0; i < 60 * 10; i++) s.update(1 / 60, true);
  assert.equal(s.stamina, 0);
  assert.equal(s.canSprint(), false);
  for (let i = 0; i < 60; i++) s.update(1 / 60, false); // ~1s of rest -> ~22 stamina
  assert.equal(s.canSprint(), false, 'still exhausted below the recovery threshold');
  for (let i = 0; i < 60 * 3; i++) s.update(1 / 60, false);
  assert.equal(s.canSprint(), true);
  assert.ok(s.stamina <= s.maxStamina);
});

test('PlayerStats: health regenerates only after a quiet period', () => {
  const s = new PlayerStats();
  s.damage(40);
  for (let i = 0; i < 60 * 3; i++) s.update(1 / 60, false);
  assert.equal(s.health, 60, 'no regen during the delay');
  for (let i = 0; i < 60 * 6; i++) s.update(1 / 60, false);
  assert.ok(s.health > 60);
});

test('PlayerStats: restore validates values', () => {
  const s = new PlayerStats();
  s.restore({ health: -50, stamina: 9999 });
  assert.equal(s.health, 1, 'a saved player is never restored dead');
  assert.equal(s.stamina, s.maxStamina);
  s.restore({ health: 'x' });
  assert.equal(s.health, 1);
});

test('PlayerInventory: select, scroll wrap-around, events', () => {
  const bus = new EventBus();
  const events = [];
  bus.on('hotbar:changed', (e) => events.push(e.selected));
  const inv = new PlayerInventory(bus);
  assert.equal(inv.slots.length, 9);
  assert.equal(inv.select(4), true);
  assert.equal(inv.select(9), false);
  assert.equal(inv.select(-1), false);
  inv.select(8);
  inv.scroll(1);
  assert.equal(inv.selected, 0);
  inv.scroll(-1);
  assert.equal(inv.selected, 8);
  assert.deepEqual(events, [4, 8, 0, 8]);
});

test('PlayerInventory: only placeable blocks can be assigned; pick reuses or replaces a slot', () => {
  const inv = new PlayerInventory();
  assert.equal(inv.setSlot(0, 'bedrock'), false);
  assert.equal(inv.setSlot(0, 'air'), false);
  assert.equal(inv.setSlot(0, 'nonsense'), false);
  assert.equal(inv.setSlot(0, 'sand'), true);
  assert.equal(inv.slots[0], 'sand');
  inv.select(3);
  assert.equal(inv.pickBlock('sand'), true);
  assert.equal(inv.selected, 0, 'selects the slot that already holds it');
  // Every placeable block starts in the hotbar, so free one up to exercise "replace the current slot".
  inv.setSlot(3, 'sand');
  assert.ok(!inv.slots.includes('cobblestone'));
  inv.select(5);
  assert.equal(inv.pickBlock('cobblestone'), true);
  assert.equal(inv.slots[5], 'cobblestone');
  assert.equal(inv.selected, 5);
  assert.equal(inv.pickBlock('bedrock'), false);
});

test('PlayerInventory: serialize/restore round-trips and rejects bad data', () => {
  const a = new PlayerInventory();
  a.setSlot(2, 'brick');
  a.select(5);
  const data = a.serialize();
  const b = new PlayerInventory();
  b.restore(data);
  assert.deepEqual(b.slots, a.slots);
  assert.equal(b.selected, 5);
  const c = new PlayerInventory();
  c.restore({ hotbar: ['bedrock', 'x'], selected: 99 });
  assert.deepEqual(c.slots, DEFAULT_HOTBAR);
  assert.equal(c.selected, 0);
  c.restore(null);
});

test('Player: eye position interpolates between physics steps', () => {
  const p = new Player();
  p.teleport(0, 10, 0);
  p.prev.x = 0;
  p.body.position.x = 2;
  const out = { x: 0, y: 0, z: 0 };
  p.eyePosition(0.5, out);
  assert.equal(out.x, 1);
  assert.ok(Math.abs(out.y - (10 + PLAYER.eyeHeight)) < 1e-9);
  p.respawn();
  assert.deepEqual([p.position.x, p.position.y, p.position.z], [p.spawn.x, p.spawn.y, p.spawn.z]);
});

function makeController({ solid, input } = {}) {
  const bus = new EventBus();
  const player = new Player(bus);
  player.teleport(0.5, 1, 0.5);
  const fakeInput = {
    move: { x: 0, z: 0 },
    jump: false,
    sprint: false,
    look: { x: 0, y: 0 },
    getMove(out) {
      out.x = this.move.x;
      out.z = this.move.z;
      return out;
    },
    consumeLook(out) {
      out.x = this.look.x;
      out.y = this.look.y;
      this.look.x = this.look.y = 0;
      return out;
    },
    ...input,
  };
  const world = { isSolid: solid ?? ((x, y) => y < 1), isLiquid: () => false };
  const ctl = new PlayerController(player, fakeInput, world, bus);
  return { bus, player, input: fakeInput, ctl };
}

const run = (ctl, seconds) => {
  for (let i = 0; i < Math.round(seconds * 60); i++) ctl.update(1 / 60);
};

test('PlayerController works with a class-based world whose methods use `this` (regression: lost `this` in physics)', () => {
  class ClassWorld {
    constructor() {
      this.cells = new Map();
    }

    isSolid(x, y) {
      return y < 1 || this.cells.has(`${x},${y}`); // would throw if `this` were undefined
    }

    isLiquid() {
      return this.cells.size < 0;
    }
  }
  const bus = new EventBus();
  const player = new Player(bus);
  player.teleport(0.5, 3, 0.5);
  const input = {
    getMove: (o) => ((o.x = 0), (o.z = 1), o),
    consumeLook: (o) => ((o.x = 0), (o.y = 0), o),
    jump: false,
    sprint: false,
  };
  const ctl = new PlayerController(player, input, new ClassWorld(), bus);
  run(ctl, 1.5);
  assert.ok(Math.abs(player.position.y - 1) < 0.01, `should rest on the floor, y=${player.position.y}`);
  assert.equal(player.body.onGround, true);
  assert.ok(player.position.z < -1);
});

test('PlayerController: forward at yaw 0 moves toward -Z, at yaw 90deg toward -X; strafe right is +X', () => {
  let t = makeController();
  t.input.move.z = 1;
  run(t.ctl, 1);
  assert.ok(t.player.position.z < -2, `z=${t.player.position.z}`);
  assert.ok(Math.abs(t.player.position.x - 0.5) < 0.01);

  t = makeController();
  t.player.yaw = Math.PI / 2;
  t.input.move.z = 1;
  run(t.ctl, 1);
  assert.ok(t.player.position.x < -2, `x=${t.player.position.x}`);

  t = makeController();
  t.input.move.x = 1;
  run(t.ctl, 1);
  assert.ok(t.player.position.x > 2);
});

test('PlayerController: sprint is faster than walking and costs stamina', () => {
  const walk = makeController();
  walk.input.move.z = 1;
  run(walk.ctl, 1.5);
  const sprint = makeController();
  sprint.input.move.z = 1;
  sprint.input.sprint = true;
  run(sprint.ctl, 1.5);
  assert.ok(Math.abs(sprint.player.position.z) > Math.abs(walk.player.position.z) * 1.3);
  assert.ok(sprint.player.stats.stamina < 100);
  assert.equal(walk.player.stats.stamina, 100);
});

test('PlayerController: jump only from the ground; no double jump', () => {
  const t = makeController();
  run(t.ctl, 0.2); // settle onto the floor
  assert.equal(t.player.body.onGround, true);
  t.input.jump = true;
  run(t.ctl, 0.1);
  const y1 = t.player.position.y;
  assert.ok(y1 > 1.05, 'left the ground');
  const vyBefore = t.player.body.velocity.y;
  run(t.ctl, 0.1);
  assert.ok(t.player.body.velocity.y < vyBefore, 'holding jump in the air must not re-jump');
});

test('PlayerController: a long fall hurts, a short hop does not', () => {
  const hop = makeController();
  hop.player.teleport(0.5, 3, 0.5); // 2 blocks above floor
  hop.ctl.resetFall();
  run(hop.ctl, 1);
  assert.equal(hop.player.stats.health, 100);

  const drop = makeController();
  drop.player.teleport(0.5, 16, 0.5); // 15 blocks
  drop.ctl.resetFall();
  let hurt = null;
  drop.bus.on('player:hurt', (e) => (hurt = e));
  run(drop.ctl, 2);
  assert.ok(hurt, 'fall damage event');
  assert.equal(hurt.cause, 'fall');
  const expected = Math.ceil((15 - PLAYER.fallDamageThreshold) * PLAYER.fallDamagePerBlock);
  assert.ok(Math.abs(hurt.amount - expected) <= 12, `damage ${hurt.amount} vs ~${expected}`);
});

test('PlayerController: lethal fall emits player:died', () => {
  const t = makeController();
  t.player.teleport(0.5, 40, 0.5);
  t.ctl.resetFall();
  let died = false;
  t.bus.on('player:died', () => (died = true));
  run(t.ctl, 3);
  assert.equal(died, true);
});

test('PlayerController: look rotates yaw/pitch and clamps pitch just short of straight up/down', () => {
  const t = makeController();
  t.input.look.x = 0.5;
  t.input.look.y = -10;
  t.ctl.applyLook();
  assert.ok(Math.abs(t.player.yaw + 0.5) < 1e-9, 'mouse right turns right (yaw decreases)');
  assert.ok(t.player.pitch < Math.PI / 2 && t.player.pitch > Math.PI / 2 - 0.02);
  t.input.look.y = 100;
  t.ctl.applyLook();
  assert.ok(t.player.pitch > -Math.PI / 2 && t.player.pitch < -Math.PI / 2 + 0.02);
});

test('PlayerController: auto-jump hops a one-block step but not a two-block wall', () => {
  const step = makeController({ solid: (x, y, z) => y < 1 || (z <= -2 && y < 2) });
  step.ctl.autoJump = true;
  step.input.move.z = 1;
  run(step.ctl, 2.5);
  assert.ok(step.player.position.z < -3, `blocked by a 1-block step: z=${step.player.position.z}`);
  assert.ok(step.player.position.y >= 2 - 1e-3, 'ended up on top of the step');

  const wall = makeController({ solid: (x, y, z) => y < 1 || (z <= -2 && y < 3) });
  wall.ctl.autoJump = true;
  wall.input.move.z = 1;
  run(wall.ctl, 2.5);
  assert.ok(wall.player.position.z > -2, 'a two-block wall must still block');

  const noAuto = makeController({ solid: (x, y, z) => y < 1 || (z <= -2 && y < 2) });
  noAuto.input.move.z = 1;
  run(noAuto.ctl, 2.5);
  assert.ok(noAuto.player.position.z > -2, 'without auto-jump the step blocks');
});
