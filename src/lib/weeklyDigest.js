/**
 * weeklyDigest.js — "أسبوعك في My Zord 📅", once per week from Friday 18:00.
 *
 * The first time the app is open after Friday 18:00 (local time) each week, it
 * summarises the library: what you're watching/reading and which of your anime
 * air in the next 7 days. Shown as a device notification + an in-app entry.
 */

import { getSection, addNotification } from './storage';
import { WATCHING_STATUSES } from './workState';
import { showNotificationSW } from './notificationService';
import { getNotifPrefs, isQuietNow } from './notifPrefs';

const LAST_KEY = 'zord_digest_week';
const DAYS_AR = ['الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];

/** Start (ms) of the digest week that contains `date`: the latest Friday 18:00 at or before it. */
export function digestWeekStart(date = new Date()) {
  const d = new Date(date);
  d.setHours(18, 0, 0, 0);
  const back = (d.getDay() - 5 + 7) % 7; // days since Friday
  d.setDate(d.getDate() - back);
  if (d.getTime() > date.getTime()) d.setDate(d.getDate() - 7);
  return d.getTime();
}

function countAr(n, one, two, few, many) {
  if (n === 1) return one;
  if (n === 2) return two;
  if (n >= 3 && n <= 10) return `${n} ${few}`;
  return `${n} ${many}`;
}

export function dayLabelAr(ms) {
  const d = new Date(ms);
  return `${DAYS_AR[d.getDay()]} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

/** Pure: builds the digest text, or null when there's nothing to say. */
export function buildDigest(anime, manga, now = Date.now()) {
  const watching = anime.filter((i) => WATCHING_STATUSES.includes(i.status));
  const reading = manga.filter((i) => WATCHING_STATUSES.includes(i.status));
  const airing = watching
    .filter((i) => i.nextEpisode && i.nextEpisodeAt)
    .map((i) => ({ title: i.title, episode: i.nextEpisode, at: new Date(i.nextEpisodeAt).getTime() }))
    .filter((a) => a.at > now && a.at - now <= 7 * 86400000)
    .sort((a, b) => a.at - b.at);
  if (!watching.length && !reading.length && !airing.length) return null;

  const parts = [];
  if (airing.length) parts.push(`${countAr(airing.length, 'حلقة واحدة', 'حلقتان', 'حلقات', 'حلقة')} من قائمتك تُعرض هذا الأسبوع`);
  if (watching.length) parts.push(`تشاهد ${countAr(watching.length, 'عملاً واحداً', 'عملين', 'أعمال', 'عملاً')}`);
  if (reading.length) parts.push(`تقرأ ${countAr(reading.length, 'عملاً واحداً', 'عملين', 'أعمال', 'عملاً')}`);
  const lines = airing.slice(0, 4).map((a) => `📅 ${a.title} — الحلقة ${a.episode} · ${dayLabelAr(a.at)}`);
  return { title: 'أسبوعك في My Zord 📅', body: [parts.join(' · '), ...lines].join('\n') };
}

export function maybeShowWeeklyDigest(now = new Date()) {
  if (!getNotifPrefs().weeklyDigest) return false;
  const week = digestWeekStart(now);
  const last = parseInt(localStorage.getItem(LAST_KEY) || '0', 10);
  if (last >= week) return false;
  // Don't spend this week's digest during quiet hours; try again on a later open.
  if (isQuietNow(now)) return false;
  const digest = buildDigest(getSection('anime'), getSection('manga'), now.getTime());
  localStorage.setItem(LAST_KEY, String(week));
  if (!digest) return false;
  addNotification({ type: 'digest', title: digest.title, message: digest.body.split('\n')[0], path: '/schedule' });
  showNotificationSW(digest.title, { body: digest.body, tag: 'zord_weekly_digest', data: { path: '/schedule' } }).catch(() => {});
  return true;
}
