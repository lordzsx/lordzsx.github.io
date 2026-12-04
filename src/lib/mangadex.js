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
async function mdFetchJson(url) {
  const once = async () => {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
    try {
      const res = await fetch(url, { signal: ctrl.signal });
      if (!res.ok) throw new Error(`MangaDex HTTP ${res.status}`);
      return await res.json();
    } finally {
      clearTimeout(timer);
    }
  };
  try { return await once(); } catch { return await once(); }
}

/** Search for a manga by title — returns best match or null */
export async function searchMangaDex(title) {
  const url = `${BASE}/manga?title=${encodeURIComponent(title)}&limit=5&availableTranslatedLanguage[]=en&order[relevance]=desc`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`MangaDex search failed: ${res.status}`);
  const json = await res.json();
  return json.data?.[0] || null;
}

/** Get full chapter list (all pages, deduplicated, sorted by chapter number) */
export async function getMangaDexChapters(mangaId) {
  const all = [];
  let offset = 0;
  let total = null; // will be set from first response

  while (true) {
    const url = `${BASE}/manga/${mangaId}/feed?limit=100&offset=${offset}&translatedLanguage[]=en&order[chapter]=asc&contentRating[]=safe&contentRating[]=suggestive`;
    const res = await fetch(url);
    if (!res.ok) throw new Error(`MangaDex feed failed: ${res.status}`);
    const json = await res.json();

    const batch = json.data || [];
    if (batch.length === 0) break;

    all.push(...batch);

    // MangaDex returns total at top level
    if (total === null) total = json.total ?? batch.length;

    if (all.length >= total || batch.length < 100) break;
    offset += 100;
    await new Promise(r => setTimeout(r, 300));
  }

  // Deduplicate by chapter number — keep first occurrence (allow null = oneshots)
  const seen = new Set();
  return all.filter(ch => {
    const num = ch.attributes?.chapter ?? 'oneshot';
    if (seen.has(num)) return false;
    seen.add(num);
    return true;
  });
}

/** Get full-res page image URLs for a chapter */
export async function getMangaDexPages(chapterId) {
  const res = await fetch(`${BASE}/at-home/server/${chapterId}`);
  if (!res.ok) throw new Error(`MangaDex pages failed: ${res.status}`);
  const json = await res.json();
  if (!json.chapter) return [];
  const { baseUrl, chapter: { hash, data } } = json;
  return data.map(file => `${baseUrl}/data/${hash}/${file}`);
}

/** Data-saver (compressed) page URLs — fallback for slow connections */
export async function getMangaDexPagesSaver(chapterId) {
  const res = await fetch(`${BASE}/at-home/server/${chapterId}`);
  if (!res.ok) throw new Error(`MangaDex pages failed: ${res.status}`);
  const json = await res.json();
  if (!json.chapter) return [];
  const { baseUrl, chapter: { hash, dataSaver } } = json;
  return (dataSaver || []).map(file => `${baseUrl}/data-saver/${hash}/${file}`);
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