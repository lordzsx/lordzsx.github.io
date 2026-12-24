/**
 * Draws and queues today's special channel posts (see specials.js).
 *   node scripts/whatsapp/specials.mjs plan <folder>     pictures and posts.json
 *   node scripts/whatsapp/specials.mjs enqueue <folder>  hands them to the queue
 *   node scripts/whatsapp/specials.mjs feed <folder>     feed.json for the news page
 * With DRY=1, plan skips the "already posted?" question and takes everything.
 * The workflow publishes the pictures between the first two steps.
 */
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { buildSpecials } from './specials.js';
import { featureHtml, gridHtml } from './card.html.mjs';
import { dataUrl, download, openCamera } from './browser.mjs';

const ENDPOINT = 'https://pamtctbuenukkoratfch.supabase.co/functions/v1/whatsapp';
const PICTURES = 'https://raw.githubusercontent.com/lordzsx/lordzsx.github.io/channel-cards';
// Two runs a day: with ten posts a day in all, this leaves room for news.
const PER_RUN = 3;
const [step, out] = process.argv.slice(2);
const dry = process.env.DRY === '1';
// A dry run may look at another day.
const now = (dry && Date.parse(process.env.NOW || '')) || Date.now();
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function ask(query, variables = {}) {
  for (let i = 0; ; i += 1) {
    const r = await fetch('https://graphql.anilist.co', {
      method: 'POST', signal: AbortSignal.timeout(20000),
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify({ query, variables }),
    });
    if (r.ok) { await wait(1500); return (await r.json()).data; }
    if (i === 3 || (r.status !== 429 && r.status < 500)) throw new Error(`AniList ${r.status} ${(await r.text()).slice(0, 200)}`);
    await wait(Math.min(Number(r.headers.get('retry-after')) || 10, 70) * 1000);
  }
}

/** Proves itself with this run's own GitHub token, so no secret is stored. */
async function queue(action, body) {
  const auth = await fetch(`${process.env.ACTIONS_ID_TOKEN_REQUEST_URL}&audience=my-zord-whatsapp`, { headers: { Authorization: `Bearer ${process.env.ACTIONS_ID_TOKEN_REQUEST_TOKEN}` } });
  const { value } = await auth.json();
  console.log(`::add-mask::${value}`);
  const r = await fetch(ENDPOINT, {
    method: 'POST', signal: AbortSignal.timeout(30000),
    headers: { 'Content-Type': 'application/json', 'x-runner-token': value }, body: JSON.stringify({ ...body, action }),
  });
  if (!r.ok) throw new Error(`queue ${action} ${r.status}`);
  return r.json();
}

async function plan() {
  await mkdir(out, { recursive: true });
  let posts = await buildSpecials(ask, now);
  console.log('due:', posts.map((p) => p.slug).join(', ') || 'nothing');
  if (!dry && posts.length) {
    const { seen } = await queue('seen', { slugs: posts.map((p) => p.slug) });
    posts = posts.filter((p) => !seen.includes(p.slug)).slice(0, PER_RUN);
  }
  const logo = await dataUrl(new URL('../../icon-512-v3.png', import.meta.url), 'image/png');
  const camera = await openCamera();
  const day = new Date(now).toISOString().slice(0, 10);
  const ready = [];
  for (const { card, ...post } of posts) {
    try {
      const html = card.type === 'grid'
        ? gridHtml({ ...card, logo, cells: await Promise.all(card.cells.map(async (c) => ({ ...c, image: await download(c.image) }))) })
        : featureHtml({ ...card, logo, big: true, image: await download(card.image) });
      // The date in front lets the workflow clear old pictures away.
      const file = `${day}_${post.slug}.jpg`;
      await camera.shoot(html, path.join(out, file));
      ready.push({ ...post, kind: 'special', image_url: `${PICTURES}/${file}` });
    } catch (e) {
      // Not queued, so the next run tries again.
      console.warn(`skipped ${post.slug}: ${e.message}`);
    }
  }
  await camera.close();
  await writeFile(path.join(out, 'posts.json'), JSON.stringify(ready, null, 2));
  console.log('ready:', ready.map((p) => p.slug).join(', ') || 'nothing');
}

async function enqueue() {
  const posts = JSON.parse(await readFile(path.join(out, 'posts.json'), 'utf8'));
  if (!posts.length) return;
  const { queued, linked } = await queue('enqueue', {
    posts: posts.map(({ kind, slug, priority, text, image_url, expires_at }) => ({ kind, slug, priority, text, image_url, expires_at })),
  });
  console.log(`queued ${queued} of ${posts.length}, linked: ${linked}`);
}

/** The last week's posts for the site, newest first: only those whose picture is still there. */
async function feed() {
  const files = new Set(await readdir(out));
  const read = async (file) => JSON.parse(await readFile(path.join(out, file), 'utf8').catch(() => '[]'));
  const added = (await read('posts.json')).map((p) => ({
    slug: p.slug, title: p.text.split('\n')[0].replace(/[*]/g, '').replace(/^\S+ /, ''), title_ar: p.ar, path: p.path, items: p.items || [],
    image_url: p.image_url, at: new Date(now).toISOString(),
  }));
  const old = (await read('feed.json')).filter((p) => !added.some((a) => a.slug === p.slug));
  const all = [...added, ...old].filter((p) => files.has(p.image_url.split('/').pop()));
  await writeFile(path.join(out, 'feed.json'), JSON.stringify(all));
}

await { enqueue, feed, plan }[step]();
