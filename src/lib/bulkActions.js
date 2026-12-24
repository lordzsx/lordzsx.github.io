/**
 * What the selection bar does to many works at once. Every action saves each
 * section once and returns { done, skipped, undo }.
 */
import {
  addItemsBatch, deleteItemsBatch, getFavorites, getSection, isNotifEnabled, setNotifEnabled, toggleFavorite, updateItemsBatch,
} from './storage';
import { getBestImage } from './imageUtils';
import { getDisplayTitle } from './titleSystem';
import { isAdultWork } from './contentFilter';
import { isNotStarted } from './smartStatus';
import { isMalWorkId, parseWorkId, workIdFor } from './workId';

const WATCH = { anime: 'يشاهد حالياً', manga: 'يقرأ حالياً' };
const PLAN = { anime: 'مشاهدة لاحقاً', manga: 'قراءة لاحقاً' };

/** The id a library row stores: a bare MAL id, or al:/md: for other works. */
function storedId(item) {
  const id = workIdFor(item);
  if (!id) return '';
  return isMalWorkId(id) ? parseWorkId(id).id : id;
}
const titleOf = (item) => (item.imageUrl && item.title) || getDisplayTitle(item) || item.title || '';
const imageOf = (item) => item.imageUrl || getBestImage(item.images) || '';
const genreOf = (item) => (Array.isArray(item.genres)
  ? item.genres.map((g) => g?.name || g).filter(Boolean).join(', ')
  : item.genre || '');

/** Watching/plan have their own words in each section; the rest are shared. */
export function statusFor(status, section) {
  if (Object.values(WATCH).includes(status)) return WATCH[section] || status;
  if (Object.values(PLAN).includes(status)) return PLAN[section] || status;
  return status;
}

function bySection(entries) {
  const groups = { anime: [], manga: [] };
  for (const entry of entries) groups[entry.section === 'manga' ? 'manga' : 'anime'].push(entry.item);
  return Object.entries(groups).filter(([, items]) => items.length);
}
const rowsById = (section) => new Map(getSection(section).map((row) => [String(row.malId), row]));

export function countInLibrary(entries) {
  let n = 0;
  for (const [section, items] of bySection(entries)) {
    const rows = rowsById(section);
    n += items.filter((item) => rows.has(storedId(item))).length;
  }
  return n;
}

export function setStatus(entries, status) {
  let done = 0; let skipped = 0;
  const undo = [];
  for (const [section, items] of bySection(entries)) {
    const next = statusFor(status, section);
    const rows = rowsById(section);
    const updates = new Map(); const before = new Map(); const added = [];
    for (const item of items) {
      const id = storedId(item);
      const row = rows.get(id);
      // A work that has not started can only be planned.
      if (!id || (isNotStarted(row || item) && next !== PLAN[section])) { skipped += 1; continue; }
      done += 1;
      if (row) {
        if (row.status !== next) { updates.set(row.id, { status: next }); before.set(row.id, { status: row.status }); }
        continue;
      }
      added.push({
        title: titleOf(item), type: item.type || (section === 'manga' ? 'مانجا' : 'تلفاز'), score: item.score ?? null,
        imageUrl: imageOf(item), genre: genreOf(item), rating: item.rating || null, isAdult: isAdultWork(item),
        status: next, notes: '', episodes: item.episodes || null, chapters: item.chapters || null, volumes: item.volumes || null,
        malId: id, airingStatus: item.airingStatus || item.status || null,
        title_english: item.title_english || '', title_japanese: item.title_japanese || '',
        synonyms: (item.title_synonyms || []).join(','),
        releaseDate: item.aired?.from || item.published?.from || null,
      });
    }
    updateItemsBatch(section, updates);
    const saved = addItemsBatch(section, added);
    undo.push(async () => {
      updateItemsBatch(section, before);
      if (!added.length) return;
      await saved; // the rows may still be waiting for their cloud id
      const ids = new Set(added.map((row) => String(row.malId)));
      deleteItemsBatch(section, getSection(section).filter((row) => ids.has(String(row.malId))).map((row) => row.id));
    });
  }
  return { done, skipped, undo: () => undo.forEach((fn) => fn()) };
}

export function favorite(entries) {
  const undo = [];
  for (const [section, items] of bySection(entries)) {
    const have = new Set(getFavorites().filter((f) => f.type === section).map((f) => f.originalId));
    for (const item of items) {
      const id = `mal_${storedId(item)}`;
      if (id === 'mal_' || have.has(id)) continue;
      const fav = { id, title: titleOf(item), imageUrl: imageOf(item), score: item.score ?? null, genre: genreOf(item), rating: item.rating || null, isAdult: isAdultWork(item) };
      toggleFavorite(fav, section);
      undo.push(() => toggleFavorite(fav, section));
    }
  }
  return { done: entries.length, skipped: 0, undo: () => undo.forEach((fn) => fn()) };
}

export function notify(entries) {
  const undo = [];
  for (const [section, items] of bySection(entries)) {
    for (const item of items) {
      const id = `mal_${storedId(item)}`;
      if (id === 'mal_' || isNotifEnabled(id, section)) continue;
      setNotifEnabled(id, section, true);
      undo.push(() => setNotifEnabled(id, section, false));
    }
  }
  return { done: entries.length, skipped: 0, undo: () => undo.forEach((fn) => fn()) };
}

export function removeFromLibrary(entries) {
  const undo = [];
  let done = 0;
  for (const [section, items] of bySection(entries)) {
    const rows = rowsById(section);
    const removed = items.map((item) => rows.get(storedId(item))).filter(Boolean);
    done += removed.length;
    deleteItemsBatch(section, removed.map((row) => row.id));
    undo.push(() => addItemsBatch(section, removed));
  }
  return { done, skipped: entries.length - done, undo: () => undo.forEach((fn) => fn()) };
}
