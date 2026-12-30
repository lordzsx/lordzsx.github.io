/**
 * Turns one filter value into requests a catalogue can answer exactly.
 * Pure: no network here, so every rule below can be tested on its own.
 *
 * AniList can express every facet except the age rating, and MyAnimeList
 * (through Jikan) knows the age rating but not AniList's detailed tags, so the
 * filter itself decides which one is asked.
 */
import { genreById, isExtraTag, MIN_TAG_RANK } from './genres.js';
import { LENGTHS, normalizeFilter } from './filterSpec.js';

/** Kinds shown when no kind is chosen. Films have their own page. */
export const DISCOVER_KINDS = ['tv', 'ova', 'ona', 'special'];
const MANGA_KINDS = ['manga', 'manhwa', 'manhua', 'oneshot'];

/** Page size asked from each catalogue. */
export const PAGE = { anilist: 36, jikan: 25 };

const hasRange = (f) => !!f.yearTo && f.yearTo !== f.year;
const genresOf = (list) => list.map(genreById).filter(Boolean);

/** Which catalogues can answer this filter without guessing. */
export function providersFor(type, value) {
  const f = normalizeFilter(value);
  const picked = [...genresOf(f.genres), ...genresOf(f.exclude)];
  const malOnly = !!f.rating || picked.some((g) => !g.al);
  const aniOnly = picked.some((g) => isExtraTag(g.id))
    || (type === 'anime' && ['hiatus', 'cancelled'].includes(f.status))
    || f.sort === 'trending';
  return { anilist: !malOnly, jikan: !aniOnly, conflict: malOnly && aniOnly };
}

/** Genres that cannot be combined with what is already chosen (and why). */
export function genreLock(value) {
  const f = normalizeFilter(value);
  const picked = [...genresOf(f.genres), ...genresOf(f.exclude)];
  if (f.rating) return { extra: true, mal: false, reason: 'rating' };
  if (picked.some((g) => !g.al)) return { extra: true, mal: false, reason: 'mal' };
  if (picked.some((g) => isExtraTag(g.id))) return { extra: false, mal: true, reason: 'extra' };
  return { extra: false, mal: false, reason: '' };
}

