/**
 * Novel files stay on this device (IndexedDB). Only the library row and the
 * reading position follow the account, through the same stores anime and manga
 * use. A book's id comes from its bytes, so the same file added on a second
 * device picks up at the same place.
 */
import { useEffect, useState } from 'react';
import { addItem, getSection } from '../storage';
import { getContinueFor, saveContinue } from '../continueStore';
import { isBlocked, withSection } from '../contentFilter';
import { getCurrentUserId } from '../userStore';
import { BookError, MAX_BOOK_BYTES, openBook } from './book';

const DB = 'zord_novels';
export const NOVELS_EVENT = 'zord_novels_changed';
let dbPromise = null;

function open() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    let req;
    try { req = indexedDB.open(DB, 1); } catch { reject(new BookError('noStorage')); return; }
    req.onupgradeneeded = () => { for (const name of ['books', 'files']) req.result.createObjectStore(name); };
    req.onsuccess = () => {
      req.result.onversionchange = () => { req.result.close(); dbPromise = null; };
      resolve(req.result);
    };
    req.onerror = () => reject(new BookError('noStorage'));
  });
  dbPromise.catch(() => { dbPromise = null; });
  return dbPromise;
}

async function run(stores, mode, work) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(stores, mode);
    const req = work(...stores.map((name) => tx.objectStore(name)));
    tx.oncomplete = () => resolve(req?.result);
    const fail = () => reject(new BookError(tx.error?.name === 'QuotaExceededError' ? 'full' : 'noStorage'));
    tx.onerror = fail;
    tx.onabort = fail;
  });
}

const changed = () => window.dispatchEvent(new Event(NOVELS_EVENT));
const owner = () => getCurrentUserId() || 'guest';
/** Two accounts on one phone keep separate shelves. */
const keyOf = (id) => `${owner()}|${id}`;

export async function listBooks(workId = null) {
  const rows = await run(['books'], 'readonly', (books) => books.getAll());
  return (rows || [])
    .filter((book) => book.owner === owner() && (workId == null || book.workId === String(workId)))
    .sort((a, b) => a.title.localeCompare(b.title, undefined, { numeric: true }) || a.addedAt - b.addedAt);
}

export const getBook = (id) => run(['books'], 'readonly', (books) => books.get(keyOf(id)));
export const getBookFile = (id) => run(['files'], 'readonly', (files) => files.get(keyOf(id)));

export async function deleteBook(id) {
  await run(['books', 'files'], 'readwrite', (books, files) => { books.delete(keyOf(id)); files.delete(keyOf(id)); });
  changed();
}

async function hashOf(buffer) {
  const digest = await crypto.subtle.digest('SHA-256', buffer);
  return [...new Uint8Array(digest)].slice(0, 10).map((n) => n.toString(16).padStart(2, '0')).join('');
}

/** Shrink a cover: a small one travels in the library row, a sharp one stays here. */
async function shrink(blob, width, quality) {
  try {
    const bitmap = await createImageBitmap(blob);
    const scale = Math.min(1, width / bitmap.width);
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close?.();
    return canvas.toDataURL('image/jpeg', quality);
  } catch { return ''; }
}

/**
 * Add a file. With `workId` it becomes a volume of that work; without one it
 * becomes a novel of its own, with a normal library row.
 */
export async function importBook(file, { workId = null } = {}) {
  if (file.size > MAX_BOOK_BYTES) throw new BookError('tooBig');
  const buffer = await file.arrayBuffer();
  const book = await openBook(buffer, file.name);
  try {
    const title = book.title || file.name.replace(/\.[^.]+$/, '');
    // Normal mode refuses an adult book the same way every page hides one.
    if (isBlocked(withSection({ title, type: 'Novel', genres: book.subjects.map((name) => ({ name })) }, 'manga'))) throw new BookError('adult');
    const id = await hashOf(buffer);
    const existing = await getBook(id);
    const work = String(workId || existing?.workId || `bk:${id}`);
    const thumb = book.cover ? await shrink(book.cover, 180, 0.72) : '';
    const meta = {
      id, owner: owner(), workId: work, title, author: book.author, format: book.format, dir: book.dir,
      size: file.size, chapters: book.chapters.length, addedAt: existing?.addedAt || Date.now(),
      cover: book.cover ? await shrink(book.cover, 520, 0.82) : '',
    };
    await run(['books', 'files'], 'readwrite', (books, files) => { books.put(meta, keyOf(id)); files.put(buffer, keyOf(id)); });
    navigator.storage?.persist?.().catch(() => {});
    if (work.startsWith('bk:') && !getSection('manga').some((row) => String(row.malId) === work)) {
      addItem('manga', {
        malId: work, title, imageUrl: thumb, status: 'قراءة لاحقاً', type: 'Novel',
        genre: book.subjects.join(', ').slice(0, 200), chapters: null, notes: book.author || '',
      });
    }
    changed();
    return meta;
  } finally { book.close(); }
}

/** Books on this device, kept fresh. `null` while the first read runs. */
export function useBooks(workId = null) {
  const [books, setBooks] = useState(null);
  useEffect(() => {
    let alive = true;
    const load = () => listBooks(workId).then((rows) => { if (alive) setBooks(rows); }).catch(() => { if (alive) setBooks([]); });
    load();
    window.addEventListener(NOVELS_EVENT, load);
    return () => { alive = false; window.removeEventListener(NOVELS_EVENT, load); };
  }, [workId]);
  return books;
}

// ── Reading position ────────────────────────────────────────────────────────
const placesKey = () => `zord_novel_places_${owner()}`;
function readPlaces() {
  try { return JSON.parse(localStorage.getItem(placesKey()) || '{}') || {}; } catch { return {}; }
}

/** { c: chapter, b: block, r: ratio, pct, at } — the newest of this device and the account. */
export function getPlace(workId, bookId) {
  const local = readPlaces()[bookId] || null;
  const cloud = getContinueFor('manga', String(workId));
  if (cloud?.unit === 'novel' && cloud.book === bookId && Number(cloud.at) > Number(local?.at || 0)) return { ...cloud.place, at: cloud.at };
  return local;
}

export function savePlace(bookId, place) {
  const places = readPlaces();
  places[bookId] = { ...place, at: Date.now() };
  try { localStorage.setItem(placesKey(), JSON.stringify(places)); } catch { /* storage full */ }
}

/** The "continue" card, shared with the account like an episode or a chapter. */
export function saveNovelContinue({ workId, title, imageUrl, genre, book, chapters, place }) {
  const { at, ...spot } = place;
  void at;
  saveContinue({
    type: 'manga', unit: 'novel', malId: String(workId), title, imageUrl, genre: genre || '',
    book, number: place.c + 1, chaptersTotal: chapters, pct: place.pct, place: spot,
  });
}
