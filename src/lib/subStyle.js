/**
 * subStyle — the shared "draw words like the artist did" engine.
 *
 * The reader replaces a page's lettering instead of pasting a panel on top, so
 * two things must be exact:
 *   1. the fill behind the new words is the bubble's own colour, read from the
 *      artwork bitmap (never guessed from the model's `style` field), and
 *   2. the type is measured with a canvas so it fits the original box without
 *      being clipped, with extra leading for Arabic.
 *
 * The fallback is always paper white with dark ink — never a black box.
 */

/** Renderer font stack — keep in sync with the reader's bubbles. */
export const SUB_FONT = '"Cairo","Noto Naskh Arabic","Segoe UI",system-ui,-apple-system,sans-serif';
export const SUB_WEIGHT = 700;
/** Line height for Latin type. Arabic needs more room for its ascenders. */
export const LATIN_LINE = 1.18;
export const ARABIC_LINE = 1.45;
export const FALLBACK_FILL = '#ffffff';
export const FALLBACK_INK = '#111111';
export const MIN_TYPE = 5;

let _ctx = null;
function canvasCtx() {
  if (_ctx) return _ctx;
  try {
    const cv = document.createElement('canvas');
    cv.width = 8; cv.height = 8;
    _ctx = cv.getContext('2d');
  } catch { _ctx = null; }
  return _ctx;
}

export const fontFor = (px, weight = SUB_WEIGHT) => `${weight} ${px}px ${SUB_FONT}`;

function measure(text, px, weight) {
  const c = canvasCtx();
  if (!c) return String(text).length * px * 0.55;
  c.font = fontFor(px, weight);
  return c.measureText(text).width;
}

/** Break text into lines that fit `maxW` at `px`. Long unbroken words split by character. */
export function wrapLines(text, maxW, px, weight = SUB_WEIGHT) {
  const out = [];
  const paragraphs = String(text || '').split(/\n/);
  for (const para of paragraphs) {
    const words = para.split(/\s+/).filter(Boolean);
    if (!words.length) { out.push(''); continue; }
    let line = '';
    for (const word of words) {
      const test = line ? `${line} ${word}` : word;
      if (measure(test, px, weight) <= maxW) { line = test; continue; }
      if (line) { out.push(line); line = ''; }
      if (measure(word, px, weight) <= maxW) { line = word; continue; }
      // Single token wider than the box: hard-wrap it character by character.
      let chunk = '';
      for (const ch of word) {
        if (chunk && measure(chunk + ch, px, weight) > maxW) { out.push(chunk); chunk = ch; }
        else chunk += ch;
      }
      line = chunk;
    }
    if (line) out.push(line);
  }
  return out.length ? out : [''];
}

const fitCache = new Map();
const FIT_CACHE_MAX = 600;

/**
 * Largest font size at which `text` fits inside a `w`×`h` box, measured with
 * the renderer's own font and the language's line height.
 * @returns {{ size:number, line:number }}
 */
export function fitType(text, w, h, lang) {
  const ar = lang === 'ar';
  const line = ar ? ARABIC_LINE : LATIN_LINE;
  if (!(w > 0 && h > 0) || !text) return { size: 11, line };
  const key = `${text.slice(0, 120)}|${Math.round(w)}|${Math.round(h)}|${ar ? 'ar' : 'x'}`;
  const hit = fitCache.get(key);
  if (hit) return hit;

  const innerW = Math.max(6, w * 0.9);
  const innerH = Math.max(6, h * 0.88);
  let lo = MIN_TYPE;
  let hi = Math.max(MIN_TYPE, Math.min(h * 0.62, w * 0.55));
  let best = lo;
  for (let i = 0; i < 16; i++) {
    const mid = (lo + hi) / 2;
    const lines = wrapLines(text, innerW, mid);
    if (lines.length * mid * line <= innerH) { best = mid; lo = mid; }
    else hi = mid;
  }
  const res = { size: Math.max(MIN_TYPE, Math.floor(best * 10) / 10), line };
  if (fitCache.size > FIT_CACHE_MAX) fitCache.clear();
  fitCache.set(key, res);
  return res;
}

