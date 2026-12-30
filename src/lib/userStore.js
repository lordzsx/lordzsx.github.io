/**
 * userStore.js — Account-Bound Storage System
 *
 * Architecture:
 * - Primary source of truth: base44 entities (UserLibrary, UserFavorite, WatchHistory)
 * - Local cache: keyed by user ID to prevent cross-account leakage
 * - Sync: reads from entity DB, writes to entity DB + updates local cache
 *
 * Local storage cache keys are prefixed with the userId to ensure
 * account isolation. On account switch, old cache is automatically ignored.
 */

import { base44 } from '@/api/base44Client';
import { safeSetItem } from './safeStorage';

let _userId = null;
let _userEmail = null;

export function initUserStore(userId, email) {
  _userId = userId;
  _userEmail = email;
}

export function getCurrentUserId() { return _userId; }

function cacheKey(name) {
  return `zord_${_userId || 'guest'}_${name}`;
}

function readCache(name) {
  try {
    const raw = localStorage.getItem(cacheKey(name));
    return raw ? JSON.parse(raw) : null;
  } catch { return null; }
}

function writeCache(name, data) {
  safeSetItem(cacheKey(name), JSON.stringify(data), { label: `cache:${name}` });
}

// ─── Library (Anime / Manga) ──────────────────────────────────────────────────

export async function getLibrarySection(section) {
  // Try entity DB first
  try {
    const items = await base44.entities.UserLibrary.filter({ section });
    const mapped = items.map(dbItemToLocal);
    writeCache(`library_${section}`, mapped);
    return mapped;
  } catch (error) {
    // Fallback to cache. With no copy the caller keeps what it shows: an
    // unanswered request is not an empty library.
    const cached = readCache(`library_${section}`);
    if (cached) return cached;
    throw error;
  }
}

export async function addLibraryItem(section, item) {
  const payload = {
    section,
    malId: item.malId || item.mal_id || '',
    title: item.title || '',
    imageUrl: item.imageUrl || '',
    status: item.status || '',
    score: item.score ? parseFloat(item.score) : null,
    genre: item.genre || '',
    type: item.type || '',
    episodes: item.episodes || null,
    chapters: item.chapters || null,
    volumes: item.volumes || null,
    notes: item.notes || '',
    title_english: item.title_english || item.titleEnglish || null,
    title_japanese: item.title_japanese || item.titleJapanese || null,
    synonyms: Array.isArray(item.synonyms) ? item.synonyms.join(',') : (item.synonyms || null),
    airing_status: item.airingStatus || null,
    release_date: item.releaseDate || null,
    franchise_id: item.franchiseId || null,
  };
  const created = await base44.entities.UserLibrary.create(payload);
  // Invalidate cache
  writeCache(`library_${section}`, null);
  return dbItemToLocal(created);
}

const _updateChains = new Map();

export function updateLibraryItem(section, id, updates) {
  // Serialize writes for one row so a rapid A → B → C status change cannot
  // reach the server out of order and leave A as the final value.
  const key = `${section}|${id}`;
  const prev = _updateChains.get(key) || Promise.resolve();
  const run = prev.catch(() => {}).then(() => base44.entities.UserLibrary.update(id, updates));
  _updateChains.set(key, run);
  run.finally(() => {
    if (_updateChains.get(key) === run) _updateChains.delete(key);
  }).catch(() => {});
  return run.then(() => { writeCache(`library_${section}`, null); });
}

export async function deleteLibraryItem(section, id) {
  await base44.entities.UserLibrary.delete(id);
  writeCache(`library_${section}`, null);
}

export async function bulkUpdateLibraryItems(section, ids, updates) {
  await Promise.all(ids.map(id => updateLibraryItem(section, id, updates)));
  writeCache(`library_${section}`, null);
}

export function dbItemToLocal(item) {
  return {
    id: item.id,
    malId: item.malId ?? item.mal_id,
    title: item.title,
    imageUrl: item.imageUrl || item.image_url || '',
    status: item.status,
    score: item.score,
    genre: item.genre,
    type: item.type,
    episodes: item.episodes,
    chapters: item.chapters,
    volumes: item.volumes,
    notes: item.notes,
    title_english: item.title_english || '',
    title_japanese: item.title_japanese || '',
    synonyms: item.synonyms || '',
    airingStatus: item.airing_status || item.airingStatus || null,
    releaseDate: item.release_date || item.releaseDate || null,
    franchiseId: item.franchise_id || item.franchiseId || null,
    createdAt: item.created_date || item.createdAt || null,
  };
}

