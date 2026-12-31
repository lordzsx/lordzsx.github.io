const ENTRY_PATHS = new Set(['/', '/index.html', '/index.source.html']);
const OLD_KEY = 'zord_last_route';

/** `/` and the static entry files: the app was opened by its icon, not by a link. */
export function isEntryPath(pathname) {
  return ENTRY_PATHS.has(pathname);
}

/** True for `?utm_…`, `?ref=`, etc., but false for real deep links like `?q=`. */
export function isTrackingOnlySearch(search) {
  const params = new URLSearchParams(search || '');
  return [...params.keys()].every((key) => /^(utm_|source$|ref$|v$|fbclid$|gclid$)/i.test(key));
}

export function isColdStartEntry(pathname, search) {
  return isEntryPath(pathname) && isTrackingOnlySearch(search);
}

/**
 * Closed for good and opened again: Home, from its top. Leaving the app without
 * closing it keeps the page itself, so nothing has to be remembered for that.
 */
export function startFresh() {
  try {
    localStorage.removeItem(OLD_KEY);
    Object.keys(localStorage).filter((key) => key.startsWith('zord_scroll_home:')).forEach((key) => localStorage.removeItem(key));
    const places = JSON.parse(localStorage.getItem('zord_scroll_positions') || '{}');
    Object.keys(places).filter((address) => isColdStartEntry(...address.split(/(?=\?)/))).forEach((address) => delete places[address]);
    localStorage.setItem('zord_scroll_positions', JSON.stringify(places));
  } catch { /* storage blocked */ }
}
