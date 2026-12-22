import { mangaKind } from './workKind.js';

/**
 * The number a work card should show at its bottom: the latest known
 * chapter/episode, falling back to the total count when a source only gives
 * us that. Returns null for items with no usable count.
 */
export function cardRelease(item, section = 'anime') {
  if (!item) return null;
  const isManga = section === 'manga' || !!mangaKind(item);
  // A film has no episode/chapter count; showing "1 episode" on every movie
  // card is misleading (and the dedicated movie card shows runtime instead).
  if (!isManga && (item.type === 'Movie' || item.type === 'MOVIE' || item.format === 'MOVIE')) return null;
  const latest = isManga
    ? (item.latestChapter ?? item.lastChapter)
    : (item.latestEpisode ?? item.lastEpisode);
  const total = isManga
    ? (item.chapters ?? item.totalChapters)
    : (item.episodes ?? item.totalEpisodes);
  const number = latest ?? total;
  if (number == null || number === '') return null;
  if (latest == null && !(Number(total) > 0)) return null;
  return { kind: isManga ? 'manga' : 'anime', number, isTotal: latest == null };
}
