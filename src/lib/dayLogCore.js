/**
 * What the reader did on each day, one short text per act:
 *   "a:21:5"   watched episode 5 of anime 21
 *   "m:13:88"  read chapter 88 of manga 13
 *   "c:a:21"   finished anime 21
 *   "-a:21:5"  took the mark off again the same day
 * A month is { "2026-12-30": [acts] }. Two devices are joined by union, so
 * nothing is counted twice. Pure, so it can be tested; dayLog.js stores it.
 */
const pad = (n) => String(n).padStart(2, '0');

export const dayKey = (date = new Date()) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
export const monthOf = (day) => day.slice(0, 7);
export const dayDate = (key) => { const [y, m, d] = key.split('-').map(Number); return new Date(y, m - 1, d); };
export const addDays = (key, n) => { const d = dayDate(key); d.setDate(d.getDate() + n); return dayKey(d); };

/** A new month with these acts written on `day`. Doing and undoing cancel out. */
export function writeActs(month, day, acts) {
  const have = new Set(month?.[day] || []);
  for (const act of acts) {
    const other = act.startsWith('-') ? act.slice(1) : `-${act}`;
    if (act.startsWith('-') && !have.has(other)) continue; // nothing done today to undo
    have.delete(other);
    have.add(act);
  }
  return { ...month, [day]: [...have] };
}

export function mergeMonths(a = {}, b = {}) {
  const out = {};
  for (const day of new Set([...Object.keys(a || {}), ...Object.keys(b || {})])) {
    out[day] = [...new Set([...(a?.[day] || []), ...(b?.[day] || [])])];
  }
  return out;
}

/** The acts of a day that still stand. */
export function standing(acts = []) {
  const undone = new Set(acts.filter((x) => x.startsWith('-')).map((x) => x.slice(1)));
  return acts.filter((x) => !x.startsWith('-') && !undone.has(x));
}

/** Totals over the days from `from` to `to`, both included. */
export function sumDays(days, from, to) {
  const seen = new Set();
  const works = new Set();
  let active = 0;
  for (const [day, acts] of Object.entries(days || {})) {
    if (day < from || day > to) continue;
    const real = standing(acts);
    if (real.length) active += 1;
    for (const act of real) {
      seen.add(act);
      // An id can hold a colon itself (al:123): the last part is the number.
      works.add(act.startsWith('c:') ? act.slice(2) : act.slice(0, act.lastIndexOf(':')));
    }
  }
  const count = (prefix) => [...seen].filter((x) => x.startsWith(prefix)).length;
  return { episodes: count('a:'), chapters: count('m:'), finished: count('c:'), works: works.size, days: active };
}

/** { now, best }: days in a row, still alive if today has nothing yet. */
export function streaks(days, today = dayKey()) {
  const on = new Set(Object.entries(days || {}).filter(([, acts]) => standing(acts).length).map(([d]) => d));
  let best = 0;
  for (const day of on) {
    if (on.has(addDays(day, -1))) continue;
    let n = 1;
    while (on.has(addDays(day, n))) n += 1;
    best = Math.max(best, n);
  }
  let now = 0;
  let at = on.has(today) ? today : addDays(today, -1);
  while (on.has(at)) { now += 1; at = addDays(at, -1); }
  return { now, best };
}
