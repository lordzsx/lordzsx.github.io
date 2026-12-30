/**
 * Global content filter, the same for every account, with no way to turn it off.
 * Blocks: hentai, erotica and anything rated +18/Rx, Boys Love, Girls Love.
 * Allowed: ecchi, harem, R+ and everything else.
 */

import { ALWAYS_BLOCKED_GENRE_IDS, BLOCKED_GENRE_IDS as GENRE_LIST, BLOCKED_KEYWORDS, BLOCKED_WHOLE_WORDS, BLOCKED_RATINGS as RATING_LIST } from './contentRules.js';

const BLOCKED_GENRE_IDS = new Set(GENRE_LIST);
const BLOCKED_RATINGS = new Set(RATING_LIST);

/** Genre ids to exclude from API requests. */
export function blockedGenreIds() {
  return [...new Set([...GENRE_LIST, ...ALWAYS_BLOCKED_GENRE_IDS])];
}

const ALWAYS_BLOCKED_GENRE_NAMES = new Set([
  'boys love', 'girls love', "boys' love", "girls' love", 'shounen ai', 'shoujo ai',
]);

// Exact genre/tag names that mean +18. They must not be substrings: AniList
// tags such as «Primarily Adult Cast» are normal anime, not adult content.
const ADULT_GENRE_NAMES = new Set(['adult', 'mature', 'smut', 'nsfw', 'hentai', 'erotica']);

function normalizeText(value) {
  return String(value ?? '')
    .toLowerCase()
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/\s+/g, ' ')
    .trim();
}

function textOf(value) {
  if (value == null) return '';
  if (typeof value === 'string' || typeof value === 'number') return String(value);
  if (Array.isArray(value)) return value.map(textOf).join(' ');
  if (typeof value === 'object') {
    return [value.name, value.title, value.genre, value.label, value.mal_id, value.id]
      .map(textOf).join(' ');
  }
  return '';
}

// Normalised once: every card on every page runs this check.
const KEYWORDS = BLOCKED_KEYWORDS.map(normalizeText);
const WHOLE_WORDS = BLOCKED_WHOLE_WORDS.map((word) => new RegExp(`(?:^|[^a-z0-9])${word}(?:$|[^a-z0-9])`));

/** True when text contains a blocked adult/NSFW term. */
export function hasBlockedText(value) {
  const text = normalizeText(textOf(value));
  if (!text) return false;
  return KEYWORDS.some((kw) => text.includes(kw)) || WHOLE_WORDS.some((re) => re.test(text));
}

function hasBlockedRating(value) {
  const rating = normalizeText(value);
  if (!rating) return false;
  if (RATING_LIST.some((r) => rating === normalizeText(r))) return true;
  return /(?:^|\b)(rx|hentai|erotica|erotic|pornographic|porn|explicit)(?:\b|$)/.test(rating);
}

function genreId(value) {
  if (value == null) return null;
  if (typeof value === 'number') return value;
  if (typeof value === 'string') return /^\d+$/.test(value) ? Number(value) : null;
  const raw = value.mal_id ?? value.id;
  return raw == null || raw === '' ? null : Number(raw);
}

function genreName(value) {
  if (value == null) return '';
  if (typeof value === 'string') return normalizeText(value);
  return normalizeText(value.name || value.title || value.label || '');
}

function isAlwaysBlockedGenre(value) {
  const id = genreId(value);
  if (id != null && ALWAYS_BLOCKED_GENRE_IDS.includes(id)) return true;
  return ALWAYS_BLOCKED_GENRE_NAMES.has(genreName(value));
}

function isBlockedGenreValue(value) {
  if (value == null) return false;
  const id = genreId(value);
  if (id != null && BLOCKED_GENRE_IDS.has(id)) return true;
  if (isAlwaysBlockedGenre(value)) return true;
  if (ADULT_GENRE_NAMES.has(genreName(value))) return true;
  return hasBlockedText(value);
}

/**
 * True for +18 works. Used to tag library rows and remember their ids, so they
 * stay hidden even when the saved row has no genre metadata.
 */
export function isAdultWork(item) {
  if (!item) return false;
  if (item.isAdult === true || item.adult === true || item.nsfw === true) return true;

  const rating = item.rating ?? item.contentRating ?? item.content_rating ?? item.attributes?.contentRating;
  if (hasBlockedRating(rating)) return true;

  const genres = itemGenres(item);
  if (genres.some((value) => {
    const id = genreId(value);
    return id === 12 || id === 49 || ADULT_GENRE_NAMES.has(genreName(value));
  })) return true;
  if ((item.tags || []).some((value) => ADULT_GENRE_NAMES.has(genreName(value)))) return true;

  return hasBlockedText([
    ...genres,
    item.genre,
    item.tags,
    item.title, item.title_english, item.title_romaji, item.title_japanese,
  ]);
}

