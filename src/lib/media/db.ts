/**
 * Tiny promise wrapper around one IndexedDB database used by the media system.
 *
 * Stores:
 *  - handles   : persisted FileSystemDirectoryHandle objects (local folders)
 *  - indexes   : the episode / chapter index built for each work
 *  - chapters  : offline copies of manga chapters (page blobs)
 *  - manifest  : one row per cached item (size, source, when) — the source of
 *                truth for the sliding-window cache and the storage pill.
 *
 * Offline videos themselves live in the Cache API (see offlineCache.ts) because
 * very large single blobs are handled better there; everything else is here.
 */

const DB_NAME = 'zord_media';
const DB_VERSION = 1;
export const STORES = ['handles', 'indexes', 'chapters', 'manifest'] as const;
export type StoreName = (typeof STORES)[number];

let dbPromise: Promise<IDBDatabase> | null = null;

export function idbAvailable(): boolean {
  try { return typeof indexedDB !== 'undefined' && indexedDB !== null; } catch { return false; }
}

function open(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    if (!idbAvailable()) { reject(new Error('IndexedDB غير متاح في هذا المتصفح')); return; }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      for (const s of STORES) if (!db.objectStoreNames.contains(s)) db.createObjectStore(s);
    };
    req.onsuccess = () => {
      const db = req.result;
      // Another tab upgraded the DB: drop our connection so it can proceed.
      db.onversionchange = () => { db.close(); dbPromise = null; };
      resolve(db);
    };
    req.onerror = () => { dbPromise = null; reject(req.error || new Error('تعذّر فتح قاعدة البيانات المحلية')); };
    req.onblocked = () => { /* wait for the other tab */ };
  });
  return dbPromise;
}

function run<T>(store: StoreName, mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T> | void): Promise<T> {
  return open().then((db) => new Promise<T>((resolve, reject) => {
    const tx = db.transaction(store, mode);
    const s = tx.objectStore(store);
    const req = fn(s);
    let result: T;
    if (req) req.onsuccess = () => { result = req.result; };
    tx.oncomplete = () => resolve(result);
    tx.onerror = () => reject(tx.error || new Error('IndexedDB error'));
    tx.onabort = () => {
      const err = tx.error;
      // QuotaExceededError surfaces here — make it readable for the UI.
      if (err && err.name === 'QuotaExceededError') reject(new QuotaError());
      else reject(err || new Error('IndexedDB aborted'));
    };
  }));
}

export class QuotaError extends Error {
  constructor(message = 'لا توجد مساحة تخزين كافية على الجهاز') { super(message); this.name = 'QuotaError'; }
}

export const idbGet = <T = unknown>(store: StoreName, key: IDBValidKey) =>
  run<T>(store, 'readonly', (s) => s.get(key) as IDBRequest<T>);

export const idbSet = (store: StoreName, key: IDBValidKey, value: unknown) =>
  run<IDBValidKey>(store, 'readwrite', (s) => s.put(value, key));

export const idbDel = (store: StoreName, key: IDBValidKey) =>
  run<undefined>(store, 'readwrite', (s) => s.delete(key));

export const idbKeys = (store: StoreName) =>
  run<IDBValidKey[]>(store, 'readonly', (s) => s.getAllKeys());

export const idbAll = <T = unknown>(store: StoreName) =>
  run<T[]>(store, 'readonly', (s) => s.getAll() as IDBRequest<T[]>);

export const idbClear = (store: StoreName) =>
  run<undefined>(store, 'readwrite', (s) => s.clear());
