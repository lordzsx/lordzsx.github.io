// My chat account: undefined while unknown, null before joining.
import { useSyncExternalStore } from 'react';
import * as api from './api';

const KEY = 'zord_chat_me:';
let owner = null;
let value;
const subs = new Set();
const set = (next) => {
  value = next;
  try { if (next) localStorage.setItem(KEY + owner, JSON.stringify(next)); else if (owner && next === null) localStorage.removeItem(KEY + owner); } catch { /* full */ }
  subs.forEach((f) => f());
};
const cached = (id) => { try { return JSON.parse(localStorage.getItem(KEY + id) || 'null'); } catch { return null; } };
export const hasJoined = (id) => !!cached(id);

export async function loadMine(id, force = false) {
  if (owner !== id) { owner = id; set(cached(id) || undefined); } else if (value && !force) return;
  const fresh = await api.loadMe(id);
  if (owner === id) set(fresh);
}
export const patchMine = (patch) => { if (value) set({ ...value, ...patch }); };
/** Nobody is signed in here any more. */
export const dropMine = () => { owner = null; value = undefined; subs.forEach((f) => f()); };
export const forgetMine = () => set(null);
export const useMine = () => useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => value);
