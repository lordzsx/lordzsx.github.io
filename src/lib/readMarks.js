// Read / watched marks per work, scoped to whichever account is signed in
// on this device (see accountScope.js) so switching accounts never shows
// one account's progress under another.
//  anime → zord_watched_<malId> (numbers, shared with the video player)
//  manga → zord_read_<malId>    (chapter numbers as strings, e.g. "12.5")
//
// Marks are also mirrored to the signed-in account (UserPreferences rows
// named marks:<type>:<id>) so they follow the account across devices. The
// local copy stays synchronous for the UI; cloud writes are debounced and
// hydration compares timestamps so an offline edit is never overwritten by
// an older cloud row.
import { base44 } from '@/api/base44Client';
import { scopedMigrate, currentAccountId } from './accountScope';
import { noteMarks } from './dayLog';

const key = (type, malId) => scopedMigrate(type === 'anime' ? `zord_watched_${malId}` : `zord_read_${malId}`);
const atKey = (type, malId) => scopedMigrate(`zord_marks_at_${type}_${malId}`);
const prefKey = (type, malId) => `marks:${type}:${malId}`;
export const MARKS_EVENT = 'zord_marks_changed';

const saveTimers = new Map();

function normalize(type, arr) {
  const values = [...new Set((arr || []).filter(v => v !== null && v !== undefined && v !== '').map(String))];
  values.sort((a, b) => parseFloat(a) - parseFloat(b));
  return type === 'anime' ? values.map(Number) : values;
}

function writeLocal(type, malId, arr, at = Date.now()) {
  try { localStorage.setItem(key(type, malId), JSON.stringify(normalize(type, arr))); } catch { /* full */ }
  try { localStorage.setItem(atKey(type, malId), String(at)); } catch { /* full */ }
  try { window.dispatchEvent(new CustomEvent(MARKS_EVENT, { detail: { type, malId: String(malId) } })); } catch { /* ignore */ }
}

function parseValue(value) {
  try { const v = JSON.parse(value || '[]'); return Array.isArray(v) ? v : []; } catch { return []; }
}

async function cloudRow(type, malId) {
  if (!currentAccountId()) return undefined;
  try {
    const rows = await base44.entities.UserPreferences.filter({ key: prefKey(type, malId) });
    return rows[0] || null;
  } catch { return undefined; }
}

async function pushCloud(type, malId, arr) {
  if (!currentAccountId()) return;
  const value = JSON.stringify(normalize(type, arr));
  try {
    const row = await cloudRow(type, malId);
    if (row === undefined) return;
    if (row) await base44.entities.UserPreferences.update(row.id, { value });
    else await base44.entities.UserPreferences.create({ key: prefKey(type, malId), value });
  } catch { /* offline — the local copy is still authoritative */ }
}

function scheduleCloudSave(type, malId, arr) {
  if (!currentAccountId()) return;
  const k = `${type}:${malId}`;
  clearTimeout(saveTimers.get(k));
  saveTimers.set(k, setTimeout(() => {
    saveTimers.delete(k);
    pushQueue.set(k, () => pushCloud(type, malId, arr));
    for (; pushing < 4 && pushing < pushQueue.size; pushing += 1) drainQueue();
  }, 700));
}

// An imported list or a big «completed» sweep marks hundreds of works at once;
// their rows go up four at a time. A newer save of a waiting work replaces it.
const pushQueue = new Map();
let pushing = 0;
async function drainQueue() {
  const owner = currentAccountId();
  while (pushQueue.size) {
    const [[k, push]] = pushQueue;
    pushQueue.delete(k);
    if (currentAccountId() !== owner) { pushQueue.clear(); break; }
    await push();
  }
  pushing -= 1;
}
/** Sends one work's marks to the account now instead of in a moment. */
export async function saveMarksNow(type, malId) {
  const k = `${type}:${malId}`;
  clearTimeout(saveTimers.get(k));
  saveTimers.delete(k);
  pushQueue.delete(k);
  await pushCloud(type, malId, [...getMarks(type, malId)]);
}
/** How many works still wait to be saved to the account. */
export const pendingMarks = () => saveTimers.size + pushQueue.size + pushing;

function save(type, malId, set, { cloud = true } = {}) {
  const arr = normalize(type, [...set]);
  writeLocal(type, malId, arr);
  if (cloud) scheduleCloudSave(type, malId, arr);
}

export function getMarks(type, malId) {
  try { return new Set((JSON.parse(localStorage.getItem(key(type, malId)) || '[]')).map(String)); } catch { return new Set(); }
}

