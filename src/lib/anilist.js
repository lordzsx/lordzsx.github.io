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

import { canViewAdult } from './contentFilter';
import { aniListWorkId } from './workId';

const ANILIST_URL = 'https://graphql.anilist.co';

const MEDIA_FIELDS = `id idMal isAdult countryOfOrigin title{ romaji english native } coverImage{ extraLarge large medium color } bannerImage format type status episodes chapters volumes duration averageScore popularity favourites description startDate{ year month day } endDate{ year month day } season seasonYear genres studios(isMain:true){ nodes{ id name } } trailer{ id site } nextAiringEpisode{ episode airingAt }`;

const FORMAT_MAP = { TV:'TV', TV_SHORT:'TV Short', MOVIE:'Movie', OVA:'OVA', ONA:'ONA', SPECIAL:'Special', MUSIC:'Music', NOVEL:'Novel', MANGA:'Manga', ONE_SHOT:'One-shot' };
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
  // Korean / Chinese / Taiwanese works must always present their English name.
  const asianWork = ['KR', 'CN', 'TW'].includes(String(m.countryOfOrigin || ''));
  return {
    // MAL id only — an AniList id is NOT a MAL id and would open a different work.
    mal_id: m.idMal || null,
    _anilist_id: m.id,
    _country: m.countryOfOrigin || null,
    isAdult: !!m.isAdult,
    url: m.idMal ? `https://myanimelist.net/${isManga ? 'manga' : 'anime'}/${m.idMal}` : `https://anilist.co/${isManga ? 'manga' : 'anime'}/${m.id}`,
    title: (asianWork && m.title?.english) || m.title?.romaji || m.title?.english || m.title?.native || 'Untitled',
    title_english: m.title?.english || null,
    title_romaji: m.title?.romaji || null,
    title_japanese: m.title?.native || null,
    title_synonyms: Array.isArray(m.synonyms) ? m.synonyms : [],
    images: {
      jpg: { large_image_url: big, image_url: med, small_image_url: img.medium || big },
      webp: { large_image_url: big, image_url: med, small_image_url: img.medium || big },
    },
    banner_image: m.bannerImage || null,
    trailer: (m.trailer?.id && m.trailer?.site === 'youtube')
      ? { youtube_id: m.trailer.id, url: `https://www.youtube.com/watch?v=${m.trailer.id}`, embed_url: `https://www.youtube.com/embed/${m.trailer.id}` }
      : null,
    score: m.averageScore ? +(m.averageScore / 10).toFixed(2) : null,
    scored_by: null, rank: null, popularity: m.popularity || null, members: m.popularity || null, favorites: m.favourites || 0,
    synopsis: stripHtml(m.description),
    background: null,
    // Keep the source format alongside the display type so a TV work can
    // never be reclassified as ONA by a stale cache.
    format: m.format || null,
    // Manga from Korea / China is Manhwa / Manhua (same labels Jikan uses).
    type: (isManga && m.format === 'MANGA' && m.countryOfOrigin === 'KR') ? 'Manhwa'
      : (isManga && m.format === 'MANGA' && (m.countryOfOrigin === 'CN' || m.countryOfOrigin === 'TW')) ? 'Manhua'
      : (FORMAT_MAP[m.format] || m.format || null),
    status: STATUS_MAP[m.status] || m.status || null,
    airing: m.status === 'RELEASING',
    aired: m.startDate ? { from: iso(m.startDate), to: iso(m.endDate) } : null,
    published: m.startDate ? { from: iso(m.startDate), to: iso(m.endDate) } : null,
    episodes: m.episodes ?? null, chapters: m.chapters ?? null, volumes: m.volumes ?? null, duration: m.duration ?? null,
    // Kept so the Latest card can tell an actively-airing show from one that
    // just finished its run; the two must not receive the same finale label.
    nextAiringEpisode: m.nextAiringEpisode || null,
    rating: null,
    season: cap(m.season), year: m.seasonYear || m.startDate?.year || null,
    genres: (m.genres || []).map(g => ({ mal_id: AL_GENRE_TO_MAL[g] || 0, name: g })),
    explicit_genres: [], themes: [], demographics: [],
    studios: (m.studios?.nodes || []).map(s => ({ mal_id: s.id, name: s.name })),
    broadcast: null,
  };
}

