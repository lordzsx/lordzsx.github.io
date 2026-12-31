import { useSyncExternalStore } from 'react';

/* The menu that stays beside the page on computers. It is wide on a large
   window and icons only on a small one, until the person picks one of the two. */
const KEY = 'zord_rail';
const subs = new Set();
const tell = () => subs.forEach((fn) => fn());

const DESK = '(min-width: 1024px)';
const media = typeof window === 'undefined' ? null : window.matchMedia(DESK);
const subscribeDesk = (fn) => { media?.addEventListener('change', fn); return () => media?.removeEventListener('change', fn); };

/** True on windows wide enough for the computer layout (same width as Tailwind's `lg`). */
export const useDesktop = () => useSyncExternalStore(subscribeDesk, () => !!media?.matches, () => false);

const read = () => { try { const v = localStorage.getItem(KEY); return v === 'full' || v === 'mini' ? v : 'auto'; } catch { return 'auto'; } };
let choice = typeof window === 'undefined' ? 'auto' : read();

export function setRail(next) {
  choice = next;
  try { localStorage.setItem(KEY, next); } catch { /* private mode: this visit only */ }
  tell();
}

/** 'auto' | 'full' | 'mini' */
export const useRail = () => useSyncExternalStore((fn) => { subs.add(fn); return () => subs.delete(fn); }, () => choice, () => 'auto');
