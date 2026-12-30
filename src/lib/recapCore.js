/**
 * The year in numbers. Marks keep one date per work, not one per episode, so a
 * work belongs to the year its marks last changed or it was added; the day log
 * (kept since 3.0.0) gives the days. Pure; recap.js reads the data.
 */
import { isPlanned } from './sameWork.js';
import { standing, streaks, sumDays } from './dayLogCore.js';

const DONE = 'مكتمل';
const EPISODE_MIN = 24;
const MOVIE_MIN = 105;
const CHAPTER_MIN = 7;
const isMovie = (i) => /^(movie|film|فيلم|فلم)$/i.test(String(i.type || '').trim());
const yearOf = (value) => { const d = new Date(value || 0); return Number.isFinite(d.getTime()) ? d.getFullYear() : 0; };

/** January still looks back; every other month shows its own year so far. */
export const recapYear = (now = new Date()) => (now.getMonth() === 0 ? now.getFullYear() - 1 : now.getFullYear());

/**
 * `imported` maps "anime:21" to the day the other site says the work was
 * finished or last touched ('' when it does not say), so a list brought over
 * from years ago does not count as this year's.
 */
export function buildRecap({ year, anime = [], manga = [], sizeOf, changedAt, days = {}, imported = {} }) {
  const rows = [...anime.map((i) => ({ ...i, section: 'anime' })), ...manga.map((i) => ({ ...i, section: 'manga' }))];
  const inYear = Object.fromEntries(Object.entries(days).filter(([d]) => d.startsWith(`${year}-`)));
  const active = new Set(Object.values(inYear).flatMap(standing).filter((a) => !a.startsWith('c:'))
    .map((a) => `${a.startsWith('a:') ? 'anime' : 'manga'}:${a.slice(2, a.lastIndexOf(':'))}`));
  const works = [];
  let added = 0;
  for (const item of rows) {
    const id = String(item.malId || '');
    const key = `${item.section}:${id}`;
    const brought = Object.hasOwn(imported, key);
    const touched = active.has(key);
    if (!brought && yearOf(item.createdAt) === year) added += 1;
    if (isPlanned(item.status)) continue;
    const mine = touched || (brought ? String(imported[key]).startsWith(`${year}-`)
      : yearOf(item.createdAt) === year || yearOf(changedAt(item.section, id)) === year);
    if (!mine) continue;
    const marked = sizeOf(item.section, id) || 0;
    const units = item.section === 'anime' && isMovie(item) ? Math.min(1, marked) : marked;
    const per = item.section === 'manga' ? CHAPTER_MIN : isMovie(item) ? MOVIE_MIN : EPISODE_MIN;
    works.push({ section: item.section, malId: id, title: item.title, imageUrl: item.imageUrl || '', genre: item.genre || '', status: item.status, units, minutes: units * per, movie: isMovie(item) });
  }
  const of = (section) => works.filter((w) => w.section === section);
  const sum = (list, field) => list.reduce((n, w) => n + w[field], 0);
  const genres = new Map();
  for (const w of works) for (const g of w.genre.split(',').map((x) => x.trim()).filter(Boolean)) genres.set(g, (genres.get(g) || 0) + 1);
  const minutes = sum(works, 'minutes');
  const total = sumDays(days, `${year}-01-01`, `${year}-12-31`);
  return {
    year,
    works: works.length,
    added,
    finished: works.filter((w) => w.status === DONE).length,
    episodes: sum(of('anime').filter((w) => !w.movie), 'units'),
    movies: of('anime').filter((w) => w.movie && w.status === DONE).length,
    chapters: sum(of('manga'), 'units'),
    hours: Math.round(minutes / 60),
    readShare: minutes ? Math.round((sum(of('manga'), 'minutes') / minutes) * 100) : 0,
    genres: [...genres].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([name, count]) => ({ name, count })),
    top: [...works].sort((a, b) => b.minutes - a.minutes || Number(b.status === DONE) - Number(a.status === DONE)).slice(0, 5)
      .map(({ section, malId, title, imageUrl, units, movie }) => ({ section, malId, title, imageUrl, units, movie })),
    days: total.days,
    streak: streaks(inYear, `${year}-12-31`).best,
  };
}

/** Which kind of year it was, for the headline. */
export function recapMood(r) {
  if (!r.works) return 'empty';
  if (r.readShare >= 75) return 'reader';
  if (r.readShare <= 25) return 'watcher';
  return 'both';
}
