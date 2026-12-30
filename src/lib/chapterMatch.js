/**
 * Which MangaDex entry is this work, and which chapters fill its gaps.
 * Pure, so both rules can be tested without the network.
 */

/** Letters and digits only, so punctuation and case never decide a match. */
export function normTitle(value) {
  return String(value || '')
    .toLowerCase()
    .normalize('NFKC')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

function titlesOf(entry) {
  const { title = {}, altTitles = [] } = entry?.attributes || {};
  return [...Object.values(title), ...altTitles.flatMap((t) => Object.values(t || {}))].map(normTitle).filter(Boolean);
}

/**
 * The entry linked to this MAL or AniList id, or else one with exactly the same
 * title. "Contains the title" is not enough: it showed the chapters of a spin-off
 * or of an unrelated work. An entry linked to another id is another work.
 */
export function pickMangaDexMatch(list = [], { malId = null, aniListId = null, titles = [] } = {}) {
  const ids = [['mal', malId], ['al', aniListId]].filter(([, id]) => id).map(([key, id]) => [key, String(id)]);
  const link = (entry, key) => String(entry?.attributes?.links?.[key] || '');
  const linked = list.filter((entry) => ids.some(([key, id]) => link(entry, key) === id));
  // A colour edition carries the same link as the work itself.
  if (linked.length) return linked.find((entry) => !titlesOf(entry).some((t) => /colou?r/.test(t))) || linked[0];
  const wanted = new Set(titles.map(normTitle).filter((t) => t.length > 1));
  return list.find((entry) => !ids.some(([key]) => link(entry, key)) && titlesOf(entry).some((t) => wanted.has(t))) || null;
}

export const isReadable = (chapter) => Number(chapter?.pages) > 0 && !chapter?.externalUrl;

/** True when some whole chapter up to `last` has no pages in these chapters. */
export function hasGaps(chapters = [], last = 0) {
  const have = new Set(chapters.filter(isReadable).map((c) => c.num));
  const highest = Math.max(Number(last) || 0, ...chapters.map((c) => Math.floor(c.num || 0)), 0);
  if (!highest) return !have.size;
  for (let n = 1; n <= highest; n += 1) if (!have.has(n)) return true;
  return false;
}

/** Readable chapters in other languages, one per number that `chapters` cannot open, by language order. */
export function fillGaps(chapters = [], others = [], languages = []) {
  const have = new Set(chapters.filter(isReadable).map((c) => c.num));
  const rank = (c) => { const i = languages.indexOf(c.lang); return i < 0 ? languages.length : i; };
  const best = new Map();
  for (const c of others) {
    if (!isReadable(c) || c.num == null || have.has(c.num)) continue;
    const current = best.get(c.num);
    if (!current || rank(c) < rank(current)) best.set(c.num, c);
  }
  return [...chapters, ...best.values()];
}
