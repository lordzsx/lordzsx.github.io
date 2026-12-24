/* My Zord Service Worker — handles local push notification clicks.
   The app uses showNotificationSW() (via this registration) for new-episode
   alerts. Clicking a notification focuses the app and navigates to the work. */
self.addEventListener('install', (e) => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

// Social messages, alerts and calls while the site is closed. An open, visible
// tab already shows them itself.
self.addEventListener('push', (event) => {
  let p;
  try { p = event.data.json(); } catch { return; }
  if (!p?.title) return;
  event.waitUntil((async () => {
    const tabs = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    if (tabs.some((c) => c.visibilityState === 'visible')) return;
    const path = /^\/social(\/|$)/.test(p.path || '') ? p.path : '/social';
    await self.registration.showNotification(p.title, {
      body: p.body, tag: p.tag, renotify: !!p.tag, icon: '/icon-192-v3.png', badge: '/badge-96.png',
      requireInteraction: !!p.call, vibrate: p.call ? [400, 200, 400, 200, 400] : [120], data: { path },
    });
  })());
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const data = event.notification.data || {};
  const path = data.path || data.url || '/';
  event.waitUntil((async () => {
    const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const c of all) {
      try {
        c.focus();
        if (c.navigate) await c.navigate(path);
        else if (c.postMessage) c.postMessage({ type: 'navigate', path });
        return;
      } catch {}
    }
    try { await self.clients.openWindow(path); } catch {}
  })());
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'navigate' && event.data.path) {
    // no-op; clients handled above
  }
});
