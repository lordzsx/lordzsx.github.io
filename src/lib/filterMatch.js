import { GENRES } from './genres';

/** Match a Jikan-shaped item (cards in Latest / Discover lists) against the unified filter value. */
export function matchesFilter(it, v) {
  if (!v) return true;
  if (v.types?.length) {
    const t = String(it.type || it.format || '').toLowerCase().replace(/\s+/g, '');
    if (!v.types.some(x => t === String(x).toLowerCase().replace(/\s+/g, ''))) return false;
  }
  if (v.minScore && !(Number(it.score) >= Number(v.minScore))) return false;
  if (v.year) {
    const y = it.year || new Date(it.aired?.from || it.published?.from || 0).getFullYear();
    if (String(y) !== String(v.year)) return false;
  }
  const ids = new Set([...(it.genres || []), ...(it.themes || []), ...(it.demographics || [])].map(g => g.mal_id ?? GENRES.find(x => x.en === g.name)?.id));
  if (v.genres?.length && !v.genres.every(id => ids.has(id))) return false;
  if (v.exclude?.length && v.exclude.some(id => ids.has(id))) return false;
  return true;
}
