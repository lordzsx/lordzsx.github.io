/**
 * Draws the clips: one HTML page per idea, moved frame by frame by film.mjs
 * through window.seek(ms). Nothing plays by itself, so a clip is the same on
 * a slow machine. Every format has its own stage, type and movement.
 *
 * The reels page covers the bottom fifth and, from y=840 down, the left edge,
 * so words that matter stay above and to the right.
 */
import { AI_LABEL, MEMBERS } from './members.js';
import { dice } from './plan.js';
import { mascot } from './mascots.mjs';

export const W = 720;
export const H = 1280;
const FONTS = 'https://fonts.googleapis.com/css2?family=Alexandria:wght@500;900&family=Lalezar&display=block';
const esc = (v) => String(v ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
/** An animation that starts at `at` seconds. */
const go = (name, at, dur = 0.6, ease = 'cubic-bezier(.16,1,.3,1)') => `${name} ${dur}s ${at.toFixed(2)}s both ${ease}`;
/** Words one after another. A Latin title stays one piece, or its words would swap places. */
function words(text, at, step = 0.07, move = 'rise') {
  const parts = esc(text).match(/[^\s\u0600-\u06FF]*[A-Za-z][^\u0600-\u06FF]*|\S+/g) || [];
  return parts.map((w, i) => `<bdi class="w" style="animation:${go(move, at + i * step)}">${w.trim()}</bdi>`).join(' ');
}
const scene = (from, to, html, style = '') => `<section class="scene" data-from="${from}" data-to="${to}" style="${style}">${html}</section>`;


const BASE = `
*{margin:0;box-sizing:border-box}
html,body{width:${W}px;height:${H}px;overflow:hidden}
body{position:relative;font-family:Alexandria,sans-serif;font-weight:900;direction:rtl;line-height:1.35;background:#000;color:#fff}
.scene{position:absolute;inset:0;overflow:hidden}
.w{display:inline-block;max-width:100%}
bdi{unicode-bidi:isolate}
img{display:block;object-fit:cover}
.fit{overflow-wrap:anywhere}
/* Creator captions: white with a thick outline, readable over any picture. */
.cap{position:absolute;text-align:center;-webkit-text-stroke:12px #000;paint-order:stroke fill;text-shadow:0 6px 18px #0009}
.pill{display:inline-block;max-width:100%;padding:8px 26px;border-radius:18px;background:#fff;color:#111}
.sign{position:absolute;z-index:50;top:40px;right:28px;display:flex;gap:10px;align-items:center;font-size:23px;padding:4px 5px 4px 18px;border-radius:99px;background:#000000a8}
.sign i{font-style:normal;font-size:19px;font-weight:500}
.sign b{display:grid;width:52px;height:52px;border-radius:50%;overflow:hidden}
.bars{position:absolute;z-index:55;top:14px;left:18px;right:18px;display:flex;gap:6px}
.bars span{flex:1;height:6px;border-radius:9px;background:#ffffff4d;overflow:hidden}
.bars i{display:block;height:100%;background:#fff;transform-origin:right}
@keyframes rise{from{opacity:0;transform:translateY(40px)}}
@keyframes pop{from{opacity:0;transform:scale(.4)}60%{transform:scale(1.08)}}
@keyframes slam{from{opacity:0;transform:scale(2.2)}}
@keyframes left{from{transform:translateX(-110%)}}
@keyframes right{from{transform:translateX(110%)}}
@keyframes up{from{transform:translateY(105%)}}
@keyframes punch{from{transform:scale(1.14)}35%{transform:scale(1)}to{transform:scale(1.05)}}
@keyframes push{from{transform:scale(1.15)}to{transform:scale(1.32)}}
@keyframes grow{from{transform:scaleX(0)}}
@keyframes show{from{opacity:0}}
@keyframes hide{to{opacity:0}}
@keyframes shake{0%{transform:translate(26px,-14px)}20%{transform:translate(-22px,12px)}40%{transform:translate(14px,8px)}60%{transform:translate(-8px,-6px)}80%{transform:translate(4px,2px)}100%{transform:none}}
@keyframes wipe{from{transform:translateX(0)}to{transform:translateX(105%)}}
@keyframes flash{from{opacity:.85}to{opacity:0}}
`;

/** One cut of a clip. `at` and `end` are seconds. */
function draw(s, at, end, m, n) {
  const d = end - at;
  const tilt = n % 2 ? 2 : -2;
  const blur = (src) => (src ? `<img src="${src}" style="position:absolute;inset:0;width:100%;height:100%;filter:blur(30px) brightness(.45) saturate(1.4);animation:${go('push', at, d, 'linear')}">`
    : `<div style="position:absolute;inset:0;background:radial-gradient(120% 80% at 80% 15%,${m.color},#0b0a10 70%);animation:${go('punch', at, d, 'linear')}"></div>`);
  const top = s.top ? `<div class="cap fit" data-fit="150" style="top:120px;left:34px;right:34px;font-size:52px;line-height:1.3">${words(s.top, at + 0.05, 0.05, 'pop')}</div>` : '';
  const text = (y, size = 56) => (s.text ? `<div class="cap fit" data-fit="${s.sub ? 150 : 200}" style="top:${y}px;right:30px;left:96px;font-size:${size}px;line-height:1.3">${words(s.text, at + 0.25, 0.06, 'pop')}</div>` : '');
  const sub = (y) => (s.sub ? `<div class="fit" data-fit="90" style="position:absolute;top:${y}px;right:30px;left:126px;text-align:center;font-size:29px;animation:${go('rise', at + 0.55)}"><span class="pill"><bdi>${esc(s.sub)}</bdi></span></div>` : '');
  let inner;
  if (s.images) {
    // This or that: two halves, a clock running out between them.
    const half = (i) => `<div style="position:absolute;left:0;right:0;top:${i ? 640 : 0}px;height:640px;overflow:hidden;animation:${go(i ? 'left' : 'right', at, 0.35)}">
      <img src="${s.images[i]}" style="width:100%;height:100%;object-position:50% 22%;animation:${go('punch', at, d, 'linear')}">
      <div style="position:absolute;inset:0;background:linear-gradient(${i ? '0deg,#000c 20%,#0000 60%' : '180deg,#000c 10%,#0000 55%'})"></div>
      <div class="cap fit" data-fit="120" style="${i ? 'top:330px' : 'top:200px'};right:40px;left:${i ? 126 : 40}px;font-size:44px"><bdi class="w" style="animation:${go('pop', at + 0.2 + i * 0.15, 0.4)}">${esc(s.names[i])}</bdi></div></div>`;
    inner = `${half(0)}${half(1)}
      <div style="position:absolute;top:634px;left:0;right:0;height:12px;background:#ffffff40"><i style="display:block;height:100%;background:#ffe14d;transform-origin:right;animation:${go('grow', at + 0.3, d - 0.3, 'linear')} reverse"></i></div>
      <b style="position:absolute;top:580px;left:300px;width:120px;height:120px;display:grid;place-items:center;border-radius:50%;background:#ffe14d;color:#111;font:400 62px/1 Lalezar;animation:${go('slam', at + 0.35, 0.35)}">أو</b>${top}`;
  } else if (s.mosaic) {
    const reveal = end - 2.6;
    inner = `${blur(null)}${top}
      <canvas data-mosaic="${s.mosaic}" data-from="${at}" data-until="${reveal}" width="460" height="650" style="position:absolute;top:280px;left:130px;border-radius:26px;box-shadow:0 30px 80px #000a;animation:${go('pop', at + 0.1, 0.5)}"></canvas>
      <div style="position:absolute;top:952px;right:30px;left:96px;height:110px">${s.lines.map((line, i) => {
        const from = at + 0.6 + i * ((reveal - at - 0.6) / s.lines.length);
        return `<div class="cap" style="inset:0 0 auto 0;font-size:40px;animation:${go('pop', from, 0.35)}, ${go('hide', i === s.lines.length - 1 ? reveal - 0.1 : from + (reveal - at - 0.6) / s.lines.length - 0.1, 0.1)}">${esc(line)}</div>`;
      }).join('')}
      <div class="cap fit" data-fit="110" style="inset:0 0 auto 0;font-size:48px;color:#ffe14d;animation:${go('slam', reveal, 0.4)}"><bdi>${esc(s.answer)}</bdi></div></div>`;
  } else if (s.image) {
    inner = `${blur(s.image)}
      <div style="position:absolute;top:${s.top ? 290 : 150}px;left:${s.top ? 130 : 90}px;width:${s.top ? 460 : 540}px;height:${s.top ? 650 : 764}px;border-radius:30px;overflow:hidden;box-shadow:0 36px 90px #000b;transform:rotate(${tilt}deg)">
        <img src="${s.image}" style="width:100%;height:100%;animation:${go('punch', at, d, 'linear')}"></div>
      ${s.big ? `<b class="cap" style="top:${s.top ? 300 : 120}px;right:34px;font:400 210px/1 Lalezar;color:#ffe14d;animation:${go('slam', at + 0.1, 0.35)}"><bdi dir="ltr">${esc(s.big)}</bdi></b>` : ''}
      ${top}${text(s.sub ? 830 : 880)}${sub(994)}`;
  } else {
    inner = `${blur(null)}${top}
      <div class="cap fit" data-fit="520" style="top:340px;right:44px;left:60px;font-size:68px;line-height:1.45">${words(s.text || '', at + 0.15, 0.08, 'pop')}</div>${sub(920)}`;
  }
  return scene(at, end, `${inner}<div style="position:absolute;inset:0;background:#fff;pointer-events:none;animation:${go('flash', at, 0.18, 'linear')}"></div>`);
}

/**
 * A fast edit, framed like an anime edit page: who posted it, a two line hook,
 * one window of cuts, and a caption with its key word lit.
 */
function edit(s, at, end, head, m) {
  const d = end - at;
  const look = { ink: 'grayscale(1) contrast(1.75) brightness(1.08)', red: 'grayscale(1) sepia(1) saturate(7) hue-rotate(-50deg) brightness(.82) contrast(1.5)', color: 'saturate(1.25) contrast(1.08)' }[s.look];
  const [x, y, zoom] = s.crop;
  return scene(at, end, `
    <div style="position:absolute;inset:0;background:#07070a"></div>
    <img src="${s.image}" style="position:absolute;inset:0;width:100%;height:100%;filter:blur(36px) brightness(.4) saturate(1.5)">
    <div style="position:absolute;top:96px;left:0;right:0;height:118px;display:flex;gap:18px;align-items:center;justify-content:center;background:linear-gradient(90deg,#0000,#000 18% 82%,#0000);border-bottom:4px solid ${m.color}">${head}</div>
    <div style="position:absolute;top:214px;left:0;right:0;height:176px;background:#000;display:grid;place-content:center;text-align:center;font-size:38px;line-height:1.45;padding:0 24px">${s.hook.map((line) => `<p class="fit" data-fit="70"><bdi>${esc(line)}</bdi></p>`).join('')}</div>
    <div style="position:absolute;top:390px;left:0;right:0;height:634px;overflow:hidden;background:#000">
      <div style="width:100%;height:100%;${s.shake ? `animation:${go('shake', at, 0.3, 'linear')}` : ''}">
        <div style="width:100%;height:100%;transform:scale(${zoom});transform-origin:${x}% ${y}%">
          <img src="${s.image}" style="width:100%;height:100%;object-position:${x}% ${y}%;filter:${look};animation:${go('punch', at, d, 'cubic-bezier(.1,.8,.2,1)')}"></div></div>
      ${s.look === 'color' ? '' : `<div style="position:absolute;inset:0;background:repeating-conic-gradient(from 0deg at 50% 45%,#0000 0 3deg,#000 3deg 3.6deg);-webkit-mask:radial-gradient(circle at 50% 45%,#0000 38%,#000 85%);opacity:.6"></div>`}
      ${s.wipe ? `<div style="position:absolute;inset:0;background:#fff;animation:${go('wipe', at, 0.22, 'cubic-bezier(.6,0,.3,1)')}"></div>` : ''}
      <div class="cap fit" data-fit="110" style="bottom:18px;left:126px;right:24px;font-size:46px;font-style:italic"><bdi style="color:${s.look === 'red' || s.hot ? '#ff3b30' : '#35f2e0'};text-shadow:0 0 22px currentColor">${esc(s.key)}</bdi> ${esc(s.rest)}</div>
    </div>`);
}

/** The last moment: ask for an answer, and say again that a program made it. */
const outro = (at, end, m, key, ask) => scene(at, end, `
  <div style="position:absolute;inset:0;background:radial-gradient(110% 80% at 50% 30%,${m.color},#0b0a10 85%)"></div>
  <div style="position:absolute;top:230px;left:210px;width:300px;height:300px;border-radius:50%;overflow:hidden;border:10px solid #fff;display:grid;place-items:center;background:${m.color};animation:${go('pop', at + 0.05, 0.4)}">${mascot(key, 250)}</div>
  <div class="cap fit" data-fit="230" style="top:580px;right:50px;left:50px;font-size:58px">${words(ask, at + 0.15, 0.06, 'pop')}</div>
  <p style="position:absolute;top:850px;left:0;right:0;text-align:center;font-size:30px;animation:${go('rise', at + 0.4)}">${m.name}، حساب ${AI_LABEL}</p>`, 'z-index:40');
/** idea.clip with its pictures already turned into data: URLs. */
export function clipHtml(clip, member, seed) {
  const m = MEMBERS[member];
  let t = 0;
  const cuts = [];
  const fast = clip.shots.some((x) => x.crop);
  const head = `<span style="display:grid;width:80px;height:80px;border-radius:50%;overflow:hidden;background:${m.color}">${mascot(member, 80)}</span><b style="font-size:40px">${m.name}</b><i style="font-style:normal;font-size:24px;font-weight:500;border-right:3px solid #ffffff55;padding-right:18px">${AI_LABEL}</i>`;
  const scenes = clip.shots.map((s, n) => { const at = Number(t.toFixed(2)); t += s.dur; cuts.push(at + 0.02); if (s.crop) return edit(s, at, Number(t.toFixed(2)), head, m); return draw(s, at, Number(t.toFixed(2)), m, n + Math.floor(dice(seed)() * 2)); });
  const at = Number(t.toFixed(2));
  const seconds = Number((at + 1.8).toFixed(2));
  cuts.push(at);
  const bars = clip.shots.map((s, i) => `<span><i style="animation:${go('grow', clip.shots.slice(0, i).reduce((a, b) => a + b.dur, 0), s.dur, 'linear')}"></i></span>`).join('');
  const html = `<!doctype html><html lang="ar" dir="rtl"><meta charset="utf-8"><link rel="stylesheet" href="${FONTS}"><style>${BASE}</style><body>
  ${scenes.join('')}
  ${fast ? '' : `<div class="bars">${bars}</div>
  <div class="sign"><b style="background:${m.color}">${mascot(member, 52)}</b>${m.name}<i>${AI_LABEL}</i></div>`}
  ${outro(at, seconds + 1, m, member, clip.ask)}
  <script>
  window.ready = (async () => {
    const want = ['500 30px Alexandria', '900 30px Alexandria', '400 30px Lalezar'];
    const got = await Promise.all(want.map((x) => document.fonts.load(x, 'أنمي Zord 12')));
    if (got.some((x) => !x.length)) throw new Error('fonts did not load');
    const mosaics = await Promise.all([...document.querySelectorAll('[data-mosaic]')].map(async (c) => { const i = new Image(); i.src = c.dataset.mosaic; await i.decode(); return [c, i, document.createElement('canvas')]; }));
    await Promise.all([...document.images].map((i) => i.decode()));
    // Long names shrink until they fit their place.
    for (const el of document.querySelectorAll('.fit')) for (let s = parseFloat(getComputedStyle(el).fontSize); el.scrollHeight > Number(el.dataset.fit) && s > 22; s -= 2) el.style.fontSize = s + 'px';
    const moves = document.getAnimations();
    moves.forEach((a) => a.pause());
    const scenes = [...document.querySelectorAll('.scene')];
    window.seek = (ms) => {
      const t = ms / 1000;
      moves.forEach((a) => { a.currentTime = ms; });
      scenes.forEach((s) => { s.style.visibility = t >= s.dataset.from && t < s.dataset.to ? 'visible' : 'hidden'; });
      mosaics.forEach(([c, img, small]) => {
        const from = Number(c.dataset.from); const until = Number(c.dataset.until); const g = c.getContext('2d'); const k = Math.min(1, Math.max(0, (t - from) / (until - from)));
        const n = t >= until ? c.width : [6, 7, 9, 11, 14, 18, 24][Math.min(6, Math.floor(k * 7))];
        small.width = n; small.height = Math.round(n * c.height / c.width);
        small.getContext('2d').drawImage(img, 0, 0, small.width, small.height);
        g.imageSmoothingEnabled = n > 100; g.drawImage(small, 0, 0, c.width, c.height);
      });
    };
    window.seek(0);
    return true;
  })();
  </script></body></html>`;
  return { html, seconds, mood: clip.mood, cuts };
}

/** Account picture: the drawn character (or the flat one), and the AI mark. */
export function avatarHtml(member) {
  const m = MEMBERS[member];
  return `<!doctype html><html lang="ar" dir="rtl"><meta charset="utf-8"><link rel="stylesheet" href="${FONTS}"><style>${BASE}html,body{width:400px;height:400px}body{background:radial-gradient(circle at 50% 38%,#ffffff8c,#ffffff00 55%),radial-gradient(circle at 50% 30%,${m.color} 40%,#17131a 125%);display:grid;justify-items:center;align-content:start}</style><body>
  <div style="margin-top:18px">${mascot(member, 320)}</div><p style="position:absolute;bottom:16px;background:#17131a;color:#fff;font:900 34px/1.35 Alexandria;padding:0 24px;border-radius:99px">AI</p>
  <script>window.ready = Promise.all([document.fonts.load('900 30px Alexandria', 'A')]);</script></body></html>`;
}
