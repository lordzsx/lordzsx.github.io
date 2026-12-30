/**
 * Draws the branded WhatsApp picture for each recent article in data/news.json.
 * Usage: node scripts/whatsapp/news-cards.mjs <output folder>
 * The news workflow publishes the folder as the `news-cards` branch, and the
 * release-notifier function takes the pictures from there.
 */
import { mkdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { newsCardName, newsTopic, isEnglish, shorten } from '../../src/lib/whatsappFormat.js';
import { featureHtml, wideHtml } from './card.html.mjs';
import { dataUrl, download, openCamera } from './browser.mjs';

// The notifier posts articles up to 24 hours old; the margin covers its delay.
const MAX_AGE_MS = 30 * 60 * 60 * 1000;
const out = process.argv[2] || 'news-cards';
const root = new URL('../../', import.meta.url);

const { articles = [] } = JSON.parse(await readFile(new URL('data/news.json', root), 'utf8'));
const recent = articles.filter((a) => a.source_url && /^https:\/\//.test(a.image_url || '')
  && !(Date.parse(a.published_at || '') < Date.now() - MAX_AGE_MS));

await mkdir(out, { recursive: true });
const logo = await dataUrl(new URL('icon-512-v3.png', root), 'image/png');
// Only these reach the channels; every article may ring as an alert in the app.
const forChannels = (a) => isEnglish(a) && (a.category === 'أنمي' || a.category === 'مانغا');
const camera = await openCamera();
let made = 0;
for (const a of recent) {
  try {
    const image = await download(a.image_url);
    const file = path.join(out, await newsCardName(a.source_url));
    await camera.shoot(wideHtml({ image }), file.replace('.jpg', '-wide.jpg'), { width: 1200, height: 600 });
    if (forChannels(a)) {
      await camera.shoot(featureHtml({
        title: shorten(a.headline_en, 120), label: newsTopic(a.headline_en, a.category).label,
        source: a.source_name, image, logo,
      }), file);
    }
    made++;
  } catch (e) {
    // The notifier falls back to the article's own picture.
    console.warn(`skipped ${a.source_url}: ${e.message}`);
  }
}
await camera.close();
console.log(`${made} of ${recent.length} cards`);