/** Adult or always-blocked (BL/GL) — works whose ids are remembered. */
export function isRestrictedWork(item) {
  if (!item) return false;
  if (isAdultWork(item)) return true;
  return itemGenres(item).some(isAlwaysBlockedGenre)
    || (item.tags || []).some(isAlwaysBlockedGenre);
}

const TEXT_BOOK = /\bnovel\b|lightnovel|رواية/i;

/**
 * Text books are not part of the app, in either mode. The catalogues list them
 * beside manga, so they are recognised by their format and dropped here.
 * News articles have no format and are not affected.
 */
export function isTextBook(item) {
  if (!item) return false;
  if ([item.type, item.format, item.media_type, item.mediaType, item.kind, item.unit]
    .some((value) => typeof value === 'string' && TEXT_BOOK.test(value.replace(/_/g, ' ')))) return true;
  // Rows saved from a file by version 2.35.0.
  return /^bk:/.test(String(item.malId ?? item.workId ?? ''));
}

/** The original an anime was made from, or nothing when that is a text book. */
export function sourceName(source) {
  return source && TEXT_BOOK.test(source) && !/visual/i.test(source) ? null : source;
}

function itemGenres(item) {
  const list = [
    ...(item?.genres || []),
    ...(item?.explicit_genres || []),
    ...(item?.themes || []),
    ...(item?.demographics || []),
  ];
  // Library rows store genres as one comma-separated string. Splitting it here
  // makes BL/GL and adult genre names detectable on saved rows too, not just
  // on fresh API results.
  const raw = item?.genre;
  if (typeof raw === 'string') list.push(...raw.split(',').map((s) => s.trim()).filter(Boolean));
  else if (raw) list.push(raw);
  return list;
}

const BLOCKED_IDS_KEY = 'zord_blocked_ids';
let _blockedIds = null;

function readBlockedIds() {
  if (_blockedIds) return _blockedIds;
  try {
    const parsed = JSON.parse(localStorage.getItem(BLOCKED_IDS_KEY) || 'null');
    _blockedIds = {
      anime: Array.isArray(parsed?.anime) ? parsed.anime.map(String) : [],
      manga: Array.isArray(parsed?.manga) ? parsed.manga.map(String) : [],
    };
  } catch {
    _blockedIds = { anime: [], manga: [] };
  }
  return _blockedIds;
}

const MANGA_TYPES = new Set([
  'manga', 'manhwa', 'manhua', 'one-shot', 'one shot', 'oneshot', 'doujinshi', 'oel',
  'مانجا', 'مانهوا', 'مانها', 'ون شوت',
]);
const ANIME_TYPES = new Set([
  'tv', 'movie', 'ova', 'ona', 'special', 'tv special', 'tv short', 'music', 'pv', 'cm', 'anime',
  'تلفاز', 'مسلسل', 'مسلسل قصير', 'فلم', 'فيلم', 'أوفا', 'أونا', 'خاصة',
]);

// MAL numbers anime and manga separately, so id 100 is two different works.
// Knowing the section keeps a blocked manga from hiding an innocent anime.
function sectionOf(item) {
  const section = String(item?.section || '').toLowerCase();
  if (section === 'manga' || section === 'manhwa' || section === 'manhua') return 'manga';
  if (section === 'anime') return 'anime';
  const type = String(item?.type || '').toLowerCase().replace(/_/g, ' ').trim();
  if (MANGA_TYPES.has(type) || isTextBook(item)) return 'manga';
  if (ANIME_TYPES.has(type)) return 'anime';
  if (item?.published || item?.chapters != null || item?.volumes != null) return 'manga';
  if (item?.aired || item?.episodes != null) return 'anime';
  return null;
}

function itemId(item) {
  return String(item?.mal_id ?? item?.malId ?? item?.originalId ?? item?.id ?? '').replace(/^mal_/, '');
}

// Remember the identity of a restricted work so title-only rows (favorites,
// notifications, continue entries) stay hidden even when they carry no genre.
function rememberBlockedId(item) {
  const id = itemId(item);
  if (!id) return;
  const section = sectionOf(item);
  const ids = readBlockedIds();
  let changed = false;
  for (const bucket of section ? [section] : ['anime', 'manga']) {
    if (!ids[bucket].includes(id)) { ids[bucket].push(id); changed = true; }
  }
  if (!changed) return;
  try { localStorage.setItem(BLOCKED_IDS_KEY, JSON.stringify(ids)); } catch { /* ignore */ }
}

