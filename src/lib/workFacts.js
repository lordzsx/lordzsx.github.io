/**
 * What the filter needs to know about works saved on the device.
 *
 * A saved row keeps only what its card shows: often three genres, sometimes no
 * date and no season. This fills the gaps from AniList, fifty works at a time,
 * and keeps the answers on the device for two weeks. Nothing is written to the
 * account.
 */
import { statusBucket } from './filterMatch.js';
import { itemGenreIds } from './genres.js';
import { parseWorkId } from './workId.js';

const KEY = 'zord_work_facts_v1';
const TTL = 14 * 24 * 60 * 60 * 1000;
const GAP = 2200; // AniList allows about thirty requests a minute

let store = null;
const listeners = new Set();
const running = new Map(); // section -> ids still to ask for

function read() {
  if (store) return store;
  try { store = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { store = null; }
  if (!store || typeof store !== 'object') store = {};
  store.anime ||= {};
  store.manga ||= {};
  return store;
}
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(store)); } catch { /* full: this session only */ }
}
function announce() { listeners.forEach((fn) => fn()); }

export function onFacts(fn) { listeners.add(fn); return () => listeners.delete(fn); }
export const factsPending = (section) => running.get(section)?.size || 0;

const idOf = (item) => String(item?.malId ?? item?.mal_id ?? item?.workId ?? '').replace(/^mal[:_]/, '');
const askable = (id) => ['mal', 'al'].includes(parseWorkId(id).source) && /^\d+$/.test(parseWorkId(id).id);

/** Load what is missing for these works; safe to call as often as you like. */
export async function loadFacts(section, items) {
  const known = read()[section];
  const now = Date.now();
  const missing = [...new Set(items.map(idOf))].filter((id) => askable(id) && !(known[id] && now - known[id].at < TTL));
  if (!missing.length) return;
  const queue = running.get(section);
  if (queue) { missing.forEach((id) => queue.add(id)); return; }
  const wanted = new Set(missing);
  running.set(section, wanted);
  announce();
  try {
    while (wanted.size) {
      const first = parseWorkId([...wanted][0]).source;
      const batch = [...wanted].filter((id) => parseWorkId(id).source === first).slice(0, 50);
      const { aniListFacts } = await import('./anilist');
      const found = await aniListFacts(section, batch.map((id) => Number(parseWorkId(id).id)), first === 'al');
      const at = Date.now();
      batch.forEach((id) => { wanted.delete(id); known[id] = { at, ...(found.get(Number(parseWorkId(id).id)) || {}) }; });
      save();
      announce();
      if (wanted.size) await new Promise((resolve) => setTimeout(resolve, GAP));
    }
  } catch { /* offline or busy: the rest is asked for next time */ } finally {
    running.delete(section);
    announce();
  }
}

/** A saved row with everything the filter can ask about filled in. */
export function withFacts(item, section) {
  const facts = read()[section]?.[idOf(item)] || {};
  const guessed = /-01-01/.test(String(item.releaseDate || '')); // a bare year saved as a full date
  const saved = [item.airingStatus, item.status].find(statusBucket) || '';
  // Saved rows call a work on hiatus "airing"; the looked-up state knows better.
  const state = statusBucket(facts.status) === 'hiatus' ? facts.status : saved || facts.status || '';
  return {
    ...item,
    section,
    airingStatus: state,
    // `status` on a saved row is the reader's own shelf, not the work's state.
    status: state,
    type: item.type || facts.type || '',
    score: Number.parseFloat(item.score) > 0 ? item.score : facts.score,
    releaseDate: facts.start || item.releaseDate || '',
    startMonth: facts.start ? undefined : guessed ? null : item.startMonth,
    season: facts.season || item.season || '',
    year: facts.year || item.year || '',
    episodes: facts.length || item.episodes || item.totalEpisodes || null,
    chapters: facts.length || item.chapters || item.totalChapters || null,
    filterIds: [...new Set([...itemGenreIds(item), ...(facts.ids || [])])],
  };
}
