/**
 * Graphics phase C e2e: renders the REAL game in headless Chrome (software WebGL), builds the tree
 * showcase (every tree + decor variant on a platform), checks plants are drawn through a single
 * InstancedMesh, that digging removes plants, that presets change plant counts, and saves screenshots.
 *
 *   npm run build && npm run test:e2e:vegetation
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

const server = await preview({ root, preview: { port: 4175, host: '127.0.0.1', strictPort: true }, logLevel: 'error' });
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome',
  headless: true,
  args: ['--no-sandbox', '--disable-setuid-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'],
});
const problems = [];
const shot = (page, name) => page.screenshot({ path: path.join(outDir, name) });
try {
  const ctx = await browser.createBrowserContext();
  const page = await ctx.newPage();
  page.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`));
  page.on('console', (m) => {
    if (m.type() === 'error' || (m.type() === 'warning' && /shader|webgl|texture|program/i.test(m.text()))) problems.push(`${m.type()}: ${m.text()}`);
  });
  await page.setViewport({ width: 1280, height: 720 });
  await page.goto('http://127.0.0.1:4175/?debug&nolock', { waitUntil: 'load' });
  await page.waitForFunction(() => window.__PW__?.state?.current === 'menu', { timeout: 60000 });
  await page.evaluate(() => window.__PW__.startWorld({ name: 'Veg Test', seed: 12345 }));
  await page.waitForFunction(() => window.__PW__?.state?.current === 'playing', { timeout: 120000 });
  await page.evaluate(() => {
    const g = window.__PW__;
    g.session.daynight.setTime(0.45);
    g.session.daynight.paused = true;
  });
  await sleep(4000);

  // ---- natural world --------------------------------------------------------------
  const nat = await page.evaluate(() => {
    const g = window.__PW__;
    const veg = g.session.vegetation;
    const scene = g.sceneManager.scene;
    let instanced = 0;
    scene.traverse((o) => { if (o.isInstancedMesh) instanced++; });
    return { stored: veg.storedCount, drawn: veg.count, instancedMeshes: instanced, gen: g.session.genVersion, preset: g.settings.preset };
  });
  check('new worlds use generator version 2', nat.gen === 2, `genVersion ${nat.gen}`);
  check('plants are stored for the loaded chunks', nat.stored > 300, `${nat.stored} stored`);
  check('plants are drawn', nat.drawn > 100, `${nat.drawn} instances (preset ${nat.preset})`);
  check('all plants share ONE InstancedMesh', nat.instancedMeshes === 1, `${nat.instancedMeshes}`);
  await shot(page, 'c1-meadow-day.png');

  // ground-level look at the meadow
  await page.evaluate(() => {
    const g = window.__PW__;
    g.player.pitch = -0.28;
  });
  await sleep(600);
  await shot(page, 'c2-meadow-lookdown.png');

  // ---- digging removes the plants on that block ------------------------------------
  const dig = await page.evaluate(async () => {
    const g = window.__PW__;
    const veg = g.session.vegetation;
    const chunks = g.session.chunks;
    // find a plant near the player and dig the block under it
    const p = g.player.position;
    let best = null;
    for (const [key, list] of veg.plants) {
      for (let i = 0; i < list.length; i += 9) {
        const d = (list[i] - p.x) ** 2 + (list[i + 2] - p.z) ** 2;
        if (!best || d < best.d) best = { d, x: Math.floor(list[i]), y: list[i + 1] - 1, z: Math.floor(list[i + 2]), key };
      }
    }
    const before = veg.storedCount;
    const hadAt = (x, z) => { let n = 0; for (const list of veg.plants.values()) for (let i = 0; i < list.length; i += 9) if (Math.floor(list[i]) === x && Math.floor(list[i + 2]) === z) n++; return n; };
    const plantsHere = hadAt(best.x, best.z);
    chunks.setVoxel(best.x, best.y + 1, best.z, 3); // build a block on top of the plant
    await new Promise((r) => setTimeout(r, 1200));
    return { plantsHere, after: hadAt(best.x, best.z), before, now: veg.storedCount };
  });
  check('a block placed on a plant removes it', dig.plantsHere >= 1 && dig.after === 0, JSON.stringify(dig));

  // ---- presets thin the meadow ----------------------------------------------------
  const counts = await page.evaluate(async () => {
    const g = window.__PW__;
    const out = {};
    for (const preset of ['high', 'medium', 'low']) {
      g.updateSettings({ preset });
      await new Promise((r) => setTimeout(r, 1500));
      out[preset] = { drawn: g.session.vegetation.count, wind: g.session.vegetation.quality.wind, radius: g.session.vegetation.quality.radius };
    }
    return out;
  });
  check('plant count: low < medium <= high', counts.low.drawn < counts.medium.drawn && counts.medium.drawn <= counts.high.drawn, JSON.stringify(counts));
  check('low preset has no wind, medium/high do', !counts.low.wind && counts.medium.wind && counts.high.wind);
  await page.evaluate(() => window.__PW__.updateSettings({ preset: 'medium' }));
  await sleep(1200);

  // ---- tree showcase -------------------------------------------------------------
  await page.evaluate(() => window.__PW__.session.daynight.setTime(0.45));
  const info = await page.evaluate(() => window.__PW__.debugTreeShowcase({ seed: 3 }));
  check('showcase placed >= 20 tree variants plus decor', info.trees >= 20 && info.decor >= 4, `${info.trees} trees, ${info.decor} decor`);
  await sleep(6000);
  const present = await page.evaluate((o) => {
    const c = window.__PW__.session.chunks;
    const ids = new Set();
    for (let x = 0; x < o.cols * o.cell; x += 1) for (let z = 0; z < o.rows * o.cell; z += 1) for (let y = o.origin.y + 1; y < 63; y++) {
      const id = c.getVoxel(o.origin.x + x, y, o.origin.z + z);
      if (id) ids.add(id);
    }
    return ids.size;
  }, info);
  check('showcase contains many distinct wood/leaf blocks', present >= 14, `${present} distinct block types`);

  // look along each row of the grid from its own tower
  for (let r = 0; r < info.towers.length; r++) {
    await page.evaluate(([t]) => window.__PW__.debugTeleport({ ...t, yaw: -Math.PI / 2, pitch: -0.1 }), [info.towers[r]]);
    await sleep(2200);
    await shot(page, `c3-row${r}.png`);
  }
  // catalogue: one picture per variant on its own clean platform
  fs.mkdirSync(path.join(outDir, 'trees'), { recursive: true });
  await page.evaluate(() => window.__PW__.session.daynight.setTime(0.45));
  let shotsTaken = 0;
  for (const id of info.ids) {
    await page.evaluate((v) => window.__PW__.debugSingleTree(v, 5), id);
    await sleep(1800);
    await page.screenshot({ path: path.join(outDir, 'trees', `${id}.png`), clip: { x: 240, y: 0, width: 800, height: 600 } });
    shotsTaken++;
  }
  check('catalogue picture taken for every variant', shotsTaken === info.ids.length, `${shotsTaken}`);

  // wind: the time uniform advances
  const t0 = await page.evaluate(() => window.__PW__.session.vegetation.time);
  await sleep(700);
  const t1 = await page.evaluate(() => window.__PW__.session.vegetation.time);
  check('wind clock advances while playing', t1 > t0, `${t0.toFixed(2)} -> ${t1.toFixed(2)}`);

  check('no page errors / console errors / shader warnings', problems.length === 0, problems.slice(0, 4).join(' | '));
} catch (e) {
  check('vegetation e2e completed', false, e.stack ?? e.message);
} finally {
  await browser.close();
  await server.close();
}
const failed = results.filter((x) => !x).length;
console.log(`\n${results.length - failed}/${results.length} checks passed`);
process.exit(failed ? 1 : 0);
