/**
 * titleSystem.js — Unified title-display + multi-name search for My Zord.
 *
 * Every work has ONE display title (the official / most-famous name) and MANY
 * searchable names (all known aliases). Search matches across all of them,
 * case/punctuation/space-insensitively, but results always show the single
 * display title — regardless of which alias the user typed.
 *
 * Display-title priority (no fame database is available, so we lean on the data
 * source's curated fields):
 *   1. Official English title (title_english) — covers Korean manhwa & Chinese
 *      manhua (which must show English) and the common Japanese case where the
 *      English title is the most-famous worldwide.
 *   2. Primary title (title) — the source's curated primary name (Romaji when
 *      that is the official/most-famous Japanese name).
 *   3. Native title (title_japanese) as a last resort.
 */

// Title language chosen in Settings > Appearance ('main' | 'english' | 'native')
let _titleLang = null;
function titleLang() {
  if (_titleLang === null) {
    try { _titleLang = JSON.parse(localStorage.getItem('zord_appearance') || '{}').titleLang || 'main'; } catch { _titleLang = 'main'; }
  }
  return _titleLang;
}
if (typeof window !== 'undefined') window.addEventListener('zord_appearance', () => { _titleLang = null; });

export function getDisplayTitle(item = {}) {
  item = item || {};
  // Non-Japanese comics (manhwa / manhua) always show their English name
  const kind = String(item.type || '').toLowerCase();
  const country = String(item.countryOfOrigin || item._country || '').toUpperCase();
  if (kind === 'manhwa' || kind === 'manhua' || ['KR', 'CN', 'TW'].includes(country)) {
    const en = (item.title_english || '').trim();
    if (en) return en;
  }
  const pref = titleLang();
  if (pref === 'english') { const en = (item.title_english || '').trim(); if (en) return en; }
  // MAL's `title` is the curated primary name — the official / most-famous one.
  // For Japanese works this is Romaji or English (whichever MAL ranks primary);
  // for Korean manhwa / Chinese manhua it is already the English name.
  // Fallback to the official English title, then the native Japanese name.
  const main = (item.title || '').trim();
  if (main) return main;
  const en = (item.title_english || '').trim();
  if (en) return en;
  return (item.title_romaji || '').trim() || (item.title_japanese || '').trim() || '';
}

// All known names for a work — used for search matching.
export function collectSearchTitles(item = {}) {
  const titles = [
    item.title,
    item.title_english,
    item.title_japanese,
    item.title_romaji,
    ...(Array.isArray(item.title_synonyms) ? item.title_synonyms : []),
    // Local library items may store a comma-separated synonyms string
    ...(item.synonyms ? String(item.synonyms).split(',').map(s => s.trim()) : []),
    ...(Array.isArray(item.altTitles) ? item.altTitles : []),
  ];
  return Array.from(new Set(titles.map(t => (t || '').trim()).filter(Boolean)));
}

export function normalizeForSearch(str = '') {
  return String(str)
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')          // strip combining diacritics
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')          // drop punctuation/symbols
    .replace(/\s+/g, ' ')
    .trim();
}

// True if `query` matches any known name of `item` — case/punct/space
// insensitive, partial. Works for both Jikan API items and local library items.
export function titleMatches(query, item) {
  const q = normalizeForSearch(query);
  if (!q) return false;
  // Also compare with spaces removed, so "onepiece" matches "One Piece".
  const qCompact = q.replace(/\s+/g, '');
  return collectSearchTitles(item).some(t => {
    const n = normalizeForSearch(t);
    if (n.includes(q)) return true;
    return qCompact.length > 0 && n.replace(/\s+/g, '').includes(qCompact);
  });
}