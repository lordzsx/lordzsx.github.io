/**
 * Source selection helpers shared by the episode/chapter lists and the
 * automatic resolver. Arabic is the default language: an Arabic source is
 * always tried before an English one, then the source's own priority decides.
 */

export function langRank(lang, prefer = 'ar') {
  const value = String(lang || '').toLowerCase();
  if (!value) return 2;
  if (value.startsWith(prefer)) return 0;
  if (prefer === 'ar' && value.startsWith('en')) return 1;
  if (prefer === 'en' && value.startsWith('ar')) return 1;
  return 2;
}

export function orderSources(sources = [], prefer = 'ar') {
  return [...sources].sort((a, b) => (
    langRank(a?.lang, prefer) - langRank(b?.lang, prefer)
    || (a?.priority || 99) - (b?.priority || 99)
  ));
}

/** number → { group, chapter } using the first source in language order. */
export function sourceChapterMap(groups = [], prefer = 'ar') {
  const map = new Map();
  const sorted = [...groups].sort((a, b) => (
    langRank(a.source?.lang, prefer) - langRank(b.source?.lang, prefer)
    || (a.source?.priority || 99) - (b.source?.priority || 99)
  ));
  for (const group of sorted) {
    for (const chapter of group.chapters || []) {
      const number = Number(chapter?.number);
      if (!Number.isFinite(number) || map.has(number)) continue;
      map.set(number, { group, chapter });
    }
  }
  return map;
}

export function sourceForChapter(groups = [], number, prefer = 'ar') {
  return sourceChapterMap(groups, prefer).get(Number(number)) || null;
}

export function sourceNamesFor(groups = [], number, prefer = 'ar') {
  const wanted = Number(number);
  return groups
    .filter((group) => (group.chapters || []).some((chapter) => Number(chapter.number) === wanted))
    .sort((a, b) => (
      langRank(a.source?.lang, prefer) - langRank(b.source?.lang, prefer)
      || (a.source?.priority || 99) - (b.source?.priority || 99)
    ))
    .map((group) => group.source?.name)
    .filter(Boolean);
}

/** All sources that carry one chapter number, in reading-preference order. */
export function sourceOptionsForChapter(groups = [], number, prefer = 'ar') {
  const wanted = Number(number);
  if (!Number.isFinite(wanted)) return [];
  return groups
    .map((group) => ({
      group,
      chapter: (group.chapters || []).find((chapter) => Number(chapter.number) === wanted),
    }))
    .filter((item) => item.chapter)
    .sort((a, b) => (
      langRank(a.group.source?.lang, prefer) - langRank(b.group.source?.lang, prefer)
      || (a.group.source?.priority || 99) - (b.group.source?.priority || 99)
    ));
}
