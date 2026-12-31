// Which movement belongs to a navigation. Kept free of the DOM so it is testable.

/** The five main pages, in the order of the navigation bar. */
export const PRIMARY_ROUTES = ['/latest', '/library', '/', '/schedule', '/seasons'];

export function primaryIndex(pathname) {
  return PRIMARY_ROUTES.findIndex((path) => (path === '/' ? pathname === '/' : pathname === path));
}

/** Pages that show one work and carry its cover at the top. */
export const isWorkPage = (pathname) =>
  /^\/(?:movies\/[^/]+|discover\/(?!section\/)[^/]+\/.+)$/.test(pathname);

// How a page arrives says what it is. First match wins; everything else is a list.
const FAMILIES = [
  ['screen', /^\/watch\//],
  ['book', /^\/read\//],
  ['work', /^\/(?:anime|manga|character)\/[^/]+$/],
  ['chat', /^\/chat(?:\/|$)/],
  ['search', /^\/search$/],
  ['paper', /^\/(?:news(?:\/|$)|week$)/],
  ['stage', /^\/(?:recap|achievements)$/],
  ['panel', /^\/(?:settings|notifications|about|contact|terms|privacy|help|sources|dashboard|profile|import|translate|admin)$/],
];

/**
 * work: a page turned on the slant of the Z · screen: a screen lighting up ·
 * book: opened from its spine · chat: grows out of the corner · search: drops
 * from the top · paper: laid on the table · stage: steps forward · panel:
 * slides in from the side · list: rises.
 */
export function pageFamily(pathname) {
  if (isWorkPage(pathname)) return 'work';
  return FAMILIES.find(([, pattern]) => pattern.test(pathname))?.[0] || 'list';
}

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
