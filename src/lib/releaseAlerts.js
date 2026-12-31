/**
 * Which episodes and chapters of the user's library deserve an alert, and what
 * the alert says. Pure, so it can be tested; episodeChecker.js does the rest.
 */
const LATE_MS = 36 * 60 * 60 * 1000;

/** Episodes whose air time has passed, never one that is only due later today. */
export function airedEpisodes(library, now = Date.now()) {
  return library.filter((item) => {
    const at = Date.parse(item.nextEpisodeAt || '');
    return item.nextEpisode && at <= now && now - at < LATE_MS;
  }).map((item) => ({ item, number: item.nextEpisode }));
}

/**
 * Newest chapter of each library manga in the shared release list, leaving out
 * what the user has already read (readUpTo). Rows look like "manga:<library key>:ch:<number>".
 */
export function newChapters(library, identifiers) {
  const newest = new Map();
  for (const id of identifiers) {
    const [, malId, chapter] = /^manga:(.+):ch:([\d.]+)$/.exec(id) || [];
    const number = Number(chapter);
    if (malId && number > (newest.get(malId) ?? -1)) newest.set(malId, number);
  }
  return library.filter((item) => newest.get(String(item.malId)) > (item.readUpTo || 0))
    .map((item) => ({ item, number: newest.get(String(item.malId)) }));
}

export function releaseMessage(section, number, lang = 'ar') {
  if (lang === 'en') return `${section === 'anime' ? 'Episode' : 'Chapter'} ${number} is out`;
  return section === 'anime' ? `الحلقة ${number} متاحة الآن` : `الفصل ${number} متاح الآن`;
}

/** Arabic count phrase: 1 → "دقيقة", 2 → "دقيقتان", 3-10 → "N دقائق", else "N دقيقة". */
export function minutesAr(n) {
  if (n === 1) return 'دقيقة';
  if (n === 2) return 'دقيقتين';
  if (n >= 3 && n <= 10) return `${n} دقائق`;
  if (n === 60) return 'ساعة';
  return `${n} دقيقة`;
}

export function reminderText(title, episode, minutes, lang = 'ar') {
  return lang === 'en'
    ? { title: `Episode ${episode} starts in ${minutes === 60 ? 'an hour' : `${minutes} minute${minutes === 1 ? '' : 's'}`} ⏰`, body: `${title} · get ready 🍿` }
    : { title: `الحلقة ${episode} تبدأ بعد ${minutesAr(minutes)} ⏰`, body: `${title} · جهّز نفسك 🍿` };
}
