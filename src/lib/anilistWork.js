/**
 * anilistWork.js — everything My Zord needs about ONE work from AniList, in
 * one GraphQL call, cached on the device:
 *   - latest official cover (extraLarge) + banner
 *   - true chapter / episode counts (and next airing episode)
 *   - official episode titles + thumbnails (streamingEpisodes)
 *   - official trailer (YouTube)
 *   - score + status distribution (for the Statistics tab)
 *   - relations (for the whole-series / franchise view)
 * Plus: franchise walk (anime ⇄ manga ⇄ movies), batched latest covers for
 * cards, and title search across English / Romaji / native / synonyms.
 */

import { isBlocked } from './contentFilter';
import { malWorkId, aniListWorkId } from './workId';
import { orderFranchiseTimeline } from './timelineOrder';

const URL = 'https://graphql.anilist.co';
const TTL = 10 * 60 * 1000;          // 10 min — counts stay fresh for airing works
const mem = new Map();

const TIMEOUT_MS = 12000;
const TRIES = 3;

/** A failure worth another try: no answer, a busy answer, or a 5xx. */
class Retryable extends Error {
  constructor(message) { super(message); this.retryable = true; }
}

const PROXY_URL = (() => {
  // @ts-ignore: Vite provides it, and only under this exact spelling.
  const env = import.meta.env || {};
  return env.VITE_SUPABASE_URL ? `${env.VITE_SUPABASE_URL}/functions/v1/al-proxy` : '';
})();

/**
 * One request, straight to AniList or through our own `al-proxy` function.
 *
 * The proxy exists for networks where AniList itself is unreachable: a carrier
 * that drops the CORS preflight, a DNS block, a hot spot that filters game and
 * anime hosts. It forwards the same query, nothing else.
 */
async function requestOnce(query, variables, viaProxy, outerSignal) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  const relay = () => ctrl.abort();
  outerSignal?.addEventListener('abort', relay, { once: true });
  if (viaProxy && !PROXY_URL) throw new Retryable('no proxy configured');
  const target = viaProxy ? PROXY_URL : URL;
  const headers = { 'Content-Type': 'application/json', Accept: 'application/json' };
  if (viaProxy) {
    // @ts-ignore: Vite provides it, and only under this exact spelling.
    const env = import.meta.env || {};
    if (env.VITE_SUPABASE_ANON_KEY) {
      headers.apikey = env.VITE_SUPABASE_ANON_KEY;
      headers.Authorization = `Bearer ${env.VITE_SUPABASE_ANON_KEY}`;
    }
  }
  const init = {
    method: 'POST',
    signal: ctrl.signal,
    headers,
    body: JSON.stringify({ query, variables }),
  };
  try {
    const r = await fetch(target, init);
    if (r.status === 429 || r.status >= 500) throw new Retryable(`AniList ${r.status}`);
    if (!r.ok) throw new Error(`AniList ${r.status}`);
    const j = await r.json();
    if (j.errors && !j.data) throw new Retryable(j.errors[0]?.message || 'AniList');
    return j.data;
  } catch (error) {
    if (error instanceof Retryable) throw error;
    // No answer at all — timeout, blocked request, dropped connection.
    throw new Retryable(error?.name === 'AbortError' ? 'AniList timeout' : (error?.message || 'AniList unreachable'));
  } finally {
    clearTimeout(timer);
    outerSignal?.removeEventListener('abort', relay);
  }
}

async function gql(query, variables, signal) {
  let last;
  for (let attempt = 0; attempt < TRIES; attempt++) {
    for (const viaProxy of [false, true]) {
      try {
        return await requestOnce(query, variables, viaProxy, signal);
      } catch (error) {
        last = error;
        // A real answer — a missing work, a bad query — is not worth repeating.
        if (!error?.retryable) throw error;
      }
    }
    if (attempt < TRIES - 1) await new Promise((res) => setTimeout(res, 800 * (attempt + 1)));
  }
  throw last || new Error('AniList busy');
}

