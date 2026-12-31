/**
 * Keeps the reader's own ratings on this device and in the account: one
 * UserPreferences row per work (rating:anime:5114), so two devices rating
 * different works never overwrite each other. A rating taken back stays as an
 * empty entry, or the other device would bring it back.
 */
import { useSyncExternalStore } from 'react';
import { supabase } from '@/api/base44Client';
import { currentAccountId, scoped } from './accountScope';
import { libraryKey } from './libraryKey.js';
import { readAllRows } from './pagedRows.js';
import { cleanEntry, isEmpty, mergeRatings } from './ratingsCore.js';
import { safeSetItem } from './safeStorage';

export const RATINGS_EVENT = 'zord_ratings_changed';
const PREFIX = 'rating:';
const storeKey = () => scoped('zord_ratings_v1');
const waitingKey = () => scoped('zord_ratings_waiting');

const read = (key, empty) => { try { return JSON.parse(localStorage.getItem(key)) || empty; } catch { return empty; } };
let cache = { key: '', raw: null, map: {} };

/** Every rating of this account, by library key. The same object until something changes. */
export function getRatings() {
  const key = storeKey();
  let raw = null;
  try { raw = localStorage.getItem(key); } catch { /* storage blocked */ }
  if (cache.key !== key || cache.raw !== raw) cache = { key, raw, map: read(key, {}) };
  return cache.map;
}

function keep(map) {
  safeSetItem(storeKey(), JSON.stringify(map), { label: 'ratings' });
  window.dispatchEvent(new Event(RATINGS_EVENT));
}

export function getRating(section, id) {
  const entry = getRatings()[libraryKey(section, id)];
  return isEmpty(entry) ? null : entry;
}

/** `work`: { section, id, title, image, genres }. A null score with no note takes the rating back. */
export function saveRating(work, { score = null, note = '' }) {
  saveRatings([{ ...work, score, note }]);
}

export function saveRatings(list) {
  const at = Date.now();
  const added = {};
  for (const w of list) {
    const key = libraryKey(w.section, w.id);
    if (key) added[key] = cleanEntry({ s: w.score, n: w.note, at, t: w.title, i: w.image, g: w.genres });
  }
  if (!Object.keys(added).length) return;
  try { localStorage.setItem(waitingKey(), JSON.stringify([...new Set([...read(waitingKey(), []), ...Object.keys(added)])])); } catch { /* storage full */ }
  keep({ ...getRatings(), ...added });
  sendSoon();
}

/** Ratings from a backup file; a later change on this device stays. */
export function restoreRatings(saved) {
  if (!saved || typeof saved !== 'object') return;
  const clean = Object.fromEntries(Object.entries(saved).map(([k, v]) => /** @type {[string, any]} */ ([k, cleanEntry(v)])).filter(([k, v]) => /^(anime|manga):./.test(k) && v));
  const map = mergeRatings(getRatings(), clean);
  try { localStorage.setItem(waitingKey(), JSON.stringify(Object.keys(map))); } catch { /* storage full */ }
  keep(map);
  sendSoon();
}

let timer = null;
function sendSoon() {
  clearTimeout(timer);
  timer = setTimeout(() => { send().catch(() => { /* goes with the next change, sign-in or connection */ }); }, 600);
}

/** Upload what the account does not have yet. */
async function send() {
  const owner = currentAccountId();
  if (!owner) return;
  const keys = read(waitingKey(), []);
  const map = getRatings();
  for (let i = 0; i < keys.length; i += 200) {
    const part = keys.slice(i, i + 200).filter((k) => map[k]);
    const rows = part.map((k) => ({ user_id: owner, key: PREFIX + k, value: JSON.stringify(map[k]), updated_date: new Date().toISOString() }));
    if (!rows.length) continue;
    const { error } = await supabase.from('user_preferences').upsert(rows, { onConflict: 'user_id,key' });
    if (error) throw error;
    if (currentAccountId() !== owner) return;
    // A work rated again meanwhile still has to go up.
    const now = getRatings();
    const sent = new Set(part.filter((k) => now[k]?.at === map[k].at));
    localStorage.setItem(waitingKey(), JSON.stringify(read(waitingKey(), []).filter((k) => !sent.has(k))));
  }
}

/** Bring the account's ratings to this device. */
export async function hydrateRatings() {
  const owner = currentAccountId();
  if (!owner) return;
  const rows = await readAllRows(async (from, to) => {
    const { data, error } = await supabase.from('user_preferences').select('id,key,value')
      .eq('user_id', owner).like('key', `${PREFIX}%`).order('id').range(from, to);
    if (error) throw error;
    return data;
  });
  if (currentAccountId() !== owner) return; // another account signed in meanwhile
  const cloud = {};
  for (const row of rows) {
    let entry = null;
    try { entry = cleanEntry(JSON.parse(row.value)); } catch { /* unreadable row */ }
    if (entry) cloud[row.key.slice(PREFIX.length)] = entry;
  }
  const local = getRatings();
  const both = mergeRatings(local, cloud);
  if (JSON.stringify(both) !== JSON.stringify(local)) keep(both);
  await send();
}

if (typeof window !== 'undefined') window.addEventListener('online', sendSoon);

function subscribe(update) {
  const events = [RATINGS_EVENT, 'storage'];
  events.forEach((name) => window.addEventListener(name, update));
  return () => events.forEach((name) => window.removeEventListener(name, update));
}
export const useRatings = () => useSyncExternalStore(subscribe, getRatings);

/** Open the rating window for a work, from anywhere. */
export const openRating = (work) => window.dispatchEvent(new CustomEvent('zord-rate', { detail: work }));
