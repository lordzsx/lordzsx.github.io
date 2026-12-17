// Persistent state for the «الأحدث» page: the last tab and the anime/manga
// choice survive closing and reopening the app. It is stored in localStorage
// (never sessionStorage, never cleared by App.jsx) and only resets on the very
// first open or when a new app version ships.

import { APP_VERSION } from './releaseNotes';
import { scopedMigrate } from './accountScope';

const KEY = () => scopedMigrate('zord_latest_state');

export const LATEST_TABS = ['episodes', 'new', 'following'];
export const LATEST_TYPES = ['anime', 'manga'];

export function loadLatestState() {
  try {
    const raw = localStorage.getItem(KEY());
    if (!raw) return null;
    const saved = JSON.parse(raw);
    if (!saved || typeof saved !== 'object') return null;
    // A new app version starts the page on its defaults again.
    if (saved.v !== APP_VERSION) return null;
    return saved;
  } catch { return null; }
}

export function saveLatestState(state) {
  try {
    localStorage.setItem(KEY(), JSON.stringify({ ...state, v: APP_VERSION }));
  } catch {}
}