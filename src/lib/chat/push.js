// Notifications while the site is closed (Web Push). The server never puts
// message text in them, only who and what. The phone has one subscription for
// everything, shared with chapters and news (lib/webPush.js, same server key),
// so turning messages off only forgets it here and never cancels it.
import * as api from './api';
import { getLang } from '@/lib/i18n';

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
  await api.savePush(sub.toJSON(), getLang());
  write(me, true);
}
export async function disablePush(me) {
  write(me, false);
  if (!pushSupported()) return;
  const sub = await (await navigator.serviceWorker.getRegistration())?.pushManager?.getSubscription();
  if (sub) await api.dropPush(sub.endpoint);
}
/** Signing out on this device: no more messages here, until the same member comes back. */
export async function pausePush(me) {
  if (!pushOn(me)) return;
  const sub = await (await navigator.serviceWorker.getRegistration())?.pushManager?.getSubscription();
  if (sub) await api.dropPush(sub.endpoint);
}
/** Keep the server's copy current: the browser may have renewed its address. */
export async function renewPush(me) {
  if (pushOn(me)) await enablePush(me).catch(() => {});
}
