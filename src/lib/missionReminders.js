/**
 * The one line a mission owes you: "watch episode 7 of One Piece" or
 * "read chapter 12 of Berserk", plus the dedupe that stops it repeating.
 */

import { minutesLeft, nextEpisode } from './missions.js';

export const NOTIFIED_STORE = 'zord_mission_notified_v1';

export function unitWord(unit, lang = 'ar') {
  if (unit === 'chapter') return lang === 'ar' ? 'فصل' : 'chapter';
  return lang === 'ar' ? 'حلقة' : 'episode';
}

/** "8 حلقات", "حلقتان", "3 فصول", "1 episode" — Arabic needs the plural forms. */
export function countLabel(n, unit, lang = 'ar') {
  const count = Math.max(0, Math.floor(Number(n) || 0));
  const chapter = unit === 'chapter';
  if (lang !== 'ar') return `${count} ${chapter ? 'chapter' : 'episode'}${count === 1 ? '' : 's'}`;
  if (count === 1) return chapter ? 'فصل واحد' : 'حلقة واحدة';
  if (count === 2) return chapter ? 'فصلان' : 'حلقتان';
  if (count >= 3 && count <= 10) return chapter ? `${count} فصول` : `${count} حلقات`;
  return chapter ? `${count} فصل` : `${count} حلقة`;
}

export function actionVerb(unit, lang = 'ar') {
  if (unit === 'chapter') return lang === 'ar' ? 'اقرأ' : 'Read';
  return lang === 'ar' ? 'شاهد' : 'Watch';
}

/** Where the reminder should take you when tapped. */
export function reminderUrl(mission) {
  if (!mission?.sourceKey) return '/missions';
  const type = mission.kind === 'manga' ? 'manga' : 'anime';
  return `/discover/${type}/${mission.sourceKey}`;
}

/**
 * The reminder for one mission, or null when nothing is left to do.
 * `key` changes as progress moves, so a new episode is a new reminder.
 */
export function reminderFor(mission, lang = 'ar') {
  const episode = nextEpisode(mission);
  if (episode == null) return null;
  const unit = unitWord(mission.unit, lang);
  const verb = actionVerb(mission.unit, lang);
  const title = lang === 'ar' ? 'لديك مهمة' : 'A mission is waiting';
  const body = lang === 'ar'
    ? `${verb} ${unit} ${episode} من ${mission.title}`
    : `${verb} ${unit} ${episode} of ${mission.title}`;
  return {
    key: `mission:${mission.id}:${episode}`,
    missionId: mission.id,
    episode,
    title,
    body,
    url: reminderUrl(mission),
    minutes: minutesLeft(mission, mission.minutesPerEpisode),
  };
}

/** Every mission that still has work, in the order the list shows them. */
export function dueReminders(missions = [], lang = 'ar') {
  return missions.map((mission) => reminderFor(mission, lang)).filter(Boolean);
}

export function loadNotified(storage) {
  try {
    const shop = storage || globalThis.localStorage;
    const raw = shop?.getItem?.(NOTIFIED_STORE);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}

export function markNotified(keys, storage) {
  const fresh = (Array.isArray(keys) ? keys : [keys]).map(String).filter(Boolean);
  const list = [...new Set([...loadNotified(storage), ...fresh])].slice(-500);
  try {
    const shop = storage || globalThis.localStorage;
    shop?.setItem?.(NOTIFIED_STORE, JSON.stringify(list));
  } catch {
    /* private mode: the reminder may repeat once */
  }
  return list;
}

/** Reminders that have not been sent to this device yet. */
export function pendingReminders(missions = [], lang = 'ar', storage) {
  const sent = new Set(loadNotified(storage));
  return dueReminders(missions, lang).filter((reminder) => !sent.has(reminder.key));
}
