// Opens the built site in a real browser, signed in with a made-up account and
// a faked backend, and fails on a crash or a blank page. No real data is used.
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { createRequire } from 'node:module';
import { pretendVisitor } from './pretend.mjs';

const dist = path.resolve(process.argv[2] || 'dist');
const { chromium } = createRequire(path.join(process.env.PLAYWRIGHT_FROM || process.cwd(), 'x.js'))(process.env.PLAYWRIGHT_PACKAGE || 'playwright-core');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml' };
const server = http.createServer((req, res) => {
  let file = path.join(dist, path.normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)));
  if (!file.startsWith(dist) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(dist, 'index.html');
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
}).listen(0);
const origin = `http://localhost:${server.address().port}`;

const PAGES = ['/', '/discover', '/latest', '/search', '/library', '/news', '/settings', '/schedule', '/about', '/admin'];
const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH, args: ['--no-sandbox'] } : {});
const problems = [];
async function visit(page, url, viewport) {
  const errors = [];
  const onError = (e) => errors.push(String(e.message || e).slice(0, 300));
  // Error boundaries catch page crashes and log them, so listen there as well.
  const onConsole = (m) => { if (m.type() === 'error' && /^\[\w*Boundary\]/.test(m.text())) errors.push(m.text().slice(0, 300)); };
  page.on('pageerror', onError);
  page.on('console', onConsole);
  await page.goto(origin + url, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => ((document.querySelector('main') || document.getElementById('root'))?.innerText || '').trim().length > 20, null, { timeout: 15000 }).catch(() => errors.push('blank page'));
  await page.waitForTimeout(1200);
  page.off('pageerror', onError);
  page.off('console', onConsole);
  // A dead network is part of this test. Only real code failures count.
  const real = errors.filter((e) => /dynamically imported/.test(e) || !/failed to fetch|networkerror|load failed|abort|timeout|timed out/i.test(e));
  if (real.length) problems.push(`${url} (${viewport}): ${[...new Set(real)].join(' | ')}`);
}
await Promise.all([[390, 844], [1366, 800]].map(async ([width, height]) => {
  const context = await browser.newContext({ viewport: { width, height }, locale: 'ar', serviceWorkers: 'block' });
  await pretendVisitor(context, { origin, version: JSON.parse(fs.readFileSync(path.join(dist, 'version.json'), 'utf8')).version });
  const page = await context.newPage();
  for (const url of PAGES) await visit(page, url, width < 500 ? 'phone' : 'desktop');
  await context.close();
}));
await browser.close();
server.close();
if (problems.length) { console.log(`SMOKE FAILED\n${problems.join('\n')}`); process.exit(1); }
console.log(`smoke ok: ${PAGES.length} pages on phone and desktop`);
