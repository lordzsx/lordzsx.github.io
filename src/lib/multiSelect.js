// App-wide multi-select. A long press opens the quick-actions popup; holding ~1s more
// closes it and starts selection mode on every card in the app.
import { useSyncExternalStore } from 'react';

const sel = new Map(); // key -> { item, section }
let version = 0;
const subs = new Set();
const emit = () => { version++; subs.forEach(f => f()); };

export const keyOf = (item, section) => `${section}:${item?.malId || item?.mal_id || item?.id}`;
export const msActive = () => sel.size > 0;
export const msHas = (item, section) => sel.has(keyOf(item, section));
export const msToggle = (item, section) => { const k = keyOf(item, section); if (sel.has(k)) sel.delete(k); else sel.set(k, { item, section }); emit(); };
export const msAdd = (item, section) => { sel.set(keyOf(item, section), { item, section }); emit(); };
export const msClear = () => { if (sel.size) { sel.clear(); emit(); } };
export const msEntries = () => [...sel.values()];

const subscribeMs = (f) => { subs.add(f); return () => subs.delete(f); };
const getMsVersion = () => version;

export function useMultiSelect() {
  useSyncExternalStore(subscribeMs, getMsVersion, getMsVersion);
  return { active: sel.size > 0, count: sel.size, has: msHas, toggle: msToggle, entries: msEntries, clear: msClear };
}

/** Called after the 2nd stage of a long press. Pages that own a selection mode (Library) mark it handled. */
export function startMultiSelect(item, section) {
  const detail = { item, section, handled: false };
  window.dispatchEvent(new CustomEvent('zord-multiselect-start', { detail }));
  if (!detail.handled) msAdd(item, section);
  return detail.handled;
}