function readCache(key, allowStale = false) {
  const cached = mem.get(key);
  if (cached) {
    if (allowStale || Date.now() - cached.at < TTL) return cached;
    mem.delete(key);
  }
  try {
    const v = JSON.parse(localStorage.getItem(key) || 'null');
    if (v && (allowStale || Date.now() - v.at < TTL)) { mem.set(key, v); return v; }
  } catch { /* ignore */ }
  return null;
}
function writeCache(key, data) {
  const v = { at: Date.now(), data };
  mem.set(key, v);
  try { localStorage.setItem(key, JSON.stringify(v)); } catch { /* full: memory only */ }
}

const WORK_FIELDS = `
  id idMal type format status(version: 2) episodes chapters volumes countryOfOrigin isAdult
  title{ romaji english native } synonyms description(asHtml:false) genres
  startDate{ year month day } coverImage{ extraLarge large color } bannerImage
  averageScore meanScore popularity favourites
  nextAiringEpisode{ episode airingAt }
  trailer{ id site thumbnail }
  streamingEpisodes{ title thumbnail url site }
  stats{ scoreDistribution{ score amount } statusDistribution{ status amount } }
  relations{ edges{ relationType node{ id idMal type format status(version: 2) title{ romaji english } coverImage{ large } startDate{ year } episodes chapters isAdult } } }
`;
const WORK_Q = `query($id:Int,$type:MediaType){ Media(idMal:$id, type:$type){ ${WORK_FIELDS} } }`;
// Same bundle, keyed by AniList's own id instead of a MAL id -- for a work
// AniList has no MAL cross-reference for at all (see workId.js).
const WORK_Q_BY_AL_ID = `query($id:Int,$type:MediaType){ Media(id:$id, type:$type){ ${WORK_FIELDS} } }`;

/** One work's AniList bundle (cached 6 h). type: 'anime' | 'manga'. */
export async function getWorkBundle(type, malId, { fresh = false, allowStale = false } = {}) {
  const key = `zord_al_work_${type}_${malId}`;
  if (!fresh) {
    const c = readCache(key, allowStale);
    if (c) return c.data;
  }
  const d = await gql(WORK_Q, { id: Number(malId), type: type === 'manga' ? 'MANGA' : 'ANIME' });
  const m = d?.Media || null;
  if (m) writeCache(key, m);
  return m;
}

/**
 * Same as getWorkBundle(), but for a work with no MAL page at all -- keyed
 * by AniList's own id (the al:<id> side of workId.js). Used by the non-MAL
 * detail page (ExternalWorkDetail.jsx).
 */
const STAFF_Q = `query($id:Int,$type:MediaType){ Media(idMal:$id, type:$type){
  staff(sort:[RELEVANCE], perPage:12){ edges{ role node{ id name{ full } image{ large } siteUrl } } }
} }`;

/** Staff for a work, used as a fallback when Jikan's staff endpoint is busy. */
export async function getWorkStaff(type, malId) {
  const d = await gql(STAFF_Q, { id: Number(malId), type: type === 'manga' ? 'MANGA' : 'ANIME' });
  return (d?.Media?.staff?.edges || [])
    .filter((edge) => edge?.node?.name?.full)
    .map((edge) => ({
      person: {
        mal_id: edge.node.id,
        name: edge.node.name.full,
        images: { jpg: { image_url: edge.node.image?.large || '' } },
      },
      positions: edge.role ? [edge.role] : [],
    }));
}

export async function getWorkBundleByAniListId(type, aniListId, { fresh = false, allowStale = false } = {}) {
  const key = `zord_al_work_byid_${type}_${aniListId}`;
  if (!fresh) {
    const c = readCache(key, allowStale);
    if (c) return c.data;
  }
  const d = await gql(WORK_Q_BY_AL_ID, { id: Number(aniListId), type: type === 'manga' ? 'MANGA' : 'ANIME' });
  const m = d?.Media || null;
  if (m) writeCache(key, m);
  return m;
}

