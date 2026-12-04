/**
 * AniList GraphQL fallback for the Jikan client.
 *
 * When Jikan (MyAnimeList) list endpoints are unreachable (persistent 504 —
 * MAL upstream down), we fetch equivalent data from AniList's public GraphQL
 * API and normalize it to Jikan v4's response shape, so every page renders
 * without any page-level code changes.
 *
 * Covered paths:
 *   /anime?...            /manga?...           (list browsing, Latest, Discover w/o genres)
 *   /seasons/{year}/{season}  /seasons/upcoming (Seasons)
 *   /schedules?filter={day}                    (Schedule)
 *   /anime/{id}/full       /manga/{id}/full      (detail hero)
 *
 * NOT covered (degrade to error/cache): genre-filtered Discover, characters/
 * relations/recommendations sub-endpoints — these need Jikan-specific ids.
 */

const ANILIST_URL = 'https://graphql.anilist.co';

const MEDIA_FIELDS = `id idMal isAdult countryOfOrigin title{ romaji english native } coverImage{ extraLarge large medium color } bannerImage format type status episodes chapters volumes duration averageScore popularity favourites description startDate{ year month day } endDate{ year month day } season seasonYear genres studios(isMain:true){ nodes{ id name } } trailer{ id site } nextAiringEpisode{ episode airingAt }`;

const FORMAT_MAP = { TV:'TV', TV_SHORT:'TV', MOVIE:'Movie', OVA:'OVA', ONA:'ONA', SPECIAL:'Special', MUSIC:'Music', NOVEL:'Novel', MANGA:'Manga', ONE_SHOT:'One-shot' };
const STATUS_MAP = { RELEASING:'Currently Airing', FINISHED:'Finished Airing', NOT_YET_RELEASED:'Not yet aired', CANCELLED:'Cancelled', HIATUS:'On hiatus' };

const HTML_ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };

// Decode HTML entities for real — AniList descriptions arrive entity-encoded.
function decodeEntities(s) {
  return String(s).replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (m, code) => {
    const c = code.toLowerCase();
    if (c.charAt(0) === '#') {
      const n = c.charAt(1) === 'x' ? parseInt(c.slice(2), 16) : parseInt(c.slice(1), 10);
      return Number.isFinite(n) ? String.fromCodePoint(n) : m;
    }
    return HTML_ENTITIES[c] ?? m;
  });
}

function stripHtml(s){
  if (!s) return null;
  const out = decodeEntities(
    String(s).replace(/<br\s*\/?>(\n)?/gi, '\n').replace(/<[^>]+>/g, '')
  ).trim();
  return out || null;
}
function pad(n){ return n == null ? '01' : String(n).padStart(2, '0'); }
function iso(d){ if (!d || !d.year) return null; return `${d.year}-${pad(d.month)}-${pad(d.day)}`; }
function cap(s){ return s ? s.charAt(0) + s.slice(1).toLowerCase() : null; }

function normalizeMedia(m){
  if (!m) return null;
  const img = m.coverImage || {};
  const big = img.extraLarge || img.large || img.medium;
  const med = img.large || img.medium || big;
  const isManga = m.type === 'MANGA';
  return {
    // MAL id only — an AniList id is NOT a MAL id and would open a different work.
    mal_id: m.idMal || null,
    _anilist_id: m.id,
    url: m.idMal ? `https://myanimelist.net/${isManga ? 'manga' : 'anime'}/${m.idMal}` : `https://anilist.co/${isManga ? 'manga' : 'anime'}/${m.id}`,
    title: m.title?.romaji || m.title?.english || m.title?.native || 'Untitled',
    title_english: m.title?.english || null,
    title_japanese: m.title?.native || null,
    images: {
      jpg: { large_image_url: big, image_url: med, small_image_url: img.medium || big },
      webp: { large_image_url: big, image_url: med, small_image_url: img.medium || big },
    },
    trailer: (m.trailer?.id && m.trailer?.site === 'youtube')
      ? { youtube_id: m.trailer.id, url: `https://www.youtube.com/watch?v=${m.trailer.id}`, embed_url: `https://www.youtube.com/embed/${m.trailer.id}` }
      : null,
    score: m.averageScore ? +(m.averageScore / 10).toFixed(2) : null,
    scored_by: null, rank: null, popularity: m.popularity || null, members: m.popularity || null, favorites: m.favourites || 0,
    synopsis: stripHtml(m.description),
    background: null,
    // Manga from Korea / China is Manhwa / Manhua (same labels Jikan uses).
    type: (isManga && m.format === 'MANGA' && m.countryOfOrigin === 'KR') ? 'Manhwa'
      : (isManga && m.format === 'MANGA' && (m.countryOfOrigin === 'CN' || m.countryOfOrigin === 'TW')) ? 'Manhua'
      : (FORMAT_MAP[m.format] || m.format || null),
    status: STATUS_MAP[m.status] || m.status || null,
    airing: m.status === 'RELEASING',
    aired: m.startDate ? { from: iso(m.startDate), to: iso(m.endDate) } : null,
    published: m.startDate ? { from: iso(m.startDate), to: iso(m.endDate) } : null,
    episodes: m.episodes ?? null, chapters: m.chapters ?? null, volumes: m.volumes ?? null, duration: m.duration ?? null,
    rating: null,
    season: cap(m.season), year: m.seasonYear || m.startDate?.year || null,
    genres: (m.genres || []).map(g => ({ mal_id: 0, name: g })),
    explicit_genres: [], themes: [], demographics: [],
    studios: (m.studios?.nodes || []).map(s => ({ mal_id: s.id, name: s.name })),
    broadcast: null,
  };
}

