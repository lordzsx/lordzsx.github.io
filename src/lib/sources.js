/**
 * sources — "where else can I find this".
 *
 * Two groups:
 *  - OFFICIAL_*: licensed platforms (Shahid, Crunchyroll, Manga Plus, Webtoon…).
 *    These come from AniList's own external links and are shown first.
 *  - OTHER_SOURCES: the public sites people actually use. The app never hosts,
 *    proxies or scrapes them: tapping one opens SourceBrowser, which loads that
 *    site's search for *this* work inside the app when the site allows framing,
 *    and otherwise offers one tap to open it in a tab.
 */

const q = (t) => encodeURIComponent(String(t || '').trim());

/** Public sites, by kind. Each url() receives the work title. */
export const OTHER_SOURCES = {
  anime: [
    { key: 'anime4up', name: 'Anime4up', lang: 'ar', url: (t) => `https://anime4up.com/?s=${q(t)}` },
    { key: 'aniwit', name: 'Ani-Wit', lang: 'ar', url: (t) => `https://aniwit.tv/search?keyword=${q(t)}` },
    { key: 'prochan', name: 'ProChan', lang: 'ar', url: (t) => `https://prochan.net/search?q=${q(t)}` },
    { key: 'goanime', name: 'Go Anime', lang: 'en', url: (t) => `https://goanime.to/search?keyword=${q(t)}` },
    { key: 'animepulse', name: 'Anime Pulse', lang: 'en', url: (t) => `https://animepulse.com/search?q=${q(t)}` },
  ],
  manga: [
    { key: 'prochan', name: 'ProChan', lang: 'ar', url: (t) => `https://prochan.net/search?q=${q(t)}` },
    { key: 'elftoon', name: 'Elftoon', lang: 'ar', url: (t) => `https://elftoon.com/series?q=${q(t)}` },
    { key: 'comix', name: 'Comix', lang: 'en', url: (t) => `https://comix.to/search?q=${q(t)}` },
    { key: 'mgeko', name: 'Mgeko', lang: 'en', url: (t) => `https://www.mgeko.cc/search/?q=${q(t)}` },
    { key: 'comix-ar', name: 'Comix عربي', lang: 'ar', url: (t) => `https://comix.to/ar/search?q=${q(t)}` },
    { key: 'mgeko-ar', name: 'Mgeko عربي', lang: 'ar', url: (t) => `https://www.mgeko.cc/ar/search/?q=${q(t)}` },
  ],
};

export function otherSourcesFor(kind) {
  return OTHER_SOURCES[kind === 'anime' ? 'anime' : 'manga'] || [];
}