// AniList rejects bursts with 429 responses that have no CORS headers, which
// surfaces in the browser as a network error. Keep a few queries live at most,
// space their starts, and retry transient failures so one busy Home render
// cannot blank several rows at once.
const MAX_CONCURRENT = 3;
const START_GAP_MS = 150;
const MAX_RETRIES = 2;
let activeQueries = 0;
let lastQueryStart = 0;
let pumpTimer = null;
const queryQueue = [];

function pumpQueue() {
  if (pumpTimer || activeQueries >= MAX_CONCURRENT || !queryQueue.length) return;
  const wait = Math.max(0, lastQueryStart + START_GAP_MS - Date.now());
  if (wait > 0) {
    pumpTimer = setTimeout(() => { pumpTimer = null; pumpQueue(); }, wait);
    return;
  }
  const run = queryQueue.shift();
  run();
}

function scheduleQuery(task) {
  return new Promise((resolve, reject) => {
    queryQueue.push(() => {
      activeQueries++;
      lastQueryStart = Date.now();
      task().then(resolve, reject).finally(() => {
        activeQueries--;
        pumpQueue();
      });
      pumpQueue();
    });
    pumpQueue();
  });
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const isTransient = (err) =>
  err?.name === 'TypeError' || err?.name === 'AbortError' ||
  /failed to fetch|networkerror|load failed/i.test(String(err?.message || ''));

async function gql(query, variables = null){
  return scheduleQuery(async () => {
    for (let attempt = 0; ; attempt++) {
      // Never let a stalled AniList response hang a feed forever.
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 9000);
      try {
        const res = await fetch(ANILIST_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
          body: JSON.stringify(variables ? { query, variables } : { query }),
          signal: ctrl.signal,
        });
        if ((res.status === 429 || res.status >= 500) && attempt < MAX_RETRIES) {
          const retryAfter = Number(res.headers.get('retry-after')) || 0;
          await sleep(retryAfter ? Math.min(retryAfter * 1000, 5000) : 900 * (attempt + 1));
          continue;
        }
        if (!res.ok) throw new Error(`AniList HTTP ${res.status}`);
        const json = await res.json();
        if (json.errors) throw new Error(json.errors[0]?.message || 'AniList error');
        return json.data;
      } catch (err) {
        const limit = err?.name === 'AbortError' ? 1 : MAX_RETRIES;
        if ((isTransient(err) || /HTTP 5\d\d/.test(String(err?.message))) && attempt < limit) {
          await sleep(900 * (attempt + 1));
          continue;
        }
        throw err;
      } finally {
        clearTimeout(timer);
      }
    }
  });
}

function pageInfo(p){
  return p ? { has_next_page: !!(p.hasNextPage), current_page: p.currentPage, last_visible_page: p.lastPage, items: { count: p.total, total: p.total, per_page: p.perPage } }
           : { has_next_page: false };
}


// MAL genre/theme id → AniList genre or tag (so Discover filters keep working on the fallback)
const MAL_TO_AL = {
  1:['g','Action'],2:['g','Adventure'],4:['g','Comedy'],8:['g','Drama'],10:['g','Fantasy'],14:['g','Horror'],
  7:['g','Mystery'],22:['g','Romance'],24:['g','Sci-Fi'],36:['g','Slice of Life'],30:['g','Sports'],
  37:['g','Supernatural'],41:['g','Thriller'],9:['g','Ecchi'],18:['g','Mecha'],19:['g','Music'],
  12:['g','Hentai'],
  40:['g','Psychological'],66:['g','Mahou Shoujo'],
  27:['t','Shounen'],42:['t','Seinen'],25:['t','Shoujo'],43:['t','Josei'],15:['t','Kids'],
  62:['t','Isekai'],72:['t','Reincarnation'],23:['t','School'],17:['t','Martial Arts'],38:['t','Military'],
  13:['t','Historical'],6:['t','Mythology'],21:['t','Samurai'],29:['t','Space'],32:['t','Vampire'],
  31:['t','Super Power'],76:['t','Survival'],78:['t','Time Manipulation'],79:['t','Video Games'],
  11:['t','Strategy Game'],58:['t','Gore'],39:['t','Detective'],68:['t','Organized Crime'],
  55:['t','Delinquents'],60:['t','Idol'],20:['t','Parody'],63:['t','Iyashikei'],48:['t','Workplace'],
  50:['t','Adult Cast'],67:['t','Medicine'],3:['t','Motorcycles'],77:['t','Team Sports'],54:['t','Boxing'],
  82:['t','Urban Fantasy'],83:['t','Villainess'],35:['t','Male Harem'],73:['t','Female Harem'],
  64:['t','Love Triangle'],53:['t','Child Care'],71:['t','Pets'],69:['t','Otaku Culture'],47:['t','Food'],
  57:['t','Satire'],46:['t','Award Winning'],5:['t','Avant Garde'],59:['t','Gambling'],
};
const AL_GENRE_TO_MAL = Object.fromEntries(Object.entries(MAL_TO_AL).filter(([,v])=>v[0]==='g').map(([k,v])=>[v[1],Number(k)]));

