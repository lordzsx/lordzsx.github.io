/**
 * Silent background cache — invisible to the user.
 *
 *  - While a work is in "يشاهد حالياً" / "يقرأ حالياً", the item AFTER the one
 *    being read/watched (N+1) is quietly downloaded into IndexedDB / Cache API
 *    so it opens instantly. Only one item per work is ever kept.
 *  - The moment an item is finished it is deleted.
 *  - Leaving before finishing, or moving the work out of Watching/Reading,
 *    deletes everything cached for that work.
 *  - No UI, no toasts, no badges: every failure is swallowed and the item is
 *    simply streamed normally next time.
 */
import { getSection } from '../storage';
import { getPref } from '../prefs';
import { isEco } from '../ecoMode';
import { getChapterPages as mdxPages } from '../mangadex';
import { getChapterPages as cachedPagesFor, getManifest, getVideoUrl, isCached, itemKey, putChapter, putVideo, removeItem, removeWork, protectWork, enforceCacheLimit } from './offlineCache';

const ACTIVE = new Set(['يشاهد حالياً', 'يقرأ حالياً', 'يُشاهد حالياً', 'يُقرأ حالياً']);
const IMG_RELAY = `${(import.meta as any).env?.VITE_SUPABASE_URL}/functions/v1/mdx-img?u=`;

export function isActive(type: 'anime' | 'manga', malId: string | number): boolean {
  const item = (getSection(type) as any[]).find((i) => String(i.malId) === String(malId));
  return !!item && ACTIVE.has(item.status);
}

const dataSaver = () => { try { return getPref('dataSaver', false) === true; } catch { return false; } };
const slowNetwork = () => {
  const c = (navigator as any).connection;
  return isEco() || (!!c && (c.saveData || /2g/.test(c.effectiveType || '')));
};

// One background job per work; a newer request for the same work cancels the old one.
const jobs = new Map<string, AbortController>();
const workKey = (type: string, malId: string | number) => `${type}:${malId}`;

function cancel(type: string, malId: string | number) {
  const k = workKey(type, malId);
  jobs.get(k)?.abort();
  jobs.delete(k);
}

async function keepOnly(type: 'anime' | 'manga', malId: string, keep: string) {
  for (const row of await getManifest()) {
    if (row.type === type && row.malId === malId && row.key !== keep) await removeItem(row.key).catch(() => {});
  }
}

async function fetchImage(url: string, signal: AbortSignal): Promise<Blob> {
  let blob: Blob | null = null;
  try {
    const r = await fetch(url, { signal, mode: 'cors' });
    if (r.ok) blob = await r.blob();
  } catch (e: any) { if (e?.name === 'AbortError') throw e; }
  if (!blob) {
    const r = await fetch(IMG_RELAY + encodeURIComponent(url), { signal });
    if (!r.ok) throw new Error('page');
    blob = await r.blob();
  }
  return shrinkImage(blob);
}

/**
 * WebP (80% quality) before it touches IndexedDB: ~65% smaller, same reading
 * quality. Any failure silently keeps the original bytes.
 */