async function gql(query){
  // Never let a stalled AniList response hang a feed forever.
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 9000);
  try {
    const res = await fetch(ANILIST_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
      body: JSON.stringify({ query }),
      signal: ctrl.signal,
    });
    if (!res.ok) throw new Error(`AniList HTTP ${res.status}`);
    const json = await res.json();
    if (json.errors) throw new Error(json.errors[0]?.message || 'AniList error');
    return json.data;
  } finally {
    clearTimeout(timer);
  }
}

function pageInfo(p){
  return p ? { has_next_page: !!(p.hasNextPage), current_page: p.currentPage, last_visible_page: p.lastPage, items: { count: p.total, total: p.total, per_page: p.perPage } }
           : { has_next_page: false };
}

// ─── /anime or /manga list ──────────────────────────────────────────────────
const SORT_MAP = { start_date:'START_DATE_DESC', start_date_desc:'START_DATE_DESC', mal_id:'ID_DESC', id:'ID_DESC', score:'SCORE_DESC', popularity:'POPULARITY_DESC', members:'POPULARITY_DESC', favorites:'FAVOURITES_DESC', title:'TITLE_ROMAJI_DESC' };
const SORT_ASC = { start_date:'START_DATE', mal_id:'ID', score:'SCORE', popularity:'POPULARITY', members:'POPULARITY', title:'TITLE_ROMAJI' };

async function listPath(base, params){
  const isAnime = base === '/anime';
  const type = isAnime ? 'ANIME' : 'MANGA';
  const page = parseInt(params.get('page') || '1');
  const perPage = Math.min(parseInt(params.get('limit') || '24'), 50);
  if (params.get('genres')) return null; // MAL genre ids not mappable to AniList reliably
  const args = [`type: ${type}`, `isAdult: false`];
  const searchTerm = params.get('q');
  if (searchTerm) args.push(`search: "${String(searchTerm).replace(/["\\\n]/g, ' ')}"`);
  const st = params.get('status');
  if (st === 'airing' || st === 'publishing') args.push('status: RELEASING');
  else if (st === 'complete') args.push('status: FINISHED');
  else if (st === 'upcoming') args.push('status: NOT_YET_RELEASED');
  const tf = params.get('type');
  const fmt = { tv:'TV', movie:'MOVIE', ova:'OVA', ona:'ONA', special:'SPECIAL', novel:'NOVEL', lightnovel:'NOVEL', oneshot:'ONE_SHOT' }[tf];
  if (fmt) args.push(`format: ${fmt}`);
  if (!isAnime && tf === 'manga') args.push('format: MANGA', 'countryOfOrigin: "JP"');
  if (!isAnime && tf === 'manhwa') args.push('format: MANGA', 'countryOfOrigin: "KR"');
  if (!isAnime && tf === 'manhua') args.push('format: MANGA', 'countryOfOrigin: "CN"');
  const ob = params.get('order_by') || 'popularity';
  const asc = params.get('sort') === 'asc';
  const sortEnum = (asc ? SORT_ASC[ob] : SORT_MAP[ob]) || 'POPULARITY_DESC';
  args.push(`sort: ${sortEnum}`);
  const q = `{ Page(page:${page}, perPage:${perPage}){ pageInfo{ hasNextPage currentPage lastPage total perPage } media(${args.join(', ')}){ ${MEDIA_FIELDS} } } }`;
  const d = await gql(q);
  // Works without a MAL id cannot be opened or saved — drop them instead of
  // routing them to the wrong entry.
  return { data: (d.Page.media || []).map(normalizeMedia).filter(it => it && it.mal_id), pagination: pageInfo(d.Page.pageInfo) };
}

