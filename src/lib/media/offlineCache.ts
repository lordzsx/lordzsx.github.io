/**
 * Offline copies of episodes and chapters.
 *  - videos  → Cache API (one Response per episode)
 *  - chapters → IndexedDB (an array of page blobs per chapter)
 *  - manifest → IndexedDB, one row per cached item: the single source of truth
 *    for "Offline Ready" badges, the sliding window and the storage pill.
 *
 * Every write checks the storage quota first and fails with a readable
 * QuotaError instead of a half-written item.
 */
import { idbGet, idbSet, idbDel, idbAll, idbClear, QuotaError } from './db';

export const OFFLINE_EVENT = 'zord_offline_changed';
const CACHE_NAME = 'zord-offline-v1';
const urlFor = (key: string) => `/__zord_offline__/${encodeURIComponent(key)}`;

export interface ManifestRow {
  key: string;          // "<type>:<malId>:<num>"
  type: 'anime' | 'manga';
  malId: string;
  num: number;
  kind: 'video' | 'chapter';
  size: number;
  name: string;
  title?: string;
  cachedAt: number;
}

export const itemKey = (type: string, malId: string, num: number) => `${type}:${malId}:${num}`;

// Works the user is actively reading/watching: never evicted by the LRU pass.
const protectedWorks = new Set<string>();
export function protectWork(type: string, malId: string | number) {
  protectedWorks.add(`${type}:${String(malId)}`);
}
export function unprotectWork(type: string, malId: string | number) {
  protectedWorks.delete(`${type}:${String(malId)}`);
}

const MOBILE = (() => {
  try { return /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent); } catch { return false; }
})();

/**
 * Zero-bloat storage: IndexedDB keeps at most ~250 MB on phones / 500 MB on
 * desktop (or the last 5 chapters). Oldest non-protected items are removed
 * first; reading progress / lists live in separate stores and are untouched.
 */
export async function enforceCacheLimit(maxBytes?: number) {
  const rows = await getManifest();
  const cap = maxBytes || (MOBILE ? 250 : 500) * 1024 * 1024;
  let total = rows.reduce((s, r) => s + (r.size || 0), 0);
  if (total <= cap) return 0;
  const removable = rows
    .filter((r) => !protectedWorks.has(`${r.type}:${r.malId}`))
    .sort((a, b) => (a.cachedAt || 0) - (b.cachedAt || 0));
  let removed = 0;
  for (const row of removable) {
    if (total <= cap * 0.9) break;
    await removeItem(row.key).catch(() => {});
    total -= row.size || 0;
    removed++;
  }
  return removed;
}

function emit() { try { window.dispatchEvent(new Event(OFFLINE_EVENT)); } catch { /* ignore */ } }

const cacheApi = () => (typeof caches !== 'undefined' ? caches : null);

let persistAsked = false;
async function askPersist() {
  if (persistAsked) return;
  persistAsked = true;
  try { await navigator.storage?.persist?.(); } catch { /* optional */ }
}

/** Throws QuotaError when `bytes` would not fit (keeps a 10% safety margin). */
export async function ensureRoom(bytes: number) {
  try {
    const est = await navigator.storage?.estimate?.();
    if (!est || !est.quota) return; // unknown: let the write itself decide
    const free = est.quota - (est.usage || 0);
    if (bytes > free * 0.9) {
      const mb = (n: number) => `${Math.round(n / 1048576)} MB`;
      throw new QuotaError(`لا توجد مساحة كافية: يلزم ${mb(bytes)} والمتاح ${mb(Math.max(0, free))}`);
    }
  } catch (e) {
    if (e instanceof QuotaError) throw e;
  }
}

export async function getManifest(): Promise<ManifestRow[]> {
  try { return await idbAll<ManifestRow>('manifest'); } catch { return []; }
}

export async function isCached(key: string): Promise<boolean> {
  try { return !!(await idbGet('manifest', key)); } catch { return false; }
}

