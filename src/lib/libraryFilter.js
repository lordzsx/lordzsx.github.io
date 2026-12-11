import { GENRES, itemHasGenre } from './genres';

/** Client-side filtering of library items by the unified filter value. */
export function libraryMatches(item, v) {
  if (v.types?.length && !v.types.includes(item.type)) return false;
  if (v.minScore) { const s = parseFloat(item.score); if (!(s >= parseFloat(v.minScore))) return false; }
  if (v.year) {
    const y = String(item.year || item.release_date || item.releaseDate || item.notes || '');
    if (!y.includes(v.year)) return false;
  }
  if (v.genres?.length) {
    const sel = GENRES.filter(g => v.genres.includes(g.id));
    if (!sel.every(g => itemHasGenre(item, g))) return false;
  }
  if (v.exclude?.length) {
    const sel = GENRES.filter(g => v.exclude.includes(g.id));
    if (sel.some(g => itemHasGenre(item, g))) return false;
  }
  return true;
}
