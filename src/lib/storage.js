import React from 'react';
/**
 * storage.js — Unified Storage API
 *
 * Delegates to userStore (account-bound, entity-backed) when a user is logged in.
 * Falls back to localStorage for guest/offline use.
 *
 * All write operations are async internally but expose sync-compatible interfaces
 * for legacy callers via optimistic local cache updates.
 */

import { isBlockedStorageItem, isBlockedNotification, withSection } from './contentFilter';
import {
  getLibrarySection, addLibraryItem, updateLibraryItem, deleteLibraryItem,
  bulkUpdateLibraryItems, getFavoritesList, toggleFavoriteItem,
  saveWatchProgress, getWatchProgress, clearAccountCache, dbItemToLocal,
} from './userStore';
import { scoped, scopedMigrate } from './accountScope';
import { getContinue } from './continueStore';
import { dedupeNotifications } from './notificationDedupe';
import { safeSetItem, compactLibraryPayload } from './safeStorage';
import { getRatings, restoreRatings } from './ratings';
import { noteFinished } from './dayLog';
import { nextAutoLibraryStatus } from './smartStatus';
import { collapseSameWork, isPlanned, withTwins, workKey } from './sameWork';

// ─── Legacy LocalStorage Key (used as offline fallback) ─────────────────────
// Scoped per account (see accountScope.js) so this local cache never shows
// one saved account's library/favorites/notifications under another account
// switched to on the same device.
const storageKey = () => scopedMigrate('myzord_data');

let _useCloud = false; // true when user is authenticated
// Parsing the whole library on every getSection() call is costly for large
// libraries. Keep the parsed object until this tab writes or another tab does.
let _localCache = null;
let _cacheKey = ''; // the account slot the parsed copy belongs to

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => {
    if (!e.key || e.key === storageKey()) _localCache = null;
  });
}

export function enableCloudStorage() { _useCloud = true; }
export function disableCloudStorage() { _useCloud = false; }

// ─── Local fallback helpers ───────────────────────────────────────────────────

function getDefaultData() {
  return { anime: [], manga: [], characters: [], favorites: [], gameProgress: [], notifDisabled: [] };
}

function loadLocalData() {
  const key = scoped('myzord_data');
  // Another account signed in: the parsed copy is the previous one's.
  if (_localCache && _cacheKey === key) return _localCache;
  _cacheKey = key;
  const raw = localStorage.getItem(storageKey());
  if (!raw) { _localCache = getDefaultData(); return _localCache; }
  try { _localCache = JSON.parse(raw); } catch { _localCache = getDefaultData(); }
  return _localCache;
}

export function saveData(data) {
  _localCache = data;
  _cacheKey = scoped('myzord_data');
  // A full quota must not escape as an uncaught exception from a tap. The
  // helper frees rebuildable caches first, then compacts secondary metadata
  // while preserving every library row and status.
  safeSetItem(storageKey(), JSON.stringify(data), {
    label: 'library',
    compact: (value) => {
      try { return JSON.stringify(compactLibraryPayload(typeof value === 'string' ? JSON.parse(value) : value)); }
      catch { return value; }
    },
  });
  // let open pages (Library, Anime, Manga, Favorites) re-render with fresh data
  try { window.dispatchEvent(new Event('zord_data_changed')); } catch { /* ignore */ }
}

/** Re-render the calling component whenever the local library cache changes. */
export function useLibraryVersion() {
  const [v, setV] = React.useState(0);
  React.useEffect(() => {
    const bump = () => setV((x) => x + 1);
    const onStorage = (e) => {
      if (!e.key || e.key.includes('myzord_data') || e.key.includes('zord_status_pending')) bump();
    };
    window.addEventListener('zord_data_changed', bump);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener('zord_data_changed', bump);
      window.removeEventListener('storage', onStorage);
    };
  }, []);
  return v;
}

// ─── Section read — returns cached or local data synchronously ───────────────

function favoriteId(item) {
  return String(item?.originalId ?? item?.malId ?? item?.mal_id ?? item?.id ?? '').replace(/^mal_/, '');
}

