/**
 * sources — public sites used by the automatic reader/player.
 *
 * Each source is opened for one exact work and one exact chapter/episode.
 * The resolver reads the source page and renders the media in My Zord's own
 * player/reader; a gated site that builds its player after a protected request
 * falls back to a focused player frame instead of the whole site.
 */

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
      searchPageOpts: { timeout: 30000 },
      workPageOpts: { timeout: 30000 },
      focusOffset: 430,
    },
    {
      key: 'anime4up', name: 'Anime4up', lang: 'ar', priority: 2,
      base: 'https://4n.sy462wn.shop',
      url: (t) => `https://4n.sy462wn.shop/?s=${q(t)}`,
      searchPageOpts: { timeout: 30000 },
      workPageOpts: { timeout: 30000 },
      focusOffset: 470,
    },
  ],
  manga: [
    {
      key: 'elftoon', name: 'Elftoon', lang: 'en', priority: 1,
      base: 'https://elftoon.net',
      url: (t) => `https://elftoon.net/search?q=${q(t)}`,
      searchApi: (t) => `https://elftoon.net/api/ai/search?q=${q(t)}&nsfw=exclude`,
      chaptersApi: (work) => `https://elftoon.net/api/ai/series/${work.slug}/chapters`,
    },
    {
      key: 'mgeko', name: 'Mgeko', lang: 'en', priority: 2,
      base: 'https://www.mgeko.cc',
      url: (t) => `https://www.mgeko.cc/search/?search=${q(t)}`,
      searchPageOpts: { timeout: 30000 },
      workPageOpts: { timeout: 30000 },
    },
    {
      key: 'comix', name: 'Comix', lang: 'en', priority: 3,
      base: 'https://comix.li',
      url: (t) => `https://comix.li/browse?q=${q(t)}`,
      searchPageOpts: { html: false, fresh: true, engine: 'browser', timeout: 35000 },
      workPageOpts: { fresh: true, timeout: 30000 },
      chapterPageOpts: { html: false, fresh: true, engine: 'browser', timeout: 35000 },
      searchMode: 'markdown',
      readerMode: 'markdown',
      focusOffset: 120,
    },
  ],
};

export function otherSourcesFor(kind) {
  return OTHER_SOURCES[kind === 'anime' ? 'anime' : 'manga'] || [];
}