const CHARACTERS_Q = `query($id:Int,$type:MediaType){ Media(id:$id, type:$type){
  characters(sort:[ROLE,RELEVANCE], perPage:25){ edges{ role node{ id name{ full native } image{ large } siteUrl } } }
  staff(perPage:25){ edges{ role node{ id name{ full } image{ large } siteUrl } } }
} }`;

/**
 * Characters + staff for a work that only exists on AniList. Shaped like the
 * Jikan records CharactersTab already renders, so both page types share one
 * characters UI.
 */
export async function getAniListCharacters(type, aniListId, { fresh = false } = {}) {
  const key = `zord_al_chars_byid_${type}_${aniListId}`;
  if (!fresh) {
    const c = readCache(key);
    if (c) return c.data;
  }
  const d = await gql(CHARACTERS_Q, { id: Number(aniListId), type: type === 'manga' ? 'MANGA' : 'ANIME' });
  const media = d?.Media;
  if (!media) return { characters: [], staff: [] };
  const characters = (media.characters?.edges || []).map((e) => ({
    role: e.role === 'MAIN' ? 'Main' : 'Supporting',
    favorites: null,
    character: {
      mal_id: null,
      name: e.node?.name?.full || e.node?.name?.native || '',
      url: e.node?.siteUrl || null,
      images: { jpg: { image_url: e.node?.image?.large || '' } },
    },
    voice_actors: [],
  })).filter((c) => c.character.name);
  const staff = (media.staff?.edges || []).map((e) => ({
    id: e.node?.id || null,
    name: e.node?.name?.full || '',
    img: e.node?.image?.large || '',
    sub: e.role || '',
    url: e.node?.siteUrl || null,
  })).filter((s) => s.name);
  const data = { characters, staff };
  writeCache(key, data);
  return data;
}


const AIRING_Q = `query($id:Int,$page:Int){ Page(page:$page, perPage:50){ pageInfo{ total hasNextPage } airingSchedules(mediaId:$id, sort:TIME_DESC){ episode airingAt } } }`;

/**
 * Exact episode air dates from AniList's airing schedule, used when Jikan's
 * episode feed is down or rate-limited. Cached for one hour because a long-
 * running show needs several pages of 50 episodes and new weeks must appear.
 */
export async function episodeAiringDates(aniListId, { total = 0, maxPages = 40, onPage = null } = {}) {
  const id = Number(aniListId);
  if (!id) return {};
  const key = `zord_al_ep_dates_${id}`;
  try {
    const c = JSON.parse(localStorage.getItem(key) || 'null');
    if (c && Date.now() - c.at < 60 * 60 * 1000) {
      const cached = c.dates || {};
      if (onPage) onPage({ ...cached });
      return cached;
    }
  } catch { /* cache unavailable */ }
  const wanted = Math.max(1, Math.min(maxPages, Math.ceil((Number(total) || 50) / 50) + 1));
  const dates = {};
  let page = 1;
  while (page <= wanted) {
    let data = null;
    try { data = await gql(AIRING_Q, { id, page }); } catch { break; }
    const schedules = data?.Page?.airingSchedules || [];
    if (!schedules.length) break;
    for (const row of schedules) {
      const n = Number(row?.episode);
      if (Number.isFinite(n) && n > 0 && row?.airingAt) dates[n] = new Date(row.airingAt * 1000).toISOString();
    }
    // Paint the first page immediately; a long-running show can need 24 pages.
    if (onPage && onPage({ ...dates }) === false) break;
    if (!data?.Page?.pageInfo?.hasNextPage) break;
    page += 1;
  }
  try { localStorage.setItem(key, JSON.stringify({ at: Date.now(), dates })); } catch { /* full */ }
  return dates;
}

/** Number of episodes that have actually aired (for the episode list). */
export function airedEpisodes(bundle, fallbackTotal = 0) {
  if (!bundle) return fallbackTotal || 0;
  if (bundle.nextAiringEpisode?.episode) return bundle.nextAiringEpisode.episode - 1;
  if (bundle.status === 'NOT_YET_RELEASED') return 0;
  return bundle.episodes || fallbackTotal || 0;
}