// ─── /seasons ────────────────────────────────────────────────────────────────
async function seasonsPath(base, params){
  const page = parseInt(params.get('page') || '1');
  const perPage = Math.min(parseInt(params.get('limit') || '24'), 50);
  const parts = base.split('/'); // ['', 'seasons', '2026', 'winter'] or ['','seasons','upcoming']
  const seg = parts[2];
  let args;
  if (seg === 'upcoming') {
    args = ['type: ANIME', 'isAdult: false', 'status: NOT_YET_RELEASED', 'format_in: [TV, TV_SHORT, ONA, OVA]', 'sort: START_DATE'];
  } else {
    // parts = ['', 'seasons', '{year}', '{season}'] — season is parts[3], year is parts[2]
    const season = parts[3];
    const year = parts[2];
    args = ['type: ANIME', 'isAdult: false', `season: ${season.toUpperCase()}`, `seasonYear: ${year}`, 'sort: POPULARITY_DESC'];
  }
  const q = `{ Page(page:${page}, perPage:${perPage}){ pageInfo{ hasNextPage currentPage lastPage total perPage } media(${args.join(', ')}){ ${MEDIA_FIELDS} } } }`;
  const d = await gql(q);
  // Works without a MAL id cannot be opened or saved — drop them instead of
  // routing them to the wrong entry.
  return { data: (d.Page.media || []).map(normalizeMedia).filter(it => it && it.mal_id), pagination: pageInfo(d.Page.pageInfo) };
}

// ─── /schedules ───────────────────────────────────────────────────────────────
function jstString(unix){
  const d = new Date(unix * 1000);
  const t = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Tokyo', hour: '2-digit', minute: '2-digit', hour12: false }).format(d);
  return `${t} (JST)`;
}
function jstDayRange(weekday){
  const idx = { sunday:0, monday:1, tuesday:2, wednesday:3, thursday:4, friday:5, saturday:6 };
  const target = idx[weekday];
  if (target == null) return null;
  const jstNow = new Date(Date.now() + 9 * 3600 * 1000);
  const cur = jstNow.getUTCDay();
  const diff = (target - cur + 7) % 7;
  const targetDate = new Date(Date.UTC(jstNow.getUTCFullYear(), jstNow.getUTCMonth(), jstNow.getUTCDate() + diff));
  const startUtc = targetDate.getTime() - 9 * 3600 * 1000; // 00:00 JST
  const endUtc = startUtc + 24 * 3600 * 1000;
  return { greater: Math.floor(startUtc / 1000), lesser: Math.floor(endUtc / 1000) };
}
async function schedulesPath(params){
  const day = params.get('filter');
  if (!day) return null;
  const range = jstDayRange(day);
  if (!range) return null;
  const q = `{ Page(page:1, perPage:50){ airingSchedules(airingAt_greater:${range.greater}, airingAt_lesser:${range.lesser}){ airingAt episode media{ ${MEDIA_FIELDS} nextAiringEpisode{ episode airingAt } } } } }`;
  const d = await gql(q);
  const seen = new Map();
  for (const s of (d.Page.airingSchedules || [])) {
    if (!s.media || s.media.status !== 'RELEASING' || s.media.isAdult) continue;
    if (seen.has(s.media.id)) continue;
    const item = normalizeMedia(s.media);
    if (!item || !item.mal_id) continue;
    item.broadcast = { string: jstString(s.airingAt) };
    item.airing = true;
    // upcoming airing episode (fallback to the schedule's own episode)
    item.nextEpisode = s.media.nextAiringEpisode?.episode || s.episode || null;
    seen.set(s.media.id, item);
  }
  return { data: [...seen.values()], pagination: { has_next_page: false } };
}