const clamp255 = (v) => Math.max(0, Math.min(255, Math.round(v)));
export const toHex = (r, g, b) => `#${clamp255(r).toString(16).padStart(2, '0')}${clamp255(g).toString(16).padStart(2, '0')}${clamp255(b).toString(16).padStart(2, '0')}`;

export function luminance(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || ''));
  if (!m) return 1;
  const n = parseInt(m[1], 16);
  const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255;
}

/** Ink that reads on a given fill: dark on light paper, white on dark art. */
export const inkFor = (fill) => (luminance(fill) > 0.55 ? FALLBACK_INK : '#ffffff');

/**
 * Read the true fill of one bubble from the page bitmap.
 * Samples a band just inside the box edges, away from the original lettering in
 * the middle, and picks the most common quantised colour in that band.
 *
 * @param {ImageBitmap|HTMLImageElement} bmp decoded page
 * @param {number[]} box [ymin,xmin,ymax,xmax] normalised 0..1000
 */
export function sampleFillFromBitmap(bmp, box) {
  const [ymin, xmin, ymax, xmax] = (box || []).map(Number);
  if (![ymin, xmin, ymax, xmax].every(Number.isFinite)) return FALLBACK_FILL;
  const W = bmp.width, H = bmp.height;
  if (!W || !H) return FALLBACK_FILL;

  const x0 = Math.max(0, Math.floor((xmin / 1000) * W));
  const x1 = Math.min(W, Math.ceil((xmax / 1000) * W));
  const y0 = Math.max(0, Math.floor((ymin / 1000) * H));
  const y1 = Math.min(H, Math.ceil((ymax / 1000) * H));
  const bw = x1 - x0, bh = y1 - y0;
  if (bw < 3 || bh < 3) return FALLBACK_FILL;

  // Downscale the region: sampling speed matters, exact pixels do not.
  const rw = Math.max(4, Math.min(72, bw));
  const rh = Math.max(4, Math.min(72, bh));
  const cv = typeof OffscreenCanvas !== 'undefined'
    ? new OffscreenCanvas(rw, rh)
    : Object.assign(document.createElement('canvas'), { width: rw, height: rh });
  const ctx = cv.getContext('2d', { willReadFrequently: true });
  if (!ctx) return FALLBACK_FILL;
  try { ctx.drawImage(bmp, x0, y0, bw, bh, 0, 0, rw, rh); } catch { return FALLBACK_FILL; }

  let data;
  try { data = ctx.getImageData(0, 0, rw, rh).data; } catch { return FALLBACK_FILL; }

  // Edge band ~ 12% of the box, at least one pixel. Lettering lives in the
  // middle, so the band holds the bubble's paper/ink colour.
  const band = Math.max(1, Math.round(Math.min(rw, rh) * 0.12));
  const buckets = new Map();
  for (let y = 0; y < rh; y++) {
    const inBand = y < band || y >= rh - band;
    for (let x = 0; x < rw; x++) {
      if (!inBand && x >= band && x < rw - band) continue;
      const i = (y * rw + x) * 4;
      const a = data[i + 3];
      if (a < 200) continue;
      const r = data[i], g = data[i + 1], b = data[i + 2];
      // 5 bits per channel is enough to merge print texture and JPEG noise.
      const k = ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3);
      let e = buckets.get(k);
      if (!e) buckets.set(k, (e = { n: 0, r: 0, g: 0, b: 0 }));
      e.n++; e.r += r; e.g += g; e.b += b;
    }
  }
  let best = null;
  for (const e of buckets.values()) if (!best || e.n > best.n) best = e;
  if (!best || !best.n) return FALLBACK_FILL;
  return toHex(best.r / best.n, best.g / best.n, best.b / best.n);
}
