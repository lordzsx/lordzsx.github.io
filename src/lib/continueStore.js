// "Continue watching / reading" — saved only on this device (localStorage).
// One entry per work: { key, type, malId, title, imageUrl, unit, number, page, pages, time, duration, chapterId, at }
import { isBlockedStorageItem } from './contentFilter';

const KEY = 'zord_continue';
const MAX = 40;
const EVENT = 'zord_continue_changed';

export function getContinue() {
  try {
    return JSON.parse(localStorage.getItem(KEY) || '[]')
      .filter(entry => !isBlockedStorageItem(entry));
  } catch { return []; }
}

export function saveContinue(entry) {
  if (!entry?.type || !entry?.malId || isBlockedStorageItem(entry)) return;
  const key = `${entry.type}:${entry.malId}`;
  const list = getContinue().filter(e => e.key !== key);
  list.unshift({ ...entry, key, at: Date.now() });
  try { localStorage.setItem(KEY, JSON.stringify(list.slice(0, MAX))); } catch { /* storage full */ }
  window.dispatchEvent(new Event(EVENT));
}

export function removeContinue(key) {
  try { localStorage.setItem(KEY, JSON.stringify(getContinue().filter(e => e.key !== key))); } catch { /* ignore */ }
  window.dispatchEvent(new Event(EVENT));
}

export function getContinueFor(type, malId) {
  return getContinue().find(e => e.key === `${type}:${malId}`) || null;
}

export const CONTINUE_EVENT = EVENT;
