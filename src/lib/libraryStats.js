/**
 * Episodes and chapters really done: the marks, or the full count of a finished
 * work that has none yet. Works still under way used to count as half watched.
 */
const DONE = 'مكتمل';

export function unitsOf(items, unit, sizeOf) {
  return items.reduce((n, item) => {
    const marked = sizeOf(item);
    return n + (marked || (item.status === DONE ? Number(item[unit]) || 0 : 0));
  }, 0);
}
