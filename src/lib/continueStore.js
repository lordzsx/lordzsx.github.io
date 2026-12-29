// "Continue watching / reading" — saved per account, with a local cache.
// Cloud copy lives in UserPreferences (key continue_v1) so the same account
// sees the same works, in the same order, on every device.
import { base44 } from '../api/base44Client';
import { isBlockedStorageItem } from './contentFilter';
import { currentAccountId } from './accountScope';

const LEGACY_KEY = 'zord_continue';
const PREF_KEY = 'continue_v1';
const MAX = 40;
const EVENT = 'zord_continue_changed';

const keyFor = (uid) => (uid ? `zord_${uid}_continue` : LEGACY_KEY);
let hydratedFor = null;
const cloudTimers = new Map();

function readList(key) {
  try {
    return JSON.parse(localStorage.getItem(key) || '[]')
      .filter(entry => !isBlockedStorageItem(entry));
  } catch { return []; }
}

function writeList(key, list) {
  try { localStorage.setItem(key, JSON.stringify(list.slice(0, MAX))); } catch { /* storage full */ }
}

function mergeLists(...lists) {
  const byKey = new Map();
  for (const list of lists) {
    for (const entry of list || []) {
      if (!entry?.key && (!entry?.type || !entry?.malId)) continue;
      const key = entry.key || `${entry.type}:${entry.malId}`;
      const prev = byKey.get(key);
      if (!prev || Number(entry.at || 0) >= Number(prev.at || 0)) {
        // A newer page update can omit optional fields (totals, genre). Keep
        // the previous values instead of dropping them on every merge.
        byKey.set(key, { ...(prev || {}), ...entry, key });
      }
    }
  }
  return [...byKey.values()]
    .filter(entry => !isBlockedStorageItem(entry))
    .sort((a, b) => Number(b.at || 0) - Number(a.at || 0))
    .slice(0, MAX);
}

export function getContinue() {
  return mergeLists(readList(keyFor(currentAccountId())));
}

function writeCloud(uid, list) {
  if (!uid) return;
  clearTimeout(cloudTimers.get(uid));
  const t = setTimeout(async () => {
    cloudTimers.delete(uid);
    // The account may have been switched (instant account-switch feature)
    // while this write was debouncing — never let one account's list land
    // in another account's cloud row.
    if (currentAccountId() !== uid) return;
    try {
      const existing = await base44.entities.UserPreferences.filter({ key: PREF_KEY });
      if (currentAccountId() !== uid) return;
      const value = JSON.stringify(list.slice(0, MAX));
      if (existing.length > 0) await base44.entities.UserPreferences.update(existing[0].id, { value });
      else await base44.entities.UserPreferences.create({ key: PREF_KEY, value });
    } catch { /* local cache remains usable */ }
  }, 450);
  cloudTimers.set(uid, t);
}

export async function hydrateContinueFromCloud() {
  const uid = currentAccountId();
  if (!uid) return getContinue();
  const local = getContinue();
  const legacy = readList(LEGACY_KEY);
  try {
    const prefs = await base44.entities.UserPreferences.filter({ key: PREF_KEY });
    const raw = prefs?.[0]?.value;
    const cloud = raw ? (typeof raw === 'string' ? JSON.parse(raw) : raw) : [];
    // The account may have changed while the request was in flight.
    if (currentAccountId() !== uid) return getContinue();
    const merged = mergeLists(local, legacy, Array.isArray(cloud) ? cloud : []);
    writeList(keyFor(uid), merged);
    try { localStorage.removeItem(LEGACY_KEY); } catch { /* ignore */ }
    hydratedFor = uid;
    window.dispatchEvent(new Event(EVENT));
    if (JSON.stringify(merged) !== JSON.stringify(cloud)) writeCloud(uid, merged);
    return merged;
  } catch {
    hydratedFor = uid;
    return local;
  }
}

/** Add a start entry only when this work has no saved progress yet. */
export function ensureContinue(entry) {
  if (!entry?.type || !entry?.malId || isBlockedStorageItem(entry)) return null;
  const key = `${entry.type}:${entry.malId}`;
  const existing = getContinueFor(entry.type, entry.malId);
  if (existing) return existing;
  saveContinue({ ...entry, key });
  return getContinueFor(entry.type, entry.malId);
}

export function saveContinue(entry) {
  if (!entry?.type || !entry?.malId || isBlockedStorageItem(entry)) return;
  const uid = currentAccountId();
  const key = `${entry.type}:${entry.malId}`;
  const list = mergeLists(getContinue().filter(e => e.key !== key), [{ ...entry, key, at: Date.now() }]);
  writeList(keyFor(uid), list);
  if (!uid || hydratedFor === uid) writeCloud(uid, list);
  window.dispatchEvent(new Event(EVENT));
}

export function removeContinue(key) {
  const uid = currentAccountId();
  const list = getContinue().filter(e => e.key !== key);
  writeList(keyFor(uid), list);
  if (!uid || hydratedFor === uid) writeCloud(uid, list);
  window.dispatchEvent(new Event(EVENT));
}

export function getContinueFor(type, malId) {
  return getContinue().find(e => e.key === `${type}:${malId}`) || null;
}

export const CONTINUE_EVENT = EVENT;
