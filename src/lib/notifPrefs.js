/**
 * notifPrefs.js — notification preferences added in 2.10.0: quiet hours,
 * pre-airing reminders, news and the weekly digest.
 * Scoped to the signed-in account (see accountScope.js), so switching
 * accounts on this device never carries one account's preferences into
 * another's.
 */
import { scopedMigrate } from './accountScope';

const KEY = () => scopedMigrate('zord_notif_prefs_v1');

export const LEAD_OPTIONS = [5, 15, 30, 60];
// Which news rings: every article, my works plus big news, only my works, none.
export const NEWS_MODES = ['all', 'important', 'mine', 'off'];

const DEFAULTS = {
  reminders: true,
  leadMinutes: 15,
  weeklyDigest: true,
  newsMode: 'important',
  quietOn: false,
  quietStart: 23 * 60, // minutes after midnight, local time
  quietEnd: 8 * 60,
};

export function getNotifPrefs() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY()) || '{}');
    const p = { ...DEFAULTS, ...saved };
    if (!LEAD_OPTIONS.includes(p.leadMinutes)) p.leadMinutes = DEFAULTS.leadMinutes;
    if (!NEWS_MODES.includes(p.newsMode)) p.newsMode = DEFAULTS.newsMode;
    return p;
  } catch {
    return { ...DEFAULTS };
  }
}

export function saveNotifPrefs(prefs) {
  try { localStorage.setItem(KEY(), JSON.stringify({ ...getNotifPrefs(), ...prefs })); } catch { /* storage full */ }
}

/** True when `minuteOfDay` falls inside the quiet window (which may wrap past midnight). */
export function isQuietAt(prefs, minuteOfDay) {
  if (!prefs.quietOn || prefs.quietStart === prefs.quietEnd) return false;
  const m = ((minuteOfDay % 1440) + 1440) % 1440;
  return prefs.quietStart < prefs.quietEnd
    ? m >= prefs.quietStart && m < prefs.quietEnd
    : m >= prefs.quietStart || m < prefs.quietEnd;
}

export function isQuietNow(date = new Date()) {
  return isQuietAt(getNotifPrefs(), date.getHours() * 60 + date.getMinutes());
}

export const toTimeInput = (minutes) =>
  `${String(Math.floor(minutes / 60) % 24).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;

export const fromTimeInput = (value) => {
  const [h, m] = String(value || '0:0').split(':').map((n) => parseInt(n, 10) || 0);
  return (h % 24) * 60 + (m % 60);
};

/** Arabic count phrase: 1 → "دقيقة", 2 → "دقيقتان", 3-10 → "N دقائق", else "N دقيقة". */
export function minutesAr(n) {
  if (n === 1) return 'دقيقة';
  if (n === 2) return 'دقيقتين';
  if (n >= 3 && n <= 10) return `${n} دقائق`;
  if (n === 60) return 'ساعة';
  return `${n} دقيقة`;
}
