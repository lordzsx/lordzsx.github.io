/**
 * smartSource — pull the *work* out of a third-party page, not the whole site.
 *
 * The reader service (r.jina.ai) returns the page after it has run in a real
 * browser and makes it available to us with CORS. From that document we keep
 * only what the app can play or read:
 *   - video files / HLS playlists,
 *   - an embeddable player URL,
 *   - or the chapter's page images.
 *
 * No HTML from the remote site is injected into the app: only URLs are read
 * and rendered by our own player / reader. Search pages are resolved to the
 * matching work page, then to its chapter or episode list, so a source opens
 * as a native screen instead of a full website inside a frame.
 */

const READER = 'https://r.jina.ai/';
// Cloudflare relay already used for chapter images; it also gives us fast,
// CORS-enabled HTML for sites that block browser requests.
const BRIDGE = 'https://mangabridge.kh-m-ezzi2023.workers.dev/proxy?url=';
const pageCache = new Map();

/** CORS-enabled relay for small text files such as WebVTT subtitles. */
export function relayProxyUrl(url) {
  return `${BRIDGE}${encodeURIComponent(String(url || ''))}`;
}

const VIDEO_HOSTS = [
  /(^|\.)youtube(-nocookie)?\.com$/, /(^|\.)youtu\.be$/, /(^|\.)dailymotion\.com$/,
  /(^|\.)vimeo\.com$/, /(^|\.)ok\.ru$/, /(^|\.)vk\.com$/, /(^|\.)streamable\.com$/,
  /(^|\.)sendvid\.com$/, /(^|\.)uqload\.(com|to|co)$/, /(^|\.)voe\.sx$/,
  /(^|\.)mp4upload\.com$/, /(^|\.)streamtape\.com$/, /(^|\.)filemoon\.(sx|to)$/,
  /(^|\.)dood\.(so|to|ws)$/, /(^|\.)vidmoly\.(to|me)$/, /(^|\.)megamax\.me$/,
  /(^|\.)dsvplay\.com$/, /(^|\.)streamruby\.com$/, /(^|\.)gofile\.io$/,
  /(^|\.)mediafire\.com$/, /(^|\.)drive\.google\.com$/,
  /(^|\.)gogoanime\.[a-z.]+$/, /(^|\.)anitaku\.[a-z.]+$/,
];

