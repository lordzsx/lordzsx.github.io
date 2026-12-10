/**
 * Sliding-window offline cache — CURRENT (N) + NEXT (N+1) only.
 *
 *  - Runs only for works in "يشاهد حالياً" / "يقرأ حالياً".
 *  - Keeps exactly the current item N and the one after it on the device.
 *    Earlier items (< N) are never pre-cached; they stay in the list and play
 *    straight from the source on demand.
 *  - When N is finished (video ≥ 90 % / last manga page): N is deleted right
 *    away, progress moves to N+1, and N+2 is fetched in the background.
 *  - When a work leaves Watching/Reading (Completed, Dropped, On-Hold, Plan…)
 *    every cached file of that work is purged; progress and metadata stay.
 *  - Downloads run one at a time in the background and never prompt: if a
 *    source needs the user (folder permission, Drive sign-in), the item is
 *    simply left for later and shown as "needs source" in the list.
 */
import { getSection } from '../storage';
import { getIndex, readEntry, readChapterPages, type MediaIndex, type MediaEntry } from './indexer';
import { getCurrent, setCurrent, markDone } from './progress';
import { getManifest, isCached, itemKey, putChapter, putVideo, removeItem, removeWork, OFFLINE_EVENT } from './offlineCache';
import { QuotaError } from './db';

const ACTIVE = new Set(['يشاهد حالياً', 'يقرأ حالياً', 'يُشاهد حالياً', 'يُقرأ حالياً']);

export type JobState = 'queued' | 'downloading' | 'needs-source' | 'no-space' | 'error';
const jobs = new Map<string, JobState>();
const jobErrors = new Map<string, string>();
let queue: { key: string; index: MediaIndex; entry: MediaEntry; title: string }[] = [];
let running = false;
let current: AbortController | null = null;
let currentKey = '';

function emit() { try { window.dispatchEvent(new Event(OFFLINE_EVENT)); } catch { /* ignore */ } }

export const getJobState = (key: string) => jobs.get(key);
export const getJobError = (key: string) => jobErrors.get(key);

export function isActive(type: string, malId: string): boolean {
  const item = getSection(type).find((i: any) => String(i.malId) === String(malId));
  return !!item && ACTIVE.has(item.status);
}

function libraryTitle(type: string, malId: string): string {
  const item = getSection(type).find((i: any) => String(i.malId) === String(malId));
  return item?.title || '';
}

/** The entries that make up the window: the current item N and the next one. */
export function windowEntries(index: MediaIndex, n: number): MediaEntry[] {
  const list = index.entries;
  let i = list.findIndex((e) => e.num >= n);
  if (i < 0) return [];
  return list.slice(i, i + 2);
}

const remoteSource = (index: MediaIndex) => index.source === 'drive' || index.source === 'url';
const dataSaver = () => { try { return localStorage.getItem('zord_data_saver') === 'true'; } catch { return false; } };

/** Bring one work's cache in line with its status and progress. */
export async function syncWork(type: string, malId: string): Promise<void> {
  malId = String(malId);
  if (!isActive(type, malId)) {
    cancelWork(type, malId);
    await removeWork(type, malId);
    return;
  }
  const index = await getIndex(type, malId);
  if (!index || !index.entries.length) return;

  const n = getCurrent(type, malId);
  const wanted = windowEntries(index, n);
  const wantedKeys = new Set(wanted.map((e) => itemKey(type, malId, e.num)));

  // Drop everything of this work that is outside the window (incl. < N).
  for (const row of await getManifest()) {
    if (row.type === type && row.malId === malId && !wantedKeys.has(row.key)) await removeItem(row.key);
  }
  queue = queue.filter((j) => !(j.index.type === type && j.index.malId === malId && !wantedKeys.has(j.key)));
  if (currentKey && currentKey.startsWith(`${type}:${malId}:`) && !wantedKeys.has(currentKey)) current?.abort();

  if (dataSaver() && remoteSource(index)) return; // never auto-download over the network in data-saver mode
  const title = libraryTitle(type, malId);
  for (const entry of wanted) {
    const key = itemKey(type, malId, entry.num);
    if (await isCached(key)) { jobs.delete(key); continue; }
    if (queue.some((j) => j.key === key) || currentKey === key) continue;
    jobs.set(key, 'queued');
    queue.push({ key, index, entry, title });
  }
  emit();
  pump();
}

