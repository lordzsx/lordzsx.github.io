// App-wide multi-select: one system for every card on every page.
//
// Touch: press the top corner of a card (SelectMark.jsx), hold a card and drag without lifting, or tap "select several" in the
// long-press sheet. Then a tap switches a card, a sideways drag paints over
// cards, and holding another card selects everything in between.
// Mouse: the tick on a hovered card, Shift+click for a range, drag, Ctrl+A, Esc.
// The gestures live in SelectionGestures.jsx, the rules in selectionCore.js.
import { useCallback, useEffect, useRef, useSyncExternalStore } from 'react';
import { groupState, paintRange, withGroup } from './selectionCore.js';
import { workIdFor } from './workId.js';

let selected = new Map(); // key -> { key, item, section }
let active = false;
let anchor = null; // the card a range starts from
let version = 0;
let allProvider = null; // a page whose list is longer than its rendered cards
const subs = new Set();
const cards = new WeakMap(); // element -> group

const emit = () => { version += 1; subs.forEach((fn) => fn()); };
const subscribe = (fn) => { subs.add(fn); return () => subs.delete(fn); };
const getVersion = () => version;

const entryOf = (item, section) => ({ key: `${section}:${workIdFor(item) || item?.id}`, item, section });

/**
 * The work behind a saved row whose own `type` is a section name, not a format
 * (favourites, the continue list), so the bar never files that as its format.
 */
export const savedWork = (row, malId = row.malId) => ({
  malId: String(malId || '').replace(/^mal_/, ''), title: row.title, imageUrl: row.imageUrl,
  score: row.score ?? null, genre: row.genre || '', rating: row.rating || null, airingStatus: row.airingStatus || null,
});

export const isSelecting = () => active;
export const selectedEntries = () => [...selected.values()];

export function setSelection(next) { selected = next; active = true; emit(); }

export function stopSelection() {
  if (!active && !selected.size) return;
  selected = new Map(); active = false; anchor = null; emit();
}

export function startSelection(group = []) {
  selected = withGroup(selected, group, true);
  anchor = group[0]?.key || null;
  active = true;
  window.dispatchEvent(new CustomEvent('zord-multiselect-start'));
  emit();
}

/** Selects one work and turns the mode on (long-press sheet, right-click menu). */
export function startMultiSelect(item, section) { startSelection([entryOf(item, section)]); }

export function toggleGroup(group) {
  selected = withGroup(selected, group, groupState(selected, group) !== 'all');
  anchor = group[0]?.key || null;
  active = true;
  emit();
}

export const groupOfCard = (el) => cards.get(el) || null;

/** The selectable cards on screen in reading order, inside the same sheet or page. */
export function cardsAround(el) {
  const scope = el?.closest?.('[data-ms-scope]');
  return [...(scope || document).querySelectorAll('[data-ms-card]')]
    .filter((card) => cards.has(card) && card.getClientRects().length && (scope || !card.closest('[data-ms-scope]')));
}

/** Everything between the last touched card and this one. */
export function selectRangeTo(el) {
  const list = cardsAround(el);
  const groups = list.map(groupOfCard);
  const to = list.indexOf(el);
  const from = anchor ? groups.findIndex((group) => group.some((entry) => entry.key === anchor)) : -1;
  setSelection(paintRange(selected, groups, from < 0 ? to : from, to, true));
  if (from < 0) anchor = groups[to]?.[0]?.key || null;
}

const allGroups = () => (allProvider ? allProvider() : cardsAround(null).map(groupOfCard));

export function selectAll() {
  let next = selected;
  for (const group of allGroups()) next = withGroup(next, group, true);
  setSelection(next);
}

export function isAllSelected() {
  const groups = allGroups();
  return groups.length > 0 && groups.every((group) => groupState(selected, group) === 'all');
}

export function clearSelected() { selected = new Map(); anchor = null; emit(); }

export function useMultiSelect() {
  useSyncExternalStore(subscribe, getVersion, getVersion);
  return { active, count: selected.size, entries: selectedEntries() };
}

/** The page's full list, so "select all" also covers cards not loaded yet. */
export function useSelectAllSource(items, section) {
  const latest = useRef(null);
  latest.current = () => (items || []).map((item) => [entryOf(item, item.section || section)]);
  useEffect(() => {
    const provider = () => latest.current();
    allProvider = provider;
    return () => { if (allProvider === provider) allProvider = null; };
  }, []);
}

/**
 * Makes a card selectable. `works` is [{ item, section }]; an empty list means
 * the card takes no part in selection.
 */
export function useSelectable(works) {
  const group = works.filter((work) => work?.item).map((work) => entryOf(work.item, work.section));
  const el = useRef(null);
  const latest = useRef(group);
  latest.current = group;
  useEffect(() => { if (el.current) cards.set(el.current, latest.current); });

  const enabled = group.length > 0;
  // One word per card: painting over a long page re-renders only what changed.
  const snapshot = () => (active && latest.current.length ? groupState(selected, latest.current) : 'off');
  const state = useSyncExternalStore(subscribe, snapshot, snapshot);
  const ref = useCallback((node) => {
    el.current = node;
    if (node) cards.set(node, latest.current);
  }, []);

  return {
    enabled,
    /** Call first in the card's click: true when the press selected something. */
    press: (event) => {
      if (!enabled) return false;
      if (event?.shiftKey && el.current) selectRangeTo(el.current);
      else if (state !== 'off' || event?.target?.closest?.('[data-ms-corner]')) toggleGroup(latest.current);
      else return false;
      return true;
    },
    cardProps: enabled ? { ref, 'data-ms-card': '' } : {},
    selecting: state !== 'off',
    state: state === 'off' ? 'none' : state,
    toggle: () => toggleGroup(latest.current),
    rangeTo: () => { if (el.current) selectRangeTo(el.current); },
  };
}
