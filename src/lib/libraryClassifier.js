/**
 * Fills missing genre/adult metadata for older library rows.
 *
 * Quick-add from a poster used to save only a title and image, so an adult row
 * could lose the only field the filter uses to recognise it. This background
 * pass asks AniList for the MAL ids that have no genre yet, remembers restricted
 * ids, and never blocks the library UI.
 */
import { isRestrictedWork, markRestrictedId } from './contentFilter';

const CHECKED_KEY = 'zord_classified_ids';
const API = 'https://graphql.anilist.co';
const BATCH = 50;
const DELAY_MS = 800;
const MAX_PER_RUN = 5000;

let running = false;

function readJson(key, fallback) {
  try { return JSON.parse(localStorage.getItem(key) || 'null') ?? fallback; } catch { return fallback; }
}

function writeJson(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* full */ }
}

function readData() {
  return readJson('myzord_data', { anime: [], manga: [], favorites: [] });
}

function readChecked() {
  const value = readJson(CHECKED_KEY, []);
  return new Set(Array.isArray(value) ? value : []);
}

function numericId(value) {
  const id = String(value ?? '').replace(/^mal_/, '');
  return /^\d+$/.test(id) ? Number(id) : null;
}

function collectTargets(data, checked) {
  const targets = new Map();
  for (const section of ['anime', 'manga']) {
    for (const item of data[section] || []) {
      if (item?.isAdult || item?.genre || item?.rating) continue;
      const id = numericId(item?.malId ?? item?.mal_id);
      if (!id) continue;
      const key = `${section}:${id}`;
      if (!checked.has(key)) targets.set(key, { section, id });
    }
  }
  // Favorites are title-only; classify the ones that are not in the library.
  for (const item of data.favorites || []) {
    const section = item?.type === 'manga' ? 'manga' : 'anime';
    const id = numericId(item?.originalId ?? item?.malId);
    if (!id) continue;
    const key = `${section}:${id}`;
    if (!checked.has(key) && !targets.has(key)) targets.set(key, { section, id });
  }
  return [...targets.values()];
}

async function queryBatch(section, ids) {
  const type = section === 'manga' ? 'MANGA' : 'ANIME';
  const query = `query($ids:[Int]){Page(perPage:50){media(idMal_in:$ids,type:${type}){idMal isAdult genres tags{name}}}}`;
  const res = await fetch(API, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ query, variables: { ids } }),
  });
  if (!res.ok) throw new Error(`AniList ${res.status}`);
  const json = await res.json();
  return json?.data?.Page?.media || [];
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export async function classifyMissingLibraryRows() {
  if (running || typeof window === 'undefined') return;
  const data = readData();
  const checked = readChecked();
  const targets = collectTargets(data, checked).slice(0, MAX_PER_RUN);
  if (!targets.length) return;

  running = true;
  let changedSinceDispatch = false;
  try {
    for (let i = 0; i < targets.length; i += BATCH) {
      if (document.visibilityState === 'hidden') break;
      const batch = targets.slice(i, i + BATCH);
      const bySection = { anime: [], manga: [] };
      for (const target of batch) bySection[target.section].push(target);

      for (const section of ['anime', 'manga']) {
        const group = bySection[section];
        if (!group.length) continue;
        try {
          const media = await queryBatch(section, group.map((t) => t.id));
          const found = new Map(media.map((m) => [Number(m.idMal), m]));
          for (const target of group) {
            const item = found.get(target.id);
            checked.add(`${section}:${target.id}`);
            if (item && isRestrictedWork(item)) {
              markRestrictedId({ malId: String(target.id), section });
              changedSinceDispatch = true;
            }
          }
        } catch {
          // Keep these ids unchecked so a later run retries them.
        }
      }
      writeJson(CHECKED_KEY, [...checked]);
      if (changedSinceDispatch && ((i / BATCH + 1) % 5 === 0 || i + BATCH >= targets.length)) {
        changedSinceDispatch = false;
        try { window.dispatchEvent(new Event('zord_data_changed')); } catch { /* ignore */ }
      }
      await sleep(DELAY_MS);
    }
    if (changedSinceDispatch) {
      try { window.dispatchEvent(new Event('zord_data_changed')); } catch { /* ignore */ }
    }
  } finally {
    running = false;
  }
}

export function scheduleLibraryClassification(delay = 3500) {
  if (typeof window === 'undefined') return () => {};
  const timer = setTimeout(() => { classifyMissingLibraryRows(); }, delay);
  return () => clearTimeout(timer);
}
