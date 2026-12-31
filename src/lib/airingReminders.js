/**
 * airingReminders.js — "Episode N starts in 15 minutes ⏰".
 *
 * While the app is open, every library anime being watched whose next episode
 * (nextEpisodeAt, refreshed by libraryUpdater) airs within the next few hours
 * gets a timer that fires `leadMinutes` before it airs. A device registered with
 * the server is rung by its push instead (push-check), also while the app is closed.
 * Each (work, episode) is reminded at most once. Quiet hours skip reminders.
 */

import { getSection, addNotification, isNotifEnabled } from './storage';
import { WATCHING_STATUSES } from './workState';
import { showNotificationSW } from './notificationService';
import { getNotifPrefs, isQuietNow } from './notifPrefs';
import { detailPathFor } from './workId';
import { getLang } from './i18n';
import { reminderText } from './releaseAlerts';
import { isDevicePushOn } from './webPush';

const SENT_KEY = 'zord_reminders_sent';
const HORIZON_MS = 6 * 3600 * 1000;
const LATE_TOLERANCE_MS = 5 * 60 * 1000;
const timers = new Map(); // key -> timeout id

function loadSent() { try { return JSON.parse(localStorage.getItem(SENT_KEY) || '{}'); } catch { return {}; } }
function saveSent(s) { try { localStorage.setItem(SENT_KEY, JSON.stringify(s)); } catch { /* ignore */ } }

/** Delay (ms) until the reminder should fire, or null when it's outside the window. */
export function reminderDelayMs(airingAtMs, leadMinutes, nowMs) {
  const fireAt = airingAtMs - leadMinutes * 60000;
  const delay = fireAt - nowMs;
  if (delay > HORIZON_MS) return null;
  if (delay < -LATE_TOLERANCE_MS) return null; // too late to be useful
  if (airingAtMs <= nowMs) return null;
  return Math.max(0, delay);
}

export { reminderText };

async function fire(item, key) {
  const sent = loadSent();
  if (sent[key]) return;
  const prefs = getNotifPrefs();
  if (!prefs.reminders || isQuietNow()) return;
  sent[key] = Date.now();
  // keep two weeks of keys
  Object.keys(sent).forEach((k) => { if (Date.now() - sent[k] > 14 * 86400000) delete sent[k]; });
  saveSent(sent);

  const { title, body } = reminderText(item.title, item.nextEpisode, prefs.leadMinutes, getLang());
  const path = detailPathFor('anime', item.malId);
  addNotification({ type: 'anime', malId: String(item.malId), title: item.title, imageUrl: item.imageUrl, number: item.nextEpisode, message: title, path });
  if (await isDevicePushOn('remind')) return;
  showNotificationSW(title, {
    body,
    tag: `reminder_${item.malId}_${item.nextEpisode}`,
    workImage: item.imageUrl || undefined,
    requireInteraction: false,
    data: { path },
  }).catch(() => {});
}

/** (Re)schedule reminders from the current library. Safe to call often. */
export function scheduleAiringReminders(now = Date.now()) {
  timers.forEach((t) => clearTimeout(t));
  timers.clear();
  const prefs = getNotifPrefs();
  if (!prefs.reminders) return 0;
  const sent = loadSent();
  for (const item of getSection('anime')) {
    if (!item.malId || !item.nextEpisode || !item.nextEpisodeAt) continue;
    if (!WATCHING_STATUSES.includes(item.status)) continue;
    if (!isNotifEnabled(`mal_${item.malId}`, 'anime')) continue;
    const key = `${item.malId}_${item.nextEpisode}`;
    if (sent[key]) continue;
    const delay = reminderDelayMs(new Date(item.nextEpisodeAt).getTime(), prefs.leadMinutes, now);
    if (delay == null) continue;
    timers.set(key, setTimeout(() => { timers.delete(key); fire(item, key); }, delay));
  }
  return timers.size;
}

export function cancelAiringReminders() {
  timers.forEach((t) => clearTimeout(t));
  timers.clear();
}
