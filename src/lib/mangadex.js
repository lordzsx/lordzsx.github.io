/**
 * MangaDex API — Chapter retrieval for Manga/Manhwa/Manhua
 * Provides: title search, chapter list, page URLs
 */

import { mangaDexWorkId } from './workId';
import { fillGaps, hasGaps, pickMangaDexMatch } from './chapterMatch.js';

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
  // A page is one whole window of chapters, and every work in it is returned:
  // the next page starts exactly where this one stopped.
  // Once page 1 has skipped over the scheduled-chapter block, later pages can
  // start near that boundary instead of re-walking it on every request.
  const offset = page <= 1
    ? 0
    : pastWindowStart + (page - 1) * limit;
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
    if (page <= 1) pastWindowStart = cursor;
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
    const latestChapter = a.chapter || null;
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
  }

  // Batch-fetch covers through /manga?ids[]=...&includes[]=cover_art.
  // The dedicated /cover endpoint silently truncates large manga[] lists,
  // which left most Latest chapter cards as letter placeholders.
  const coverMap = new Map();
  const chunks = [];
  for (let i = 0; i < order.length; i += 50) chunks.push(order.slice(i, i + 50));
  await Promise.all(chunks.map(async (chunk) => {
    try {
      const coverUrl = `${BASE}/manga?limit=100&includes[]=cover_art&${chunk.map(id => `ids[]=${id}`).join('&')}`;
      const cjson = await mdFetchJson(coverUrl);
      for (const m of (cjson.data || [])) {
        const file = (m.relationships || []).find(r => r.type === 'cover_art')?.attributes?.fileName;
        if (file) coverMap.set(m.id, file);
      }
    } catch { /* keep placeholders for this chunk */ }
  }));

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
 * rate-limited or empty this still fills the page. The number and the date come
 * from the uploaded chapter itself: the manga record only knows its last volume
 * and when somebody edited it.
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
  const ids = (json?.data || []).map((m) => m.attributes?.latestUploadedChapter).filter(Boolean);
  if (!ids.length) return { items, hasNext: false };
  const q = new URLSearchParams({ limit: '100', 'contentRating[]': 'safe' });
  q.append('contentRating[]', 'suggestive');
  for (const id of ids) q.append('ids[]', id);
  const uploaded = new Map(((await mdFetchJson(`${BASE}/chapter?${q.toString()}`))?.data || []).map((ch) => [ch.id, ch.attributes || {}]));
  for (const m of (json?.data || [])) {
    const a = m.attributes || {};
    const file = (m.relationships || []).find(r => r.type === 'cover_art')?.attributes?.fileName;
    const titles = mangaTitles(a);
    const malId = a.links?.mal ? String(a.links.mal) : null;
    const workId = malId || mangaDexWorkId(m.id);
    const chapter = uploaded.get(a.latestUploadedChapter);
    if (!chapter || !['ar', 'en'].includes(chapter.translatedLanguage)) continue;
    const updated = chapter.readableAt || chapter.publishAt || null;
    if (!updated || new Date(updated).getTime() > now) continue;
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
      latestChapter: chapter.chapter || null,
      releaseChapter: chapter.chapter || null,
      chapterTitle: chapter.title || '',
      chapterLang: chapter.translatedLanguage,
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
  return {
    ...mapMangaDexManga(m, coverFile),
    lastChapter: m.attributes?.lastChapter || null,
    availableTranslatedLanguages: m.attributes?.availableTranslatedLanguages || [],
  };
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
export async function findMangaDexForMal(malId, titles = [], { aniListId = null } = {}) {
  const wanted = [...new Set(titles.filter(Boolean).map((title) => String(title).trim()))];
  let failure = null;
  // 100 per search: a short title ("Berserk") is not among the first ten.
  for (const title of wanted.slice(0, 8)) {
    try {
      const json = await mdFetchJson(`${BASE}/manga?title=${encodeURIComponent(title)}&limit=100&order[relevance]=desc`
        + '&contentRating[]=safe&contentRating[]=suggestive');
      const match = pickMangaDexMatch(json?.data || [], { malId, aniListId, titles: wanted });
      if (match) return match;
    } catch (error) { failure = error; }
  }
  // "Could not ask" is not "does not exist": the page retries the first one.
  if (failure) throw failure;
  return null;
}

// Languages used for a chapter that has no Arabic or English pages: the reader
// can translate them inside the artwork.
const EXTRA_LANGS = ['pt-br', 'es-la', 'es', 'fr', 'ru', 'id', 'it', 'de', 'tr', 'vi', 'pl', 'uk', 'zh', 'zh-hk', 'ja', 'ko'];

/**
 * Every chapter of a MangaDex entry: Arabic and English first (handed to
 * `onFirst` at once), then other languages only for the numbers still missing.
 */
export async function getMangaDexChaptersFull(match, onFirst = null) {
  const chapters = await getMangaDexChaptersAll(match.id, ['ar', 'en']);
  const attributes = match.attributes || {};
  const have = new Set(attributes.availableTranslatedLanguages || []);
  const languages = EXTRA_LANGS.filter((lang) => have.has(lang));
  if (!languages.length || !hasGaps(chapters, attributes.lastChapter)) return chapters;
  if (chapters.length) onFirst?.(chapters);
  try {
    return fillGaps(chapters, await getMangaDexChaptersAll(match.id, languages), languages);
  } catch {
    return chapters;
  }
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
      + `&includes[]=scanlation_group&contentRating[]=safe&contentRating[]=suggestive`;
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
