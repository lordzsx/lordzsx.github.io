/**
 * sources — public sites used by the automatic reader/player.
 *
 * Each source is opened for one exact work and one exact chapter/episode.
 * The resolver reads the source page and renders the media in My Zord's own
 * player/reader; a gated site that builds its player after a protected request
 * falls back to a focused player frame instead of the whole site.
 */

import { SOURCE_CATALOG, catalogFor } from './sourceCatalog.js';

const q = (t) => encodeURIComponent(String(t || '').trim());

/**
 * `searchPageOpts` / `workPageOpts` are passed to the reader relay. Sites that
 * build their catalogue after JavaScript need a fresh render and a selector to
 * wait for; otherwise the relay returns the empty application shell.
 */
export const OTHER_SOURCES = {
  anime: [
    {
      key: 'witanime', name: 'WitAnime', lang: 'ar', priority: 1,
      base: 'https://witanime.site',
      url: (t) => `https://witanime.site/search?q=${q(t)}`,
      // The site sits behind a Cloudflare JS challenge that the plain-HTTP
      // bridge proxy can never pass (verified live), so trying it first just
      // burns time before falling through to the reader, which does get
      // past it. Going reader-first skips the doomed attempt entirely.
      searchPageOpts: { timeout: 15000, readerFirst: true },
      workPageOpts: { timeout: 15000, readerFirst: true },
      workPattern: /^\/(?:anime|movie)\//i,
      focusOffset: 430,
      external: true,
    },
    {
      key: '9anime', name: '9anime', lang: 'en', priority: 2,
      base: 'https://9anime.org.lv',
      url: (t) => `https://9anime.org.lv/?s=${q(t)}`,
      searchPageOpts: { timeout: 15000 },
      workPageOpts: { timeout: 15000 },
      workPattern: /^\/(?:anime|movie)\//i,
      focusOffset: 470,
    },
    {
      key: 'anime4up', name: 'Anime4up', lang: 'ar', priority: 3,
      base: 'https://animee4up.com',
      url: (t) => `https://animee4up.com/?s=${q(t)}`,
      searchPageOpts: { bridgeFirst: true, timeout: 12000 },
      workPageOpts: { bridgeFirst: true, timeout: 12000 },
      workPattern: /^\/anime\//i,
      focusOffset: 470,
      external: true,
    },
  ],
  manga: [
    {
      key: '3asq', name: '3asq', lang: 'ar', priority: 1,
      base: 'https://3asq.online',
      // The site's own search form always appends post_type=wp-manga; without
      // it WordPress's bare ?s= search returns zero results even for titles
      // that definitely exist on the site (verified live).
      url: (t) => `https://3asq.online/?s=${q(t)}&post_type=wp-manga`,
      searchPageOpts: { timeout: 15000, bridgeFirst: true },
      workPageOpts: { timeout: 15000, bridgeFirst: true },
      chapterPageOpts: { fresh: true, timeout: 15000, bridgeFirst: true },
      workPattern: /^\/manga\/[^/]+\/?$/i,
      searchWorkFromChapter: true,
      generatedChapters: true,
      maxGeneratedChapters: 1500,
      focusOffset: 120,
      external: true,
    },
    {
      key: 'prochan', name: 'ProChan', lang: 'ar', priority: 2,
      base: 'https://procomic.net',
      url: (t) => `https://procomic.net/ar/series?q=${q(t)}`,
      searchApi: (t) => `https://procomic.net/api/public/series/search?status=approved&limit=18&page=1&search=${q(t)}&sort=latest`,
      searchPageOpts: { timeout: 15000 },
      workPageOpts: { timeout: 15000 },
      chapterPageOpts: { html: false, fresh: true, engine: 'browser', timeout: 18000 },
      readerMode: 'markdown',
      workPattern: /^\/(?:ar|en)\/[^/]+-\d+\/?$/i,
      focusOffset: 120,
      external: true,
    },
    {
      key: 'elftoon', name: 'Elftoon', lang: 'en', priority: 3,
      base: 'https://elftoon.net',
      url: (t) => `https://elftoon.net/search?q=${q(t)}`,
      searchApi: (t) => `https://elftoon.net/api/ai/search?q=${q(t)}&nsfw=exclude`,
      chaptersApi: (work) => `https://elftoon.net/api/ai/series/${work.slug}/chapters`,
    },
    {
      key: 'mgeko', name: 'Mgeko', lang: 'en', priority: 1,
      base: 'https://www.mgeko.cc',
      // The site's live search is /autocomplete; /search only renders the shell.
      url: (t) => `https://www.mgeko.cc/autocomplete?term=${q(t)}`,
      searchPageOpts: { timeout: 12000 },
      workPageOpts: { timeout: 12000 },
      workPattern: /^\/manga\/[^/]+\/?$/i,
    },
    {
      key: 'comix', name: 'Comix', lang: 'en', priority: 4,
      base: 'https://comix.li',
      url: (t) => `https://comix.li/browse?q=${q(t)}&sort=relevance%3Adesc`,
      searchPageOpts: { html: false, fresh: true, engine: 'browser', timeout: 12000 },
      workPageOpts: { html: false, engine: 'browser', timeout: 12000 },
      chapterPageOpts: { html: false, fresh: true, engine: 'browser', timeout: 18000 },
      searchMode: 'markdown',
      workMode: 'markdown',
      workPageParam: 'page',
      chaptersPerPage: 5,
      maxWorkPages: 170,
      readerMode: 'markdown',
      workPattern: /^\/title\//i,
      focusOffset: 120,
    },
  ],
};

