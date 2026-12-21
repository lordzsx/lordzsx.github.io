// The true latest chapter number of a manga / manhwa / manhua:
// the highest of AniList's count, MangaUpdates' latest chapter (via our "mu"
// relay) and the newest chapter found on MangaDex. Cached on the device 30 min.
const URL = import.meta.env.VITE_SUPABASE_URL;
const ANON = import.meta.env.VITE_SUPABASE_ANON_KEY;
const TTL = 30 * 60 * 1000;

export async function latestChapterNumber({ malId, titles = [], year = null, anilistCount = 0, fresh = false }) {
  const key = `zord_latest_ch_${malId}`;
  try {
    const c = JSON.parse(localStorage.getItem(key) || 'null');
    if (!fresh && c && Date.now() - c.at < TTL) return Math.max(c.n || 0, anilistCount || 0);
  } catch { /* ignore */ }
  let mu = 0;
  try {
    const qs = new URLSearchParams();
    titles.filter(Boolean).slice(0, 3).forEach(t => qs.append('t', t));
    if (year) qs.set('y', String(year));
    const r = await fetch(`${URL}/functions/v1/mu?${qs}`, { headers: { apikey: ANON, Authorization: `Bearer ${ANON}` } });
    if (r.ok) mu = Number((await r.json())?.latest) || 0;
  } catch { /* offline: keep what we have */ }
  const n = Math.max(mu, anilistCount || 0);
  // Never cache a failed lookup as "0 chapters": the next visit must retry
  // MangaUpdates instead of showing a permanently short chapter list.
  if (n > 0) {
    try { localStorage.setItem(key, JSON.stringify({ n, at: Date.now() })); } catch { /* full */ }
  }
  return n;
}
