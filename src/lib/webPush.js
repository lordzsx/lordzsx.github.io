/**
 * webPush — the instant path for chapter alerts.
 *
 * The phone subscribes once to the browser's push service; the poller on the
 * server (supabase/functions/push-check) looks for new chapters every ten
 * minutes and pushes them with the cover. Nothing here polls: it only registers, and keeps the watched list in
 * step with the library.
 *
 * Deliberately silent when the server has no VAPID keys yet — the switch simply
 * says it is not ready instead of failing in the user's face.
 */
const env = /** @type {any} */ (import.meta).env || {};
const SB_URL = env.VITE_SUPABASE_URL;
const SB_ANON = env.VITE_SUPABASE_ANON_KEY;
const FN = SB_URL ? `${SB_URL}/functions/v1/push-check` : '';
const DEVICE_KEY = 'zord_device_id';
const OFF_KEY = 'zord_instant_push_off'; // set once the user turns it off here
let lastWatch = '';

export function pushSupported() {
  return Boolean(FN && SB_ANON && typeof navigator !== 'undefined'
    && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window);
}

function deviceId() {
  try {
    let id = localStorage.getItem(DEVICE_KEY);
    if (!id) {
      id = (crypto.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`);
      localStorage.setItem(DEVICE_KEY, id);
    }
    return id;
  } catch {
    return 'unknown';
  }
}

function keyToBytes(base64) {
  const padded = `${base64}${'='.repeat((4 - (base64.length % 4)) % 4)}`.replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(padded);
  const bytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i += 1) bytes[i] = raw.charCodeAt(i);
  return bytes;
}

async function callRpc(name, body) {
  const res = await fetch(`${SB_URL}/rest/v1/rpc/${name}`, {
    method: 'POST',
    headers: {
      apikey: SB_ANON,
      Authorization: `Bearer ${SB_ANON}`,
      'Content-Type': 'application/json',
      Prefer: 'return=minimal',
    },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`${name}: HTTP ${res.status}`);
  return true;
}

async function currentSubscription() {
  try {
    const reg = await navigator.serviceWorker.ready;
    return await reg.pushManager.getSubscription();
  } catch {
    return null;
  }
}

/** The poller's public key. */
export async function pushServerKey() {
  if (!FN) return '';
  const res = await fetch(`${FN}?action=key`);
  if (!res.ok) return '';
  const data = await res.json().catch(() => null);
  return data?.key || '';
}

function turnedOff() {
  try { return Boolean(localStorage.getItem(OFF_KEY)) || localStorage.getItem('zord_push_on') === 'false'; } catch { return false; }
}

export async function isInstantPushOn() {
  if (!pushSupported()) return false;
  const sub = await currentSubscription();
  return Boolean(sub && Notification.permission === 'granted' && !turnedOff());
}

/** Ask for permission, subscribe, and tell the server about this device. */
export async function enableInstantPush(items = [], lang = 'ar') {
  if (!pushSupported()) throw new Error('unsupported');
  const key = await pushServerKey();
  if (!key) throw new Error('not-configured');
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') throw new Error('denied');
  const reg = await navigator.serviceWorker.ready;
  const sub = await reg.pushManager.getSubscription()
    || await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyToBytes(key) });
  const json = sub.toJSON();
  if (!json.endpoint || !json.keys?.p256dh || !json.keys?.auth) throw new Error('no-keys');
  await callRpc('push_enable', {
    p_device: deviceId(),
    p_endpoint: json.endpoint,
    p_p256dh: json.keys.p256dh,
    p_auth: json.keys.auth,
    p_lang: lang,
  });
  try { localStorage.removeItem(OFF_KEY); } catch { /* storage blocked */ }
  lastWatch = '';
  await replaceInstantWatch(items);
  return true;
}

export async function disableInstantPush() {
  try { localStorage.setItem(OFF_KEY, '1'); } catch { /* storage blocked */ }
  const sub = await currentSubscription();
  if (!sub) return true;
  try { await callRpc('push_disable', { p_endpoint: sub.endpoint }); } catch { /* server forgot it already */ }
  return true;
}

/** Keep the served list equal to the library, without touching permissions. */
export async function replaceInstantWatch(items = []) {
  const sub = await currentSubscription();
  if (!sub) return false;
  const signature = JSON.stringify(items);
  if (signature === lastWatch) return true;
  try {
    await callRpc('push_watch_replace', {
      p_endpoint: sub.endpoint,
      p_items: items.map((item) => ({ key: item.key, title: item.title, cover: item.cover, path: item.url, chapters: Number(item.chapters) || 0 })),
    });
    lastWatch = signature;
    return true;
  } catch {
    return false;
  }
}

/**
 * Called while the app is open. A device that already allows notifications is
 * registered without asking; one that never answered is left alone.
 */
export async function refreshInstantWatch(items = [], lang = 'ar') {
  if (!pushSupported() || Notification.permission !== 'granted') return false;
  if (turnedOff()) {
    const sub = await currentSubscription();
    if (sub && lastWatch !== 'off') await callRpc('push_disable', { p_endpoint: sub.endpoint }).then(() => { lastWatch = 'off'; });
    return false;
  }
  if (!lastWatch || lastWatch === 'off') return items.length ? enableInstantPush(items, lang) : false;
  return replaceInstantWatch(items);
}
