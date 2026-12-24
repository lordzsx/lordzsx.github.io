/**
 * Checks every saved work against AniList's adult flag, once.
 *
 * Quick-add from a poster used to save only a title and an image, and even a
 * row with genres can miss the one that matters, so an adult work could stay
 * visible in the library, favourites or "continue" row. This background pass
 * asks about each id (see adultCheck.js), remembers the banned ones, and never
 * blocks the library UI. No library row is deleted: a banned one is only hidden.
 */
import { askAboutIds, knownVerdict } from './adultCheck';
import { scopedMigrate } from './accountScope';
import { getContinue } from './continueStore';

const BATCH = 50;
const DELAY_MS = 800;
const MAX_PER_RUN = 5000;

let running = false;

function readJson(key, fallback) {
  try { return JSON.parse(localStorage.getItem(key) || 'null') ?? fallback; } catch { return fallback; }
}

function numericId(value) {
  const id = String(value ?? '').replace(/^mal_/, '');
  return /^\d+$/.test(id) ? Number(id) : null;
}

function collectTargets() {
  const targets = { anime: new Set(), manga: new Set() };
  const add = (section, value) => {
    const id = numericId(value);
    if (id && !knownVerdict(section, id)) targets[section].add(id);
  };
  const data = readJson(scopedMigrate('myzord_data'), {});
  for (const section of ['anime', 'manga']) {
    for (const item of data[section] || []) add(section, item?.malId ?? item?.mal_id);
  }
  for (const item of data.favorites || []) {
    add(item?.type === 'manga' ? 'manga' : 'anime', item?.originalId ?? item?.malId);
  }
  for (const item of getContinue()) add(item?.type === 'manga' ? 'manga' : 'anime', item?.malId);
  for (const item of readJson(scopedMigrate('zord_activity_log'), [])) {
    add(item?.section === 'manga' ? 'manga' : 'anime', item?.malId);
  }
  return targets;
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const announce = () => {
  try { window.dispatchEvent(new Event('zord_data_changed')); } catch { /* ignore */ }
};

export async function classifyMissingLibraryRows() {
  if (running || typeof window === 'undefined') return;
  running = true;
  let hidden = 0;
  try {
    const targets = collectTargets();
    let budget = MAX_PER_RUN;
    for (const section of ['anime', 'manga']) {
      const ids = [...targets[section]].slice(0, budget);
      budget -= ids.length;
      for (let i = 0; i < ids.length; i += BATCH) {
        if (document.visibilityState === 'hidden') return;
        // A failed batch keeps its ids unanswered, so a later run asks again.
        const found = await askAboutIds(section, ids.slice(i, i + BATCH));
        if (found && !hidden) announce(); // hide the first ones at once
        hidden += found;
        await sleep(DELAY_MS);
      }
    }
  } catch { /* AniList is busy: the next run continues from here */ } finally {
    running = false;
    if (hidden) announce();
  }
}

export function scheduleLibraryClassification(delay = 3500) {
  if (typeof window === 'undefined') return () => {};
  const timer = setTimeout(() => { classifyMissingLibraryRows(); }, delay);
  return () => clearTimeout(timer);
}
