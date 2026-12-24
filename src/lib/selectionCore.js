/**
 * The rules of multi-select, without any React or DOM, so they can be tested.
 *
 * One card stands for one or more works (a series folder holds all its parts),
 * so everything here works on groups: arrays of { key, item, section }.
 */

/** 'all' | 'some' | 'none' of the group's works are selected. */
export function groupState(selected, group) {
  let on = 0;
  for (const entry of group) if (selected.has(entry.key)) on += 1;
  if (!on) return 'none';
  return on === group.length ? 'all' : 'some';
}

/** A new selection with the whole group switched on or off. */
export function withGroup(selected, group, on) {
  const next = new Map(selected);
  for (const entry of group) {
    if (on) next.set(entry.key, entry);
    else next.delete(entry.key);
  }
  return next;
}

/**
 * The selection while a finger or the mouse is dragged from card `from` to
 * card `to`. It always starts from the selection before the drag, so going
 * back over a card restores what it was.
 */
export function paintRange(before, groups, from, to, on) {
  const next = new Map(before);
  const [start, end] = from <= to ? [from, to] : [to, from];
  for (let i = Math.max(0, start); i <= end && i < groups.length; i += 1) {
    for (const entry of groups[i]) {
      if (on) next.set(entry.key, entry);
      else next.delete(entry.key);
    }
  }
  return next;
}
