// Character enrichment: merge Jikan (MAL ids, full voice cast) with AniList
// (wider relevance list, favourites) so every work shows as many characters as
// the two public catalogues know about. Cached for 6 hours to keep details fast.
import { jikanGet } from './jikan';
import { anilistFallback } from './anilist';

const TTL = 6 * 60 * 60 * 1000;
const mem = new Map();
const cacheKey = (type, malId) => `zord_chars_${type}_${malId}`;

function readCache(key) {
  if (mem.has(key)) return mem.get(key);
  try {
    const v = JSON.parse(localStorage.getItem(key) || 'null');
    if (v && Date.now() - v.at < TTL) { mem.set(key, v); return v; }
  } catch { /* ignore */ }
  return null;
}

function writeCache(key, data) {
  const v = { at: Date.now(), data };
  mem.set(key, v);
  try { localStorage.setItem(key, JSON.stringify(v)); } catch { /* full */ }
}

const nameKey = (c) => String(c?.character?.name || '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');

function mergeCharacters(...lists) {
  const byName = new Map();
  const add = (c, source) => {
    if (!c?.character?.name) return;
    const key = nameKey(c);
    const prev = byName.get(key);
    if (!prev) { byName.set(key, { ...c, _source: source }); return; }
    // Keep the richer MAL record, but fill holes from AniList.
    const preferred = source === 'jikan' ? { ...c } : { ...prev };
    const other = source === 'jikan' ? prev : c;
    preferred.favorites = Math.max(Number(preferred.favorites || 0), Number(other.favorites || 0)) || null;
    preferred.voice_actors = (preferred.voice_actors?.length ? preferred.voice_actors : other.voice_actors) || [];
    preferred.character = {
      ...other.character,
      ...preferred.character,
      images: preferred.character?.images?.jpg?.image_url ? preferred.character.images : (other.character?.images || preferred.character?.images),
    };
    preferred._source = preferred.character?.mal_id && !String(preferred.character.mal_id).startsWith('al-') ? 'jikan' : 'anilist';
    byName.set(key, preferred);
  };
  for (const c of lists[0] || []) add(c, 'jikan');
  for (const c of lists[1] || []) add(c, 'anilist');
  return [...byName.values()].sort((a, b) => {
    const role = (c) => (c.role === 'Main' ? 0 : 1);
    return role(a) - role(b) || Number(b.favorites || 0) - Number(a.favorites || 0);
  });
}

function withTimeout(promise, ms) {
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(null), ms);
    Promise.resolve(promise).then(
      value => { clearTimeout(timer); resolve(value); },
      () => { clearTimeout(timer); resolve(null); },
    );
  });
}

export async function getWorkCharacters(type, malId) {
  const kind = type === 'manga' ? 'manga' : 'anime';
  const key = cacheKey(kind, malId);
  const hit = readCache(key);
  if (hit) return hit.data;

  const [jikan, anilist] = await Promise.all([
    withTimeout(jikanGet(`/${kind}/${malId}/characters`, { allowFallback: false }), 6000),
    withTimeout(anilistFallback(`/${kind}/${malId}/characters`), 6000),
  ]);
  const jList = Array.isArray(jikan?.data) ? jikan.data : [];
  const aList = Array.isArray(anilist?.data) ? anilist.data : [];
  const merged = mergeCharacters(jList, aList);
  if (merged.length) writeCache(key, merged);
  return merged;
}