async function shrinkImage(blob: Blob): Promise<Blob> {
  try {
    if (!/^image\//i.test(blob.type) || typeof createImageBitmap !== 'function') return blob;
    const bmp = await createImageBitmap(blob);
    const maxW = 1600;
    const scale = Math.min(1, maxW / (bmp.width || maxW));
    const w = Math.max(1, Math.round((bmp.width || maxW) * scale));
    const h = Math.max(1, Math.round((bmp.height || maxW) * scale));
    let out: Blob | null = null;
    const off = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(w, h) : null;
    if (off) {
      const ctx = off.getContext('2d');
      ctx?.drawImage(bmp, 0, 0, w, h);
      bmp.close?.();
      out = await off.convertToBlob({ type: 'image/webp', quality: 0.8 });
    } else {
      const canvas = document.createElement('canvas');
      canvas.width = w; canvas.height = h;
      canvas.getContext('2d')?.drawImage(bmp, 0, 0, w, h);
      bmp.close?.();
      out = await new Promise<Blob | null>((res) => canvas.toBlob(res, 'image/webp', 0.8));
    }
    return out && out.size > 0 && out.size < blob.size ? out : blob;
  } catch {
    return blob;
  }
}

/** Quietly store manga chapter N+1 (MangaDex chapter id) for a work in "يقرأ حالياً". */
export function prefetchChapter(malId: string | number, num: number, chapterId: string, title = '') {
  const id = String(malId);
  if (!chapterId || Number.isNaN(num) || !isActive('manga', id) || slowNetwork()) return;
  const key = itemKey('manga', id, num);
  cancel('manga', id);
  protectWork('manga', id);
  const ctrl = new AbortController();
  jobs.set(workKey('manga', id), ctrl);
  (async () => {
    await keepOnly('manga', id, key);
    if (await isCached(key)) return;
    const urls = await mdxPages(chapterId, dataSaver());
    if (!urls.length) return;
    const pages: Blob[] = [];
    for (const u of urls) {
      if (ctrl.signal.aborted) return;
      pages.push(await fetchImage(u, ctrl.signal));
    }
    if (ctrl.signal.aborted || !isActive('manga', id)) return;
    await putChapter({ key, type: 'manga', malId: id, num, name: chapterId, title }, pages);
  })().catch(() => {}).finally(() => { if (jobs.get(workKey('manga', id)) === ctrl) jobs.delete(workKey('manga', id)); });
}

/** Cached pages for chapter `num` as object URLs, or null. */
export async function cachedChapter(malId: string | number, num: number): Promise<{ pages: string[]; revoke: () => void } | null> {
  const blobs = await cachedPagesFor(itemKey('manga', String(malId), num)).catch(() => null);
  if (!blobs?.length) return null;
  const pages = blobs.map((b) => URL.createObjectURL(b));
  return { pages, revoke: () => pages.forEach((u) => URL.revokeObjectURL(u)) };
}

/** Quietly store episode N+1 from a direct (non-HLS) link the user attached. */
export function prefetchEpisode(malId: string | number, ep: number, url: string) {
  const id = String(malId);
  if (!url || /\.m3u8(\?|$)/i.test(url) || !isActive('anime', id) || slowNetwork() || dataSaver()) return;
  const key = itemKey('anime', id, ep);
  cancel('anime', id);
  const ctrl = new AbortController();
  jobs.set(workKey('anime', id), ctrl);
  (async () => {
    await keepOnly('anime', id, key);
    if (await isCached(key)) return;
    const r = await fetch(url, { signal: ctrl.signal });
    if (!r.ok) return;
    const blob = await r.blob();
    if (ctrl.signal.aborted || !isActive('anime', id)) return;
    await putVideo({ key, type: 'anime', malId: id, num: ep, name: url.split('/').pop() || '' }, blob);
  })().catch(() => {}).finally(() => { if (jobs.get(workKey('anime', id)) === ctrl) jobs.delete(workKey('anime', id)); });
}

/** Cached episode as an object URL, or null. */
export const cachedEpisode = (malId: string | number, ep: number) => getVideoUrl(itemKey('anime', String(malId), ep)).catch(() => null);

/** Item finished → delete it right away. */
export function finishItem(type: 'anime' | 'manga', malId: string | number, num: number) {
  removeItem(itemKey(type, String(malId), num)).catch(() => {});
}

/** Left before finishing / work no longer active → delete everything for the work. */
export function purgeWork(type: 'anime' | 'manga', malId: string | number) {
  cancel(type, malId);
  removeWork(type, String(malId)).catch(() => {});
}

let started = false;
/** Purge works that left Watching/Reading (runs on every library change). */
export function initSilentCache() {
  if (started || typeof window === 'undefined') return;
  started = true;
  let t: ReturnType<typeof setTimeout> | undefined;
  const check = () => {
    clearTimeout(t);
    t = setTimeout(async () => {
      const rows = await getManifest();
      const seen = new Set<string>();
      for (const r of rows) {
        const k = `${r.type}:${r.malId}`;
        if (seen.has(k)) continue;
        seen.add(k);
        if (!isActive(r.type, r.malId)) purgeWork(r.type, r.malId);
        else protectWork(r.type, r.malId);
      }
      enforceCacheLimit().catch(() => {});
    }, 600);
  };
  window.addEventListener('zord_data_changed', check);
  check();
}
