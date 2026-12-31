// When an unreleased library work has come out. No DOM and no network here, so
// it can be tested.
import { isNotStarted } from './smartStatus.js';
import { isMovieItem } from './movieMeta.js';

/** The moment the source announces for the first episode or the release, or null. */
export function premiereAt(media) {
  const at = Number(media?.nextAiringEpisode?.airingAt) * 1000;
  if (at) return at;
  const day = media?.startDate;
  // "Sometime in 2027" is not a date to act on.
  return day?.year && day.month && day.day ? new Date(day.year, day.month - 1, day.day).getTime() : null;
}

/**
 * True once a work is out. The source can take hours to change its own status,
 * so its first episode's hour, its release day or a chapter already out count too.
 * @param {number} [chapter] newest chapter the server found for a manga
 */
export function hasPremiered(media, now = Date.now(), chapter = 0) {
  if (!media?.status || media.status === 'CANCELLED') return false;
  if (!isNotStarted({ status: media.status })) return true;
  if (chapter > 0 || Number(media.nextAiringEpisode?.episode) > 1) return true;
  const at = premiereAt(media);
  return at !== null && at <= now;
}

/** The release state to save for a work the source still calls unreleased. */
export function premieredStatus(item) {
  const film = isMovieItem(item) || /^في?لم$/.test(String(item?.type || '').trim());
  return film ? 'Finished Airing' : 'Currently Airing';
}

const SAVED_STATUS = {
  RELEASING: 'Currently Airing',
  FINISHED: 'Finished Airing',
  NOT_YET_RELEASED: 'Not yet aired',
  CANCELLED: 'Cancelled',
  HIATUS: 'On hiatus',
};

/** The release state to save for a library work, from the source's answer. */
export function savedStatusFor(item, media, now = Date.now(), chapter = 0) {
  if (media?.status === 'NOT_YET_RELEASED' && hasPremiered(media, now, chapter)) return premieredStatus(item);
  return SAVED_STATUS[media?.status] || item.airingStatus;
}

/**
 * The works one refresh asks about: every work still waiting for its release,
 * then those that have waited longest, so a large library is covered in turns.
 */
export function refreshOrder(rows, now, staleMs, limit) {
  const last = ({ item }) => Date.parse(item.lastUpdated || '') || 0;
  const waiting = rows.filter(({ item }) => isNotStarted(item));
  const rest = rows.filter(({ item }) => !isNotStarted(item) && now - last({ item }) >= staleMs)
    .sort((a, b) => last(a) - last(b));
  return [...waiting, ...rest.slice(0, limit)];
}
