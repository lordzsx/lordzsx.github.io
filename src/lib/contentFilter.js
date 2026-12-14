/**
 * Global Content Filter
 * Blocks: Hentai, explicit NSFW (+18/Rx), Boys Love (primary), Girls Love (primary)
 * Allowed: Ecchi, Harem, and all non-explicitly-adult genres
 * Authorized account: kh.m.ezzi2023@gmail.com
 *
 * Hentai/Erotica stay hidden even for the authorized account until it performs
 * the unlock gesture. The unlock lives in sessionStorage, so it disappears as
 * soon as the app/tab is closed.
 */

import { ALWAYS_BLOCKED_GENRE_IDS, WHITELIST_VISIBLE_GENRE_IDS, BLOCKED_GENRE_IDS as GENRE_LIST, BLOCKED_KEYWORDS, BLOCKED_RATINGS as RATING_LIST, WHITELIST_EMAIL } from './contentRules';

const BLOCKED_GENRE_IDS = new Set(GENRE_LIST);
const BLOCKED_RATINGS = new Set(RATING_LIST);
const ADULT_UNLOCK_KEY = 'zord_adult_unlocked';
const ADULT_EVENT = 'zord_adult_changed';

let _currentUserEmail = null;
let _adultVersion = 0;
const _adultListeners = new Set();

export function setCurrentUserEmail(email) {
  const prev = _currentUserEmail;
  _currentUserEmail = email || null;
  if (prev !== _currentUserEmail && (prev || !_currentUserEmail)) clearAdultUnlock();
}

/** True only after the authorized account performed the unlock gesture in this session. */
export function isAdultUnlocked() {
  try { return sessionStorage.getItem(ADULT_UNLOCK_KEY) === '1'; } catch { return false; }
}

/** Adult works are visible only to the authorized account, and only after the gesture. */
export function canViewAdult() {
  return isWhitelisted() && isAdultUnlocked();
}

function notifyAdult() {
  _adultVersion += 1;
  _adultListeners.forEach((fn) => { try { fn(); } catch { /* ignore */ } });
  try {
    window.dispatchEvent(new Event(ADULT_EVENT));
    window.dispatchEvent(new Event('zord_data_changed'));
  } catch { /* ignore */ }
}

export function getAdultVersion() {
  return _adultVersion;
}

export function subscribeAdult(listener) {
  _adultListeners.add(listener);
  return () => _adultListeners.delete(listener);
}

export function setAdultUnlocked(on) {
  if (!isWhitelisted()) return null;
  try {
    if (on) sessionStorage.setItem(ADULT_UNLOCK_KEY, '1');
    else sessionStorage.removeItem(ADULT_UNLOCK_KEY);
  } catch { return null; }
  notifyAdult();
  return !!on;
}

export function toggleAdultUnlocked() {
  return setAdultUnlocked(!isAdultUnlocked());
}

export function clearAdultUnlock() {
  try { sessionStorage.removeItem(ADULT_UNLOCK_KEY); } catch { /* ignore */ }
  notifyAdult();
}

// While auth is still resolving (first paint, or a page opened from a link),
// fall back to the email already persisted with the stored Supabase session so
// the whitelisted account sees its genres immediately.
function storedEmail() {
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (!k || !/^sb-.*-auth-token$/.test(k)) continue;
      const v = JSON.parse(localStorage.getItem(k) || 'null');
      const email = v?.user?.email || v?.currentSession?.user?.email;
      if (email) return email;
    }
  } catch { /* ignore */ }
  return null;
}

export function isWhitelisted() {
  if (_currentUserEmail) return _currentUserEmail === WHITELIST_EMAIL;
  return storedEmail() === WHITELIST_EMAIL;
}

/**
 * Returns true if the item should be BLOCKED (filtered out)
 * Only blocks if the prohibited category is the PRIMARY classification
 */
/** Genre ids to exclude from API requests for the current account. */
export function adultGenreIds() {
  const all = [...new Set([...GENRE_LIST, ...ALWAYS_BLOCKED_GENRE_IDS])];
  return canViewAdult() ? all.filter(id => !WHITELIST_VISIBLE_GENRE_IDS.includes(id)) : all;
}

export function isBlocked(item) {
  if (canViewAdult()) {
    const gs = [...(item?.genres || []), ...(item?.explicit_genres || [])];
    return gs.some(g => ALWAYS_BLOCKED_GENRE_IDS.includes(g.mal_id));
  }
  if (!item) return true;

  // Check rating — hard block on Rx
  if (item.rating && BLOCKED_RATINGS.has(item.rating)) return true;

  // Check explicit_genres array (Jikan marks these separately for a reason)
  if (item.explicit_genres?.some(g => BLOCKED_GENRE_IDS.has(g.mal_id))) return true;

  // Check primary genres only
  const genres = [
    ...(item.genres || []),
    ...(item.explicit_genres || []),
  ];

  for (const g of genres) {
    if (BLOCKED_GENRE_IDS.has(g.mal_id)) return true;
    const gname = (g.name || '').toLowerCase();
    if (BLOCKED_KEYWORDS.some(kw => gname.includes(kw))) return true;
  }

  // Check title for hard keywords only
  const title = ((item.title || '') + ' ' + (item.title_english || '')).toLowerCase();
  if (BLOCKED_KEYWORDS.some(kw => title.includes(kw))) return true;

  // Block Music type (not relevant to anime/manga library)
  if (item.type === 'Music') return true;

  return false;
}

/**
 * Filter an array of Jikan API items
 */
export function filterItems(items = []) {
  return items.filter(item => !isBlocked(item));
}

/**
 * Clean blocked items from local storage data object
 */
export function cleanStorageData(data) {
  if (canViewAdult()) return data;
  const clean = { ...data };
  for (const section of ['anime', 'manga', 'favorites', 'characters']) {
    if (clean[section]) {
      clean[section] = clean[section].filter(item => !isBlockedStorageItem(item));
    }
  }
  return clean;
}

/**
 * Check a stored library item (our own schema) — only block true adult content
 */
export function isBlockedStorageItem(item) {
  if (canViewAdult()) return false;
  const combined = ((item.title || '') + ' ' + (item.genre || '')).toLowerCase();
  return BLOCKED_KEYWORDS.some(kw => combined.includes(kw));
}

/**
 * Check blocked genres from genre name string
 */
export function hasBlockedGenre(genreString = '') {
  if (canViewAdult()) return false;
  const lower = genreString.toLowerCase();
  return BLOCKED_KEYWORDS.some(kw => lower.includes(kw));
}