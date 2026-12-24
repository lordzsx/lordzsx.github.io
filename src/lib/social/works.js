// Finds a title by name on AniList, free and without a key.
const QUERY = `query($q:String){Page(perPage:20){media(search:$q,isAdult:false,format_not:NOVEL,sort:SEARCH_MATCH){id idMal type startDate{year} title{romaji english} coverImage{large}}}}`;
/** [{ type, id, source?, title, cover, year }] with the ids My Zord's own pages use. */
export async function searchWorks(q, signal) {
  const r = await fetch('https://graphql.anilist.co', { method: 'POST', signal, headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify({ query: QUERY, variables: { q } }) });
  if (!r.ok) throw new Error(`anilist ${r.status}`);
  return toWorks((await r.json()).data?.Page?.media);
}
export const toWorks = (media) => (media || []).map((m) => ({
  type: m.type === 'MANGA' ? 'manga' : 'anime', id: String(m.idMal || m.id), ...(m.idMal ? {} : { source: 'al' }),
  title: (m.title.english || m.title.romaji || '').slice(0, 200), cover: m.coverImage?.large || undefined, year: m.startDate?.year || undefined,
})).filter((w) => w.title);
