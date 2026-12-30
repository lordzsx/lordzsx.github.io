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
// Written by scripts/publish-pages.mjs from src/lib/newsAlerts.js.
try { importScripts('/news-alerts.js'); } catch { /* news alerts wait for the app */ }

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
      let cache = null;
      let hit = null;
      try {
        cache = await caches.open(API);
        hit = await cache.match(req);
      } catch { /* CacheStorage unavailable — fall back to network */ }
      const network = fetch(req).then((res) => {
        if (res && res.type === 'error') {
          return hit || new Response('API Error', { status: 502 });
        }
        if (res && res.ok && cache) {
          try {
            cache.put(req, res.clone()).catch(() => undefined);
          } catch { /* ignore clone failure */ }
        }
        return res;
      }).catch(() => hit || new Response('API Error', { status: 500 }));
      if (hit) {
        event.waitUntil(network.catch(() => undefined));
        return hit;
      }
      return network;
    })());
    return;
  }
  if (url.pathname === '/version.json') return; // always live (force update)
  if (url.pathname.startsWith('/functions/')) return;
  if (/^\/zordbrowser(\/|$)/.test(url.pathname)) return; // Zord Browser's site, plain files in /zordbrowser

  // Navigations: live HTML, or the cached shell when the network is gone or
  // has not answered within SHELL_WAIT (the app then updates itself through
  // version.json).
  if (url.pathname.endsWith('.apk')) return; // a download, never the app shell
  if (req.mode === 'navigate') {
    const cached = async () => {
      try {
        return (await caches.match('/')) || (await caches.match('/index.html'));
      } catch {
        return undefined;
      }
    };
    const live = fetch(req).then(async (res) => {
      if (res && res.type === 'error') {
        return (await cached()) || new Response('Service Worker Error', { status: 502 });
      }
      // GitHub Pages answers deep links with 404.html but the body is the
      // same app shell, so cache it by content type, not by status.
      const ct = res?.headers?.get('content-type') || '';
      if (res && /text\/html/i.test(ct)) {
        try {
          const copy = res.clone();
          caches.open(SHELL).then((c) => c.put('/', copy)).catch(() => undefined);
        } catch { /* ignore clone failure */ }
      }
      return res;
    });
    // Keep the worker alive for a late answer, so the next open is fresh.
    event.waitUntil(live.catch(() => undefined));
    const slow = new Promise((resolve) => { setTimeout(resolve, SHELL_WAIT); })
      .then(cached).then((hit) => hit || live);
    event.respondWith(Promise.race([live, slow])
      .catch(async () => (await cached()) || new Response('Service Worker Error', { status: 500 })));
    return;
  }

  // Immutable build assets and icons: cache first, fill on first use.
  const cacheable = /^\/assets\/[^/]+\.(?:js|css|woff2?|png|jpe?g|webp|svg|gif)$/i.test(url.pathname)
    || /^\/icon[^/]*\.png$/i.test(url.pathname)
    || url.pathname === '/manifest.json';
  if (!cacheable) return;

  event.respondWith((async () => {
    try {
      const hit = await caches.match(req);
      if (hit) return hit;
    } catch { /* CacheStorage unavailable — fall back to network */ }
    try {
      const res = await fetch(req);
      if (res && res.type === 'error') {
        return new Response('Asset unavailable', { status: 502 });
      }
      if (res && res.ok && res.type === 'basic') {
        try {
          const copy = res.clone();
          caches.open(SHELL).then((c) => c.put(req, copy)).catch(() => undefined);
        } catch { /* ignore clone failure */ }
      }
      return res;
    } catch {
      return new Response('Asset unavailable', { status: 503 });
    }
  })());
});

/* ─── Device notifications with the app closed ───────────────────────────────
 * Two doors, and the difference matters:
 *  - `push`: a server sends it, the phone wakes instantly (firebase-messaging-sw.js).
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

/** New articles found while the app is closed; the app adds them to its bell later. */
async function checkNewsClosed() {
  const { checkNews, readNewsState, writeNewsState, quietNow } = self.ZordNews;
  const rang = [];
  await checkNews({}, async (alert, image, article, state) => {
    const quiet = quietNow(state.quiet);
    await self.registration.showNotification(alert.title, {
      body: alert.body, tag: alert.tag, data: alert.data, actions: alert.actions, image,
      icon: WATCH_ICON, badge: '/badge-96.png', silent: quiet, ...(quiet ? {} : { vibrate: [120] }),
    }).catch(() => { /* not allowed on this device: the bell still gets it */ });
    rang.push({ title: alert.title, message: alert.body.split('\n')[0], imageUrl: article.image_url, path: alert.path });
  });
  if (!rang.length) return;
  const state = await readNewsState();
  await writeNewsState({ ...state, pending: [...(state.pending || []), ...rang].slice(-20) });
}

// Pushes from a server are shown by firebase-messaging-sw.js, imported above.
// A second listener here showed every one of them twice.

self.addEventListener('periodicsync', (event) => {
  if (event.tag === 'zord-chapters') event.waitUntil(checkWatchedWorks());
  if (event.tag === 'zord-news' && self.ZordNews) event.waitUntil(checkNewsClosed().catch(() => undefined));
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