/** Official episode titles from AniList: "Episode 3 - Title" → { 3: { title, thumb } }. */
export function episodeTitles(bundle) {
  const out = {};
  for (const e of bundle?.streamingEpisodes || []) {
    const m = String(e.title || '').match(/Episode\s+(\d+)\s*[-–:]\s*(.+)$/i);
    if (m) out[Number(m[1])] = { title: m[2].trim(), thumb: e.thumbnail || null, url: e.url || null, site: e.site || null };
  }
  return out;
}

/** Exact official episode page per number, for the availability action. */
export function episodeSources(bundle) {
  const out = {};
  for (const e of bundle?.streamingEpisodes || []) {
    const m = String(e.title || '').match(/Episode\s+(\d+)\b/i);
    if (!m || !e?.url) continue;
    const n = Number(m[1]);
    if (Number.isFinite(n) && !out[n]) {
      out[n] = { url: e.url, site: e.site || '', title: e.title || '', thumb: e.thumbnail || null };
    }
  }
  return out;
}

const FRANCHISE_REL = new Set(['PREQUEL', 'SEQUEL', 'PARENT', 'SIDE_STORY', 'ADAPTATION', 'SOURCE', 'SPIN_OFF', 'ALTERNATIVE', 'SUMMARY', 'COMPILATION', 'CONTAINS']);
const REL_Q = `query($ids:[Int]){ Page(perPage:50){ media(id_in:$ids){
  id idMal type format status(version: 2) isAdult genres title{ romaji english } coverImage{ large extraLarge } startDate{ year }
  relations{ edges{ relationType node{ id } } }
} } }`;

/**
 * Every part of a work's franchise — anime seasons, movies, OVAs, the manga,
 * one-shots — walking AniList relations (max 60 entries). Returns entries
 * with { malId, type: 'anime'|'manga', format, title, cover, year }.
 */
export async function getFranchise(type, malId) {
  // The cache holds every part with its adult flag; what may be shown is decided
  // on each read, so an old saved list follows today's rules.
  return (await loadFranchise(type, malId)).filter((entry) => !isBlocked({ ...entry, section: entry.type }));
}

async function loadFranchise(type, malId) {
  const key = `zord_al_fr_v3_${type}_${malId}`;
  const c = readCache(key);
  if (c) return c.data;
  const root = await getWorkBundle(type, malId);
  if (!root) return [];
  const seen = new Map();
  const edges = [];
  const addEdges = (m) => {
    for (const e of m.relations?.edges || []) {
      if (e?.node?.id) edges.push({ from: m.id, to: e.node.id, relationType: e.relationType });
    }
  };
  seen.set(root.id, root);
  addEdges(root);
  let frontier = (root.relations?.edges || []).filter(e => FRANCHISE_REL.has(e.relationType)).map(e => e.node.id);
  for (let depth = 0; depth < 5 && frontier.length && seen.size < 60; depth++) {
    const ids = [...new Set(frontier)].filter(id => !seen.has(id)).slice(0, 50);
    if (!ids.length) break;
    const d = await gql(REL_Q, { ids });
    frontier = [];
    for (const m of d?.Page?.media || []) {
      if (seen.has(m.id)) continue;
      seen.set(m.id, m);
      addEdges(m);
      for (const e of m.relations?.edges || []) if (FRANCHISE_REL.has(e.relationType) && !seen.has(e.node.id)) frontier.push(e.node.id);
    }
  }
  const out = [...seen.values()]
    .filter(m => m.idMal && m.format !== 'MUSIC')
    .map(m => ({
      aniListId: m.id,
      malId: String(m.idMal),
      type: m.type === 'MANGA' ? 'manga' : 'anime',
      format: m.format,
      status: m.status,
      isAdult: m.isAdult === true,
      genres: m.genres || [],
      title: m.title?.english || m.title?.romaji || '',
      cover: m.coverImage?.extraLarge || m.coverImage?.large || null,
      year: m.startDate?.year || null,
      root: m.id === root.id,
    }));
  const ordered = orderFranchiseTimeline(out, edges, root.id)
    .sort((a, b) => (a.type === b.type ? 0 : a.type === 'anime' ? -1 : 1));
  writeCache(key, ordered);
  return ordered;
}