// ─── Favorites ────────────────────────────────────────────────────────────────

export async function getFavoritesList() {
  try {
    const items = await base44.entities.UserFavorite.list();
    writeCache('favorites', items);
    return items;
  } catch (error) {
    const cached = readCache('favorites');
    if (cached) return cached;
    throw error;
  }
}

export async function toggleFavoriteItem(item, type, desired) {
  const all = await getFavoritesList();
  const existing = all.find(f => f.originalId === item.id && f.type === type);
  if (desired === true && existing) return true;   // already saved
  if (desired === false && !existing) return false; // already removed
  if (existing) {
    await base44.entities.UserFavorite.delete(existing.id);
  } else {
    await base44.entities.UserFavorite.create({
      originalId: item.id,
      title: item.title,
      imageUrl: item.imageUrl || '',
      score: item.score ? parseFloat(item.score) : null,
      type,
    });
  }
  writeCache('favorites', null);
  return !existing;
}

export async function isFavoriteItem(originalId, type) {
  const all = await getFavoritesList();
  return all.some(f => f.originalId === originalId && f.type === type);
}

// ─── Watch History (WatchHistory entity already exists) ──────────────────────

export async function getWatchHistory() {
  try {
    const items = await base44.entities.WatchHistory.list('-updated_date', 50);
    writeCache('watch_history', items);
    return items;
  } catch {
    return readCache('watch_history') || [];
  }
}

export async function saveWatchProgress(malId, animeTitle, episodeNumber, currentTime, totalEpisodes) {
  try {
    const existing = await base44.entities.WatchHistory.filter({ malId });
    if (existing.length > 0) {
      await base44.entities.WatchHistory.update(existing[0].id, {
        episodeNumber, currentTime, totalEpisodes,
      });
    } else {
      await base44.entities.WatchHistory.create({
        malId: String(malId), animeTitle, episodeNumber, currentTime,
        totalEpisodes: totalEpisodes || null,
      });
    }
    writeCache('watch_history', null);
  } catch (e) {
    console.error('Watch progress save error:', e);
  }
}

export async function getWatchProgress(malId) {
  try {
    const items = await base44.entities.WatchHistory.filter({ malId: String(malId) });
    return items[0] || null;
  } catch {
    return null;
  }
}

// ─── User Preferences ─────────────────────────────────────────────────────────

/** One round-trip for every saved preference (used by first sign-in hydration). */
export async function getAllPreferences() {
  try {
    const items = await base44.entities.UserPreferences.list(); // all pages: read marks alone can pass 500 rows
    return Object.fromEntries((items || []).filter((item) => item?.key).map((item) => [item.key, item.value]));
  } catch {
    return null;
  }
}

export async function getPreference(key, defaultValue = null) {
  try {
    const items = await base44.entities.UserPreferences.filter({ key });
    if (items.length > 0) return items[0].value;
    return defaultValue;
  } catch {
    try { return localStorage.getItem(cacheKey(`pref_${key}`)) ?? defaultValue; } catch { return defaultValue; }
  }
}

export async function setPreference(key, value) {
  // Also write to the account-scoped local cache for immediate local access
  safeSetItem(cacheKey(`pref_${key}`), String(value), { label: `pref:${key}` });
  try {
    const existing = await base44.entities.UserPreferences.filter({ key });
    if (existing.length > 0) {
      await base44.entities.UserPreferences.update(existing[0].id, { value: String(value) });
    } else {
      await base44.entities.UserPreferences.create({ key, value: String(value) });
    }
    return true;
  } catch { return false; }
}

// ─── Clear account cache on logout/switch ────────────────────────────────────

export function clearAccountCache() {
  if (!_userId) return;
  const prefix = `zord_${_userId}_`;
  Object.keys(localStorage)
    .filter(k => k.startsWith(prefix))
    .forEach(k => localStorage.removeItem(k));
}