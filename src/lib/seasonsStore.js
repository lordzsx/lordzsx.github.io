/**
 * Module-level (in-memory) store for the Seasons page.
 *
 * Survives route changes within the same SPA session (so navigating away and
 * back keeps the user's last tab / year / season / loaded cards), but is cleared
 * on a full page reload — which is exactly the required reset behaviour:
 * reload only on manual season change or full refresh, never on navigation.
 */

const currentYear = new Date().getFullYear();

export const seasonsState = {
  activeTab: 'current',
  view: null,                    // { year, season } — currently browsed season
  archiveYear: currentYear,
  archiveSeasonKey: '',          // 'winter' | 'spring' | 'summer' | 'fall' | ''
  archiveSeason: null,           // { year, season } | null
  views: {},                     // viewKey -> { items, page, hasMore }
};

export function setSeasonsState(patch) {
  Object.assign(seasonsState, patch);
}