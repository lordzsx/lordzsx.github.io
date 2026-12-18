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
    // Items with no real air/publish date must never silently match a year
    // filter: new Date(0) (the old fallback) resolves to 1970, so an item
    // with no date data at all would wrongly match a "1970" filter.
    const from = it.aired?.from || it.published?.from;
    const y = it.year || (from ? new Date(from).getFullYear() : null);
    if (!y || String(y) !== String(v.year)) return false;
  }
  const ids = new Set([...(it.genres || []), ...(it.themes || []), ...(it.demographics || [])].map(g => g.mal_id ?? GENRES.find(x => x.en === g.name)?.id));
  if (v.genres?.length && !v.genres.every(id => ids.has(id))) return false;
  if (v.exclude?.length && v.exclude.some(id => ids.has(id))) return false;
  return true;
}
