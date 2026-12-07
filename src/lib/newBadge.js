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

export function isNewRelease(key) {
  if (!key) return false;
  const k = `zord_newbadge_${key}`;
  let t = parseInt(localStorage.getItem(k) || '0', 10);
  const now = Date.now();
  if (!t) { t = now; localStorage.setItem(k, String(t)); }
  return now - t < DAY;
}

export function useNewBadge(key) {
  const [isNew, setIsNew] = useState(false);
  useEffect(() => { setIsNew(isNewRelease(key)); }, [key]);
  return isNew;
}