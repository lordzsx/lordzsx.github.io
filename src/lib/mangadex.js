/**
 * MangaDex API — Chapter retrieval for Manga/Manhwa/Manhua
 * Provides: title search, chapter list, page URLs
 */

import { canViewAdult } from './contentFilter';
import { mangaDexWorkId } from './workId';

const BASE = 'https://api.mangadex.org';
const TIMEOUT_MS = 8000;

/**
 * MangaDex request with an 8s timeout and exactly one retry, so a stalled
 * endpoint can never leave the UI hanging forever.
 */
// MangaDex shows browsers a bot challenge, so API calls go through our
// read-only relay (Supabase function "mdx"), with a direct call as backup.
const RELAY = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/mdx`;
const RELAY_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY;

function relayUrl(url) {
  const u = new URL(url);
  const q = new URLSearchParams(u.search);
  return `${RELAY}?p=${encodeURIComponent(u.pathname)}${q.toString() ? '&' + q.toString() : ''}`;
}

async function getJson(url, headers) {
  const ctrl = new AbortController();
  // Big chapter feeds (500 per page with groups) need longer than a lookup.
  const timer = setTimeout(() => ctrl.abort(), /\/feed/.test(url) ? 20000 : TIMEOUT_MS);
  try {
    const res = await fetch(url, { signal: ctrl.signal, headers });
    if (res.status === 429) throw new Error('MangaDex مشغول حالياً، حاول بعد دقيقة');
    if (!res.ok) throw new Error(`MangaDex HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

async function mdFetchJson(url) {
  if (url.startsWith(BASE) && RELAY_KEY) {
    try {
      return await getJson(relayUrl(url), { apikey: RELAY_KEY, Authorization: `Bearer ${RELAY_KEY}` });
    } catch { /* fall through to a direct call */ }
  }
  try { return await getJson(url); } catch { return await getJson(url); }
}

/**
 * Recently-published manga chapters — for the "Most Recent" feed.
 *
 * MangaDex orders by publishAt by default, and publishers schedule official
 * chapters years ahead (the feed's first page was literally 2037 rows with
 * zero pages), which made the Latest page look permanently empty. We order by
 * readableAt instead, then drop anything still in the future, anything with no
 * pages and no external link, and keep one card per work (newest first).
 *
 * A work with no MAL cross-reference is still a real work: it gets an
 * `md:<uuid>` workId and its own detail page instead of being thrown away.
 */
let pastWindowStart = 0;

