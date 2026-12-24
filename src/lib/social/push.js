// Notifications while the site is closed (Web Push). The server never puts
// message text in them, only who and what.
import * as api from './api';
import { STANDALONE } from './base';
import { getLang } from '@/lib/i18n';

const FLAG = 'zord_social_push';
const PLACE = STANDALONE ? 'app' : 'site'; // both share this device's storage; one of them notifies
export const pushSupported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
export const pushOn = () => { try { return localStorage.getItem(FLAG) === PLACE && Notification.permission === 'granted'; } catch { return false; } };
const bytes = (b64) => Uint8Array.from(atob(b64.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

export async function enablePush() {
  if (await Notification.requestPermission() !== 'granted') throw new Error('denied');
  const reg = await navigator.serviceWorker.ready;
  const { publicKey } = await api.fn('key');
  let sub = await reg.pushManager.getSubscription();
  const want = bytes(publicKey);
  const has = sub?.options?.applicationServerKey && new Uint8Array(sub.options.applicationServerKey);
  if (sub && (!has || has.join() !== want.join())) { await sub.unsubscribe(); sub = null; }
  if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: want });
  await api.savePush(sub.toJSON(), getLang());
  localStorage.setItem(FLAG, PLACE);
  await dropOthers(reg);
}
/** Drop this account's subscriptions on this device, except the one kept. */
async function dropOthers(keep) {
  const saved = new Set((await api.myPush()).map((r) => r.endpoint));
  for (const reg of await navigator.serviceWorker.getRegistrations()) {
    if (reg.scope === keep?.scope) continue;
    const sub = await reg.pushManager?.getSubscription();
    if (sub && saved.has(sub.endpoint)) { await api.dropPush(sub.endpoint).catch(() => {}); await sub.unsubscribe().catch(() => {}); }
  }
}
export async function disablePush() {
  try { localStorage.removeItem(FLAG); } catch { /* blocked */ }
  if (navigator.serviceWorker) await dropOthers(null);
}
/** Keep the server's copy current: another account may have used this device. */
export async function renewPush() {
  if (pushSupported() && pushOn()) await enablePush().catch(() => {});
}
