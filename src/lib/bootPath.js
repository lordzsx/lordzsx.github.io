// The URL the app actually opened on. Lazy page chunks can load after the app
// has already navigated, so capture this at module-evaluation time and compare
// it with the page's current URL. A blocked work opened by a cold start (for
// example a browser/PWA restoring the last URL) should go home, not become a
// dead-end screen.
export const BOOT_PATH = (() => {
  try { return window.location.pathname + window.location.search; } catch { return '/'; }
})();

export function isBootPath(path) {
  return path === BOOT_PATH;
}