export async function recentMangaChapters(perPage = 24, page = 1) {
  // MangaDex schedules official chapters years ahead and sorts them first by
  // readableAt, so the first windows can be entirely future-dated. Walk enough
  // windows until a readable chapter whose release time has passed appears;
  // otherwise Latest > Manga looks permanently empty.
  const limit = 100; // MangaDex's maximum for chapter feeds
  // Page steps by the caller's page size, not by the wide window, otherwise
  // works between perPage and limit would never appear on page 2.
  const pageSize = Math.max(1, Number(perPage) || limit);
  // Once page 1 has skipped over the scheduled-chapter block, later pages can
  // start near that boundary instead of re-walking it on every request.
  const offset = page <= 1
    ? 0
    : pastWindowStart + (page - 1) * pageSize;
  // Arabic readers are the primary audience: an English-only feed made
  // Arabic scanlation releases invisible on the Latest page.
  const feedUrl = (langs, at = offset) => {
    const p = new URLSearchParams({
      limit: String(limit), offset: String(at), 'order[readableAt]': 'desc',
      'contentRating[]': 'safe', 'includes[]': 'manga',
    });
    // MangaDex accepts repeated array keys; URLSearchParams.append preserves
    // them through the relay instead of collapsing to one language.
    p.append('contentRating[]', 'suggestive');
    for (const lang of langs) p.append('translatedLanguage[]', lang);
    return `${BASE}/chapter?${p.toString()}`;
  };
  // Some MangaDex windows are entirely scheduled/DMCA rows with no pages, and
  // scheduled chapters still have pages. Walk until the window actually
  // contains a past readable release, not merely a readable one.
  let json = null;
  let hasNext = false;
  try {
    let cursor = offset;
    for (let attempt = 0; attempt < 15; attempt += 1) {
      json = await mdFetchJson(feedUrl(['ar', 'en'], cursor));
      if (!(json?.data || []).length && attempt === 0) json = await mdFetchJson(feedUrl([], cursor));
      const batch = json?.data || [];
      hasNext = batch.length >= limit;
      const now = Date.now();
      if (batch.some((ch) => {
        const a = ch.attributes || {};
        const ts = a.readableAt ? new Date(a.readableAt).getTime() : 0;
        return !a.isUnavailable && ts > 0 && ts <= now && (a.pages > 0 || a.externalUrl);
      })) break;
      if (!hasNext) break;
      cursor += limit;
    }
    pastWindowStart = cursor;
  } catch {
    throw new Error('تعذّر تحميل الفصول من MangaDex — تحقق من الاتصال ثم أعد المحاولة');
  }

  const now = Date.now();
  const order = []; // mangaId (most recent first, deduped)
  const meta = new Map(); // mangaId -> { malId, title, latestChapter, releasedAt, ... }
  for (const ch of (json.data || [])) {
    const a = ch.attributes || {};
    if (a.isUnavailable) continue;
    const releasedAt = a.readableAt || a.publishAt;
    const ts = releasedAt ? new Date(releasedAt).getTime() : 0;
    if (!ts || ts > now) continue; // scheduled for the future — not a release yet
    if (!(a.pages > 0) && !a.externalUrl) continue; // no readable page and no official link

    const manga = (ch.relationships || []).find(r => r.type === 'manga');
    if (!manga) continue;
    const mangaId = manga.id;
    if (meta.has(mangaId)) continue; // one card per work
    const attrs = manga.attributes || {};
    const malId = attrs.links?.mal ? String(attrs.links.mal) : null;
    const titles = mangaTitles(attrs);
    // The card is a release event, so its number must be the chapter that was
    // actually uploaded — `lastChapter` can run ahead of translated releases.
    const knownLast = Number(attrs.lastChapter);
    const latestChapter = a.chapter || (Number.isFinite(knownLast) && knownLast > 0 ? String(attrs.lastChapter) : null);
    meta.set(mangaId, {
      malId,
      title: titles.primary,
      altTitles: titles.all,
      latestChapter,
      lastChapter: Number.isFinite(knownLast) && knownLast > 0 ? knownLast : null,
      releaseChapter: a.chapter || null,
      chapterTitle: a.title || '',
      lang: a.translatedLanguage || null,
      releasedAt,
      originalLanguage: attrs.originalLanguage || null,
      year: attrs.year || null,
      status: attrs.status || null,
      ...contentFlags(attrs),
      description: attrs.description?.en || Object.values(attrs.description || {})[0] || null,
    });
    order.push(mangaId);
    if (order.length >= perPage) break;
  }

  // Batch-fetch covers through /manga?ids[]=...&includes[]=cover_art.
  // The dedicated /cover endpoint silently truncates large manga[] lists,
  // which left most Latest chapter cards as letter placeholders.
  const coverMap = new Map();
  for (let i = 0; i < order.length; i += 50) {
    const chunk = order.slice(i, i + 50);
    try {
      const coverUrl = `${BASE}/manga?limit=100&includes[]=cover_art&${chunk.map(id => `ids[]=${id}`).join('&')}`;
      const cjson = await mdFetchJson(coverUrl);
      for (const m of (cjson.data || [])) {
        const file = (m.relationships || []).find(r => r.type === 'cover_art')?.attributes?.fileName;
        if (file) coverMap.set(m.id, file);
      }
    } catch { /* keep placeholders for this chunk */ }
  }

  const items = order.map(mangaId => {
    const m = meta.get(mangaId);
    const coverUrl = coverMap.get(mangaId) ? mdCoverUrl(mangaId, coverMap.get(mangaId)) : null;
    const workId = m.malId || mangaDexWorkId(mangaId);
    return {
      mal_id: workId,
      malId: workId,
      workId,
      mangaDexId: mangaId,
      id: mangaId,
      title: m.title,
      title_english: m.title,
      title_synonyms: m.altTitles,
      countryOfOrigin: m.originalLanguage === 'ko' ? 'KR' : (m.originalLanguage === 'zh' || m.originalLanguage === 'zh-hk') ? 'CN' : (m.originalLanguage === 'ja' ? 'JP' : null),
      _country: m.originalLanguage === 'ko' ? 'KR' : (m.originalLanguage === 'zh' || m.originalLanguage === 'zh-hk') ? 'CN' : null,
      images: coverUrl
        ? { jpg: { large_image_url: coverUrl, image_url: coverUrl }, webp: { large_image_url: coverUrl, image_url: coverUrl } }
        : { jpg: {}, webp: {} },
      latestChapter: m.latestChapter,
      releaseChapter: m.releaseChapter,
      chapters: m.lastChapter || null,
      chapterLang: m.lang,
      releasedAt: m.releasedAt,
      year: m.year,
      status: m.status,
      contentRating: m.contentRating,
      genres: m.genres,
      description: m.description,
      type: m.originalLanguage === 'ko' ? 'Manhwa' : (m.originalLanguage === 'zh' || m.originalLanguage === 'zh-hk') ? 'Manhua' : 'Manga',
      score: null,
    };
  });

  if (!items.length) return recentMangaUpdates(perPage);
  return { items, hasNext };
}


