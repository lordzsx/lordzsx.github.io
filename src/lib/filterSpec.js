/**
 * The one description of a filter, shared by every page: what a value looks
 * like, how old saved values are read, and how it travels in a link.
 */
import { genreById } from './genres.js';

export const EMPTY_FILTER = {
  sort: '', types: [], status: '', year: '', yearTo: '', season: '', rating: '', minScore: '', length: '', fresh: '',
  genres: [], exclude: [], hideMine: false,
};

export const SEASON_KEYS = ['winter', 'spring', 'summer', 'fall'];
export const STATUS_KEYS = ['airing', 'complete', 'upcoming', 'hiatus', 'cancelled'];
/** How recent an episode or chapter is; only the Latest page offers it. */
export const FRESH_KEYS = ['today', 'week'];
export const RATING_KEYS = ['g', 'pg', 'pg13', 'r17'];

/** Inclusive episode (anime) and chapter (manga) bounds; no upper bound is null. */
export const LENGTHS = {
  anime: { short: [1, 13], medium: [14, 26], long: [27, 60], epic: [61, null] },
  manga: { short: [1, 50], medium: [51, 150], long: [151, 300], epic: [301, null] },
};

const year = (value) => (/^(19|20)\d{2}$/.test(String(value || '')) ? String(value) : '');
const ids = (value) => [...new Set((Array.isArray(value) ? value : []).map(Number).filter((id) => genreById(id)))];
const pick = (value, allowed) => (allowed.includes(value) ? value : '');

/** Any stored or linked value, made safe: unknown keys go, old names are renamed. */
export function normalizeFilter(value, defaultSort = '') {
  const v = value && typeof value === 'object' ? value : {};
  let from = year(v.year);
  let to = year(v.yearTo);
  if (!from && to) { from = to; to = ''; }
  if (from && to && Number(to) < Number(from)) [from, to] = [to, from];
  const genres = ids(v.genres);
  return {
    ...EMPTY_FILTER,
    sort: typeof v.sort === 'string' && v.sort ? v.sort : defaultSort,
    types: (Array.isArray(v.types) ? v.types : []).filter((x) => typeof x === 'string' && x && !/novel/i.test(x)),
    status: pick(v.status === 'publishing' ? 'airing' : v.status, STATUS_KEYS),
    year: from,
    yearTo: to === from ? '' : to,
    season: pick(v.season, SEASON_KEYS),
    rating: pick(v.rating, RATING_KEYS),
    minScore: /^[1-9]$/.test(String(v.minScore || '')) ? String(v.minScore) : '',
    length: pick(v.length, Object.keys(LENGTHS.anime)),
    fresh: pick(v.fresh, FRESH_KEYS),
    genres,
    exclude: ids(v.exclude).filter((id) => !genres.includes(id)),
    hideMine: v.hideMine === true,
  };
}

/** How many choices are on. A year range is one choice. */
export function activeCount(value, defaultSort = '') {
  const v = normalizeFilter(value, defaultSort);
  return (v.sort && v.sort !== defaultSort ? 1 : 0) + v.types.length + v.genres.length + v.exclude.length
    + ['status', 'year', 'season', 'rating', 'minScore', 'length', 'fresh'].filter((key) => v[key]).length + (v.hideMine ? 1 : 0);
}

/** Same as activeCount but without the sort, which never removes a work. */
export const narrows = (value) => activeCount({ ...value, sort: '' }) > 0;

const PLAIN = ['status', 'year', 'yearTo', 'season', 'rating', 'minScore', 'length'];

export function filterToParams(value, { defaultSort = '', into = new URLSearchParams() } = {}) {
  const v = normalizeFilter(value, defaultSort);
  if (v.sort && v.sort !== defaultSort) into.set('sort', v.sort);
  if (v.types.length) into.set('format', v.types.join(','));
  for (const key of PLAIN) if (v[key]) into.set(key, v[key]);
  if (v.genres.length) into.set('genres', v.genres.join(','));
  if (v.exclude.length) into.set('exclude', v.exclude.join(','));
  if (v.hideMine) into.set('mine', 'hide');
  return into;
}

export function filterFromParams(search = '', { defaultSort = '' } = {}) {
  const params = new URLSearchParams(search);
  const list = (key) => String(params.get(key) || '').split(',').filter(Boolean);
  const value = { sort: params.get('sort') || defaultSort, types: list('format') };
  for (const key of PLAIN) value[key] = params.get(key) || '';
  value.genres = [...list('genres'), ...list('genreId')].map(Number);
  value.exclude = list('exclude').map(Number);
  value.hideMine = params.get('mine') === 'hide';
  return normalizeFilter(value, defaultSort);
}
