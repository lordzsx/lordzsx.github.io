/**
 * pageFill — sample real bubble colours from the artwork.
 *
 * MangaDex images are served without CORS headers, so a canvas that draws them
 * directly is tainted. We fetch the page as a blob instead (directly when the
 * host allows it, otherwise through our `mdx-img` relay) and read the pixels
 * from that bitmap. Nothing is guessed from the translation model.
 *
 * Any failure is silent: the caller falls back to paper white, never black.
 */
import { sampleFillFromBitmap, inkFor, FALLBACK_FILL, FALLBACK_INK } from './subStyle';

const RELAY = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/mdx-img?u=`;
const IS_MDX = /^https:\/\/([a-z0-9-]+\.)*(mangadex\.network|uploads\.mangadex\.org)\//i;

const bitmaps = new Map(); // src -> Promise<ImageBitmap|null>
const fills = new Map();   // page+bubbles key -> Promise<Array<{bg,fg}>>

async function fetchBitmap(url) {
  const r = await fetch(url, { mode: 'cors', credentials: 'omit' });
  if (!r.ok) throw new Error(String(r.status));
  return createImageBitmap(await r.blob());
}

function loadBitmap(src) {
  if (bitmaps.has(src)) return bitmaps.get(src);
  const p = (async () => {
    try { return await fetchBitmap(src); }
    catch {
      if (!IS_MDX.test(src)) return null;
      try { return await fetchBitmap(RELAY + encodeURIComponent(src)); }
      catch { return null; }
    }
  })();
  bitmaps.set(src, p);
  return p;
}

const keyOf = (src, bubbles) => `${src}|${bubbles.map((b) => (b.box || []).join(',')).join(';')}`;

/**
 * Fill + ink for every bubble on a page.
 * @returns {Promise<Array<{bg:string, fg:string}>>} always the same length as `bubbles`
 */
export function samplePageFills(src, bubbles = []) {
  if (!src || !bubbles.length) return Promise.resolve([]);
  const key = keyOf(src, bubbles);
  if (fills.has(key)) return fills.get(key);
  const p = (async () => {
    const bmp = await loadBitmap(src);
    if (!bmp) return bubbles.map(() => ({ bg: FALLBACK_FILL, fg: FALLBACK_INK }));
    try {
      return bubbles.map((b) => {
        const bg = sampleFillFromBitmap(bmp, b.box);
        return { bg, fg: inkFor(bg) };
      });
    } finally {
      bmp.close?.();
      bitmaps.delete(src);
    }
  })().catch(() => bubbles.map(() => ({ bg: FALLBACK_FILL, fg: FALLBACK_INK })));
  fills.set(key, p);
  if (fills.size > 80) fills.delete(fills.keys().next().value);
  return p;
}
