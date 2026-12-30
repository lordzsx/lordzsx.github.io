/**
 * Official streaming/reading platform links for a work, from AniList's
 * externalLinks. These are links to the rights holder's own page; the app
 * never proxies or frames them.
 */
const cache = new Map();
const TTL = 24 * 60 * 60 * 1000;

export async function getOfficialPlatformLinks(malId, type = 'anime', { aniListId = null } = {}) {
  const lookup = malId ? `idMal:${Number(malId)}` : aniListId ? `id:${Number(aniListId)}` : '';
  if (!lookup) return [];
  const key = `${type}:${lookup}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < TTL) return hit.links;

  const query = `{ Media(${lookup}, type:${type === 'manga' ? 'MANGA' : 'ANIME'}){ externalLinks{ id url site type language icon color } } }`;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 5000);
  try {
    const res = await fetch('https://graphql.anilist.co', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ query }),
      signal: ctrl.signal,
    });
    if (!res.ok) throw new Error(`AniList HTTP ${res.status}`);
    const json = await res.json();
    const links = (json?.data?.Media?.externalLinks || [])
      .filter((l) => /^https?:\/\//i.test(l.url || ''))
      .filter((l) => l.type === 'STREAMING')
      .map((l) => ({ id: l.id, url: l.url, site: l.site || 'Official', label: l.site || 'Official', language: l.language || '', icon: l.icon || null, color: l.color || null }));
    cache.set(key, { at: Date.now(), links });
    return links;
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}
