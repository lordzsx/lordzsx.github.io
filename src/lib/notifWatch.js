import { getSection, isNotifEnabled } from './storage';
import { WATCHING_STATUSES } from './workState';
import { detailPathFor } from './workId';
import { getLang } from './i18n';

const TAG = 'zord-chapters';
const MAX_WATCHED = 300;
const ENDED = /finished|completed|cancelled|discontinued|not yet/i;

/** Manga being read now, still running as far as we know, with its bell on. */
export function followedManga() {
  return getSection('manga').filter((item) => item?.title && item.malId && WATCHING_STATUSES.includes(item.status)
    && !ENDED.test(item.airingStatus || '') && isNotifEnabled(`mal_${item.malId}`, 'manga'));
}

/** The works a phone should be woken up for. */
export function buildWatchList(limit = MAX_WATCHED) {
  return followedManga()
    .slice(0, limit)
    .map((item) => ({
      key: String(item.malId),
      cover: item.imageUrl || '',
      title: item.title,
      chapters: Number(item.chapters) || 0,
      url: detailPathFor('manga', item.malId),
    }));
}

/**
 * Hand the watch list to the service worker so it can keep looking while the
 * app is closed, and ask the browser for a periodic wake-up.
 *
 * Chrome only grants periodic sync to an installed PWA it considers used, and
 * fires it at its own interval (hours, not seconds). That is the only way to
 * reach a device with no server behind it; a push shows up instantly but needs
 * a sender.
 */
export async function syncWatchList() {
  if (!('serviceWorker' in navigator)) return false;
  try {
    const reg = await navigator.serviceWorker.ready;
    const items = buildWatchList();
    reg.active?.postMessage({ type: 'zord-watch-list', items, lang: getLang() });
    const periodic = /** @type {any} */ (reg).periodicSync;
    if (periodic && typeof Notification !== 'undefined' && Notification.permission === 'granted') {
      const tags = await periodic.getTags().catch(() => []);
      if (!tags.includes(TAG)) {
        await periodic.register(TAG, { minInterval: 6 * 60 * 60 * 1000 }).catch(() => {});
      }
    }
    return true;
  } catch {
    return false;
  }
}

export async function stopWatchList() {
  if (!('serviceWorker' in navigator)) return;
  try {
    const reg = await navigator.serviceWorker.ready;
    reg.active?.postMessage({ type: 'zord-watch-list', items: [], lang: getLang() });
    const periodic = /** @type {any} */ (reg).periodicSync;
    if (periodic) await periodic.unregister(TAG).catch(() => {});
  } catch {
    // Nothing to stop.
  }
}

export const WATCH_PERIOD_TAG = TAG;
