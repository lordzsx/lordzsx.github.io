'use strict';
// The one place to change when a new version is published.
const RELEASE = { version: '2.0.0', file: 'Zord-2.0.0.apk', bytes: 4570638, sha256: 'ec436ba7b80a51dea5f02ea35c7ffcd7b4fbf42156c167be5bd9dd4a1ae307bc' };

// The browser's own themes, copied from desktop/src/main/themes.js in the Zord-Browser repository.
const LOOKS = {
  zord: ['Zord', false, '#4414ad', '#f4eeff', '#5a28cb', '#f6f1ff', '#ffffff', '#20094f', '#604f8f', '#dccff5', '#6a1fe0', '#ffffff', [256, 300, 60]],
  nightshade: ['Nightshade', true, '#190a38', '#efe8ff', '#301860', '#211046', '#2f1a5e', '#f2ebff', '#b9a7de', '#4a337f', '#c49bff', '#210a4a', [250, 285, 46]],
  orchid: ['Orchid', false, '#7d1a9c', '#fdedff', '#932eb3', '#fdf4ff', '#ffffff', '#3a0b49', '#764a83', '#eed2f5', '#981cba', '#ffffff', [280, 325, 62]],
  plum: ['Plum', true, '#430d3b', '#ffe9f8', '#641c58', '#33092d', '#48133f', '#ffecf9', '#d9a6cd', '#70305f', '#ff9be0', '#3d0633', [290, 330, 50]],
  lavender: ['Lavender', false, '#d6c5ff', '#2a1266', '#ece3ff', '#faf7ff', '#ffffff', '#2a1266', '#62528c', '#dfd3f6', '#5a2bd0', '#ffffff', [250, 285, 58]],
  indigo: ['Indigo', true, '#2a1f9e', '#ecebff', '#3d32b8', '#17115c', '#241c79', '#eeedff', '#b3aeec', '#40379e', '#b9b0ff', '#170f5c', [238, 270, 62]],
};
const VARS = ['frame', 'frameInk', 'field', 'surface', 'raised', 'ink', 'muted', 'line', 'accent', 'accentInk'];
const $ = s => document.querySelector(s), $$ = s => document.querySelectorAll(s), root = document.documentElement;
const keep = (k, v) => { try { localStorage[k] = v; } catch { /* private window */ } };
let look = LOOKS.zord;

function wear(id) {
  if (!Object.hasOwn(LOOKS, id)) id = 'zord';
  look = LOOKS[id]; VARS.forEach((v, i) => root.style.setProperty('--' + v, look[i + 2]));
  root.style.colorScheme = look[1] ? 'dark' : 'light'; $('meta[name=theme-color]').content = look[2]; paint();
  return id;
}
function speak(lang) {
  root.lang = lang; root.dir = lang === 'ar' ? 'rtl' : 'ltr';
  document.title = lang === 'ar' ? 'متصفح Zord' : 'Zord Browser';
  const mb = (RELEASE.bytes / 1e6).toFixed(1);
  $$('[data-size]').forEach(e => { e.textContent = e.closest('[lang=ar]') ? `${mb} ميغابايت` : `${mb} MB`; });
}

