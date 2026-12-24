// Opens the built site in a real browser, signed in with a made-up account and
// a faked backend, and fails on a crash or a blank page. No real data is used.
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { createRequire } from 'node:module';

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

const uid = '00000000-0000-4000-8000-000000000001';
const user = { id: uid, aud: 'authenticated', role: 'authenticated', email: 'smoke@example.invalid', user_metadata: {}, app_metadata: {}, created_at: '2026-01-01T00:00:00Z' };
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const exp = Math.floor(Date.now() / 1000) + 86400;
const session = { access_token: `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: uid, role: 'authenticated', exp })}.x`, refresh_token: 'x', token_type: 'bearer', expires_in: 86400, expires_at: exp, user };
const profile = { id: uid, email: user.email, full_name: 'Smoke', role: 'user', admin_role: 'user', permissions: [], suspended: false };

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
  await context.addInitScript(([s, id, version]) => {
    localStorage.setItem('zord_seen_version', version);
    localStorage.setItem('zord_intro_off', '1');
    localStorage.setItem('sb-pamtctbuenukkoratfch-auth-token', JSON.stringify(s));
    for (const k of [id, 'guest']) localStorage.setItem(`zord_welcome_watched_${k}`, '1');
  }, [session, uid, JSON.parse(fs.readFileSync(path.join(dist, 'version.json'), 'utf8')).version]);
  await context.route((url) => url.origin !== origin, async (route) => {
    const url = new URL(route.request().url());
    const reply = (body) => route.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }, contentType: 'application/json', body: JSON.stringify(body) });
    if (url.pathname.startsWith('/auth/v1/user')) return reply(user);
    if (url.pathname.startsWith('/auth/v1/')) return reply(session);
    if (url.pathname.startsWith('/rest/v1/profiles')) return reply(/vnd\.pgrst\.object/.test(route.request().headers().accept || '') ? profile : [profile]);
    if (url.pathname.startsWith('/rest/v1/')) return reply([]);
    return route.abort();
  });
  const page = await context.newPage();
  for (const url of PAGES) await visit(page, url, width < 500 ? 'phone' : 'desktop');
  await context.close();
}));
await browser.close();
server.close();
if (problems.length) { console.log(`SMOKE FAILED\n${problems.join('\n')}`); process.exit(1); }
console.log(`smoke ok: ${PAGES.length} pages on phone and desktop`);
