/**
 * Turn an index entry into something the player / reader can open:
 * the offline copy when there is one, otherwise straight from the source
 * (streamed on demand, never stored permanently).
 */
import { readChapterPages, readEntry, readSubs, streamEntry, type MediaEntry, type MediaIndex } from './indexer';
import { getChapterPages, getVideoUrl, itemKey } from './offlineCache';

export interface PlayableVideo { url: string; offline: boolean; revoke: () => void; subs: { name: string; lang: string; text: string }[] }

export async function openVideo(index: MediaIndex, entry: MediaEntry, interactive = true): Promise<PlayableVideo> {
  const subs = await readSubs(index, entry).catch(() => []);
  const cached = await getVideoUrl(itemKey(index.type, index.malId, entry.num));
  if (cached) return { url: cached, offline: true, revoke: () => URL.revokeObjectURL(cached), subs };
  const direct = await streamEntry(index, entry, interactive);
  if (direct) return { url: direct, offline: false, revoke: () => { if (direct.startsWith('blob:')) URL.revokeObjectURL(direct); }, subs };
  // Sources that cannot be streamed (Drive needs an auth header): fetch into memory for this viewing only.
  const blob = await readEntry(index, entry, undefined, interactive);
  const url = URL.createObjectURL(blob);
  return { url, offline: false, revoke: () => URL.revokeObjectURL(url), subs };
}

export interface PlayableChapter { pages: string[]; offline: boolean; revoke: () => void }

export async function openChapter(index: MediaIndex, entry: MediaEntry, interactive = true): Promise<PlayableChapter> {
  let blobs = await getChapterPages(itemKey(index.type, index.malId, entry.num));
  const offline = !!blobs;
  if (!blobs) blobs = await readChapterPages(index, entry, undefined, interactive);
  const pages = blobs.map((b) => URL.createObjectURL(b));
  return { pages, offline, revoke: () => pages.forEach((u) => URL.revokeObjectURL(u)) };
}
