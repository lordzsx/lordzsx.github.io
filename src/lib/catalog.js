/**
 * The catalogue behind Discover, Movies and Search: one reader that asks the
 * right catalogue, merges its lists in order, and lets a work through only
 * after filterMatch.js has confirmed every chosen filter on it.
 */
import { aniListPages } from './anilist';
import { searchAllNamesIncludingNonMal } from './anilistWork';
import { blockedGenreIds, filterItems, withSection } from './contentFilter';
import { matchesFilter, typeKey, yearOf } from './filterMatch.js';
import { narrows, normalizeFilter } from './filterSpec.js';
import { jikanList } from './jikan';
import { searchKitsuPage } from './kitsu';
import { expandSearchTerm } from './searchAliases';
import { dedupeSearchItems, refineSearchResults } from './searchCatalog';
import { aniListArgs, compareBy, jikanPlan, PAGE, providersFor } from './catalogPlan.js';
import { workIdFor } from './workId';

const BATCH = 24;        // works handed over at a time
const MAX_ROUNDS = 8;    // requests spent on one hand-over before asking to go on

// While AniList is failing, filters MyAnimeList can also answer start there.
let aniListDownUntil = 0;

const keyOf = (it) => String(it.workId || workIdFor(it) || it.title || '');
const releaseYear = (it) => yearOf({ ...it, season: '' });

// Fuzzy name matches are dropped once a page holds a real one.
const named = (term, items) => (term ? refineSearchResults(term, items) : items);

// Jikan allows three requests a second and answers 429 beyond that.
let lastJikan = 0;
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
async function pacedJikan(path, signal) {
  for (let attempt = 0; ; attempt += 1) {
    const gap = lastJikan + 400 - Date.now();
    lastJikan = Date.now() + Math.max(0, gap);
    if (gap > 0) await wait(gap);
    try {
      return await jikanList(path, { signal, allowFallback: false, priority: true });
    } catch (err) {
      if (signal?.aborted || attempt >= 2 || !/429/.test(String(err?.message))) throw err;
      await wait(1200 * (attempt + 1));
    }
  }
}

// A source is { streams: [{ page, buffer, done }], refill(streams), compare, note }.
function aniListSource(type, filter, opts, signal) {
  const streams = aniListArgs(type, filter, opts).map((args) => ({ args, page: 1, buffer: [], done: false }));
  const refill = async (need, last) => {
    const patient = last ? { signal } : { signal, timeoutMs: 7000, retries: 1 };
    const results = await aniListPages(need.map((s) => s.args), need.map((s) => s.page), PAGE.anilist, patient);
    need.forEach((s, i) => {
      s.buffer.push(...named(opts.q, results[i].items));
      s.done = !results[i].hasNext;
      s.page += 1;
    });
  };
  return { streams, refill, note: '', compare: opts.q && !filter.sort ? () => 0 : compareBy(filter.sort) };
}

function jikanSource(type, filter, opts, signal) {
  const plan = jikanPlan(type, filter, { q: opts.q, blocked: blockedGenreIds() });
  const streams = plan.paths.map((path) => ({ path, page: 1, buffer: [], done: false }));
  const lastYear = Number(filter.yearTo || filter.year);
  const refill = async (need) => {
    const results = [];
    for (const s of need) results.push(await pacedJikan(`${s.path}&page=${s.page}`, signal));
    need.forEach((s, i) => {
      const { items, hasNext } = results[i];
      s.buffer.push(...named(opts.q, items));
      // Read in date order, so the first work past the last year ends the list.
      s.done = !hasNext || (plan.dated && items.some((it) => releaseYear(it) > lastYear));
      s.page += 1;
    });
  };
  const byDate = plan.dated ? 'added_asc' : filter.sort;
  return {
    streams, refill,
    note: plan.chronological ? 'chronological' : '',
    compare: opts.q && !filter.sort && !plan.dated ? () => 0 : compareBy(byDate),
    // A season comes in the season's own order, so it is read whole and sorted.
    whole: plan.unsorted,
  };
}

