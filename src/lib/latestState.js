// Persistent state for the «الأحدث» page: the last tab and the anime/manga
// choice survive closing, refreshing, and reopening the app. It is stored in
// localStorage (never sessionStorage, never cleared by App.jsx) and is only
// dropped when the stored JSON is unreadable.

import { scopedMigrate } from './accountScope';

const KEY = () => scopedMigrate('zord_latest_state');

export const LATEST_TABS = ['episodes', 'new', 'following', 'favorites'];
export const LATEST_TYPES = ['anime', 'manga'];

export function loadLatestState() {
  try {
    const raw = localStorage.getItem(KEY());
    if (!raw) return null;
    const saved = JSON.parse(raw);
    if (!saved || typeof saved !== 'object') return null;
    return saved;
  } catch { return null; }
}

export function saveLatestState(state) {
  try {
    localStorage.setItem(KEY(), JSON.stringify(state));
  } catch {}
}
