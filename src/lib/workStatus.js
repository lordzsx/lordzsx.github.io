const DAY_MS = 24 * 60 * 60 * 1000;

/** A publishing work with no release for this long is shown as on hiatus. */
export const HIATUS_AFTER_DAYS = 120;

const normalize = (value) => String(value || '')
  .trim()
  .toLowerCase()
  .replace(/[\s-]+/g, '_');

/**
 * Newest real release timestamp in a MangaDex chapter list. Scheduled future
 * chapters are ignored: they are not evidence that the work is still active.
 */
export function latestReleaseTimestamp(chapters, now = Date.now()) {
  let latest = 0;
  for (const chapter of chapters || []) {
    const raw = chapter?.publishAt || chapter?.readableAt || chapter?.releasedAt;
    const time = Date.parse(raw);
    if (Number.isFinite(time) && time <= now && time > latest) latest = time;
  }
  return latest || null;
}

/**
 * One status for every work page, from the best available source:
 * Jikan (MAL), AniList, and MangaDex's own status for manga.
 *
 * Explicit hiatus always wins. For a manga still marked as publishing, a
 * long gap since the newest readable chapter is treated as a hiatus too, so
 * a stalled serial does not keep looking active forever.
 */
export function resolveWorkStatus({
  type,
  item,
  bundle,
  mangaDexStatus,
  lastReleaseAt,
  now = Date.now(),
  hiatusAfterDays = HIATUS_AFTER_DAYS,
} = {}) {
  const jikan = normalize(item?.status);
  const aniList = normalize(bundle?.status);
  const mangaDex = normalize(mangaDexStatus);
  const isManga = type === 'manga';

  if (jikan === 'on_hiatus' || jikan === 'hiatus' || aniList === 'hiatus' || mangaDex === 'hiatus') {
    return { code: 'ON_HIATUS', kind: 'hiatus', inferred: false, labelKey: 'animeDetail.status.hiatus' };
  }

  if (jikan === 'discontinued' || aniList === 'cancelled' || mangaDex === 'cancelled') {
    return { code: 'CANCELLED', kind: 'cancelled', inferred: false, labelKey: 'animeDetail.status.discontinued' };
  }

  if (jikan === 'not_yet_aired' || jikan === 'not_yet_published' || jikan === 'not_yet_released' || aniList === 'not_yet_released' || mangaDex === 'not_yet_published') {
    return { code: 'UPCOMING', kind: 'upcoming', inferred: false, labelKey: 'animeDetail.status.upcoming' };
  }

  if (jikan === 'finished' || jikan === 'finished_airing' || aniList === 'finished' || mangaDex === 'completed') {
    return { code: 'FINISHED', kind: 'finished', inferred: false, labelKey: 'animeDetail.status.finished' };
  }

  const active = jikan === 'currently_airing' || jikan === 'publishing'
    || aniList === 'releasing' || mangaDex === 'ongoing';

  if (!active) return null;

  if (isManga && Number(lastReleaseAt) > 0) {
    const days = Math.floor((now - Number(lastReleaseAt)) / DAY_MS);
    if (days >= hiatusAfterDays) {
      return { code: 'ON_HIATUS', kind: 'hiatus', inferred: true, days, labelKey: 'animeDetail.status.hiatus' };
    }
  }

  return { code: 'ONGOING', kind: 'ongoing', inferred: false, labelKey: 'animeDetail.status.ongoing' };
}
