/**
 * The reader's own rating of a work, 1 to 10, with a private note. Not the
 * public score: that one is `score` on a library row. Pure, so it can be
 * tested; ratings.js stores it.
 *
 * One entry: { s: 1..10 or null, n: note, at: time of the last change (ms),
 *              t: title, i: cover, g: genres }
 */
export const MAX_NOTE = 500;

const words = (value, max) => String(value ?? '').trim().slice(0, max);

/** A whole number from 1 to 10, or null. Lists from other sites use 0 for "not rated". */
export function cleanScore(value) {
  const n = Math.round(Number(value));
  return Number.isFinite(n) && n >= 1 && n <= 10 ? n : null;
}

export function cleanEntry(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  return {
    s: cleanScore(raw.s), n: words(raw.n, MAX_NOTE), at: Number(raw.at) || 0,
    t: words(raw.t, 200), i: words(raw.i, 500), g: words(raw.g, 300),
  };
}

export const isEmpty = (entry) => !entry || (entry.s == null && !entry.n);

/** Two copies of the ratings joined work by work: the later change wins. */
export function mergeRatings(local = {}, cloud = {}) {
  const out = { ...local };
  for (const [key, entry] of Object.entries(cloud)) {
    if (!out[key] || entry.at > out[key].at) out[key] = entry;
  }
  return out;
}

export function averageOf(ratings) {
  const scores = Object.values(ratings || {}).map((e) => e.s).filter((s) => s != null);
  return scores.length ? (scores.reduce((a, b) => a + b, 0) / scores.length).toFixed(1) : null;
}

/** [10, [works]], [9, [works]] … newest first; works with only a note come last under null. */
export function groupByScore(ratings) {
  const groups = new Map();
  for (const [key, entry] of Object.entries(ratings || {})) {
    if (isEmpty(entry)) continue;
    const at = key.indexOf(':');
    const work = { ...entry, key, section: key.slice(0, at), id: key.slice(at + 1) };
    groups.set(entry.s, [...(groups.get(entry.s) || []), work]);
  }
  return [...groups].sort((a, b) => (b[0] || 0) - (a[0] || 0)).map(([s, list]) => [s, list.sort((a, b) => b.at - a.at)]);
}
