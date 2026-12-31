/**
 * webPush — the instant path for chapter, episode and news alerts.
 *
 * The phone subscribes once to the browser's push service; the poller on the
 * server (supabase/functions/push-check) looks for new chapters every ten
 * minutes, and for aired episodes, and pushes them with the cover; supabase/functions/news-push does
 * the same for news. Nothing here polls: it only registers, and keeps the
 * watched list and the news choice in step with the library.
 *
 * Deliberately silent when the server has no VAPID keys yet — the switch simply
 * says it is not ready instead of failing in the user's face.
 */
// @ts-ignore: Vite provides it, and only under this exact spelling.
const env = import.meta.env || {};
const SB_URL = env.VITE_SUPABASE_URL;
const SB_ANON = env.VITE_SUPABASE_ANON_KEY;
const FN = SB_URL ? `${SB_URL}/functions/v1/push-check` : '';
const DEVICE_KEY = 'zord_device_id';
const EPISODES_KEY = 'zord_episode_push'; // what the server does for this device: 'follow' (new episodes), 'remind'
const OFF_KEY = 'zord_instant_push_off'; // set once the user turns it off here
let lastWatch = '';
let lastNews = '';

export function pushSupported() {
  return Boolean(FN && SB_ANON && typeof navigator !== 'undefined'
    && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window);
}

/** Samsung Internet refuses alerts inside the installed app, whatever the phone's settings say. */
export function samsungBlocks() {
  return typeof navigator !== 'undefined' && /SamsungBrowser/i.test(navigator.userAgent)
    && typeof Notification !== 'undefined' && Notification.permission === 'denied';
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

/** Every alert is off on this device. */
function allOff() {
  try { return localStorage.getItem('zord_push_on') === 'false'; } catch { return false; }
}

/** Chapter alerts are off, by their own button or with everything else. */
function turnedOff() {
  try { return allOff() || Boolean(localStorage.getItem(OFF_KEY)); } catch { return false; }
}

function markEpisodes(kinds) {
  try { localStorage.setItem(EPISODES_KEY, kinds.join()); } catch { /* storage blocked */ }
}

export async function isInstantPushOn() {
  if (!pushSupported()) return false;
  const sub = await currentSubscription();
  return Boolean(sub && Notification.permission === 'granted' && !turnedOff());
}

/** True when the server rings this device for new episodes ('follow') or before they air ('remind'), so the app need not. */
export async function isDevicePushOn(kind) {
  if (!pushSupported() || Notification.permission !== 'granted' || allOff()) return false;
  try { if (!(localStorage.getItem(EPISODES_KEY) || '').includes(kind)) return false; } catch { return false; }
  return Boolean(await currentSubscription());
}

let registering = null;

/** Chapters and news both register at launch: one shared attempt, or each would undo the other's. */
function registerDevice(lang) {
  registering ||= register(lang).finally(() => { registering = null; });
  return registering;
}

const inTime = (promise, code) => Promise.race([
  promise, new Promise((_, fail) => { setTimeout(() => fail(new Error(code)), 15000); }),
]);

/** Leaves the reason in the server's request log. Only the step and the browser's own error, never who. */
function tellWhy(step, error) {
  const why = `${step}:${error?.name || ''}:${error?.message || ''}`.slice(0, 160);
  fetch(`${FN}?action=key&why=${encodeURIComponent(why)}`, { cache: 'no-store' }).catch(() => { /* only a note */ });
}

/** Ask for permission, subscribe, and tell the server about this device. */
async function register(lang) {
  if (!pushSupported()) throw new Error('unsupported');
  let step = 'permission';
  try {
    // Asked first, while the tap that opened this still counts.
    const permission = Notification.permission === 'granted' ? 'granted' : await Notification.requestPermission();
    if (permission !== 'granted') throw new Error('denied');
    step = 'key';
    const key = await pushServerKey();
    if (!key) throw new Error('not-configured');
    step = 'worker';
    const reg = await inTime(navigator.serviceWorker.ready, 'no-worker');
    const serverKey = keyToBytes(key);
    step = 'old';
    let sub = await reg.pushManager.getSubscription();
    // One made with another key (older Firebase code did that) can never be reached by this server.
    const madeWith = sub?.options?.applicationServerKey;
    if (madeWith && String(new Uint8Array(madeWith)) !== String(serverKey)) {
      await sub.unsubscribe();
      sub = null;
    }
    step = 'subscribe';
    sub ||= await inTime(reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: serverKey }), 'no-answer');
    const json = sub.toJSON();
    if (!json.endpoint || !json.keys?.p256dh || !json.keys?.auth) throw new Error('no-keys');
    step = 'save';
    await callRpc('push_enable', {
      p_device: deviceId(),
      p_endpoint: json.endpoint,
      p_p256dh: json.keys.p256dh,
      p_auth: json.keys.auth,
      p_lang: lang,
    });
    return sub;
  } catch (error) {
    tellWhy(step, error);
    throw error;
  }
}

export async function enableInstantPush(items = [], lang = 'ar') {
  await registerDevice(lang);
  try { localStorage.removeItem(OFF_KEY); } catch { /* storage blocked */ }
  lastWatch = '';
  await replaceInstantWatch(items);
  return true;
}

export async function disableInstantPush() {
  try { localStorage.setItem(OFF_KEY, '1'); } catch { /* storage blocked */ }
  // Only the chapters stop: the same subscription also carries the news.
  await replaceInstantWatch([]);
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
  if (allOff()) {
    const sub = await currentSubscription();
    if (sub && lastWatch !== 'off') await callRpc('push_disable', { p_endpoint: sub.endpoint }).then(() => { lastWatch = 'off'; lastNews = ''; markEpisodes([]); });
    return false;
  }
  if (turnedOff()) {
    if (lastWatch !== '[]') await replaceInstantWatch([]);
    return false;
  }
  if (!lastWatch || lastWatch === 'off') return items.length ? enableInstantPush(items, lang) : replaceInstantWatch([]);
  return replaceInstantWatch(items);
}

/**
 * Tell the server which news this device wants: the reader's choice, and the
 * works it should recognise, with the anime it wants episode alerts for
 * ("anime:follow:<id>") and reminders ("anime:remind:<minutes>:<id>"). Never asks for permission.
 */
export async function refreshInstantNews({ mode, works = [], titles = [], lang = 'ar' }) {
  if (!pushSupported() || Notification.permission !== 'granted' || allOff()) return false;
  const signature = JSON.stringify([mode, lang, works, titles]);
  if (signature === lastNews) return true;
  const kinds = ['follow', 'remind'].filter((kind) => works.some((w) => w.startsWith(`anime:${kind}:`)));
  const sub = mode === 'off' && !kinds.length ? await currentSubscription() : await registerDevice(lang);
  if (!sub) return false;
  await callRpc('push_news_save', { p_endpoint: sub.endpoint, p_mode: mode, p_works: works, p_titles: titles });
  lastNews = signature;
  markEpisodes(kinds);
  return true;
}
