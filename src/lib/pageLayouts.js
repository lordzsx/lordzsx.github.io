import { matchPath } from 'react-router-dom';

/**
 * Unified, extensible per-page layout configuration.
 *
 * Each entry maps a route pattern to a set of layout properties. Layout.jsx
 * resolves the active page's config via getLayout(pathname) instead of
 * hard-coding route-name checks (e.g. "detail", "picker", "character").
 *
 * Available properties:
 *  - showGlobalHeader    : render the persistent ZordHeader
 *  - showBottomNavigation: render the mobile bottom nav + desktop side rail
 *  - isFullscreen        : hide all global chrome, page owns the whole screen
 *  - useSafeArea         : respect system safe-area insets
 *  - hasCustomScroll      : page manages its own scroll container
 *
 * To add a new page with custom chrome, just append an entry below.
 */
export const DEFAULT_LAYOUT = {
  showGlobalHeader: true,
  showBottomNavigation: true,
  isFullscreen: false,
  useSafeArea: true,
  hasCustomScroll: false,
};

const PAGE_LAYOUTS = [
  // Detail / immersive pages — own back button, no global header or bottom nav
  { pattern: '/discover/:type/:id', layout: { showGlobalHeader: false, showBottomNavigation: false, isFullscreen: true, hasCustomScroll: true } },
  { pattern: '/character/:id',      layout: { showGlobalHeader: false, showBottomNavigation: false, isFullscreen: true, hasCustomScroll: true } },
  { pattern: '/seasons/years',      layout: { showGlobalHeader: false, showBottomNavigation: false, isFullscreen: true, hasCustomScroll: true } },
];

export function getLayout(pathname) {
  for (const entry of PAGE_LAYOUTS) {
    if (matchPath(entry.pattern, pathname)) {
      return { ...DEFAULT_LAYOUT, ...entry.layout };
    }
  }
  return { ...DEFAULT_LAYOUT };
}