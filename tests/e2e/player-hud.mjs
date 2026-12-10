/**
 * Phase C e2e: screenshots of the restyled player avatar (front/side/back) and HUD in the REAL game
 * (headless Chrome, software WebGL). Software rendering says nothing about real-GPU performance.
 *   npm run build && npm run test:e2e:playerhud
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
const server = await preview({ root, preview: { port: 4176, host: '127.0.0.1', strictPort: true }, logLevel: 'error' });
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome',
  headless: true,
  args: ['--no-sandbox', '--disable-setuid-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
const problems = [];
try {
  const page = await (await browser.createBrowserContext()).newPage();
  page.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error' || (m.type() === 'warning' && /shader|webgl|texture/i.test(m.text()))) problems.push(`${m.type()}: ${m.text()}`); });
  await page.setViewport({ width: 1280, height: 720 });
  await page.goto('http://127.0.0.1:4176/?debug&nolock', { waitUntil: 'load' });
  await page.waitForFunction(() => window.__PW__?.state?.current === 'menu', { timeout: 60000 });
  await page.evaluate(() => window.__PW__.startWorld({ name: 'Skin Test', seed: 12345 }));
  await page.waitForFunction(() => window.__PW__?.state?.current === 'playing', { timeout: 120000 });
  await page.evaluate(() => { const g = window.__PW__; g.session.daynight.setTime(0.45); g.session.daynight.paused = true; });
  await sleep(3000);
  await page.screenshot({ path: path.join(outDir, 'c7-hud-first-person.png') });
  const hud = await page.evaluate(() => {
    const q = (s) => document.querySelector(s);
    const cs = (el) => getComputedStyle(el);
    return {
      slots: document.querySelectorAll('.slot').length,
      hotbarRadius: cs(q('.hotbar')).borderRadius,
      selectedShadow: cs(q('.slot.selected')).boxShadow !== 'none',
      barIcon: getComputedStyle(q('.bar-health'), '::before').backgroundImage.startsWith('url('),
    };
  });
  check('HUD: 9 slots, square pixel frame, selected slot highlighted', hud.slots === 9 && hud.hotbarRadius === '0px' && hud.selectedShadow, JSON.stringify(hud));
  check('HUD: pixel heart icon is applied to the health bar', hud.barIcon);

  // Third person from several sides. Yaw 0 faces -Z; the camera sits behind the player.
  await page.keyboard.press('KeyV');
  await sleep(500);
  const views = { back: 0, side: Math.PI / 2, front: Math.PI, quarter: Math.PI * 0.75 };
  for (const [name, off] of Object.entries(views)) {
    await page.evaluate((o) => { const g = window.__PW__; g.model.yawOffset = o; g.player.pitch = -0.1; }, off);
    await sleep(700);
    await page.screenshot({ path: path.join(outDir, `c8-player-${name}.png`), clip: { x: 440, y: 120, width: 400, height: 440 } });
  }
  await page.evaluate(() => { window.__PW__.model.yawOffset = 0; });
  const visible = await page.evaluate(() => window.__PW__.model.group.visible);
  check('avatar visible in third person', visible);
  check('no page errors / console errors / shader warnings', problems.length === 0, problems.slice(0, 3).join(' | '));
} catch (e) {
  check('player/HUD e2e completed', false, e.stack ?? e.message);
} finally {
  await browser.close();
  await server.close();
}
const failed = results.filter((x) => !x).length;
console.log(`\n${results.length - failed}/${results.length} checks passed`);
process.exit(failed ? 1 : 0);
