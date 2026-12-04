/**
 * Global Content Filter
 * Blocks: Hentai, explicit NSFW (+18/Rx), Boys Love (primary), Girls Love (primary)
 * Allowed: Ecchi, Harem, and all non-explicitly-adult genres
 * Whitelist: kh.m.ezzi2023@gmail.com (bypass all restrictions)
 */

const WHITELIST_EMAIL = 'kh.m.ezzi2023@gmail.com';

// Blocked genre IDs — ONLY primary explicit/adult classifications
// Ecchi (9) and Harem (35) are intentionally NOT in this list
const BLOCKED_GENRE_IDS = new Set([
  12,  // Hentai
  49,  // Erotica
  28,  // Yaoi / Boys Love
  26,  // Yuri / Girls Love
]);

// Only block these keywords when they are primary descriptors
// Removed: ecchi, harem, music — these are allowed
const BLOCKED_KEYWORDS = [
  'hentai', 'erotica', 'xxx', 'porn', 'nude', 'explicit',
  'r18', 'r-18', '+18', '18+',
];

// Blocked rating strings from Jikan (only hard adult ratings)
const BLOCKED_RATINGS = new Set([
  'Rx - Hentai',
  'Rx',
]);

let _currentUserEmail = null;

export function setCurrentUserEmail(email) {
  _currentUserEmail = email;
}

export function isWhitelisted() {
  return _currentUserEmail === WHITELIST_EMAIL;
}

/**
 * Returns true if the item should be BLOCKED (filtered out)
 * Only blocks if the prohibited category is the PRIMARY classification
 */
export function isBlocked(item) {
  if (isWhitelisted()) return false;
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
  if (isWhitelisted()) return items;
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