/**
 * Last-resort Latest feed: MangaDex manga ordered by its last uploaded
 * chapter. The chapter feed above is more precise, but if it is blocked,
 * rate-limited or empty this still gives every update a real cover, a latest
 * chapter number and an update date instead of an empty page.
 */
export async function recentMangaUpdates(perPage = 48) {
  const p = new URLSearchParams({
    limit: String(Math.min(100, Math.max(1, Number(perPage) || 48))),
    'order[latestUploadedChapter]': 'desc',
    'includes[]': 'cover_art',
    'contentRating[]': 'safe',
  });
  p.append('contentRating[]', 'suggestive');
  const json = await mdFetchJson(`${BASE}/manga?${p.toString()}`);
  const now = Date.now();
  const items = [];
  for (const m of (json?.data || [])) {
    const a = m.attributes || {};
    const file = (m.relationships || []).find(r => r.type === 'cover_art')?.attributes?.fileName;
    const titles = mangaTitles(a);
    const malId = a.links?.mal ? String(a.links.mal) : null;
    const workId = malId || mangaDexWorkId(m.id);
    const updated = a.updatedAt || a.createdAt || null;
    const updatedMs = updated ? new Date(updated).getTime() : 0;
    if (updatedMs > now + 24 * 60 * 60 * 1000) continue;
    const originalLanguage = a.originalLanguage || null;
    const last = Number(a.lastChapter);
    items.push({
      mal_id: workId, malId: workId, workId,
      mangaDexId: m.id, id: m.id,
      title: titles.primary,
      title_english: titles.primary,
      title_synonyms: titles.all,
      countryOfOrigin: originalLanguage === 'ko' ? 'KR' : (originalLanguage === 'zh' || originalLanguage === 'zh-hk') ? 'CN' : (originalLanguage === 'ja' ? 'JP' : null),
      _country: originalLanguage === 'ko' ? 'KR' : (originalLanguage === 'zh' || originalLanguage === 'zh-hk') ? 'CN' : null,
      images: file ? (() => {
        const url = mdCoverUrl(m.id, file);
        return { jpg: { large_image_url: url, image_url: url }, webp: { large_image_url: url, image_url: url } };
      })() : { jpg: {}, webp: {} },
      latestChapter: Number.isFinite(last) && last > 0 ? String(last) : null,
      releaseChapter: Number.isFinite(last) && last > 0 ? String(last) : null,
      chapters: Number.isFinite(last) && last > 0 ? last : null,
      releasedAt: updated,
      year: a.year || null,
      status: a.status || null,
      ...contentFlags(a),
      description: a.description?.en || Object.values(a.description || {})[0] || null,
      type: originalLanguage === 'ko' ? 'Manhwa' : (originalLanguage === 'zh' || originalLanguage === 'zh-hk') ? 'Manhua' : 'Manga',
      score: null,
      _fallback: true,
    });
  }
  return { items, hasNext: false };
}

/** Rating and genre names, so the content filter can judge a feed row. */
function contentFlags(attrs = {}) {
  return {
    contentRating: attrs.contentRating || null,
    genres: (attrs.tags || [])
      .filter((tag) => tag.attributes?.group === 'genre')
      .map((tag) => tag.attributes?.name?.en)
      .filter(Boolean),
  };
}