// ── AniList ─────────────────────────────────────────────────────────────────
const AL_SORT = {
  popularity: 'POPULARITY_DESC', rating: 'SCORE_DESC', favorites: 'FAVOURITES_DESC', trending: 'TRENDING_DESC',
  added_desc: 'START_DATE_DESC', added_asc: 'START_DATE', az: 'TITLE_ROMAJI', za: 'TITLE_ROMAJI_DESC',
};
const AL_STATUS = { airing: 'RELEASING', complete: 'FINISHED', upcoming: 'NOT_YET_RELEASED', hiatus: 'HIATUS', cancelled: 'CANCELLED' };
const AL_FORMATS = {
  tv: ['TV', 'TV_SHORT'], movie: ['MOVIE'], ova: ['OVA'], ona: ['ONA'], special: ['SPECIAL'],
};
const AL_MANGA = {
  manga: [['MANGA', 'JP']], manhwa: [['MANGA', 'KR']], manhua: [['MANGA', 'CN'], ['MANGA', 'TW']], oneshot: [['ONE_SHOT', '']],
};
const quoted = (value) => JSON.stringify(String(value).replace(/[\\"\n]/g, ' ').trim());
const day = (date) => date.getFullYear() * 10000 + (date.getMonth() + 1) * 100 + date.getDate();

const MAX_STREAMS = 6;

/**
 * AniList `media(...)` arguments, one string per list that has to be merged:
 * it takes one country per list, and "any of these tags" is one list per tag.
 */
export function aniListArgs(type, value, { q = '', kinds = [], now = new Date() } = {}) {
  const f = normalizeFilter(value);
  const manga = type === 'manga';
  const args = [`type: ${manga ? 'MANGA' : 'ANIME'}`, 'isAdult: false'];
  if (q) args.push(`search: ${quoted(q)}`);

  const genres = []; const tags = []; const anyOf = [];
  for (const { al } of genresOf(f.genres)) {
    if (al?.g) genres.push(al.g);
    else if (al?.t.length === 1) tags.push(al.t[0]);
    else if (al) anyOf.push(al.t);
  }
  const noGenres = []; const noTags = [];
  for (const { al } of genresOf(f.exclude)) {
    if (al?.g) noGenres.push(al.g);
    else if (al) noTags.push(...al.t);
  }
  if (genres.length) args.push(`genre_in: ${JSON.stringify(genres)}`);
  if (noGenres.length) args.push(`genre_not_in: ${JSON.stringify(noGenres)}`);
  if (noTags.length) args.push(`tag_not_in: ${JSON.stringify(noTags)}`);
  if (tags.length || anyOf.length || noTags.length) args.push(`minimumTagRank: ${MIN_TAG_RANK}`);

  if (f.status) args.push(`status: ${AL_STATUS[f.status]}`);
  if (f.minScore) args.push(`averageScore_greater: ${Number(f.minScore) * 10 - 1}`);
  if (f.length) {
    const [min, max] = LENGTHS[manga ? 'manga' : 'anime'][f.length];
    const field = manga ? 'chapters' : 'episodes';
    args.push(`${field}_greater: ${min - 1}`);
    if (max) args.push(`${field}_lesser: ${max + 1}`);
  }

  let after = 0; let before = 0;
  if (f.season && !manga) args.push(`season: ${f.season.toUpperCase()}`);
  if (f.year && f.season && !manga && !hasRange(f)) args.push(`seasonYear: ${f.year}`);
  else if (f.year) {
    // A winter season may begin in the last weeks of the year before.
    after = Number(f.year) * 10000 - (f.season ? 9000 : 1);
    before = Number(f.yearTo || f.year) * 10000 + 9999;
  }
  // "Newest" means released: dates announced for next year are not new works.
  if (f.sort === 'added_desc' && f.status !== 'upcoming' && !(Number(f.yearTo || f.year) > now.getFullYear())) {
    before = before ? Math.min(before, day(now) + 1) : day(now) + 1;
  }
  if (['added_desc', 'added_asc'].includes(f.sort) && !after) after = 10000000; // known dates only
  if (after) args.push(`startDate_greater: ${after}`);
  if (before) args.push(`startDate_lesser: ${before}`);

  const sort = AL_SORT[f.sort] || (q ? 'SEARCH_MATCH' : 'POPULARITY_DESC');
  args.push(sort === 'POPULARITY_DESC' ? `sort: [${sort}]` : `sort: [${sort}, POPULARITY_DESC]`);

  // One list per country, for manga kinds.
  let lists = [args];
  const chosen = f.types.length ? f.types : kinds;
  if (manga) {
    const wanted = chosen.length && chosen.length < MANGA_KINDS.length ? chosen.flatMap((k) => AL_MANGA[k] || []) : [];
    lists = wanted.length
      ? wanted.map(([format, country]) => [...args, `format: ${format}`, ...(country ? [`countryOfOrigin: "${country}"`] : [])])
      : [[...args, 'format_not: NOVEL']];
  } else {
    const formats = chosen.flatMap((k) => AL_FORMATS[k] || []);
    if (formats.length) args.push(`format_in: [${formats.join(', ')}]`);
  }

  // One list per tag of the first "any of" genre; further ones are checked on
  // the results, as is everything when that would take too many lists.
  const split = anyOf.find((list) => list.length * lists.length <= MAX_STREAMS);
  if (split) lists = lists.flatMap((base) => split.map((tag) => [...base, `tag_in: ${JSON.stringify([...tags, tag])}`]));
  else if (tags.length) lists = lists.map((base) => [...base, `tag_in: ${JSON.stringify(tags)}`]);

  return lists.map((list) => list.join(', '));
}

// ── Jikan ───────────────────────────────────────────────────────────────────
// Jikan's own "popularity" is a rank, so descending would start from the least
// popular work; the number of members is the same order the right way round.
const JIKAN_SORT = {
  popularity: ['members', 'desc'], rating: ['score', 'desc'], favorites: ['favorites', 'desc'],
  added_desc: ['start_date', 'desc'], added_asc: ['start_date', 'asc'], az: ['title', 'asc'], za: ['title', 'desc'],
};
const JIKAN_TYPES = {
  tv: ['tv'], movie: ['movie'], ova: ['ova'], ona: ['ona'], special: ['special', 'tv_special'],
  manga: ['manga'], manhwa: ['manhwa'], manhua: ['manhua'], oneshot: ['oneshot'],
};
const JIKAN_STATUS = {
  anime: { airing: 'airing', complete: 'complete', upcoming: 'upcoming' },
  manga: { airing: 'publishing', complete: 'complete', upcoming: 'upcoming', hiatus: 'hiatus', cancelled: 'discontinued' },
};

/**
 * Jikan list requests, one per kind that has to be merged. `chronological`
 * tells the page that a year can only be read in date order.
 */
export function jikanPlan(type, value, { q = '', blocked = [] } = {}) {
  const f = normalizeFilter(value);
  const native = f.types.flatMap((k) => JIKAN_TYPES[k] || []);

  if (type === 'anime' && f.year && f.season && !hasRange(f) && !q) {
    const params = new URLSearchParams({ limit: String(PAGE.jikan) });
    if (native.length === 1 && ['tv', 'movie', 'ova', 'ona', 'special'].includes(native[0])) params.set('filter', native[0]);
    return { paths: [`/seasons/${f.year}/${f.season}?${params}`], chronological: false, dated: false, unsorted: true };
  }

  const params = new URLSearchParams({ limit: String(PAGE.jikan) });
  if (q) params.set('q', q);
  if (f.status) params.set('status', JIKAN_STATUS[type][f.status] || f.status);
  if (f.rating && type === 'anime') params.set('rating', f.rating);
  if (f.minScore) params.set('min_score', f.minScore);
  if (f.genres.length) params.set('genres', f.genres.join(','));
  const exclude = [...new Set([...blocked, ...f.exclude])];
  if (exclude.length) params.set('genres_exclude', exclude.join(','));

  // Jikan only takes "from this date on", so a year is read from its first
  // day forward and stops at its last.
  const chronological = !!f.year;
  let [order, direction] = JIKAN_SORT[f.sort] || (q ? [] : JIKAN_SORT.popularity);
  if (chronological) {
    params.set('start_date', `${Number(f.year) - (f.season === 'winter' ? 1 : 0)}-${f.season === 'winter' ? '12' : '01'}-01`);
    [order, direction] = JIKAN_SORT.added_asc;
  }
  if (order) { params.set('order_by', order); params.set('sort', direction); }

  const paths = native.length && native.length <= 3
    ? native.map((kind) => { const p = new URLSearchParams(params); p.set('type', kind); return `/${type}?${p}`; })
    : [`/${type}?${params}`];
  return { paths, chronological: chronological && f.sort !== 'added_asc', dated: chronological, unsorted: false };
}

// ── Merging lists ───────────────────────────────────────────────────────────
const dateOf = (it) => Date.parse(it.aired?.from || it.published?.from || '') || 0;
const nameOf = (it) => String(it.title_romaji || it.title || '').toLowerCase();

/** Order of two works under a sort key; 0 keeps the lists' own order. */
export function compareBy(sort) {
  if (sort === 'rating') return (a, b) => (b.score || 0) - (a.score || 0);
  if (sort === 'favorites') return (a, b) => (b.favorites || 0) - (a.favorites || 0);
  if (sort === 'trending') return (a, b) => (b.trending || 0) - (a.trending || 0);
  if (sort === 'added_desc') return (a, b) => dateOf(b) - dateOf(a);
  if (sort === 'added_asc') return (a, b) => (dateOf(a) || Infinity) - (dateOf(b) || Infinity);
  if (sort === 'az') return (a, b) => nameOf(a).localeCompare(nameOf(b));
  if (sort === 'za') return (a, b) => nameOf(b).localeCompare(nameOf(a));
  return (a, b) => (b.members || 0) - (a.members || 0);
}
