import 'fake-indexeddb/auto';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { IDBFactory } from 'fake-indexeddb';
import { IndexedDBBackend, LocalStorageBackend, MemoryBackend, openDatabase, STORES } from '../../src/save/Database.js';
import { defaultSettings, migrateSettings, migrateWorld, sanitizeEdits } from '../../src/save/SaveMigration.js';
import { BackupManager } from '../../src/save/BackupManager.js';
import { WorldStorage } from '../../src/save/WorldStorage.js';
import { SaveManager } from '../../src/save/SaveManager.js';
import { DEFAULT_HOTBAR, GRAPHICS_PRESETS, WORLD_SAVE_VERSION } from '../../src/core/Config.js';

const freshDb = () => IndexedDBBackend.open(`test-${Math.random()}`, 1, new IDBFactory());

const goodWorld = (over = {}) => ({
  id: 'w1',
  name: 'Test',
  seed: 1234,
  version: WORLD_SAVE_VERSION,
  createdAt: 1000,
  updatedAt: 2000,
  time: 0.3,
  player: { x: 1, y: 30, z: 2, yaw: 0.5, pitch: -0.2, health: 80, stamina: 50 },
  hotbar: DEFAULT_HOTBAR.slice(),
  selected: 2,
  edits: { '0,0': [10, 3, 11, 0] },
  ...over,
});

test('settings: defaults differ for mobile and desktop and match their preset', () => {
  const pc = defaultSettings({ mobile: false });
  const phone = defaultSettings({ mobile: true });
  assert.equal(pc.preset, 'medium');
  assert.equal(phone.preset, 'low');
  assert.equal(pc.renderDistance, GRAPHICS_PRESETS.medium.renderDistance);
  assert.equal(phone.renderDistance, GRAPHICS_PRESETS.low.renderDistance);
  assert.equal(phone.autoJump, true);
  assert.equal(pc.autoJump, false);
});

test('settings: garbage input falls back to defaults, bad fields are repaired, ranges clamped', () => {
  const d = defaultSettings();
  assert.deepEqual(migrateSettings(null), d);
  assert.deepEqual(migrateSettings('lol'), d);
  assert.deepEqual(migrateSettings([1, 2]), d);
  const s = migrateSettings({
    preset: 'ultra',
    renderDistance: 9999,
    fov: 5,
    mouseSensitivity: 'x',
    masterVolume: 7,
    invertY: 'yes',
    touchControls: 'sometimes',
    junk: 1,
  });
  assert.equal(s.preset, d.preset);
  assert.equal(s.renderDistance, 12);
  assert.equal(s.fov, 60);
  assert.equal(s.mouseSensitivity, d.mouseSensitivity);
  assert.equal(s.masterVolume, 1);
  assert.equal(s.invertY, false);
  assert.equal(s.touchControls, 'auto');
  assert.equal('junk' in s, false);
});

test('settings: valid values round-trip unchanged', () => {
  const custom = { ...defaultSettings(), preset: 'high', renderDistance: 7, shadows: true, fov: 90, invertY: true, touchControls: 'on', showFps: false };
  assert.deepEqual(migrateSettings(custom), custom);
});

test('sanitizeEdits: keeps well-formed entries, drops the rest and counts them', () => {
  const { edits, dropped } = sanitizeEdits({ '0,0': [1, 2, 3, 4], 'x': [1, 2], '1,1': [-1, 2, 5, 9999], '2,2': 'no' });
  assert.deepEqual(edits, { '0,0': [1, 2, 3, 4] });
  assert.ok(dropped >= 3);
});

test('world: a valid record passes unchanged', () => {
  const r = migrateWorld(goodWorld());
  assert.equal(r.ok, true);
  assert.deepEqual(r.repaired, []);
  assert.equal(r.world.name, 'Test');
  assert.equal(r.world.seed, 1234);
  assert.deepEqual(r.world.edits, { '0,0': [10, 3, 11, 0] });
  assert.equal(r.world.player.y, 30);
});

test('world: unrecoverable damage is rejected (no id, no seed, wrong type, newer version)', () => {
  assert.equal(migrateWorld(null).ok, false);
  assert.equal(migrateWorld('x').ok, false);
  assert.equal(migrateWorld(goodWorld({ id: '' })).ok, false);
  assert.equal(migrateWorld(goodWorld({ seed: 'abc' })).ok, false);
  const future = migrateWorld(goodWorld({ version: WORLD_SAVE_VERSION + 1 }));
  assert.equal(future.ok, false);
  assert.match(future.errors[0], /newer game version/);
});