/** English/primary title plus every known title for a MangaDex manga object. */
export function mangaTitles(attrs = {}) {
  const t = attrs.title || {};
  const alt = attrs.altTitles || [];
  const altEn = alt.map(o => o.en).find(Boolean);
  const primary = t.en || altEn || Object.values(t)[0] || alt.flatMap(o => Object.values(o || {}))[0] || 'Untitled';
  const all = [...new Set([t.en, ...Object.values(t), ...alt.flatMap(o => Object.values(o || {}))].filter(Boolean))];
  return { primary, all };
}

export function mdCoverUrl(mangaId, fileName, size = 512) {
  return `https://uploads.mangadex.org/covers/${mangaId}/${fileName}${size ? `.${size}.jpg` : ''}`;
}

/** Normalise a MangaDex manga record to the AniList/Jikan shape the app uses. */
function mapMangaDexManga(m, coverFile) {
  if (!m) return null;
  const a = m.attributes || {};
  const titles = mangaTitles(a);
  const cover = coverFile ? mdCoverUrl(m.id, coverFile) : null;
  const originalLanguage = a.originalLanguage || null;
  const country = originalLanguage === 'ko' ? 'KR' : (originalLanguage === 'zh' || originalLanguage === 'zh-hk') ? 'CN' : (originalLanguage === 'ja' ? 'JP' : null);
  const isAdult = ['erotica', 'pornographic'].includes(a.contentRating);
  return {
    id: m.id,
    mangaDexId: m.id,
    workId: mangaDexWorkId(m.id),
    title: titles.primary,
    title_english: titles.primary,
    title_romaji: Object.values(a.title || {})[0] || null,
    title_japanese: a.title?.ja || null,
    title_synonyms: titles.all.filter(t => t !== titles.primary),
    altTitles: titles.all,
    description: a.description?.en || Object.values(a.description || {})[0] || null,
    coverImage: { extraLarge: cover, large: cover, medium: cover },
    bannerImage: null,
    countryOfOrigin: country,
    _country: country,
    status: a.status || null,
    year: a.year || null,
    chapters: a.lastChapter ? Number(a.lastChapter) || null : null,
    volumes: a.volumes ? Number(a.volumes) || null : null,
    genres: (a.tags || [])
      .filter(t => t.attributes?.group === 'genre')
      .map(t => t.attributes?.name?.en)
      .filter(Boolean),
    averageScore: null,
    isAdult,
    type: originalLanguage === 'ko' ? 'Manhwa' : (originalLanguage === 'zh' || originalLanguage === 'zh-hk') ? 'Manhua' : 'Manga',
    format: 'MANGA',
  };
}

/** One MangaDex work by UUID (cover + synopsis + counts), for the md: detail page. */
export async function getMangaDexManga(mangaId) {
  const json = await mdFetchJson(`${BASE}/manga/${mangaId}?includes[]=cover_art`);
  const m = json?.data;
  if (!m) return null;
  const coverFile = (m.relationships || []).find(r => r.type === 'cover_art')?.attributes?.fileName || null;
  return mapMangaDexManga(m, coverFile);
}

/** Batch lookup used by the library refresher (md:<uuid> items only). */
export async function getMangaDexMangaMany(ids = []) {
  const out = new Map();
  const clean = [...new Set(ids.filter(Boolean))];
  for (let i = 0; i < clean.length; i += 100) {
    const chunk = clean.slice(i, i + 100);
    try {
      const json = await mdFetchJson(`${BASE}/manga?limit=100&${chunk.map(id => `ids[]=${id}`).join('&')}`);
      for (const m of (json?.data || [])) out.set(m.id, m);
    } catch { /* keep existing data for this chunk */ }
  }
  return out;
}


// ─── Arabic + English chapters with scanlation groups ────────────────────────

/**
 * Find the MangaDex entry for a work. Prefers the result whose MyAnimeList
 * link matches the work's MAL id, so similarly named series are not confused.
 */