// Favorites keep only a title, so cross-check the matching library row: an
// adult row is already hidden there, and its favorite must disappear with it.
function visibleFavorites() {
  const data = loadLocalData();
  const blocked = new Set();
  for (const section of ['anime', 'manga']) {
    for (const item of data[section] || []) {
      if (!isBlockedStorageItem(withSection(item, section))) continue;
      const id = String(item?.malId ?? item?.mal_id ?? item?.id ?? '').replace(/^mal_/, '');
      if (id) blocked.add(`${section}:${id}`);
    }
  }
  return (data.favorites || []).filter(item => {
    const section = item?.type === 'manga' ? 'manga' : 'anime';
    if (isBlockedStorageItem(withSection(item, section))) return false;
    return !blocked.has(`${section}:${favoriteId(item)}`);
  });
}

export function getSection(section) {
  // Return from local cache (populated async by cloud sync)
  if (section === 'favorites') return visibleFavorites();
  const data = loadLocalData();
  const rows = (data[section] || []).filter(item => !isBlockedStorageItem(withSection(item, section)));
  return section === 'anime' || section === 'manga' ? collapseSameWork(rows) : rows;
}

/**
 * Rows that exist in storage but are hidden by the content policy. The Library
 * page exposes these as a small "restricted" strip with a delete action —
 * otherwise a row synced from another device could be permanently invisible
 * and impossible to remove from the account.
 */
export function getBlockedSection(section) {
  const data = loadLocalData();
  return (data[section] || []).filter(item => isBlockedStorageItem(withSection(item, section)));
}

export function deleteBlockedSection(section) {
  const rows = getBlockedSection(section);
  rows.forEach(item => { if (item?.id) deleteItem(section, item.id); });
  return rows.length;
}

export function getBlockedFavorites() {
  return (loadLocalData().favorites || []).filter(item => isBlockedStorageItem(item));
}

export function deleteBlockedFavorites() {
  const rows = getBlockedFavorites();
  rows.forEach(item => toggleFavorite({ id: item.originalId }, item.type));
  return rows.length;
}

// ─── Status writes that must not be undone by a slower cloud read ────────────
// The local cache is updated first (so every screen changes immediately), then
// the cloud write follows. If a sync lands while that write is in flight, or
// the write fails, the pending status below wins until the cloud accepts it.

function statusPendingKey(section, itemOrId) {
  const id = itemOrId && typeof itemOrId === 'object'
    ? (itemOrId.malId || itemOrId.mal_id || itemOrId.id)
    : itemOrId;
  return `${section}|${id ?? ''}`;
}

function readStatusPending() {
  try { return JSON.parse(localStorage.getItem(scopedMigrate('zord_status_pending')) || '{}'); }
  catch { return {}; }
}

function writeStatusPending(p) {
  try { localStorage.setItem(scopedMigrate('zord_status_pending'), JSON.stringify(p)); } catch { /* ignore */ }
}

function markStatusPending(section, item, status) {
  if (!status) return;
  const key = statusPendingKey(section, item);
  if (!key.endsWith('|')) {
    const p = readStatusPending();
    p[key] = { status, at: Date.now() };
    writeStatusPending(p);
  }
}

function clearStatusPending(section, itemOrId, status) {
  const p = readStatusPending();
  const key = statusPendingKey(section, itemOrId);
  if (!p[key] || (status && p[key].status !== status)) return;
  delete p[key];
  writeStatusPending(p);
}

function pendingStatusFor(section, item) {
  const p = readStatusPending();
  return p[statusPendingKey(section, item)]?.status || null;
}

const _flushingStatus = new Set();

async function flushStatusPending(section) {
  if (!_useCloud || _flushingStatus.has(section)) return;
  _flushingStatus.add(section);
  try {
    const pending = readStatusPending();
    const items = loadLocalData()[section] || [];
    for (const [key, entry] of Object.entries(pending)) {
      if (!key.startsWith(`${section}|`) || !entry?.status) continue;
      const id = key.slice(section.length + 1);
      const item = items.find((i) => String(i.id) === id || String(i.malId ?? i.mal_id ?? '') === id);
      if (!item?.id) continue;
      try {
        await updateLibraryItem(section, item.id, { status: entry.status });
        clearStatusPending(section, item, entry.status);
      } catch { /* stays pending for the next online/sync pass */ }
    }
  } finally {
    _flushingStatus.delete(section);
  }
}

if (typeof window !== 'undefined') {
  window.addEventListener('online', () => {
    flushStatusPending('anime');
    flushStatusPending('manga');
  });
}

// ─── Async cloud sync — call on page load to hydrate local cache ──────────────

