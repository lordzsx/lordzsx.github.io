/**
 * Serializable Discover state. Keeping filters in the URL makes a result set
 * shareable and lets Back/refresh restore exactly what the user saw.
 */
export const DISCOVER_DEFAULTS = {
  type: 'anime',
  q: '',
  sort: 'popularity',
  status: '',
  format: '',
  year: '',
  season: '',
  rating: '',
  minScore: '',
  genres: [],
  exclude: [],
};

const list = (value) => String(value || '')
  .split(',')
  .map((v) => Number(v))
  .filter((n) => Number.isInteger(n) && n > 0);

export function discoverStateToParams(state = {}) {
  const params = new URLSearchParams();
  const s = { ...DISCOVER_DEFAULTS, ...state };
  if (s.type && s.type !== DISCOVER_DEFAULTS.type) params.set('type', s.type);
  if (s.q) params.set('q', s.q);
  if (s.sort && s.sort !== DISCOVER_DEFAULTS.sort) params.set('sort', s.sort);
  for (const key of ['status', 'format', 'year', 'season', 'rating', 'minScore']) {
    if (s[key]) params.set(key, s[key]);
  }
  if (s.genres?.length) params.set('genres', s.genres.join(','));
  if (s.exclude?.length) params.set('exclude', s.exclude.join(','));
  return params;
}

export function discoverStateFromParams(search = '') {
  const params = new URLSearchParams(search);
  let type = params.get('type') || DISCOVER_DEFAULTS.type;
  let format = params.get('format') || '';
  // Links from before novels had their own tab.
  if (type === 'manga' && /^(light)?novel$/.test(format)) {
    type = 'novel';
    if (format === 'lightnovel') format = '';
  }
  return {
    type,
    q: params.get('q') || '',
    sort: params.get('sort') || DISCOVER_DEFAULTS.sort,
    status: params.get('status') || '',
    format,
    year: params.get('year') || '',
    season: params.get('season') || '',
    rating: params.get('rating') || '',
    minScore: params.get('minScore') || '',
    genres: list(params.get('genres')),
    exclude: list(params.get('exclude')),
  };
}
