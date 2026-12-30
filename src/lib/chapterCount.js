// The true latest chapter number of a manga / manhwa / manhua:
// the highest of AniList's count, MangaUpdates' latest chapter (via our "mu"
// relay), MAL's own count (Jikan), MangaDex's official last chapter, and
// Comix's newest chapter.
// Comix is usually ahead of MAL for ongoing manhwa/manhua, so it is the final
// source when the older APIs disagree. Cached on the device for 10 minutes.
import { latestComixChapter } from './comix.js';

const env = import.meta.env || {};
const URL = env.VITE_SUPABASE_URL;
const ANON = env.VITE_SUPABASE_ANON_KEY;
const TTL = 10 * 60 * 1000;
const JIKAN = 'https://api.jikan.moe/v4/manga/';

/** MAL's own published chapter count (Jikan). Quietly 0 when MAL has none. */
async function jikanChapters(malId) {
  if (!/^\d+$/.test(String(malId || ''))) return 0;
  try {
    const r = await fetch(`${JIKAN}${malId}`, { headers: { Accept: 'application/json' } });
    if (!r.ok) return 0;
    return Number((await r.json())?.data?.chapters) || 0;
  } catch {
    return 0;
  }
}

/** What a page should print: the stored count, or the fresher number when it is higher. */
export function displayChapterTotal(stored = 0, live = 0) {
  return Math.max(Number(stored) || 0, Number(live) || 0);
}

/** The Comix page for a work, so a chapter with no in-app source can still open. */
export async function latestChapterSource({ titles = [], year = null, fresh = false } = {}) {
  const info = await latestComixChapter({ titles, year, fresh }).catch(() => null);
  if (!info?.url) return null;
  return {
    number: Number(info.latest) || 0,
    url: info.url,
    title: info.title || '',
    status: info.status || null,
    type: info.type || null,
    updatedAt: Number(info.updatedAt) || null,
  };
}

/** The MangaUpdates page behind a stored number, by the same id or title it was asked with. */
export function chapterCountCredit(...keys) {
  for (const key of keys.filter(Boolean)) {
    try {
      const url = JSON.parse(localStorage.getItem(`zord_latest_ch_v2_${key}`) || 'null')?.mu;
      if (url) return url;
    } catch { /* unreadable entry */ }
  }
  return null;
}

/** Newest chapter on MangaUpdates and its page there, which their terms ask us to credit. */
export async function mangaUpdatesLatest(titles = [], year = null) {
  if (!URL || !ANON) return { latest: 0, url: null };
  const qs = new URLSearchParams();
  titles.filter(Boolean).slice(0, 4).forEach((t) => qs.append('t', t));
  if (year) qs.set('y', String(year));
  const r = await fetch(`${URL}/functions/v1/mu?${qs}`, {
    headers: { apikey: ANON, Authorization: `Bearer ${ANON}` },
  });
  if (!r.ok) return { latest: 0, url: null };
  const found = await r.json();
  return {
    latest: Number(found?.latest) || 0,
    // Their page addresses use the series id in base 36.
    url: found?.series_id ? `https://www.mangaupdates.com/series/${Number(found.series_id).toString(36)}` : null,
  };
}

export async function latestChapterNumber({
  malId,
  titles = [],
  year = null,
  anilistCount = 0,
  mangaDexLast = 0,
  fresh = false,
} = {}) {
  const key = `zord_latest_ch_v2_${malId || titles[0] || 'unknown'}`;
  try {
    const c = JSON.parse(localStorage.getItem(key) || 'null');
    if (!fresh && c && Date.now() - c.at < TTL) {
      return Math.max(c.n || 0, anilistCount || 0, mangaDexLast || 0);
    }
  } catch { /* ignore */ }

  let creditUrl = null;
  const [muResult, comixResult, jikanResult] = await Promise.allSettled([
    mangaUpdatesLatest(titles, year).then((found) => { creditUrl = found.url; return found.latest; }),
    latestComixChapter({ titles, year, fresh }).catch(() => null),
    jikanChapters(malId),
  ]);

  const mu = muResult.status === 'fulfilled' ? muResult.value : 0;
  const comix = comixResult.status === 'fulfilled' ? Number(comixResult.value?.latest) || 0 : 0;
  const jikan = jikanResult.status === 'fulfilled' ? Number(jikanResult.value) || 0 : 0;
  const n = Math.max(mu, comix, jikan, Number(anilistCount) || 0, Number(mangaDexLast) || 0);
  // Never cache a failed lookup as "0 chapters": the next visit must retry.
  if (n > 0) {
    try { localStorage.setItem(key, JSON.stringify({ n, at: Date.now(), mu: creditUrl })); } catch { /* full */ }
  }
  return n;
}