test('world: recoverable damage is repaired with defaults and reported', () => {
  const r = migrateWorld(
    goodWorld({ name: 42, time: 'noon', player: { x: 'a' }, hotbar: ['nope'], selected: 99, edits: { bad: 1, '0,0': [1, 1] } }),
  );
  assert.equal(r.ok, true);
  assert.ok(r.repaired.length >= 4, r.repaired.join(','));
  assert.equal(r.world.name, 'Unnamed World');
  assert.equal(r.world.player, null);
  assert.deepEqual(r.world.hotbar, DEFAULT_HOTBAR);
  assert.equal(r.world.selected, 0);
  assert.deepEqual(r.world.edits, { '0,0': [1, 1] });
  assert.ok(r.world.time >= 0 && r.world.time < 1);
});

test('world: seed is normalised to uint32 and the name is trimmed/limited', () => {
  const r = migrateWorld(goodWorld({ seed: -1, name: `  ${'x'.repeat(100)}  ` }));
  assert.equal(r.world.seed, 4294967295);
  assert.equal(r.world.name.length, 48);
});

test('IndexedDB backend: put/get/delete/keys round-trip structured data', async () => {
  const db = await freshDb();
  await db.put(STORES.WORLDS, 'a', { n: 1, arr: [1, 2, 3] });
  await db.put(STORES.WORLDS, 'b', { n: 2 });
  assert.deepEqual(await db.get(STORES.WORLDS, 'a'), { n: 1, arr: [1, 2, 3] });
  assert.equal(await db.get(STORES.WORLDS, 'missing'), undefined);
  assert.deepEqual((await db.keys(STORES.WORLDS)).sort(), ['a', 'b']);
  await db.delete(STORES.WORLDS, 'a');
  assert.deepEqual(await db.keys(STORES.WORLDS), ['b']);
  assert.deepEqual(await db.keys(STORES.SETTINGS), [], 'stores are independent');
});

test('LocalStorage and Memory backends honour the same contract', async () => {
  const fake = new Map();
  const storage = {
    getItem: (k) => (fake.has(k) ? fake.get(k) : null),
    setItem: (k, v) => fake.set(k, String(v)),
    removeItem: (k) => fake.delete(k),
    key: (i) => [...fake.keys()][i] ?? null,
    get length() {
      return fake.size;
    },
  };
  for (const db of [new LocalStorageBackend(storage), new MemoryBackend()]) {
    await db.put(STORES.WORLDS, 'a', { n: 1 });
    assert.deepEqual(await db.get(STORES.WORLDS, 'a'), { n: 1 });
    assert.deepEqual(await db.keys(STORES.WORLDS), ['a']);
    await db.delete(STORES.WORLDS, 'a');
    assert.equal(await db.get(STORES.WORLDS, 'a'), undefined);
  }
});

test('openDatabase: falls back from IndexedDB to localStorage to memory without throwing', async () => {
  const broken = { open: () => { throw new Error('denied'); } };
  const goodStorage = { setItem() {}, removeItem() {}, getItem: () => null, key: () => null, length: 0 };
  assert.equal((await openDatabase({ idb: broken, storage: goodStorage })).kind, 'localstorage');
  const badStorage = { setItem() { throw new Error('quota'); } };
  assert.equal((await openDatabase({ idb: broken, storage: badStorage })).kind, 'memory');
  // (null, not undefined: undefined would pick up the global fake IndexedDB via the default parameter)
  assert.equal((await openDatabase({ idb: null, storage: null })).kind, 'memory');
  assert.equal((await openDatabase({ idb: new IDBFactory(), storage: null })).kind, 'indexeddb');
});

test('WorldStorage: save/load/list/delete', async () => {
  const ws = new WorldStorage(await freshDb());
  await ws.save(goodWorld({ id: 'a', name: 'Alpha' }));
  await new Promise((r) => setTimeout(r, 5));
  await ws.save(goodWorld({ id: 'b', name: 'Beta' }));
  const list = await ws.list();
  assert.deepEqual(list.map((w) => w.name), ['Beta', 'Alpha'], 'newest first');
  assert.equal(list[0].editCount, 2, 'edits [10,3,11,0] = two (index,id) pairs');
  const loaded = await ws.load('a');
  assert.equal(loaded.ok, true);
  assert.equal(loaded.world.name, 'Alpha');
  await ws.delete('a');
  assert.equal((await ws.load('a')).ok, false);
});