export async function syncSectionFromCloud(section) {
  if (!_useCloud) return;
  try {
    const account = storageKey();
    const items = await getLibrarySection(section);
    if (storageKey() !== account) return; // switched accounts meanwhile
    const data = loadLocalData();
    // A local status tap is newer than the row this read may have fetched.
    // The account has no column for these, so they stay from this device's copy.
    const before = new Map((data[section] || []).map((item) => [item.id, item]));
    data[section] = items.map((item) => {
      const { lastUpdated, nextEpisode, nextEpisodeAt } = before.get(item.id) || {};
      const status = pendingStatusFor(section, item);
      return { ...item, ...(lastUpdated ? { lastUpdated, nextEpisode, nextEpisodeAt } : {}), ...(status ? { status } : {}) };
    });
    saveData(data);
    flushStatusPending(section);
    return data[section];
  } catch {}
}

/** Apply a Supabase Realtime row so a status change on another device is visible here. */
export function applyRemoteLibraryChange(payload) {
  if (!payload) return;
  const eventType = payload.eventType;
  const row = payload.new || payload.old;
  if (!row) return;
  const data = loadLocalData();
  if (eventType === 'DELETE') {
    const sections = row.section ? [row.section] : ['anime', 'manga'];
    sections.forEach((section) => {
      const removed = (data[section] || []).find((item) => item.id === row.id);
      data[section] = (data[section] || []).filter((item) => item.id !== row.id);
      if (removed) clearStatusPending(section, removed);
    });
    saveData(data);
    return;
  }
  const section = row.section;
  if (!section) return;
  const item = dbItemToLocal(row);
  const list = data[section] || [];
  const index = list.findIndex((i) => i.id === item.id);
  const status = pendingStatusFor(section, item);
  const next = status ? { ...item, status } : item;
  if (index >= 0) list[index] = { ...list[index], ...next };
  else list.unshift(next);
  data[section] = list;
  saveData(data);
}

// Favorites toggled locally whose cloud write may still be in flight.
// A sync that lands in that window must not undo the user's tap.
function readFavPending() {
  try {
    const all = JSON.parse(localStorage.getItem(scopedMigrate('zord_fav_pending')) || '{}');
    const now = Date.now(); const out = {};
    for (const [k, v] of Object.entries(all)) if (now - v.at < 30000) out[k] = v;
    return out;
  } catch { return {}; }
}
function writeFavPending(p) { try { localStorage.setItem(scopedMigrate('zord_fav_pending'), JSON.stringify(p)); } catch {} }

export async function syncFavoritesFromCloud() {
  if (!_useCloud) return;
  try {
    const account = storageKey();
    let items = await getFavoritesList();
    if (storageKey() !== account) return; // switched accounts meanwhile
    const pending = readFavPending();
    const local = loadLocalData().favorites || [];
    for (const [key, v] of Object.entries(pending)) {
      const [type, ...rest] = key.split('|'); const oid = rest.join('|');
      const has = items.some(f => f.originalId === oid && f.type === type);
      if (v.fav && !has) { const l = local.find(f => f.originalId === oid && f.type === type); if (l) items = [...items, l]; }
      if (!v.fav && has) items = items.filter(f => !(f.originalId === oid && f.type === type));
    }
    const data = loadLocalData();
    data.favorites = items;
    saveData(data);
    return items;
  } catch {}
}

// ─── Add item ─────────────────────────────────────────────────────────────────

const DONE = 'مكتمل';

// Two works added in the same millisecond must not share an id.
let lastLocalId = 0;
function newLocalId() {
  lastLocalId = Math.max(Date.now(), lastLocalId + 1);
  return String(lastLocalId);
}

// A work already saved is not saved again, even when its row is not on screen
// (hidden by the content rules, or a second tap before the page caught up).
// Only a plan gives way to the new status: «completed» is never undone here.
function knownRow(section, item) {
  if (section !== 'anime' && section !== 'manga') return null;
  const key = workKey(item);
  if (!key) return null;
  return collapseSameWork((loadLocalData()[section] || []).filter((row) => workKey(row) === key))[0] || null;
}

function refreshOf(row, item) {
  const updates = {};
  for (const [field, value] of Object.entries(item)) {
    if (field === 'id' || field === 'createdAt' || value === null || value === undefined || value === '') continue;
    if (row[field] === null || row[field] === undefined || row[field] === '') updates[field] = value;
  }
  if (item.status && item.status !== row.status && isPlanned(row.status)) updates.status = item.status;
  return updates;
}

/**
 * Add many works with one local save and one re-render. The cloud copies are
 * sent a few at a time; the returned promise resolves when they are all in.
 */
