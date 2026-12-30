/** The rules of the chapter check, without network or database, so they can be tested. */
export const norm = (s) => String(s || '').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');

/** Highest chapter per library key in a MangaDex chapter feed: { key: number }. */
export function newestByWork(feed = []) {
  const out = new Map();
  for (const chapter of feed) {
    const number = parseFloat(chapter.attributes?.chapter);
    if (!Number.isFinite(number)) continue;
    const manga = (chapter.relationships || []).find((r) => r.type === 'manga');
    if (!manga) continue;
    const links = manga.attributes?.links || {};
    for (const key of [links.mal && String(links.mal), links.al && `al:${links.al}`, `md:${manga.id}`]) {
      if (key && number > (out.get(key) ?? -1)) out.set(key, number);
    }
  }
  return out;
}

/** A new number worth keeping. A leap of hundreds is a typing mistake at the source, not a release. */
export function isRise(known, found) {
  const before = Number(known) || 0;
  const now = Number(found) || 0;
  return now > before && now < 10000 && (!before || now - before <= 100);
}

/** The MangaUpdates series with exactly one of these titles; novels never count. */
export function pickSeries(results = [], titles = []) {
  const wanted = new Set(titles.map(norm).filter(Boolean));
  const hit = results.find((r) => !/novel/i.test(r.record?.type || '')
    && [r.record?.title, r.hit_title].some((name) => wanted.has(norm(name))));
  return hit?.record?.series_id || null;
}

export function pushPayload(row, number, lang) {
  const url = `${row.path}${row.path.includes('?') ? '&' : '?'}chapter=${number}`;
  return {
    title: row.title,
    body: lang === 'en' ? `Chapter ${number} is out` : `صدر الفصل ${number}`,
    image: row.cover || undefined,
    // Same tag as the in-app alert, so one chapter is one notification.
    tag: `manga_${row.work_key}_${number}`,
    data: { url, path: url },
  };
}
