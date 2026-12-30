/**
 * shareCard.js — renders a 1080×1350 "share card" image for a work and shares
 * it with the Web Share API (WhatsApp / Telegram / Discord pick it up as a
 * picture). Falls back to the plain link when files can't be shared, and to a
 * card without the cover when the cover can't be loaded cross-origin.
 */

const W = 1080;
const H = 1350;

/** The app's own font, once it can be drawn. */
export async function fontReady() {
  try { await Promise.race([Promise.all([document.fonts.load('900 60px Cairo', 'حصاد 12'), document.fonts.load('700 30px Cairo', 'حصاد 12')]), new Promise((r) => setTimeout(r, 3000))]); } catch { /* the system font will do */ }
}
/** The accent, and black or white for text on it. */
function accentColors() {
  const css = getComputedStyle(document.documentElement);
  return {
    fill: `rgb(${css.getPropertyValue('--neon-rgb').trim().split(/[\s,]+/).join(',') || '232,32,58'})`,
    ink: `hsl(${css.getPropertyValue('--primary-foreground').trim() || '0 0% 100%'})`,
  };
}

const RELAY = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/img?u=`;
const ANON = import.meta.env.VITE_SUPABASE_ANON_KEY;

function imageFromUrl(src, crossOrigin) {
  return new Promise((resolve) => {
    const img = new Image();
    if (crossOrigin) img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
    setTimeout(() => resolve(null), 8000);
  });
}

/** Cover art CDNs don't send CORS headers, so load through the app's image relay. */
export async function loadImage(src) {
  if (!src) return null;
  try {
    const r = await fetch(`${RELAY}${encodeURIComponent(src)}`, {
      headers: { apikey: ANON, Authorization: `Bearer ${ANON}` },
      signal: AbortSignal.timeout(8000),
    });
    if (r.ok) {
      const url = URL.createObjectURL(await r.blob());
      const img = await imageFromUrl(url, false);
      setTimeout(() => URL.revokeObjectURL(url), 30000);
      if (img) return img;
    }
  } catch { /* fall through */ }
  return imageFromUrl(src, true);
}

export function coverFit(ctx, img, x, y, w, h) {
  const s = Math.max(w / img.width, h / img.height);
  const iw = img.width * s, ih = img.height * s;
  ctx.drawImage(img, x + (w - iw) / 2, y + (h - ih) / 2, iw, ih);
}

export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function wrapText(ctx, text, maxWidth, maxLines) {
  const words = String(text || '').split(/\s+/).filter(Boolean);
  const lines = [];
  let line = '';
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = w;
      if (lines.length === maxLines) break;
    } else line = test;
  }
  if (lines.length < maxLines && line) lines.push(line);
  if (lines.length === maxLines && words.join(' ') !== lines.join(' ')) {
    let last = lines[maxLines - 1];
    while (last && ctx.measureText(`${last}…`).width > maxWidth) last = last.slice(0, -1);
    lines[maxLines - 1] = `${last}…`;
  }
  return lines;
}

/** Draws the card and resolves to a PNG Blob (or null if canvas is unavailable). */
export async function renderShareCard({ title, imageUrl, kindLabel, meta, genres = [], hook }) {
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const [img] = await Promise.all([loadImage(imageUrl), fontReady()]);
  const { fill, ink } = accentColors();

  // Background: blurred, dimmed cover or a dark gradient.
  ctx.fillStyle = '#0b0b0f';
  ctx.fillRect(0, 0, W, H);
  if (img) {
    ctx.save();
    ctx.filter = 'blur(28px)';
    coverFit(ctx, img, -60, -60, W + 120, H + 120);
    ctx.restore();
  }
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, 'rgba(0,0,0,0.55)');
  g.addColorStop(0.6, 'rgba(0,0,0,0.82)');
  g.addColorStop(1, 'rgba(8,6,9,0.96)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);

  // Poster
  const pw = 460, ph = 650, px = (W - pw) / 2, py = 110;
  ctx.save();
  roundRect(ctx, px, py, pw, ph, 36);
  ctx.clip();
  if (img) coverFit(ctx, img, px, py, pw, ph);
  else { ctx.fillStyle = '#1c1c24'; ctx.fillRect(px, py, pw, ph); }
  ctx.restore();
  ctx.lineWidth = 6;
  ctx.strokeStyle = fill;
  roundRect(ctx, px, py, pw, ph, 36);
  ctx.stroke();

  ctx.direction = 'rtl';
  ctx.textAlign = 'center';
  const font = (size, weight = 800) => `${weight} ${size}px Cairo, system-ui, "Segoe UI", Tahoma, Arial, sans-serif`;

  // Kind pill
  let y = py + ph + 70;
  if (kindLabel) {
    ctx.font = font(30, 700);
    const tw = ctx.measureText(kindLabel).width + 48;
    ctx.fillStyle = fill;
    roundRect(ctx, (W - tw) / 2, y - 38, tw, 52, 26);
    ctx.fill();
    ctx.fillStyle = ink;
    ctx.fillText(kindLabel, W / 2, y);
    y += 80;
  }

  // Title
  ctx.fillStyle = '#ffffff';
  ctx.font = font(58);
  for (const line of wrapText(ctx, title, W - 140, 2)) { ctx.fillText(line, W / 2, y); y += 70; }

  // Meta + genres
  ctx.font = font(32, 600);
  ctx.fillStyle = 'rgba(255,255,255,0.78)';
  if (meta) { ctx.fillText(meta, W / 2, y + 4); y += 50; }
  if (genres.length) { ctx.fillStyle = 'rgba(255,255,255,0.6)'; ctx.fillText(genres.slice(0, 3).join(' • '), W / 2, y + 4); y += 50; }

  // Hook line
  if (hook) {
    ctx.font = font(34, 700);
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    for (const line of wrapText(ctx, hook, W - 160, 2)) { ctx.fillText(line, W / 2, y + 16); y += 46; }
  }

  // Footer
  ctx.fillStyle = fill;
  ctx.fillRect(0, H - 110, W, 110);
  ctx.fillStyle = ink;
  ctx.direction = 'ltr';
  ctx.font = font(40, 900);
  ctx.fillText('MY ZORD', W / 2, H - 58);
  ctx.font = font(24, 600);
  ctx.fillText('lordzsx.github.io', W / 2, H - 22);

  try {
    return await new Promise((resolve) => canvas.toBlob((b) => resolve(b), 'image/png'));
  } catch {
    return null; // tainted canvas (shouldn't happen: images load with CORS or not at all)
  }
}

const cache = new Map(); // key -> Promise<Blob|null>
const keyOf = (o) => `${o.title}|${o.imageUrl}|${o.meta}`;

/** Start rendering ahead of the tap: share sheets must open right after the click. */
export function prepareShareCard(opts) {
  if (typeof document === 'undefined' || !navigator.canShare) return;
  const key = keyOf(opts);
  if (!cache.has(key)) {
    if (cache.size > 6) cache.clear();
    cache.set(key, renderShareCard(opts).catch(() => null));
  }
}

/**
 * Shares the work: image card + text + link when supported, otherwise text + link,
 * otherwise copies the link. Returns 'shared' | 'copied' | 'cancelled'.
 */
export async function shareWork(opts) {
  const { title, url, hook } = opts;
  const text = `${title}${hook ? `\n${hook}` : ''}\n\n🔗 ${url}`;
  try {
    if (navigator.share && navigator.canShare) {
      // Only use a card that is already rendered (or finishes within 1.5 s),
      // so the tap's user activation hasn't expired when the sheet opens.
      const pending = cache.get(keyOf(opts));
      const blob = pending
        ? await Promise.race([pending, new Promise((r) => setTimeout(() => r(null), 1500))])
        : null;
      if (blob) {
        const file = new File([blob], 'my-zord-card.png', { type: 'image/png' });
        if (navigator.canShare({ files: [file] })) {
          await navigator.share({ files: [file], title: `${title} • My Zord`, text });
          return 'shared';
        }
      }
    }
    if (navigator.share) {
      await navigator.share({ title: `${title} • My Zord`, text, url });
      return 'shared';
    }
    await navigator.clipboard.writeText(text);
    return 'copied';
  } catch (e) {
    if (e?.name === 'AbortError') return 'cancelled';
    try { await navigator.clipboard.writeText(url); return 'copied'; } catch { return 'cancelled'; }
  }
}
