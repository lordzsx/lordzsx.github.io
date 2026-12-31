/**
 * The newest cover of every work, from the server (tables cover_works and
 * work_covers, kept current by the `covers` function every 10 minutes).
 * Cards ask in batches; the answers stay on the device, so a card opens on the
 * right cover, and are asked again while the app is open.
 */
import { useEffect, useSyncExternalStore } from 'react';
import { SUPABASE_URL, supabase } from '@/api/base44Client';
import { coverKey, coverSrc } from './coverRules.js';
import { getPref } from './prefs';

const STORE_KEY = 'zord_primary_covers';
const FRESH_MS = 10 * 60 * 1000;
const KEEP = 2500;

let store = null;               // key -> { u: url, at }
const listeners = new Set();
const wanted = new Set();
const onScreen = new Map();     // key -> number of cards showing it
let timer = null;
let saveTimer = null;

function read() {
  if (!store) {
    try { store = new Map(Object.entries(JSON.parse(localStorage.getItem(STORE_KEY) || '{}'))); } catch { store = new Map(); }
  }
  return store;
}

function save() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try {
      const known = [...read()].filter(([, v]) => v.u).sort((a, b) => b[1].at - a[1].at).slice(0, KEEP);
      localStorage.setItem(STORE_KEY, JSON.stringify(Object.fromEntries(known)));
    } catch { /* full */ }
  }, 1000);
}

async function flush() {
  timer = null;
  const keys = [...wanted];
  wanted.clear();
  let changed = false;
  for (let i = 0; i < keys.length; i += 200) {
    const part = keys.slice(i, i + 200);
    const { data, error } = await supabase.rpc('cover_primaries', { p_keys: part });
    const found = new Map((error ? [] : data || []).map((row) => [row.work_key, row.url]));
    const at = Date.now();
    for (const key of part) {
      const before = read().get(key)?.u || null;
      // Without an answer the known cover stays, and is asked for again later.
      const now = error ? before : found.get(key) || null;
      if (now !== before) changed = true;
      read().set(key, { u: now, at });
    }
  }
  if (changed) { save(); listeners.forEach((tell) => tell()); }
}

function ask(key) {
  if (!key || !supabase) return;
  const known = read().get(key);
  if (known && Date.now() - known.at < FRESH_MS) return;
  wanted.add(key);
  if (!timer) timer = setTimeout(() => { flush().catch(() => {}); }, 150);
}

if (typeof document !== 'undefined') {
  const again = () => { if (document.visibilityState === 'visible') onScreen.forEach((_, key) => ask(key)); };
  setInterval(again, FRESH_MS);
  document.addEventListener('visibilitychange', again);
}

const subscribe = (tell) => { listeners.add(tell); return () => listeners.delete(tell); };
const saver = () => { try { return getPref('dataSaver', false) === true; } catch { return false; } };

/** Tells every card at once, for a page that has just learnt the newest cover. */
function remember(key, url) {
  if (!key || read().get(key)?.u === url) return;
  read().set(key, { u: url, at: Date.now() });
  save();
  listeners.forEach((tell) => tell());
}

/** The newest cover of a work, or null while it is not known. */
export function usePrimaryCover(section, workId) {
  const key = workId ? coverKey(section, workId) : '';
  const get = () => (key ? read().get(key)?.u || null : null);
  const url = useSyncExternalStore(subscribe, get, get);
  useEffect(() => {
    if (!key) return undefined;
    onScreen.set(key, (onScreen.get(key) || 0) + 1);
    ask(key);
    return () => {
      const left = (onScreen.get(key) || 1) - 1;
      if (left) onScreen.set(key, left); else onScreen.delete(key);
    };
  }, [key]);
  return coverSrc(url, SUPABASE_URL, saver() ? '256' : '512');
}

/** Every cover of one work, newest first: [{ url, src, thumb, full, source, volume, at }]. */
export async function workCovers(section, workId) {
  const key = coverKey(section, workId);
  if (!key || !SUPABASE_URL) return [];
  const res = await fetch(`${SUPABASE_URL}/functions/v1/covers?work=${encodeURIComponent(key)}`);
  if (!res.ok) throw new Error(`covers ${res.status}`);
  const { primary, covers } = await res.json();
  if (primary) remember(key, primary);
  return (covers || []).map((c) => ({ ...c, src: coverSrc(c.url, SUPABASE_URL), thumb: coverSrc(c.url, SUPABASE_URL, '256'), full: coverSrc(c.url, SUPABASE_URL, 'full') }));
}
