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
