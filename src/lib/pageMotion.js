// Which movement belongs to a navigation. Kept free of the DOM so it is testable.

/** The five main pages, in the order of the navigation bar. */
export const PRIMARY_ROUTES = ['/latest', '/library', '/', '/schedule', '/seasons'];

export function primaryIndex(pathname) {
  return PRIMARY_ROUTES.findIndex((path) => (path === '/' ? pathname === '/' : pathname === path));
}

/** Pages that show one work and carry its cover at the top. */
export const isWorkPage = (pathname) =>
  /^\/(?:movies\/[^/]+|discover\/(?!section\/)[^/]+\/.+)$/.test(pathname);

/**
 * 'open'  going deeper: the new page is turned over the old one
 * 'back'  returning: the page is turned away again, faster
 * 'next' / 'prev'  between main pages, along the order of the bar
 * null    same page (tab, filter, query) or a silent redirect
 */
export function motionFor(from, to, action, delta = null) {
  if (!from || from === to || action === 'REPLACE') return null;
  if (action === 'POP') return delta > 0 ? 'open' : 'back';
  const a = primaryIndex(from);
  const b = primaryIndex(to);
  if (a >= 0 && b >= 0) return b > a ? 'next' : 'prev';
  return 'open';
}
