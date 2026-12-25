/**
 * Full chapter lists with a real availability state per chapter.
 *
 * The app must always show the whole numbered run (1..latest), even when a
 * chapter cannot be opened in-app. Hiding those chapters made a 1,202-chapter
 * work look like a 149-chapter one. Each row therefore has exactly one state:
 *
 *   in-app      → pages exist and the Zord reader can open them
 *   official    → the publisher exposes an official chapter page
 *   unavailable → no licensed action yet (offer a notify option, never a dead end)
 */

export const CHAPTER_AVAILABILITY = Object.freeze({
  IN_APP: 'in-app',
  OFFICIAL: 'official',
  UNAVAILABLE: 'unavailable',
});

export const chapterNumber = (chapter) => {
  const raw = chapter?.num ?? chapter?.chapter;
  if (raw === null || raw === undefined || raw === '') return null;
  const n = Number(raw);
  return Number.isFinite(n) ? n : null;
};

export const sameChapterNumber = (a, b) => {
  if (a === null || a === undefined || a === '' || b === null || b === undefined || b === '') return false;
  const na = Number(a);
  const nb = Number(b);
  if (Number.isFinite(na) && Number.isFinite(nb)) return na === nb;
  return String(a) === String(b);
};

function availabilityOf(chapter) {
  if (Number(chapter?.pages) > 0 && !chapter?.externalUrl) return CHAPTER_AVAILABILITY.IN_APP;
  if (chapter?.externalUrl || chapter?.officialUrl) return CHAPTER_AVAILABILITY.OFFICIAL;
  // An authorised provider that resolves the chapter through the Zord
  // reader/player is still an in-app action.
  if (chapter?.sourceGroup) return CHAPTER_AVAILABILITY.IN_APP;
  return CHAPTER_AVAILABILITY.UNAVAILABLE;
}

function rankOf(chapter, preferredLang) {
  const availability = availabilityOf(chapter);
  const availabilityRank = availability === CHAPTER_AVAILABILITY.IN_APP ? 0
    : availability === CHAPTER_AVAILABILITY.OFFICIAL ? 2 : 3;
  const langRank = !chapter?.lang || chapter.lang === preferredLang ? 0 : 1;
  return availabilityRank + langRank;
}

function normalise(chapter, preferredLang) {
  const num = chapterNumber(chapter);
  const availability = availabilityOf(chapter);
  return {
    ...chapter,
    num,
    availability,
    gap: availability === CHAPTER_AVAILABILITY.UNAVAILABLE,
    officialUrl: chapter?.externalUrl || chapter?.officialUrl || null,
    officialLabel: chapter?.officialLabel || chapter?.site || null,
    _rank: rankOf(chapter, preferredLang),
  };
}

/** Nearest chapter that can really be opened: forward first, then back. */
export function nearestReadableIndex(chapters = [], index = 0) {
  const readable = (c) => !!c && (Number(c.pages) > 0 || c.externalUrl || c.officialUrl);
  if (!chapters.length) return null;
  if (readable(chapters[index])) return index;
  for (let i = index + 1; i < chapters.length; i += 1) if (readable(chapters[i])) return i;
  for (let i = index - 1; i >= 0; i -= 1) if (readable(chapters[i])) return i;
  return null;
}

/**
 * @param {{chapters?: Array, maxChapter?: number, preferredLang?: string}} opts
 * @returns {{list: Array, missing: number, inApp: number, official: number, unavailable: number, maxChapter: number}}
 */
export function buildFullChapterList({ chapters = [], maxChapter = 0, preferredLang = 'ar' } = {}) {
  const byNumber = new Map();
  const special = [];
  for (const raw of chapters || []) {
    if (!raw) continue;
    const item = normalise(raw, preferredLang);
    if (item.num == null) { special.push(item); continue; }
    const key = String(item.num);
    const current = byNumber.get(key);
    if (!current || item._rank < current._rank) byNumber.set(key, item);
  }

  const numeric = [...byNumber.values()];
  const highest = Math.max(
    Number(maxChapter) || 0,
    ...numeric.map((c) => (Number.isFinite(c.num) ? Math.floor(c.num) : 0)),
    0,
  );

  // Every integer in the official run must have a row. A missing upload gets
  // an explicit unavailable row instead of disappearing from the list.
  for (let n = 1; n <= highest; n += 1) {
    const key = String(n);
    if (byNumber.has(key)) continue;
    byNumber.set(key, normalise({
      chapter: String(n),
      num: n,
      title: '',
      pages: 0,
      externalUrl: null,
      gap: true,
    }, preferredLang));
  }

  const list = [...byNumber.values(), ...special]
    .sort((a, b) => {
      if (a.num == null && b.num == null) return 0;
      if (a.num == null) return 1;
      if (b.num == null) return -1;
      return a.num - b.num;
    })
    .map(({ _rank, ...chapter }) => chapter);

  const count = (state) => list.filter((c) => c.availability === state).length;
  const unavailable = count(CHAPTER_AVAILABILITY.UNAVAILABLE);
  return {
    list,
    missing: unavailable,
    inApp: count(CHAPTER_AVAILABILITY.IN_APP),
    official: count(CHAPTER_AVAILABILITY.OFFICIAL),
    unavailable,
    maxChapter: highest,
  };
}

/**
 * Pick the row the Continue button should open. Never returns "nothing" when
 * any chapter exists: an exact saved chapter wins, otherwise the nearest
 * usable chapter is returned with `reason: 'nearest'`.
 */
export function resolveContinueChapter({ chapters = [], savedNumber = null, savedPage = 0 } = {}) {
  if (savedNumber === null || savedNumber === undefined || savedNumber === '') {
    return { chapter: null, index: -1, page: 0, reason: 'empty' };
  }
  const exactIndex = chapters.findIndex((c) => sameChapterNumber(c?.num ?? c?.chapter, savedNumber));
  const exact = exactIndex >= 0 ? chapters[exactIndex] : null;
  if (exact && exact.availability !== CHAPTER_AVAILABILITY.UNAVAILABLE) {
    return { chapter: exact, index: exactIndex, page: savedPage || 0, reason: 'saved' };
  }

  const wanted = Number(savedNumber);
  if (!Number.isFinite(wanted)) return { chapter: null, index: -1, page: 0, reason: 'missing' };

  let best = null;
  chapters.forEach((chapter, index) => {
    const n = chapterNumber(chapter);
    if (n == null) return;
    const distance = Math.abs(n - wanted);
    const stateRank = chapter.availability === CHAPTER_AVAILABILITY.IN_APP ? 0
      : chapter.availability === CHAPTER_AVAILABILITY.OFFICIAL ? 1 : 2;
    // Prefer a usable chapter over a merely close unavailable one, while
    // still choosing the closest usable chapter when several exist.
    const score = stateRank * 20 + distance;
    if (!best || score < best.score) best = { chapter, index, score };
  });

  if (!best) return { chapter: null, index: -1, page: 0, reason: 'missing' };
  return { chapter: best.chapter, index: best.index, page: 0, reason: 'nearest' };
}
