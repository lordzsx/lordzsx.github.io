/**
 * What a reader missed this week, worked out from their library, their
 * read/watched marks, the shared release list and the news. Pure, so it can be
 * tested; weeklyDigest.js fetches the data.
 */
import { newsPriority } from './whatsappFormat.js';
import { articleKey } from './whatsappFormat.js';
import { articlePath, libraryMatch } from './newsAlerts.js';

export const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
const FOLLOWING = ['يشاهد حالياً', 'يقرأ حالياً'];

/** Start (ms) of the digest week that contains `date`: the latest Friday 18:00 at or before it. */
export function digestWeekStart(date = new Date()) {
  const d = new Date(date);
  d.setHours(18, 0, 0, 0);
  d.setDate(d.getDate() - ((d.getDay() - 5 + 7) % 7));
  if (d.getTime() > date.getTime()) d.setDate(d.getDate() - 7);
  return d.getTime();
}

/** [3, 4, 5, 8] → "3-5, 8" */
export function numberRanges(numbers) {
  const runs = [];
  for (const n of numbers) {
    const last = runs[runs.length - 1];
    if (last && n > last[1] && n - last[1] <= 1) last[1] = n;
    else runs.push([n, n]);
  }
  return runs.map(([a, b]) => (a === b ? `${a}` : `${a}-${b}`)).join(', ');
}

/**
 * Releases of followed works that are newer than anything the reader marked.
 * Identifiers look like "manga:<MAL id>:ch:<n>" and "anime:<MAL id>:ep:<n>".
 */
export function missedReleases(section, library, marksOf, identifiers) {
  const found = new Map();
  const pattern = section === 'anime' ? /^anime:(\d+):ep:([\d.]+)$/ : /^manga:(\d+):ch:([\d.]+)$/;
  for (const id of identifiers) {
    const [, malId, number] = pattern.exec(id) || [];
    if (malId) found.set(malId, (found.get(malId) || new Set()).add(Number(number)));
  }
  const taken = new Set();
  return library.flatMap((item) => {
    const malId = String(item.malId || '');
    if (!found.has(malId) || taken.has(malId) || !FOLLOWING.includes(item.status)) return [];
    taken.add(malId);
    const reached = Math.max(0, ...[...marksOf(malId)].map(Number).filter(Number.isFinite));
    const numbers = [...found.get(malId)].filter((n) => n > reached).sort((a, b) => a - b);
    return numbers.length ? [{ section, malId, title: item.title, imageUrl: item.imageUrl, numbers }] : [];
  }).sort((a, b) => b.numbers.length - a.numbers.length);
}

/** Episodes of followed anime that air in the next seven days. */
export function upcomingEpisodes(library, now = Date.now()) {
  return library
    .filter((i) => FOLLOWING.includes(i.status) && i.malId && i.nextEpisode && i.nextEpisodeAt)
    .map((i) => ({ section: 'anime', malId: String(i.malId), title: i.title, imageUrl: i.imageUrl, numbers: [Number(i.nextEpisode)], at: Date.parse(i.nextEpisodeAt) }))
    .filter((i) => i.at > now && i.at - now <= WEEK_MS)
    .sort((a, b) => a.at - b.at);
}

/** Unread news of the week: the reader's works first, then the big stories. */
export function missedNews(articles, state, readKeys, now = Date.now(), limit = 8) {
  return articles
    .filter((a) => now - Date.parse(a.published_at || '') < WEEK_MS && !readKeys.has(articleKey(a)))
    .map((article) => ({ article, mine: libraryMatch(article, state) }))
    .filter(({ article, mine }) => mine || (article.source_name !== 'AniList' && newsPriority(article) === 3))
    .sort((a, b) => Number(!!b.mine) - Number(!!a.mine) || Date.parse(b.article.published_at) - Date.parse(a.article.published_at))
    .slice(0, limit);
}

/** Arabic counts: one, two, 3-10, then the singular again. */
function count(n, [one, two, few, many], en, [single, plural]) {
  if (en) return `${n} ${n === 1 ? single : plural}`;
  return n === 1 ? one : n === 2 ? two : `${n} ${n % 100 >= 3 && n % 100 <= 10 ? few : many}`;
}
const chaptersText = (n, en) => count(n, ['فصل واحد', 'فصلان', 'فصول', 'فصلاً'], en, ['chapter', 'chapters']);
const episodesText = (n, en) => count(n, ['حلقة واحدة', 'حلقتان', 'حلقات', 'حلقة'], en, ['episode', 'episodes']);

/** "الفصول 12-14" / "Chapters 12-14" */
export function releasesLabel({ section, numbers }, lang = 'ar') {
  const many = numbers.length > 1;
  const word = lang === 'en'
    ? `${section === 'anime' ? 'Episode' : 'Chapter'}${many ? 's' : ''}`
    : section === 'anime' ? (many ? 'الحلقات' : 'الحلقة') : (many ? 'الفصول' : 'الفصل');
  return `${word} ${numberRanges(numbers)}`;
}

const total = (list) => list.reduce((n, w) => n + w.numbers.length, 0);

/** The weekly alert, naming the works themselves; null when nothing was missed. */
export function weekAlert({ chapters, episodes, news }, lang = 'ar') {
  const en = lang === 'en';
  const works = [...chapters, ...episodes];
  if (!works.length && !news.length) return null;
  const parts = [chapters.length && chaptersText(total(chapters), en), episodes.length && episodesText(total(episodes), en)].filter(Boolean);
  const headline = (a) => (en && a.headline_en) || a.headline;
  const lines = [
    ...works.slice(0, news.length ? 3 : 4).map((w) => `${w.title}: ${releasesLabel(w, lang)}`),
    ...news.slice(0, works.length ? 1 : 3).map(({ article }) => headline(article)),
  ];
  return {
    title: parts.length
      ? (en ? `You missed ${parts.join(' and ')} this week` : `فاتك هذا الأسبوع ${parts.join(' و')}`)
      : (en ? 'News you missed this week' : 'أخبار فاتتك هذا الأسبوع'),
    body: lines.join('\n'),
    image: works[0]?.imageUrl || news[0]?.article.image_url || '',
    path: works.length || news.length > 1 ? '/week' : articlePath(news[0].article),
  };
}
