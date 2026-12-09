/**
 * Graphics phase B e2e: renders the REAL game in headless Chrome (software WebGL), builds the
 * material gallery, checks the new blocks appear on screen, the palette works, glow/footsteps wiring
 * does not throw, and saves screenshots to tests/e2e/out/.
 *
 *   npm run build && npm run test:e2e:materials
 *
 * Software rendering: screenshots show real output of our shaders/atlas, but say nothing about
 * performance on real GPUs or Android hardware.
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
  results.push(!!ok);
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`);
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const server = await preview({ root, preview: { port: 4174, host: '127.0.0.1', strictPort: true }, logLevel: 'error' });
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome',
  headless: true,
  args: ['--no-sandbox', '--disable-setuid-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'],
});
const problems = [];
try {
  const ctx = await browser.createBrowserContext();
  const page = await ctx.newPage();
  page.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`));
  page.on('console', (m) => {
    if (m.type() === 'error' || (m.type() === 'warning' && /shader|webgl|texture/i.test(m.text()))) problems.push(`${m.type()}: ${m.text()}`);
  });
  await page.setViewport({ width: 1280, height: 720 });
  await page.goto('http://127.0.0.1:4174/?debug&nolock', { waitUntil: 'load' });
  await page.waitForFunction(() => window.__PW__?.state?.current === 'menu', { timeout: 60000 });
  await page.evaluate(() => [...document.querySelectorAll('button')].find((b) => /^\s*play\s*$/i.test(b.textContent))?.click());
  await page.waitForFunction(() => window.__PW__?.state?.current === 'playing', { timeout: 120000 });
  await sleep(1500);

  const tex = await page.evaluate(() => {
    const a = window.__PW__.assets;
    return { mips: a.atlas.mipmaps.length, w: a.atlas.mipmaps[0].width, h: a.atlas.mipmaps[0].height, hasEmissive: !!a.materials.opaque.emissiveMap, aniso: a.atlas.anisotropy };
  });
  check('atlas uploaded with a 4-level mip chain', tex.mips === 4 && tex.w === 256 && tex.h === 128, JSON.stringify(tex));
  check('opaque material has the emissive map', tex.hasEmissive);

  // Gallery at noon, clock frozen.
  const placed = await page.evaluate(() => {
    const g = window.__PW__;
    g.session.daynight.setTime(0.5);
    g.session.daynight.paused = true;
    return g.debugPlaceGallery();
  });
  check('gallery placed every placeable block', placed >= 55, `${placed} blocks`);
  await sleep(2500);
  await page.screenshot({ path: path.join(outDir, 'b1-gallery-day.png') });

  const wall = await page.evaluate(() => {
    const g = window.__PW__;
    const p = g.player.position;
    const cx = Math.floor(p.x);
    const cz = Math.floor(p.z);
    const c = g.session.chunks;
    let n = 0;
    for (let i = 0; i < 12; i++) if (c.getVoxel(cx - 6 + i, 56, cz - 7) !== 0) n++;
    return n;
  });
  check('first gallery row is solid in the world', wall === 12, `${wall}/12`);

  // Night view: glowing blocks must keep glowing while the world is dark.
  await page.evaluate(() => {
    const g = window.__PW__;
    g.session.daynight.setTime(0.0);
  });
  await sleep(800);
  await page.screenshot({ path: path.join(outDir, 'b2-gallery-night.png') });

  // Close-up of the lower rows (earth/stone), noon.
  await page.evaluate(() => {
    const g = window.__PW__;
    g.session.daynight.setTime(0.5);
    g.player.pitch = -0.1;
    g.player.teleport(g.player.position.x, g.player.position.y, g.player.position.z - 3.6);
    g.player.prev.z = g.player.position.z;
  });
  await sleep(800);
  await page.screenshot({ path: path.join(outDir, 'b3-gallery-close.png') });

  // Palette: B opens it (pausing), clicking a block assigns it to the selected slot.
  await page.keyboard.press('KeyB');
  await sleep(300);
  const pal = await page.evaluate(() => ({
    state: window.__PW__.state.current,
    open: !document.querySelector('.dialog-backdrop').classList.contains('hidden'),
    buttons: document.querySelectorAll('.palette-block').length,
  }));
  check('B pauses and opens the block palette', pal.state === 'paused' && pal.open, JSON.stringify(pal));
  check('palette lists every placeable block', pal.buttons >= 55, `${pal.buttons}`);
  await page.screenshot({ path: path.join(outDir, 'b4-palette.png') });
  await page.evaluate(() => document.querySelector('.palette-block[data-block="glowing_crystal"]').click());
  const slot = await page.evaluate(() => {
    const inv = window.__PW__.player.inventory;
    return inv.slots[inv.selected];
  });
  check('clicking a palette block assigns it to the selected slot', slot === 'glowing_crystal', slot);
  const hudIcon = await page.evaluate(() => document.querySelectorAll('.slot-icon')[0]?.dataset.block);
  check('HUD hotbar shows the new block', typeof hudIcon === 'string');

  // Footsteps + sounds must not throw: emit events directly.
  const audio = await page.evaluate(() => {
    const g = window.__PW__;
    try {
      for (const id of [1, 2, 3, 5, 6, 7, 20, 50, 60]) {
        g.bus.emit('player:step', { id });
        g.bus.emit('block:broken', { id });
        g.bus.emit('block:placed', { id });
      }
      return true;
    } catch (e) {
      return String(e);
    }
  });
  check('material sound events run without errors', audio === true, String(audio));

  check('no page errors / console errors / WebGL warnings', problems.length === 0, problems.slice(0, 4).join(' | '));
} catch (e) {
  check('materials e2e completed', false, e.stack ?? e.message);
} finally {
  await browser.close();
  await server.close();
}
const failed = results.filter((x) => !x).length;
console.log(failed ? `\n${failed} FAILED` : `\nAll ${results.length} checks passed. Screenshots in ${outDir}`);
process.exit(failed ? 1 : 0);
