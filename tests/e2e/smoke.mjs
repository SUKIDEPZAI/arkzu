/**
 * End-to-end smoke test: drives the BUILT game in a real (headless) Chrome.
 *
 *   npm run build && npm run test:e2e
 *
 * Environment:
 *   CHROME_PATH  path to a Chrome/Chromium binary (default /usr/bin/google-chrome)
 *   E2E_OUT      directory for screenshots (default tests/e2e/out)
 *
 * What this proves: the real input handlers, game loop, WebGL rendering,
 * IndexedDB saving and UI work together. What it does NOT prove: performance on
 * real GPUs (headless uses a software renderer) or behaviour on a physical
 * Android device. Touch is exercised through Chrome's touch emulation only.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';
import { preview } from 'vite';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const outDir = path.resolve(process.env.E2E_OUT ?? path.join(root, 'tests/e2e/out'));
fs.mkdirSync(outDir, { recursive: true });

const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok: !!ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`);
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const server = await preview({ root, preview: { port: 4173, host: '127.0.0.1', strictPort: true }, logLevel: 'error' });
const url = `http://127.0.0.1:4173/?debug&nolock`;

const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome',
  headless: true,
  args: [
    '--no-sandbox',
    '--disable-setuid-sandbox',
    '--use-gl=angle',
    '--use-angle=swiftshader',
    '--enable-unsafe-swiftshader',
    '--ignore-gpu-blocklist',
    '--autoplay-policy=no-user-gesture-required',
  ],
});

const problems = [];
function watch(page, label) {
  page.on('pageerror', (e) => problems.push(`${label} pageerror: ${e.message}`));
  page.on('console', (m) => {
    if (m.type() === 'error') problems.push(`${label} console.error: ${m.text()}`);
  });
}

const state = (page) => page.evaluate(() => window.__PW__.getDebugState());
const waitState = (page, s, timeout = 120000) =>
  page.waitForFunction((want) => window.__PW__?.state?.current === want, { timeout }, s);
const clickText = (page, text) =>
  page.evaluate((t) => {
    const b = [...document.querySelectorAll('button')].find((x) => x.offsetParent !== null && x.textContent.trim().toLowerCase().startsWith(t.toLowerCase()));
    if (!b) return false;
    b.click();
    return true;
  }, text);
const shot = (page, name) => page.screenshot({ path: path.join(outDir, `${name}.png`) });
const voxel = (page, x, y, z) => page.evaluate((a, b, c) => window.__PW__.session.chunks.getVoxel(a, b, c), x, y, z);

/** Turns the player toward a direction with 6 blocks of level, unobstructed ground. */
const faceOpenGround = (page) =>
  page.evaluate(() => {
    const g = window.__PW__;
    const c = g.session.chunks;
    const p = g.player.position;
    const fy = Math.floor(p.y + 0.05);
    for (let k = 0; k < 8; k++) {
      const yaw = (k * Math.PI) / 4;
      let ok = true;
      for (let d = 1; d <= 6 && ok; d++) {
        const x = Math.floor(p.x - Math.sin(yaw) * d);
        const z = Math.floor(p.z - Math.cos(yaw) * d);
        if (c.isSolid(x, fy, z) || c.isSolid(x, fy + 1, z) || c.isSolid(x, fy + 2, z) || !c.isSolid(x, fy - 1, z)) ok = false;
      }
      if (ok) {
        g.player.yaw = yaw;
        return yaw;
      }
    }
    return null;
  });

/**
 * Pitches the view down until the crosshair hits a block that is NOT in the
 * player's own column (so breaking it cannot drop the player into the hole).
 */
const aimAtSideBlock = (page) =>
  page.evaluate(() => {
    const g = window.__PW__;
    const p = g.player.position;
    const eye = { x: p.x, y: p.y + 1.62, z: p.z };
    for (const pitch of [-0.5, -0.6, -0.7, -0.8, -0.9, -1.0, -0.4, -0.3]) {
      g.interaction.updateTarget(eye, g.player.yaw, pitch);
      const t = g.interaction.target;
      if (t && !(t.x === Math.floor(p.x) && t.z === Math.floor(p.z)) && t.distance > 1.2) {
        g.player.pitch = pitch;
        return true;
      }
    }
    return false;
  });

