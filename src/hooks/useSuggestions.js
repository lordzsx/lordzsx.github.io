import { useCallback, useEffect, useState } from 'react';
import { useLibraryVersion } from '@/lib/storage';
import { useRatings } from '@/lib/ratings';
import { hasTaste, lastSuggestions, suggestions } from '@/lib/taste';

/**
 * The reader's suggestions. state: 'empty' (nothing to go by yet), 'loading',
 * 'ok' or 'error'. A new rating or a changed list makes them again, a moment
 * later so that several quick taps count as one.
 */
export function useSuggestions() {
  const version = useLibraryVersion();
  const ratings = useRatings();
  const [tick, setTick] = useState(0);
  const [{ list, state }, set] = useState(() => {
    if (!hasTaste()) return { list: [], state: 'empty' };
    const last = lastSuggestions();
    return { list: last, state: last.length ? 'ok' : 'loading' };
  });
  useEffect(() => {
    let alive = true;
    const timer = setTimeout(() => {
      suggestions()
        .then((found) => { if (alive) set({ list: found || [], state: found ? 'ok' : 'empty' }); })
        .catch(() => { if (alive) set((was) => ({ list: was.list, state: was.list.length ? 'ok' : 'error' })); });
    }, 300);
    return () => { alive = false; clearTimeout(timer); };
  }, [version, ratings, tick]);
  const retry = useCallback(() => { set({ list: [], state: 'loading' }); setTick((n) => n + 1); }, []);
  return { list, state, retry };
}