test('WorldStorage: refuses to save a record that could not be loaded again', async () => {
  const ws = new WorldStorage(await freshDb());
  await assert.rejects(() => ws.save({ id: 'x', seed: 'bad' }), /Refusing to save invalid world/);
  assert.deepEqual(await ws.list(), []);
});

test('WorldStorage: a corrupted record is recovered from the rolling backup', async () => {
  const db = await freshDb();
  let now = 1_000_000;
  const ws = new WorldStorage(db, new BackupManager(db, { minIntervalMs: 1000, now: () => now }));
  await ws.save(goodWorld({ id: 'w', name: 'Good v1' })); // first write: no previous -> no backup
  now += 5000;
  await ws.save(goodWorld({ id: 'w', name: 'Good v2' })); // backs up v1
  now += 5000;
  // Corrupt the primary behind the game's back.
  await db.put(STORES.WORLDS, 'w', { id: 'w', seed: 'garbage' });
  const r = await ws.load('w');
  assert.equal(r.ok, true);
  assert.equal(r.recovered, true);
  assert.equal(r.world.name, 'Good v1');
  const listed = await ws.list();
  assert.equal(listed[0].recovered, true);
});

test('WorldStorage: corrupt record with no backup fails cleanly instead of throwing', async () => {
  const db = await freshDb();
  const ws = new WorldStorage(db);
  await db.put(STORES.WORLDS, 'w', 'not even an object');
  const r = await ws.load('w');
  assert.equal(r.ok, false);
  assert.ok(r.errors.length);
  assert.deepEqual(await ws.list(), [], 'corrupt worlds are skipped in the list');
});

test('BackupManager: does not overwrite a fresh backup with a newer (possibly bad) one', async () => {
  const db = await freshDb();
  let now = 0;
  const bm = new BackupManager(db, { minIntervalMs: 1000, now: () => now });
  assert.equal(await bm.maybeBackup('w', { v: 1 }), true);
  now = 500;
  assert.equal(await bm.maybeBackup('w', { v: 2 }), false);
  assert.deepEqual(await bm.read('w'), { v: 1 });
  now = 2000;
  assert.equal(await bm.maybeBackup('w', { v: 3 }), true);
  assert.deepEqual(await bm.read('w'), { v: 3 });
});

test('WorldStorage: a world saved by a newer version is not loaded or overwritten silently', async () => {
  const db = await freshDb();
  const ws = new WorldStorage(db);
  await db.put(STORES.WORLDS, 'f', goodWorld({ id: 'f', version: 999 }));
  const r = await ws.load('f');
  assert.equal(r.ok, false);
});

test('SaveManager: settings persist (debounced + flush) and invalid stored settings are repaired', async () => {
  const db = await freshDb();
  const sm = new SaveManager(db, { mobile: false });
  assert.deepEqual(await sm.loadSettings(), defaultSettings());
  sm.saveSettings({ ...defaultSettings(), preset: 'high', fov: 100 });
  await sm.flushSettings();
  const again = await new SaveManager(db).loadSettings();
  assert.equal(again.preset, 'high');
  assert.equal(again.fov, 100);
  await db.put(STORES.SETTINGS, 'settings', { preset: 'bogus', fov: 'x' });
  assert.deepEqual(await new SaveManager(db).loadSettings(), defaultSettings());
});

test('SaveManager: continue picks the last played world, else the newest, else null', async () => {
  const db = await freshDb();
  const sm = new SaveManager(db);
  assert.equal(await sm.getContinueWorld(), null);
  await sm.worlds.save(goodWorld({ id: 'a', name: 'A' }));
  await new Promise((r) => setTimeout(r, 5));
  await sm.worlds.save(goodWorld({ id: 'b', name: 'B' }));
  assert.equal((await sm.getContinueWorld()).name, 'B', 'newest when nothing remembered');
  await sm.setLastWorldId('a');
  assert.equal((await sm.getContinueWorld()).name, 'A');
  await sm.worlds.delete('a');
  assert.equal((await sm.getContinueWorld()).name, 'B', 'falls back when the remembered world is gone');
});
