/**
 * quickActions.js — single entry point to open the unified long-press
 * quick-actions menu from ANY card in the app.
 *
 * `item` may be a library item (has .malId) OR a raw Jikan item (has .mal_id).
 * `section` is 'anime' | 'manga'.
 */
export function openQuickActions(item, section) {
  window.dispatchEvent(new CustomEvent('zord-quick-actions', { detail: { item, section } }));
}