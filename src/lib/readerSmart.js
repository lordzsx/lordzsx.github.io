// Client-side page heuristics for the reader: story/non-story detection,
// blank-margin trimming and luminance/contrast sampling. Everything runs on a
// tiny offscreen canvas, in memory, and results are cached per image URL.
import { isEco } from './ecoMode';

const RELAY = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/mdx-img?u=`;
const cache = new Map();   // src -> Promise<stats|null>
const blobUrls = new Map(); // src -> Promise<{url,...}|null>

async function loadBitmap(src) {
  const tryFetch = async (u) => {
    const r = await fetch(u, { mode: 'cors' });
    if (!r.ok) throw new Error(String(r.status));
    return createImageBitmap(await r.blob());
  };
  try { return await tryFetch(src); }
  catch {
    if (/mangadex\.network|uploads\.mangadex\.org/.test(src)) { try { return await tryFetch(RELAY + encodeURIComponent(src)); } catch { /* fall through */ } }
    return null;
  }
}

// Many scanlation/aggregator hosts (unlike MangaDex's own CDN) send no
// Access-Control-Allow-Origin header, so the CORS fetch above throws and we
// can never read pixels for those pages. An <img> element doesn't need CORS
// just to report its own width/height, though -- the browser always allows
// that much, even for a fully opaque cross-origin image. That's enough to
// still catch a page whose shape alone marks it as non-story.
function loadDimensions(src) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve({ width: img.naturalWidth, height: img.naturalHeight });
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

/** Light analysis of one page: size, brightness, contrast, blank margins, ink density. */
export function analyzePage(src) {
  if (cache.has(src)) return cache.get(src);
  const p = (async () => {
    const bmp = await loadBitmap(src);
    if (!bmp) {
      // No pixels to read (CORS-blocked host), but we can still get the
      // image's own dimensions without CORS -- return an aspect-ratio-only
      // stat so the extreme-aspect-ratio non-story check can still fire.
      // The ink/blank/dominant-colour fields are set to values that can
      // never satisfy their own checks, so only the aspect check can act
      // on this partial data.
      const dim = await loadDimensions(src);
      if (!dim || !dim.width || !dim.height) return null;
      return {
        w: dim.width, h: dim.height, aspect: dim.width / dim.height,
        lum: 0.5, contrast: 0, top: 0, bottom: 0, blankFrac: 0, ink: 1, dominant: 0,
      };
    }
    const W = 48, H = Math.max(24, Math.min(480, Math.round(48 * bmp.height / bmp.width)));
    const cv = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(W, H) : Object.assign(document.createElement('canvas'), { width: W, height: H });
    const ctx = cv.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(bmp, 0, 0, W, H);
    const w0 = bmp.width, h0 = bmp.height;
    bmp.close?.();
    const d = ctx.getImageData(0, 0, W, H).data;
    const rowMean = new Float32Array(H), rowStd = new Float32Array(H);
    let sum = 0, sum2 = 0, edge = 0;
    for (let y = 0; y < H; y++) {
      let s = 0, s2 = 0;
      for (let x = 0; x < W; x++) {
        const i = (y * W + x) * 4;
        const l = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
        s += l; s2 += l * l;
        if (x > 0) { const j = i - 4; const lp = 0.299 * d[j] + 0.587 * d[j + 1] + 0.114 * d[j + 2]; if (Math.abs(l - lp) > 40) edge++; }
      }
      rowMean[y] = s / W; rowStd[y] = Math.sqrt(Math.max(0, s2 / W - (s / W) ** 2));
      sum += s; sum2 += s2;
    }
    const n = W * H, mean = sum / n, std = Math.sqrt(Math.max(0, sum2 / n - mean * mean));
    const blank = (y) => rowStd[y] < 6 && (rowMean[y] > 235 || rowMean[y] < 20);
    let top = 0; while (top < H && blank(top)) top++;
    let bot = 0; while (bot < H - top && blank(H - 1 - bot)) bot++;
    let blankRows = 0; for (let y = 0; y < H; y++) if (rowStd[y] < 6) blankRows++;
    // A credit/promo card (group name, social handles, a QR code) is usually
    // one flat background colour behind a little centred text or a logo --
    // unlike a story page, where line art and screentones keep any single
    // colour's share of the frame low. Reuse the same sampled pixels (no
    // extra fetch) to find how much of the page is really just one colour.
    const buckets = new Map();
    for (let i = 0; i < d.length; i += 4) {
      const key = ((d[i] >> 5) << 6) | ((d[i + 1] >> 5) << 3) | (d[i + 2] >> 5);
      buckets.set(key, (buckets.get(key) || 0) + 1);
    }
    let maxBucket = 0;
    for (const count of buckets.values()) if (count > maxBucket) maxBucket = count;
    return {
      w: w0, h: h0, aspect: w0 / h0, lum: mean / 255, contrast: std / 128,
      top: top / H, bottom: bot / H, blankFrac: blankRows / H, ink: edge / n,
      dominant: maxBucket / n,
    };
  })().catch(() => null);
  cache.set(src, p);
  return p;
}

/**
 * Decide which of the first 3 / last 3 pages are not story pages -- a
 * scanlation or translation team's own pages (credits, "follow us"/QR/social
 * cards, chapter-sponsor banners) rather than the manga itself, plus plain
 * blank pages. Conservative: only drops a page when the evidence is clear,
 * never removes everything, and never more than a safe share of the chapter.
 */
export async function findNonStory(pages) {
  const n = pages.length;
  if (n < 6) return { head: 0, tail: 0 };
  // Three samples, not one: a single mid-chapter page could itself be an
  // unusual double-spread or insert, which would throw off every comparison
  // that follows. The median of three is steadier.
  const samples = (await Promise.all([
    analyzePage(pages[Math.floor(n * 0.25)]),
    analyzePage(pages[Math.floor(n / 2)]),
    analyzePage(pages[Math.floor(n * 0.75)]),
  ])).map((s) => s?.aspect).filter(Number.isFinite).sort((a, b) => a - b);
  const ref = samples[Math.floor(samples.length / 2)];
  const isNon = (s) => {
    if (!s) return false;
    if (s.blankFrac > 0.88) return true;                                    // blank / solid-colour banner
    // A tall promo/lore splash (sky art, game screenshots, a donation plug,
    // sometimes a meme stitched onto the same image) is rarely blank and
    // rarely one flat colour -- it can be as busy as a real page. Its shape
    // gives it away instead: no manga page runs 2.5x+ off the chapter's own
    // aspect ratio, so this alone is enough, with no ink/blankness test.
    if (ref && (s.aspect < ref * 0.4 || s.aspect > ref * 2.5)) return true;
    const odd = ref && Math.abs(s.aspect - ref) / ref > 0.3;                 // different size from story pages
    if (odd && s.ink < 0.08) return true;                                    // ...and few panel edges
    if (s.ink < 0.015 && s.blankFrac > 0.6) return true;                     // mostly flat
    // A team's credit/promo card: near-solid background behind a small
    // logo, a line or two of text, or a QR code -- a real page keeps line
    // art and screentones spread across the frame, so no single colour
    // dominates it the way a flyer-style card's background does.
    if (s.dominant > 0.78 && s.ink < 0.12) return true;
    return false;
  };
  // Up to 3 pages at each end: some teams insert an intro card, a credit
  // card and a "support us"/QR card back to back.
  const idx = [0, 1, 2, n - 3, n - 2, n - 1];
  const edge = await Promise.all(idx.map((i) => analyzePage(pages[i])));
  let head = 0;
  if (isNon(edge[0])) { head = 1; if (isNon(edge[1])) { head = 2; if (isNon(edge[2])) head = 3; } }
  let tail = 0;
  if (isNon(edge[5])) { tail = 1; if (isNon(edge[4])) { tail = 2; if (isNon(edge[3])) tail = 3; } }
  // Never drop more than ~35% of a short chapter even when every edge page
  // looks non-story -- trim the weaker end first rather than zeroing both out.
  const cap = Math.max(2, Math.floor(n * 0.35));
  while (head + tail > cap && (head > 0 || tail > 0)) {
    if (head >= tail && head > 0) head -= 1;
    else if (tail > 0) tail -= 1;
  }
  if (n - head - tail < 3) return { head: 0, tail: 0 };
  return { head, tail };
}

/** Cropped copy of a page with empty top/bottom margins removed (null if nothing worth trimming). */
export function croppedPage(src) {
  if (blobUrls.has(src)) return blobUrls.get(src);
  const p = (async () => {
    if (isEco()) return null;
    const st = await analyzePage(src);
    if (!st || st.top + st.bottom < 0.04 || st.top + st.bottom > 0.6) return null;
    const bmp = await loadBitmap(src);
    if (!bmp) return null;
    const pad = 0.004;
    const y0 = Math.max(0, Math.floor((st.top - pad) * bmp.height));
    const y1 = Math.min(bmp.height, Math.ceil((1 - st.bottom + pad) * bmp.height));
    const cv = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(bmp.width, y1 - y0) : Object.assign(document.createElement('canvas'), { width: bmp.width, height: y1 - y0 });
    cv.getContext('2d').drawImage(bmp, 0, y0, bmp.width, y1 - y0, 0, 0, bmp.width, y1 - y0);
    bmp.close?.();
    const blob = cv.convertToBlob ? await cv.convertToBlob({ type: 'image/jpeg', quality: 0.9 }) : await new Promise((r) => cv.toBlob(r, 'image/jpeg', 0.9));
    return blob ? URL.createObjectURL(blob) : null;
  })().catch(() => null);
  blobUrls.set(src, p);
  return p;
}
