/**
 * Brings a list from AniList (by user name) or MyAnimeList (by its export file)
 * into the library. Nothing is saved until the reader has seen the summary.
 * Every work passes the same content rules as the rest of the app, and one
 * whose details cannot be read is left out, because it cannot be checked.
 */
import { normalizeMedia, MEDIA_FIELDS } from './anilist';
import { isAdultWork, isBlocked, isTextBook, withSection } from './contentFilter';
import { getBestImage } from './imageUtils';
import { addImportedDates } from './importedDates';
import { dropRepeats, readAniListEntry, readMalExport, statusWord, unitsDone } from './listImportCore';
import { getRating, saveRatings } from './ratings';
import { cleanScore } from './ratingsCore';
import { markMany, pendingMarks } from './readMarks';
import { isPlanned, workKey } from './sameWork';
import { addItemsBatch, getSection } from './storage';
import { getDisplayTitle } from './titleSystem';

const API = 'https://graphql.anilist.co';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/** An error whose `code` the page turns into a sentence. */
class ImportError extends Error { constructor(code) { super(code); this.code = code; } }

async function ask(query, variables, tries = 4) {
  for (let i = 0; ; i += 1) {
    let res;
    try {
      res = await fetch(API, {
        method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ query, variables }), signal: AbortSignal.timeout(30000),
      });
    } catch { if (i + 1 < tries) { await wait(1500); continue; } throw new ImportError('network'); }
    if (res.status === 429 && i + 1 < tries) { await wait((Number(res.headers.get('Retry-After')) || 60) * 1000); continue; }
    const body = await res.json().catch(() => null);
    if (body?.data && !body.errors) return body.data;
    const why = String(body?.errors?.[0]?.message || '');
    if (/private/i.test(why)) throw new ImportError('private');
    if (res.status === 404 || /not found/i.test(why)) throw new ImportError('user');
    if (i + 1 >= tries) throw new ImportError('network');
    await wait(1500);
  }
}

/** Split into works that may come in and those left out by the content rules. */
function sort(pairs) {
  const works = [];
  let blocked = 0;
  for (const { entry, media } of pairs) {
    const item = normalizeMedia(media);
    if (!item || isTextBook(item) || isBlocked(withSection(item, entry.section))) { blocked += 1; continue; }
    works.push({ entry, item, id: item.mal_id ? String(item.mal_id) : `al:${item._anilist_id}` });
  }
  return { works, blocked };
}

const LIST_QUERY = `query($name:String,$type:MediaType,$chunk:Int){ MediaListCollection(userName:$name, type:$type, chunk:$chunk, perChunk:500){ hasNextChunk lists{ entries{ status score(format: POINT_10) progress updatedAt completedAt{ year month day } media{ ${MEDIA_FIELDS} } } } } }`;

export async function readAniList(name, onStep = (_n) => {}) {
  const pairs = [];
  for (const [type, section] of [['ANIME', 'anime'], ['MANGA', 'manga']]) {
    for (let chunk = 1; chunk <= 40; chunk += 1) {
      const { MediaListCollection: got } = await ask(LIST_QUERY, { name, type, chunk });
      for (const list of got?.lists || []) {
        for (const e of list.entries || []) {
          const entry = readAniListEntry(e, section);
          if (entry) pairs.push({ entry, media: e.media });
        }
      }
      onStep(pairs.length);
      if (!got?.hasNextChunk) break;
    }
  }
  const media = new Map(pairs.map((p) => [p.entry, p.media]));
  const unique = dropRepeats(pairs.map((p) => p.entry)).map((entry) => ({ entry, media: media.get(entry) }));
  return { ...sort(unique), missing: [] };
}

async function fileText(file) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (bytes[0] !== 0x1f || bytes[1] !== 0x8b) return new TextDecoder().decode(bytes);
  if (typeof DecompressionStream === 'undefined') throw new ImportError('gzip');
  try { return await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).text(); }
  catch { throw new ImportError('file'); }
}

const PAGE = 50;
export async function readMalFile(file, onStep = (_n, _all) => {}) {
  const entries = readMalExport(await fileText(file));
  if (!entries) throw new ImportError('file');
  if (!entries.length) throw new ImportError('empty');
  const pairs = [];
  const missing = [];
  let seen = 0;
  for (const section of ['anime', 'manga']) {
    const mine = entries.filter((e) => e.section === section);
    for (let i = 0; i < mine.length; i += PAGE) {
      const part = mine.slice(i, i + PAGE);
      const { Page } = await ask(`query($ids:[Int]){ Page(perPage:${PAGE}){ media(idMal_in:$ids, type:${section.toUpperCase()}){ ${MEDIA_FIELDS} } } }`, { ids: part.map((e) => Number(e.malId)) });
      const byId = new Map((Page?.media || []).map((m) => [String(m.idMal), m]));
      for (const entry of part) {
        const media = byId.get(entry.malId);
        if (media) pairs.push({ entry, media }); else missing.push(entry);
      }
      seen += part.length;
      onStep(seen, entries.length);
    }
  }
  return { ...sort(pairs), missing };
}

function rowFor({ entry, item, id }) {
  return {
    title: getDisplayTitle(item) || item.title, type: item.type || (entry.section === 'manga' ? 'مانجا' : 'تلفاز'),
    score: item.score ?? null, imageUrl: getBestImage(item.images) || '',
    genre: (item.genres || []).map((g) => g.name).join(', '), rating: null, isAdult: isAdultWork(item),
    status: statusWord(entry.group, entry.section), notes: '',
    episodes: item.episodes, chapters: item.chapters, volumes: item.volumes, malId: id, airingStatus: item.status || null,
    title_english: item.title_english || '', title_japanese: item.title_japanese || '', synonyms: (item.title_synonyms || []).join(','),
    releaseDate: item.aired?.from || item.published?.from || null,
  };
}

const CHUNK = 40;
/** Save the chosen works. A work already here keeps its list unless it was only planned. */
export async function saveImport(works, onStep = (_n, _all) => {}) {
  // First, so a list from years ago is never mistaken for this year's. A work
  // already under way here keeps its own dates.
  const own = new Set(['anime', 'manga'].flatMap((s) => getSection(s).filter((i) => !isPlanned(i.status)).map((i) => `${s}:${workKey(i)}`)));
  const dates = works.map((w) => [`${w.entry.section}:${w.id}`, w.entry.day]).filter(([key]) => !own.has(key));
  if (dates.length) await addImportedDates(Object.fromEntries(dates));
  let done = 0;
  for (const section of ['anime', 'manga']) {
    const mine = works.filter((w) => w.entry.section === section);
    for (let i = 0; i < mine.length; i += CHUNK) {
      const part = mine.slice(i, i + CHUNK);
      for (const w of part) {
        const units = unitsDone(w.entry, section === 'manga' ? w.item.chapters : w.item.episodes);
        if (units.length) markMany(section, w.id, units);
      }
      // A rating given here is the reader's latest word; the list only fills gaps.
      saveRatings(part.filter((w) => cleanScore(w.entry.score) && !getRating(section, w.id))
        .map((w) => { const row = rowFor(w); return { section, id: w.id, title: row.title, image: row.imageUrl, genres: row.genre, score: w.entry.score, note: '' }; }));
      await addItemsBatch(section, part.map(rowFor));
      done += part.length;
      onStep(done, works.length);
    }
  }
  while (pendingMarks()) await wait(400);
  return done;
}