/** A stable id for the whole franchise (smallest AniList-linked MAL id per type pair). */
export function franchiseKey(entries) {
  if (!entries?.length) return null;
  return entries.map(e => `${e.type}:${e.malId}`).sort()[0];
}

// ── Latest official covers for cards, batched (≤50 ids per request) ─────────
const coverWaiters = new Map();   // key "type:mal" → [resolve]
let coverTimer = null;
const COVER_KEY = 'zord_al_covers';
let coverStore = null;
function covers() {
  if (!coverStore) { try { coverStore = JSON.parse(localStorage.getItem(COVER_KEY) || '{}'); } catch { coverStore = {}; } }
  return coverStore;
}
function saveCovers() {
  try {
    const entries = Object.entries(coverStore || {});
    if (entries.length > 1500) coverStore = Object.fromEntries(entries.slice(-1200));
    localStorage.setItem(COVER_KEY, JSON.stringify(coverStore));
  } catch { /* full */ }
}
const COVERS_Q = `query($ids:[Int],$type:MediaType){ Page(perPage:50){ media(idMal_in:$ids, type:$type){ idMal coverImage{ extraLarge large } } } }`;

async function flushCovers() {
  coverTimer = null;
  const pending = [...coverWaiters.entries()];
  coverWaiters.clear();
  for (const t of ['anime', 'manga']) {
    const group = pending.filter(([k]) => k.startsWith(`${t}:`));
    for (let i = 0; i < group.length; i += 50) {
      const chunk = group.slice(i, i + 50);
      const ids = chunk.map(([k]) => Number(k.split(':')[1]));
      let found = {};
      try {
        const d = await gql(COVERS_Q, { ids, type: t === 'manga' ? 'MANGA' : 'ANIME' });
        for (const m of d?.Page?.media || []) found[m.idMal] = m.coverImage?.extraLarge || m.coverImage?.large || null;
      } catch { found = null; }
      for (const [k, resolvers] of chunk) {
        const url = found ? (found[Number(k.split(':')[1])] || '') : null;
        if (url !== null) covers()[k] = { u: url, at: Date.now() };
        resolvers.forEach(r => r(url || null));
      }
    }
  }
  saveCovers();
}

/** Latest official cover for a card (or null to keep the original image). */
export function latestCover(type, malId) {
  if (!malId) return Promise.resolve(null);
  const k = `${type === 'manga' ? 'manga' : 'anime'}:${malId}`;
  const hit = covers()[k];
  if (hit && Date.now() - hit.at < 3 * 24 * 3600 * 1000) return Promise.resolve(hit.u || null);
  return new Promise((resolve) => {
    if (!coverWaiters.has(k)) coverWaiters.set(k, []);
    coverWaiters.get(k).push(resolve);
    if (!coverTimer) coverTimer = setTimeout(flushCovers, 250);
  });
}
export function cachedCover(type, malId) {
  const hit = covers()[`${type === 'manga' ? 'manga' : 'anime'}:${malId}`];
  return hit?.u || null;
}

// ── Search across every official name ────────────────────────────────────
const SEARCH_Q = `query($q:String,$type:MediaType,$page:Int,$perPage:Int){ Page(page:$page, perPage:$perPage){ pageInfo{ hasNextPage total } media(search:$q, type:$type, format_not:NOVEL, isAdult:false, sort:[SEARCH_MATCH, POPULARITY_DESC]){
  id idMal type format status(version: 2) isAdult countryOfOrigin title{ romaji english native } synonyms coverImage{ large } averageScore startDate{ year month day } episodes chapters nextAiringEpisode{ episode airingAt }
} } }`;

