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
      ...options, renotify: true, requireInteraction: true, vibrate: [500, 200, 500, 200, 500],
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

// Only addresses inside this site are ever opened.
const inside = (path) => (/^\/(?!\/)/.test(path || '') ? path : '');
/** The server still writes the old section's addresses (/social/chat/<id>); the chats now live under /chat. */
const chatPath = (path) => { const m = /^\/social\/chat(\/.*)$/.exec(path || ''); return m ? `/chat${m[1]}` : /^\/social\/(alerts|people|u\/)/.test(path || '') ? '/chat/people' : `/chat${/\?.*$/.exec(path || '')?.[0] || ''}`; };
/** Chats the member turned quiet (lib/chat/extras.js keeps the list): they arrive without a sound. */
const isQuiet = async (tag) => { try { const r = await (await caches.open('zord-chat')).match('/chat-quiet.json'); return !!r && (await r.json()).some((id) => tag === `chat-${id}`); } catch { return false; } };
const isSocial = (p) => !!(p.call || p.done || /^\/social(\/|$)/.test(p.path || ''));

/**
 * A pushed article shares its memory with the app and with the periodic check
 * (news-alerts.js): it rings once on this device, enters the bell on the next
 * launch, and stays silent in quiet hours.
 */
let newsTurn = Promise.resolve();
async function pushedNews(p, path) {
  const key = /^news_(.+)$/.exec(p.tag || '')?.[1];
  if (!self.ZordNews) return { silent: false };
  if (!key) {
    // A reminder is not worth waking anyone for; chapters and episodes ring as before.
    try { return { silent: /^reminder_/.test(p.tag || '') && self.ZordNews.quietNow((await self.ZordNews.readNewsState()).quiet) }; } catch { return { silent: false }; }
  }
  try {
    const { readNewsState, writeNewsState, quietNow } = self.ZordNews;
    const state = await readNewsState();
    if (state.seen?.includes(key)) return { silent: true, repeat: true };
    const entry = { title: p.title, message: (p.body || '').split('\n')[0], imageUrl: p.image, path };
    await writeNewsState({ ...state, ...(state.seen ? { seen: [...state.seen, key] } : {}), pending: [...(state.pending || []), entry].slice(-20) });
    return { silent: quietNow(state.quiet) };
  } catch { return { silent: false }; }
}

// Everything a server pushes: chapters, news, then social messages and calls.
self.addEventListener('push', (event) => {
  let p;
  try { p = event.data.json(); } catch { p = { body: event.data?.text?.() || '' }; }
  if (!p || (!p.title && !p.body)) return;
  if (!isSocial(p)) {
    const path = inside(p.data?.path) || inside(p.data?.url) || inside(p.path) || '/';
    event.waitUntil((async () => {
      // One after the other: two articles arriving together would each overwrite the other's entry.
      const news = await (newsTurn = newsTurn.then(() => pushedNews(p, path)));
      await self.registration.showNotification(p.title || 'My Zord', {
        body: p.body || '', tag: p.tag, icon: '/icon-192-v3.png', badge: '/badge-96.png',
        silent: news.silent, ...(news.silent ? {} : { vibrate: [120] }),
        image: /^https:\/\//.test(p.image || '') ? p.image : undefined,
        actions: Array.isArray(p.actions) ? p.actions : [], data: { path, actions: p.data?.actions },
      });
      // A browser insists that every push shows something, so a repeat is shown and taken away.
      if (news.repeat) (await self.registration.getNotifications({ tag: p.tag })).forEach((n) => n.close());
    })());
    return;
  }
  if (p.tag) settled.add(p.tag); // a missed call takes the place of the ringing one
  event.waitUntil((async () => {
    // An open, visible tab already shows social alerts itself.
    const tabs = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    if (tabs.some((c) => c.visibilityState === 'visible')) return;
    const path = chatPath(p.path);
    const options = { body: p.body, tag: p.tag, renotify: !!p.tag, icon: /^https:\/\//.test(p.icon || '') ? p.icon : '/icon-192-v3.png', badge: '/badge-96.png', vibrate: [120], data: { path } };
    if (p.done) { // answered or declined on another device: say so for a moment, then leave
      await self.registration.showNotification(p.title, { ...options, silent: true, renotify: false, vibrate: undefined });
      await new Promise((resolve) => { setTimeout(resolve, 2500); });
      await settle(p.tag);
      return;
    }
    if (!p.call && await isQuiet(p.tag)) { options.silent = true; options.renotify = false; delete options.vibrate; }
    await (p.call ? ringCall(p, options) : self.registration.showNotification(p.title, options));
  })());
});

/** An open page moves to the chat by itself and says so; an older or sleeping one stays quiet and is loaded anew. */
const goes = (tab, path) => new Promise((resolve) => {
  if (!/^\/chat([/?]|$)/.test(path)) { resolve(false); return; }
  const { port1, port2 } = new MessageChannel();
  port1.onmessage = () => resolve(true);
  setTimeout(() => resolve(false), 700);
  tab.postMessage({ type: 'zord-go', path }, [port2]);
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const data = event.notification.data || {};
  if (data.tag) settled.add(data.tag);
  if (event.action === 'decline') { event.waitUntil(Promise.resolve(decline(data.decline))); return; }
  // Each button may carry its own page; the notification itself opens `path`.
  const target = inside(data.actions?.[event.action]) || inside(data.path) || inside(data.url) || '/';
  const path = `${target}${event.action === 'answer' ? '&answer=1' : ''}`;
  event.waitUntil((async () => {
    const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    all.sort((a, b) => Number(b.focused) - Number(a.focused));
    for (const c of all) {
      try {
        // Move first, focus second: a failed focus would use up the tap's one
        // permission to open a window.
        const tab = (await goes(c, path)) ? c : (await c.navigate(path)) || c;
        await tab.focus().catch(() => {});
        return;
      } catch { /* a tab this worker does not control: try the next, then a new one */ }
    }
    try { await self.clients.openWindow(path); } catch { /* the browser refused */ }
  })());
});
