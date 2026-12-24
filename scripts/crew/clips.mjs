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
const FONTS = 'https://fonts.googleapis.com/css2?family=Alexandria:wght@500;700;900&family=Handjet:wght@600;800&family=Lalezar&family=Rakkas&display=block';
const esc = (v) => String(v ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
/** An animation that starts at `at` seconds. */
const go = (name, at, dur = 0.6, ease = 'cubic-bezier(.16,1,.3,1)') => `${name} ${dur}s ${at.toFixed(2)}s both ${ease}`;
/** Words one after another. A Latin title stays one piece, or its words would swap places. */
function words(text, at, step = 0.07, move = 'rise') {
  const parts = esc(text).match(/[^\s\u0600-\u06FF]*[A-Za-z][^\u0600-\u06FF]*|\S+/g) || [];
  return parts.map((w, i) => `<bdi class="w" style="animation:${go(move, at + i * step)}">${w.trim()}</bdi>`).join(' ');
}
const scene = (from, to, html, style = '', cls = '') => `<section class="scene ${cls}" data-from="${from}" data-to="${to}" style="${style}">${html}</section>`;

const BASE = `
*{margin:0;box-sizing:border-box}
html,body{width:${W}px;height:${H}px;overflow:hidden}
body{position:relative;font-family:Alexandria,sans-serif;font-weight:700;direction:rtl;line-height:1.35}
.scene{position:absolute;inset:0;overflow:hidden}
.w{display:inline-block;max-width:100%}
bdi{unicode-bidi:isolate}
img{display:block;object-fit:cover}
.fit{overflow-wrap:anywhere}
.sign{position:absolute;z-index:50;top:30px;right:36px;display:flex;gap:12px;align-items:center;font-size:24px;padding:5px 6px 5px 20px;border-radius:99px;background:#000000c2;color:#fff}
.sign b{display:grid;width:58px;height:58px;border-radius:50%;overflow:hidden}
.sign i{font-style:normal;font-size:20px;font-weight:500}
.fit:not([style*=center]) bdi{text-align:right}
@keyframes rise{from{opacity:0;transform:translateY(46px)}}
@keyframes drop{from{opacity:0;transform:translateY(-60px)}}
@keyframes pop{from{opacity:0;transform:scale(.4)}60%{transform:scale(1.07)}}
@keyframes slam{from{opacity:0;transform:scale(2.4)}}
@keyframes left{from{transform:translateX(-110%)}}
@keyframes right{from{transform:translateX(110%)}}
@keyframes up{from{transform:translateY(105%)}}
@keyframes down{from{transform:translateY(-105%)}}
@keyframes wipe{from{clip-path:inset(0 0 0 100%)}to{clip-path:inset(0 0 0 0)}}
@keyframes curtain{from{clip-path:inset(100% 0 0 0)}to{clip-path:inset(0 0 0 0)}}
@keyframes grow{from{transform:scaleX(0)}}
@keyframes zoom{from{transform:scale(1.18)}to{transform:scale(1)}}
@keyframes show{from{opacity:0}}
@keyframes hide{to{opacity:0}}
@keyframes flip{from{transform:perspective(900px) rotateX(-95deg);opacity:0}}
@keyframes draw{from{stroke-dashoffset:1}to{stroke-dashoffset:0}}
@keyframes spin{to{transform:rotate(360deg)}}
@keyframes drift{from{transform:translateY(20px)}to{transform:translateY(-20px)}}
`;

/** The last moments: whose clip this is, and that a machine made it. */
const bumper = (at, end, m, key) => scene(at, end, `
  <div style="position:absolute;inset:0;background:${m.color};animation:${go('curtain', at, 0.45, 'cubic-bezier(.7,0,.2,1)')}"></div>
  <div style="position:absolute;inset:0;display:grid;place-content:center;justify-items:center;text-align:center;color:${m.ink};padding-bottom:190px">
    <div style="width:420px;height:420px;border-radius:50%;background:#ffffff2e;display:grid;place-items:center;animation:${go('pop', at + 0.15, 0.55)}">${mascot(key, 370)}</div>
    <p style="font:400 150px/1.3 Lalezar;margin-top:14px;animation:${go('rise', at + 0.35)}">${m.name}</p>
    <p style="font-size:33px;animation:${go('rise', at + 0.48)}">حساب ${AI_LABEL} في My Zord</p>
  </div>`, 'z-index:60');

const FORMATS = {
  // A heartbeat runs across the page and the headline lands on it.
  news({ category, title, text, source, image }, m, roll) {
    const [bg, ink, hot] = [['#0c0b0d', '#fff', '#ff2b36'], ['#f4efe6', '#141113', '#d4111d'], ['#a80d18', '#fff', '#ffd9a8']][Math.floor(roll() * 3)];
    const beat = 'M0 90 H210 l22 -26 20 26 H300 l26 40 34 -150 38 172 26 -62 H520 l20 -20 18 20 H720';
    const line = (y, at) => `<svg viewBox="0 0 720 160" style="position:absolute;left:0;top:${y}px;width:720px;height:160px"><path d="${beat}" pathLength="1" fill="none" stroke="${hot}" stroke-width="7" stroke-linejoin="round" stroke-dasharray="1" style="animation:${go('draw', at, 1.1, 'cubic-bezier(.5,0,.2,1)')}"/></svg>`;
    const second = 4.6;
    return { seconds: 10.6, mood: 'drive', cuts: [0.2, second, 9.2], css: `body{background:${bg};color:${ink}}`, html:
      scene(0, second, `
        ${image ? `<div style="position:absolute;left:0;top:0;width:100%;height:560px;overflow:hidden;animation:${go('down', 0.1, 0.8)}"><img src="${image}" style="width:100%;height:100%;object-position:50% 25%;filter:blur(26px) brightness(.55);transform:scale(1.2)"><img src="${image}" style="position:absolute;top:120px;left:64px;width:270px;height:390px;animation:${go('zoom', 0.2, 5, 'linear')}"></div>` : `<p style="position:absolute;top:130px;right:-20px;font:400 400px/1 Lalezar;color:${hot};animation:${go('right', 0.1, 0.8)}">خبر</p>`}
        ${line(image ? 480 : 500, 0.4)}
        <div class="fit" data-fit="330" style="position:absolute;top:${image ? 650 : 680}px;right:44px;left:70px;font-size:66px;font-weight:900;line-height:1.28">${words(title, 0.9)}</div>
        ${image ? `<b style="position:absolute;top:400px;right:44px;background:${hot};color:${bg === '#a80d18' ? '#5a0008' : '#fff'};font-size:38px;padding:8px 26px;animation:${go('right', 0.6)}">${esc(category)}</b>` : ''}`)
      + scene(second, 9.4, `
        <div style="position:absolute;inset:0;background:${hot};animation:${go('left', second, 0.5)}"></div>
        <div class="fit" data-fit="620" style="position:absolute;top:210px;right:48px;left:60px;color:${bg === '#a80d18' ? '#5a0008' : '#fff'};font-size:56px;line-height:1.5">${words(text, second + 0.35, 0.06)}</div>
        <p style="position:absolute;top:880px;right:48px;color:${bg === '#a80d18' ? '#5a0008' : '#fff'};font-size:30px;animation:${go('show', second + 1.4)}">المصدر: <bdi>${esc(source)}</bdi></p>`, 'z-index:2') };
  },

  // A station board: each episode flips into its row.
  today({ title, line, rows }, m, roll) {
    const [bg, lamp] = [['#10130f', '#ffc53d'], ['#0d1420', '#7fe0ff'], ['#1a0f14', '#ff8d6b']][Math.floor(roll() * 3)];
    const step = 0.85;
    const end = 2 + rows.length * step + 2.2;
    const height = Math.min(132, 740 / rows.length);
    return { seconds: end + 1.4, mood: 'calm', cuts: rows.map((r, i) => 1.5 + i * step).concat(end), css: `body{background:${bg};color:#f5f1e6}`, html:
      scene(0, end + 0.2, `
        <h1 class="fit" data-fit="110" style="position:absolute;top:110px;right:40px;left:40px;font:400 92px/1.15 Lalezar;color:${lamp};animation:${go('wipe', 0.2, 0.8)}">${esc(title)}</h1>
        <p style="position:absolute;top:226px;right:42px;font-size:30px;font-weight:500;animation:${go('show', 0.8)}">${esc(line)}</p>
        <div style="position:absolute;top:296px;right:28px;left:28px">${rows.map((r, i) => `
          <div style="display:flex;align-items:center;gap:20px;height:${height}px;border-top:2px solid #ffffff26;transform-origin:top;animation:${go('flip', 1.5 + i * step, 0.55)}">
            <b style="font:800 74px/1 Handjet;color:${lamp};width:150px;direction:ltr;text-align:center">${r.time}</b>
            <img src="${r.image}" style="width:${height * 0.62}px;height:${height * 0.88}px">
            <span style="flex:1;min-width:0"><bdi dir="ltr" style="display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;font-size:27px;line-height:1.25;text-align:right">${esc(r.title)}</bdi><small style="font-size:22px;font-weight:500;color:${lamp}">الحلقة ${r.episode}</small></span>
          </div>`).join('')}</div>`) };
  },

  // The number falls to the days that are left.
  countdown({ days, unit, title, date, image }, m, roll) {
    const [bg, ink, disc] = [['#f04e23', '#fff3df', '#7d1702'], ['#f7b32b', '#1d1503', '#fff'], ['#20308f', '#fff', '#ff5b45']][Math.floor(roll() * 3)];
    return { seconds: 9.8, mood: 'build', cuts: [0.3, 2.4, 5, 8.4], css: `body{background:${bg};color:${ink}}`, html:
      scene(0, 8.6, `
        <div style="position:absolute;left:-60px;top:170px;width:840px;height:840px;border-radius:50%;background:${disc};animation:${go('pop', 0.1, 0.8)}"></div>
        <svg viewBox="0 0 100 100" style="position:absolute;left:-90px;top:140px;width:900px;height:900px;transform:rotate(-90deg)"><circle cx="50" cy="50" r="48.5" pathLength="1" fill="none" stroke="${ink}" stroke-width="1" stroke-dasharray="1" style="animation:${go('draw', 0.3, 2.1, 'linear')}"/></svg>
        <div style="position:absolute;inset:0;animation:${go('hide', 4.6, 0.4)}">
          <b data-count="${days + 40},${days},0.3,2.4" style="position:absolute;top:290px;left:0;right:0;text-align:center;font:400 520px/1 Lalezar;color:${disc === '#fff' ? ink : '#fff'}"></b>
          <p style="position:absolute;top:800px;left:0;right:0;text-align:center;font:400 96px/1.2 Lalezar;color:${disc === '#fff' ? ink : '#fff'};animation:${go('slam', 2.4, 0.45)}">${esc(unit)}</p>
        </div>`)
      + scene(4.9, 8.6, `
        <img src="${image}" style="position:absolute;top:150px;left:160px;width:400px;height:566px;animation:${go('up', 4.9, 0.7)}">
        <div class="fit" data-fit="150" style="position:absolute;top:752px;right:44px;left:44px;text-align:center;font-size:54px;font-weight:900;line-height:1.2;color:${disc === '#fff' ? ink : '#fff'}"><bdi class="w" style="animation:${go('rise', 5.4)}">${esc(title)}</bdi></div>
        <p style="position:absolute;top:914px;left:120px;right:120px;text-align:center;font-size:32px;color:${disc === '#fff' ? ink : '#fff'};animation:${go('rise', 5.7)}">${esc(date)}</p>`) };
  },

  // One colour a place, the numeral too big for the frame.
  top({ title, line, items }, m, roll) {
    const reel = [['#00a37a', '#0b2b5c', '#e8442e', '#5b2bd6', '#f6c324'], ['#e6386f', '#114b43', '#ff8a1f', '#1c3fd0', '#f2ede1'], ['#2a6df0', '#8b1e3f', '#13806a', '#ef6a1a', '#fbd334']][Math.floor(roll() * 3)];
    const first = 1.9;
    const each = 2.05;
    const end = first + each * items.length + 0.5;
    return { seconds: end + 1.4, mood: 'drive', cuts: [0.2, ...items.map((x, i) => first + i * each), end], css: `body{background:#111;color:#fff}`, html:
      scene(0, first + 0.5, `<div style="position:absolute;inset:0;background:${m.color}"></div>
        <h1 class="fit" data-fit="420" style="position:absolute;top:330px;right:50px;left:50px;font:400 150px/1.1 Lalezar">${words(title, 0.15, 0.12, 'slam')}</h1>
        <p style="position:absolute;top:780px;right:52px;font-size:34px;animation:${go('rise', 0.8)}">${esc(line)}</p>`)
      + items.map((x, i) => {
        const at = first + i * each;
        const last = i === items.length - 1;
        const ink = ['#f6c324', '#f2ede1', '#fbd334'].includes(reel[i]) ? '#17130a' : '#fff';
        return scene(at, i === items.length - 1 ? end + 0.3 : at + each + 0.5, `
          <div style="position:absolute;inset:0;background:${reel[i]};color:${ink};animation:${go(i % 2 ? 'left' : 'up', at, 0.45)}">
            <b style="position:absolute;top:60px;${i % 2 ? 'right' : 'left'}:-40px;font:400 780px/1 Lalezar;opacity:.24;animation:${go('zoom', at, 2.2, 'linear')}">${x.rank}</b>
            <img src="${x.image}" style="position:absolute;top:190px;${i % 2 ? 'left:70px' : 'right:70px'};width:${last ? 430 : 390}px;height:${last ? 608 : 552}px;animation:${go(i % 2 ? 'left' : 'right', at + 0.12, 0.6)}">
            <b style="position:absolute;top:${last ? 640 : 600}px;${i % 2 ? 'right:44px' : 'left:44px'};font:400 170px/1 Lalezar;background:${ink};color:${reel[i]};padding:0 34px;animation:${go('pop', at + 0.35, 0.45)}">${x.rank}</b>
            <div class="fit" data-fit="130" style="position:absolute;top:828px;right:44px;left:126px;font-size:48px;font-weight:900;line-height:1.2"><bdi class="w" style="animation:${go('rise', at + 0.35)}">${esc(x.title)}</bdi></div>
            <p style="position:absolute;top:966px;right:44px;font:800 60px/1 Handjet;animation:${go('rise', at + 0.5)}">${x.score}%</p>
          </div>`, `z-index:${i + 1}`);
      }).join('') };
  },

  // The cover starts as a few big squares and clears while the clues arrive.
  quiz({ clues, title, image }, m, roll) {
    const [bg, hot] = [['#1b1036', '#c7ff3d'], ['#032b2b', '#ffd23d'], ['#2b0626', '#6ff3ff']][Math.floor(roll() * 3)];
    const reveal = 10.4;
    return { seconds: 14.2, mood: 'ticks', cuts: [0.2, ...clues.map((c, i) => 2 + i * 2.5), reveal], css: `body{background:${bg};color:#fff}`, html:
      scene(0, 12.9, `
        <h1 style="position:absolute;top:104px;right:44px;font:800 104px/1 Handjet;color:${hot};animation:${go('slam', 0.15, 0.4)}">خمّن الأنمي</h1>
        <canvas data-mosaic="${image}" data-until="${reveal}" width="400" height="566" style="position:absolute;top:236px;left:160px;animation:${go('pop', 0.4, 0.6)}"></canvas>
        <div style="position:absolute;top:818px;right:160px;left:160px;height:12px;background:#ffffff2b"><i style="display:block;height:100%;background:${hot};transform-origin:left;animation:${go('grow', 0.8, reveal - 0.8, 'linear')} reverse"></i></div>
        <div style="position:absolute;top:856px;right:44px;left:126px;animation:${go('hide', reveal - 0.2, 0.2)}">${clues.map((c, i) => `<p style="font:600 47px/1.3 Handjet;animation:${go('right', 2 + i * 2.5, 0.45)}"><span style="color:${hot}">${i + 1}</span> ${esc(c)}</p>`).join('')}</div>`)
      + scene(reveal, 12.9, `<div class="fit" data-fit="190" style="position:absolute;top:856px;right:44px;left:126px;font-size:64px;font-weight:900;line-height:1.2;color:${hot}"><bdi class="w" style="animation:${go('slam', reveal, 0.4)}">${esc(title)}</bdi></div>`) };
  },

  // Two halves meet on a torn diagonal.
  versus({ sides: [a, b] }, m, roll) {
    const [one, two] = [['#e8352b', '#12326e'], ['#ff9f1c', '#1c1c24'], ['#12806a', '#5a1f7a']][Math.floor(roll() * 3)];
    const half = (s, i) => `<div style="position:absolute;inset:0;background:${i ? two : one};clip-path:${i ? 'polygon(0 560px,300px 520px,286px 546px,720px 470px,720px 1280px,0 1280px)' : 'polygon(0 0,720px 0,720px 466px,286px 542px,300px 516px,0 556px)'}">
      <img src="${s.image}" style="position:absolute;top:${i ? 590 : 116}px;${i ? 'right:52px' : 'left:52px'};width:250px;height:354px;animation:${go('zoom', 0.4, 6.5, 'linear')}">
      <div class="fit" data-fit="230" style="position:absolute;top:${i ? 640 : 180}px;${i ? 'left:52px;right:330px' : 'right:44px;left:330px'};font-size:46px;font-weight:900;line-height:1.2"><bdi class="w" style="animation:${go('rise', i ? 1.5 : 0.9)}">${esc(s.title)}</bdi></div>
      <p style="position:absolute;top:${i ? 856 : 424}px;${i ? 'left:52px;right:330px' : 'right:44px;left:330px'};font-size:26px;font-weight:500;animation:${go('show', i ? 1.9 : 1.3)}">${esc(s.line)}</p></div>`;
    return { seconds: 9.4, mood: 'drive', cuts: [0.2, 0.9, 2.4, 5, 8], css: 'body{background:#000;color:#fff}', html:
      scene(0, 8.2, `<div style="position:absolute;inset:0;animation:${go('down', 0.15, 0.55)}">${half(a, 0)}</div><div style="position:absolute;inset:0;animation:${go('up', 0.75, 0.55)}">${half(b, 1)}</div>
        <b style="position:absolute;top:428px;left:270px;width:170px;height:170px;display:grid;place-items:center;border-radius:50%;background:#fff;color:#111;font:400 84px/1 Lalezar;animation:${go('slam', 2.2, 0.4)}">ضد</b>
        <h1 style="position:absolute;top:990px;right:44px;font:400 88px/1.1 Lalezar;animation:${go('rise', 4.8)}">من تختار؟</h1>`) };
  },

  // Years turn over until today.
  birthday({ from, to, years, kind, title, date, image }, m, roll) {
    const [bg, ink, hot] = [['#efe4cd', '#2a1c12', '#c2411c'], ['#dfe9ea', '#10262b', '#0c7c86'], ['#26201d', '#f7ead6', '#f2a541']][Math.floor(roll() * 3)];
    return { seconds: 11, mood: 'warm', cuts: [0.2, 3.4, 6.6, 9.6], css: `body{background:${bg};color:${ink}}`, html:
      scene(0, 6.4, `
        <p style="position:absolute;top:150px;right:48px;font-size:38px;animation:${go('show', 0.2)}">في مثل هذا اليوم</p>
        <b data-count="${to},${from},0.5,3.2" style="position:absolute;top:210px;left:0;right:0;text-align:center;direction:ltr;font:400 300px/1.1 Rakkas;color:${hot}"></b>
        <div style="position:absolute;top:548px;right:48px;left:48px;height:4px;background:${ink};transform-origin:left;animation:${go('grow', 0.5, 2.7, 'cubic-bezier(.5,0,.2,1)')}"></div>
        <div class="fit" data-fit="250" style="position:absolute;top:600px;right:48px;left:48px;font-size:66px;font-weight:900;line-height:1.25">${words(`انطلق ${kind} ${title}`, 3.4, 0.12)}</div>
        <p style="position:absolute;top:880px;right:48px;font-size:32px;animation:${go('show', 4.2)}">${esc(date)}</p>`)
      + scene(6.2, 9.9, `<div style="position:absolute;inset:0;background:${hot};color:${bg};animation:${go('curtain', 6.2, 0.5)}">
        <div style="position:absolute;top:130px;left:150px;padding:18px 18px 76px;background:#fff;transform:rotate(-4deg)"><img src="${image}" style="width:384px;height:530px;animation:${go('show', 6.5, 1)}"></div>
        <p class="fit" data-fit="210" style="position:absolute;top:820px;right:48px;left:126px;font:400 118px/1.15 Rakkas;animation:${go('rise', 6.9)}">${esc(years)}</p></div>`, 'z-index:2') };
  },

  // A cut stone turns behind the cover while its facts come forward.
  gem({ title, image, rows }, m, roll) {
    const [bg, a, b, c] = [['#06302f', '#0c5a55', '#17a08e', '#c9fff1'], ['#2c0f33', '#5b2168', '#b74ec9', '#ffdcf7'], ['#0c2340', '#16457d', '#4b9cf0', '#dcefff']][Math.floor(roll() * 3)];
    const facets = Array.from({ length: 12 }, (x, i) => { const p = (k, r) => `${(Math.cos(k * Math.PI / 6) * r).toFixed(1)},${(Math.sin(k * Math.PI / 6) * r).toFixed(1)}`; return `<polygon points="0,0 ${p(i, i % 2 ? 480 : 400)} ${p(i + 1, i % 2 ? 400 : 480)}" fill="${i % 3 ? (i % 3 === 1 ? a : bg) : b}" opacity="${0.45 + (i % 4) * 0.12}"/>`; }).join('');
    return { seconds: 11.4, mood: 'warm', cuts: [0.2, 3.6, 4.6, 5.6, 6.6, 10], css: `body{background:${bg};color:#fff}`, html:
      scene(0, 10.2, `
        <svg viewBox="-500 -500 1000 1000" style="position:absolute;left:-190px;top:-120px;width:1100px;height:1100px"><g style="animation:spin 60s linear both">${facets}</g></svg>
        <p style="position:absolute;top:112px;right:44px;font:400 76px/1.1 Lalezar;color:${c};animation:${go('wipe', 0.2, 0.7)}">جوهرة مخفية</p>
        <img src="${image}" style="position:absolute;top:230px;right:44px;width:330px;height:468px;animation:${go('curtain', 0.6, 0.9)}">
        <div class="fit" data-fit="170" style="position:absolute;top:730px;right:44px;left:60px;font-size:62px;font-weight:900;line-height:1.2"><bdi class="w" style="animation:${go('rise', 1.6)}">${esc(title)}</bdi></div>
        <div style="position:absolute;top:236px;left:36px;width:270px">${rows.map(([k, v], i) => `<div style="margin-bottom:14px;animation:${go('left', 3.6 + i, 0.5)}"><small style="font-size:22px;font-weight:500;color:${c}">${esc(k)}</small><p style="font-size:33px;line-height:1.25;border-bottom:3px solid ${b};padding-bottom:8px">${esc(v)}</p></div>`).join('')}</div>`) };
  },
};
export const TYPES = Object.keys(FORMATS);

/** idea.clip with its pictures already turned into data: URLs. */
export function clipHtml(clip, member, seed) {
  const m = MEMBERS[member];
  const f = FORMATS[clip.type](clip, m, dice(seed));
  const at = f.seconds - 1.4;
  const html = `<!doctype html><html lang="ar" dir="rtl"><meta charset="utf-8"><link rel="stylesheet" href="${FONTS}"><style>${BASE}${f.css}</style><body>
  ${f.html}
  <div class="sign"><b style="background:${m.color}">${mascot(member, 58)}</b>${m.name}<i>${AI_LABEL}</i></div>
  ${bumper(at, f.seconds + 1, m, member)}
  <script>
  window.ready = (async () => {
    const want = ['500 30px Alexandria', '700 30px Alexandria', '900 30px Alexandria', '800 30px Handjet', '600 30px Handjet', '400 30px Lalezar', '400 30px Rakkas'];
    const got = await Promise.all(want.map((x) => document.fonts.load(x, 'أنمي Zord 12')));
    if (got.some((x) => !x.length)) throw new Error('fonts did not load');
    const mosaics = await Promise.all([...document.querySelectorAll('[data-mosaic]')].map(async (c) => { const i = new Image(); i.src = c.dataset.mosaic; await i.decode(); return [c, i, document.createElement('canvas')]; }));
    await Promise.all([...document.images].map((i) => i.decode()));
    // Long names shrink until they fit their place.
    for (const el of document.querySelectorAll('.fit')) for (let s = parseFloat(getComputedStyle(el).fontSize); el.scrollHeight > Number(el.dataset.fit) && s > 22; s -= 2) el.style.fontSize = s + 'px';
    const moves = document.getAnimations();
    moves.forEach((a) => a.pause());
    const scenes = [...document.querySelectorAll('.scene')];
    const counts = [...document.querySelectorAll('[data-count]')].map((el) => [el, ...el.dataset.count.split(',').map(Number)]);
    window.seek = (ms) => {
      const t = ms / 1000;
      moves.forEach((a) => { a.currentTime = ms; });
      scenes.forEach((s) => { s.style.visibility = t >= s.dataset.from && t < s.dataset.to ? 'visible' : 'hidden'; });
      counts.forEach(([el, a, b, from, to]) => { const k = Math.min(1, Math.max(0, (t - from) / (to - from))); el.textContent = Math.round(a + (b - a) * (1 - (1 - k) ** 3)); });
      mosaics.forEach(([c, img, small]) => {
        const until = Number(c.dataset.until); const g = c.getContext('2d'); const k = Math.min(1, t / until);
        const n = t >= until ? c.width : [5, 6, 8, 10, 13, 17, 22][Math.min(6, Math.floor(k * 7))];
        small.width = n; small.height = Math.round(n * c.height / c.width);
        small.getContext('2d').drawImage(img, 0, 0, small.width, small.height);
        g.imageSmoothingEnabled = n > 100; g.drawImage(small, 0, 0, c.width, c.height);
      });
    };
    window.seek(0);
    return true;
  })();
  </script></body></html>`;
  return { html, seconds: f.seconds, mood: f.mood, cuts: f.cuts };
}

/** Account picture: the account's creature, and the label under it. */
export function avatarHtml(member) {
  const m = MEMBERS[member];
  return `<!doctype html><html lang="ar" dir="rtl"><meta charset="utf-8"><link rel="stylesheet" href="${FONTS}"><style>${BASE}html,body{width:400px;height:400px}body{background:${m.color};display:grid;justify-items:center;align-content:start}</style><body>
  <div style="margin-top:18px">${mascot(member, 320)}</div><p style="position:absolute;bottom:18px;background:#17131a;color:#fff;font:900 40px/1.35 Alexandria;padding:0 30px;border-radius:99px">AI</p>
  <script>window.ready = document.fonts.load('900 30px Alexandria', 'A');</script></body></html>`;
}
