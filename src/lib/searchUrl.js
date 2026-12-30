/**
 * Discover's address is its whole state: what is searched, in which section
 * and under which filter. A link, a refresh or Back gives the same list.
 */
import { EMPTY_FILTER, filterFromParams, filterToParams } from './filterSpec.js';
import { genreById, genreFits } from './genres.js';

export const DISCOVER_DEFAULTS = { type: 'anime', q: '', filter: EMPTY_FILTER };

/** `sort` is left empty for the usual order: closest names, or most popular. */
export function discoverStateToParams({ type = 'anime', q = '', filter = EMPTY_FILTER } = {}) {
  const params = new URLSearchParams();
  if (type === 'manga') params.set('type', 'manga');
  if (q) params.set('q', q);
  const usual = q ? 'relevance' : 'popularity';
  return filterToParams({ ...filter, sort: filter.sort === usual ? '' : filter.sort }, { into: params });
}

export function discoverStateFromParams(search = '') {
  const params = new URLSearchParams(search);
  const type = params.get('type') === 'manga' ? 'manga' : 'anime';
  const q = params.get('q') || '';
  const filter = filterFromParams(search);
  if (filter.sort === 'newest') filter.sort = 'added_desc'; // older links
  if (filter.sort === (q ? 'relevance' : 'popularity') || (!q && filter.sort === 'relevance')) filter.sort = '';
  return { type, q, filter: forSection(filter, type) };
}

const KINDS = { anime: ['tv', 'movie', 'ova', 'ona', 'special'], manga: ['manga', 'manhwa', 'manhua', 'oneshot'] };

/** Drops what the section does not have: kinds and tags of the other one, seasons and age ratings of manga. */
export function forSection(filter, type) {
  const manga = type === 'manga';
  const fits = (id) => genreFits(genreById(id), type);
  return {
    ...filter,
    types: filter.types.filter((kind) => KINDS[type].includes(kind)),
    season: manga ? '' : filter.season,
    rating: manga ? '' : filter.rating,
    genres: filter.genres.filter(fits),
    exclude: filter.exclude.filter(fits),
  };
}
