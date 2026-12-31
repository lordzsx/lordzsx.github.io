// Notifications while the site is closed (Web Push). They show the
// text (Khaled's choice, 2026-12-31) with spoilers hidden. The phone has one subscription for
// everything, shared with chapters and news (lib/webPush.js, same server key),
// so turning messages off only forgets it here and never cancels it.
import * as api from './api';
import { getLang } from '@/lib/i18n';
import { inAndroidApp } from '@/lib/installApp';
import { appLine, tellApp } from '@/lib/appLine';

const FLAG = 'zord_chat_push:';
const read = (id) => { try { return localStorage.getItem(FLAG + id) === '1'; } catch { return false; } };
const write = (id, on) => { try { if (on) localStorage.setItem(FLAG + id, '1'); else localStorage.removeItem(FLAG + id); } catch { /* blocked */ } };
export const pushSupported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
export const pushOn = (me) => pushSupported() && read(me) && Notification.permission === 'granted';
const bytes = (b64) => Uint8Array.from(atob(b64.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

export async function enablePush(me) {
  if (await Notification.requestPermission() !== 'granted') throw new Error('denied');
  const reg = await navigator.serviceWorker.ready;
  const { publicKey } = await api.fn('key');
  const want = bytes(publicKey);
  let sub = await reg.pushManager.getSubscription();
  const has = sub?.options?.applicationServerKey && new Uint8Array(sub.options.applicationServerKey);
  if (sub && has && has.join() !== want.join()) { await sub.unsubscribe(); sub = null; }
  if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: want });
  const line = inAndroidApp() ? appLine() : null;
  if (line) await api.savePush({ endpoint: line.e, keys: { p256dh: line.p, auth: line.a } }, getLang());
  // Once a word has reached the app by itself, the browser's copy would only repeat it.
  if (line?.ok) await api.dropPush(sub.endpoint); else await api.savePush(sub.toJSON(), getLang());
  write(me, true);
}
const dropApp = async () => { const line = appLine(); if (line) await api.dropPush(line.e); };
export async function disablePush(me) {
  write(me, false);
  await dropApp();
  if (!pushSupported()) return;
  const sub = await (await navigator.serviceWorker.getRegistration())?.pushManager?.getSubscription();
  if (sub) await api.dropPush(sub.endpoint);
}
/** Signing out on this device: no more messages here, until the same member comes back. */
export async function pausePush(me) {
  if (!pushOn(me)) return;
  await dropApp();
  const sub = await (await navigator.serviceWorker.getRegistration())?.pushManager?.getSubscription();
  if (sub) await api.dropPush(sub.endpoint);
}
/** Keep the server's copy current: the browser may have renewed its address. */
export async function renewPush(me) {
  if (pushOn(me)) await enablePush(me).catch(() => {});
}
/** What the Android app's notifications need from the page: the member's colour. The service worker reads it from here. */
let dye = '';
export async function lendColour(hex) {
  const n = parseInt(hex.replace('#', ''), 16);
  tellApp({ colour: hex.replace('#', '') });
  dye = `\u2063${[...n.toString(4).padStart(12, '0')].map((d) => '\u200b\u200c\u200d\u2060'[Number(d)]).join('')}`;
  try { await (await caches.open('zord-chat')).put('/chat-app.json', new Response(JSON.stringify({ accent: hex.replace('#', '') }))); } catch { /* no cache here */ }
}
/** The running call stays among the phone's notifications, with its time and a way to end it. */
export async function showTalk(call, L) {
  try {
    const reg = await navigator.serviceWorker?.getRegistration();
    if (!reg || Notification.permission !== 'granted') return;
    await reg.showNotification(call.other.display_name, /** @type {any} */ ({ body: (call.kind === 'video' ? L('مكالمة فيديو جارية', 'Ongoing video call') : L('مكالمة صوتية جارية', 'Ongoing voice call')) + dye, tag: `talk-${call.id}`, silent: true, timestamp: call.since,
      icon: /^https:\/\//.test(call.other.avatar_url || '') ? call.other.avatar_url : '/icon-192-v3.png', badge: '/badge-96.png', actions: [{ action: 'hangup', title: L('إنهاء المكالمة', 'Hang up') }], data: { path: `/chat?call=${call.id}` } }));
  } catch { /* the call goes on without it */ }
}
/** While the app is open the page knows the message itself, so the phone's own notification can show it. False: not allowed here. */
export async function tellPhone({ title, body, tag, path, icon }) {
  if (!('serviceWorker' in navigator) || !('Notification' in window) || Notification.permission !== 'granted') return false;
  try {
    const reg = await navigator.serviceWorker.getRegistration();
    if (!reg?.showNotification) return false;
    await reg.showNotification(title, /** @type {any} */ ({ body: body + dye, tag, renotify: true, icon: /^https:\/\//.test(icon || '') ? icon : '/icon-192-v3.png', badge: '/badge-96.png', vibrate: [120], timestamp: Date.now(), data: { path } }));
    return true;
  } catch { return false; }
}
/** The trial call rings as a real one: through the service worker, with its two buttons. False: notifications are not allowed. */
export async function ringTest(id, L) {
  try {
    if (await Notification.requestPermission() !== 'granted') return false;
    const reg = await navigator.serviceWorker.ready;
    reg.active.postMessage({ type: 'call-test', id, lang: L.lang, title: 'My Zord', body: L('مكالمة تجريبية واردة', 'Incoming test call') });
    return true;
  } catch { return false; }
}
/** What was read leaves the phone's notifications too. */
export async function clearPhone(tag) {
  if (tag.startsWith('chat-')) tellApp({ read: tag });
  try { (await (await navigator.serviceWorker?.getRegistration())?.getNotifications({ tag }))?.forEach((n) => n.close()); } catch { /* nothing to clear */ }
}
