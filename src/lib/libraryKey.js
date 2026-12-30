/**
 * How a work is recognised in the library. Catalogue lists name one work
 * "mal:5114", older rows "mal_5114" and most rows just "5114": all are the same
 * work and must give the same key.
 */
export function normalizeLibraryId(id) {
  return String(id ?? '').trim().replace(/^mal[:_]/, '');
}

export function libraryKey(section, id) {
  const clean = normalizeLibraryId(id);
  const kind = String(section || '').toLowerCase();
  const bucket = kind === 'manga' || kind === 'manhwa' || kind === 'manhua' ? 'manga' : 'anime';
  return clean ? `${bucket}:${clean}` : '';
}

/**
 * The library entry of a work, by any name the card knows it under: a chapter
 * feed may call it "md:..." while the library saved its MyAnimeList number.
 */
export function findLibraryEntry(index, section, id, item = null) {
  const names = [
    id, item?.mal_id, item?.malId, item?.workId,
    item?.aniListId && `al:${item.aniListId}`,
    item?.mangaDexId && `md:${item.mangaDexId}`,
  ];
  for (const name of names) {
    const entry = name ? index.get(libraryKey(section, name)) : null;
    if (entry) return entry;
  }
  return null;
}
