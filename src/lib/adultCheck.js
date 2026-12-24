/**
 * adultCheck.js — finds out whether a work is +18 when all we have is its id
 * or its title.
 *
 * MyAnimeList's recommendations, relations and character roles carry only an
 * id and a name, and the Comix feed only a title, so the content filter has
 * nothing to judge. AniList answers for 50 works per request; the answers are
 * remembered on the device and banned ids go to the content filter, which
 * then hides the work everywhere.
 */
import { canViewAdult, isBlocked, isRestrictedWork, isTextBook, markRestrictedId, withSection } from './contentFilter.js';

const API = 'https://graphql.anilist.co';
const STORE_KEY = 'zord_age_check_v2';
const BATCH = 50;
const DAY = 86400000;
const TTL_DAYS = { ok: 60, unknown: 7 };
const MAX_STORED = 8000;

let store = null;

function readStore() {
  if (store) return store;
  try { store = JSON.parse(localStorage.getItem(STORE_KEY) || 'null'); } catch { /* unreadable */ }
  if (!store || typeof store !== 'object' || Array.isArray(store)) store = {};
  return store;
}

function saveStore() {
  const keys = Object.keys(store || {});
  if (keys.length > MAX_STORED) {
    for (const key of keys.slice(0, keys.length - MAX_STORED)) delete store[key];
  }
  try { localStorage.setItem(STORE_KEY, JSON.stringify(store)); } catch { /* full: memory only */ }
}

const today = () => Math.floor(Date.now() / DAY);
const keyFor = (section, id) => `${section}:${id}`;

function numericId(value) {
  const id = String(value ?? '').replace(/^mal_/, '');
  return /^\d+$/.test(id) ? Number(id) : null;
}

/** 'ok' | 'banned' | 'book' (a text book, hidden in every mode) | 'unknown' | null (never asked, or the answer is old). */
export function knownVerdict(section, id) {
  const row = readStore()[keyFor(section, id)];
  if (!row) return null;
  const [verdict, day] = row;
  if (TTL_DAYS[verdict] && today() - day > TTL_DAYS[verdict]) return null;
  return verdict;
}

async function ask(query, variables) {
  const res = await fetch(API, {
    method: 'POST',
    headers: { 'content-type': 'application/json', accept: 'application/json' },
    body: JSON.stringify({ query, variables }),
  });
  if (!res.ok) throw new Error(`AniList ${res.status}`);
  return (await res.json())?.data || {};
}

// AniList lists a tag such as «Boys' Love» on works where it is a side note.
// Only a tag that describes the work itself counts as its category.
function isRestrictedMedia(media) {
  return isRestrictedWork({
    isAdult: media.isAdult,
    genres: media.genres,
    tags: (media.tags || []).filter((tag) => (tag.rank ?? 100) >= 85),
  });
}

const IDS_Q = `query($ids:[Int],$type:MediaType){Page(perPage:${BATCH}){media(idMal_in:$ids,type:$type){idMal format isAdult genres tags{name rank}}}}`;

/** Asks about up to 50 ids of one section and remembers every answer. */
export async function askAboutIds(section, ids) {
  const data = await ask(IDS_Q, { ids, type: section === 'manga' ? 'MANGA' : 'ANIME' });
  const found = new Map((data.Page?.media || []).map((media) => [Number(media.idMal), media]));
  const answers = readStore();
  let banned = 0;
  for (const id of ids) {
    const media = found.get(Number(id));
    const verdict = !media ? 'unknown' : isTextBook(media) ? 'book' : isRestrictedMedia(media) ? 'banned' : 'ok';
    answers[keyFor(section, id)] = [verdict, today()];
    if (verdict === 'banned' || verdict === 'book') {
      banned += 1;
      markRestrictedId({ malId: String(id), section, isAdult: true });
    }
  }
  saveStore();
  return banned;
}

const hasDetails = (entry) => !!(entry?.rating || entry?.contentRating || entry?.genres?.length);

/**
 * Keeps only the entries known to be allowed. `sectionFor` gives each entry's
 * section; `idFor` its MAL id. An entry nobody can vouch for is left out: a
 * missing suggestion is better than a banned one.
 */
export async function onlyAllowed(entries, sectionFor, idFor = (entry) => entry?.mal_id ?? entry?.malId) {
  const list = (entries || []).filter(Boolean);
  const sectionOf = typeof sectionFor === 'function' ? sectionFor : () => sectionFor;
  const allowed = (entry) => !isBlocked(withSection({ ...entry, mal_id: idFor(entry) }, sectionOf(entry)));
  const first = list.filter(allowed);

  const missing = { anime: new Set(), manga: new Set() };
  for (const entry of first) {
    const id = numericId(idFor(entry));
    if (id && !hasDetails(entry) && !knownVerdict(sectionOf(entry), id)) missing[sectionOf(entry)].add(id);
  }
  for (const section of ['anime', 'manga']) {
    const ids = [...missing[section]];
    for (let i = 0; i < ids.length; i += BATCH) {
      try { await askAboutIds(section, ids.slice(i, i + BATCH)); } catch { /* stays unverified */ }
    }
  }
  const unlocked = canViewAdult();
  return first.filter((entry) => {
    if (hasDetails(entry)) return true;
    const id = numericId(idFor(entry));
    const verdict = id ? knownVerdict(sectionOf(entry), id) : null;
    return unlocked ? verdict !== 'book' : verdict === 'ok';
  });
}

const norm = (value) => String(value || '').toLowerCase().normalize('NFKD').replace(/[^\p{L}\p{N}]+/gu, '');
const TITLE_BATCH = 10;

/** The same check for rows that have a title and no id (the Comix feed). */
export async function onlyAllowedTitles(rows, section = 'manga') {
  const first = (rows || []).filter((row) => !isBlocked(withSection(row, section)));
  if (canViewAdult()) return first;
  const answers = readStore();
  const keyOf = (row) => `title:${norm(row.title)}`;
  const fresh = (key) => {
    const row = answers[key];
    return !!row && (row[0] === 'banned' || today() - row[1] <= TTL_DAYS[row[0]]);
  };
  const missing = [...new Map(first.filter((row) => norm(row.title) && !fresh(keyOf(row))).map((row) => [keyOf(row), row])).values()];
  for (let i = 0; i < missing.length; i += TITLE_BATCH) {
    const chunk = missing.slice(i, i + TITLE_BATCH);
    const args = chunk.map((_, n) => `$t${n}:String`).join(',');
    const body = chunk.map((_, n) => `r${n}:Page(perPage:4){media(search:$t${n},type:${section === 'manga' ? 'MANGA' : 'ANIME'},format_not:NOVEL){isAdult genres tags{name rank} title{romaji english native} synonyms}}`).join(' ');
    try {
      const data = await ask(`query(${args}){${body}}`, Object.fromEntries(chunk.map((row, n) => [`t${n}`, row.title])));
      chunk.forEach((row, n) => {
        const wanted = norm(row.title);
        const same = (data[`r${n}`]?.media || []).filter((media) => [
          media.title?.romaji, media.title?.english, media.title?.native, ...(media.synonyms || []),
        ].some((title) => norm(title) === wanted));
        const verdict = !same.length ? 'unknown' : same.some(isRestrictedMedia) ? 'banned' : 'ok';
        answers[keyOf(row)] = [verdict, today()];
      });
    } catch { break; }
  }
  if (missing.length) saveStore();
  return first.filter((row) => answers[keyOf(row)]?.[0] === 'ok');
}