export function markRestrictedId(item) {
  rememberBlockedId(item);
}

// Ordinary works an older, looser keyword rule had blocked and remembered.
const WRONGLY_REMEMBERED = /xxxholic/i;

function forgetBlockedId(id) {
  const ids = readBlockedIds();
  if (!ids.anime.includes(id) && !ids.manga.includes(id)) return;
  ids.anime = ids.anime.filter((value) => value !== id);
  ids.manga = ids.manga.filter((value) => value !== id);
  try { localStorage.setItem(BLOCKED_IDS_KEY, JSON.stringify(ids)); } catch { /* ignore */ }
}

function isBlockedId(item) {
  const id = itemId(item);
  if (!id) return false;
  if (WRONGLY_REMEMBERED.test(`${item.title || ''} ${item.title_english || ''}`)) {
    forgetBlockedId(id);
    return false;
  }
  const ids = readBlockedIds();
  const section = sectionOf(item);
  if (section) return ids[section].includes(id);
  return ids.anime.includes(id) || ids.manga.includes(id);
}

// Titles the owner removed from the app altogether.
const REMOVED_TITLES = /taming\s+(a|the)\s+female\s+delinquent/i;
const isRemovedTitle = (item) => [item.title, item.title_english, item.name].some((name) => REMOVED_TITLES.test(String(name || '')));

function isBlockedInternal(item) {
  if (!item || isTextBook(item) || isRemovedTitle(item)) return true;

  const genres = itemGenres(item);

  if (item.isAdult === true || item.adult === true || item.nsfw === true) return true;
  if (isBlockedId(item)) return true;

  const rating = item.rating ?? item.contentRating ?? item.content_rating ?? item.attributes?.contentRating;
  if (hasBlockedRating(rating)) return true;

  if (genres.some(isBlockedGenreValue)) return true;
  if ((item.tags || []).some(isBlockedGenreValue)) return true;

  const titles = [
    item.title, item.title_english, item.title_romaji, item.title_japanese,
    ...(Array.isArray(item.title_synonyms) ? item.title_synonyms : []),
  ];
  if (hasBlockedText(titles)) return true;

  // Music entries are irrelevant to an anime/manga library.
  if (item.type === 'Music') return true;

  return false;
}

/** Same item with its section attached, for checks that depend on the id. */
export function withSection(item, section) {
  return item && section && !item.section ? { ...item, section } : item;
}

export function isBlocked(item) {
  const blocked = isBlockedInternal(item);
  if (blocked || isRestrictedWork(item)) rememberBlockedId(item);
  return blocked;
}

/**
 * Filter an array of Jikan/AniList/MangaDex items.
 */
export function filterItems(items = []) {
  return items.filter(item => !isBlocked(item));
}

/**
 * Clean blocked items from local storage data object.
 */
export function cleanStorageData(data) {
  const clean = { ...data };
  for (const section of ['anime', 'manga', 'favorites', 'characters']) {
    if (clean[section]) {
      clean[section] = clean[section].filter(item => !isBlockedStorageItem(item));
    }
  }
  return clean;
}

/**
 * Check a stored library item (our own schema).
 * Library rows keep genres as one comma-separated string, so names and Arabic
 * labels must be checked as well as MAL genre ids.
 */
function isBlockedStorageItemInternal(item) {
  if (!item || isTextBook(item) || isRemovedTitle(item)) return true;
  if (item.isAdult === true || item.adult === true || item.nsfw === true) return true;
  if (isBlockedId(item)) return true;

  const rating = item.rating ?? item.contentRating ?? item.content_rating ?? item.attributes?.contentRating;
  if (hasBlockedRating(rating)) return true;
  if (itemGenres(item).some(isBlockedGenreValue)) return true;
  if ((item.tags || []).some(isBlockedGenreValue)) return true;

  return hasBlockedText([
    item.title, item.title_english, item.genre, item.genres,
    item.tags, item.rating, item.contentRating, item.content_rating,
  ]);
}

export function isBlockedStorageItem(item) {
  const blocked = isBlockedStorageItemInternal(item);
  if (blocked) rememberBlockedId(item);
  return blocked;
}

/** Notifications and activity rows can carry a title or a message. */
export function isBlockedNotification(notification) {
  if (!notification) return true;
  return isBlockedStorageItem({
    title: notification.title,
    type: notification.type,
    section: notification.section,
    genre: [notification.message, notification.genre].filter(Boolean).join(' '),
    isAdult: notification.isAdult,
  });
}

/** Check blocked genres from a genre name string. */
export function hasBlockedGenre(genreString = '') {
  return hasBlockedText(genreString);
}
