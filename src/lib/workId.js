/**
 * Canonical work id, independent of whether a work has a MyAnimeList page.
 * Search, routing and the detail-page resolver all key off this instead of
 * a raw mal_id, so a work AniList/MangaDex know about but MAL never listed
 * (e.g. "Magic Emperor") can still be found and shown a detail page.
 *
 *   mal:<id>   -- has a MAL id (every work already in production)
 *   al:<id>    -- AniList-only (no MAL cross-reference)
 *   md:<uuid>  -- MangaDex-only (surfaced by the Latest chapter feed)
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

export function mangaDexWorkId(mangaDexId) {
  return `md:${mangaDexId}`;
}

/** { source: 'mal'|'al'|'md', id: string } -- a bare numeric id is treated as a legacy MAL id. */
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
  if (malId) return String(malId).includes(':') ? String(malId) : malWorkId(malId);
  const aniListId = item.aniListId ?? item.al_id;
  if (aniListId) return aniListWorkId(aniListId);
  const mangaDexId = item.mangaDexId ?? item.mdId ?? item.md_id;
  if (mangaDexId) return mangaDexWorkId(mangaDexId);
  return null;
}

/**
 * The one correct `/discover/...` path for a library item, given its stored
 * `malId` field -- which, for a non-MAL work added to the library, holds an
 * `al:<id>` workId (see storage.js) rather than a numeric MAL id. Every call
 * site that used to build `/discover/${section}/${malId}` by hand must use
 * this instead: that pattern silently produces a broken link
 * (`/discover/anime/al:123`, not a route the app defines) for a non-MAL item.
 */
export function detailPathFor(section, malId) {
  const { source, id } = parseWorkId(malId);
  if (source === 'al') return `/discover/${section}/al/${id}`;
  if (source === 'md') return `/discover/${section}/md/${id}`;
  return `/discover/${section}/${id}`;
}

/** A film's own page. It reads MyAnimeList numbers only; other films open the general work page. */
export function moviePathFor(malId) {
  const { source, id } = parseWorkId(malId);
  return source === 'mal' ? `/movies/${id}` : detailPathFor('anime', malId);
}
