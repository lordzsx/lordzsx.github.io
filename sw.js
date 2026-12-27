/* My Zord service worker — offline app shell + instant repeat loads.
 * Deliberately conservative:
 *  - navigation: network first, cached shell when offline or very slow
 *  - same-origin hashed assets: cache first (they are immutable)
 *  - version.json / API / cross-origin: never cached (force-update must work)
 *  - hashed assets are never pruned: a tab opened before a deploy may still
 *    import them after the live index.html has moved on.
 */
// One worker per scope: registering the notification worker separately evicted
// this one, and its caches with it, on every launch.
try { importScripts('/firebase-messaging-sw.js'); } catch { /* clicks fall back to the browser */ }

const SHELL = 'zord-shell-v1';
const SHELL_WAIT = 1200;
const API = 'zord-api-v1';
const API_HOSTS = new Set(['api.jikan.moe', 'api.mangadex.org', 'graphql.anilist.co']);
const PRECACHE = ['/', '/manifest.json', '/icon-192-v3.png'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(SHELL)
      .then((cache) => Promise.all(PRECACHE.map((u) => cache.add(u).catch(() => undefined))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('zord-shell-') && k !== SHELL).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) {
    // Metadata APIs are safe to cache: stale-while-revalidate keeps repeat
    // navigation instant without hiding a fresh answer for long.
    if (!API_HOSTS.has(url.hostname)) return;
    event.respondWith((async () => {
      const cache = await caches.open(API);
      const hit = await cache.match(req);
      const network = fetch(req).then((res) => {
        if (res && res.ok) cache.put(req, res.clone()).catch(() => undefined);
        return res;
      }).catch(() => hit || Response.error());
      return hit || network;
    })());
    return;
  }
  if (url.pathname === '/version.json') return; // always live (force update)
  if (url.pathname.startsWith('/functions/')) return;
  if (/^\/zordchat(\/|$)/.test(url.pathname)) return; // Zord Chat's old address, which now only sends people on
  if (/^\/zordbrowser(\/|$)/.test(url.pathname)) return; // Zord Browser's site, plain files in /zordbrowser

  // Navigations: live HTML, or the cached shell when the network is gone or
  // has not answered within SHELL_WAIT (the app then updates itself through
  // version.json).
  if (url.pathname.endsWith('.apk')) return; // a download, never the app shell
  if (req.mode === 'navigate') {
    const live = fetch(req).then((res) => {
      // GitHub Pages answers deep links with 404.html but the body is the
      // same app shell, so cache it by content type, not by status.
      const ct = res?.headers?.get('content-type') || '';
      if (res && /text\/html/i.test(ct)) {
        const copy = res.clone();
        caches.open(SHELL).then((c) => c.put('/', copy)).catch(() => undefined);
      }
      return res;
    });
    // Keep the worker alive for a late answer, so the next open is fresh.
    event.waitUntil(live.catch(() => undefined));
    const cached = async () => (await caches.match('/')) || (await caches.match('/index.html'));
    const slow = new Promise((resolve) => { setTimeout(resolve, SHELL_WAIT); })
      .then(cached).then((hit) => hit || live);
    event.respondWith(Promise.race([live, slow])
      .catch(async () => (await cached()) || Response.error()));
    return;
  }

  // Immutable build assets and icons: cache first, fill on first use.
  const cacheable = /^\/assets\/[^/]+\.(?:js|css|woff2?|png|jpe?g|webp|svg|gif)$/i.test(url.pathname)
    || /^\/icon[^/]*\.png$/i.test(url.pathname)
    || url.pathname === '/manifest.json';
  if (!cacheable) return;

  event.respondWith(
    caches.match(req).then((hit) => hit || fetch(req).then((res) => {
      if (res && res.ok && res.type === 'basic') {
        const copy = res.clone();
        caches.open(SHELL).then((c) => c.put(req, copy)).catch(() => undefined);
      }
      return res;
    }))
  );
});

