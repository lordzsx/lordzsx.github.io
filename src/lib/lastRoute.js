export const LAST_ROUTE_KEY = 'zord_last_route';

const PRIVATE = /^\/(login|register|forgot-password|reset-password)([\/?#]|$)/;
const IMMERSIVE = /^\/(watch|read)\//;
const ENTRY_PATHS = new Set(['/', '/index.html', '/index.source.html']);

/** `/` and the static entry files are the only places a cold launch may hijack. */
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

/** A path we are willing to reopen on the next cold launch. */
export function restorableRoute(value) {
  if (typeof value !== 'string' || !value.startsWith('/') || value.startsWith('//')) return null;
  if (PRIVATE.test(value)) return null;
  // Watch/read URLs restart the player from episode/chapter one, which is not
  // what "return to the same page" means after the app was closed.
  if (IMMERSIVE.test(value)) return null;
  return value;
}

export function saveLastRoute(route) {
  const safe = restorableRoute(route);
  if (!safe) return;
  try { localStorage.setItem(LAST_ROUTE_KEY, safe); } catch { /* storage full/private */ }
}

export function readLastRoute() {
  try { return restorableRoute(localStorage.getItem(LAST_ROUTE_KEY)); } catch { return null; }
}

/**
 * Runs before React mounts. A PWA cold start opens `start_url` ("/"), so the
 * router would otherwise render Home for one frame and then StartPage would
 * redirect — which loses the URL, scroll target and back stack. Replacing the
 * entry point with the saved path (and marking it as restored) makes the very
 * first render the real page.
 */
export function restoreColdStartRoute() {
  try {
    // PWA launchers may append tracking parameters; a real query (?q=, ?type=)
    // is a deep link and must keep its destination.
    if (!isColdStartEntry(window.location.pathname, window.location.search)) return;
    const last = readLastRoute();
    if (!last) return;
    // The saved route may legitimately be Home ("/"). Mark it restored so
    // StartPage keeps Home instead of jumping to the configured start page.
    const address = `${last}${window.location.hash || ''}`;
    if (last === '/' || window.history.state?.idx > 0) {
      window.history.replaceState({ ...(window.history.state || {}), restoredRoute: true }, '', address);
      return;
    }
    // Home goes underneath, so the first back press shows it instead of
    // closing the app. idx/key/usr are React Router's own state fields.
    window.history.replaceState({ usr: { restoredRoute: true }, key: 'home', idx: 0 }, '', '/');
    window.history.pushState({ usr: { restoredRoute: true }, key: 'restored', idx: 1, restoredRoute: true }, '', address);
  } catch { /* history unavailable */ }
}

export function installRoutePersistence() {
  if (typeof window === 'undefined') return;
  try { window.history.scrollRestoration = 'manual'; } catch { /* browser-owned */ }
  const save = () => saveLastRoute(`${window.location.pathname}${window.location.search}`);
  window.addEventListener('pagehide', save);
  window.addEventListener('beforeunload', save);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') save();
  });
}
