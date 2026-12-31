// Newly announced works (sequels, adaptations, new manga/manhwa) straight from AniList,
// shaped like Jikan items so the same cards render them.
import { idsFromAniList } from './genres';
import { aniListWorkId } from './workId';

const Q = `query($t:MediaType,$p:Int){ Page(page:$p, perPage:18){ pageInfo{ hasNextPage } media(type:$t, status:NOT_YET_RELEASED, format_not:NOVEL, sort:ID_DESC, isAdult:false){
  idMal id format countryOfOrigin genres tags{ name rank } season seasonYear averageScore title{ romaji english } coverImage{ extraLarge large } startDate{ year month day } nextAiringEpisode{ episode airingAt } } } }`;

const FORMAT = { TV: 'TV', TV_SHORT: 'TV', MOVIE: 'Movie', OVA: 'OVA', ONA: 'ONA', SPECIAL: 'Special', MANGA: 'Manga', ONE_SHOT: 'One-shot' };

export async function announcedWorks(type, page = 1) {
  const r = await fetch('https://graphql.anilist.co', {
    method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ query: Q, variables: { t: type === 'manga' ? 'MANGA' : 'ANIME', p: page } }),
  });
  if (!r.ok) throw new Error(`AniList ${r.status}`);
  const d = (await r.json())?.data?.Page;
  const items = (d?.media || []).map(m => {
    const sd = m.startDate || {};
    const from = sd.year ? `${sd.year}-${String(sd.month || 1).padStart(2, '0')}-${String(sd.day || 1).padStart(2, '0')}T00:00:00+00:00` : null;
    let t = FORMAT[m.format] || '';
    if (type === 'manga') t = m.countryOfOrigin === 'KR' ? 'Manhwa' : (m.countryOfOrigin === 'CN' || m.countryOfOrigin === 'TW') ? 'Manhua' : t;
    return {
      // MyAnimeList lists most announcements late; until then the work keeps its AniList id.
      mal_id: m.idMal || aniListWorkId(m.id), title: m.title.romaji || m.title.english, title_english: m.title.english, type: t,
      status: 'Not yet aired', year: m.seasonYear || sd.year || null, score: m.averageScore ? m.averageScore / 10 : null,
      images: { jpg: { large_image_url: m.coverImage?.extraLarge || m.coverImage?.large, image_url: m.coverImage?.large } },
      aired: { from }, published: { from },
      genres: (m.genres || []).map((name) => ({ mal_id: idsFromAniList([name])[0] || 0, name })),
      filterIds: idsFromAniList(m.genres, m.tags),
      season: String(m.season || '').toLowerCase(), startMonth: sd.month || null, startDay: sd.day || null, nextAiringEpisode: m.nextAiringEpisode || null,
      _announced: true,
    };
  });
  return { items, hasNext: !!d?.pageInfo?.hasNextPage };
}
