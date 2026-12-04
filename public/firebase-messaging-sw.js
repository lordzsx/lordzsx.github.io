/* My Zord Service Worker — handles local push notification clicks.
   The app uses showNotificationSW() (via this registration) for new-episode
   alerts. Clicking a notification focuses the app and navigates to the work. */
self.addEventListener('install', (e) => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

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