// The diagonal of the Z: the browser's moving wallpaper, an endless ribbon of interlocking plates.
const wall = $('#wall'), mid = $('#mid'), calm = matchMedia('(prefers-reduced-motion: reduce)');
let clock = 0, last = 0, raf = 0, hand = null, warm = 0, seen = true;
function paint() {
  const dpr = Math.min(2, devicePixelRatio || 1), VW = wall.clientWidth, VH = wall.clientHeight, g = wall.getContext('2d');
  if (wall.width !== Math.round(VW * dpr) || wall.height !== Math.round(VH * dpr)) { wall.width = Math.round(VW * dpr); wall.height = Math.round(VH * dpr); }
  g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, VW, VH);
  const W = mid.offsetWidth, H = mid.offsetHeight, X = mid.offsetLeft, Y = mid.offsetTop; if (W < 40 || H < 20) return;
  const band = W * .34, slope = (W - band) / H, left = y => X + (W - band) - slope * (y - Y);
  const poly = (fill, ...p) => { g.fillStyle = fill; g.beginPath(); p.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.fill(); };
  const wide = Math.max(VW, VH) * .34, run = slope * VH, off = (clock * 9) % (wide * 2);
  g.globalAlpha = look[1] ? .5 : .34; for (let x = -wide * 2 + off; x < VW + run; x += wide * 2) poly(look[4], [x, 0], [x + wide, 0], [x + wide - run, VH], [x - run, VH]); g.globalAlpha = 1;
  const [a, b, lum] = look[12], each = Math.max(64, H / 3), gap = Math.max(4, each * .06), key = Math.min(13, each * .13), at = (clock * 7) % each;
  g.save(); g.beginPath(); g.rect(0, Y + 7, VW, H - 14); g.clip();
  for (let i = -1; i * each + at < H; i++) {
    const y0 = Y + i * each + at + gap / 2, y1 = y0 + each - gap, t = Math.min(1, Math.max(0, (y0 + each / 2 - Y) / H)), hue = a + (b - a) * t;
    const near = hand == null ? 0 : Math.max(0, 1 - Math.abs(hand - (y0 + y1) / 2) / each) * 10 * warm, sweep = Math.max(0, 1 - Math.abs(((clock * .07) % 1.8) - .4 - t) * 3.4) * 7, c = d => `hsl(${hue} 74% ${lum + d + near + sweep}%)`;
    const edge = y => { const l = left(y), m = l + band * .5, w = band * .13; return [[l, y], [m - w, y], [m - w + key, y + key], [m + w - key, y + key], [m + w, y], [l + band, y]]; }, L = (y, k) => [left(y) + band * k, y];
    poly(c(0), ...edge(y0), ...edge(y1).reverse()); poly(c(-9), L(y0, .72), L(y0, 1), L(y1, 1), L(y1, .86)); poly(c(9), L(y0, 0), L(y0, .07), L(y1, .07), L(y1, 0));
  }
  g.restore();
}
function tick(now) { raf = requestAnimationFrame(tick); if (now - last < 32) return; const dt = Math.min(.1, (now - last) / 1000); last = now; clock += dt; warm += ((hand == null ? 0 : 1) - warm) * .12; paint(); }
function play() { cancelAnimationFrame(raf); if (!calm.matches && seen) raf = requestAnimationFrame(tick); else paint(); }

// Looks
const mark = l => { const [a, b, lum] = l[12], c = t => `hsl(${a + (b - a) * t} 74% ${lum}%)`; return `<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="${l[3]}" d="M4 3h18v5H2V5z"/><path fill="${c(.1)}" d="M14.2 9.4H22l-2.6 2.4h-7.8z"/><path fill="${c(.9)}" d="M10.4 12.9h7.8l-2.6 2.4H7.8z"/><path fill="${l[3]}" d="M2 16h20v3l-2 2H2z"/></svg>`; };
$('#looks').innerHTML = Object.entries(LOOKS).map(([id, l]) => `<label class="look" style="background:${l[2]};color:${l[3]}"><input type="radio" name="look" value="${id}">${mark(l)}<span>${l[0]}</span><i></i></label>`).join('');
$('#looks').addEventListener('change', e => { root.dataset.theme = wear(e.target.value); keep('zbTheme', e.target.value); });
$(`#looks [value=${wear(root.dataset.theme || 'zord')}]`).checked = true;

$('#lang').addEventListener('click', () => { const l = root.lang === 'ar' ? 'en' : 'ar'; speak(l); keep('zbLang', l); paint(); });
speak(root.lang === 'en' ? 'en' : 'ar');
$$('[data-version]').forEach(e => { e.textContent = RELEASE.version; });
$$('[data-sha]').forEach(e => { e.textContent = RELEASE.sha256; });
$$('[data-apk]').forEach(e => { e.href = RELEASE.file; e.setAttribute('download', ''); });
$$('.slope article').forEach((e, i) => e.style.setProperty('--i', i + 1));

addEventListener('pointermove', e => { hand = e.pointerType === 'mouse' ? e.clientY + scrollY : null; }, { passive: true });
root.addEventListener('pointerleave', () => { hand = null; });
new ResizeObserver(paint).observe(mid); addEventListener('resize', paint); calm.addEventListener('change', play);
new IntersectionObserver(([e]) => { seen = e.isIntersecting; play(); }).observe(wall);
$('#top').classList.add('join');
