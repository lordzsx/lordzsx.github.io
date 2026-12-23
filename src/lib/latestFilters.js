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
export function withinFreshness(item, key = 'all', now = Date.now()) {
  if (key === 'all') return true;
  const ts = releaseTime(item);
  if (!ts) return false;
  return ts >= freshnessStart(key, now) && ts <= now + 5 * 60 * 1000;
}

export function sortLatest(items = [], sort = 'newest') {
  const list = [...items];
  if (sort === 'oldest') return list.sort((a, b) => releaseTime(a) - releaseTime(b));
  if (sort === 'title') {
    return list.sort((a, b) => String(a.title || '').localeCompare(String(b.title || ''), undefined, { sensitivity: 'base' }));
  }
  return list.sort((a, b) => releaseTime(b) - releaseTime(a));
}
