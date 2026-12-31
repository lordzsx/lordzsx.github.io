// Finds an anime by name on AniList, free and without a key, for watching together.
const QUERY = 'query($q:String,$t:MediaType){Page(perPage:12){media(search:$q,type:$t,isAdult:false,sort:SEARCH_MATCH){id idMal type format episodes startDate{year} title{romaji english} coverImage{large}}}}';
/** Only titles with the id the site's own pages use. */
export const toWorks = (media) => (media || []).filter((m) => m.idMal).map((m) => ({
  work: String(m.idMal), title: (m.title?.english || m.title?.romaji || '').slice(0, 200), cover: m.coverImage?.large || '', year: m.startDate?.year || null, episodes: m.episodes || null, film: m.format === 'MOVIE',
})).filter((w) => w.title);
export async function searchWorks(q, signal, type = 'ANIME') {
  const r = await fetch('https://graphql.anilist.co', { method: 'POST', signal, headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify({ query: QUERY, variables: { q, t: type } }) });
  if (!r.ok) throw new Error(`anilist ${r.status}`);
  return toWorks((await r.json()).data?.Page?.media);
}
