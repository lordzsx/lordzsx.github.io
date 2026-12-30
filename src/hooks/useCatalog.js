import { useCallback, useEffect, useRef, useState } from 'react';
import { openCatalog } from '@/lib/catalog';
import { reportError } from '@/lib/errorMonitor';

// The last few lists, so Back returns to the same works at the same place.
const kept = new Map();
const KEEP = 6;
const KEEP_MS = 15 * 60 * 1000;

const EMPTY = { items: [], done: false, note: '' };

/**
 * A filtered catalogue list for a page.
 * `request` = { type, filter, q, kinds }; null means "nothing to load".
 * `skip` drops works the page does not want (such as ones already saved).
 */
export function useCatalog(request, { skip = null, skipKey = '' } = {}) {
  const key = request ? JSON.stringify([request, skipKey]) : '';
  const [state, setState] = useState(EMPTY);
  const [loading, setLoading] = useState(!!request);
  const [failed, setFailed] = useState('');
  const run = useRef(null);

  const step = useCallback(async (entry) => {
    if (entry.busy || entry.state.done) return true;
    entry.busy = true;
    if (run.current === entry) setLoading(true);
    try {
      const got = await entry.list.next();
      entry.state = { items: [...entry.state.items, ...got.items], done: got.done, note: got.note };
      if (run.current === entry) { setState(entry.state); setFailed(''); }
      return true;
    } catch (err) {
      if (err?.name === 'AbortError') return true;
      if (run.current === entry) setFailed(String(err?.message || err || 'failed'));
      reportError({ error: err, source: 'Catalog', notify: false, severity: 'warning', context: { type: entry.type } }).catch(() => {});
      return false;
    } finally {
      entry.busy = false;
      if (run.current === entry) setLoading(false);
    }
  }, []);

  useEffect(() => {
    setFailed('');
    if (!request) { run.current = null; setState(EMPTY); setLoading(false); return undefined; }
    let entry = kept.get(key);
    if (!entry || !entry.state.items.length || Date.now() - entry.at > KEEP_MS) {
      const ctrl = new AbortController();
      entry = { at: Date.now(), ctrl, type: request.type, list: openCatalog({ ...request, skip, signal: ctrl.signal }), state: EMPTY, busy: false };
      kept.set(key, entry);
      while (kept.size > KEEP) kept.delete(kept.keys().next().value);
    }
    run.current = entry;
    setState(entry.state);
    setLoading(entry.busy);
    if (!entry.state.items.length) step(entry);
    return () => {
      // Leaving before the first works arrived: stop asking for them.
      if (!entry.state.items.length) { entry.ctrl.abort(); kept.delete(key); }
      if (run.current === entry) run.current = null;
    };
    // `request` and `skip` are described by `key`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, step]);

  const more = useCallback(() => { if (run.current) step(run.current); }, [step]);
  // Answers whether it worked. The failure stays on the page until it does.
  const retry = useCallback(() => (run.current ? step(run.current) : true), [step]);

  return { ...state, loading, failed, more, retry };
}
