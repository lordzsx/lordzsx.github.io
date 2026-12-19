/**
 * searchCatalog.js — ONE shared catalog search, used by GlobalSearch and
 * Discover instead of each page querying Jikan/AniList with its own
 * slightly-different merge logic.
 *
 * Two problems this fixes by construction:
 *  - "search sometimes falsely shows no results": every caller queried both
 *    Jikan and AniList but only checked for an outright fetch failure, not
 *    for an empty-but-valid response colliding with debounce/race timing.
 *    Here AniList is queried unconditionally (same resilience jikan.js
 *    already has on its own, but AniList is the one source confirmed
 *    reachable even during a full Jikan outage) and the whole call only
 *    throws when BOTH sources genuinely failed to respond.
 *  - works AniList knows about but MAL never listed (e.g. "Magic Emperor")
 *    were silently dropped by every search path, because every one of them
 *    discarded any AniList result with no mal_id. Every result here carries
 *    a `workId` (see workId.js): mal:<id> for a MAL-linked work (unchanged
 *    behavior for the ~100% of the catalog that already works), or al:<id>
 *    for an AniList-only work -- surfaced instead of dropped.
 */

import { jikanGet } from './jikan';
import { searchAllNamesIncludingNonMal } from './anilistWork';
import { expandSearchTerm } from './searchAliases';
import { workIdFor } from './workId';

const JIKAN_LIMIT = 25;   // Jikan's max per page
const ANILIST_LIMIT = 50; // AniList can return up to 50 per page

/**
 * @param {string} query
 * @param {'anime'|'manga'} type
 * @param {{ limit?: number, extraJikanQuery?: string }} [opts]
 *   extraJikanQuery: raw query-string suffix appended to the Jikan request
 *   only (e.g. "&genres_exclude=12,49&sfw=true") -- AniList's own adult
 *   gating is handled separately inside searchAllNamesIncludingNonMal.
 * @returns {Promise<Array>} catalog items (Jikan-shaped), each with a workId
 */
export async function searchCatalog(query, type, { limit = JIKAN_LIMIT, extraJikanQuery = '' } = {}) {
  const raw = String(query || '').trim();
  if (!raw) return [];
  const q = expandSearchTerm(raw) || raw;
  const safe = (p) => p.then(v => v, () => null);

  const [jikanJson, aniList] = await Promise.all([
    safe(jikanGet(`/${type}?q=${encodeURIComponent(q)}&limit=${JIKAN_LIMIT}${extraJikanQuery}`)),
    safe(searchAllNamesIncludingNonMal(q, type, ANILIST_LIMIT)),
  ]);
  if (jikanJson === null && aniList === null) throw new Error('searchCatalog: both sources unreachable');

  const jikanItems = jikanJson?.data || [];
  const merged = new Map();
  // AniList first: it matches every official name (English/Romaji/native/
  // synonyms) and is the only source that can return a non-MAL work.
  for (const it of [...(aniList || []), ...jikanItems]) {
    const workId = it.workId || workIdFor(it);
    if (!workId || merged.has(workId)) continue;
    merged.set(workId, { ...it, workId });
  }
  return [...merged.values()].slice(0, limit);
}

/**
 * Search both anime and manga in parallel -- the common GlobalSearch/Discover
 * case. Only throws (a true "offline" state) when BOTH sides fail; if just
 * one side's sources are unreachable, the other side's real results still
 * come back instead of being lost.
 */
export async function searchCatalogBoth(query, opts = {}) {
  const [animeR, mangaR] = await Promise.allSettled([
    searchCatalog(query, 'anime', opts),
    searchCatalog(query, 'manga', opts),
  ]);
  if (animeR.status === 'rejected' && mangaR.status === 'rejected') {
    throw new Error('searchCatalogBoth: both anime and manga search unreachable');
  }
  return {
    anime: animeR.status === 'fulfilled' ? animeR.value : [],
    manga: mangaR.status === 'fulfilled' ? mangaR.value : [],
  };
}
