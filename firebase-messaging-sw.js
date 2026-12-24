/* My Zord Service Worker — handles local push notification clicks.
   The app uses showNotificationSW() (via this registration) for new-episode
   alerts. Clicking a notification focuses the app and navigates to the work. */
self.addEventListener('install', (e) => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

/* A call rings again every few seconds until it is answered, declined or given up. */
const settled = new Set();
async function ringCall(p, options) {
  const en = p.lang === 'en';
  settled.delete(p.tag);
  for (let i = 0; i < 8 && !settled.has(p.tag); i += 1) {
    await self.registration.showNotification(p.title, {
      ...options, icon: /^https:\/\//.test(p.icon || '') ? p.icon : options.icon, renotify: true, requireInteraction: true, vibrate: [500, 200, 500, 200, 500],
      actions: [{ action: 'answer', title: en ? 'Answer' : 'رد' }, { action: 'decline', title: en ? 'Decline' : 'رفض' }],
      data: { ...options.data, tag: p.tag, decline: p.decline },
    });
    await new Promise((resolve) => { setTimeout(resolve, 5000); });
  }
}
/** Close a call's notification, now that it is settled. */
async function settle(tag) {
  settled.add(tag);
  (await self.registration.getNotifications({ tag })).forEach((n) => n.close());
}
/** The caller hears about it at once, without opening anything here. */
const decline = (d) => (d ? fetch(d.url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'decline', call: d.call, token: d.token }) }).catch(() => {}) : null);
self.addEventListener('message', (event) => { if (event.data?.type === 'call-over' && event.data.id) event.waitUntil(settle(`call-${event.data.id}`)); });
self.addEventListener('notificationclose', (event) => { if (event.notification.data?.tag) settled.add(event.notification.data.tag); });

// Social messages, alerts and calls while the site is closed. An open, visible
// tab already shows them itself.
self.addEventListener('push', (event) => {
  let p;
  try { p = event.data.json(); } catch { return; }
  if (!p?.title) return;
  if (p.tag) settled.add(p.tag); // a missed call takes the place of the ringing one
  event.waitUntil((async () => {
    const tabs = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    if (tabs.some((c) => c.visibilityState === 'visible')) return;
    const path = /^\/social(\/|$)/.test(p.path || '') ? p.path : '/social';
    const options = { body: p.body, tag: p.tag, renotify: !!p.tag, icon: '/icon-192-v3.png', badge: '/badge-96.png', vibrate: [120], data: { path } };
    if (p.done) { // answered or declined on another device: say so for a moment, then leave
      await self.registration.showNotification(p.title, { ...options, silent: true, renotify: false, vibrate: undefined });
      await new Promise((resolve) => { setTimeout(resolve, 2500); });
      await settle(p.tag);
      return;
    }
    await (p.call ? ringCall(p, options) : self.registration.showNotification(p.title, options));
  })());
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const data = event.notification.data || {};
  if (data.tag) settled.add(data.tag);
  if (event.action === 'decline') { event.waitUntil(Promise.resolve(decline(data.decline))); return; }
  const path = `${data.path || data.url || '/'}${event.action === 'answer' ? '&answer=1' : ''}`;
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
