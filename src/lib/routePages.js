// Every routed page except Home, code-split, plus the logic that downloads a
// page's code before it is needed so opening it never waits on the network.
import { lazyPage } from './lazyPage';
import { pageKeyFor, IDLE_ORDER } from './routeMatch';

export const pages = {
  Anime: lazyPage(() => import('../pages/Anime.jsx')),
  Manga: lazyPage(() => import('../pages/Manga.jsx')),
  Discover: lazyPage(() => import('../pages/Discover')),
  DiscoverSectionPage: lazyPage(() => import('../pages/DiscoverSectionPage')),
  AnimeDetail: lazyPage(() => import('../pages/AnimeDetail.jsx')),
  ExternalWorkDetail: lazyPage(() => import('../pages/ExternalWorkDetail.jsx')),
  Favorites: lazyPage(() => import('../pages/Favorites')),
  Schedule: lazyPage(() => import('../pages/Schedule')),
  ActivityLog: lazyPage(() => import('../pages/ActivityLog')),
  Seasons: lazyPage(() => import('../pages/Seasons')),
  SeasonYearPicker: lazyPage(() => import('../pages/SeasonYearPicker')),
  ChronoDrop: lazyPage(() => import('../pages/ChronoDrop')),
  CharacterDetail: lazyPage(() => import('../pages/CharacterDetail')),
  CharactersDirectory: lazyPage(() => import('../pages/CharactersDirectory')),
  Movies: lazyPage(() => import('../pages/Movies')),
  MovieDetail: lazyPage(() => import('../pages/MovieDetail')),
  AccountHub: lazyPage(() => import('../pages/AccountHub')),
  LatestReleases: lazyPage(() => import('../pages/LatestReleases')),
  History: lazyPage(() => import('../pages/History')),
  Search: lazyPage(() => import('../pages/Search')),
  News: lazyPage(() => import('../pages/News')),
  NewsArticle: lazyPage(() => import('../pages/NewsArticle')),
  WeeklyDigest: lazyPage(() => import('../pages/WeeklyDigest')),
  Recap: lazyPage(() => import('../pages/Recap')),
  Rating: lazyPage(() => import('../pages/Rating')),
  ImportList: lazyPage(() => import('../pages/ImportList')),
  Library: lazyPage(() => import('../pages/Library')),
  Settings: lazyPage(() => import('../pages/Settings')),
  NotificationSettings: lazyPage(() => import('../pages/NotificationSettings')),
  Admin: lazyPage(() => import('../pages/Admin')),
  TranslateTeam: lazyPage(() => import('../pages/TranslateTeam.jsx')),
  Chat: lazyPage(() => import('../pages/Chat.jsx')),
  About: lazyPage(() => import('../pages/About')),
};

let preloading = 0;
let wanted = null; // the page the reader is about to open
/** True while pages are being fetched ahead of a tap. */
export const isPreloading = () => preloading > 0;
async function preloadPage(key) {
  preloading += 1;
  try { await pages[key].preload(); } catch { /* the tap retries */ } finally { preloading -= 1; }
}

/** Download the code of the page behind an in-app path. */
export function preloadPath(path) {
  const key = pageKeyFor(path);
  if (key && pages[key]) wanted = preloadPage(key);
}

const slowConnection = () => {
  const conn = navigator.connection;
  return !!conn && (conn.saveData || /2g/.test(conn.effectiveType || ''));
};

/** The main pages and the work page, ready before the app's screen opens. */
export const preloadFirstPages = () =>
  (slowConnection() ? Promise.resolve() : Promise.all(IDLE_ORDER.slice(0, 9).map(preloadPage)));

/** Download the remaining pages in the background. */
export async function preloadAllPages() {
  if (slowConnection()) return;
  const queue = IDLE_ORDER.filter((key) => pages[key]);
  const worker = async () => {
    while (queue.length) {
      await wanted; // the pressed page gets the whole connection
      if (queue.length) await preloadPage(queue.shift());
    }
  };
  await Promise.all([worker(), worker()]);
}

/** Start the download the moment a link is pressed, hovered or focused. */
export function installIntentPreload() {
  const onIntent = (event) => {
    const el = event.target?.closest?.('a[href^="/"], [data-route]');
    if (el) preloadPath(el.dataset.route || el.getAttribute('href'));
  };
  const options = { capture: true, passive: true };
  const events = ['pointerdown', 'pointerover', 'focusin'];
  events.forEach((name) => document.addEventListener(name, onIntent, options));
  return () => events.forEach((name) => document.removeEventListener(name, onIntent, options));
}
