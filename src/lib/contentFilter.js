/**
 * Global Content Filter
 * Blocks: Hentai, explicit NSFW (+18/Rx), Boys Love (primary), Girls Love (primary)
 * Allowed: Ecchi, Harem, and all non-explicitly-adult genres
 * Whitelist: kh.m.ezzi2023@gmail.com (bypass all restrictions)
 */

import { ALWAYS_BLOCKED_GENRE_IDS, WHITELIST_VISIBLE_GENRE_IDS, BLOCKED_GENRE_IDS as GENRE_LIST, BLOCKED_KEYWORDS, BLOCKED_RATINGS as RATING_LIST, WHITELIST_EMAIL } from './contentRules';

const BLOCKED_GENRE_IDS = new Set(GENRE_LIST);
const BLOCKED_RATINGS = new Set(RATING_LIST);

let _currentUserEmail = null;

export function setCurrentUserEmail(email) {
  _currentUserEmail = email;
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
  return isWhitelisted() ? all.filter(id => !WHITELIST_VISIBLE_GENRE_IDS.includes(id)) : all;
}

export function isBlocked(item) {
  if (isWhitelisted()) {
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
  if (isWhitelisted()) return data;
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
function isBlockedStorageItem(item) {
  if (isWhitelisted()) return false;
  const combined = ((item.title || '') + ' ' + (item.genre || '')).toLowerCase();
  return BLOCKED_KEYWORDS.some(kw => combined.includes(kw));
}

/**
 * Check blocked genres from genre name string
 */
export function hasBlockedGenre(genreString = '') {
  if (isWhitelisted()) return false;
  const lower = genreString.toLowerCase();
  return BLOCKED_KEYWORDS.some(kw => lower.includes(kw));
}