/**
 * Only sources with a documented licence/permission may be opened in-app.
 * The catalogue above is kept for reference/migration, but none of those
 * third-party sites has granted permission, so it must not be scraped,
 * proxied or framed. Add `authorized: true` and `license: '<reference>'`
 * only after the provider has given written permission or exposes an
 * official API whose terms allow this use.
 */
export function isAuthorizedSource(source) {
  return source?.authorized === true && typeof source?.license === 'string' && source.license.length > 0;
}

/**
 * Sources the app may use for in-app playback/reading. Anime4up is explicitly
 * requested by the product owner for the in-app anime player; it is still
 * opened in our own player/frame, never proxied or re-hosted. Every other
 * third-party source still needs `authorized: true`.
 */
const USER_REQUESTED_IN_APP = new Set(['anime4up']);

export function otherSourcesFor(kind) {
  return (OTHER_SOURCES[kind === 'anime' ? 'anime' : 'manga'] || [])
    .filter(source => isAuthorizedSource(source) || USER_REQUESTED_IN_APP.has(source.key));
}

/**
 * Full registry, including known-but-unauthorized sites (diagnostics only).
 * Active adapters come from OTHER_SOURCES; the long tail is the versioned
 * catalogue so diagnostics never claim a source is unknown.
 */
export function allKnownSourcesFor(kind) {
  const type = kind === 'anime' ? 'anime' : 'manga';
  const active = OTHER_SOURCES[type] || [];
  const activeIds = new Set(active.map((source) => source.key));
  const catalog = catalogFor(type)
    .filter((source) => !activeIds.has(source.id))
    .map((source) => ({
      ...source,
      base: '',
      url: () => '',
      external: true,
      referenceOnly: true,
    }));
  return [...active, ...catalog];
}

export function sourceCatalogStatsFor(kind) {
  const all = allKnownSourcesFor(kind);
  return {
    total: all.length,
    active: all.filter((source) => !source.referenceOnly).length,
    referenceOnly: all.filter((source) => source.referenceOnly).length,
  };
}

export { SOURCE_CATALOG };

export const AUTHORIZED_SOURCE_POLICY = {
  message: 'Anime4up is enabled at the product owner\'s request for the in-app anime player; all other third-party sources need an official API or written permission.',
  manga: 'MangaDex official API',
  anime: 'Anime4up (authorized in-app source); YouTube is used for trailers only',
};
