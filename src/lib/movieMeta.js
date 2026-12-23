/** Shared film helpers: one runtime format and one status vocabulary. */

export function isMovieItem(item) {
  if (!item) return false;
  const values = [item.type, item.format, item.mediaType, item.kind]
    .filter(Boolean)
    .map((value) => String(value).trim().toLowerCase());
  return values.some((value) => value === 'movie' || value === 'film' || value === 'movies');
}

export function movieRuntime(value, lang = 'ar') {
  if (value === null || value === undefined || value === '') return '';
  const raw = String(value).replace(/\s*per ep.*$/i, '').trim();
  if (!raw) return '';
  let total = 0;
  const hours = raw.match(/(\d+)\s*(?:h|hr|hrs|hour|hours)/i);
  const mins = raw.match(/(\d+)\s*(?:m|min|mins|minute|minutes)/i);
  if (hours || mins) total = (hours ? Number(hours[1]) * 60 : 0) + (mins ? Number(mins[1]) : 0);
  else if (/^\d+(?:\.\d+)?$/.test(raw)) total = Math.round(Number(raw));
  if (!total) return raw;
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (!h) return lang === 'ar' ? `${m} د` : `${m} min`;
  if (!m) return lang === 'ar' ? `${h} س` : `${h}h`;
  return lang === 'ar' ? `${h} س ${m} د` : `${h}h ${m}m`;
}

export function movieStatusKey(status) {
  const value = String(status || '').trim().toLowerCase().replace(/[\s-]+/g, '_');
  if (!value) return null;
  if (value === 'finished' || value === 'finished_airing' || value === 'completed' || value === 'complete') return 'animeDetail.status.finished';
  if (value === 'currently_airing' || value === 'airing' || value === 'releasing' || value === 'ongoing') return 'animeDetail.status.ongoing';
  if (value === 'not_yet_aired' || value === 'not_yet_released' || value === 'upcoming') return 'animeDetail.status.upcoming';
  if (value === 'on_hiatus' || value === 'hiatus') return 'animeDetail.status.hiatus';
  if (value === 'discontinued' || value === 'cancelled') return 'animeDetail.status.discontinued';
  return null;
}