try {
  // ------------------------------------------------------------ desktop
  // Separate browser contexts = separate IndexedDB, so desktop and phone runs cannot contaminate each other.
  const desktopContext = await browser.createBrowserContext();
  const page = await desktopContext.newPage();
  watch(page, 'desktop');
  await page.setViewport({ width: 1280, height: 720 });
  await page.evaluateOnNewDocument(() => {
    window.__closeCalled = false;
    window.close = () => {
      window.__closeCalled = true;
    };
  });
  await page.goto(url, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__PW__?.state?.current === 'menu', { timeout: 60000 });

  const menuButtons = await page.evaluate(() => [...document.querySelectorAll('.menu-buttons .btn')].filter((b) => b.offsetParent).map((b) => b.textContent.trim()));
  check('menu shows Play/New World/Load World/Settings/Controls/Exit', ['Play', 'New World', 'Load World', 'Settings', 'Controls', 'Exit'].every((n) => menuButtons.includes(n)), menuButtons.join(' | '));
  check('Continue is hidden on a fresh profile', !menuButtons.some((b) => b.startsWith('Continue')));
  const backend = (await state(page)).backend;
  check('IndexedDB backend is in use', backend === 'indexeddb', backend);
  await sleep(2500); // let the 3D backdrop stream in
  await shot(page, '01-menu');
  const backdrop = await state(page);
  check('3D menu backdrop streamed chunks', backdrop.world && backdrop.world.meshed > 5, `meshed ${backdrop.world?.meshed}`);

  // Controls dialog
  await clickText(page, 'Controls');
  check('Controls dialog opens with key table', await page.evaluate(() => !!document.querySelector('.controls-table') && document.querySelector('.dialog-title').textContent === 'Controls'));
  await page.evaluate(() => document.querySelector('.dialog-close').click());
  check('dialog closes', await page.evaluate(() => document.querySelector('.dialog-backdrop').classList.contains('hidden')));

  // Settings dialog: preset buttons + sliders persist
  await clickText(page, 'Settings');
  await page.evaluate(() => document.querySelector('[data-preset="high"]').click());
  let settings = await page.evaluate(() => ({ ...window.__PW__.settings }));
  check('High preset applies distance + shadows', settings.preset === 'high' && settings.renderDistance === 8 && settings.shadows === true, JSON.stringify(settings));
  await page.evaluate(() => document.querySelector('[data-preset="low"]').click());
  settings = await page.evaluate(() => ({ ...window.__PW__.settings }));
  check('Low preset applies distance + no shadows', settings.preset === 'low' && settings.renderDistance === 3 && settings.shadows === false);
  await page.evaluate(() => {
    const fov = document.querySelector('[data-setting="fov"]');
    fov.value = '95';
    fov.dispatchEvent(new Event('input', { bubbles: true }));
  });
  check('FOV slider updates the live camera', (await page.evaluate(() => window.__PW__.cameraCtl.camera.fov)) === 95);
  await page.evaluate(() => document.querySelector('.dialog-close').click());
  await sleep(700); // debounce -> IndexedDB

  // New world with an explicit seed
  await clickText(page, 'New World');
  await page.evaluate(() => {
    const inputs = document.querySelectorAll('.dialog input[type="text"]');
    inputs[0].value = 'E2E World';
    inputs[1].value = '12345';
  });
  await page.evaluate(() => document.querySelector('.dialog form').requestSubmit());
  check('loading screen appears', await page.evaluate(() => !document.querySelector('.screen.loading').classList.contains('hidden')) || (await state(page)).state === 'playing');
  await waitState(page, 'playing');
  await sleep(500);
  let s = await state(page);
  check('entered the world (seed 12345)', s.world?.seed === 12345 && s.world.name === 'E2E World', JSON.stringify(s.world));
  check('HUD visible, menu hidden', await page.evaluate(() => !document.querySelector('.hud').classList.contains('hidden') && document.querySelector('.screen.menu').classList.contains('hidden')));
  check('player is standing on the ground', s.player.onGround === true, `y=${s.player.y.toFixed(2)}`);
  check('chunks are streaming', s.world.meshed > 10, `meshed ${s.world.meshed}`);
  const hotbarSlots = await page.evaluate(() => document.querySelectorAll('.hotbar .slot').length);
  const icons = await page.evaluate(() => [...document.querySelectorAll('.hotbar .slot-icon')].every((i) => i.src.startsWith('data:image/png')));
  check('hotbar has 9 slots with block icons', hotbarSlots === 9 && icons);
  await shot(page, '02-first-person');

  // Jump first, at the spawn point: findSpawn() guarantees open sky there (no tree canopy, no water).
  await page.mouse.move(640, 360);
  await sleep(500);
  const before = (await state(page)).player;
  await page.keyboard.down('Space');
  let peak = before.y;
  for (let i = 0; i < 14; i++) {
    await sleep(60);
    peak = Math.max(peak, (await state(page)).player.y);
  }
  await page.keyboard.up('Space');
  check('Space jumps (rises > 0.8 block)', peak - before.y > 0.8, `rise ${(peak - before.y).toFixed(2)}`);
  await sleep(1200);

  // Movement
  const p0 = s.player;
  const yaw = await faceOpenGround(page);
  check('found open ground to walk on', yaw !== null);
  await page.keyboard.down('KeyW');
  await sleep(1500);
  await page.keyboard.up('KeyW');
  const p1 = (await state(page)).player;
  const along = (p1.x - p0.x) * -Math.sin(yaw) + (p1.z - p0.z) * -Math.cos(yaw); // distance along the facing direction
  check('W moves the player forward along the view direction', along > 0.8, `moved ${along.toFixed(2)} blocks, fps ${s.fps.toFixed(0)}`);

  // Sprint costs stamina
  await page.keyboard.down('KeyW');
  await page.keyboard.down('ShiftLeft');
  await sleep(1200);
  const sprinting = (await state(page)).player;
  await page.keyboard.up('ShiftLeft');
  await page.keyboard.up('KeyW');
  check('sprinting drains stamina', sprinting.stamina < 100, `stamina ${sprinting.stamina.toFixed(1)}`);

  // Break + place using real mouse events, aiming straight down
  await sleep(1500); // come to rest after the jump
  check('found a block in front of the player to aim at', await aimAtSideBlock(page));
  await sleep(600);
  s = await state(page);
  check('crosshair targets a block ahead', !!s.target, JSON.stringify(s.target && { x: s.target.x, y: s.target.y, z: s.target.z }));
  const t = s.target;
  const idBefore = await voxel(page, t.x, t.y, t.z);
  check('target cell is solid before breaking', idBefore !== 0);
  await page.mouse.down({ button: 'left' });
  await sleep(25); // deliberately shorter than a frame: tests the click latch
  await page.mouse.up({ button: 'left' });
  await sleep(500);
  const idAfter = await voxel(page, t.x, t.y, t.z);
  check('left click breaks the block (even a very short click)', idAfter === 0, `${idBefore} -> ${idAfter}`);

  await sleep(400);
  const aim = (await state(page)).target;
  const selectedId = await page.evaluate(() => window.__PW__.player.inventory.selectedBlockId);
  check('after breaking, the crosshair still has a block to build against', !!aim);
  const place = { x: aim.px, y: aim.py, z: aim.pz };
  check('the placement cell is empty before placing', (await voxel(page, place.x, place.y, place.z)) === 0);
  await page.mouse.down({ button: 'right' });
  await sleep(25);
  await page.mouse.up({ button: 'right' });
  await sleep(500);
  const placed = await voxel(page, place.x, place.y, place.z);
  check('right click places the selected block (even a very short click)', placed === selectedId, `voxel ${placed}, selected id ${selectedId}`);

  // Safety rule: a block can never be placed inside the player.
  const here = await page.evaluate(() => {
    const g = window.__PW__;
    const p = g.player.position;
    const before = g.session.chunks.getVoxel(Math.floor(p.x), Math.floor(p.y), Math.floor(p.z));
    const saved = g.interaction.target;
    g.interaction.target = { px: Math.floor(p.x), py: Math.floor(p.y), pz: Math.floor(p.z) }; // aim "at" the player's own cell
    const ok = g.interaction.placeBlock();
    g.interaction.target = saved;
    return { before, ok, after: g.session.chunks.getVoxel(Math.floor(p.x), Math.floor(p.y), Math.floor(p.z)) };
  });
  check('placing a block inside the player is refused', here.ok === false && here.after === here.before);

  // Hotbar keys
  await page.keyboard.press('Digit3');
  await sleep(100);
  check('Digit3 selects hotbar slot 3 (stone)', (await state(page)).player.selected === 'stone');
  check('HUD highlights slot 3', await page.evaluate(() => document.querySelectorAll('.hotbar .slot')[2].classList.contains('selected')));
  await page.evaluate(() => document.querySelector('.hotbar .slot:nth-child(6)').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true })));
  await sleep(100);
  check('tapping a hotbar slot selects it (touch/mouse)', (await state(page)).player.selected === 'log');

  // Break a block next to the world edge of a chunk to test remeshing? (covered in unit tests)
  // Unbreakable bedrock feedback is covered by unit tests of the interaction rules.

  // View toggle + third-person screenshot
  await page.keyboard.press('KeyV');
  await sleep(600);
  check('V switches to third person and shows the avatar', (await state(page)).mode === 'third' && (await page.evaluate(() => window.__PW__.model.group.visible)));
  await page.evaluate(() => { window.__PW__.player.pitch = -0.25; window.__PW__.player.yaw = 0.6; });
  await sleep(500);
  await shot(page, '03-third-person');
  await page.keyboard.press('KeyV');
  await sleep(300);
  check('V switches back to first person', (await state(page)).mode === 'first');

  // F3 debug overlay
  await page.keyboard.press('F3');
  await sleep(300);
  const dbg = await page.evaluate(() => document.querySelector('.hud-info').textContent);
  check('F3 shows debug info (XYZ, chunks)', /XYZ/.test(dbg) && /Chunks/.test(dbg), dbg.split('\n')[1] ?? '');
  await page.keyboard.press('F3');

  // Pause / resume
  await page.evaluate(() => { window.__PW__.player.pitch = 0; });
  await page.keyboard.press('Escape');
  await sleep(300);
  check('Escape pauses and shows the pause menu', (await state(page)).state === 'paused' && (await page.evaluate(() => !document.querySelector('.screen.pause').classList.contains('hidden'))));
  const frozen = (await state(page)).player;
  await page.keyboard.down('KeyW');
  await sleep(500);
  await page.keyboard.up('KeyW');
  const frozen2 = (await state(page)).player;
  check('game is frozen while paused', Math.hypot(frozen.x - frozen2.x, frozen.z - frozen2.z) < 0.01);
  await shot(page, '04-pause');
  await clickText(page, 'Resume');
  await sleep(300);
  check('Resume returns to playing', (await state(page)).state === 'playing');

  // Falling out of the sky: fall damage then survive/respawn logic
  await page.evaluate(() => { const g = window.__PW__; const p = g.player; p.teleport(p.position.x, p.position.y + 12, p.position.z); g.controller.resetFall(); });
  await sleep(2500);
  const hurt = (await state(page)).player;
  check('a 12-block fall causes damage', hurt.health < 100, `health ${hurt.health.toFixed(0)}`);

  // Save & quit, Continue
  const editsBefore = await page.evaluate(() => Object.keys(window.__PW__.session.chunks.serializeEdits()).length);
  const posBefore = (await state(page)).player;
  await clickText(page, 'Save game').catch(() => {});
  await page.keyboard.press('Escape');
  await sleep(300);
  await clickText(page, 'Save & quit');
  await waitState(page, 'menu', 30000);
  await sleep(500);
  const menu2 = await page.evaluate(() => [...document.querySelectorAll('.menu-buttons .btn')].filter((b) => b.offsetParent).map((b) => b.textContent.trim()));
  check('after Save & quit the menu offers Continue with the world name', menu2.some((b) => b.startsWith('Continue') && b.includes('E2E World')), menu2.join(' | '));
  check('edits were recorded before saving', editsBefore >= 1, `${editsBefore} chunk(s) edited`);

  // Reload the whole page: data must survive in IndexedDB
  await page.reload({ waitUntil: 'load' });
  await page.waitForFunction(() => window.__PW__?.state?.current === 'menu', { timeout: 60000 });
  await sleep(800);
  const settingsAfter = await page.evaluate(() => ({ ...window.__PW__.settings }));
  check('settings survived a reload (low preset, fov 95)', settingsAfter.preset === 'low' && settingsAfter.fov === 95, JSON.stringify({ p: settingsAfter.preset, f: settingsAfter.fov }));
  check('Continue is offered after reload', await clickText(page, 'Continue'));
  await waitState(page, 'playing');
  await sleep(600);
  s = await state(page);
  check('same world and seed restored', s.world.seed === 12345 && s.world.name === 'E2E World');
  check('player position restored', Math.hypot(s.player.x - posBefore.x, s.player.z - posBefore.z) < 1.5, `dx ${(s.player.x - posBefore.x).toFixed(2)}`);
  const restoredPlaced = await voxel(page, place.x, place.y, place.z);
  const restoredBroken = await voxel(page, t.x, t.y, t.z);
  check('placed block persisted across reload', restoredPlaced === selectedId, `voxel ${restoredPlaced}`);
  check('broken block stayed broken across reload', restoredBroken === (place.x === t.x && place.y === t.y && place.z === t.z ? selectedId : 0), `voxel ${restoredBroken}`);
  const sameEdits = await page.evaluate(() => Object.keys(window.__PW__.session.chunks.serializeEdits()).length);
  check('edit set restored', sameEdits === editsBefore, `${sameEdits} vs ${editsBefore}`);
  await shot(page, '05-after-reload');

  // Load World dialog + delete
  await page.keyboard.press('Escape');
  await sleep(300);
  await clickText(page, 'Save & quit');
  await waitState(page, 'menu', 30000);
  await sleep(300);
  await clickText(page, 'Load World');
  await sleep(600);
  const rows = await page.evaluate(() => [...document.querySelectorAll('.world-row strong')].map((e) => e.textContent));
  check('Load World lists the saved world', rows.includes('E2E World'), rows.join(','));
  await shot(page, '06-load-world');
  await page.evaluate(() => document.querySelector('.world-row .btn-danger').click());
  await page.evaluate(() => document.querySelector('.world-row .btn-danger').click()); // confirm
  await sleep(700);
  const rowsAfter = await page.evaluate(() => document.querySelectorAll('.world-row').length);
  check('Delete (with confirmation) removes the world', rowsAfter === 0);
  await page.evaluate(() => document.querySelector('.dialog-close').click());
  await sleep(300);
  const continueVisible = await page.evaluate(() => [...document.querySelectorAll('.menu-buttons .btn')].some((b) => b.offsetParent && b.textContent.startsWith('Continue')));
  check('Continue disappears once the world is deleted', !continueVisible);

  // Quick Play + Exit
  await clickText(page, 'Play');
  await waitState(page, 'playing');
  check('Play quick-starts a random world', (await state(page)).state === 'playing');
  await page.keyboard.press('Escape');
  await sleep(200);
  await clickText(page, 'Save & quit');
  await waitState(page, 'menu', 30000);
  await sleep(300);
  await clickText(page, 'Exit');
  await sleep(500);
  check('Exit saves, tries to close and explains', (await page.evaluate(() => window.__closeCalled)) && (await page.evaluate(() => document.querySelector('.dialog-title').textContent)) === 'Thanks for playing');
  await page.close();

  // -------------------------------------------------------------- Android
  const phoneContext = await browser.createBrowserContext();
  const phone = await phoneContext.newPage();
  watch(phone, 'phone');
  await phone.emulate({
    viewport: { width: 844, height: 390, deviceScaleFactor: 2, isMobile: true, hasTouch: true, isLandscape: true },
    userAgent: 'Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Mobile Safari/537.36',
  });
  await phone.goto(`http://127.0.0.1:4173/?debug`, { waitUntil: 'load' });
  await phone.waitForFunction(() => window.__PW__?.state?.current === 'menu', { timeout: 60000 });
  await sleep(1500);
  const mob = await phone.evaluate(() => ({ mobile: window.__PW__.mobile, touch: window.__PW__.useTouch, preset: window.__PW__.settings.preset, auto: window.__PW__.settings.autoJump }));
  check('touch device detected: low preset + auto-jump + touch controls', mob.mobile && mob.touch && mob.preset === 'low' && mob.auto, JSON.stringify(mob));
  await shot(phone, '07-phone-menu');
  // Fixed seed (not the random quick-play world) so the touch checks always start on the same terrain.
  await phone.evaluate(() => window.__PW__.startWorld({ name: 'Phone Test', seed: 12345 }));
  await waitState(phone, 'playing');
  await sleep(1000);
  const touchVisible = await phone.evaluate(() => !document.querySelector('.touch-controls').classList.contains('hidden'));
  check('touch controls are visible while playing', touchVisible);
  await shot(phone, '08-phone-hud');
  const layout = await phone.evaluate(() => {
    const r = (sel) => { const e = document.querySelector(sel); const b = e.getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width, h: b.height }; };
    return { jump: r('.touch-jump'), brk: r('.touch-break'), place: r('.touch-place'), hotbar: r('.hotbar'), pause: r('.touch-pause'), vw: innerWidth, vh: innerHeight };
  });
  const inside = (b) => b.x >= 0 && b.y >= 0 && b.x + b.w <= layout.vw && b.y + b.h <= layout.vh;
  check('all touch buttons and the hotbar fit on screen', [layout.jump, layout.brk, layout.place, layout.hotbar, layout.pause].every(inside), JSON.stringify(layout.hotbar));
  const overlap = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
  check('touch buttons do not overlap each other or the hotbar', !overlap(layout.jump, layout.brk) && !overlap(layout.jump, layout.place) && !overlap(layout.brk, layout.place) && !overlap(layout.hotbar, layout.pause) && !overlap(layout.hotbar, layout.place), '');

  // Joystick: drag up in the left zone -> forward movement
  await phone.evaluate(() => { window.__PW__.player.yaw = 0; });
  const m0 = (await state(phone)).player;
  await phone.touchscreen.touchStart(150, 300);
  await phone.touchscreen.touchMove(150, 250);
  await phone.touchscreen.touchMove(150, 220);
  await sleep(1500);
  const m1 = (await state(phone)).player;
  await phone.touchscreen.touchEnd();
  check('virtual joystick moves the player forward', Math.hypot(m1.x - m0.x, m1.z - m0.z) > 0.8 && m1.z < m0.z, `moved ${Math.hypot(m1.x - m0.x, m1.z - m0.z).toFixed(2)}`);
  await sleep(400);
  const m2 = (await state(phone)).player;
  await sleep(400);
  const m3 = (await state(phone)).player;
  check('player stops when the thumb is released', Math.hypot(m3.x - m2.x, m3.z - m2.z) < 0.05);

  // Look: drag in the right zone changes yaw
  const yaw0 = (await state(phone)).player.yaw;
  await phone.touchscreen.touchStart(600, 200);
  await phone.touchscreen.touchMove(660, 200);
  await phone.touchscreen.touchMove(720, 200);
  await phone.touchscreen.touchEnd();
  await sleep(200);
  const yaw1 = (await state(phone)).player.yaw;
  check('dragging the right side turns the camera', Math.abs(yaw1 - yaw0) > 0.1, `dyaw ${(yaw1 - yaw0).toFixed(2)}`);

  // Touch break / place buttons
  // The world seed is random per run: make sure we are not standing against a ledge before aiming.
  await faceOpenGround(phone);
  const aimedOk = await aimAtSideBlock(phone);
  check('touch: found a block ahead to aim at', aimedOk, aimedOk ? '' : JSON.stringify((await state(phone))));
  await sleep(700);
  const ts = await state(phone);
  const tt = ts.target;
  check('touch: crosshair has a target', !!tt);
  const tid = await voxel(phone, tt.x, tt.y, tt.z);
  const center = (sel) => phone.evaluate((q) => { const b = document.querySelector(q).getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; }, sel);
  const bb = await center('.touch-break');
  await phone.touchscreen.tap(bb.x, bb.y);
  await sleep(900);
  check('tapping the pickaxe button breaks the block', (await voxel(phone, tt.x, tt.y, tt.z)) === 0 && tid !== 0);
  await sleep(500);
  const aimT = (await state(phone)).target;
  const placeCell = { x: aimT.px, y: aimT.py, z: aimT.pz };
  const pb = await center('.touch-place');
  await phone.touchscreen.tap(pb.x, pb.y);
  await sleep(900);
  check('tapping the place button places a block', (await voxel(phone, placeCell.x, placeCell.y, placeCell.z)) !== 0);

  // Jump button (software rendering runs at a few FPS, so sample for long enough to see the whole arc)
  await phone.evaluate(() => { window.__PW__.player.pitch = 0; });
  await sleep(1500);
  const fpsPhone = (await state(phone)).fps;
  const j0 = (await state(phone)).player.y;
  const jb = await center('.touch-jump');
  await phone.touchscreen.touchStart(jb.x, jb.y);
  let jpeak = j0;
  for (let i = 0; i < 30; i++) {
    await sleep(100);
    jpeak = Math.max(jpeak, (await state(phone)).player.y);
    if (i === 3) await phone.touchscreen.touchEnd(); // tap-length hold: one jump, not a bunny hop
  }
  check('jump button jumps', jpeak - j0 > 0.8, `rise ${(jpeak - j0).toFixed(2)}, software-rendered fps ${fpsPhone.toFixed(0)}`);

  // View + pause buttons
  const vb = await center('.touch-view');
  await phone.touchscreen.tap(vb.x, vb.y);
  await sleep(400);
  check('view button switches to third person', (await state(phone)).mode === 'third');
  await phone.touchscreen.tap(vb.x, vb.y);
  const pz = await center('.touch-pause');
  await phone.touchscreen.tap(pz.x, pz.y);
  await sleep(400);
  check('pause button pauses; touch controls hide', (await state(phone)).state === 'paused' && (await phone.evaluate(() => document.querySelector('.touch-controls').classList.contains('hidden'))));
  await shot(phone, '09-phone-pause');
  await clickText(phone, 'Resume');
  await sleep(300);
  check('resume restores touch controls', (await state(phone)).state === 'playing' && (await phone.evaluate(() => !document.querySelector('.touch-controls').classList.contains('hidden'))));
  await phone.close();
} catch (err) {
  check('e2e script completed without throwing', false, err.stack ?? String(err));
} finally {
  await browser.close();
  await server.close();
}

const realProblems = problems.filter((p) => !/favicon|Failed to load resource/.test(p));
check('no uncaught page errors or console.error output', realProblems.length === 0, realProblems.slice(0, 3).join(' || '));

const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} checks passed. Screenshots: ${outDir}`);
fs.writeFileSync(path.join(outDir, 'results.json'), JSON.stringify({ results, problems }, null, 2));
process.exit(failed.length ? 1 : 0);
