/**
 * Quota-safe localStorage helpers.
 *
 * The library cache is the largest value the app owns. When the browser quota
 * is full a write must not throw out of a click handler (that used to surface
 * as an uncaught storage error and could lose the tap). We free disposable
 * caches, retry, then compact the library payload before giving up. User data
 * is never trimmed away silently: it stays in the in-memory cache and, for a
 * signed-in account, in the cloud copy.
 */

const TRANSIENT_PREFIXES = [
  'zord_feed_cache:',
  'zord_work_cache:',
  'zord_preview_cache:',
  'zord_prefetch_',
  'zord_error_reports_local',
  'zord_error_reports_sent',
  'zord_episode_thumbs',
  'zord_cover_cache',
  'zord_nova_',
  'zord_chunk_reload_at',
  'zord_scroll_',
  'zord_scroll_positions',
  'zord_latest_cache',
  'zord_anilist_',
  'zord_jikan_',
  'zord_kitsu_',
  'zord_search_cache',
  'zord_translate_cache',
  'zord_status_pending',
];

const NEVER_DELETE = [
  'myzord_data',
  'myzord_notifications',
  'zord_saved_accounts',
  'zord_library_',
  'zord_favorites',
  'zord_profile',
  'zord_pin',
  'zord_last_unlock',
];

export function isQuotaError(error) {
  const name = String(error?.name || '');
  const message = String(error?.message || error || '');
  return /quotaexceeded|quota exceeded|storage full|exceeded the quota/i.test(`${name} ${message}`)
    || error?.code === 22 || error?.code === 1014;
}

export function storageBytes() {
  try {
    let total = 0;
    for (let i = 0; i < localStorage.length; i += 1) {
      const key = localStorage.key(i);
      total += (key?.length || 0) + (localStorage.getItem(key)?.length || 0);
    }
    return total;
  } catch {
    return 0;
  }
}

function shouldDelete(key) {
  if (!key) return false;
  if (NEVER_DELETE.some((prefix) => key.startsWith(prefix))) return false;
  return TRANSIENT_PREFIXES.some((prefix) => key.startsWith(prefix));
}

/** Remove only rebuildable caches; returns the number of freed characters. */
export function purgeTransientStorage() {
  let freed = 0;
  let removed = 0;
  try {
    for (let i = localStorage.length - 1; i >= 0; i -= 1) {
      const key = localStorage.key(i);
      if (!shouldDelete(key)) continue;
      const size = (key?.length || 0) + (localStorage.getItem(key)?.length || 0);
      localStorage.removeItem(key);
      freed += size;
      removed += 1;
    }
  } catch { /* unavailable */ }
  return { freed, removed };
}

const LIGHT_ITEM_KEYS = [
  'id', 'malId', 'mal_id', 'title', 'imageUrl', 'status', 'score', 'genre',
  'type', 'episodes', 'chapters', 'volumes', 'notes', 'title_english',
  'title_japanese', 'synonyms', 'airingStatus', 'releaseDate', 'franchiseId',
  'createdAt', 'originalId', 'favoritedAt',
];

function trimString(value, max) {
  return typeof value === 'string' && value.length > max ? value.slice(0, max) : value;
}

function compactItem(item) {
  if (!item || typeof item !== 'object') return item;
  const out = {};
  for (const key of LIGHT_ITEM_KEYS) {
    if (item[key] !== undefined) out[key] = trimString(item[key], key === 'notes' ? 500 : key === 'synonyms' ? 1200 : 3000);
  }
  return out;
}

/** Level 2: keep the user's rows and statuses, drop only secondary metadata. */
export function compactLibraryPayload(data) {
  if (!data || typeof data !== 'object') return data;
  const out = {};
  for (const key of ['anime', 'manga', 'favorites', 'characters', 'gameProgress', 'notifDisabled']) {
    if (Array.isArray(data[key])) out[key] = data[key].map(compactItem);
  }
  return { ...data, ...out };
}

function emitRepair(detail) {
  try {
    window.dispatchEvent(new CustomEvent('zord-storage-repair', { detail }));
  } catch { /* no window */ }
}

/**
 * Write a value without ever throwing for a full quota.
 * `compact` is an optional function that returns a smaller payload for the
 * second attempt (used for the library cache).
 */
export function safeSetItem(key, value, { compact = null, label = key } = {}) {
  const text = typeof value === 'string' ? value : JSON.stringify(value);
  try {
    localStorage.setItem(key, text);
    return { ok: true, compacted: false, freed: 0 };
  } catch (error) {
    if (!isQuotaError(error)) {
      console.warn('[safeStorage] write blocked:', label, error?.message || error);
      return { ok: false, error, compacted: false, freed: 0 };
    }
    const purge = purgeTransientStorage();
    try {
      localStorage.setItem(key, text);
      emitRepair({ key, freed: purge.freed, removed: purge.removed, compacted: false });
      return { ok: true, compacted: false, ...purge };
    } catch { /* try compacting */ }
    if (typeof compact === 'function') {
      try {
        const smaller = compact(value);
        const smallerText = typeof smaller === 'string' ? smaller : JSON.stringify(smaller);
        localStorage.setItem(key, smallerText);
        emitRepair({ key, freed: purge.freed, removed: purge.removed, compacted: true });
        return { ok: true, compacted: true, ...purge };
      } catch { /* report below */ }
    }
    console.warn('[safeStorage] could not write after cleanup:', label, error?.message || error);
    emitRepair({ key, freed: purge.freed, removed: purge.removed, compacted: false, failed: true });
    return { ok: false, error, compacted: false, ...purge };
  }
}

export function safeGetItem(key) {
  try { return localStorage.getItem(key); } catch { return null; }
}

export function safeRemoveItem(key) {
  try { localStorage.removeItem(key); } catch { /* ignore */ }
}

export function safeJson(key, fallback = null) {
  try {
    const raw = safeGetItem(key);
    return raw == null ? fallback : JSON.parse(raw);
  } catch {
    return fallback;
  }
}
