import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EventBus } from '../../src/core/EventBus.js';
import { GameState, GameStates } from '../../src/core/GameState.js';
import { GameLoop } from '../../src/core/GameLoop.js';

test('EventBus: on/emit/off and unsubscribe handle', () => {
  const bus = new EventBus();
  const seen = [];
  const off = bus.on('a', (p) => seen.push(p));
  bus.emit('a', 1);
  off();
  bus.emit('a', 2);
  assert.deepEqual(seen, [1]);
  assert.equal(bus.listenerCount('a'), 0);
});

test('EventBus: once fires a single time', () => {
  const bus = new EventBus();
  let n = 0;
  bus.once('x', () => n++);
  bus.emit('x');
  bus.emit('x');
  assert.equal(n, 1);
});

test('EventBus: a throwing listener does not stop the others', () => {
  const bus = new EventBus();
  const original = console.error;
  console.error = () => {};
  let ok = false;
  bus.on('e', () => {
    throw new Error('boom');
  });
  bus.on('e', () => {
    ok = true;
  });
  bus.emit('e');
  console.error = original;
  assert.equal(ok, true);
});

test('EventBus: listener may unsubscribe itself during emit', () => {
  const bus = new EventBus();
  let calls = 0;
  const off = bus.on('s', () => {
    calls++;
    off();
  });
  bus.on('s', () => calls++);
  bus.emit('s');
  bus.emit('s');
  assert.equal(calls, 3);
});

test('GameState: legal transitions emit events, illegal ones throw', () => {
  const bus = new EventBus();
  const changes = [];
  bus.on('state:changed', (c) => changes.push(`${c.from}>${c.to}`));
  const gs = new GameState(bus);
  gs.set(GameStates.MENU);
  gs.set(GameStates.LOADING);
  gs.set(GameStates.PLAYING);
  gs.set(GameStates.PAUSED);
  gs.set(GameStates.PLAYING);
  assert.deepEqual(changes, ['boot>menu', 'menu>loading', 'loading>playing', 'playing>paused', 'paused>playing']);
  assert.throws(() => gs.set(GameStates.LOADING), /Illegal game state transition/);
  assert.equal(gs.set(GameStates.PLAYING), false, 'same-state set is a no-op');
});

test('GameState: every state can return to the menu except boot-only paths', () => {
  for (const from of [GameStates.LOADING, GameStates.PLAYING, GameStates.PAUSED]) {
    const gs = new GameState(new EventBus());
    gs.current = from;
    assert.equal(gs.canTransition(GameStates.MENU), true, `${from} -> menu`);
  }
});

test('GameLoop: fixed step runs the right number of updates and reports alpha', () => {
  let updates = 0;
  let lastAlpha = -1;
  const loop = new GameLoop({ update: () => updates++, render: (dt, a) => (lastAlpha = a) }, { step: 0.01, maxSteps: 100 });
  loop.advance(0.035);
  assert.equal(updates, 3);
  assert.ok(lastAlpha > 0.4 && lastAlpha < 0.6, `alpha ${lastAlpha}`);
});

test('GameLoop: spiral-of-death protection caps steps and drops backlog', () => {
  let updates = 0;
  const loop = new GameLoop({ update: () => updates++, render() {} }, { step: 0.01, maxSteps: 5 });
  loop.advance(10); // clamped to 0.25s -> would be 25 steps
  assert.equal(updates, 5);
  updates = 0;
  loop.advance(0.01);
  assert.equal(updates, 1, 'backlog must not carry over');
});

test('GameLoop: start/stop drives frames via injected raf', () => {
  const frames = [];
  let cb = null;
  let t = 0;
  const loop = new GameLoop(
    { update() {}, render: (dt) => frames.push(dt) },
    { raf: (fn) => ((cb = fn), 1), caf: () => (cb = null), now: () => (t += 16) },
  );
  loop.start();
  cb();
  cb();
  loop.stop();
  assert.equal(frames.length, 2);
  assert.equal(cb, null);
});
