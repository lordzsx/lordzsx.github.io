/**
 * sourceCatalog — the full, versioned inventory behind the source aggregator.
 *
 * These are reference/health entries only. A catalogue row does not grant
 * permission to scrape, proxy or frame a site. The resolver may open only a
 * source whose `adapter` is implemented AND which is authorised in sources.js
 * (Anime4up is the product owner's explicit in-app exception; metadata APIs
 * such as AniList, Jikan, MangaDex, Comix and Kitsu have their own clients).
 *
 * Keeping the long tail here has two practical uses:
 *   - diagnostics can say "known but not enabled" instead of pretending the
 *     system has never heard of a source;
 *   - new adapters are added in one place without touching the player UI.
 */

export const SOURCE_CATEGORIES = Object.freeze({
  OFFICIAL: 'official',
  COMMUNITY: 'community',
  ARCHIVE: 'archive',
  INDEX: 'index',
  ARABIC: 'arabic',
});

const row = (id, name, category, kind = 'anime', extra = {}) => ({
  id,
  key: id,
  name,
  category,
  kind,
  lang: extra.lang || 'en',
  adapter: extra.adapter || null,
  active: extra.active === true,
  ...extra,
});

export const SOURCE_CATALOG = Object.freeze([
  row('witanime', 'WitAnime', SOURCE_CATEGORIES.ARABIC, 'anime', { lang: 'ar' }),
  row('hianime', 'HiAnime', SOURCE_CATEGORIES.COMMUNITY),
  row('okanime', 'OkAnime', SOURCE_CATEGORIES.COMMUNITY, 'anime', { lang: 'ar' }),
  row('animeblkom', 'AnimeBlkom', SOURCE_CATEGORIES.ARABIC, 'anime', { lang: 'ar' }),
  row('animelek', 'Animelek', SOURCE_CATEGORIES.ARABIC, 'anime', { lang: 'ar' }),
  row('9anime', '9Anime / AniWave', SOURCE_CATEGORIES.COMMUNITY),
  row('animehq', 'AnimeHQ', SOURCE_CATEGORIES.COMMUNITY),
  row('yoanime', 'Yo-Anime', SOURCE_CATEGORIES.ARABIC, 'anime', { lang: 'ar' }),
  row('animefreak', 'AnimeFreak', SOURCE_CATEGORIES.COMMUNITY),
  row('animerco', 'Animerco', SOURCE_CATEGORIES.ARABIC, 'anime', { lang: 'ar' }),
  row('jkanime', 'JKAnime', SOURCE_CATEGORIES.COMMUNITY, 'anime', { lang: 'es' }),
  row('gogoanime', 'GoGoAnime', SOURCE_CATEGORIES.COMMUNITY),
  row('animeplanet', 'Anime-Planet', SOURCE_CATEGORIES.INDEX),
  row('retrocrush', 'RetroCrush', SOURCE_CATEGORIES.OFFICIAL),
  row('tubitv', 'Tubi TV', SOURCE_CATEGORIES.OFFICIAL),
  row('plutotv', 'Pluto TV', SOURCE_CATEGORIES.OFFICIAL),
  row('crunchyroll', 'Crunchyroll', SOURCE_CATEGORIES.OFFICIAL),
  row('tver', 'TVer', SOURCE_CATEGORIES.OFFICIAL, 'anime', { lang: 'ja' }),
  row('abema', 'ABEMA', SOURCE_CATEGORIES.OFFICIAL, 'anime', { lang: 'ja' }),
  row('animeslayer', 'Anime Slayer', SOURCE_CATEGORIES.ARABIC, 'anime', { lang: 'ar' }),
  row('animerift', 'Anime Rift', SOURCE_CATEGORIES.COMMUNITY),
  row('shahiid', 'Shahiid Anime', SOURCE_CATEGORIES.ARABIC, 'anime', { lang: 'ar' }),
  row('anyanime', 'Any Anime', SOURCE_CATEGORIES.COMMUNITY),
  row('aranime', 'Ar-Anime', SOURCE_CATEGORIES.ARABIC, 'anime', { lang: 'ar' }),
  row('addanime', 'Add Anime', SOURCE_CATEGORIES.COMMUNITY),
  row('animeone', 'anime.one', SOURCE_CATEGORIES.COMMUNITY),
  row('anichart', 'AniChart', SOURCE_CATEGORIES.INDEX),
  row('myanimelist', 'MyAnimeList', SOURCE_CATEGORIES.INDEX, 'both'),
  row('anilist', 'AniList', SOURCE_CATEGORIES.INDEX, 'both'),
  row('animepahe', 'AnimePahe', SOURCE_CATEGORIES.COMMUNITY),
  row('anicrush', 'AniCrush', SOURCE_CATEGORIES.COMMUNITY),
  row('animedao', 'AnimeDao', SOURCE_CATEGORIES.COMMUNITY),
  row('animekisa', 'Anime-Kisa', SOURCE_CATEGORIES.COMMUNITY),
  row('animixplay', 'AniMixPlay (archive)', SOURCE_CATEGORIES.ARCHIVE),
  row('zoro', 'Zoro / archive variants', SOURCE_CATEGORIES.ARCHIVE),
  row('nyaa', 'Nyaa', SOURCE_CATEGORIES.INDEX),
  row('animetosho', 'AnimeTosho', SOURCE_CATEGORIES.INDEX),
  row('hidive', 'HIDIVE', SOURCE_CATEGORIES.OFFICIAL),
  row('bilibili', 'Bilibili', SOURCE_CATEGORIES.OFFICIAL, 'anime', { lang: 'zh' }),
  row('anidb', 'AniDB', SOURCE_CATEGORIES.INDEX),
  row('kitsu', 'Kitsu', SOURCE_CATEGORIES.INDEX, 'both'),
  row('ann', 'Anime News Network', SOURCE_CATEGORIES.INDEX, 'both'),
  row('shanaproject', 'ShanaProject', SOURCE_CATEGORIES.INDEX),
  row('subsplease', 'SubsPlease', SOURCE_CATEGORIES.INDEX),
  row('animefox', 'AnimeFox', SOURCE_CATEGORIES.COMMUNITY),
  row('kaido', 'Kaido', SOURCE_CATEGORIES.COMMUNITY),
  row('allanime', 'AllAnime', SOURCE_CATEGORIES.COMMUNITY),
  row('yugenanime', 'YugenAnime', SOURCE_CATEGORIES.COMMUNITY),
  row('kickassanime', 'KickAssAnime', SOURCE_CATEGORIES.COMMUNITY),
  row('animesuge', 'AnimeSuge', SOURCE_CATEGORIES.COMMUNITY),
  row('animixplay-legacy', 'AniMixPlay (legacy)', SOURCE_CATEGORIES.ARCHIVE),
  row('4anime', '4Anime', SOURCE_CATEGORIES.ARCHIVE),
  row('kisskim', 'KissAnime (legacy)', SOURCE_CATEGORIES.ARCHIVE),
  row('masterani', 'Masterani (legacy)', SOURCE_CATEGORIES.ARCHIVE),
  row('animeflv', 'AnimeFLV', SOURCE_CATEGORIES.COMMUNITY, 'anime', { lang: 'es' }),
  row('tioanime', 'TioAnime', SOURCE_CATEGORIES.COMMUNITY, 'anime', { lang: 'es' }),
  row('monoschinos', 'Monoschinos', SOURCE_CATEGORIES.COMMUNITY, 'anime', { lang: 'es' }),
  row('animefenix', 'AnimeFenix', SOURCE_CATEGORIES.COMMUNITY, 'anime', { lang: 'es' }),
  row('animesaturn', 'AnimeSaturn', SOURCE_CATEGORIES.COMMUNITY, 'anime', { lang: 'it' }),
  row('animeunity', 'AnimeUnity', SOURCE_CATEGORIES.COMMUNITY, 'anime', { lang: 'it' }),
  row('voiranime', 'VoirAnime', SOURCE_CATEGORIES.COMMUNITY, 'anime', { lang: 'fr' }),
  row('animesama', 'AnimeSama', SOURCE_CATEGORIES.COMMUNITY, 'anime', { lang: 'fr' }),
  row('anizone', 'AniZone', SOURCE_CATEGORIES.COMMUNITY),
  row('miruro', 'Miruro', SOURCE_CATEGORIES.COMMUNITY),
  row('livechart', 'LiveChart.me', SOURCE_CATEGORIES.INDEX),
  row('anime4up', 'Anime4up', SOURCE_CATEGORIES.ARABIC, 'anime', {
    lang: 'ar', adapter: 'anime4up', active: true, authorized: true,
    license: 'opened in My Zord own player at the product owner request',
  }),
]);

export function catalogFor(kind) {
  return SOURCE_CATALOG.filter((source) => source.kind === 'both' || source.kind === kind);
}

export function catalogSourceById(id) {
  return SOURCE_CATALOG.find((source) => source.id === id || source.key === id) || null;
}

export const SOURCE_CATALOG_STATS = Object.freeze({
  total: SOURCE_CATALOG.length,
  activeAdapters: SOURCE_CATALOG.filter((source) => source.active).length,
  official: SOURCE_CATALOG.filter((source) => source.category === SOURCE_CATEGORIES.OFFICIAL).length,
  index: SOURCE_CATALOG.filter((source) => source.category === SOURCE_CATEGORIES.INDEX).length,
  archive: SOURCE_CATALOG.filter((source) => source.category === SOURCE_CATEGORIES.ARCHIVE).length,
});
