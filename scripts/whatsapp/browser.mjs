import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';

// require(), unlike import, also finds a global Playwright through NODE_PATH.
const require = createRequire(import.meta.url);

/** Opens Chrome once and returns a function that turns HTML into a JPEG. */
export async function openCamera() {
  const { chromium } = require('playwright');
  // CI has Chrome installed; elsewhere use Playwright's own browser.
  const browser = await chromium.launch({ channel: 'chrome' }).catch(() => chromium.launch());
  const page = await browser.newPage();
  return {
    async shoot(html, file, { width = 1080, height = 1350, type = 'jpeg' } = {}) {
      await page.setViewportSize({ width, height });
      await page.setContent(html, { waitUntil: 'load', timeout: 30000 });
      await page.evaluate(() => window.ready);
      await page.screenshot({ path: file, type, ...(type === 'jpeg' ? { quality: 88 } : {}) });
    },
    close: () => browser.close(),
  };
}

export async function dataUrl(file, mime) {
  return `data:${mime};base64,${(await readFile(file)).toString('base64')}`;
}

/** Fetches a picture and returns it as a data: URL. */
export async function download(url) {
  const r = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0 (compatible; MyZord news)' }, signal: AbortSignal.timeout(20000) });
  const type = /^image\/[\w.+-]+/.exec(r.headers.get('content-type') || '')?.[0];
  if (!r.ok || !type) throw new Error(`picture ${r.status}`);
  return `data:${type};base64,${Buffer.from(await r.arrayBuffer()).toString('base64')}`;
}
