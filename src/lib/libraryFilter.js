import { GENRES, itemHasGenre } from './genres';
import { seasonOf, statusBucket } from './filterMatch';

/** Client-side filtering of library items by the unified filter value. */
export function libraryMatches(item, v) {
  if (v.types?.length && !v.types.includes(item.type)) return false;
  if (v.status && statusBucket(item.airingStatus || item.status) !== v.status) return false;
  if (v.minScore) { const s = parseFloat(item.score); if (!(s >= parseFloat(v.minScore))) return false; }
  if (v.season) {
    const raw = item.releaseDate || item.release_date || item.aired?.from || item.createdAt || '';
    if (seasonOf(raw) !== v.season) return false;
  }
  if (v.year) {
    // item.notes is the user's own freeform personal note (see AddItemModal) --
    // it has nothing to do with release year and must never be searched as a
    // fallback here, or an unrelated number in a note (an episode count, a
    // date the user watched it) could falsely match a year filter.
    const raw = item.year || item.release_date || item.releaseDate || '';
    const y = String(raw).match(/\d{4}/)?.[0] || '';
    if (!y || y !== String(v.year)) return false;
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
