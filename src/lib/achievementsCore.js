/**
 * Achievements, the week's three challenges and the year goal, worked out from
 * the library, the read/watched marks and the day log. Pure, so it can be
 * tested; achievements.js stores what was earned.
 */
import { addDays, dayDate, dayKey, standing, sumDays } from './dayLogCore.js';

const DONE = 'مكتمل';
const isMovie = (item) => /^(movie|film|فيلم|فلم)$/i.test(String(item.type || '').trim());
const ORIGINS = { manga: 'manga', 'مانجا': 'manga', manhwa: 'manhwa', 'مانهوا': 'manhwa', manhua: 'manhua', 'مانها': 'manhua' };

/** Each family climbs its levels; `stat` names the number it follows. */
export const FAMILIES = [
  { id: 'finished', stat: 'finished', levels: [1, 10, 25, 50, 100, 250, 500] },
  { id: 'episodes', stat: 'episodes', levels: [10, 100, 500, 1000, 2500, 5000] },
  { id: 'chapters', stat: 'chapters', levels: [10, 100, 500, 1500, 4000, 10000] },
  { id: 'streak', stat: 'streak', levels: [3, 7, 14, 30, 100] },
  { id: 'weeks', stat: 'weeks', levels: [1, 4, 12, 26, 52] },
  { id: 'movies', stat: 'movies', levels: [1, 5, 15, 40] },
  { id: 'genres', stat: 'genres', levels: [5, 10, 15] },
  { id: 'origins', stat: 'origins', levels: [2, 3] },
  { id: 'classics', stat: 'classics', levels: [1, 5, 15] },
  { id: 'favorites', stat: 'favorites', levels: [5, 20, 50] },
  { id: 'library', stat: 'library', levels: [10, 50, 200, 500, 1000] },
];

/** The numbers every family follows. `sizeOf(section, malId)` counts marks. */
export function achievementStats({ anime = [], manga = [], favorites = 0, streak = 0, weeks = 0, sizeOf = (_section, _id) => 0 }) {
  const all = [...anime, ...manga];
  const done = all.filter((i) => i.status === DONE);
  const sum = (section, rows) => rows.reduce((n, i) => n + sizeOf(section, String(i.malId || '')), 0);
  const genres = new Set(done.flatMap((i) => String(i.genre || '').split(',').map((g) => g.trim()).filter(Boolean)));
  const year = (i) => Number(String(i.releaseDate || '').slice(0, 4)) || 9999;
  return {
    finished: done.length,
    episodes: sum('anime', anime),
    chapters: sum('manga', manga),
    movies: anime.filter((i) => i.status === DONE && isMovie(i)).length,
    genres: genres.size,
    origins: new Set(manga.filter((i) => sizeOf('manga', String(i.malId || '')) > 0 || i.status === DONE)
      .map((i) => ORIGINS[String(i.type || '').trim().toLowerCase()]).filter(Boolean)).size,
    classics: done.filter((i) => year(i) < 2000).length,
    library: all.length,
    favorites, streak, weeks,
  };
}

/** Every family with its level now. What was earned once is never taken back. */
export function achievementList(stats, earned = {}) {
  return FAMILIES.map(({ id, stat, levels }) => {
    const value = Number(stats[stat]) || 0;
    const kept = levels.filter((n) => value >= n || earned[`${id}:${n}`]).length;
    const next = levels[kept] ?? null;
    return { id, value, levels, level: kept, next, pct: next ? Math.min(100, Math.round((value / next) * 100)) : 100 };
  });
}

/** Keys reached now that were not earned before. */
export function newlyEarned(stats, earned = {}) {
  return FAMILIES.flatMap(({ id, stat, levels }) => levels
    .filter((n) => (Number(stats[stat]) || 0) >= n && !earned[`${id}:${n}`]).map((n) => `${id}:${n}`));
}

/** Two devices' lists joined; the earlier day wins. */
export function mergeEarned(a = {}, b = {}) {
  const out = { ...a };
  for (const [key, day] of Object.entries(b)) if (!out[key] || day < out[key]) out[key] = day;
  return out;
}

/** The Sunday that starts the week of `day`. */
export const weekStart = (day) => addDays(day, -dayDate(day).getDay());

const POOL = [
  { id: 'episodes', targets: [5, 8, 12] },
  { id: 'days', targets: [3, 4, 5] },
  { id: 'chapters', targets: [10, 20, 30] },
  { id: 'works', targets: [3, 4, 5] },
  { id: 'finished', targets: [1, 1, 2] },
];

/** Three goals, the same for everyone in a week and different the week after. */
export function weekChallenges(start) {
  const week = Math.round(Date.UTC(...ymd(start)) / 604800000);
  return [0, 1, 2].map((i) => {
    const { id, targets } = POOL[(week + i * 2) % POOL.length];
    return { id, target: targets[(week + i) % targets.length] };
  });
}
const ymd = (key) => { const [y, m, d] = key.split('-').map(Number); return /** @type {const} */ ([y, m - 1, d]); };

export function weekProgress(days, today = dayKey()) {
  const start = weekStart(today);
  const end = addDays(start, 6);
  const total = sumDays(days, start, end);
  const goals = weekChallenges(start).map((g) => ({ ...g, value: Math.min(g.target, total[g.id]), done: total[g.id] >= g.target }));
  return { start, end, daysLeft: Math.round((dayDate(end).getTime() - dayDate(today).getTime()) / 86400000) + 1, goals, done: goals.every((g) => g.done) };
}

/** Different works finished in a year, for the year goal. */
export function finishedIn(days, year) {
  const works = new Set();
  for (const [day, acts] of Object.entries(days || {})) {
    if (!day.startsWith(`${year}-`)) continue;
    for (const act of standing(acts)) if (act.startsWith('c:')) works.add(act);
  }
  return works.size;
}

/** December already plans the next year. */
export const goalYear = (now = new Date()) => now.getFullYear() + (now.getMonth() === 11 ? 1 : 0);
