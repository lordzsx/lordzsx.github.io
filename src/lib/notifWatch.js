import { getSection, isNotifEnabled } from './storage';
import { WATCHING_STATUSES } from './workState';
import { detailPathFor } from './workId';

const MAX_WATCHED = 300;
const ENDED = /finished|completed|cancelled|discontinued|not yet/i;

/** Manga being read now, still running as far as we know, with its bell on. */
export function followedManga() {
  return getSection('manga').filter((item) => item?.title && item.malId && WATCHING_STATUSES.includes(item.status)
    && !ENDED.test(item.airingStatus || '') && isNotifEnabled(`mal_${item.malId}`, 'manga'));
}

/** Anime being watched now with its bell on, as the server's episode check knows them. */
export function followedAnimeKeys(kind = 'follow', limit = MAX_WATCHED) {
  return getSection('anime').filter((item) => item?.malId && WATCHING_STATUSES.includes(item.status)
    && isNotifEnabled(`mal_${item.malId}`, 'anime')).slice(0, limit).map((item) => `anime:${kind}:${item.malId}`);
}

/** The works a phone should be woken up for. */
export function buildWatchList(limit = MAX_WATCHED) {
  return followedManga()
    .slice(0, limit)
    .map((item) => ({
      key: String(item.malId),
      cover: item.imageUrl || '',
      title: item.title,
      chapters: Number(item.chapters) || 0,
      url: detailPathFor('manga', item.malId),
    }));
}
