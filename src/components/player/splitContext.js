import { createContext, useSyncExternalStore } from 'react';

/** @typedef {{ el: HTMLElement | null, beside: boolean, row: boolean, enter: (close: () => void) => () => void }} SplitCtx */

/** Filled by Split.jsx: a Sheet opened inside a player docks beside the picture instead of covering it. */
export const SplitContext = createContext(/** @type {null | SplitCtx} */ (null));

// The episode on screen, for panels that live outside the player (the discussion).
/** @type {null | SplitCtx} */
let playing = null;
const subs = new Set();
/** @param {null | SplitCtx} next @param {null | SplitCtx} [only] clear only if this one is still current */
export function setPlayingSplit(next, only) {
  if (only && playing !== only) return;
  playing = next;
  subs.forEach((tell) => tell());
}
export const usePlayingSplit = () => useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => playing);
