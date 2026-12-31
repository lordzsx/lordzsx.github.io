/**
 * «مُقترح لك»: works that people who liked the reader's best works also liked
 * (AniList's recommendations), ordered by the reader's own taste. Two requests
 * at most, kept for the day and made again when the taste changes.
 */
import { gql, MEDIA_FIELDS, normalizeMedia } from './anilist';
import { filterItems, isTextBook, withSection } from './contentFilter';
import { readFeed, writeFeed } from './feedCache';
import { libraryKey } from './libraryKey.js';
import { getRatings } from './ratings';
import { isEmpty } from './ratingsCore.js';
import { getFavorites, getSection } from './storage';
import { currentAccountId } from './accountScope';
import { arrange, countVotes, genreTaste, pickSeeds, reasonOf } from './tasteCore.js';
import { aniListWorkId } from './workId';

const favoriteId = (f) => String(f.originalId ?? f.id ?? '').replace(/^mal_/, '');

/** Every work the reader touched, once, with what they think of it. */
export function myWorks() {
  const works = new Map();
  for (const section of ['anime', 'manga']) {
    for (const item of getSection(section)) {
      const key = libraryKey(section, item.malId);
      if (key) works.set(key, { key, section, title: item.title, status: item.status, genres: item.genre, at: Date.parse(item.createdAt) || 0 });
    }
  }
  for (const f of getFavorites()) {
    const section = f.type === 'manga' ? 'manga' : 'anime';
    const key = libraryKey(section, favoriteId(f));
    if (key) works.set(key, { key, section, title: f.title, genres: f.genre, at: 0, ...works.get(key), favorite: true });
  }
  for (const [key, r] of Object.entries(getRatings())) {
    if (isEmpty(r) || !r.s) continue;
    const have = works.get(key);
    works.set(key, { key, section: key.split(':')[0], title: r.t, genres: r.g, at: r.at, ...have, rating: r.s });
  }
  return [...works.values()];
}

const today = () => Math.floor(Date.now() / 86400000);
const keyOf = (section, item) => libraryKey(section, item.mal_id || aniListWorkId(item._anilist_id));
const knownIn = (known, m) => {
  const section = m.type === 'MANGA' ? 'manga' : 'anime';
  return known.has(`${section}:${m.idMal}`) || known.has(`${section}:al:${m.id}`);
};

/** The works of one request, asked for by MyAnimeList or AniList number. */
async function askSeeds(seeds) {
  const groups = { am: [], aa: [], mm: [], ma: [] };
  for (const s of seeds) {
    const id = s.key.slice(s.key.indexOf(':') + 1);
    const own = /^al:(\d+)$/.exec(id);
    if (own) groups[`${s.section[0]}a`].push(Number(own[1]));
    else if (/^\d+$/.test(id)) groups[`${s.section[0]}m`].push(Number(id));
  }
  const parts = Object.entries(groups).filter(([, ids]) => ids.length).map(([name, ids]) => `${name}: Page(perPage: ${ids.length}){ media(${name[1] === 'a' ? 'id_in' : 'idMal_in'}: [${ids}], type: ${name[0] === 'a' ? 'ANIME' : 'MANGA'}){ id idMal type relations{ nodes{ id } } recommendations(sort: RATING_DESC, perPage: 14){ nodes{ rating mediaRecommendation{ id idMal type } } } } }`);
  if (!parts.length) return [];
  const data = await gql(`{ ${parts.join(' ')} }`);
  return Object.values(data).flatMap((page) => page?.media || []);
}

async function find(works, seeds) {
  const known = new Set(works.map((w) => w.key));
  const bySeed = new Map(seeds.map((s) => [s.key, s]));
  const media = await askSeeds(seeds);
  // Another part or version of a work the reader knows is no discovery.
  const family = new Set(media.flatMap((m) => (m.relations?.nodes || []).map((n) => n.id)));
  const votes = countVotes(media.map((m) => {
    const section = m.type === 'MANGA' ? 'manga' : 'anime';
    const seed = bySeed.get(`${section}:${m.idMal}`) || bySeed.get(`${section}:al:${m.id}`);
    const list = (m.recommendations?.nodes || []).filter((r) => r.mediaRecommendation && !family.has(r.mediaRecommendation.id) && !knownIn(known, r.mediaRecommendation))
      .map((r) => ({ id: r.mediaRecommendation.id, votes: r.rating }));
    return { seed, list };
  }).filter((f) => f.seed));
  const ids = [...votes].sort((a, b) => b[1].score - a[1].score).slice(0, 50).map(([id]) => id);
  if (!ids.length) return [];
  const { Page } = await gql(`{ Page(perPage: 50){ media(id_in: [${ids}]){ ${MEDIA_FIELDS} relations{ edges{ relationType node{ type } } } } } }`);
  const candidates = [];
  for (const m of Page?.media || []) {
    // Nobody starts at a second season, and nothing can be watched before it is out.
    if (m.status === 'NOT_YET_RELEASED' || (m.relations?.edges || []).some((e) => e.relationType === 'PREQUEL' && e.node?.type === m.type)) continue;
    const section = m.type === 'MANGA' ? 'manga' : 'anime';
    const item = normalizeMedia(m);
    if (!item || isTextBook(item) || !filterItems([withSection(item, section)]).length) continue;
    if (!item.mal_id) { item.mal_id = aniListWorkId(m.id); item.malId = item.mal_id; }
    candidates.push({ ...votes.get(m.id), item, section, genres: (m.genres || []).join(',') });
  }
  return arrange(candidates, genreTaste(works)).map((c) => ({ item: c.item, section: c.section, reason: reasonOf(c.seed) }));
}

const cacheKey = () => `foryou:${currentAccountId() || 'guest'}`;
const signature = (seeds) => JSON.stringify([today(), seeds.map((s) => [s.key, s.liking])]);
const fresh = (list, known) => list.filter((x) => !known.has(keyOf(x.section, x.item)));

/** What was found last, at once: [{ item, section, reason }]. Works added since are gone from it. */
export function lastSuggestions() {
  return fresh(readFeed(cacheKey())?.data?.list || [], new Set(myWorks().map((w) => w.key)));
}

/** Null when the reader has no liked work yet, so there is nothing to go by. */
export async function suggestions() {
  const works = myWorks();
  const seeds = pickSeeds(works, today());
  if (!seeds.length) return null;
  const key = cacheKey();
  const sign = signature(seeds);
  const kept = readFeed(key)?.data;
  if (kept?.sign === sign) return fresh(kept.list, new Set(works.map((w) => w.key)));
  const list = await find(works, seeds);
  writeFeed(key, { sign, list });
  return list;
}

export const hasTaste = () => pickSeeds(myWorks()).length > 0;
