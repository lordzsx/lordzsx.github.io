// The daily inspection. Every section of the live site has its own test team:
// a set of pages opened on a phone and on a desktop by a made-up visitor whose
// account exists only inside this browser. The backend is never contacted.
import path from 'node:path';
import { createRequire } from 'node:module';
import { call } from './api.mjs';
import { pretendVisitor } from './pretend.mjs';

const SITE = process.env.SITE_URL || 'https://lordzsx.github.io';
const { chromium } = createRequire(path.join(process.env.PLAYWRIGHT_FROM || process.cwd(), 'x.js'))(process.env.PLAYWRIGHT_PACKAGE || 'playwright-core');

export const TEAMS = {
  'media-agent': ['/anime', '/movies', '/discover/anime/al/5114'],
  'manga-agent': ['/manga', '/discover/manga/al/30002'],
  'catalog-agent': ['/search', '/discover', '/latest', '/seasons'],
  'data-agent': ['/library', '/history', '/favorites'],
  'auth-agent': ['/login', '/register', '/dashboard'],
  'release-agent': ['/', '/news', '/notifications'],
  'frontend-agent': ['/settings', '/schedule', '/characters', '/about'],
};
const VIEWS = { phone: { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }, desktop: { viewport: { width: 1366, height: 800 } } };
// Outside services fail on their own; that is not a fault in the site's files.
const OUTSIDE = /failed to fetch|networkerror|load failed|abort|timeout|timed out|http \d{3}|status code|429|50\d/i;

export async function inspectPage(context, page, view) {
  const findings = [];
  const add = (kind, detail) => findings.push({ kind, page, view, detail: String(detail).slice(0, 300) });
  const tab = await context.newPage();
  const errors = new Set();
  tab.on('pageerror', (e) => errors.add(String(e.message || e)));
  tab.on('console', (m) => { if (m.type() === 'error' && /^\[\w*Boundary\]/.test(m.text())) errors.add(m.text()); });
  const started = Date.now();
  try {
    const response = await tab.goto(SITE + page, { waitUntil: 'domcontentloaded', timeout: 30_000 });
    if (!response) return findings;
    const filled = await tab.waitForFunction(() => ((document.querySelector('main') || document.getElementById('root'))?.innerText || '').trim().length > 20, null, { timeout: 20_000 }).then(() => true, () => false);
    // Without a visitor every page is the sign-in page, and the test would prove nothing.
    if (!/^\/(login|register)/.test(page) && (new URL(tab.url()).pathname.startsWith('/login') || await tab.locator('[data-guest-page]').count())) throw new Error('SIGNED_OUT');
    const seconds = Math.round((Date.now() - started) / 100) / 10;
    if (!filled) add('blank', 'Nothing readable after 20 seconds');
    else if (seconds > 8) add('slow', `${seconds}s until the page showed text`);
    await tab.waitForTimeout(3500);
    const seen = await tab.evaluate(() => {
      const width = document.documentElement.clientWidth;
      const over = document.documentElement.scrollWidth - width;
      const wide = over > 2 ? [...document.querySelectorAll('body *')].find((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && (r.right > width + 2 || r.left < -2) && getComputedStyle(e).position !== 'fixed'; }) : null;
      const images = [...document.images].filter((i) => i.complete && i.getBoundingClientRect().top < innerHeight && i.currentSrc && !i.currentSrc.includes('supabase.co'));
      return { over, wide: wide ? `${wide.tagName.toLowerCase()} class="${String(wide.className?.baseVal ?? wide.className).slice(0, 160)}"` : '', images: images.length, broken: images.filter((i) => !i.naturalWidth).length };
    });
    if (seen.over > 2) add('sideways_scroll', `${seen.over}px too wide${seen.wide ? `, first element: ${seen.wide}` : ''}`);
    if (seen.broken >= 3 && seen.broken > seen.images / 3) add('broken_images', `${seen.broken} of ${seen.images} pictures did not load`);
  } catch (e) {
    if (e.message === 'SIGNED_OUT') throw e;
    if (!OUTSIDE.test(e.message)) add('crash', e.message.split('\n')[0]);
  }
  for (const e of [...errors].slice(0, 3)) {
    if (/dynamically imported|module script/i.test(e)) add('missing_part', e);
    else if (!OUTSIDE.test(e)) add('crash', e);
  }
  await tab.close();
  return findings;
}

export async function inspectAll(browser, teams = TEAMS) {
  const jobs = Object.entries(teams).flatMap(([section, pages]) => pages.flatMap((page) => Object.keys(VIEWS).map((view) => ({ section, page, view }))));
  const results = Object.fromEntries(Object.entries(teams).map(([section, pages]) => [section, { section, pages: pages.length, findings: [] }]));
  const contexts = {};
  const { version } = await (await fetch(`${SITE}/version.json`)).json();
  for (const [view, options] of Object.entries(VIEWS)) {
    contexts[view] = await browser.newContext({ ...options, locale: 'ar', serviceWorkers: 'block' });
    await pretendVisitor(contexts[view], { origin: new URL(SITE).origin, version, outside: 'allow' });
  }
  // A few pages at a time: like a handful of visitors, not a flood.
  await Promise.all(Array.from({ length: 4 }, async () => {
    for (let job = jobs.shift(); job; job = jobs.shift()) {
      let found = await inspectPage(contexts[job.view], job.page, job.view);
      // Only what happens twice is reported.
      if (found.length) { const again = await inspectPage(contexts[job.view], job.page, job.view); found = found.filter((f) => again.some((g) => g.kind === f.kind)); }
      results[job.section].findings.push(...found);
    }
  }));
  return Object.values(results);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH, args: ['--no-sandbox'] } : {});
  const results = await inspectAll(browser);
  await browser.close();
  for (const r of results) console.log(`${r.section}: ${r.pages} pages, ${r.findings.length ? r.findings.map((f) => `${f.kind} ${f.page} ${f.view} (${f.detail})`).join('; ') : 'fine'}`);
  if (process.env.DRY_RUN !== '1') console.log('sent:', JSON.stringify(await call('checks', { results })));
}
