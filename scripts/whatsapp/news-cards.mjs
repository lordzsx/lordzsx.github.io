/**
 * Draws the branded WhatsApp picture for each recent article in data/news.json.
 * Usage: node scripts/whatsapp/news-cards.mjs <output folder>
 * The news workflow publishes the folder as the `news-cards` branch, and the
 * release-notifier function takes the pictures from there.
 */
import { mkdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { newsCardName, newsTopic } from '../../src/lib/whatsappFormat.js';
import { newsCardHtml } from './card.html.mjs';
import { dataUrl, openCamera } from './browser.mjs';

// The notifier posts articles up to 24 hours old; the margin covers its delay.
const MAX_AGE_MS = 30 * 60 * 60 * 1000;
const out = process.argv[2] || 'news-cards';
const root = new URL('../../', import.meta.url);

const { articles = [] } = JSON.parse(await readFile(new URL('data/news.json', root), 'utf8'));
const recent = articles.filter((a) => a.source_url && a.headline && /^https:\/\//.test(a.image_url || '')
  && (a.category === 'أنمي' || a.category === 'مانغا')
  && !(Date.parse(a.published_at || '') < Date.now() - MAX_AGE_MS));

async function download(url) {
  const r = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0 (compatible; MyZord news)' }, signal: AbortSignal.timeout(20000) });
  const type = /^image\/[\w.+-]+/.exec(r.headers.get('content-type') || '')?.[0];
  if (!r.ok || !type) throw new Error(`picture ${r.status}`);
  return `data:${type};base64,${Buffer.from(await r.arrayBuffer()).toString('base64')}`;
}

await mkdir(out, { recursive: true });
const logo = await dataUrl(new URL('icon-512-v3.png', root), 'image/png');
const camera = await openCamera();
let made = 0;
for (const a of recent) {
  try {
    const html = newsCardHtml({
      headline: a.headline, label: newsTopic(a.headline, a.category).label, category: a.category,
      source: a.source_name, image: await download(a.image_url), logo,
    });
    await camera.shoot(html, path.join(out, await newsCardName(a.source_url)));
    made++;
  } catch (e) {
    // The notifier falls back to the article's own picture.
    console.warn(`skipped ${a.source_url}: ${e.message}`);
  }
}
await camera.close();
console.log(`${made} of ${recent.length} cards`);
