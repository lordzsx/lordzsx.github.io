/** The year as one 1080×1350 picture, drawn in the reader's own colour. */
import { fontReady, loadImage, coverFit, roundRect, wrapText } from './shareCard';
import { countOf } from './arCount';
import { genreNameIn } from './genres';

const W = 1080;
const H = 1350;
const M = 84;

export async function renderRecapCard(recap, { t, lang, name = '' }) {
  const canvas = document.createElement('canvas');
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const rgb = getComputedStyle(document.documentElement).getPropertyValue('--neon-rgb').trim().split(/[\s,]+/).join(',') || '232,32,58';
  const tone = (a = 1) => `rgba(${rgb},${a})`;
  const font = (size, weight = 900) => `${weight} ${size}px Cairo, system-ui, Tahoma, sans-serif`;
  const [covers] = await Promise.all([
    Promise.all(recap.top.slice(0, 4).map((w) => loadImage(w.imageUrl))), fontReady(),
  ]);

  ctx.fillStyle = '#0b0a0c'; ctx.fillRect(0, 0, W, H);
  const glow = ctx.createRadialGradient(W, 0, 0, W, 0, 1100);
  glow.addColorStop(0, tone(0.42)); glow.addColorStop(1, tone(0));
  ctx.fillStyle = glow; ctx.fillRect(0, 0, W, H);

  // The layout runs from the right in both languages, like the app.
  const right = W - M;
  ctx.textAlign = 'right';
  ctx.direction = lang === 'en' ? 'ltr' : 'rtl';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = 'rgba(255,255,255,.72)'; ctx.font = font(38, 700);
  ctx.fillText(wrapText(ctx, name ? t('recap.cardOf', { name }) : t('recap.cardTitle'), W - 2 * M, 1)[0] || '', right, 128);
  ctx.save(); ctx.direction = 'ltr'; ctx.fillStyle = tone(); ctx.font = font(300);
  ctx.fillText(String(recap.year), right + 8, 380); ctx.restore();
  ctx.fillStyle = '#fff'; ctx.font = font(50);
  ctx.fillText(t(`recap.mood.${recap.mood}`), right, 470);

  // Four volumes standing on one shelf, tallest first.
  const shelf = 910;
  const gap = 20;
  const vw = (W - 2 * M - gap * 3) / 4;
  recap.top.slice(0, 4).forEach((work, i) => {
    const h = 372 - i * 26;
    const x = right - vw - i * (vw + gap);
    ctx.save();
    roundRect(ctx, x, shelf - h, vw, h, 14); ctx.clip();
    if (covers[i]) coverFit(ctx, covers[i], x, shelf - h, vw, h);
    else {
      ctx.fillStyle = '#1d1b20'; ctx.fillRect(x, shelf - h, vw, h);
      ctx.fillStyle = tone(0.8); ctx.font = font(96); ctx.textAlign = 'center';
      ctx.fillText([...String(work.title || '?')][0], x + vw / 2, shelf - h / 2 + 34);
    }
    ctx.fillStyle = tone(); ctx.fillRect(x + vw - 9, shelf - h, 9, h);
    ctx.restore();
  });
  ctx.fillStyle = tone(); ctx.fillRect(M, shelf, W - 2 * M, 5);

  const facts = [
    [recap.finished, t('recap.stat.finished')], [recap.episodes, t('recap.stat.episodes')],
    [recap.chapters, t('recap.stat.chapters')], [recap.hours, t('recap.stat.hours')],
  ];
  const col = (W - 2 * M) / 4;
  facts.forEach(([value, label], i) => {
    const x = right - i * col;
    ctx.save(); ctx.direction = 'ltr'; ctx.fillStyle = '#fff'; ctx.font = font(value >= 10000 ? 58 : 72);
    ctx.fillText(Number(value).toLocaleString('en-US'), x, 1022); ctx.restore();
    ctx.fillStyle = 'rgba(255,255,255,.66)'; ctx.font = font(29, 700);
    ctx.fillText(label, x, 1070);
  });
  if (recap.genres.length) {
    ctx.fillStyle = 'rgba(255,255,255,.66)'; ctx.font = font(30, 700);
    ctx.fillText(t('recap.genres'), right, 1148);
    ctx.fillStyle = '#fff'; ctx.font = font(38);
    ctx.fillText(wrapText(ctx, recap.genres.slice(0, 3).map((g) => genreNameIn(g.name, lang)).join(lang === 'en' ? ', ' : '، '), W - 2 * M, 1)[0], right, 1200);
  }
  ctx.fillStyle = 'rgba(255,255,255,.14)'; ctx.fillRect(M, 1242, W - 2 * M, 2);
  ctx.direction = 'ltr'; ctx.fillStyle = '#fff'; ctx.font = font(36); ctx.fillText('MY ZORD', right, 1300);
  ctx.textAlign = 'left'; ctx.fillStyle = 'rgba(255,255,255,.66)'; ctx.font = font(28, 700);
  ctx.fillText('lordzsx.github.io', M, 1298);
  try { return await new Promise((resolve) => canvas.toBlob(resolve, 'image/png')); } catch { return null; }
}

/** Opens the share sheet with the picture. 'shared' | 'cancelled' | 'unsupported' */
export async function shareRecap(blob, recap, { t, lang }) {
  const file = new File([blob], `my-zord-${recap.year}.png`, { type: 'image/png' });
  if (!navigator.canShare?.({ files: [file] })) return 'unsupported';
  try {
    await navigator.share({ files: [file], text: t('recap.shareText', { year: recap.year, works: countOf(recap.works, 'work', lang) }) });
    return 'shared';
  } catch (e) { return e?.name === 'AbortError' ? 'cancelled' : 'unsupported'; }
}
