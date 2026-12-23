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
import { searchKitsuPage } from './kitsu';
import { expandSearchTerm, bestTitleScore } from './searchAliases';
import { workIdFor, isMalWorkId } from './workId';
import { collectSearchTitles, normalizeForSearch } from './titleSystem';

const JIKAN_LIMIT = 25;   // Jikan's max per page
const ANILIST_LIMIT = 50; // AniList can return up to 50 per page
const RESULT_TTL_MS = 5 * 60 * 1000;
// Reopening the search sheet or switching Anime/Manga tabs must not spend the
// provider rate limit on the same query again.
const resultCache = new Map();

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
  const cacheKey = `${type}|${limit}|${extraJikanQuery}|${raw.toLowerCase()}`;
  const cached = resultCache.get(cacheKey);
  if (cached && Date.now() - cached.ts < RESULT_TTL_MS) return cached.items;
  const q = expandSearchTerm(raw) || raw;
  // A stalled provider must not hold the whole search sheet open: the other
  // two sources usually already have the answer.
  const safe = (p, ms = 4000) => new Promise((resolve) => {
    const timer = setTimeout(() => resolve(null), ms);
    p.then(
      (v) => { clearTimeout(timer); resolve(v); },
      () => { clearTimeout(timer); resolve(null); },
    );
  });

  const [jikanJson, aniList, kitsu] = await Promise.all([
    safe(jikanGet(`/${type}?q=${encodeURIComponent(q)}&limit=${JIKAN_LIMIT}${extraJikanQuery}`)),
    safe(searchAllNamesIncludingNonMal(q, type, ANILIST_LIMIT)),
    safe(searchKitsuPage(q, type, 1, 20)),
  ]);
  if (jikanJson === null && aniList === null && kitsu === null) throw new Error('searchCatalog: all sources unreachable');

  const jikanItems = jikanJson?.data || [];
  const merged = new Map();
  const titleOwner = new Map(); // normalized title -> workId, only for mixed MAL/non-MAL dedupe
  // AniList first: it matches every official name (English/Romaji/native/
  // synonyms) and is the only source that can return a non-MAL work.
  for (const it of [...(aniList || []), ...(kitsu?.items || []), ...jikanItems]) {
    const workId = it.workId || workIdFor(it);
    if (!workId || merged.has(workId)) continue;
    const titles = collectSearchTitles(it).map(normalizeForSearch).filter(Boolean);
    // The same work can arrive twice when MAL lists a literal translation and
    // AniList/MangaDex use the popular English name (Magic Emperor / The Devil
    // Butler). Merge those only when exactly one side is non-MAL, so different
    // seasons that share a base title are never collapsed.
    const owner = titles.map((t) => titleOwner.get(t)).find(Boolean);
    if (owner && isMalWorkId(owner) !== isMalWorkId(workId)) {
      const prev = merged.get(owner);
      const keep = isMalWorkId(workId) ? workId : owner;
      const drop = keep === workId ? owner : workId;
      const keepItem = keep === workId ? it : prev;
      const dropItem = keep === workId ? prev : it;
      merged.delete(drop);
      merged.set(keep, {
        ...dropItem,
        ...keepItem,
        workId: keep,
        title_synonyms: [...new Set([...(dropItem?.title_synonyms || []), ...(keepItem?.title_synonyms || [])])],
      });
      for (const t of titles) titleOwner.set(t, keep);
      continue;
    }
    merged.set(workId, { ...it, workId });
    for (const t of titles) if (!titleOwner.has(t)) titleOwner.set(t, workId);
  }
  const out = refineSearchResults(raw, [...merged.values()]).slice(0, limit);
  if (out.length) {
    if (resultCache.size >= 80) resultCache.delete(resultCache.keys().next().value);
    resultCache.set(cacheKey, { ts: Date.now(), items: out });
  }
  return out;
}

/**
 * Drop fuzzy provider noise when the query has at least one real title match.
 * AniList's SEARCH_MATCH returns "Magic Emperor" plus two unrelated works
 * about a "Thunder Emperor" at a magic academy; Jikan does the same. When a
 * result actually matches the query (or its canonical alias), keep only the
 * matching ones. Broad queries with no strong match keep every result.
 */
export function refineSearchResults(query, items = []) {
  const raw = String(query || '').trim();
  if (!raw) return items;
  const q = expandSearchTerm(raw) || raw;
  const scored = items.map((item) => {
    const titles = collectSearchTitles(item);
    return { item, score: Math.max(bestTitleScore(raw, titles), bestTitleScore(q, titles)) };
  });
  // 74 means the query appears as a contiguous phrase in a title. The looser
  // 60 score only means every word appears somewhere, which is exactly how
  // unrelated "magic academy / thunder emperor" works slipped through.
  if (!scored.some((s) => s.score >= 74)) return items;
  return scored.filter((s) => s.score >= 74).map((s) => s.item);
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
  let anime = animeR.status === 'fulfilled' ? animeR.value : [];
  let manga = mangaR.status === 'fulfilled' ? mangaR.value : [];
  // One provider being rate-limited for a single type is common (AniList
  // answers the manga query but throttles the anime one in the same burst).
  // If exactly one side came back empty, give that side one clean retry.
  if (!anime.length && manga.length) {
    anime = await searchCatalog(query, 'anime', opts).catch(() => []);
  } else if (!manga.length && anime.length) {
    manga = await searchCatalog(query, 'manga', opts).catch(() => []);
  }
  return { anime, manga };
}

/**
 * One card per work, even when Jikan, AniList and Kitsu each return it under a
 * different id/title. Merges aliases instead of showing duplicate cards.
 */
export function dedupeSearchItems(items = []) {
  const byKey = new Map();
  const byTitle = new Map();
  for (const item of items) {
    if (!item) continue;
    const workId = item.workId || workIdFor(item);
    const titles = collectSearchTitles(item).map(normalizeForSearch).filter(Boolean);
    const typeYear = `${item.type || ''}|${item.year || item.startDate?.year || ''}`;
    const titleKeys = titles.map((title) => `${typeYear}|${title}`);
    const key = workId || titleKeys[0];
    const existingKey = byKey.has(key) ? key : titleKeys.map((k) => byTitle.get(k)).find(Boolean);
    if (!existingKey) {
      byKey.set(key, { ...item, workId: workId || item.workId });
      for (const k of titleKeys) byTitle.set(k, key);
      continue;
    }
    const prev = byKey.get(existingKey);
    const merged = { ...prev, ...item, workId: prev.workId || item.workId };
    merged.title_synonyms = [...new Set([
      ...(prev.title_synonyms || []),
      ...(item.title_synonyms || []),
    ])];
    byKey.set(existingKey, merged);
    for (const k of titleKeys) byTitle.set(k, existingKey);
  }
  return [...byKey.values()];
}
