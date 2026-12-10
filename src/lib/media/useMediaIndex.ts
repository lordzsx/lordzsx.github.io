/**
 * React hook: the episode / chapter index of one work plus live status
 * (offline-ready items, download jobs, current item, finished items).
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { buildIndex, getIndex, hasAnySource, type MediaIndex, type MediaType } from './indexer';
import { getManifest, itemKey, OFFLINE_EVENT } from './offlineCache';
import { getCurrent, getDone, PROGRESS_EVENT } from './progress';
import { getJobState, syncWork, type JobState } from './slidingWindow';

export interface MediaIndexState {
  index: MediaIndex | null;
  loading: boolean;
  error: string | null;
  errorName: string | null;
  offline: Set<number>;
  jobs: Map<number, JobState>;
  current: number;
  done: Set<number>;
  hasSource: boolean;
}

export function useMediaIndex(type: MediaType, malId: string | number, titles: string[], enabled = true) {
  const id = String(malId);
  const titlesRef = useRef(titles);
  titlesRef.current = titles;

  const [state, setState] = useState<MediaIndexState>(() => ({
    index: null, loading: true, error: null, errorName: null,
    offline: new Set(), jobs: new Map(), current: getCurrent(type, id), done: new Set(getDone(type, id)),
    hasSource: hasAnySource(type, id),
  }));

  const indexRef = useRef<MediaIndex | null>(null);
  indexRef.current = state.index;

  const refreshStatus = useCallback(async (index: MediaIndex | null) => {
    const rows = (await getManifest()).filter((r) => r.type === type && r.malId === id);
    const jobs = new Map<number, JobState>();
    index?.entries.forEach((e) => { const j = getJobState(itemKey(type, id, e.num)); if (j) jobs.set(e.num, j); });
    setState((s) => ({
      ...s,
      offline: new Set(rows.map((r) => r.num)),
      jobs,
      current: getCurrent(type, id),
      done: new Set(getDone(type, id)),
      hasSource: hasAnySource(type, id),
    }));
  }, [type, id]);

  const rescan = useCallback(async (interactive = false) => {
    setState((s) => ({ ...s, loading: true, error: null, errorName: null, hasSource: hasAnySource(type, id) }));
    try {
      const index = await buildIndex({ type, malId: id, titles: titlesRef.current.filter(Boolean) }, interactive);
      setState((s) => ({ ...s, index, loading: false }));
      await refreshStatus(index);
      syncWork(type, id).catch(() => {});
      return index;
    } catch (e: any) {
      setState((s) => ({ ...s, loading: false, error: e?.message || 'تعذّر فحص المصدر', errorName: e?.name || null }));
      return null;
    }
  }, [type, id, refreshStatus]);

  // Saved index first (instant), then a quiet rescan in the background.
  // Moving to another work: forget the previous work's list immediately.
  useEffect(() => {
    setState({
      index: null, loading: hasAnySource(type, id), error: null, errorName: null,
      offline: new Set(), jobs: new Map(), current: getCurrent(type, id), done: new Set(getDone(type, id)),
      hasSource: hasAnySource(type, id),
    });
  }, [type, id]);

  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    (async () => {
      const saved = (await getIndex(type, id)) || null;
      if (!alive) return;
      setState((s) => ({ ...s, index: saved, loading: !!hasAnySource(type, id) && !saved }));
      await refreshStatus(saved);
      if (hasAnySource(type, id)) await rescan(false);
      else setState((s) => ({ ...s, loading: false }));
    })();
    return () => { alive = false; };
  }, [type, id, enabled]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const onStatus = () => { refreshStatus(indexRef.current); };
    const onSources = () => { if (enabled) rescan(false); };
    window.addEventListener(OFFLINE_EVENT, onStatus);
    window.addEventListener(PROGRESS_EVENT, onStatus);
    window.addEventListener('zord_data_changed', onStatus);
    window.addEventListener('zord_media_sources_changed', onSources);
    return () => {
      window.removeEventListener(OFFLINE_EVENT, onStatus);
      window.removeEventListener(PROGRESS_EVENT, onStatus);
      window.removeEventListener('zord_data_changed', onStatus);
      window.removeEventListener('zord_media_sources_changed', onSources);
    };
  }, [refreshStatus, rescan, enabled]);

  return { ...state, rescan };
}