// ─── /anime/{id}/full ─────────────────────────────────────────────────────────
async function fullPath(base){
  const m = base.match(/^\/(anime|manga)\/(\d+)\/full$/);
  if (!m) return null;
  const type = m[1] === 'anime' ? 'ANIME' : 'MANGA';
  const id = parseInt(m[2]);
  const q = `{ Media(idMal:${id}, type:${type}){ ${MEDIA_FIELDS} } }`;
  const d = await gql(q);
  return { data: normalizeMedia(d.Media) };
}

// /anime/{id} or /manga/{id} (without /full) — used by the AnimeDetail page.
async function detailPath(base){
  const m = base.match(/^\/(anime|manga)\/(\d+)$/);
  if (!m) return null;
  const type = m[1] === 'anime' ? 'ANIME' : 'MANGA';
  const id = parseInt(m[2]);
  const q = `{ Media(idMal:${id}, type:${type}){ ${MEDIA_FIELDS} } }`;
  const d = await gql(q);
  if (!d?.Media) return null;
  return { data: normalizeMedia(d.Media) };
}

/**
 * Try to satisfy a Jikan path from AniList.
 * Returns a Jikan-shaped { data, pagination } or null if not handled / failed.
 */
// ─── Recently-aired episodes (verified) ───────────────────────────────────────
// For the "Most Recent" episodes feed: one card per work, ordered by the most
// recent airing time, with the verified episode number that just aired. This
// keeps Most Recent synchronized with the Schedule (same airing data source)
// and never guesses an episode number.
// AniList's AiringSort enum has NO descending-by-air-time value, so the old
// `sort:[AIRING_AT_DESC]` query 400'd and the Most Recent episodes feed never
// loaded. Fix: fetch a recent window ASCENDING by air time, reverse + dedup
// one-per-work client-side, cache the result, and slice by page. Keeps the
// feed working even when Jikan (MAL) is down, and never guesses an episode
// number — the value comes straight from each airingSchedule record.
let _recentCache = null; // { items, ts }
const RECENT_WINDOW_DAYS = 14;
const RECENT_CACHE_TTL = 3 * 60 * 1000; // 3 min — keeps «الأحدث» near real-time
const RECENT_PAGE_CAP = 8;              // safety cap (~400 episodes)
// Only the fields a release card needs — a much lighter response than the
// full media field set, so the first page comes back fast.
const RECENT_FIELDS = `id idMal isAdult countryOfOrigin title{ romaji english native } coverImage{ extraLarge large medium } format type status episodes averageScore popularity startDate{ year } season seasonYear genres`;

async function fetchRecentWindow(page, since, nowSec) {
  const q = `{ Page(page:${page}, perPage:50){ pageInfo{ hasNextPage } airingSchedules(airingAt_greater:${since}, airingAt_lesser:${nowSec}){ episode airingAt media{ ${RECENT_FIELDS} } } } }`;
  const d = await gql(q);
  const batch = d?.Page?.airingSchedules || [];
  return { batch, hasNext: !!d?.Page?.pageInfo?.hasNextPage && batch.length >= 50 };
}

// One card per work (its most recent episode), newest air time first.
function recentItemsFrom(all) {
  const ordered = [...all].sort((a, b) => a.airingAt - b.airingAt).reverse();
  const seen = new Set();
  const items = [];
  for (const s of ordered) {
    if (!s.media || s.media.isAdult || !s.media.idMal) continue; // need a MAL id
    if (seen.has(s.media.id)) continue;
    const item = normalizeMedia(s.media);
    if (!item) continue;
    item.nextEpisode = s.episode; // the episode that just aired (verified)
    item._airedAt = s.airingAt;
    seen.add(s.media.id);
    items.push(item);
  }
  return items;
}

