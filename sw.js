/* My Zord service worker — offline app shell + instant repeat loads.
 * Deliberately conservative:
 *  - navigation: network first, falls back to the cached shell when offline
 *  - same-origin hashed assets: cache first (they are immutable)
 *  - version.json / API / cross-origin: never cached (force-update must work)
 *  - on activate: drop every cached asset the current index.html no longer
 *    references, so old builds cannot pile up on the device.
 */
const SHELL = 'zord-shell-v1';
const PRECACHE = ['/', '/manifest.json', '/icon-192-v3.png'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(SHELL)
      .then((cache) => Promise.all(PRECACHE.map((u) => cache.add(u).catch(() => undefined))))
      .then(() => self.skipWaiting())
  );
});

// Keep only the assets the live index.html points at.
let pruneScheduled = false;
async function pruneStaleAssets() {
  try {
    const cache = await caches.open(SHELL);
    const shell = await cache.match('/');
    if (!shell) return;
    const html = await shell.text();
    const keep = new Set();
    for (const m of html.matchAll(/\/assets\/[^"'\s>]+/g)) keep.add(new URL(m[0], self.location.origin).pathname);
    keep.add('/manifest.json');
    for (const req of await cache.keys()) {
      const { pathname } = new URL(req.url);
      if (pathname.startsWith('/assets/') && !keep.has(pathname)) await cache.delete(req);
    }
  } catch { /* cache is best-effort */ }
}

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('zord-shell-') && k !== SHELL).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
      .then(pruneStaleAssets)
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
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
            // Refresh the shell, then (once per SW lifetime) drop assets the
            // new build no longer references. This is what keeps a deploy from
            // leaving old bundles behind on the device.
            caches.open(SHELL)
              .then((c) => c.put('/', copy))
              .then(() => (pruneScheduled ? undefined : (pruneScheduled = true, pruneStaleAssets())))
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
