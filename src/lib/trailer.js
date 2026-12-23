const cache = new Map();
const TTL = 24 * 60 * 60 * 1000;

const PROMO_RE = /(?:عرض\s+دعائي|إعلان|اعلان|تشويقي|تريلر|تريل|trailer|teaser|promo|first\s+look|reveals?\s+trailer)/i;

export function isPromoNews(article) {
  return Boolean(article?.trailer?.id || article?.trailer_url || article?.youtube_id
    || PROMO_RE.test(`${article?.headline || ''} ${article?.summary || ''}`));
}

export function youtubeIdFrom(value) {
  const raw = String(value || '').trim();
  if (!raw) return '';
  if (/^[\w-]{11}$/.test(raw)) return raw;
  const match = raw.match(/(?:youtu\.be\/|youtube(?:-nocookie)?\.com\/(?:watch\?v=|embed\/|shorts\/))([\w-]{11})/i);
  return match?.[1] || '';
}

/** AniList's official trailer for a work, used by news cards and film pages. */
export async function getWorkTrailer(malId, type = 'anime') {
  const id = Number(malId);
  if (!Number.isInteger(id) || id <= 0) return null;
  const key = `${type}:${id}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < TTL) return hit.value;
  const query = `{ Media(idMal:${id}, type:${type === 'manga' ? 'MANGA' : 'ANIME'}){ trailer{ id site thumbnail } } }`;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 6000);
  try {
    const res = await fetch('https://graphql.anilist.co', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ query }),
      signal: ctrl.signal,
    });
    if (!res.ok) return null;
    const trailer = (await res.json())?.data?.Media?.trailer;
    const value = trailer?.site?.toLowerCase() === 'youtube' && trailer.id
      ? { youtubeId: trailer.id, thumbnail: trailer.thumbnail || `https://i.ytimg.com/vi/${trailer.id}/hqdefault.jpg` }
      : null;
    cache.set(key, { at: Date.now(), value });
    return value;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/** Resolve the best in-app trailer for a news article without inventing one. */
export async function getNewsTrailer(article) {
  const direct = youtubeIdFrom(article?.trailer?.id || article?.youtube_id || article?.trailer_url);
  if (direct) return { youtubeId: direct, thumbnail: article?.trailer?.thumbnail || `https://i.ytimg.com/vi/${direct}/hqdefault.jpg` };
  if (article?.work?.malId) return getWorkTrailer(article.work.malId, article.work.type === 'manga' ? 'manga' : 'anime');
  return null;
}

/** Official link carried by the news item, when a publisher supplied one. */
export function getNewsOfficialUrl(article) {
  const raw = article?.official_url || article?.officialUrl || article?.game_url || article?.website;
  return /^https?:\/\//i.test(raw || '') ? raw : '';
}
