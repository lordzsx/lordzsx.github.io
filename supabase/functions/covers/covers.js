/**
 * Which covers a work has had, and which one is the newest. Pure, so the rules
 * can be tested without the network.
 *
 * A cover row: { url, source: 'anilist' | 'mangadex' | 'mal', volume, published_at, position }
 */
export const WORK_KEY = /^(anime|manga):(\d{1,9}|al:\d{1,9}|md:[0-9a-f-]{36})$/;
export const MD_FILE = /^https:\/\/uploads\.mangadex\.org\/covers\/([0-9a-f-]{36})\/([0-9a-f-]{36}\.(?:jpe?g|png|gif|webp))$/;

/** 'manga:al:123' -> { type: 'manga', malId: null, alId: 123, mdId: null } */
export function readKey(key) {
  if (!WORK_KEY.test(String(key || ''))) return null;
  const [type, a, b] = key.split(':');
  return { type, malId: b ? null : Number(a), alId: a === 'al' ? Number(b) : null, mdId: a === 'md' ? b : null };
}

/** The covers of the original edition; every edition when that one has none. */
export function mangaDexCovers(entries, originalLanguage) {
  const rows = (entries || []).map((entry) => {
    const a = entry?.attributes || {};
    const manga = (entry?.relationships || []).find((r) => r.type === 'manga')?.id;
    const volume = a.volume === null || a.volume === undefined || a.volume === '' ? null : Number(a.volume);
    return {
      url: `https://uploads.mangadex.org/covers/${manga}/${a.fileName}`, source: 'mangadex', locale: a.locale || null,
      volume: Number.isFinite(volume) ? volume : null, published_at: a.createdAt || null, position: 0,
    };
  }).filter((row) => MD_FILE.test(row.url));
  const own = rows.filter((row) => row.locale === originalLanguage);
  return own.length ? own : rows;
}

/** MyAnimeList lists its pictures oldest first and gives them no date. */
export function malPictures(list) {
  const urls = (list || []).map((p) => p?.jpg?.large_image_url || p?.webp?.large_image_url || p?.jpg?.image_url)
    .filter((url) => /^https:\/\/cdn\.myanimelist\.net\/images\//.test(String(url)));
  return [...new Set(urls)].map((url, position) => ({ url, source: 'mal', volume: null, published_at: null, position }));
}

const time = (value) => Date.parse(value || '') || 0;

/** Newest volume first. An old volume uploaded late must not pass for a new one. */
function newerVolume(a, b) {
  if ((a.volume === null) !== (b.volume === null)) return a.volume === null ? 1 : -1;
  return (b.volume ?? 0) - (a.volume ?? 0) || time(b.published_at) - time(a.published_at);
}

/**
 * Every cover, newest first; the first is the primary one.
 * AniList shows one cover at a time and no date, so `changedAt` is the moment
 * this system saw it change (null while it never has). A changed cover newer than
 * the last volume wins; otherwise the last volume does. Pictures of the
 * MyAnimeList gallery are never primary while an official cover is known: some
 * are disc sleeves or art, and none has a date.
 */
export function orderCovers(rows, { current = null, changedAt = null } = {}) {
  const volumes = rows.filter((r) => r.source === 'mangadex').sort(newerVolume);
  const now = rows.filter((r) => r.source === 'anilist' && r.url === current);
  const before = rows.filter((r) => r.source === 'anilist' && r.url !== current)
    .sort((a, b) => time(b.published_at) - time(a.published_at));
  const gallery = rows.filter((r) => r.source === 'mal').sort((a, b) => b.position - a.position);
  const currentFirst = !volumes.length || time(changedAt) > time(volumes[0].published_at);
  return currentFirst ? [...now, ...volumes, ...before, ...gallery] : [...volumes, ...now, ...before, ...gallery];
}

export const primaryCover = (rows, state) => orderCovers(rows, state)[0] || null;
