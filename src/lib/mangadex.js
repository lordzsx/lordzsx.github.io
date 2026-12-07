/**
 * MangaDex API — Chapter retrieval for Manga/Manhwa/Manhua
 * Provides: title search, chapter list, page URLs
 */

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
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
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
export async function findMangaDexForMal(malId, titles = []) {
  const tried = new Set();
  const normalizeTitle = value => String(value || '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
  for (const t of titles.filter(Boolean)) {
    const key = t.toLowerCase().trim();
    if (tried.has(key)) continue;
    tried.add(key);
    const url = `${BASE}/manga?title=${encodeURIComponent(t)}&limit=10&order[relevance]=desc`
      + `&contentRating[]=safe&contentRating[]=suggestive&contentRating[]=erotica`;
    let json;
    try { json = await mdFetchJson(url); } catch { continue; }
    const list = json.data || [];
    const exact = malId ? list.find(m => String(m.attributes?.links?.mal || '') === String(malId)) : null;
    if (exact) return exact;
    const wanted = normalizeTitle(t);
    const exactTitle = list.find(m => {
      const attributes = m.attributes || {};
      const names = [
        ...Object.values(attributes.title || {}),
        ...(attributes.altTitles || []).flatMap(alias => Object.values(alias || {})),
      ];
      return names.some(name => normalizeTitle(name) === wanted);
    });
    if (exactTitle) return exactTitle;
    if (!malId && list[0]) return list[0];
  }
  // Never attach a similarly titled series when a MAL id was supplied.
  if (malId) return null;

  try {
    const json = await mdFetchJson(`${BASE}/manga?title=${encodeURIComponent(titles[0] || '')}&limit=1&order[relevance]=desc`);
    return json.data?.[0] || null;
  } catch { return null; }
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
  while (true) {
    const url = `${BASE}/manga/${mangaId}/feed?limit=500&offset=${offset}&${lq}&order[chapter]=desc&order[publishAt]=desc`
      + `&includes[]=scanlation_group&contentRating[]=safe&contentRating[]=suggestive&contentRating[]=erotica`;
    const json = await mdFetchJson(url);
    const batch = json.data || [];
    const total = Number(json.total);
    if (!batch.length) {
      if (Number.isFinite(total) && offset < total) {
        throw new Error('تعذّر تحميل قائمة الفصول كاملة من MangaDex');
      }
      break;
    }
    all.push(...batch);
    const nextOffset = offset + batch.length;
    if (nextOffset <= offset) throw new Error('تعذّر متابعة ترقيم الفصول من MangaDex');
    offset = nextOffset;
    if ((Number.isFinite(total) && offset >= total) || batch.length < 500) break;
    await new Promise(r => setTimeout(r, 250));
  }
  const seen = new Set();
  const out = [];
  for (const ch of all) {
    const a = ch.attributes || {};
    const key = `${a.chapter ?? 'oneshot'}|${a.translatedLanguage}`;
    if (seen.has(key)) continue;
    seen.add(key);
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
