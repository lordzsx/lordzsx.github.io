import { useEffect, useMemo, useState } from 'react';
import { factsPending, loadFacts, onFacts, withFacts } from '@/lib/workFacts';

/**
 * Saved works made ready for the filter. Returns [{ item, work }]: `item` is
 * the row to draw and `work` the same row with its facts, for matchesFilter.
 * Facts are only fetched once `active` (the filter is open or in use).
 */
export function useFilterable(items, sectionOf, active) {
  const [version, setVersion] = useState(0);
  useEffect(() => onFacts(() => setVersion((n) => n + 1)), []);
  const section = typeof sectionOf === 'function' ? sectionOf : () => sectionOf;
  useEffect(() => {
    if (!active) return;
    for (const kind of ['anime', 'manga']) {
      const mine = items.filter((item) => section(item) === kind);
      if (mine.length) loadFacts(kind, mine);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, items]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const rows = useMemo(() => items.map((item) => ({ item, work: withFacts(item, section(item)) })), [items, version]);
  return { rows, pending: factsPending('anime') + factsPending('manga') };
}
