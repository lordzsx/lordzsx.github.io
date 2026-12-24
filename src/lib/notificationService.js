/**
 * notificationService.js
 * Device push notifications only — no external chat channels.
 */

import { NOTIF_ICON, NOTIF_BADGE } from './notifIcons';
import { isQuietNow } from './notifPrefs';
import { detailPathFor } from './workId';
import { getLang } from './i18n';
import { releaseMessage } from './releaseAlerts';

const KEYS = {
  PUSH_ON: 'zord_push_on',
  SENT_LOG: 'zord_notif_sent_log', // JSON array of "type_malId_ep"
};

// Legacy Discord / Telegram settings are removed for good on first load.
[
  'zord_discord_anime_url', 'zord_discord_manga_url', 'zord_discord_anime_on', 'zord_discord_manga_on',
  'zord_telegram_token', 'zord_telegram_anime_id', 'zord_telegram_manga_id',
  'zord_telegram_anime_on', 'zord_telegram_manga_on',
].forEach(k => { try { localStorage.removeItem(k); } catch {} });

export function getConfig() {
  return {
    pushOn: localStorage.getItem(KEYS.PUSH_ON) !== 'false',
  };
}

export function saveConfig(cfg) {
  localStorage.setItem(KEYS.PUSH_ON, String(cfg.pushOn ?? true));
}

// ─── Sent-log helpers (dedup) ────────────────────────────────────────────────
function getSentLog() {
  try { return JSON.parse(localStorage.getItem(KEYS.SENT_LOG) || '[]'); } catch { return []; }
}
function markSent(key) {
  const log = getSentLog();
  if (!log.includes(key)) {
    log.push(key);
    localStorage.setItem(KEYS.SENT_LOG, JSON.stringify(log.slice(-500)));
  }
}
function alreadySent(key) { return getSentLog().includes(key); }

// ─── Internal error log ──────────────────────────────────────────────────────
function logError(channel, error) {
  try {
    const log = JSON.parse(localStorage.getItem('zord_notif_errors') || '[]');
    log.unshift({ channel, error: String(error), time: new Date().toISOString() });
    localStorage.setItem('zord_notif_errors', JSON.stringify(log.slice(0, 50)));
  } catch {}
}

export function getErrorLog() {
  try { return JSON.parse(localStorage.getItem('zord_notif_errors') || '[]'); } catch { return []; }
}

// ─── Show notification via ServiceWorker (required by modern browsers) ──────
export async function showNotificationSW(title, options = {}) {
  if (!('Notification' in window) || Notification.permission !== 'granted') return;
  if (!('serviceWorker' in navigator)) return;
  try {
    const reg = await navigator.serviceWorker.ready;
    // Two pictures: the app icon (small, top) + the work's cover (large).
    const { workImage, ...rest } = options;
    const opts = { icon: NOTIF_ICON, badge: NOTIF_BADGE, ...rest };
    if (workImage) opts.image = workImage;
    // Quiet hours: still delivered, but without sound or vibration.
    if (isQuietNow()) { opts.silent = true; delete opts.vibrate; }
    await reg.showNotification(title, opts);
  } catch {
    // SW not available — silently skip
  }
}

// ─── Push Notification (Web Push / PWA) ─────────────────────────────────────
async function sendPush({ title, number, type, malId, imageUrl }) {
  if (!('Notification' in window)) return;
  if (Notification.permission !== 'granted') return;
  const lang = getLang();
  await showNotificationSW(title || 'My Zord', {
    body: `${type === 'anime' ? '🎬' : '📖'} ${releaseMessage(type, number, lang)}`,
    icon: NOTIF_ICON,
    badge: NOTIF_BADGE,
    tag: `${type}_${malId}_${number}`,
    workImage: imageUrl || undefined,
    data: (() => {
      const p = `${detailPathFor(type, malId)}?${type === 'anime' ? 'ep' : 'chapter'}=${number}`;
      return { url: p, path: p };
    })(),
  });
}

const releaseKey = (item) => `${item.type}_${item.malId}_${item.number}`;

/** True once this episode or chapter has been alerted on this device. */
export function wasSent(item) { return alreadySent(releaseKey(item)); }

/**
 * dispatch — device notification for a new episode/chapter.
 * Only library users receive it; nothing leaves the device.
 */
export async function dispatch(item, forLibraryUser = false) {
  const cfg = getConfig();
  const dedupKey = releaseKey(item);
  if (alreadySent(dedupKey)) return;
  // Before the push: waiting for the service worker can take forever.
  markSent(dedupKey);

  if (forLibraryUser && cfg.pushOn) {
    await sendPush(item).catch(e => logError('push', e));
  }
}

// ─── Permission helpers ─────────────────────────────────────────────────────
export async function requestPushPermission() {
  if (!('Notification' in window)) throw new Error('المتصفح لا يدعم الإشعارات');
  const perm = await Notification.requestPermission();
  if (perm !== 'granted') throw new Error('تم رفض إذن الإشعارات');
  return true;
}

export function getPushPermission() {
  if (!('Notification' in window)) return 'unsupported';
  return Notification.permission; // 'default' | 'granted' | 'denied'
}

// ─── Test ───────────────────────────────────────────────────────────────────
export async function testPush() {
  await showNotificationSW('My Zord', {
    body: 'الإشعارات تعمل على هذا الجهاز',
    icon: NOTIF_ICON,
    badge: NOTIF_BADGE,
    tag: 'zord_test',
  });
}