// ─── /anime or /manga list ──────────────────────────────────────────────────
const SORT_MAP = { start_date:'START_DATE_DESC', start_date_desc:'START_DATE_DESC', mal_id:'ID_DESC', id:'ID_DESC', score:'SCORE_DESC', popularity:'POPULARITY_DESC', members:'POPULARITY_DESC', favorites:'FAVOURITES_DESC', title:'TITLE_ROMAJI_DESC' };
const SORT_ASC = { start_date:'START_DATE', mal_id:'ID', score:'SCORE', popularity:'POPULARITY', members:'POPULARITY', title:'TITLE_ROMAJI' };

async function listPath(base, params){
  const isAnime = base === '/anime';
  const type = isAnime ? 'ANIME' : 'MANGA';
  const page = parseInt(params.get('page') || '1');
  const perPage = Math.min(parseInt(params.get('limit') || '24'), 50);
  const args = [`type: ${type}`, ...(canViewAdult() ? [] : ['isAdult: false'])];
  if (params.get('genres')) {
    const ids = params.get('genres').split(',').map(Number);
    const g = [], t = [];
    for (const id of ids) { const m = MAL_TO_AL[id]; if (!m) return null; (m[0] === 'g' ? g : t).push(m[1]); }
    if (g.length) args.push(`genre_in: ${JSON.stringify(g)}`);
    for (const tag of t) args.push(`tag_in: ${JSON.stringify([tag])}`);
    if (t.length > 1) return null; // GraphQL can't repeat tag_in; let Jikan handle multi-tag
  }
  const sd = params.get('start_date');
  if (params.get('released') === '1') {
    const d = new Date(); const ymd = d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
    args.push(`startDate_lesser: ${ymd + 1}`); // released on or before today
  }
  if (sd && /^\d{4}/.test(sd)) { const y = parseInt(sd); args.push(`startDate_greater: ${y}0000`, `startDate_lesser: ${y}1232`); }
  const searchTerm = params.get('q');
  if (searchTerm) args.push(`search: "${String(searchTerm).replace(/["\\\n]/g, ' ')}"`);
  const st = params.get('status');
  if (st === 'airing' || st === 'publishing') args.push('status: RELEASING');
  else if (st === 'complete') args.push('status: FINISHED');
  else if (st === 'upcoming') args.push('status: NOT_YET_RELEASED');
  else if (st === 'hiatus') args.push('status: HIATUS');
  const tf = params.get('type');
  const fmt = { tv:'TV', movie:'MOVIE', ova:'OVA', ona:'ONA', special:'SPECIAL', novel:'NOVEL', lightnovel:'NOVEL', oneshot:'ONE_SHOT' }[tf];
  if (fmt) args.push(`format: ${fmt}`);
  if (!isAnime && tf === 'manga') args.push('format: MANGA', 'countryOfOrigin: "JP"');
  if (!isAnime && tf === 'manhwa') args.push('format: MANGA', 'countryOfOrigin: "KR"');
  if (!isAnime && tf === 'manhua') args.push('format: MANGA', 'countryOfOrigin: "CN"');
  const ob = params.get('order_by') || 'popularity';
  const asc = params.get('sort') === 'asc';
  if (ob === 'start_date' && !sd) args.push('startDate_greater: 10000000'); // works with a known start date only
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
    args = ['type: ANIME', ...(canViewAdult() ? [] : ['isAdult: false']), 'status: NOT_YET_RELEASED', 'format_in: [TV, TV_SHORT, ONA, OVA]', 'sort: START_DATE'];
  } else {
    // parts = ['', 'seasons', '{year}', '{season}'] — season is parts[3], year is parts[2]
    const season = parts[3];
    const year = parts[2];
    args = ['type: ANIME', ...(canViewAdult() ? [] : ['isAdult: false']), `season: ${season.toUpperCase()}`, `seasonYear: ${year}`, 'sort: POPULARITY_DESC'];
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
    if (!s.media || s.media.status !== 'RELEASING' || (!canViewAdult() && s.media.isAdult)) continue;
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
// Fetch the recent window newest-first. Without TIME_DESC the first page is
// the OLDEST 50 airings of the window, which made Latest look days stale and
// left only a handful of works after deduplication. Cache one card per work
// and slice by page; the episode number always comes from airingSchedule.
let _recentCache = null; // { items, ts }
const RECENT_WINDOW_DAYS = 14;
const RECENT_CACHE_TTL = 3 * 60 * 1000; // 3 min — keeps «الأحدث» near real-time
const RECENT_PAGE_CAP = 8;              // safety cap (~400 episodes)
// Only the fields a release card needs — a much lighter response than the
// full media field set, so the first page comes back fast.
const RECENT_FIELDS = `id idMal isAdult countryOfOrigin title{ romaji english native } coverImage{ extraLarge large medium } format type status episodes averageScore popularity startDate{ year } season seasonYear genres`;

async function fetchRecentWindow(page, since, nowSec) {
  const q = `{ Page(page:${page}, perPage:50){ pageInfo{ hasNextPage } airingSchedules(airingAt_greater:${since}, airingAt_lesser:${nowSec}, sort:TIME_DESC){ episode airingAt media{ ${RECENT_FIELDS} } } } }`;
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
    if (!s.media || (!canViewAdult() && s.media.isAdult)) continue;
    if (seen.has(s.media.id)) continue;
    const item = normalizeMedia(s.media);
    if (!item) continue;
    // A work AniList knows but MAL never listed still has a real episode
    // release. Give it an al:<id> workId (see workId.js) instead of dropping
    // it from Latest; ReleaseCard routes that to ExternalWorkDetail.
    if (!item.mal_id) {
      item.mal_id = aniListWorkId(s.media.id);
      item.malId = item.mal_id;
      item.workId = item.mal_id;
    }
    item.nextEpisode = s.episode; // the episode that just aired (verified)
    item._airedAt = s.airingAt;
    item.releasedAt = new Date(s.airingAt * 1000).toISOString();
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
  const isNovel = opts.type === 'novel';
  const isManga = opts.type === 'manga' || isNovel;
  const type = (mode === 'airing' || mode === 'upcoming') ? 'ANIME' : (isManga ? 'MANGA' : 'ANIME');
  const args = [`type: ${type}`, ...(canViewAdult() ? [] : ['isAdult: false'])];
  // Novels have a row of their own, so the manga rows leave them out.
  if (type === 'MANGA') args.push(isNovel ? 'format: NOVEL' : 'format_not: NOVEL');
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
  const adultArg = canViewAdult() ? '' : 'isAdult: false, ';
  const q = `{ Page(page:${page}, perPage:${perPage}){ pageInfo{ hasNextPage } media(type: ${type}, ${adultArg}status: NOT_YET_RELEASED, sort: POPULARITY_DESC){ ${MEDIA_FIELDS} } } }`;
  const d = await gql(q);
  const items = (d.Page.media || []).map(normalizeMedia).filter(it => it && it.mal_id);
  return { items, hasNext: !!(d.Page.pageInfo && d.Page.pageInfo.hasNextPage) };
}


// ─── /{type}/{id}/characters, /relations, /recommendations ────────────────────
const REL_MAP = { PREQUEL:'Prequel', SEQUEL:'Sequel', SIDE_STORY:'Side story', ALTERNATIVE:'Alternative version', SPIN_OFF:'Spin-off', ADAPTATION:'Adaptation', SOURCE:'Adaptation', PARENT:'Parent story', SUMMARY:'Summary', CHARACTER:'Character', COMPILATION:'Summary', CONTAINS:'Other', OTHER:'Other' };

async function subPath(base){
  const m = base.match(/^\/(anime|manga)\/(\d+)\/(characters|relations|recommendations)$/);
  if (!m) return null;
  const type = m[1] === 'anime' ? 'ANIME' : 'MANGA';
  const id = parseInt(m[2]);
  if (m[3] === 'characters') {
    const q = `{ Media(idMal:${id}, type:${type}){ characters(sort:[ROLE, RELEVANCE], perPage:50){ edges{ role node{ id name{ full native } image{ large medium } favourites } voiceActors(language:JAPANESE){ id name{ full } image{ medium } } } } } }`;
    const d = await gql(q);
    const edges = d?.Media?.characters?.edges || [];
    return { data: edges.filter(e => e.node).map(e => ({
      // AniList character ids are not MAL ids: "al-" routes the character page to AniList
      character: { mal_id: `al-${e.node.id}`, name: e.node.name?.full || '', images: { jpg: { image_url: e.node.image?.large || e.node.image?.medium }, webp: { image_url: e.node.image?.large || e.node.image?.medium } } },
      role: e.role === 'MAIN' ? 'Main' : 'Supporting',
      favorites: e.node.favourites || 0,
      voice_actors: (e.voiceActors || []).map(v => ({ language: 'Japanese', person: { mal_id: 0, name: v.name?.full, images: { jpg: { image_url: v.image?.medium } } } })),
    })) };
  }
  if (m[3] === 'relations') {
    const q = `{ Media(idMal:${id}, type:${type}){ relations{ edges{ relationType(version:2) node{ idMal type isAdult title{ romaji english } } } } } }`;
    const d = await gql(q);
    const groups = {};
    (d?.Media?.relations?.edges || []).forEach(e => {
      if (!e.node?.idMal || (!canViewAdult() && e.node.isAdult)) return;
      const rel = REL_MAP[e.relationType] || 'Other';
      (groups[rel] = groups[rel] || []).push({ mal_id: e.node.idMal, type: e.node.type === 'ANIME' ? 'anime' : 'manga', name: e.node.title?.english || e.node.title?.romaji || '' });
    });
    return { data: Object.entries(groups).map(([relation, entry]) => ({ relation, entry })) };
  }
  const q = `{ Media(idMal:${id}, type:${type}){ recommendations(sort:RATING_DESC, perPage:20){ nodes{ mediaRecommendation{ ${MEDIA_FIELDS} } } } } }`;
  const d = await gql(q);
  const items = (d?.Media?.recommendations?.nodes || []).map(n => normalizeMedia(n.mediaRecommendation)).filter(x => x && x.mal_id);
  return { data: items.map(entry => ({ entry })) };
}

/** One page of characters for a work (25/page, main roles first, then favourites). */
export async function anilistCharactersPage({ malId = null, anilistId = null, type = 'anime', page = 1, perPage = 25 } = {}) {
  const key = Number(anilistId) || Number(malId);
  if (!key) return { items: [], hasNext: false, total: 0 };
  const mediaArg = Number(anilistId) ? `id:${Number(anilistId)}` : `idMal:${Number(malId)}`;
  const mediaType = type === 'manga' ? 'MANGA' : 'ANIME';
  const q = `query($page:Int,$perPage:Int){ Media(${mediaArg}, type:${mediaType}){ id
    characters(page:$page, perPage:$perPage, sort:[ROLE, FAVOURITES_DESC]){
      pageInfo{ hasNextPage currentPage total }
      edges{ role node{ id idMal name{ full native alternative } image{ large medium } favourites age gender bloodType }
        voiceActors(language:JAPANESE){ name{ full } image{ medium } } }
    } } }`;
  const d = await gql(q, { page, perPage });
  const conn = d?.Media?.characters;
  const edges = conn?.edges || [];
  return {
    total: conn?.pageInfo?.total || edges.length,
    hasNext: !!conn?.pageInfo?.hasNextPage,
    items: edges.filter(e => e?.node?.id).map((e) => {
      const n = e.node;
      const va = (e.voiceActors || [])[0];
      return {
        alId: n.id,
        malId: n.idMal || null,
        name: n.name?.full || '',
        native: n.name?.native || '',
        alternative: (n.name?.alternative || []).filter(Boolean),
        image: n.image?.large || n.image?.medium || '',
        role: e.role === 'MAIN' ? 'main' : 'supporting',
        favorites: n.favourites || 0,
        age: n.age || '',
        gender: n.gender || '',
        bloodType: n.bloodType || '',
        voiceActor: va ? { name: va.name?.full || '', image: va.image?.medium || '' } : null,
      };
    }),
  };
}

/** Global character directory: popular or newest, optionally searched by name. */
export async function anilistCharactersDirectory({ page = 1, perPage = 30, search = '', sort = 'FAVOURITES_DESC' } = {}) {
  const q = `query($page:Int,$perPage:Int,$search:String,$sort:[CharacterSort]){ Page(page:$page, perPage:$perPage){
    pageInfo{ hasNextPage currentPage lastPage total }
    characters(search:$search, sort:$sort){ id name{ full native alternative } image{ large medium } favourites gender age }
  } }`;
  const variables = { page, perPage, sort: [sort] };
  if (search) variables.search = search;
  const d = await gql(q, variables);
  const nodes = d?.Page?.characters || [];
  return {
    total: d?.Page?.pageInfo?.total || nodes.length,
    hasNext: !!d?.Page?.pageInfo?.hasNextPage,
    items: nodes.filter(c => c?.id).map(c => ({
      alId: c.id,
      name: c.name?.full || '',
      native: c.name?.native || '',
      alternative: (c.name?.alternative || []).filter(Boolean),
      image: c.image?.large || c.image?.medium || '',
      favorites: c.favourites || 0,
      gender: c.gender || '',
      age: c.age || null,
    })),
  };
}

/** AniList character page in Jikan's /characters/{id}/full shape. */
export async function anilistCharacter(alId){
  const q = `{ Character(id:${Number(alId)}){ id idMal name{ full native alternative } image{ large } description(asHtml:false) favourites age gender bloodType dateOfBirth{ year month day }
    media(sort:POPULARITY_DESC, perPage:20){ edges{ characterRole voiceActors(language:JAPANESE){ id name{ full } image{ medium } } node{ ${MEDIA_FIELDS} } } } } }`;
  const d = await gql(q);
  const c = d?.Character;
  if (!c) return null;
  const edges = (c.media?.edges || []).filter(e => e.node && (canViewAdult() || !e.node.isAdult) && e.node.idMal);
  const role = (r) => (r === 'MAIN' ? 'Main' : 'Supporting');
  const entry = (e) => { const n = normalizeMedia(e.node); return { role: role(e.characterRole), [e.node.type === 'ANIME' ? 'anime' : 'manga']: { mal_id: n.mal_id, title: n.title, images: n.images } }; };
  const va = edges.flatMap(e => e.voiceActors || [])[0];
  const birthday = c.dateOfBirth ? [c.dateOfBirth.month, c.dateOfBirth.day].filter(Boolean).join('/') : '';
  return {
    mal_id: c.idMal || `al-${c.id}`,
    name: c.name?.full || '', name_kanji: c.name?.native || '', nicknames: (c.name?.alternative || []).filter(Boolean),
    images: { jpg: { image_url: c.image?.large }, webp: { image_url: c.image?.large } },
    about: stripHtml((c.description || '').replace(/~!([\s\S]*?)!~/g, '')),
    favorites: c.favourites || 0,
    anime: edges.filter(e => e.node.type === 'ANIME').map(e => ({ role: role(e.characterRole), anime: entry(e).anime })),
    manga: edges.filter(e => e.node.type === 'MANGA').map(e => ({ role: role(e.characterRole), manga: entry(e).manga })),
    voices: va ? [{ language: 'Japanese', person: { mal_id: 0, name: va.name?.full, images: { jpg: { image_url: va.image?.medium } } } }] : [],
  };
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
    if (/^\/(anime|manga)\/\d+\/(characters|relations|recommendations)$/.test(base)) return await subPath(base);
    return null;
  } catch {
    return null;
  }
}