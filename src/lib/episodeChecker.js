/**
 * episodeChecker.js — links the anime schedule to the existing notification system.
 *
 * When the app is open, it fetches today's airing schedule (Jikan /schedules, with
 * AniList fallback) and cross-references it with the user's anime library. For any
 * airing show that is in the library and NOT completed, it fires:
 *   - a local push notification (existing showNotificationSW) that navigates to the
 *     work page on tap (handled by firebase-messaging-sw.js)
 *   - an in-app notification record (existing addNotification) shown in the bell
 *
 * Dedup is per (malId, day) so each show alerts at most once per day.
 * Gated by the "تنبيهات الحلقات الجديدة" toggle (default on).
 */

import { getSection, addNotification, isNotifEnabled } from './storage';
import { WATCHING_STATUSES, isAiringNow } from './workState';
import { jikanGet } from './jikan';
import { showNotificationSW, dispatch } from './notificationService';
import { NOTIF_ICON, NOTIF_BADGE } from './notifIcons';
import { scopedMigrate } from './accountScope';

// The on/off toggle is a personal preference, scoped per account; the dedup
// and throttle bookkeeping below stays device-level (it's not user-facing
// data, and sharing it across accounts only avoids a duplicate notification).
const ALERT_KEY = () => scopedMigrate('zord_eps_alerts_on');
const SENT_KEY = 'zord_eps_sent';
const LAST_RUN = 'zord_eps_last_run';
const COMPLETED = ['مكتمل', 'أكملت', 'اكتمل'];
const DAY_KEYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];

export function isEpisodesAlertsOn() { return localStorage.getItem(ALERT_KEY()) !== 'false'; }
export function setEpisodesAlertsOn(v) { localStorage.setItem(ALERT_KEY(), String(v)); }

function todayKey() { return DAY_KEYS[new Date().getDay()]; }
function todayStr() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export async function checkNewEpisodes() {
  if (!isEpisodesAlertsOn()) return;
  const now = Date.now();
  if (now - parseInt(localStorage.getItem(LAST_RUN) || '0') < 15 * 60 * 1000) return; // throttle
  localStorage.setItem(LAST_RUN, String(now));

  const lib = getSection('anime').filter(i => i.malId && WATCHING_STATUSES.includes(i.status) && isAiringNow(i) && isNotifEnabled(`mal_${i.malId}`, 'anime'));
  if (!lib.length) return;
  const libIds = new Set(lib.map(i => String(i.malId)));

  let scheduled = [];
  try {
    const json = await jikanGet(`/schedules?filter=${todayKey()}&limit=25&page=1`);
    scheduled = json.data || [];
  } catch { return; }

  const dateStr = todayStr();
  let sent = {};
  try { sent = JSON.parse(localStorage.getItem(SENT_KEY) || '{}'); } catch {}
  // prune entries older than 14 days
  Object.keys(sent).forEach(k => { if (now - sent[k] > 14 * 86400000) delete sent[k]; });

  // malId → library item (to read the stored next-episode number)
  const libByMal = {};
  lib.forEach(i => { if (i.malId) libByMal[String(i.malId)] = i; });

  for (const show of scheduled) {
    const malId = String(show.mal_id);
    if (!libIds.has(malId)) continue; // only library titles
    const dedup = `${malId}_${dateStr}`;
    if (sent[dedup]) continue; // already alerted today
    sent[dedup] = now;

    const title = show.title || '';
    const imageUrl = show.images?.webp?.large_image_url || show.images?.jpg?.image_url || null;
    const number = libByMal[malId]?.nextEpisode || null;
    const path = `/discover/anime/${malId}${number ? `?ep=${number}` : ''}`;

    addNotification({
      type: 'anime',
      malId,
      title,
      imageUrl,
      number,
      message: number ? `الحلقة ${number} متاحة الآن` : 'حلقة جديدة متاحة الآن',
      path,
    });

    // Discord + Telegram channels (push handled separately below)
    dispatch({ malId, title, type: 'anime', number, imageUrl, isFirstRelease: false }, false).catch(() => {});

    if ('Notification' in window && Notification.permission === 'granted' && 'serviceWorker' in navigator) {
      showNotificationSW(title, {
        body: number ? `الحلقة ${number} متاحة الآن` : 'حلقة جديدة متاحة الآن',
        icon: NOTIF_ICON,
        badge: NOTIF_BADGE,
        tag: `ep_${malId}_${dateStr}`,
        workImage: imageUrl || undefined,
        data: { path },
      }).catch(() => {});
    }
  }
  localStorage.setItem(SENT_KEY, JSON.stringify(sent));
}