/**
 * MangaDex API — Chapter retrieval for Manga/Manhwa/Manhua
 * Provides: title search, chapter list, page URLs
 */

import { canViewAdult } from './contentFilter';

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
 * Recently-published manga chapters (verified) — for the "Most Recent" feed.
 * Ordered by publish time desc, one card per work (most recent chapter kept),
 * with the real chapter number that just released. Only works carrying a MAL
 * id are returned (the app routes detail pages by MAL id), and content is
 * limited to safe/suggestive English scanlations. Never guesses a chapter
 * number — the value comes straight from MangaDex's chapter record.
 */
export async function recentMangaChapters(perPage = 24, page = 1) {
  const limit = 100; // wide window; dedup by manga to one card per work
  const offset = (page - 1) * limit;
  const url = `${BASE}/chapter?limit=${limit}&offset=${offset}&order[publishAt]=desc&translatedLanguage[]=en&contentRating[]=safe&contentRating[]=suggestive&includes[]=manga`;
  let json;
  try {
    json = await mdFetchJson(url);
  } catch {
    throw new Error('تعذّر تحميل الفصول من MangaDex — تحقق من الاتصال ثم أعد المحاولة');
  }

  const order = []; // mangaId (most recent first, deduped)
  const meta = new Map(); // mangaId -> { malId, title, latestChapter, originalLanguage }
  for (const ch of (json.data || [])) {
    const manga = (ch.relationships || []).find(r => r.type === 'manga');
    if (!manga) continue;
    const mangaId = manga.id;
    if (meta.has(mangaId)) continue; // one card per work
    const malId = manga.attributes?.links?.mal;
    if (!malId) continue; // app routes to MAL-based detail pages
    const title = manga.attributes?.title?.en
      || Object.values(manga.attributes?.title || {})[0]
      || (manga.attributes?.altTitles || []).map(o => o.en || Object.values(o)[0]).find(Boolean)
      || 'Untitled';
    meta.set(mangaId, {
      malId,
      title,
      latestChapter: ch.attributes?.chapter || null,
      originalLanguage: manga.attributes?.originalLanguage,
    });
    order.push(mangaId);
    if (order.length >= perPage) break;
  }

  // Batch-fetch cover filenames for the collected manga (single request).
  const coverMap = new Map();
  if (order.length) {
    try {
      const coverUrl = `${BASE}/cover?limit=100&${order.map(id => `manga[]=${id}`).join('&')}`;
      const cjson = await mdFetchJson(coverUrl);
      for (const c of (cjson.data || [])) {
        const mid = (c.relationships || []).find(r => r.type === 'manga')?.id;
        if (mid) coverMap.set(mid, c.attributes?.fileName);
      }
    } catch {}
  }

  const items = order.map(mangaId => {
    const m = meta.get(mangaId);
    const coverFile = coverMap.get(mangaId);
    const coverUrl = coverFile
      ? `https://uploads.mangadex.org/covers/${mangaId}/${coverFile}.512.jpg`
      : null;
    return {
      mal_id: m.malId,
      id: mangaId,
      title: m.title,
      images: coverUrl
        ? { jpg: { large_image_url: coverUrl, image_url: coverUrl }, webp: { large_image_url: coverUrl, image_url: coverUrl } }
        : { jpg: {}, webp: {} },
      latestChapter: m.latestChapter,
      type: m.originalLanguage === 'ko' ? 'Manhwa' : m.originalLanguage === 'zh' ? 'Manhua' : 'Manga',
      score: null,
    };
  });

  const hasNext = (json.data || []).length >= limit;
  return { items, hasNext };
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

export async function findMangaDexForMal(malId, titles = []) {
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
    const exact = malId ? list.find(m => String(m.attributes?.links?.mal || '') === String(malId)) : null;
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
    if (!malId && nonErotica[0]) return nonErotica[0];
  }
  // Last resort: a dedicated search on the primary title, still gated by
  // the same title-similarity check -- never trust rank #1 blindly, that's
  // how a work ends up showing another work's chapters entirely. Not adult-
  // content-rating-widened, so no erotica-vs-mainstream filtering is needed
  // here.
  try {
    const json = await mdFetchJson(`${BASE}/manga?title=${encodeURIComponent(titleList[0] || '')}&limit=5&order[relevance]=desc`);
    const list = json.data || [];
    return list.find(m => sameWork(m, titleList)) || null;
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
  for (let page = 0; page < 30; page++) {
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
      num: a.chapter != null ? parseFloat(a.chapter) : -1,
      title: a.title || '',
      lang: a.translatedLanguage,
      group,
      publishAt: a.publishAt || a.readableAt || null,
      pages: a.pages || 0,
      externalUrl: a.externalUrl || null,
    });
  }
  return out.sort((x, y) => (y.num - x.num) || String(y.publishAt).localeCompare(String(x.publishAt)));
}

/** Page URLs for a chapter (full quality or data-saver). */
export async function getChapterPages(chapterId, saver = false) {
  const json = await mdFetchJson(`${BASE}/at-home/server/${chapterId}`);
  if (!json.chapter) return [];
  const { baseUrl, chapter: { hash, data, dataSaver } } = json;
  return saver
    ? (dataSaver || []).map(f => `${baseUrl}/data-saver/${hash}/${f}`)
    : (data || []).map(f => `${baseUrl}/data/${hash}/${f}`);
}
