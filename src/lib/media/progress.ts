/**
 * Per-work progress used by the sliding-window cache: the CURRENT item N and
 * the set of finished items. Anime shares the "watched" list with the existing
 * video player (zord_watched_<malId>) so the eye icons stay in sync.
 */
import { getContinueFor } from '../continueStore';

export const PROGRESS_EVENT = 'zord_media_progress';

const doneKey = (type: string, malId: string) => (type === 'anime' ? `zord_watched_${malId}` : `zord_read_${malId}`);
const curKey = (type: string, malId: string) => `zord_media_cur_${type}_${malId}`;

export function getDone(type: string, malId: string): number[] {
  try { return (JSON.parse(localStorage.getItem(doneKey(type, malId)) || '[]') as unknown[]).map(Number).filter((n) => !Number.isNaN(n)); } catch { return []; }
}

function emit(type: string, malId: string) {
  try { window.dispatchEvent(new CustomEvent(PROGRESS_EVENT, { detail: { type, malId } })); } catch { /* ignore */ }
}

/** Current item N: saved value → after the last finished one → "continue" entry → 1. */
export function getCurrent(type: string, malId: string): number {
  const saved = parseFloat(localStorage.getItem(curKey(type, malId)) || '');
  if (!Number.isNaN(saved) && saved > 0) return saved;
  const done = getDone(type, malId);
  if (done.length) return Math.max(...done) + 1;
  const cont = getContinueFor(type, malId) as any;
  const n = parseFloat(cont?.number);
  return !Number.isNaN(n) && n > 0 ? n : 1;
}

export function setCurrent(type: string, malId: string, n: number) {
  try { localStorage.setItem(curKey(type, malId), String(n)); } catch { /* full */ }
  emit(type, malId);
}

export function markDone(type: string, malId: string, n: number) {
  const done = new Set(getDone(type, malId));
  if (done.has(n)) return;
  done.add(n);
  try { localStorage.setItem(doneKey(type, malId), JSON.stringify([...done].sort((a, b) => a - b))); } catch { /* full */ }
  emit(type, malId);
}
