/** The choices each facet offers, in one place so every page says the same. */
import { typeKey } from './filterMatch.js';

export const SEASONS = ['winter', 'spring', 'summer', 'fall'].map((value) => ({ value, labelKey: `filter.season.${value}` }));
/** The season on air at a date, moved by whole seasons: { year, season }. */
export function seasonAt(shift = 0, now = new Date()) {
  const index = now.getFullYear() * 4 + Math.floor(now.getMonth() / 3) + shift;
  return { year: String(Math.floor(index / 4)), season: SEASONS[index % 4].value };
}
/** Last, current and next season, for one-tap choices. */
export const nearSeasons = (now) => [['previous', -1], ['current', 0], ['next', 1]].map(([key, shift]) => ({ key, ...seasonAt(shift, now) }));
export const RATINGS = [
  { value: 'g', labelKey: 'filter.rating.g' }, { value: 'pg', labelKey: 'filter.rating.pg' },
  { value: 'pg13', label: '13+' }, { value: 'r17', label: '17+' },
];
export const SCORES = ['5', '6', '7', '8', '9'].map((value) => ({ value, label: `${value}+` }));
const LENGTH_KEYS = ['short', 'medium', 'long', 'epic'];
export const lengthOptions = (kind) => LENGTH_KEYS.map((value) => ({ value, labelKey: `filter.length.${kind}.${value}` }));

// Work types are catalogue terms and stay English in both languages.
const TYPE_LABELS = {
  tv: 'TV', movie: 'Movie', ova: 'OVA', ona: 'ONA', special: 'Special', music: 'Music',
  manga: 'Manga', manhwa: 'Manhwa', manhua: 'Manhua', oneshot: 'One-shot', doujinshi: 'Doujinshi', oel: 'OEL',
};
const types = (keys) => keys.map((value) => ({ value, label: TYPE_LABELS[value] || value }));
export const typeOptions = (kind, { movies = true } = {}) => types(kind === 'manga'
  ? ['manga', 'manhwa', 'manhua', 'oneshot']
  : ['tv', ...(movies ? ['movie'] : []), 'ova', 'ona', 'special']);

/** Only the kinds present in these works, in the usual order. */
export function presentTypes(works) {
  const present = new Set(works.map((work) => typeKey(work.type)).filter(Boolean));
  return types(Object.keys(TYPE_LABELS).filter((key) => present.has(key)));
}

export const statusOptions = (kind, { all = true } = {}) => [
  { value: 'airing', labelKey: 'filter.status.airing' },
  { value: 'complete', labelKey: 'filter.status.complete' },
  { value: 'upcoming', labelKey: 'filter.status.upcoming' },
  ...(all || kind === 'manga' ? [
    { value: 'hiatus', labelKey: 'filter.status.hiatus' },
    { value: 'cancelled', labelKey: 'filter.status.cancelled' },
  ] : []),
];

export const CATALOG_SORTS = [
  { value: 'popularity', labelKey: 'filter.sort.popularity' },
  { value: 'trending', labelKey: 'filter.sort.trending' },
  { value: 'rating', labelKey: 'filter.sort.rating' },
  { value: 'favorites', labelKey: 'filter.sort.favorites' },
  { value: 'added_desc', labelKey: 'filter.sort.added_desc' },
  { value: 'added_asc', labelKey: 'filter.sort.added_asc' },
  { value: 'az', labelKey: 'filter.sort.az' }, { value: 'za', labelKey: 'filter.sort.za' },
];
/** A name search starts from the closest names. */
export const SEARCH_SORTS = [{ value: 'relevance', labelKey: 'filter.sort.relevance' }, ...CATALOG_SORTS];