export function addItemsBatch(section, items) {
  if (!items?.length) return Promise.resolve();
  const seen = new Set();
  const known = new Map();
  const fresh = items.filter((item) => {
    const key = workKey(item);
    if (key && seen.has(key)) return false;
    seen.add(key);
    const row = knownRow(section, item);
    if (row) known.set(row.id, refreshOf(row, item));
    return !row;
  });
  updateItemsBatch(section, known, { note: false });
  if (!fresh.length) return Promise.resolve();
  const data = loadLocalData();
  const rows = fresh.map((item) => {
    const row = { ...item, id: newLocalId(), createdAt: item.createdAt || new Date().toISOString() };
    const autoStatus = nextAutoLibraryStatus(row);
    return autoStatus ? { ...row, status: autoStatus } : row;
  });
  data[section] = [...rows, ...(data[section] || [])];
  saveData(data);
  if (!_useCloud) return Promise.resolve();
  const queue = [...rows];
  const worker = async () => {
    while (queue.length) {
      const row = queue.shift();
      try {
        const saved = await addLibraryItem(section, row);
        if (saved?.id && saved.id !== row.id) {
          const d = loadLocalData();
          d[section] = (d[section] || []).map((i) => (i.id === row.id ? { ...i, id: saved.id } : i));
          saveData(d);
        }
      } catch { /* keep the local row */ }
    }
  };
  return Promise.all(Array.from({ length: Math.min(4, rows.length) }, worker)).then(() => undefined);
}

/** Delete many works with one local save and one re-render. */
export function deleteItemsBatch(section, ids) {
  const wanted = new Set(ids);
  if (!wanted.size) return;
  const data = loadLocalData();
  withTwins(data[section], ids).forEach((id) => wanted.add(id));
  const removed = (data[section] || []).filter((item) => wanted.has(item.id));
  data[section] = (data[section] || []).filter((item) => !wanted.has(item.id));
  removed.forEach((item) => clearStatusPending(section, item));
  saveData(data);
  if (!_useCloud) return;
  const queue = removed.map((item) => item.id);
  const worker = async () => {
    while (queue.length) {
      try { await deleteLibraryItem(section, queue.shift()); } catch { /* the next sync decides */ }
    }
  };
  for (let i = 0; i < Math.min(4, removed.length); i += 1) worker();
}

export function addItem(section, item) {
  const known = knownRow(section, item);
  if (known) {
    const updates = refreshOf(known, item);
    if (Object.keys(updates).length) updateItem(section, known.id, updates);
    return { ...known, ...updates };
  }
  // Optimistic local write
  const data = loadLocalData();
  const newItem = { ...item, id: newLocalId(), createdAt: new Date().toISOString() };
  const autoStatus = nextAutoLibraryStatus(newItem);
  if (autoStatus) newItem.status = autoStatus;
  data[section] = [newItem, ...(data[section] || [])];
  saveData(data);
  if (newItem.status === DONE) noteFinished(section, [workKey(newItem)]);

  // Async cloud write
  if (_useCloud) {
    addLibraryItem(section, newItem).then(cloudItem => {
      if (cloudItem?.id && cloudItem.id !== newItem.id) {
        // Update local ID to match cloud ID for future operations
        const d = loadLocalData();
        d[section] = (d[section] || []).map(i => i.id === newItem.id ? { ...i, id: cloudItem.id } : i);
        saveData(d);
      }
    }).catch(() => {});
  }

  return newItem;
}

// ─── Update item ──────────────────────────────────────────────────────────────

export function updateItem(section, id, updates) {
  const data = loadLocalData();
  const current = (data[section] || []).find(item => item.id === id);
  const nextUpdates = { ...(updates || {}) };
  const merged = { ...(current || {}), ...nextUpdates };
  const autoStatus = nextAutoLibraryStatus(merged);
  if (autoStatus && autoStatus !== merged.status) nextUpdates.status = autoStatus;
  const ids = withTwins(data[section], [id]);
  data[section] = (data[section] || []).map(item => ids.includes(item.id) ? { ...item, ...nextUpdates } : item);
  if (nextUpdates?.status) markStatusPending(section, current || id, nextUpdates.status);
  saveData(data);
  if (nextUpdates.status === DONE && current && current.status !== DONE) noteFinished(section, [workKey(current)]);
  if (_useCloud) {
    Promise.all(ids.map((rowId) => updateLibraryItem(section, rowId, nextUpdates)))
      .then(() => { if (nextUpdates?.status) clearStatusPending(section, current || id, nextUpdates.status); })
      .catch(() => {});
  }
}

