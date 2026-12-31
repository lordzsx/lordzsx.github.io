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

// Title language chosen in Settings > Appearance ('main' | 'english' | 'native').
// Read the saved preference directly so this pure helper stays usable in
// node:test without pulling React/DOM modules into the test process.
let _titleLang = null;
function titleLang() {
  if (_titleLang === null) {
    _titleLang = 'main';
    try {
      const keys = Object.keys(localStorage).filter((key) => key === 'zord_pref_appearance' || key.includes('zord_pref_appearance') || key === 'zord_appearance');
      for (const key of keys) {
        const saved = JSON.parse(localStorage.getItem(key) || '{}');
        if (saved?.titleLang) { _titleLang = saved.titleLang; break; }
      }
    } catch { /* fall back to main */ }
  }
  return _titleLang;
}
if (typeof window !== 'undefined') {
  window.addEventListener('zord_appearance', () => { _titleLang = null; });
  window.addEventListener('zord_pref_changed', () => { _titleLang = null; });
}

/**
 * A small, verified override table for Chinese/Korean works whose most-famous
 * English name differs from the one MAL/AniList stores as `title_english`.
 * AniList's English title for "Magic Emperor" is still "The Devil Butler";
 * MangaDex and every reader community call it "Magic Emperor". Keeping the
 * popular name first and the official one as an alternate is what Comix does.
 * Keys are normalised (lowercase, punctuation-free).
 */
const POPULAR_TITLE_OVERRIDES = {
  'the devil butler': 'Magic Emperor',
  'devil butler': 'Magic Emperor',
  'mo huang da guanjia': 'Magic Emperor',
  'magic emperor': 'Magic Emperor',
  'housekeeper is the magic emperor': 'Magic Emperor',
  'demon king steward': 'Magic Emperor',
  'demonic emperor': 'Magic Emperor',
  'the great wizard returns after 4000 years': 'The Great Mage Returns After 4000 Years',
  'return of the blossoming blade': 'Return of the Mount Hua Sect',
};

// The same names are cleaned on every card of every page, so each is done once.
const cleaned = new Map();
const normalizeTitleKey = (s = '') => {
  const text = String(s);
  let key = cleaned.get(text);
  if (key === undefined) {
    if (cleaned.size > 6000) cleaned.clear();
    key = cleanTitle(text);
    cleaned.set(text, key);
  }
  return key;
};

const cleanTitle = (text) => text
  .toLowerCase()
  .normalize('NFKD')
  .replace(/[\u0300-\u036f]/g, '')
  .replace(/[^\p{L}\p{N}\s]/gu, ' ')
  .replace(/\s+/g, ' ')
  .trim();

function isAsianComic(item = {}) {
  const kind = String(item.type || item.format || '').toLowerCase();
  const country = String(item.countryOfOrigin || item._country || item.country || '').toUpperCase();
  const language = String(item.originalLanguage || item.originLanguage || '').toLowerCase();
  return kind === 'manhwa' || kind === 'manhua'
    || /مانهوا|مانهوا|مانجا كورية|مانجا صينية|كورية|صينية/.test(kind)
    || ['KR', 'CN', 'TW', 'HK'].includes(country)
    || ['ko', 'zh', 'zh-hk'].includes(language);
}

/** Latin-script title (English/Romaji), never a CJK/Hangul native title. */
const isLatinTitle = (s = '') => /[A-Za-z]/.test(s) && !/[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/.test(s);

/** Popular English name for a known Chinese/Korean work, or ''. */
export function popularTitleOverride(item = {}) {
  for (const t of collectSearchTitles(item)) {
    const hit = POPULAR_TITLE_OVERRIDES[normalizeTitleKey(t)];
    if (hit) return hit;
  }
  return '';
}

export function getDisplayTitle(item = {}, opts = {}) {
  return getTitleInfo(item, opts).primary;
}

/**
 * The primary name plus the best "second name" for the detail-page header
 * (the alternate/English/native name readers also know the work by).
 */
export function getTitleInfo(item = {}, opts = {}) {
  item = item || {};
  const all = collectSearchTitles(item);
  const extra = [opts.mangaDexTitle, item.popularTitle].filter(Boolean);
  for (const t of extra) if (!all.some(x => normalizeTitleKey(x) === normalizeTitleKey(t))) all.unshift(t);

  let primary = '';
  if (isAsianComic(item)) {
    // English name first (never the Chinese/Korean native title), and the
    // most-famous English name when we have verified data for it.
    const asianCandidates = [
      popularTitleOverride(item),
      opts.mangaDexTitle,
      item.popularTitle,
      item.title_english,
      item.title_romaji,
      item.title,
    ].map(v => String(v || '').trim()).filter(Boolean);
    primary = asianCandidates.find(isLatinTitle)
      || all.find(isLatinTitle)
      || asianCandidates[0]
      || '';
  } else {
    const pref = titleLang();
    if (pref === 'native') primary = (item.title_japanese || '').trim();
    if (pref === 'english') primary = (item.title_english || '').trim();
    if (!primary) primary = (item.title || '').trim();
    if (!primary) primary = (item.title_english || '').trim();
    if (!primary) primary = (item.title_romaji || '').trim() || (item.title_japanese || '').trim();
  }
  if (!primary) primary = all[0] || '';

  const key = normalizeTitleKey(primary);
  const secondary = all.find(t => normalizeTitleKey(t) !== key) || '';
  const ordered = [primary, ...all.filter(t => normalizeTitleKey(t) !== key)].filter(Boolean);
  return { primary, secondary, all: ordered.length ? ordered : [primary].filter(Boolean) };
}

/** The second name shown under the main title (empty when there is none). */
export function getSecondaryTitle(item = {}, opts = {}) {
  return getTitleInfo(item, opts).secondary;
}

/** Every known name, primary first, deduped case/punctuation-insensitively. */
export function getAllTitles(item = {}, opts = {}) {
  return getTitleInfo(item, opts).all;
}

// All known names for a work — used for search matching.
export function collectSearchTitles(item = {}) {
  const alt = Array.isArray(item.altTitles)
    ? item.altTitles.flatMap(t => (t && typeof t === 'object') ? Object.values(t) : [t])
    : [];
  const titles = [
    item.popularTitle,
    item.title_english,
    item.title,
    item.title_japanese,
    item.title_romaji,
    ...(Array.isArray(item.title_synonyms) ? item.title_synonyms : []),
    // Local library items may store a comma-separated synonyms string
    ...(item.synonyms ? String(item.synonyms).split(',').map(s => s.trim()) : []),
    ...alt,
  ];
  // Make the curated popular name searchable even when the source forgot to
  // list it among the synonyms.
  const override = titles.map(t => POPULAR_TITLE_OVERRIDES[normalizeTitleKey(t)]).find(Boolean);
  if (override) titles.unshift(override);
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