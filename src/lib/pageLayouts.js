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
 *  - showBackButton      : render the global floating back arrow (default on)
 *  - desk                : the menu and top bar of computers on a page that is
 *                          full screen on phones: 'over' (the bar floats on the
 *                          artwork), 'bar' (above the page), 'side' (menu only)
 *                          or '' (none, the page keeps the whole screen)
 *
 * To add a new page with custom chrome, just append an entry below.
 */
export const DEFAULT_LAYOUT = {
  showGlobalHeader: true,
  showBottomNavigation: true,
  isFullscreen: false,
  useSafeArea: true,
  hasCustomScroll: false,
  showBackButton: true,
  desk: '',
};

const PAGE_LAYOUTS = [
  // The home screen is the app's root: there is nothing behind it.
  { pattern: '/', layout: { showBackButton: false } },
  // The team's chat bar sits where the arrow would be.
  { pattern: '/admin', layout: { showBackButton: false } },

  // Chats: the lists are main pages, one conversation fills the screen.
  { pattern: '/chat', layout: { showBackButton: false } },
  { pattern: '/chat/people', layout: { showBackButton: false } },
  { pattern: '/chat/settings', layout: {} },
  { pattern: '/chat/:id', layout: { showGlobalHeader: false, showBottomNavigation: false, isFullscreen: true, hasCustomScroll: true, showBackButton: false, desk: 'side' } },

  // Detail / immersive pages — own back button, no global header or bottom nav
  { pattern: '/discover/:type/:id', layout: { showGlobalHeader: false, showBottomNavigation: false, isFullscreen: true, hasCustomScroll: true, showBackButton: false, desk: 'over' } },
  { pattern: '/read/:id/:chapter', layout: { showGlobalHeader: false, showBottomNavigation: false, isFullscreen: true, hasCustomScroll: true, showBackButton: false } },
  { pattern: '/watch/:id/:episode', layout: { showGlobalHeader: false, showBottomNavigation: false, isFullscreen: true, hasCustomScroll: true, showBackButton: false } },
  { pattern: '/discover/:type/al/:id', layout: { showGlobalHeader: false, showBottomNavigation: false, isFullscreen: true, hasCustomScroll: true, showBackButton: false, desk: 'over' } },
  { pattern: '/discover/:type/md/:id', layout: { showGlobalHeader: false, showBottomNavigation: false, isFullscreen: true, hasCustomScroll: true, showBackButton: false, desk: 'over' } },
  { pattern: '/character/:id',      layout: { showGlobalHeader: false, showBottomNavigation: false, isFullscreen: true, hasCustomScroll: true, showBackButton: false, desk: 'over' } },
  { pattern: '/movies/:id',         layout: { showGlobalHeader: false, showBottomNavigation: false, isFullscreen: true, hasCustomScroll: true, showBackButton: false, desk: 'over' } },
  { pattern: '/seasons/years',      layout: { showGlobalHeader: false, showBottomNavigation: false, isFullscreen: true, hasCustomScroll: true, showBackButton: false, desk: 'bar' } },
  { pattern: '/news/:key',          layout: { showGlobalHeader: false, showBottomNavigation: false, isFullscreen: true, hasCustomScroll: true, showBackButton: false, desk: 'bar' } },
  { pattern: '/discover/section/:mode', layout: { showBackButton: false } },
  // A main tab: the bar below leads everywhere, and the arrow would sit on the cards.
  { pattern: '/library',            layout: { showBackButton: false } },
  { pattern: '/seasons',            layout: { showBackButton: false } },
];

export function getLayout(pathname) {
  for (const entry of PAGE_LAYOUTS) {
    if (matchPath(entry.pattern, pathname)) {
      return { ...DEFAULT_LAYOUT, ...entry.layout };
    }
  }
  return { ...DEFAULT_LAYOUT };
}