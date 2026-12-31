import { inAndroidApp } from './installApp.js';

const bytes = (b64) => Uint8Array.from(atob(b64.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
/**
 * The Android app (1.6.0 on) has a push address of its own, so messages and calls reach it without the
 * browser in between. It tells it behind a # of the first page it opens (Direct.java, greet), which never
 * leaves the phone. Only a page that the app itself opened is believed: anyone can write a link.
 */
const APP = 'zord_app_line';
export const readAppLine = (hash) => {
  try {
    const l = JSON.parse(new TextDecoder().decode(bytes(/^#zapp=([\w-]+)$/.exec(hash)[1])));
    return /^https:\/\/fcm\.googleapis\.com\/fcm\/send\/[\w:%.-]+$/.test(l.e) && /^[\w-]{87}$/.test(l.p) && /^[\w-]{22}$/.test(l.a) ? { e: l.e, p: l.p, a: l.a, v: Number(l.v) || 0, ok: l.ok === true } : null;
  } catch { return null; }
};
export function takeAppLine() {
  if (!window.location.hash.startsWith('#zapp=')) return;
  const line = document.referrer.startsWith('android-app://io.github.lordzsx.myzord') ? readAppLine(window.location.hash) : null;
  window.history.replaceState(window.history.state, '', window.location.pathname + window.location.search);
  try { if (line) localStorage.setItem(APP, JSON.stringify(line)); } catch { /* blocked */ }
}
export const appLine = () => { try { return JSON.parse(localStorage.getItem(APP)); } catch { return null; } };
/** A word for the app, dressed as a notification that it never shows. Older apps would show it. */
export async function tellApp(said) {
  if (!inAndroidApp() || !appLine() || Notification.permission !== 'granted') return;
  try {
    const reg = await navigator.serviceWorker.ready;
    await reg.showNotification('My Zord', { body: JSON.stringify(said), tag: 'app-note', silent: true });
    (await reg.getNotifications({ tag: 'app-note' })).forEach((n) => n.close());
  } catch { /* it keeps what it knew */ }
}