function mapSearchMedia(m) {
  const isManga = m.type === 'MANGA';
  const asian = isManga && ['KR', 'CN', 'TW'].includes(String(m.countryOfOrigin || ''));
  return {
    mal_id: m.idMal,
    aniListId: m.id,
    workId: m.idMal ? malWorkId(m.idMal) : aniListWorkId(m.id),
    isAdult: m.isAdult === true,
    _country: m.countryOfOrigin || null,
    // English first for Korean manhwa / Chinese manhua, otherwise the primary name.
    title: (asian && m.title?.english) || m.title?.romaji || m.title?.english,
    title_english: m.title?.english || null,
    title_romaji: m.title?.romaji || null,
    title_japanese: m.title?.native || null,
    title_synonyms: m.synonyms || [],
    format: m.format || null,
    type: isManga && m.format === 'MANGA' && m.countryOfOrigin === 'KR' ? 'Manhwa'
      : isManga && m.format === 'MANGA' && ['CN', 'TW'].includes(m.countryOfOrigin) ? 'Manhua'
      : m.format === 'TV' ? 'TV'
      : m.format ? m.format.charAt(0) + m.format.slice(1).toLowerCase().replace('_', ' ') : null,
    score: m.averageScore ? +(m.averageScore / 10).toFixed(2) : null,
    year: m.startDate?.year || null,
    // Enough for the card of an unreleased work to count down to its start.
    ...(m.status === 'NOT_YET_RELEASED' ? { status: 'Not yet aired', startDate: m.startDate, nextAiringEpisode: m.nextAiringEpisode } : null),
    episodes: m.episodes, chapters: m.chapters,
    images: { jpg: { image_url: m.coverImage?.large, large_image_url: m.coverImage?.large }, webp: { image_url: m.coverImage?.large, large_image_url: m.coverImage?.large } },
  };
}

async function searchAllNamesRaw(q, type, perPage, page, { includeNonMal = false } = {}) {
  const d = await gql(SEARCH_Q, {
    q,
    type: type === 'manga' ? 'MANGA' : 'ANIME',
    page: Math.max(1, page),
    perPage: Math.min(Math.max(1, perPage), 50),
  });
  // Every existing caller (GlobalSearch, Discover, franchise code, ...) keys
  // results by mal_id, so the default stays MAL-only for them. searchCatalog()
  // (the new unified search) passes includeNonMal to also surface a work
  // AniList knows but MAL never listed -- tagged with an al:<id> workId
  // instead of being silently dropped (this was the root cause of works like
  // "Magic Emperor" never showing up in search at all).
  const media = (d?.Page?.media || []).filter(m => includeNonMal || m.idMal);
  return {
    items: media.map(mapSearchMedia),
    hasNext: !!d?.Page?.pageInfo?.hasNextPage,
    total: d?.Page?.pageInfo?.total ?? null,
  };
}

/** AniList search (matches English, Romaji, Japanese and synonyms), shaped like Jikan items. */
export async function searchAllNames(q, type, perPage = 20, page = 1) {
  return (await searchAllNamesRaw(q, type, perPage, page)).items;
}

/** Same search with pagination metadata, so a provider outage cannot end the result list early. */
export async function searchAllNamesPage(q, type, perPage = 20, page = 1) {
  return searchAllNamesRaw(q, type, perPage, page);
}

/**
 * Same search, but also surfaces a work AniList knows about with no MAL
 * cross-reference (tagged with an al:<id> workId instead of being dropped).
 * Used only by the unified searchCatalog() -- every other caller keeps
 * getting MAL-only results via searchAllNames()/searchAllNamesPage() above,
 * unchanged.
 */
export async function searchAllNamesIncludingNonMal(q, type, perPage = 20, page = 1) {
  return searchAllNamesRaw(q, type, perPage, page, { includeNonMal: true });
}