// Loose title normalisation for a same-work sanity check: lowercase, strip
// punctuation/diacritics-ish noise, collapse whitespace. Two titles that
// normalise to the same string (or one containing the other, for subtitle
// differences like "Season 2" or a colon suffix) are almost certainly the
// same work; this is deliberately looser than an exact match but still
// rejects a same-genre-different-series mismatch.
function normTitle(s) {
  return String(s || '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
    .replace(/\s+/g, ' ');
}

function candidateTitles(m) {
  const t = m?.attributes?.title || {};
  const alt = m?.attributes?.altTitles || [];
  return [...Object.values(t), ...alt.flatMap(o => Object.values(o || {}))].filter(Boolean);
}

function sameWork(candidate, searchedTitles) {
  const cTitles = candidateTitles(candidate).map(normTitle).filter(Boolean);
  if (!cTitles.length) return false;
  for (const raw of searchedTitles) {
    const s = normTitle(raw);
    if (!s || s.length < 2) continue;
    for (const c of cTitles) {
      if (c === s || c.includes(s) || s.includes(c)) return true;
    }
  }
  return false;
}

export async function findMangaDexForMal(malId, titles = [], { aniListId = null } = {}) {
  const titleList = titles.filter(Boolean);
  const tried = new Set();
  for (const t of titleList) {
    const key = t.toLowerCase().trim();
    if (tried.has(key)) continue;
    tried.add(key);
    const url = `${BASE}/manga?title=${encodeURIComponent(t)}&limit=10&order[relevance]=desc`
      + `&contentRating[]=safe&contentRating[]=suggestive${canViewAdult() ? '&contentRating[]=erotica' : ''}`;
    let json;
    try { json = await mdFetchJson(url); } catch { continue; }
    const list = json.data || [];
    const exact = list.find((m) => {
      const links = m.attributes?.links || {};
      return (malId && String(links.mal || '') === String(malId))
        || (aniListId && String(links.al || '') === String(aniListId));
    });
    if (exact) return exact;
    // No MAL-linked result -- MangaDex's own relevance ranking is not proof
    // of a correct match (a common/short title can rank an unrelated work
    // first), so only accept the top hit if its title actually matches the
    // one we searched for. The loose substring check in sameWork() is unsafe
    // for erotica-rated results specifically: adult parody doujin routinely
    // reuse a mainstream series' exact name inside a longer title (e.g. an
    // erotica work titled "<Series> Ero Special"), so without this filter,
    // unlocking +18 content could silently swap a normal work's chapter list
    // for an unrelated adult doujin's. Erotica candidates are only ever
    // trusted via the exact MAL-id match above, never via this loose check.
    const nonErotica = list.filter(m => m.attributes?.contentRating !== 'erotica');
    const plausible = nonErotica.find(m => sameWork(m, titleList));
    if (plausible) return plausible;
    // No verified match in this query: try the next known title. Returning
    // rank #1 here used to attach a completely different work's chapters.
  }
  // Last resort: a dedicated search on the primary title, still gated by
  // the same title-similarity check -- never trust rank #1 blindly, that's
  // how a work ends up showing another work's chapters entirely. Not adult-
  // content-rating-widened, so no erotica-vs-mainstream filtering is needed
  // here.
  try {
    const json = await mdFetchJson(`${BASE}/manga?title=${encodeURIComponent(titleList[0] || '')}&limit=5&order[relevance]=desc`);
    const list = json.data || [];
    return list.find((m) => {
      const links = m.attributes?.links || {};
      if (malId && String(links.mal || '') === String(malId)) return true;
      if (aniListId && String(links.al || '') === String(aniListId)) return true;
      return sameWork(m, titleList);
    }) || null;
  } catch { return null; }
}

/**
 * A non-Arabic/non-English language that MangaDex actually has for this work.
 * Used when a title has no readable ar/en upload (licensed titles often do):
 * the reader can still show real pages, translated in-art into Arabic.
 */
const EXTRA_LANGS = ['pt-br', 'es-la', 'es', 'fr', 'ru', 'id', 'it', 'de', 'tr', 'vi', 'pl', 'uk', 'zh', 'zh-hk', 'ja', 'ko'];
export function pickExtraLang(match) {
  const have = new Set(match?.attributes?.availableTranslatedLanguages || []);
  for (const l of EXTRA_LANGS) if (have.has(l)) return l;
  return null;
}

/**
 * Every Arabic and English chapter of a manga, newest first, normalised:
 * { id, chapter, num, title, lang, group, publishAt, pages, externalUrl }.
 * One entry per (chapter number, language) — the most recent upload wins.
 */
export async function getMangaDexChaptersAll(mangaId, langs = ['ar', 'en']) {
  const all = [];
  let offset = 0;
  const lq = langs.map(l => `translatedLanguage[]=${l}`).join('&');
  for (let page = 0; page < 60; page++) {
    const url = `${BASE}/manga/${mangaId}/feed?limit=500&offset=${offset}&${lq}&order[chapter]=desc&order[publishAt]=desc`
      + `&includes[]=scanlation_group&contentRating[]=safe&contentRating[]=suggestive${canViewAdult() ? '&contentRating[]=erotica' : ''}`;
    let json = null;
    for (let attempt = 0; attempt < 3 && !json; attempt++) {
      try { json = await mdFetchJson(url); } catch (e) {
        if (attempt === 2) { if (all.length) break; throw e; }
        await new Promise(r => setTimeout(r, 800 * (attempt + 1)));
      }
    }
    if (!json) break;
    const batch = json.data || [];
    all.push(...batch);
    offset += batch.length;
    if (!batch.length || offset >= (json.total ?? 0)) break;
    await new Promise(r => setTimeout(r, 250));
  }
  // One entry per (chapter number, language). A readable upload always beats
  // an external-link-only entry; otherwise the most recent upload wins.
  const best = new Map();
  for (const ch of all) {
    const a = ch.attributes || {};
    const key = `${a.chapter ?? 'oneshot'}|${a.translatedLanguage}`;
    const readable = (a.pages || 0) > 0 && !a.externalUrl;
    const cur = best.get(key);
    if (cur && (cur.readable || !readable)) continue;
    best.set(key, { ch, readable });
  }
  const out = [];
  for (const { ch } of best.values()) {
    const a = ch.attributes || {};
    const group = (ch.relationships || []).find(r => r.type === 'scanlation_group')?.attributes?.name || null;
    out.push({
      id: ch.id,
      chapter: a.chapter ?? null,
      num: a.chapter != null ? parseFloat(a.chapter) : null,
      title: a.title || '',
      lang: a.translatedLanguage,
      group,
      publishAt: a.publishAt || a.readableAt || null,
      pages: a.pages || 0,
      externalUrl: a.externalUrl || null,
    });
  }
  return out.sort((x, y) => ((y.num ?? -1) - (x.num ?? -1)) || String(y.publishAt).localeCompare(String(x.publishAt)));
}

const PAGE_CACHE_TTL = 10 * 60 * 1000;
const pageCache = new Map();
const pagePending = new Map();

function rememberPages(key, pages) {
  pageCache.delete(key);
  pageCache.set(key, { at: Date.now(), pages });
  while (pageCache.size > 24) pageCache.delete(pageCache.keys().next().value);
  return pages;
}

/** Page URLs for a chapter (full quality or data-saver). */
export async function getChapterPages(chapterId, saver = false) {
  const key = `${chapterId}:${saver ? 'saver' : 'data'}`;
  const cached = pageCache.get(key);
  if (cached && Date.now() - cached.at <= PAGE_CACHE_TTL) return cached.pages;
  if (cached) pageCache.delete(key);
  if (pagePending.has(key)) return pagePending.get(key);
  const task = (async () => {
    const json = await mdFetchJson(`${BASE}/at-home/server/${chapterId}`);
    if (!json.chapter) return [];
    const { baseUrl, chapter: { hash, data, dataSaver } } = json;
    const pages = saver
      ? (dataSaver || []).map(f => `${baseUrl}/data-saver/${hash}/${f}`)
      : (data || []).map(f => `${baseUrl}/data/${hash}/${f}`);
    return rememberPages(key, pages);
  })().finally(() => pagePending.delete(key));
  pagePending.set(key, task);
  return task;
}

/** Warm page URLs without opening the reader. */
export function prefetchChapterPages(chapterId, saver = false) {
  if (!chapterId) return Promise.resolve([]);
  return getChapterPages(chapterId, saver).catch(() => []);
}

/** Decode the first pages now so the reader has pixels ready on its first paint. */
export function warmChapterPages(pages = [], count = 2) {
  if (typeof Image === 'undefined') return;
  for (const src of pages.slice(0, Math.max(0, count))) {
    const img = new Image();
    img.decoding = 'async';
    img.src = src;
  }
}
