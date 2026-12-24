// The clips and posts I saved, known on every page. Loaded once, when first asked for.
import { useEffect, useSyncExternalStore } from 'react';
import * as api from './api';

let ids = new Set();
let asked = null;
const subs = new Set();
const set = (next) => { ids = next; subs.forEach((f) => f()); };
export const forgetSaves = () => { asked = null; set(new Set()); };
const load = () => { asked ??= api.savedIds().then((all) => set(new Set([...ids, ...all])), () => { asked = null; }); };
export function useSaved(id) {
  const all = useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => ids);
  useEffect(load, []);
  return all.has(id);
}
/** Shown at once, taken back if the server refuses. */
export async function toggleSaved(id) {
  const on = !ids.has(id);
  const put = (yes) => { const next = new Set(ids); if (yes) next.add(id); else next.delete(id); set(next); };
  put(on);
  try { await api.save(id, on); } catch (e) { put(!on); throw e; }
  return on;
}

/** Where I stopped in a long clip, for the last 40 of them, on this device only. */
const KEY = 'zord_social_places';
const places = () => { try { return JSON.parse(localStorage.getItem(KEY)) || []; } catch { return []; } };
export const placeOf = (id) => places().find((p) => p[0] === id)?.[1] || 0;
export function keepPlace(id, secs) {
  const rest = places().filter((p) => p[0] !== id);
  try { localStorage.setItem(KEY, JSON.stringify(secs ? [[id, Math.floor(secs)], ...rest].slice(0, 40) : rest)); } catch { /* full */ }
}