export async function putVideo(row: Omit<ManifestRow, 'size' | 'kind' | 'cachedAt'>, blob: Blob) {
  await ensureRoom(blob.size);
  await askPersist();
  const c = cacheApi();
  try {
    if (c) {
      const cache = await c.open(CACHE_NAME);
      await cache.put(urlFor(row.key), new Response(blob, { headers: { 'Content-Type': blob.type || 'video/mp4', 'Content-Length': String(blob.size) } }));
    } else {
      await idbSet('chapters', `video:${row.key}`, blob); // no Cache API: keep the blob in IndexedDB
    }
  } catch (e: any) {
    if (e?.name === 'QuotaExceededError') throw new QuotaError();
    throw e;
  }
  await idbSet('manifest', row.key, { ...row, kind: 'video', size: blob.size, cachedAt: Date.now() } as ManifestRow);
  emit();
  enforceCacheLimit().catch(() => {});
}

export async function putChapter(row: Omit<ManifestRow, 'size' | 'kind' | 'cachedAt'>, pages: Blob[]) {
  const size = pages.reduce((s, p) => s + p.size, 0);
  await ensureRoom(size);
  await askPersist();
  await idbSet('chapters', row.key, pages);
  await idbSet('manifest', row.key, { ...row, kind: 'chapter', size, cachedAt: Date.now() } as ManifestRow);
  emit();
  enforceCacheLimit().catch(() => {});
}

/** Offline video as an object URL (caller revokes it), or null. */
export async function getVideoUrl(key: string): Promise<string | null> {
  if (!(await isCached(key))) return null;
  try {
    const c = cacheApi();
    let blob: Blob | undefined;
    if (c) {
      const res = await (await c.open(CACHE_NAME)).match(urlFor(key));
      blob = res ? await res.blob() : undefined;
    }
    if (!blob) blob = await idbGet<Blob>('chapters', `video:${key}`);
    return blob ? URL.createObjectURL(blob) : null;
  } catch { return null; }
}

export async function getChapterPages(key: string): Promise<Blob[] | null> {
  if (!(await isCached(key))) return null;
  try { return (await idbGet<Blob[]>('chapters', key)) || null; } catch { return null; }
}

export async function removeItem(key: string) {
  try {
    const c = cacheApi();
    if (c) await (await c.open(CACHE_NAME)).delete(urlFor(key));
  } catch { /* ignore */ }
  await idbDel('chapters', key).catch(() => {});
  await idbDel('chapters', `video:${key}`).catch(() => {});
  await idbDel('manifest', key).catch(() => {});
  emit();
}

export async function removeWork(type: string, malId: string) {
  const rows = (await getManifest()).filter((r) => r.type === type && r.malId === String(malId));
  for (const r of rows) await removeItem(r.key);
  return rows.length;
}

export async function clearAll() {
  try { const c = cacheApi(); if (c) await c.delete(CACHE_NAME); } catch { /* ignore */ }
  await idbClear('chapters').catch(() => {});
  await idbClear('manifest').catch(() => {});
  emit();
}

/** Bytes used by offline copies (from the manifest) + the browser's own estimate. */
export async function usage(): Promise<{ cached: number; items: number; quota: number | null; used: number | null }> {
  const rows = await getManifest();
  let quota: number | null = null, used: number | null = null;
  try { const est = await navigator.storage?.estimate?.(); quota = est?.quota ?? null; used = est?.usage ?? null; } catch { /* ignore */ }
  return { cached: rows.reduce((s, r) => s + (r.size || 0), 0), items: rows.length, quota, used };
}

export function formatBytes(n: number): string {
  if (!n) return '0 MB';
  if (n < 1048576) return `${Math.max(1, Math.round(n / 1024))} KB`;
  if (n < 1073741824) return `${(n / 1048576).toFixed(n < 10485760 ? 1 : 0)} MB`;
  return `${(n / 1073741824).toFixed(2)} GB`;
}
