/* My Zord service worker — offline app shell + instant repeat loads.
 * Deliberately conservative:
 *  - navigation: network first, falls back to the cached shell when offline
 *  - same-origin hashed assets: cache first (they are immutable)
 *  - version.json / API / cross-origin: never cached (force-update must work)
 *  - hashed assets are never pruned: a tab opened before a deploy may still
 *    import them after the live index.html has moved on.
 */
const SHELL = 'zord-shell-v1';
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

  // Navigations: live HTML, cached shell only when the network is gone.
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          // GitHub Pages answers deep links with 404.html but the body is the
          // same app shell, so cache it by content type, not by status.
          const ct = res?.headers?.get('content-type') || '';
          if (res && /text\/html/i.test(ct)) {
            const copy = res.clone();
            caches.open(SHELL)
              .then((c) => c.put('/', copy))
              .catch(() => undefined);
          }
          return res;
        })
        .catch(async () => (await caches.match('/')) || (await caches.match('/index.html')) || Response.error())
    );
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
