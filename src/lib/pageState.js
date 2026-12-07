// ── Page State & Navigation Memory ──────────────────────────────────────────
// Remembers each major page's last valid state (filters, sort, search query,
// selected category/type, scroll position) across in-app navigation, and
// restores it on return. Only valid/current states are restored; if a saved
// value is missing or no longer valid it falls back to the default.
//
// Stored in sessionStorage so it survives in-app back-and-forth but is cleared
// on a full app reload (App.jsx clears zord_pagestate_* on mount) — a reload
// starts fresh. Scroll restoration is handled separately by useScrollRestoration.

const PREFIX = 'zord_pagestate_';

export function savePageState(key, state) {
  try { sessionStorage.setItem(PREFIX + key, JSON.stringify(state)); } catch {}
}

export function loadPageState(key) {
  try {
    const raw = sessionStorage.getItem(PREFIX + key);
    return raw ? JSON.parse(raw) : null;
  } catch { return null; }
}

export function clearPageState(key) {
  try { sessionStorage.removeItem(PREFIX + key); } catch {}
}

// Returns a validated field from saved state, or `fallback` when the saved
// value is missing or fails the `isValid` check.
export function restoreField(key, field, fallback, isValid) {
  const saved = loadPageState(key);
  if (!saved || saved[field] === undefined || saved[field] === null) return fallback;
  const v = saved[field];
  if (isValid && !isValid(v)) return fallback;
  return v;
}