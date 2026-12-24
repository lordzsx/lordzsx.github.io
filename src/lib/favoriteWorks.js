import { getSection } from './storage';

/** The favourites of one kind, shaped like library entries. */
export function favoriteWorks(section) {
  const library = new Map(getSection(section).map((it) => [String(it.malId || it.mal_id || ''), it]));
  return getSection('favorites')
    .filter((it) => it.type === section && it.originalId)
    .map((it) => {
      const id = String(it.originalId).replace(/^mal_/, '');
      const own = library.get(id) || {};
      return { ...own, ...it, status: own.status, type: it.kind || own.type, workId: id, malId: id };
    });
}
