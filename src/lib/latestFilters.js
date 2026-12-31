/** Pure helpers for the Latest page's freshness and sort controls. */

const DAY = 24 * 60 * 60 * 1000;

export const FRESHNESS_KEYS = ['all', 'today', 'week'];

export function freshnessStart(key, now = Date.now()) {
  if (key === 'today') {
    const d = new Date(now);
    d.setHours(0, 0, 0, 0);
    return d.getTime();
  }
  if (key === 'week') return now - 7 * DAY;
  return 0;
}

export function releaseTime(item = {}) {
  const raw = item.releasedAt || item.publishAt || item.readableAt || item.airedAt || item.updatedAt;
  if (!raw) return 0;
  if (typeof raw === 'number') return raw < 1e12 ? raw * 1000 : raw;
  const ts = Date.parse(raw);
  return Number.isFinite(ts) ? ts : 0;
}

/** True when an item's newest release falls inside the selected window. */
export function withinFreshness(item, key = 'all', now = Date.now(), timeOf = releaseTime) {
  if (key === 'all') return true;
  const ts = timeOf(item);
  if (!ts) return false;
  return ts >= freshnessStart(key, now) && ts <= now + 5 * 60 * 1000;
}

/** When a new or announced work starts; 0 when no day or month is known. */
export function startTime(item = {}) {
  const dates = item.aired?.from ? item.aired : item.published;
  // Sources write "some day in 2027" as 1 January 2027: that is not a date.
  if (!dates?.from || /^\s*\d{4}\b/.test(dates.string || '')) return 0;
  if (item._announced && !item.startMonth) return 0;
  return Date.parse(dates.from) || 0;
}

/** Works without a date always close the list, whichever way it is ordered. */
export function sortLatest(items = [], sort = 'newest', timeOf = releaseTime) {
  const list = [...items];
  if (sort === 'title') {
    return list.sort((a, b) => String(a.title || '').localeCompare(String(b.title || ''), undefined, { sensitivity: 'base' }));
  }
  const way = sort === 'oldest' ? 1 : -1;
  return list.sort((a, b) => {
    const x = timeOf(a);
    const y = timeOf(b);
    if (!x || !y) return (x ? 0 : 1) - (y ? 0 : 1);
    return (x - y) * way;
  });
}

/**
 * A dated list cut into days: today, yesterday, each day of the past week, then
 * one group for what is older and one for works with no known release.
 */
export function groupByDay(items = [], now = Date.now()) {
  const midnight = (ts) => new Date(ts).setHours(0, 0, 0, 0);
  const today = midnight(now);
  const groups = [];
  for (const item of items) {
    const ts = releaseTime(item);
    const day = ts ? midnight(ts) : 0;
    const ago = Math.round((today - day) / DAY);
    let kind = 'day';
    if (!ts) kind = 'undated';
    else if (ago <= 0) kind = 'today';
    else if (ago === 1) kind = 'yesterday';
    else if (ago > 6) kind = 'older';
    const key = kind === 'day' ? `day:${day}` : kind;
    const last = groups[groups.length - 1];
    if (last?.key === key) last.items.push(item);
    else groups.push({ key, kind, day, items: [item] });
  }
  return groups;
}

/**
 * The newest episode of a library work that is already out. The library keeps
 * the NEXT episode, so until its hour comes the newest one is the one before.
 */
export function airedFromLibrary(item = {}, now = Date.now()) {
  const next = Number(item.nextEpisode) || 0;
  if (!next) return { nextEpisode: null };
  const at = Date.parse(item.nextEpisodeAt || '') || 0;
  if (at && at <= now) return { nextEpisode: next, releasedAt: new Date(at).toISOString() };
  return { nextEpisode: next > 1 ? next - 1 : null };
}