/**
 * Apply different updates to many items with ONE local save and ONE re-render
 * (instead of one full-library save + re-render per item). Cloud writes are
 * sent in the background a few at a time.
 */
export function updateItemsBatch(section, updatesById, { note = true } = {}) {
  if (!updatesById || !updatesById.size) return;
  const data = loadLocalData();
  const current = new Map((data[section] || []).map(item => [item.id, item]));
  const nextById = new Map();
  const twins = new Map();
  for (const row of data[section] || []) {
    const key = workKey(row);
    if (key) twins.set(key, [...(twins.get(key) || []), row.id]);
  }
  updatesById.forEach((updates, id) => {
    const merged = { ...(current.get(id) || {}), ...(updates || {}) };
    const autoStatus = nextAutoLibraryStatus(merged);
    const next = autoStatus && autoStatus !== merged.status ? { ...(updates || {}), status: autoStatus } : updates;
    (twins.get(workKey(current.get(id))) || [id]).forEach((rowId) => nextById.set(rowId, next));
  });
  data[section] = (data[section] || []).map(item => (nextById.has(item.id) ? { ...item, ...nextById.get(item.id) } : item));
  nextById.forEach((updates, id) => {
    if (updates?.status) markStatusPending(section, current.get(id) || id, updates.status);
  });
  saveData(data);
  if (note) {
    const done = [...nextById].filter(([id, u]) => u?.status === DONE && current.has(id) && current.get(id).status !== DONE);
    noteFinished(section, [...new Set(done.map(([id]) => workKey(current.get(id))))]);
  }
  if (!_useCloud) return;
  const queue = [...nextById.entries()];
  const worker = async () => {
    while (queue.length) {
      const [id, updates] = queue.shift();
      try {
        await updateLibraryItem(section, id, updates);
        if (updates?.status) clearStatusPending(section, current.get(id) || id, updates.status);
      } catch { /* keep local data */ }
    }
  };
  for (let i = 0; i < Math.min(4, queue.length); i++) worker();
}

// ─── Bulk update ──────────────────────────────────────────────────────────────

export function bulkUpdateItems(section, picked, updates) {
  const data = loadLocalData();
  const ids = withTwins(data[section], picked);
  const current = new Map((data[section] || []).map(item => [item.id, item]));
  data[section] = (data[section] || []).map(item => ids.includes(item.id) ? { ...item, ...updates } : item);
  if (updates?.status) ids.forEach(id => markStatusPending(section, current.get(id) || id, updates.status));
  saveData(data);
  if (_useCloud) {
    bulkUpdateLibraryItems(section, ids, updates)
      .then(() => { if (updates?.status) ids.forEach(id => clearStatusPending(section, current.get(id) || id, updates.status)); })
      .catch(() => {});
  }
}

// ─── Delete item ──────────────────────────────────────────────────────────────

export function deleteItem(section, id) {
  const data = loadLocalData();
  const ids = withTwins(data[section], [id]);
  const removed = (data[section] || []).find(item => item.id === id);
  data[section] = (data[section] || []).filter(item => !ids.includes(item.id));
  if (removed) clearStatusPending(section, removed);
  saveData(data);
  if (_useCloud) ids.forEach((rowId) => deleteLibraryItem(section, rowId).catch(() => {}));
}

// ─── Favorites ────────────────────────────────────────────────────────────────

export function getFavorites() {
  return visibleFavorites();
}

export function toggleFavorite(item, type) {
  const data = loadLocalData();
  const exists = data.favorites.find(f => f.originalId === item.id && f.type === type);
  if (exists) {
    data.favorites = data.favorites.filter(f => !(f.originalId === item.id && f.type === type));
  } else {
    data.favorites.push({
      ...item,
      id: newLocalId(),
      originalId: item.id,
      type,
      favoritedAt: new Date().toISOString()
    });
  }
  saveData(data);

  if (_useCloud) {
    const key = `${type}|${item.id}`;
    const p = readFavPending(); p[key] = { fav: !exists, at: Date.now() }; writeFavPending(p);
    toggleFavoriteItem(item, type, !exists)
      .then(() => { const q = readFavPending(); if (q[key] && q[key].fav === !exists) { delete q[key]; writeFavPending(q); } })
      .catch(() => {});
  }

  return !exists;
}

export function isFavorite(itemId, type) {
  return loadLocalData().favorites.some(f => f.originalId === itemId && f.type === type);
}