function cancelWork(type: string, malId: string) {
  const prefix = `${type}:${malId}:`;
  queue = queue.filter((j) => !j.key.startsWith(prefix));
  if (currentKey.startsWith(prefix)) current?.abort();
  [...jobs.keys()].forEach((k) => { if (k.startsWith(prefix)) jobs.delete(k); });
}

async function pump() {
  if (running) return;
  running = true;
  try {
    while (queue.length) {
      const job = queue.shift()!;
      const { key, index, entry } = job;
      currentKey = key;
      current = new AbortController();
      jobs.set(key, 'downloading');
      jobErrors.delete(key);
      emit();
      try {
        const base = { key, type: index.type, malId: index.malId, num: entry.num, name: entry.name, title: job.title };
        if (index.type === 'anime') {
          const blob = await readEntry(index, entry, current.signal, false);
          if (!stillWanted(index, entry)) continue;
          await putVideo(base, blob);
        } else {
          const pages = await readChapterPages(index, entry, current.signal, false);
          if (!stillWanted(index, entry)) continue;
          await putChapter(base, pages);
        }
        jobs.delete(key);
      } catch (e: any) {
        if (e?.name === 'AbortError') { jobs.delete(key); continue; }
        if (e instanceof QuotaError) { jobs.set(key, 'no-space'); jobErrors.set(key, e.message); }
        else if (['PermissionNeeded', 'SourceOffline', 'DriveAuthNeeded'].includes(e?.name)) { jobs.set(key, 'needs-source'); jobErrors.set(key, e.message); }
        else { jobs.set(key, 'error'); jobErrors.set(key, e?.message || 'فشل التحميل'); }
      } finally {
        currentKey = '';
        current = null;
        emit();
      }
    }
  } finally {
    running = false;
  }
}

function stillWanted(index: MediaIndex, entry: MediaEntry): boolean {
  if (!isActive(index.type, index.malId)) return false;
  return windowEntries(index, getCurrent(index.type, index.malId)).some((e) => e.num === entry.num);
}

/**
 * Item N was finished: delete it now, move progress to the next item and
 * pre-cache the one after (so N+1 and N+2 are ready).
 */
export async function completeItem(type: string, malId: string, n: number): Promise<number | null> {
  malId = String(malId);
  markDone(type, malId, n);
  await removeItem(itemKey(type, malId, n)).catch(() => {});
  const index = await getIndex(type, malId);
  const after = index?.entries.find((e) => e.num > n)?.num ?? (Number.isInteger(n) ? n + 1 : Math.floor(n) + 1);
  if (getCurrent(type, malId) <= n) setCurrent(type, malId, after);
  await syncWork(type, malId);
  return after;
}

/** The user opened item n: it becomes the current item (window re-centres). */
export async function startItem(type: string, malId: string, n: number) {
  malId = String(malId);
  if (getCurrent(type, malId) !== n) setCurrent(type, malId, n);
  await syncWork(type, malId);
}

/** Check every work that has offline files or an index; purge / refill as needed. */
export async function reconcileAll() {
  const rows = await getManifest();
  const works = new Map<string, { type: string; malId: string }>();
  rows.forEach((r) => works.set(`${r.type}:${r.malId}`, { type: r.type, malId: r.malId }));
  for (const type of ['anime', 'manga']) {
    for (const item of getSection(type) as any[]) {
      if (item?.malId && ACTIVE.has(item.status)) works.set(`${type}:${item.malId}`, { type, malId: String(item.malId) });
    }
  }
  for (const w of works.values()) await syncWork(w.type, w.malId).catch(() => {});
}

let started = false;
/** Start the background controller once per app launch. */
export function initSlidingWindow() {
  if (started || typeof window === 'undefined') return;
  started = true;
  let t: ReturnType<typeof setTimeout> | undefined;
  const later = () => { clearTimeout(t); t = setTimeout(() => { reconcileAll().catch(() => {}); }, 800); };
  // Library status changes (moved out of Watching/Reading → purge immediately).
  window.addEventListener('zord_data_changed', later);
  window.addEventListener('zord_media_sources_changed', later);
  later();
}

/** Retry items that were waiting for a source (e.g. after re-picking a folder). */
export function retryWaiting() {
  [...jobs.entries()].forEach(([k, v]) => { if (v !== 'queued' && v !== 'downloading') jobs.delete(k); });
  reconcileAll().catch(() => {});
}