// A plain name search asks the three catalogues together, because each knows
// names the others do not.
function nameSource(type, term, signal) {
  const stream = { page: 1, buffer: [], done: false };
  const within = (promise, ms) => new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('search provider timeout')), ms);
    promise.then((v) => { clearTimeout(timer); resolve(v); }, (e) => { clearTimeout(timer); reject(e); });
  });
  const refill = async () => {
    const page = stream.page;
    const [j, a, k] = await Promise.allSettled([
      within(jikanList(`/${type}?${new URLSearchParams({ q: term, page: String(page), limit: '24' })}`, { signal, allowFallback: false, timeoutMs: 4000, maxAttempts: 1 }), 4500),
      within(searchAllNamesIncludingNonMal(term, type, 50, page), 5000),
      within(searchKitsuPage(term, type, page, 20, signal), 5000),
    ]);
    const got = [j, a, k].filter((r) => r.status === 'fulfilled').map((r) => r.value);
    if (!got.length) throw j.reason || a.reason || new Error('search failed');
    const value = (r) => (r.status === 'fulfilled' ? r.value?.items || [] : []);
    const merged = dedupeSearchItems(filterItems([...value(j), ...value(a), ...value(k)]));
    const refined = refineSearchResults(term, merged);
    const narrowed = refined.length !== merged.length;
    stream.buffer.push(...refined);
    stream.done = !refined.length || (narrowed && refined.length < 20) || !got.some((r) => r?.hasNext);
    stream.page += 1;
  };
  return { streams: [stream], refill, note: '', compare: () => 0 };
}

/**
 * Open a result list. Call next() for each hand-over:
 *   { items, done, note } - `done` false with no items means "nothing yet,
 *   press to keep looking", never "no results".
 */
export function openCatalog({ type, filter: raw, q = '', kinds = [], skip = null, signal }) {
  const filter = normalizeFilter(raw);
  const term = q ? expandSearchTerm(q) || q : '';
  const opts = { q: term, kinds };
  const can = providersFor(type, filter);
  const allowed = new Set(kinds);
  const seen = new Set();
  const plain = term && !narrows(filter) && !filter.sort;

  let usedAniList = false;
  let source = null;
  const open = (name) => {
    usedAniList = name === 'anilist';
    source = usedAniList ? aniListSource(type, filter, opts, signal) : jikanSource(type, filter, opts, signal);
  };
  if (plain) source = nameSource(type, term, signal);
  else if (!can.conflict) open(can.anilist && !(can.jikan && Date.now() < aniListDownUntil) ? 'anilist' : 'jikan');

  const passes = (item) => {
    const work = withSection(item, type);
    const kind = typeKey(work.type || work.format);
    if (allowed.size && !filter.types.length && kind && !allowed.has(kind)) return false;
    if (!matchesFilter(work, filter)) return false;
    if (skip?.(work)) return false;
    const key = keyOf(work);
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  };

  // Hand over in order: a work is safe to show once every unfinished list has
  // shown what comes next in it.
  const drain = (out) => {
    const { streams, compare, whole } = source;
    if (whole && streams.some((s) => !s.done)) return;
    if (whole) streams.forEach((s) => { if (!s.sorted) { s.buffer.sort(compare); s.sorted = true; } });
    while (out.length < BATCH && streams.every((s) => s.done || s.buffer.length)) {
      let best = null;
      for (const s of streams) if (s.buffer.length && (!best || compare(s.buffer[0], best.buffer[0]) < 0)) best = s;
      if (!best) return;
      const [work] = filterItems([withSection(best.buffer.shift(), type)]);
      if (!work) continue;
      if (passes(work)) out.push(work);
    }
  };

  let delivered = false;
  return {
    async next() {
      const out = [];
      if (!source) return { items: out, done: true, note: 'conflict' };
      drain(out);
      const rounds = source.whole ? 30 : MAX_ROUNDS;
      for (let round = 0; round < rounds && out.length < BATCH; round += 1) {
        const need = source.streams.filter((s) => !s.done && !s.buffer.length);
        const wanted = source.whole ? source.streams.filter((s) => !s.done) : need;
        if (!wanted.length) break;
        try {
          await source.refill(wanted, !can.jikan);
          if (usedAniList) aniListDownUntil = 0;
        } catch (err) {
          if (signal?.aborted) throw Object.assign(new Error('Aborted'), { name: 'AbortError' });
          if (usedAniList) aniListDownUntil = Date.now() + 2 * 60 * 1000;
          // Nothing shown yet, and the other catalogue can answer the very
          // same filter: ask it instead. Later on, the page offers a retry.
          if (!plain && usedAniList && can.jikan && !delivered && !out.length) { seen.clear(); open('jikan'); continue; }
          if (out.length) break;
          throw err;
        }
        if (signal?.aborted) throw Object.assign(new Error('Aborted'), { name: 'AbortError' });
        drain(out);
      }
      if (out.length) delivered = true;
      const done = source.streams.every((s) => s.done && !s.buffer.length);
      return { items: out, done, note: source.note };
    },
  };
}
