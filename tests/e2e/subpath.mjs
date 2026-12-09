/**
 * GitHub Pages subpath check: serves the BUILT game under /pixel-wild/ (like
 * https://<user>.github.io/pixel-wild/), loads it in headless Chrome and verifies
 * that every asset resolves (no 404), the menu appears and a world can be entered.
 *
 *   npm run build && npm run test:e2e:subpath
 *
 * Note: this checks path handling only. It cannot prove the GitHub Actions
 * workflow itself works; that only runs on GitHub.
 */
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const dist = path.resolve(root, process.env.SITE_DIR ?? 'dist');
const PREFIX = process.env.SITE_PREFIX ?? '/pixel-wild/';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml', '.json': 'application/json', '.ico': 'image/x-icon' };

const requests = [];
const server = http.createServer((req, res) => {
  const u = new URL(req.url, 'http://x');
  let rel = null;
  if (u.pathname.startsWith(PREFIX)) rel = u.pathname.slice(PREFIX.length) || 'index.html';
  const file = rel && path.join(dist, rel);
  const ok = file && file.startsWith(dist) && fs.existsSync(file) && fs.statSync(file).isFile();
  requests.push({ url: u.pathname, status: ok ? 200 : 404 });
  if (!ok) { res.writeHead(404); res.end('not found'); return; }
  res.writeHead(200, { 'content-type': MIME[path.extname(file)] ?? 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
});
await new Promise((r) => server.listen(4180, '127.0.0.1', r));

const results = [];
const check = (name, ok, detail = '') => { results.push(ok); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`); };

const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome',
  headless: true,
  args: ['--no-sandbox', '--disable-setuid-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
const errors = [];
try {
  const page = await browser.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto(`http://127.0.0.1:4180${PREFIX}?debug&nolock`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__PW__?.state?.current === 'menu', { timeout: 60000 });
  check('menu reached under the subpath', true);
  const assetReqs2 = requests.filter((r) => /\.(js|css)$/.test(r.url));
  check('JS/CSS assets requested from the subpath', assetReqs2.length >= 3, `${assetReqs2.length} requests`);
  check('no 404 responses', requests.every((r) => r.status === 200), requests.filter((r) => r.status !== 200).map((r) => r.url).join(', '));
  await page.evaluate(() => [...document.querySelectorAll('button')].find((b) => /^\s*play\s*$/i.test(b.textContent))?.click());
  await page.waitForFunction(() => window.__PW__?.state?.current === 'playing', { timeout: 120000 });
  check('world entered (state = playing)', true);
  await new Promise((r) => setTimeout(r, 1500));
  const s = await page.evaluate(() => window.__PW__.getDebugState());
  check('terrain meshed', (s.world?.meshed ?? 0) > 0, `loaded=${s.world?.loaded} meshed=${s.world?.meshed}`);
  check('no console/page errors', errors.length === 0, errors.slice(0, 3).join(' | '));
} catch (e) {
  check('subpath run completed', false, e.message);
} finally {
  await browser.close();
  server.close();
}
const failed = results.filter((x) => !x).length;
console.log(failed ? `\n${failed} FAILED` : `\nAll ${results.length} checks passed`);
process.exit(failed ? 1 : 0);
