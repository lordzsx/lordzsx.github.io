/**
 * The My Zord look for WhatsApp pictures: black, the logo's ember gradient,
 * and its torn edge as the seam between the artwork and the headline.
 */
const FONT = 'https://fonts.googleapis.com/css2?family=Cairo:wght@700;900&display=block';

const esc = (value) => String(value ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

// The seam, in a 1080-wide box: two notches like the ones cut into the Z.
const TEAR = '0,64 330,40 318,58 352,36 700,14 684,34 726,10 1080,-14';

const BASE = `
  * { margin: 0; box-sizing: border-box; }
  html { overflow: hidden; }
  body { width: 1080px; overflow: hidden; background: #050304; color: #fff; font-family: Cairo, sans-serif; }
  .ember { background: linear-gradient(100deg, #7a0d1c, #e3121b 45%, #ff7a2e); }
`;

/** Latin runs (work titles) get the ember colour and keep their own direction. */
function headlineHtml(headline) {
  const marked = String(headline ?? '').replace(/[A-Za-z0-9][A-Za-z0-9\u00C0-\u024F'’:!?&;.,×\-–/ ]*[A-Za-z0-9\u00C0-\u024F!?.]/g, (run) => (
    /[A-Za-z]{2}/.test(run) ? `\u0001${run}\u0002` : run
  ));
  return esc(marked).replaceAll('\u0001', '<bdi dir="ltr">').replaceAll('\u0002', '</bdi>');
}

export function newsCardHtml({ headline, label, category, source, image, logo }) {
  return `<!doctype html><html lang="ar" dir="rtl"><meta charset="utf-8"><link rel="stylesheet" href="${FONT}"><style>${BASE}
  body { height: 1350px; position: relative; }
  .backdrop { position: absolute; inset: -60px; background: url("${image}") center / cover; filter: blur(38px) brightness(.45) saturate(1.2); }
  .art { position: absolute; inset: 0 0 auto 0; height: 1350px; }
  .art img { position: absolute; top: 0; left: 0; width: 100%; height: 100%; object-fit: cover; object-position: 50% 15%; }
  body.wide .art img { object-position: 50% 50%; }
  .panel { position: absolute; inset: auto 0 0 0; padding: 78px 64px 48px; }
  .panel svg { position: absolute; inset: 0; width: 100%; height: 100%; }
  .tear { position: absolute; top: 0; left: 0; width: 1080px; height: 80px; overflow: visible; }
  .content { position: relative; }
  .badge { display: inline-block; padding: 6px 30px 8px; font-weight: 900; font-size: 38px; line-height: 1.35; clip-path: polygon(0 0, 100% 0, calc(100% - 18px) 100%, 14px 100%); }
  h1 { margin-top: 20px; font-weight: 900; font-size: 66px; line-height: 1.38; text-wrap: balance; }
  h1 bdi { color: #ff8a4c; }
  footer { margin-top: 30px; padding-top: 22px; border-top: 3px solid rgb(255 255 255 / .16); display: flex; align-items: center; gap: 22px; font-weight: 700; font-size: 30px; color: #cfc6c6; }
  footer img { width: 104px; height: 104px; margin: -14px 0; mix-blend-mode: screen; }
  footer .site { color: #fff; }
  footer .source { margin-inline-start: auto; }
</style><body>
  <div class="backdrop"></div>
  <div class="art"><img id="art" src="${image}"></div>
  <section class="panel">
    <svg class="tear" viewBox="0 0 1080 80" preserveAspectRatio="none"></svg>
    <div class="content">
      <span class="badge ember">${esc(label)}</span>
      <h1>${headlineHtml(headline)}</h1>
      <footer><img src="${logo}"><span class="site">My Zord</span>${category && category !== label ? `<span>${esc(category)}</span>` : ''}${source ? `<span class="source">المصدر: <bdi>${esc(source)}</bdi></span>` : ''}</footer>
    </div>
  </section>
  <script>
    window.ready = (async () => {
      if (!(await document.fonts.load('900 60px Cairo', 'أZ')).length) throw new Error('Cairo font did not load');
      const art = document.getElementById('art');
      await art.decode();
      await Promise.all([...document.images].map((i) => i.decode()));
      const h1 = document.querySelector('h1');
      for (let size = 66; h1.offsetHeight > 380 && size > 40; size -= 3) h1.style.fontSize = size + 'px';
      const panel = document.querySelector('.panel');
      const height = panel.offsetHeight;
      const seam = 1350 - height;
      // A wide still fills only the space above the panel; a poster runs under it.
      if (art.naturalWidth / art.naturalHeight > 0.95) {
        document.body.classList.add('wide');
        document.querySelector('.art').style.height = seam + 70 + 'px';
      } else {
        document.querySelector('.art').style.height = Math.min(1350, seam + 220) + 'px';
      }
      const svg = panel.querySelector('svg');
      svg.outerHTML = '<svg viewBox="0 0 1080 ' + height + '" style="overflow:visible"><defs><linearGradient id="g"><stop stop-color="#7a0d1c"/><stop offset=".5" stop-color="#ff2a22"/><stop offset="1" stop-color="#ffb25a"/></linearGradient><filter id="b" x="-10%" y="-400%" width="120%" height="900%"><feGaussianBlur stdDeviation="12"/></filter></defs>'
        + '<polygon fill="#070405" points="${TEAR} 1080,' + height + ' 0,' + height + '"/>'
        + '<polyline fill="none" stroke="#ff2a22" stroke-width="16" opacity=".75" filter="url(#b)" points="${TEAR}"/>'
        + '<polyline fill="none" stroke="url(#g)" stroke-width="7" stroke-linejoin="miter" points="${TEAR}"/></svg>';
      return true;
    })();
  </script></body></html>`;
}

/** Picture for an announcement that has none of its own. */
export function announcementHtml({ label, line, logo, colors = '#7a0d1c, #e3121b 45%, #ff7a2e', ink = '#fff' }) {
  return `<!doctype html><html lang="ar" dir="rtl"><meta charset="utf-8"><link rel="stylesheet" href="${FONT}"><style>${BASE}
  body { height: 1080px; position: relative; display: grid; justify-items: center; align-content: center; background: radial-gradient(circle at 50% 36%, #3a0710, #070304 62%); }
  body > img { width: 620px; height: 620px; mix-blend-mode: screen; }
  .label { margin-top: 6px; padding: 10px 64px 16px; font-weight: 900; font-size: 84px; line-height: 1.35; clip-path: polygon(0 0, 100% 0, calc(100% - 34px) 100%, 26px 100%); }
  .label { background: linear-gradient(100deg, ${colors}); color: ${ink}; }
  p { margin-top: 26px; font-weight: 700; font-size: 40px; color: #d8cfcf; }
</style><body><img src="${logo}"><div class="label">${esc(label)}</div><p>${esc(line)}</p>
<script>window.ready = Promise.all([document.fonts.load('900 60px Cairo', 'أ'), ...[...document.images].map((i) => i.decode())]);</script></body></html>`;
}

/** Channel photo. WhatsApp shows it in a circle, so everything stays inside one. */
export function avatarHtml({ logo }) {
  return `<!doctype html><meta charset="utf-8"><style>${BASE}
  body { width: 1024px; height: 1024px; display: grid; place-items: center; background: radial-gradient(circle, #43080f, #080304 66%); }
  img { width: 850px; height: 850px; mix-blend-mode: screen; }
</style><body><img src="${logo}"><script>window.ready = document.images[0].decode();</script></body>`;
}
