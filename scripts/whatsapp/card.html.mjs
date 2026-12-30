/**
 * The My Zord look for WhatsApp pictures: black, and the logo's torn edge as
 * the seam between artwork and words. The seam's colour carries the mood:
 * ember for news, white for a goodbye, a season's own colour for its lists.
 * Saira's squared letters match the ZORD lettering in the logo.
 */
const FONT = 'https://fonts.googleapis.com/css2?family=Saira+Condensed:wght@600&family=Saira+Extra+Condensed:wght@800&display=block';

const esc = (value) => String(value ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

// Three stops for the seam and badge, then the ink that reads on them.
const TONES = {
  ember: ['#9d1022', '#ff2a22', '#ffb25a', '#fff'],
  farewell: ['#8d8f96', '#f3f1ec', '#ffffff', '#0a0a0c'],
  gold: ['#a86400', '#ffb300', '#ffe08a', '#1a0f00'],
  fixed: ['#06612f', '#0fa552', '#35c974', '#fff'],
  winter: ['#1f5fd0', '#63b8ff', '#dff3ff', '#04122b'],
  spring: ['#c02a72', '#ff7eb0', '#ffd9e6', '#2b0716'],
  summer: ['#d95b00', '#ffc21a', '#fff0a3', '#2a1200'],
  fall: ['#97310b', '#ff7a26', '#ffc56b', '#260b00'],
};
const tone = (name) => TONES[name] || TONES.ember;

// The seam, in a 1080-wide box: two notches like the ones cut into the Z.
const TEAR = '0,64 330,40 318,58 352,36 700,14 684,34 726,10 1080,-14';

const seam = (name) => {
  const [a, b, c] = tone(name);
  return `<defs><linearGradient id="g"><stop stop-color="${a}"/><stop offset=".5" stop-color="${b}"/><stop offset="1" stop-color="${c}"/></linearGradient><filter id="b" x="-10%" y="-400%" width="120%" height="900%"><feGaussianBlur stdDeviation="12"/></filter></defs>`
    + `<polyline fill="none" stroke="${b}" stroke-width="16" opacity=".7" filter="url(#b)" points="${TEAR}"/>`
    + `<polyline fill="none" stroke="url(#g)" stroke-width="7" stroke-linejoin="miter" points="${TEAR}"/>`;
};

const page = (name, css, body, script) => `<!doctype html><html lang="en"><meta charset="utf-8"><link rel="stylesheet" href="${FONT}"><style>
  * { margin: 0; box-sizing: border-box; }
  html { overflow: hidden; }
  body { width: 1080px; height: 1350px; position: relative; overflow: hidden; background: #050304; color: #fff; font-family: "Saira Condensed", sans-serif; font-weight: 600; }
  h1, .badge, .tag { font-family: "Saira Extra Condensed", sans-serif; font-weight: 800; }
  .badge { background: linear-gradient(100deg, ${tone(name).slice(0, 3).join(', ')}); color: ${tone(name)[3]}; }
  .logo { mix-blend-mode: screen; }
  svg { position: absolute; left: 0; width: 1080px; overflow: visible; }
  ${css}</style><body>${body}<script>
    window.ready = (async () => {
      const fonts = await Promise.all(['800 60px "Saira Extra Condensed"', '600 30px "Saira Condensed"'].map((f) => document.fonts.load(f)));
      if (fonts.some((f) => !f.length)) throw new Error('fonts did not load');
      await Promise.all([...document.images].map((i) => i.decode()));
      ${script}
      return true;
    })();
  </script></body></html>`;

/** One picture, one headline. Used for news and for posts about a single work. */
export function featureHtml({ title, label, line, source, image, logo, tone: name = 'ember', big = false }) {
  return page(name, `
  .backdrop { position: absolute; inset: -60px; background: url("${image}") center / cover; filter: blur(38px) brightness(.45) saturate(1.2); }
  .art { position: absolute; inset: 0 0 auto 0; }
  .art img { width: 100%; height: 100%; object-fit: cover; object-position: 50% 15%; }
  .farewell .art, .farewell .backdrop { filter: grayscale(1) contrast(1.08) brightness(.92); }
  .farewell .backdrop { filter: blur(38px) grayscale(1) brightness(.4); }
  .wide .art img { object-position: 50% 50%; }
  .panel { position: absolute; inset: auto 0 0 0; padding: 84px 60px 44px; }
  .panel svg { top: 0; }
  .content { position: relative; }
  .badge { display: inline-block; padding: ${big ? '4px 44px 8px 34px' : '2px 36px 5px 28px'}; font-size: ${big ? 84 : 50}px; line-height: 1.2; clip-path: polygon(0 0, 100% 0, calc(100% - 20px) 100%, 14px 100%); }
  h1 { margin-top: 18px; font-size: ${big ? 96 : 90}px; line-height: 1.02; text-wrap: balance; }
  .line { margin-top: 16px; font-size: 44px; line-height: 1.2; color: #ddd4d2; }
  footer { margin-top: 22px; display: flex; align-items: center; justify-content: space-between; font-size: 32px; color: #b9adab; }
  footer img { width: 128px; height: 128px; margin: -20px 0 -20px -18px; }`,
  `<div class="${name}" id="card"><div class="backdrop"></div>
  <div class="art"><img id="art" src="${image}"></div>
  <section class="panel"><svg></svg><div class="content">
    <span class="badge">${esc(label)}</span>
    <h1>${esc(title)}</h1>
    ${line ? `<p class="line">${esc(line)}</p>` : ''}
    <footer><img class="logo" src="${logo}"><span>${source ? `Source: ${esc(source)}` : 'lordzsx.github.io'}</span></footer>
  </div></section></div>`, `
      const art = document.getElementById('art');
      const h1 = document.querySelector('h1');
      for (let size = parseFloat(getComputedStyle(h1).fontSize); h1.offsetHeight > 330 && size > 48; size -= 3) h1.style.fontSize = size + 'px';
      const panel = document.querySelector('.panel');
      const height = panel.offsetHeight;
      const top = 1350 - height;
      // A wide still fills only the space above the panel; a poster runs under it.
      const wide = art.naturalWidth / art.naturalHeight > 0.95;
      if (wide) document.getElementById('card').classList.add('wide');
      document.querySelector('.art').style.height = wide ? top + 70 + 'px' : Math.min(1350, top + 220) + 'px';
      const svg = panel.querySelector('svg');
      svg.style.height = height + 'px';
      svg.setAttribute('viewBox', '0 0 1080 ' + height);
      svg.innerHTML = '<polygon fill="#070405" points="${TEAR} 1080,' + height + ' 0,' + height + '"/>' + ${JSON.stringify(seam(name))};`);
}

/** The whole picture in the wide shape phones show under an alert, its own colours filling the sides. */
export function wideHtml({ image }) {
  return `<!doctype html><meta charset="utf-8"><style>
  * { margin: 0; }
  body { width: 1200px; height: 600px; position: relative; overflow: hidden; background: #000; }
  .fill { position: absolute; inset: -60px; background: url("${image}") center / cover; filter: blur(34px) brightness(.55) saturate(1.2); }
  img { position: relative; display: block; width: 100%; height: 100%; object-fit: contain; }
</style><body><div class="fill"></div><img src="${image}"><script>window.ready = document.images[0].decode();</script></body>`;
}

/** Up to nine posters, edge to edge, each with its date, time, rank or score. */
export function gridHtml({ title, line, cells, logo, tone: name = 'ember' }) {
  const [columns, rows] = cells.length >= 9 ? [3, 3] : cells.length >= 6 ? [3, 2] : cells.length >= 4 ? [2, 2] : [3, 1];
  const [, , light, ink] = tone(name);
  return page(name, `
  header { position: absolute; inset: 0 0 auto 0; height: 262px; padding: 26px 56px; }
  h1 { font-size: 148px; line-height: .98; white-space: nowrap; width: max-content; }
  header p { margin-top: 8px; font-size: 46px; line-height: 1.15; color: ${light}; }
  header .logo { position: absolute; right: 26px; top: 4px; width: 236px; height: 236px; }
  .grid { position: absolute; inset: 262px 0 0 0; display: grid; grid-template: repeat(${rows}, 1fr) / repeat(${columns}, 1fr); clip-path: polygon(0 40px, 330px 24px, 318px 36px, 352px 22px, 700px 6px, 684px 20px, 726px 4px, 1080px -12px, 1080px 100%, 0 100%); }
  .cell { position: relative; overflow: hidden; min-height: 0; }
  .cell img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; object-position: 50% 22%; }
  .cell::after { content: ""; position: absolute; inset: 35% 0 0 0; background: linear-gradient(transparent, rgb(5 3 4 / .94) 78%); }
  .words { position: absolute; z-index: 1; inset: auto 18px 14px 18px; }
  .tag { display: inline-block; padding: 0 18px 2px 14px; font-size: 58px; line-height: 1.12; background: ${light}; color: ${ink}; clip-path: polygon(0 0, 100% 0, calc(100% - 10px) 100%, 7px 100%); }
  .name { margin-top: 6px; font-size: 33px; line-height: 1.12; display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; overflow: hidden; }
  svg { top: 262px; height: 80px; }`,
  `<header><h1>${esc(title)}</h1><p>${esc(line)}</p><img class="logo" src="${logo}"></header>
  <div class="grid">${cells.slice(0, columns * rows).map((c) => `<div class="cell"><img src="${c.image}"><div class="words"><span class="tag">${esc(c.tag)}</span><p class="name">${esc(c.title)}</p></div></div>`).join('')}</div>
  <svg viewBox="0 0 1080 80"><g transform="scale(1 .62)">${seam(name)}</g></svg>`, `
      const h1 = document.querySelector('h1');
      for (let size = 148; h1.offsetWidth > 770 && size > 70; size -= 4) h1.style.fontSize = size + 'px';`);
}

/** Picture for an announcement that has none of its own. */
export function announcementHtml({ label, line, logo, tone: name }) {
  return page(name, `
  body { height: 1080px; display: grid; justify-items: center; align-content: center; background: radial-gradient(circle at 50% 36%, #3a0710, #070304 62%); }
  .logo { width: 620px; height: 620px; }
  .badge { margin-top: 6px; padding: 4px 70px 12px; font-size: 118px; line-height: 1.15; clip-path: polygon(0 0, 100% 0, calc(100% - 34px) 100%, 26px 100%); }
  p { margin-top: 24px; font-size: 48px; color: #d8cfcf; }`,
  `<img class="logo" src="${logo}"><div class="badge">${esc(label)}</div><p>${esc(line)}</p>`, '');
}

/** Channel photo. WhatsApp shows it in a circle, so everything stays inside one. */
export function avatarHtml({ logo }) {
  return `<!doctype html><meta charset="utf-8"><style>
  body { margin: 0; overflow: hidden; width: 1024px; height: 1024px; display: grid; place-items: center; background: radial-gradient(circle, #43080f, #080304 66%); }
  img { width: 850px; height: 850px; mix-blend-mode: screen; }
</style><body><img src="${logo}"><script>window.ready = document.images[0].decode();</script></body>`;
}
