// Small choices about the chats that follow the account to every device:
// which are pinned, which stay quiet, how the page looks. Drafts stay here.
import { useSyncExternalStore } from 'react';
import { tellApp } from '@/lib/appLine';
import { PREFS_EVENT, getPref, setPref } from '@/lib/prefs';

const LOOK = { wall: 'glow', bubble: 'solid', size: 15 };
export const WALLS = ['glow', 'plain', 'dots', 'speed', 'night', 'sakura', 'ocean', 'sunset'];
export const BUBBLES = ['solid', 'soft', 'ocean', 'forest', 'violet'];
export const SIZES = [14, 15, 17, 19];

/** One saved value that keeps the same identity until it changes. */
function saved(key, clean) {
  let raw; let value = clean(null);
  const get = () => { const now = JSON.stringify(getPref(key, null)); if (now !== raw) { raw = now; value = clean(getPref(key, null)); } return value; };
  const sub = (f) => { const h = (e) => { if (e.detail?.key === key) f(); }; window.addEventListener(PREFS_EVENT, h); return () => window.removeEventListener(PREFS_EVENT, h); };
  return { get, put: (next) => setPref(key, next), use: () => useSyncExternalStore(sub, get) };
}
const ids = (v) => (Array.isArray(v) ? v.filter((x) => typeof x === 'string') : []);
const pins = saved('chat_pins', ids);
const quiet = saved('chat_quiet', ids);
const look = saved('chat_look', (v) => ({
  wall: WALLS.includes(v?.wall) ? v.wall : LOOK.wall,
  bubble: BUBBLES.includes(v?.bubble) ? v.bubble : LOOK.bubble,
  size: SIZES.includes(v?.size) ? v.size : LOOK.size,
}));

const flip = (list, id, most) => (list.includes(id) ? list.filter((x) => x !== id) : [id, ...list].slice(0, most));
export const usePins = pins.use;
export const togglePin = (id) => pins.put(flip(pins.get(), id, 20));
export const useQuiet = quiet.use;
export const isQuiet = (id) => quiet.get().includes(id);
export const toggleQuiet = (id) => { quiet.put(flip(quiet.get(), id, 200)); tellWorker(); };
export const useLook = look.use;
export const setLook = (patch) => look.put({ ...look.get(), ...patch });

/** The service worker cannot read settings: it finds the quiet chats in a cache. */
export async function tellWorker() {
  try { await (await caches.open('zord-chat')).put('/chat-quiet.json', new Response(JSON.stringify(quiet.get()))); } catch { /* no cache here */ }
  tellApp({ quiet: quiet.get().slice(0, 100) });
}

/* what was being written, by chat */
const DRAFTS = 'zord_chat_drafts';
let drafts = null;
const subs = new Set();
const all = () => { if (!drafts) { try { drafts = JSON.parse(sessionStorage.getItem(DRAFTS) || '{}') || {}; } catch { drafts = {}; } } return drafts; };
export const draftOf = (chat) => all()[chat] || '';
export function setDraft(chat, text) {
  if ((all()[chat] || '') === text) return;
  const { [chat]: _, ...rest } = drafts;
  drafts = text ? { ...rest, [chat]: text } : rest;
  try { sessionStorage.setItem(DRAFTS, JSON.stringify(drafts)); } catch { /* full */ }
  subs.forEach((f) => f());
}
export const forgetDrafts = () => { drafts = {}; try { sessionStorage.removeItem(DRAFTS); } catch { /* blocked */ } subs.forEach((f) => f()); };
export const useDrafts = () => useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, all);

/** A steady colour for a person or group, so faces and names are told apart at a glance. */
const HUES = [350, 18, 38, 142, 172, 205, 262, 312];
export function hueOf(who) {
  const key = String(who?.handle || who?.user_id || who?.display_name || '');
  let n = 0;
  for (const c of key) n = (n * 31 + c.codePointAt(0)) >>> 0;
  return HUES[n % HUES.length];
}