// ─── Per-work notification preference (enabled by default; opt-out per work) ──
// A work is "notification-enabled" unless explicitly disabled. episodeChecker
// only alerts enabled works, giving per-work control without breaking the
// existing all-library-alerts behavior for current users.
export function isNotifEnabled(itemId, type) {
  const arr = loadLocalData().notifDisabled || [];
  return !arr.some(n => n.originalId === itemId && n.type === type);
}

export function setNotifEnabled(itemId, type, enabled) {
  const data = loadLocalData();
  if (!data.notifDisabled) data.notifDisabled = [];
  if (enabled) {
    data.notifDisabled = data.notifDisabled.filter(n => !(n.originalId === itemId && n.type === type));
  } else if (!data.notifDisabled.some(n => n.originalId === itemId && n.type === type)) {
    data.notifDisabled.push({ originalId: itemId, type, disabledAt: new Date().toISOString() });
  }
  saveData(data);
}

export function toggleNotifEnabled(itemId, type) {
  const next = !isNotifEnabled(itemId, type);
  setNotifEnabled(itemId, type, next);
  return next;
}

// ─── Export / Import (local only) ────────────────────────────────────────────

// Device-only extras that travel inside the backup file
const EXTRA_KEYS = ['zord_continue', 'zord_appearance', 'zord_reader_mode', 'zord_reader_rtl', 'zord_ch_lang'];

export function exportData() {
  const data = { ...loadLocalData(), _device: {} };
  for (const k of EXTRA_KEYS) { const v = localStorage.getItem(k); if (v != null) data._device[k] = v; }
  // A signed-in account keeps this list under its own key.
  data._device.zord_continue = JSON.stringify(getContinue());
  data._ratings = getRatings();
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `myzord_backup_${new Date().toISOString().split('T')[0]}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

export function importData(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const parsed = JSON.parse(e.target.result);
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('bad backup');
        const { _device, _ratings, ...rest } = parsed;
        restoreRatings(_ratings);
        if (_device && typeof _device === 'object') {
          for (const k of EXTRA_KEYS) if (typeof _device[k] === 'string') localStorage.setItem(k, _device[k]);
          window.dispatchEvent(new Event('zord_continue_changed'));
        }
        const merged = { ...getDefaultData(), ...rest };
        saveData(merged);
        resolve(merged);
      } catch (err) {
        reject(err);
      }
    };
    reader.onerror = reject;
    reader.readAsText(file);
  });
}

// ─── Notifications (local only) ───────────────────────────────────────────────

function emitNotificationsChanged() {
  try { window.dispatchEvent(new Event('zord_notifications_changed')); } catch { /* ignore */ }
}

export function getNotifications() {
  const raw = localStorage.getItem(scopedMigrate('myzord_notifications'));
  if (!raw) return [];
  try {
    return dedupeNotifications(JSON.parse(raw).filter(n => !isBlockedNotification(n)));
  } catch { return []; }
}

export function addNotification(notif) {
  if (isBlockedNotification(notif)) return;
  const notifications = getNotifications();
  const id = globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  notifications.unshift({ ...notif, id, read: false, createdAt: new Date().toISOString() });
  safeSetItem(scopedMigrate('myzord_notifications'), JSON.stringify(dedupeNotifications(notifications)), { label: 'notifications' });
  emitNotificationsChanged();
}

export function markNotificationRead(id) {
  const notifications = getNotifications().map(n => (n.id === id ? { ...n, read: true } : n));
  safeSetItem(scopedMigrate('myzord_notifications'), JSON.stringify(dedupeNotifications(notifications)), { label: 'notifications' });
  emitNotificationsChanged();
}

export function markAllRead() {
  const notifications = getNotifications().map(n => ({ ...n, read: true }));
  safeSetItem(scopedMigrate('myzord_notifications'), JSON.stringify(dedupeNotifications(notifications)), { label: 'notifications' });
  emitNotificationsChanged();
}

export function deleteNotification(id) {
  const notifications = getNotifications().filter(n => n.id !== id);
  localStorage.setItem(scopedMigrate('myzord_notifications'), JSON.stringify(notifications));
  emitNotificationsChanged();
}

export function clearAllNotifications() {
  localStorage.removeItem(scopedMigrate('myzord_notifications'));
  emitNotificationsChanged();
}

// ─── Clear account-specific data on logout ────────────────────────────────────

export function clearUserData() {
  clearAccountCache();
  // Reset local store to empty (next login will hydrate from cloud)
  saveData(getDefaultData());
}