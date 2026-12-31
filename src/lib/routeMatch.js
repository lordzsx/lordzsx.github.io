// Which page module renders an in-app path. Kept free of React and of dynamic
// imports so it can be unit-tested. First match wins, same order as App.jsx.
const MATCHERS = [
  [/^\/(anime|manga)\/[^/]+$/, 'AnimeDetail'],
  [/^\/anime$/, 'Anime'],
  [/^\/manga$/, 'Manga'],
  [/^\/favorites$/, 'Favorites'],
  [/^\/(dashboard|profile|achievements)$/, 'AccountHub'],
  [/^\/discover$/, 'Discover'],
  [/^\/discover\/section\//, 'DiscoverSectionPage'],
  [/^\/discover\/[^/]+\/(al|md)\//, 'ExternalWorkDetail'],
  [/^\/(discover|read|watch)\/[^/]+\/[^/]+$/, 'AnimeDetail'],
  [/^\/schedule$/, 'Schedule'],
  [/^\/activity$/, 'ActivityLog'],
  [/^\/seasons$/, 'Seasons'],
  [/^\/seasons\/years$/, 'SeasonYearPicker'],
  [/^\/chrono$/, 'ChronoDrop'],
  [/^\/settings$/, 'Settings'],
  [/^\/character\//, 'CharacterDetail'],
  [/^\/characters$/, 'CharactersDirectory'],
  [/^\/movies$/, 'Movies'],
  [/^\/movies\/[^/]+$/, 'MovieDetail'],
  [/^\/latest$/, 'LatestReleases'],
  [/^\/history$/, 'History'],
  [/^\/search$/, 'Search'],
  [/^\/news$/, 'News'],
  [/^\/news\/[^/]+$/, 'NewsArticle'],
  [/^\/week$/, 'WeeklyDigest'],
  [/^\/recap$/, 'Recap'],
  [/^\/ratings$/, 'Rating'],
  [/^\/import$/, 'ImportList'],
  [/^\/library$/, 'Library'],
  [/^\/notifications$/, 'NotificationSettings'],
  [/^\/translate$/, 'TranslateTeam'],
  [/^\/chat(\/|$)/, 'Chat'],
  [/^\/admin$/, 'Admin'],
  [/^\/(about|contact|terms|privacy|help|sources)$/, 'About'],
];

export function pageKeyFor(path) {
  const clean = String(path || '').split(/[?#]/)[0].replace(/(.)\/+$/, '$1');
  const hit = MATCHERS.find(([pattern]) => pattern.test(clean));
  return hit ? hit[1] : null;
}

// Bottom-bar pages first, then the work page, then the menu.
// Admin is left out: only a few accounts can open it, and a press preloads it.
export const IDLE_ORDER = [
  'LatestReleases', 'Library', 'Schedule', 'Seasons', 'AnimeDetail', 'Settings',
  'Discover', 'Search', 'News', 'AccountHub', 'NotificationSettings', 'History',
  'Favorites', 'Movies', 'CharactersDirectory', 'NewsArticle', 'WeeklyDigest', 'ExternalWorkDetail',
  'MovieDetail', 'CharacterDetail', 'DiscoverSectionPage', 'About', 'ChronoDrop',
  'SeasonYearPicker', 'ActivityLog', 'Anime', 'Manga', 'TranslateTeam',
  'Recap', 'ImportList', 'Chat', 'Rating',
];
