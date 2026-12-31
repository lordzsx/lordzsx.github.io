import { createContext } from 'react';

/** Filled by Split.jsx: a Sheet opened inside a player docks beside the picture instead of covering it. */
export const SplitContext = createContext(/** @type {null | { el: HTMLElement | null, beside: boolean, row: boolean, enter: (close: () => void) => () => void }} */ (null));