export function setMarks(type, malId, nums = []) {
  const before = getMarks(type, malId);
  save(type, malId, new Set(nums));
  noteMarks(type, malId, before, new Set((nums || []).map(String)));
}

export function setMark(type, malId, num, on = true) {
  const before = getMarks(type, malId);
  const s = new Set(before);
  const k = String(num);
  if (on) s.add(k); else s.delete(k);
  save(type, malId, s);
  noteMarks(type, malId, before, s);
}
export function toggleMark(type, malId, num) {
  const s = getMarks(type, malId);
  setMark(type, malId, num, !s.has(String(num)));
}
/** Add several marks in one write (used by the «مكتمل» auto-fill). */
export function markMany(type, malId, nums = []) {
  const s = getMarks(type, malId);
  const before = s.size;
  nums.forEach(n => { if (n != null && n !== '') s.add(String(n)); });
  if (s.size !== before) save(type, malId, s);
  return s.size - before;
}

/** Mark everything up to and including `num` (e.g. "read up to here"). */
export function markUpTo(type, malId, nums, num) {
  const before = getMarks(type, malId);
  const s = new Set(before);
  nums.filter(n => parseFloat(n) <= parseFloat(num)).forEach(n => s.add(String(n)));
  save(type, malId, s);
  noteMarks(type, malId, before, s);
}

/** Remove every watched/read mark for one work. */
export function clearMarks(type, malId) {
  save(type, malId, new Set());
}

/** When a work's marks last changed (ms), 0 when it has none. */
export function marksAt(type, malId) {
  try { return Number(localStorage.getItem(atKey(type, malId))) || 0; } catch { return 0; }
}

/** Merge one cloud row into the local copy, newest write wins. */
function applyCloudRow(type, malId, row) {
  const local = getMarks(type, malId);
  const localAt = Number(localStorage.getItem(atKey(type, malId)) || 0);
  const cloudAt = row?.updated_date ? Date.parse(row.updated_date) : 0;
  const cloud = parseValue(row?.value);

  // No cloud row yet: upload local marks so the account starts with them.
  if (!row) {
    if (local.size) scheduleCloudSave(type, malId, [...local]);
    return local;
  }
  // Local write is newer (offline edits, or the debounce has not landed yet).
  if (localAt && localAt > cloudAt) {
    scheduleCloudSave(type, malId, [...local]);
    return local;
  }
  // Legacy/guest marks with no timestamp: keep both sides.
  if (!localAt && local.size) {
    const merged = normalize(type, [...new Set([...cloud.map(String), ...local])]);
    writeLocal(type, malId, merged, cloudAt || Date.now());
    scheduleCloudSave(type, malId, merged);
    return new Set(merged.map(String));
  }
  writeLocal(type, malId, cloud, cloudAt || Date.now());
  return new Set(normalize(type, cloud).map(String));
}

/** Fetch one work's marks from the account and merge them into this device. */
export async function hydrateMarks(type, malId) {
  if (!currentAccountId()) return getMarks(type, malId);
  const row = await cloudRow(type, malId);
  if (row === undefined) return getMarks(type, malId);
  return applyCloudRow(type, malId, row);
}

/** Hydrate every marks row for the signed-in account, then upload any local-only works. */
export async function hydrateMarksFromAccount() {
  if (!currentAccountId()) return;
  let rows = [];
  try { rows = await base44.entities.UserPreferences.list(); } catch { return; }
  const seen = new Set();
  for (const row of rows) {
    const m = String(row?.key || '').match(/^marks:(anime|manga):(.+)$/);
    if (!m) continue;
    seen.add(`${m[1]}:${m[2]}`);
    applyCloudRow(m[1], m[2], row);
  }
  // Local marks that predate cloud sync (or were made offline) need an upload.
  try {
    const id = currentAccountId();
    const suffix = id ? `::acct_${id}` : '';
    for (const k of Object.keys(localStorage)) {
      if (!k.startsWith('zord_watched_') && !k.startsWith('zord_read_')) continue;
      if (suffix && !k.endsWith(suffix)) continue;
      const type = k.startsWith('zord_watched_') ? 'anime' : 'manga';
      const malId = k.replace(/^zord_(watched|read)_/, '').replace(/::acct_.*$/, '');
      if (!malId || seen.has(`${type}:${malId}`)) continue;
      const arr = parseValue(localStorage.getItem(k));
      if (arr.length) scheduleCloudSave(type, malId, arr);
    }
  } catch { /* storage unavailable */ }
}