async function buildRecentList() {
  const nowSec = Math.floor(Date.now() / 1000);
  const since = nowSec - RECENT_WINDOW_DAYS * 86400;

  // Page 1 alone fills the visible feed — return it immediately.
  const first = await fetchRecentWindow(1, since, nowSec);
  const all = [...first.batch];
  const cache = { items: recentItemsFrom(all), ts: Date.now() };

  // The remaining pages keep streaming in behind it.
  if (first.hasNext) {
    (async () => {
      for (let pg = 2; pg <= RECENT_PAGE_CAP; pg++) {
        try {
          const next = await fetchRecentWindow(pg, since, nowSec);
          if (!next.batch.length) break;
          all.push(...next.batch);
          cache.items = recentItemsFrom(all);
          cache.ts = Date.now();
          _recentCache = cache;
          if (!next.hasNext) break;
        } catch { break; }
      }
    })();
  }
  return cache;
}

export async function recentAiredEpisodes(perPage = 24, page = 1) {
  if (!_recentCache || Date.now() - _recentCache.ts > RECENT_CACHE_TTL) {
    _recentCache = await buildRecentList();
  }
  const start = (page - 1) * perPage;
  const slice = _recentCache.items.slice(start, start + perPage);
  return { items: slice, hasNext: start + perPage < _recentCache.items.length };
}

// ─── Discover curated sections (Parts 21–30) ───────────────────────────────────
// Fixed-order Discover feeds: Trending, Recommended, Hidden Gems, Airing Now.
// "Airing" is anime-only (Part 26); the others follow the active anime/manga
// toggle. Recommended excludes works already in the user's library (Part 24)
// and is personalized by the user's top library genre. All reuse the same
// normalization so existing card rendering works unchanged.
export async function discoverFeed(mode, page = 1, perPage = 12, opts = {}) {
  const isManga = opts.type === 'manga';
  const type = (mode === 'airing' || mode === 'upcoming') ? 'ANIME' : (isManga ? 'MANGA' : 'ANIME');
  const args = [`type: ${type}`, 'isAdult: false'];
  if (mode === 'trending')        args.push('sort: TRENDING_DESC');
  else if (mode === 'airing')      args.push('status: RELEASING', 'sort: POPULARITY_DESC');
  else if (mode === 'gems')       args.push('averageScore_greater: 75', 'popularity_lesser: 45000', 'sort: SCORE_DESC');
  else if (mode === 'upcoming')    args.push('status: NOT_YET_RELEASED', 'sort: START_DATE');
  else if (mode === 'recommended') {
    args.push('sort: POPULARITY_DESC');
    if (opts.genre) args.push(`genre: "${String(opts.genre).replace(/["\\\n]/g, '')}"`);
  } else                           args.push('sort: POPULARITY_DESC');

  const q = `{ Page(page:${page}, perPage:${perPage}){ pageInfo{ hasNextPage } media(${args.join(', ')}){ ${MEDIA_FIELDS} } } }`;
  const d = await gql(q);
  let items = (d.Page.media || []).map(normalizeMedia).filter(it => it && it.mal_id);
  if (mode === 'recommended' && opts.excludeIds && opts.excludeIds.size) {
    items = items.filter(it => !opts.excludeIds.has(String(it.mal_id)));
  }
  return { items, hasNext: !!(d.Page.pageInfo && d.Page.pageInfo.hasNextPage) };
}

// ─── Upcoming works (not yet released) — used by the Latest page ────────────
export async function upcomingWorks(mediaType = 'anime', page = 1, perPage = 24) {
  const type = mediaType === 'manga' ? 'MANGA' : 'ANIME';
  const q = `{ Page(page:${page}, perPage:${perPage}){ pageInfo{ hasNextPage } media(type: ${type}, isAdult: false, status: NOT_YET_RELEASED, sort: POPULARITY_DESC){ ${MEDIA_FIELDS} } } }`;
  const d = await gql(q);
  const items = (d.Page.media || []).map(normalizeMedia).filter(it => it && it.mal_id);
  return { items, hasNext: !!(d.Page.pageInfo && d.Page.pageInfo.hasNextPage) };
}

export async function anilistFallback(path){
  try {
    const [base, qs] = path.split('?');
    const params = new URLSearchParams(qs || '');
    if (base === '/anime' || base === '/manga') return await listPath(base, params);
    if (base.startsWith('/seasons/')) return await seasonsPath(base, params);
    if (base === '/schedules') return await schedulesPath(params);
    if (/^\/(anime|manga)\/\d+\/full$/.test(base)) return await fullPath(base);
    if (/^\/(anime|manga)\/\d+$/.test(base)) return await detailPath(base);
    return null;
  } catch {
    return null;
  }
}