const BAD_IMAGE = /(logo|favicon|sprite|avatar|emoji|reaction|comment|credit|loading|spinner|banner|button|icon|pixel|tracking|advert|\/ads?\/|doubleclick|googlesyndication|adservice|pubadx|analytics)/i;
const PAGE_IMAGE = /(?:page|صفحة|página|pagina)\s*[#:]?\s*\d+|\/chapter[-/]|\/page[-/]|\/\d{1,4}\.(?:jpe?g|png|webp|gif)(?:\?|$)/i;
const CHAPTER_HINT = /(chapter|episode|chapitre|cap[ií]tulo|الحلقة|حلقة|الفصل|فصل|مانجا|مانهوا|read|watch)/i;

const cacheGet = (key) => {
  const hit = pageCache.get(key);
  if (!hit) return null;
  if (Date.now() - hit.at > 10 * 60 * 1000) { pageCache.delete(key); return null; }
  return hit.promise;
};

/** Fetch a page through the reader service. `html` keeps the real markup. */
export function smartPage(url, { html = true, fresh = false, waitFor = '', timeout = 30000, engine = '', bridgeFirst = false, readerFirst = false, signal: outerSignal = null } = {}) {
  const key = `${html ? 'h' : 'm'}:${fresh ? 'f' : 'c'}:${engine}:${waitFor}:${bridgeFirst ? 'b' : 'd'}:${url}`;
  const cacheable = !fresh && !outerSignal;
  if (cacheable) {
    const hit = cacheGet(key);
    if (hit) return hit;
  }
  const promise = (async () => {
    // Each attempt (direct / bridge / reader) gets its OWN timeout window,
    // not one shared clock for the whole cascade. A plain HTTP proxy (bridge)
    // can't get past a JS/Cloudflare challenge on some sites, so it reliably
    // fails fast -- but the reader fallback that actually succeeds for those
    // sites renders the page with a real browser and is often slower. With a
    // single shared timer, two quick failed attempts could burn most of the
    // budget and abort the whole call just as the one attempt that would
    // have worked was about to answer. An overall ceiling still bounds total
    // latency so a caller with a short `timeout` isn't left waiting forever.
    const perAttemptMs = Math.max(8000, Number(timeout) || 30000);
    const overallMs = Math.min(45000, perAttemptMs * 3);
    const overallCtrl = new AbortController();
    const forwardAbort = () => overallCtrl.abort();
    if (outerSignal) {
      if (outerSignal.aborted) overallCtrl.abort();
      else outerSignal.addEventListener('abort', forwardAbort, { once: true });
    }
    const overallTimer = setTimeout(() => overallCtrl.abort(), overallMs);
    try {
      const directHeaders = {
        ...(html ? { 'x-respond-with': 'html' } : { 'x-respond-with': 'markdown' }),
        ...(fresh ? { 'x-no-cache': 'true' } : {}),
        ...(waitFor ? { 'x-wait-for-selector': waitFor } : {}),
        ...(engine ? { 'x-engine': engine } : {}),
        ...(timeout ? { 'x-timeout': String(Math.ceil(timeout / 1000)) } : {}),
      };
      const direct = { url, headers: directHeaders };
      const bridge = { url: `${BRIDGE}${encodeURIComponent(url)}${fresh ? `&_zord=${Date.now()}` : ''}`, headers: { Accept: html ? 'text/html' : 'text/plain' } };
      const reader = { url: READER + url, headers: directHeaders };
      const attempts = readerFirst ? [reader, bridge, direct] : bridgeFirst ? [bridge, direct, reader] : [direct, bridge, reader];
      let lastError;
      for (const attempt of attempts) {
        if (overallCtrl.signal.aborted) break;
        // Per-attempt AbortController, linked to the overall one so an outer
        // cancel or the overall ceiling still stops an in-flight attempt.
        const attemptCtrl = new AbortController();
        const onOverallAbort = () => attemptCtrl.abort();
        overallCtrl.signal.addEventListener('abort', onOverallAbort, { once: true });
        const attemptTimer = setTimeout(() => attemptCtrl.abort(), perAttemptMs);
        try {
          const res = await fetch(attempt.url, { signal: attemptCtrl.signal, headers: attempt.headers, cache: fresh ? 'no-store' : 'default' });
          if (!res.ok) throw new Error(`تعذّر فتح الصفحة (${res.status})`);
          const text = await res.text();
          return text;
        } catch (e) {
          lastError = e;
          if (overallCtrl.signal.aborted) break;
        } finally {
          clearTimeout(attemptTimer);
          overallCtrl.signal.removeEventListener('abort', onOverallAbort);
        }
      }
      if (overallCtrl.signal.aborted) throw new Error('انتهت مهلة الاتصال بالمصدر. حاول مرة أخرى.');
      throw lastError || new Error('تعذّر فتح الصفحة.');
    } finally {
      clearTimeout(overallTimer);
      outerSignal?.removeEventListener?.('abort', forwardAbort);
    }
  })();
  if (cacheable) {
    pageCache.set(key, { at: Date.now(), promise });
    promise.catch(() => pageCache.delete(key));
  }
  return promise;
}

export function htmlDoc(html) {
  return new DOMParser().parseFromString(html, 'text/html');
}

export function absolute(href, base) {
  try { return new URL(href, base).href; } catch { return ''; }
}

const stripDiacritics = (s) => String(s || '')
  .normalize('NFKD')
  .replace(/[\u0300-\u036f]/g, '')
  .replace(/[\u064B-\u065F\u0670]/g, '')
  .toLowerCase();

const words = (s) => stripDiacritics(s)
  .replace(/[^a-z0-9\u0600-\u06FF]+/g, ' ')
  .split(' ')
  .filter((w) => w.length > 1 && !['the', 'and', 'of', 'a', 'an', 'no', 'one', 'part', 'movie', 'season'].includes(w));

export function titleScore(wanted, candidate) {
  const a = words(wanted);
  const b = words(candidate);
  if (!a.length || !b.length) return 0;
  if (a.join(' ') === b.join(' ')) return 1;
  let hit = 0;
  for (const w of a) {
    // Match stems/prefixes too: "Blink" should find "Blinker", and "Academy"
    // should still find "Academies".
    if (b.some((word) => word === w || word.startsWith(w) || w.startsWith(word))) hit += 1;
  }
  const overlap = hit / Math.max(a.length, 1);
  const precision = hit / Math.max(b.length, 1);
  const exact = stripDiacritics(candidate).trim() === stripDiacritics(wanted).trim()
    ? 0.4
    : stripDiacritics(candidate).includes(stripDiacritics(wanted)) ? 0.2 : 0;
  return Math.min(1, overlap * 0.55 + precision * 0.3 + exact);
}

const textOf = (el) => (el?.textContent || '').replace(/\s+/g, ' ').trim();

const imageIn = (el, base) => {
  for (const img of el?.querySelectorAll?.('img') || []) {
    const srcset = img.getAttribute('srcset') || '';
    const candidates = [
      img.getAttribute('data-src'), img.getAttribute('data-lazy-src'),
      img.getAttribute('data-original'), img.getAttribute('src'),
      srcset.split(',')[0]?.trim().split(/\s+/)[0],
    ];
    for (const src of candidates) {
      const abs = absolute(src, base);
      if (/^https?:\/\//i.test(abs) && !/logo|avatar|icon|banner|loading|placeholder|spacer|blank/i.test(abs)) return abs;
    }
  }
  return '';
};

/** A domain-move / portal page usually links to the real site. */
export function findSiteEntry(html, base) {
  const doc = htmlDoc(html);
  const current = (() => { try { return new URL(base).hostname.replace(/^www\./, ''); } catch { return ''; } })();
  for (const a of doc.querySelectorAll('a[href]')) {
    const href = absolute(a.getAttribute('href'), base);
    if (!/^https?:\/\//i.test(href)) continue;
    const text = textOf(a) || a.getAttribute('aria-label') || '';
    if (!/الدخول|دخول|enter|visit|go to|الموقع الرسمي|open site/i.test(text)) continue;
    if (/(facebook|twitter|x\.com|telegram|discord|youtube|instagram|tiktok)/i.test(href)) continue;
    try {
      const host = new URL(href).hostname.replace(/^www\./, '');
      if (host !== current) return href;
    } catch { /* ignore */ }
  }
  // Domain-move pages sometimes only show the new domain as plain text.
  if (/domain.?move/i.test(`${textOf(doc.querySelector('title'))} ${base}`)) {
    for (const a of doc.querySelectorAll('a[href]')) {
      const href = absolute(a.getAttribute('href'), base);
      if (!/^https?:\/\//i.test(href) || /(facebook|twitter|x\.com|telegram|discord|youtube|instagram|tiktok|\/api\/|\.(png|jpe?g|webp|css|js))/i.test(href)) continue;
      try {
        const host = new URL(href).hostname.replace(/^www\./, '');
        if (host !== current) return href;
      } catch { /* ignore */ }
    }
  }
  return '';
}

/** Build a GET search URL from the site's own search form. */
export function findSearchFormUrl(html, base, term) {
  const doc = htmlDoc(html);
  for (const form of doc.querySelectorAll('form')) {
    const action = absolute(form.getAttribute('action') || base, base);
    if (!/^https?:\/\//i.test(action)) continue;
    const input = [...form.querySelectorAll('input')].find((i) => {
      const name = (i.getAttribute('name') || '').toLowerCase();
      return /^(q|s|search|query|keyword|k)$/.test(name);
    });
    if (!input) continue;
    try {
      const u = new URL(action);
      u.searchParams.set(input.getAttribute('name'), term);
      return u.href;
    } catch { /* ignore */ }
  }
  return '';
}

export function findWorkLinks(html, base, title) {
  const doc = htmlDoc(html);
  const out = new Map();
  doc.querySelectorAll('a[href]').forEach((a) => {
    const href = absolute(a.getAttribute('href'), base);
    if (!/^https?:\/\//i.test(href)) return;
    const text = textOf(a)
      || a.getAttribute('aria-label')
      || a.getAttribute('title')
      || a.querySelector('img')?.getAttribute('alt')
      || '';
    if (text.length < 2 || text.length > 280) return;
    let pathname = '';
    try { pathname = new URL(href).pathname; } catch { return; }
    if (/(^|\/)(login|signin|sign-in|register|privacy|terms|contact|donate|premium)(\/|$)/i.test(pathname)) return;
    if (/(facebook|twitter|telegram|discord|donate|premium)/i.test(href)) return;
    const label = (a.getAttribute('title') || text.split(/\b(?:Author|Chapters?)\b/i)[0] || text).trim().slice(0, 120);
    const score = titleScore(title, label);
    if (score < 0.34) return;
    const prev = out.get(href);
    if (!prev || score > prev.score) {
      out.set(href, { url: href, title: label, score, image: imageIn(a.closest('article, li, div') || a, base) });
    }
  });
  return [...out.values()].sort((a, b) => b.score - a.score).slice(0, 12);
}

const numberFrom = (text, href) => {
  const label = String(text || '').match(/(?:chapter|episode|chapitre|cap[ií]tulo|الحلقة|حلقة|الفصل|فصل)\s*(\d+(?:[.,]\d+)?)/i);
  if (label) return Number(String(label[1]).replace(',', '.'));
  const path = String(href || '').replace(/[?#].*$/, '');
  const tail = path.match(/\/(\d+(?:[.,]\d+)?)\/?$/);
  if (tail) return Number(String(tail[1]).replace(',', '.'));
  const named = path.match(/(?:chapter|episode|chapitre|cap[ií]tulo|الحلقة|حلقة|الفصل|فصل)[-_/]?(\d+(?:[.,]\d+)?)/i);
  return named ? Number(String(named[1]).replace(',', '.')) : null;
};

/** Next pagination page for long episode lists (…/page/2/). */
export function findNextPage(html, base) {
  const doc = htmlDoc(html);
  const current = Number((base.match(/\/page\/(\d+)\/?/) || [])[1] || 0);
  const pages = new Map();
  doc.querySelectorAll('a[href]').forEach((a) => {
    const href = absolute(a.getAttribute('href'), base);
    const m = href.match(/\/page\/(\d+)\/?/);
    if (m) {
      // Some Anime4up pagination links carry ?ep_order=asc, which changes the
      // page from "newest 49" to a different slice and can skip episodes.
      let nextHref = href;
      try {
        const clean = new URL(href);
        ['ep_order', 'order', 'sort'].forEach((key) => clean.searchParams.delete(key));
        nextHref = clean.href;
      } catch { /* keep the original href */ }
      pages.set(Number(m[1]), nextHref);
    }
  });
  const next = [...pages.keys()].filter((n) => n > current).sort((a, b) => a - b)[0];
  return next ? pages.get(next) : '';
}

/** A "load all chapters" link, when the work page only renders a first page. */
export function findAllChaptersUrl(html, base) {
  const doc = htmlDoc(html);
  for (const a of doc.querySelectorAll('a[href]')) {
    const href = absolute(a.getAttribute('href'), base);
    const text = textOf(a);
    if (!/^https?:\/\//i.test(href)) continue;
    if (/all-chapters|load.?all|chapter.?list|ep_order=asc|order=asc|sort=asc/i.test(href) || /load all|all chapters|كل الفصول|من الحلقة|oldest|first episode/i.test(text)) return href;
  }
  return '';
}

/** Chapter / episode links on a work page, newest first. */
export function findChapters(html, base, kind = 'manga') {
  const doc = htmlDoc(html);
  const out = new Map();
  doc.querySelectorAll('a[href]').forEach((a) => {
    const href = absolute(a.getAttribute('href'), base);
    if (!/^https?:\/\//i.test(href)) return;
    // Some source cards (notably the first episode) are an icon-only overlay
    // with the number in aria-label/title instead of link text.
    const text = textOf(a) || a.getAttribute('aria-label') || a.getAttribute('title') || '';
    if (!text && !CHAPTER_HINT.test(href)) return;
    if (!CHAPTER_HINT.test(`${text} ${href}`)) return;
    if (/(privacy|terms|login|register|donate|discord|telegram|facebook|twitter|\/cmt\/guidelines|all-chapters|#chapter$|#)$/i.test(href)) return;
    if (/ep_order|[?&](?:order|sort|page)=/i.test(href)) return;
    if (/^(chapters?|chapter list|all chapters|load all|click here|read our|guidelines|comments?)$/i.test(text)) return;
    if (href === base || href === `${base}/`) return;
    const number = numberFrom(text, href);
    const prev = out.get(href);
    if (!prev) {
      const label = text
        .replace(/\s+\d+\s+(?:years?|months?|weeks?|days?|hours?|minutes?)(?:,\s*\d+\s+(?:years?|months?|weeks?|days?|hours?|minutes?))?\s*(?:ago)?\s*$/i, '')
        .replace(/-eng-li\s*$/i, '')
        .trim();
      out.set(href, {
        url: href,
        label: (label || (number != null ? `${kind === 'manga' ? 'فصل' : 'حلقة'} ${number}` : 'فتح')).slice(0, 90),
        number,
      });
    } else if (prev.number == null && number != null) {
      // The same link can appear twice: once as a generic "watch now" card and
      // once with the real episode number in its label/aria-label.
      out.set(href, {
        ...prev,
        number,
        label: `${kind === 'manga' ? 'فصل' : 'حلقة'} ${number}`,
      });
    }
  });
  const list = [...out.values()];
  const byNumber = new Map();
  const rank = (item) => {
    const url = String(item.url || '');
    let value = 0;
    if (!/side[-_ ]?story|special|extra|omake/i.test(url)) value += 1;
    if (/(?:chapter|episode|watch)[-_/]?\d+(?:[-_/]|$)/i.test(url)) value += 2;
    return value;
  };
  for (const item of list.filter((x) => x.number != null)) {
    const previous = byNumber.get(item.number);
    if (!previous || rank(item) > rank(previous)) byNumber.set(item.number, item);
  }
  const numbered = [...byNumber.values()].sort((a, b) => b.number - a.number);
  const rest = list.filter((x) => x.number == null);
  return [...numbered, ...rest].slice(0, 1200);
}

const attr = (el, names) => {
  for (const n of names) {
    const v = el.getAttribute?.(n);
    if (v) return v;
  }
  return '';
};

/** Direct video / HLS URL, if the page exposes one. */
function videoUrl(doc, html, base) {
  const direct = [];
  doc.querySelectorAll('video[src], video source[src], meta[property="og:video"], meta[property="og:video:url"], meta[name="twitter:player:stream"]').forEach((el) => {
    direct.push(el.getAttribute('src') || el.getAttribute('content') || '');
  });
  doc.querySelectorAll('script[type="application/ld+json"]').forEach((el) => {
    try {
      const walk = (v) => {
        if (!v || typeof v !== 'object') return;
        if (typeof v.contentUrl === 'string') direct.push(v.contentUrl);
        Object.values(v).forEach(walk);
      };
      walk(JSON.parse(el.textContent || '{}'));
    } catch { /* ignore */ }
  });
  const raw = html.replace(/\\\//g, '/');
  for (const m of raw.matchAll(/https?:\/\/[^\s"'<>]+?\.(?:m3u8|mp4)(?:\?[^\s"'<>]*)?/gi)) direct.push(m[0]);
  return direct.map((u) => absolute(u, base)).find((u) => /^https?:\/\//i.test(u) && /\.(m3u8|mp4)(\?|$)/i.test(u)) || '';
}

/** An embeddable player URL (the only part we need), never the whole site. */
function embedUrl(doc, base) {
  for (const f of doc.querySelectorAll('iframe[src], embed[src]')) {
    const src = absolute(f.getAttribute('src') || '', base);
    if (!/^https?:\/\//i.test(src)) continue;
    if (/(doubleclick|googlesyndication|adservice|pubadx|facebook\.com\/plugins|disqus|recaptcha)/i.test(src)) continue;
    try {
      const host = new URL(src).hostname;
      if (VIDEO_HOSTS.some((r) => r.test(host))) return src;
    } catch { /* ignore */ }
  }
  return '';
}

/** Chapter page images, in document order. */
function pageImages(doc, base, html = '') {
  const seen = new Set();
  const pages = [];
  doc.querySelectorAll('link[rel="preload"][as="image"], link[rel="preload"]').forEach((link) => {
    const raw = link.getAttribute('href') || '';
    const src = absolute(raw, base);
    if (!/^https?:\/\//i.test(src) || seen.has(src)) return;
    if (/logo|avatar|icon|banner|cover|loading|placeholder|spacer|blank/i.test(src)) return;
    if (!/\/uploads\/|\/chapters?\/|\/chapter[-\/]|\/page[-\/]|\/\d{1,4}\.(?:jpe?g|png|webp|gif)(?:\?|$)/i.test(src)) return;
    seen.add(src);
    pages.push(src);
  });
  const rawHtml = String(html || '').replace(/\\\//g, '/');
  // Elftoon's page filenames moved from p-<hash> to p0001-<hash> (a padded
  // page number before the hash); match both.
  for (const match of rawHtml.matchAll(/(?:https?:\/\/[^"'\\\s<>]+)?\/uploads\/series\/[^"'\\\s<>]+\/p\d*-[a-z0-9-]+\.(?:webp|jpe?g|png)/gi)) {
    const src = absolute(match[0], base);
    if (!seen.has(src)) { seen.add(src); pages.push(src); }
  }
  // Mgeko moved its chapter pages to a dedicated image CDN
  // (imgsrv5.com/mg2/cdn_mangaraw/<slug>/<chapter>/<n>.jpg) that renders the
  // page list via client-side JS rather than plain <img> tags, so — like the
  // WP-manga pattern below — this has to be pulled out of the raw page text,
  // not the parsed DOM. Same host+path shape already allow-listed for AI
  // translation (mangaTranslate.js / translate-page edge function).
  for (const match of rawHtml.matchAll(/https?:\/\/imgsrv5\.com\/mg2\/cdn_mangaraw\/[^"'\\\s<>]+\.(?:webp|jpe?g|png)/gi)) {
    const src = absolute(match[0], base);
    if (!seen.has(src)) { seen.add(src); pages.push(src); }
  }
  // Reader services (r.jina.ai) return bare image URLs, including Madara's
  // /wp-content/uploads/WP-manga/data/ chapter images.
  for (const match of rawHtml.matchAll(/https?:\/\/[^"'\\\s<>]+?\/(?:wp-content\/uploads\/WP-manga\/data|wp-content\/uploads\/\d{4}\/\d{2}\/)[^"'\\\s<>]+\.(?:webp|jpe?g|png)/gi)) {
    const src = absolute(match[0], base);
    if (!seen.has(src) && !BAD_IMAGE.test(src)) { seen.add(src); pages.push(src); }
  }
  doc.querySelectorAll('img').forEach((img) => {
    const raw = attr(img, ['src', 'data-src', 'data-lazy-src', 'data-original', 'data-url']);
    const src = absolute(raw, base);
    if (!/^https?:\/\//i.test(src) || seen.has(src)) return;
    const alt = `${img.getAttribute('alt') || ''} ${img.getAttribute('title') || ''}`;
    if (BAD_IMAGE.test(src) || BAD_IMAGE.test(alt)) return;
    const likely = PAGE_IMAGE.test(alt) || PAGE_IMAGE.test(src);
    if (!likely) return;
    seen.add(src);
    pages.push(src);
  });
  return pages;
}

export function markdownImages(markdown) {
  const seen = new Set();
  const out = [];
  for (const match of String(markdown || '').matchAll(/!\[[^\]]*\]\((https?:\/\/[^)\s]+)\)/g)) {
    const src = match[1];
    if (!seen.has(src)) { seen.add(src); out.push(src); }
  }
  return out;
}

/**
 * Soft subtitle tracks declared by the episode page. Anime4up has its own Vnx
 * parser, but generic pages often expose <track> elements or a `tracks` JSON
 * array; the player can use both without knowing the source.
 */
function subtitleTracks(doc, html, base) {
  const out = [];
  const seen = new Set();
  const add = (file, label = '', lang = '') => {
    const src = absolute(String(file || ''), base);
    if (!/^https?:\/\//i.test(src) || seen.has(src)) return;
    if (!/\.(?:vtt|srt|ass|ssa)((?:\?|#|$))/i.test(src)) return;
    seen.add(src);
    out.push({ file: src, label: String(label || lang || ''), lang: String(lang || '').toLowerCase(), kind: 'captions' });
  };
  doc.querySelectorAll('track[src]').forEach((track) => {
    add(track.getAttribute('src'), track.getAttribute('label'), track.getAttribute('srclang'));
  });
  const raw = String(html || '').replace(/\\\//g, '/');
  for (const match of raw.matchAll(/["']file["']\s*:\s*["'](https?:\/\/[^"']+\.(?:vtt|srt|ass|ssa)[^"']*)["'][^}]*?["'](?:label|srclang|language)["']\s*:\s*["']([^"']*)["']/gi)) {
    add(match[1], match[2], match[2]);
  }
  return out;
}

/** What can we render from this page? */
export function extractMedia(html, base, kind = 'manga') {
  const doc = htmlDoc(html);
  const video = videoUrl(doc, html, base);
  const embed = embedUrl(doc, base);
  const pages = pageImages(doc, base, html);
  const tracks = subtitleTracks(doc, html, base);
  const withTracks = (media) => (tracks.length ? { ...media, subtitleTracks: tracks } : media);
  if (kind === 'anime') {
    if (video) return withTracks({ kind: 'video', url: video });
    if (embed) return { kind: 'embed', url: embed };
    // Never treat an anime episode page as a manga chapter. Episode pages
    // often contain cover art and promo images; falling back to those opened
    // a bogus "chapter" reader instead of the site's player.
    return { kind: 'none' };
  } else {
    if (pages.length) return withTracks({ kind: 'pages', pages });
    if (video) return withTracks({ kind: 'video', url: video });
    if (embed) return withTracks({ kind: 'embed', url: embed });
  }
  return { kind: 'none' };
}

// A few anime sites build their player after a POST we cannot replay
// cross-origin, so no raw video/embed can be pulled out of a plain fetch of
// the episode page. Their episode page is still embeddable though, so a
// cropped in-app frame (SmartFocus) shows their own player without leaving
// the app -- reliable only for the hosts below, where it's been checked.
export const FOCUS_HOSTS = /(^|\.)(anime4up\.(com|bond)|animee4up\.(com|bond)|9anime\.[a-z.]+|[a-z0-9-]+\.sy462wn\.shop)$/i;

export function canFocusUrl(url) {
  try { return FOCUS_HOSTS.test(new URL(url).hostname); } catch { return false; }
}

export function mediaError(kind) {
  return kind === 'anime'
    ? 'لم أجد مشغلاً قابلاً للتشغيل في هذه الصفحة. جرّب رابط حلقة آخر أو افتح الموقع.'
    : 'لم أجد صفحات الفصل في هذه الصفحة. جرّب رابط فصل آخر أو افتح الموقع.';
}