/* ─── Device notifications with the app closed ───────────────────────────────
 * Two doors, and the difference matters:
 *  - `push`: a server sends it, the phone wakes instantly. Nothing sends yet.
 *  - `periodicsync`: Chrome wakes this worker on its own schedule (an installed
 *    PWA, hours apart) and the worker asks Comix whether a watched work moved.
 * Both end in `showNotification`, which is a real notification on the device.
 */
const WATCH_CACHE = 'zord-watch-v9';
const WATCH_PATH = '/__zord_watch.json';
const WATCH_ICON = '/icon-192-v3.png';

async function readWatchList() {
  try {
    const cache = await caches.open(WATCH_CACHE);
    const res = await cache.match(WATCH_PATH);
    const data = res ? await res.json() : null;
    return { lang: data?.lang === 'en' ? 'en' : 'ar', items: Array.isArray(data?.items) ? data.items : [] };
  } catch {
    return { lang: 'ar', items: [] };
  }
}

async function writeWatchList(watch) {
  const cache = await caches.open(WATCH_CACHE);
  await cache.put(WATCH_PATH, new Response(JSON.stringify(watch), {
    headers: { 'Content-Type': 'application/json' },
  }));
}

/** Newest chapter Comix lists for one title, or 0 when the page cannot be read. */
async function comixLatestChapter(title) {
  if (!title) return 0;
  const url = `https://r.jina.ai/https://comix.st/browse?q=${encodeURIComponent(title)}`;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 15000);
  try {
    const res = await fetch(url, { signal: ctrl.signal, headers: { Accept: 'text/plain' } });
    if (!res.ok) return 0;
    const lines = (await res.text()).split('\n');
    const head = lines.findIndex((line) => /^\s*###\s*\[/.test(line));
    if (head < 0) return 0;
    for (let i = head + 1; i < Math.min(head + 6, lines.length); i += 1) {
      const m = lines[i].match(/\bCH\.\s*(\d+(?:\.\d+)?)/i);
      if (m) return Number(m[1]) || 0;
    }
    return 0;
  } catch {
    return 0;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Check a slice of the watched works and notify the rises. The slice rotates so
 * a long library is covered over several wake-ups, and the stored number moves
 * with the alert so the same chapter never rings twice.
 */
async function checkWatchedWorks() {
  const { lang, items } = await readWatchList();
  if (!items.length) return;
  const slice = items.slice(0, 8);
  const rest = items.slice(8);
  const checked = [];
  for (const item of slice) {
    const latest = await comixLatestChapter(item.title);
    const known = Number(item.chapters) || 0;
    if (latest > known) {
      const arabic = lang !== 'en';
      await self.registration.showNotification('My Zord', {
        body: `${item.title} — ${arabic ? 'فصل' : 'chapter'} ${latest}`,
        tag: `zord_chapter_${item.title}_${latest}`,
        icon: WATCH_ICON,
        badge: WATCH_ICON,
        vibrate: [200, 100, 200],
        data: { url: item.url || '/' },
      });
      checked.push({ ...item, chapters: latest });
    } else {
      checked.push(item);
    }
  }
  await writeWatchList({ lang, items: [...rest, ...checked] });
}

self.addEventListener('push', (event) => {
  let payload = {};
  try { payload = event.data ? event.data.json() : {}; } catch { payload = { body: event.data?.text?.() || '' }; }
  event.waitUntil(self.registration.showNotification(payload.title || 'My Zord', {
    body: payload.body || '',
    icon: WATCH_ICON,
    badge: WATCH_ICON,
    image: payload.image || undefined,
    tag: payload.tag || undefined,
    data: payload.data || { url: '/' },
  }));
});

self.addEventListener('periodicsync', (event) => {
  if (event.tag === 'zord-chapters') event.waitUntil(checkWatchedWorks());
});

self.addEventListener('message', (event) => {
  const data = event.data || {};
  if (data.type === 'zord-watch-list' && Array.isArray(data.items)) {
    event.waitUntil(writeWatchList({
      lang: data.lang === 'en' ? 'en' : 'ar',
      items: data.items.slice(0, 40),
    }));
  }
});
