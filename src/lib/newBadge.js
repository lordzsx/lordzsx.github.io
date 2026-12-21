import { useEffect, useState } from 'react';

/**
 * newBadge.js — real-time "جديد" (NEW) badge system.
 *
 * Given a unique key, marks the release as new for 24h from the first time
 * the app discovers it. The first-seen timestamp is persisted in localStorage
 * so closing/reopening the app does NOT reset the 24h window, and a later
 * new release (different key) badges again for a fresh 24h.
 */
const DAY = 24 * 60 * 60 * 1000;
const seen = new Map();
// First render of a fresh feed can discover dozens of new keys. Writing each
// one synchronously to localStorage inside render caused visible hitches, so
// writes are coalesced into one post-paint task.
const pendingWrites = new Map();
let flushTimer = 0;

function flushWrites() {
  flushTimer = 0;
  for (const [k, t] of pendingWrites) {
    try { localStorage.setItem(k, String(t)); } catch { /* storage full/blocked */ }
  }
  pendingWrites.clear();
}

export function isNewRelease(key) {
  if (!key) return false;
  const now = Date.now();
  if (seen.has(key)) return now - seen.get(key) < DAY;
  const k = `zord_newbadge_${key}`;
  let t = parseInt(localStorage.getItem(k) || '0', 10);
  if (!t) {
    t = now;
    pendingWrites.set(k, t);
    if (!flushTimer) flushTimer = setTimeout(flushWrites, 0);
  }
  seen.set(key, t);
  return now - t < DAY;
}

export function useNewBadge(key) {
  // Resolve on the first render; the old effect always added one extra render
  // (and a second localStorage read) to every card.
  const [isNew, setIsNew] = useState(() => isNewRelease(key));
  useEffect(() => { setIsNew(isNewRelease(key)); }, [key]);
  return isNew;
}