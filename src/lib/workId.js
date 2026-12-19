/**
 * Canonical work id, independent of whether a work has a MyAnimeList page.
 * Search, routing and the detail-page resolver all key off this instead of
 * a raw mal_id, so a work AniList/MangaDex know about but MAL never listed
 * (e.g. "Magic Emperor") can still be found and shown a detail page.
 *
 *   mal:<id>   -- has a MAL id (every work already in production)
 *   al:<id>    -- AniList-only (no MAL cross-reference)
 *
 * Existing storage, routes and every malId-keyed feature (library,
 * notifications, franchise grouping) are untouched: their workId is simply
 * derived from the malId they already have.
 */

export function malWorkId(malId) {
  return `mal:${malId}`;
}

export function aniListWorkId(aniListId) {
  return `al:${aniListId}`;
}

/** { source: 'mal'|'al', id: string } -- a bare numeric id is treated as a legacy MAL id. */
export function parseWorkId(workId) {
  const s = String(workId ?? '');
  const i = s.indexOf(':');
  if (i < 0) return { source: 'mal', id: s };
  return { source: s.slice(0, i), id: s.slice(i + 1) };
}

export function isMalWorkId(workId) {
  return parseWorkId(workId).source === 'mal';
}

/** Derive the right workId for a catalog item (Jikan/AniList search result shape). */
export function workIdFor(item) {
  if (!item) return null;
  const malId = item.mal_id ?? item.malId;
  if (malId) return malWorkId(malId);
  const aniListId = item.aniListId ?? item.al_id;
  if (aniListId) return aniListWorkId(aniListId);
  return null;
}
