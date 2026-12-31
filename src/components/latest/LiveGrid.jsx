import { useFirstScreen } from '@/hooks/useFirstScreen';
import { CardSpace } from '@/components/media/Volume';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { GridSkeleton } from '@/components/media/ListStates';
import { AlertTriangle, ArrowUp, RefreshCw } from 'lucide-react';
import { filterItems } from '@/lib/contentFilter';
import { readFeed, writeFeed } from '@/lib/feedCache';
import { useLang } from '../../lib/i18n';
import AutoRetry from '@/components/AutoRetry';
import { formatRelativeTime } from '@/lib/relativeTime';
import { groupByDay, releaseTime, sortLatest } from '@/lib/latestFilters';
import { normalizeForSearch } from '@/lib/titleSystem';
import { countOf } from '@/lib/arCount';
import { useOnline } from '@/lib/online';
import { useFilterable } from '@/hooks/useFilterable';
import { ZSpinner } from '@/components/LogoLoader';

// Pages a filter may read by itself without finding anything new.
const AUTO_PAGES = 10;

const keyOf = (it) => String(it.workId ?? it.mal_id ?? it.malId ?? it.id);
// The release number a card is showing (episode for anime, chapter for manga).
const relNum = (it) =>
  Number(it.nextEpisode ?? it.latestChapter ?? it.releaseChapter ?? 0) || 0;
const relTime = releaseTime;

const oncePerWork = (list) => {
  const seen = new Set();
  return list.filter((it) => {
    const k = keyOf(it);
    if (!k || k === 'undefined' || seen.has(k)) return false;
    seen.add(k);
    return true;
  });
};

// Comix rows carry a title and no id, so the same work can also arrive with one.
function withoutDoubles(list) {
  if (!list.some((it) => it._source === 'comix')) return list;
  const named = new Set(list.filter((it) => it._source !== 'comix').map((it) => normalizeForSearch(it.title || '')));
  return list.filter((it) => it._source !== 'comix' || !named.has(normalizeForSearch(it.title || '')));
}

// Leaving the tab and coming back fires both focus and visibilitychange.
const REFRESH_GAP_MS = 20000;
// Further down than this the reader is in the list: nothing may move it.
const TOP_PX = 160;

const DAY_NAMES = { today: 'latest.fresh.today', yesterday: 'latest.day.yesterday', older: 'latest.day.older', undated: 'latest.day.undated' };

/** "Today, Thursday 31 December" above the releases of one day. */
function DayHead({ group, side }) {
  const { t, lang } = useLang();
  const format = (options) => new Intl.DateTimeFormat(lang === 'en' ? 'en-GB' : 'ar-u-nu-latn', options).format(group.day);
  const weekday = group.kind === 'day';
  const dated = weekday || group.kind === 'today' || group.kind === 'yesterday';
  return (
    <div className="mb-3 flex min-h-10 items-center justify-between gap-3">
    <h2 className="flex min-w-0 flex-wrap items-baseline gap-x-2.5">
      <span className="section-title">{weekday ? format({ weekday: 'long' }) : t(DAY_NAMES[group.kind])}</span>
      {dated && (
        <span className="text-[12.5px] font-bold text-muted-foreground">
          {format(weekday ? { day: 'numeric', month: 'long' } : { weekday: 'long', day: 'numeric', month: 'long' })}
        </span>
      )}
    </h2>
    {side}
    </div>
  );
}

// A grid must never sit on skeletons longer than this.
const SKELETON_TIMEOUT = 10000;

/**
 * One work = one card. When the work releases a new episode/chapter, its old
 * card is dropped and re-inserted at the FRONT with the same data plus the new
 * number (top-right in RTL). Cards that did not change keep their position and
 * only get their info refreshed — so the grid never jumps while updating.
 */
function mergeRelease(prev, fresh, { reorder = true } = {}) {
  if (!reorder && prev.length) {
    const freshById = new Map(fresh.map((it) => [keyOf(it), it]));
    const prevKeys = new Set(prev.map(keyOf));
    const merged = prev.map((it) => {
      const next = freshById.get(keyOf(it));
      return next ? { ...it, ...next } : it;
    });
    const additions = fresh.filter((it) => !prevKeys.has(keyOf(it)));
    // Appending (not prepending) keeps the card under the reader's eyes still.
    return [...merged, ...additions];
  }

  const byId = new Map(prev.map((it) => [keyOf(it), it]));
  const bumped = [];

  fresh.forEach((f) => {
    const k = keyOf(f);
    const old = byId.get(k);
    if (!old) { bumped.push(f); return; }
    // A new scanlation group can upload the same chapter number again; the
    // timestamp makes that a real update instead of a silent in-place edit.
    if (relNum(f) > relNum(old) || relTime(f) > relTime(old)) {
      bumped.push({ ...old, ...f });
      byId.delete(k);
    } else {
      byId.set(k, { ...old, ...f });
    }
  });

  const bumpedKeys = new Set(bumped.map(keyOf));
  const rest = prev
    .filter((it) => !bumpedKeys.has(keyOf(it)))
    .map((it) => byId.get(keyOf(it)) || it);

  return [...bumped, ...rest];
}

/**
 * Live, paginated grid used by all three Latest pages.
 * - paints instantly from cache when present (never a skeleton on revisit)
 * - refreshes automatically (interval + on focus) without losing cards
 * - a failed refresh keeps the cards and offers a small retry bar
 * - loads every page through infinite scroll, with an explicit fallback button
 * - while the reader is down the list, new releases wait behind a button
 * `seed()` gives cards that are already on the device, drawn at once.
 * `days` cuts the list into days; `order` replaces the sorting by release.
 * A page may carry `more`, a promise of works from a slower source.
 */
export default function LiveGrid({
  fetchFn,
  renderCard,
  cacheKey,
  refreshMs = 60000,
  emptyTitle,
  emptyHint,
  emptyAction,
  clientFilter,
  section = 'anime',
  sort = 'newest',
  refreshOnLibrary = false,
  seed = null,
  days = false,
  order = sortLatest,
}) {
  const { t, lang } = useLang();
  const online = useOnline();
  const shows = useFirstScreen();
  const [libVersion, setLibVersion] = useState(0);
  useEffect(() => {
    if (!refreshOnLibrary) return undefined;
    const bump = () => setLibVersion((v) => v + 1);
    const onStorage = (e) => {
      if (!e.key || e.key.includes('myzord_data') || e.key.includes('zord_status_pending')) bump();
    };
    window.addEventListener('zord_data_changed', bump);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener('zord_data_changed', bump);
      window.removeEventListener('storage', onStorage);
    };
  }, [refreshOnLibrary]);
  // The cache may be older than a filter rule.
  // Filter it once on mount; re-reading + re-filtering the whole cached feed on
  // every library/scroll render was pure waste.
  const [initialItems] = useState(() => {
    const cached = cacheKey ? readFeed(cacheKey)?.data : null;
    return oncePerWork(filterItems(Array.isArray(cached) ? cached : seed?.() || []));
  });
  const [items, setItems] = useState(initialItems);
  const [loading, setLoading] = useState(!initialItems.length);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const [error, setError] = useState(null);
  const [errorDetail, setErrorDetail] = useState('');
  const [refreshError, setRefreshError] = useState(false);
  const [lastUpdated, setLastUpdated] = useState(null);
  // A refresh that brought news while the reader was down the list.
  const [held, setHeld] = useState(null);
  // "3 hours ago" and the day headings follow the clock.
  const [, setMinute] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setMinute((n) => n + 1), 60000);
    return () => clearInterval(id);
  }, []);

  const pageRef = useRef(1);
  const seenRef = useRef(new Set(initialItems.map(keyOf)));
  const busyRef = useRef(false);
  const fetchRef = useRef(fetchFn);
  fetchRef.current = fetchFn;
  const loaderRef = useRef(null);
  const autoPages = useRef(0);
  const itemsRef = useRef(items);
  itemsRef.current = items;
  const plainRef = useRef(true);
  plainRef.current = !clientFilter && sort === 'newest' && !refreshOnLibrary;
  const lastTry = useRef(0);
  const firstDone = useRef(false);
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);

  const place = useCallback((fresh, { wait = false } = {}) => {
    const known = new Map(itemsRef.current.map((it) => [keyOf(it), it]));
    const news = fresh.some((it) => {
      const old = known.get(keyOf(it));
      return !old || relTime(it) > relTime(old);
    });
    if (wait && news && known.size && plainRef.current && window.scrollY >= TOP_PX) {
      setHeld((prev) => mergeRelease(prev || [], fresh));
      return;
    }
    // A list drawn from the library also drops what was removed from it.
    const listed = refreshOnLibrary ? new Set(fresh.map(keyOf)) : null;
    setItems((prev) => mergeRelease(listed ? prev.filter((it) => listed.has(keyOf(it))) : prev, fresh, { reorder: window.scrollY < TOP_PX }));
  }, [refreshOnLibrary]);

  const showHeld = () => {
    setItems((prev) => mergeRelease(prev, held || []));
    setHeld(null);
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const loadFirst = useCallback(async ({ refresh = false } = {}) => {
    if (busyRef.current) return false;
    busyRef.current = true;
    lastTry.current = Date.now();
    try {
      let res;
      try {
        res = await fetchRef.current(1);
      } catch (firstErr) {
        await new Promise((r) => setTimeout(r, 1000));
        try {
          res = await fetchRef.current(1);
        } catch (secondErr) {
          throw secondErr || firstErr;
        }
      }
      const fresh = oncePerWork(filterItems(res.items || []));
      fresh.forEach((it) => seenRef.current.add(keyOf(it)));
      place(fresh, { wait: refresh });
      // A refresh only looks at the top; the pages already read stay read.
      if (!firstDone.current) {
        firstDone.current = true;
        setHasMore(!!res.hasNext);
        pageRef.current = 2;
      }
      setError(null);
      setErrorDetail('');
      setRefreshError(false);
      setLastUpdated(new Date());
      // Never replace a good cached feed with an empty response. A blocked
      // MangaDex window or a slow Comix fallback must not turn Latest into
      // "no new chapters" until the next successful refresh.
      if (cacheKey && fresh.length) writeFeed(cacheKey, fresh);
      res.more?.then((late) => {
        const extra = oncePerWork(filterItems(late || []));
        if (!alive.current || !extra.length) return;
        extra.forEach((it) => seenRef.current.add(keyOf(it)));
        place(extra, { wait: true });
        if (cacheKey) writeFeed(cacheKey, oncePerWork([...fresh, ...extra]));
      }).catch(() => {});
      return true;
    } catch (err) {
      // Never throw away cards that are already on screen: a background
      // refresh failure only shows a small retry bar.
      if (refresh || itemsRef.current.length > 0) setRefreshError(true);
      else {
        setError(err?.message || t('liveGrid.loadFailed'));
        setErrorDetail(err?.message || String(err || ''));
      }
      return false;
    } finally {
      setLoading(false);
      busyRef.current = false;
    }
  }, [cacheKey, place, t]);

  const loadMore = useCallback(async () => {
    if (busyRef.current || loadingMore || !hasMore) return;
    setLoadingMore(true);
    try {
      const res = await fetchRef.current(pageRef.current);
      const more = oncePerWork(filterItems(res.items || [])).filter((it) => !seenRef.current.has(keyOf(it)));
      more.forEach((it) => seenRef.current.add(keyOf(it)));
      if (more.length) setItems((prev) => [...prev, ...more]);
      setHasMore(!!res.hasNext);
      pageRef.current += 1;
    } catch {
      /* transient — the button stays available */
    } finally {
      setLoadingMore(false);
    }
  }, [hasMore, loadingMore]);

  // first load
  useEffect(() => { loadFirst(); }, [loadFirst]);

  // A library status edit can add or remove a work from "Following" while the
  // grid is already on screen; refresh it with the new membership immediately.
  // Episodes/New grids do not depend on the library, so they skip this work.
  const libVersionRef = useRef(libVersion);
  useEffect(() => {
    if (!refreshOnLibrary || libVersionRef.current === libVersion) return;
    libVersionRef.current = libVersion;
    loadFirst({ refresh: true });
  }, [libVersion, loadFirst, refreshOnLibrary]);

  // skeletons can never outlive the timeout — after that, the error + retry
  useEffect(() => {
    if (!loading) return;
    const timer = setTimeout(() => {
      setLoading(false);
      if (!itemsRef.current.length) {
        setError(t('liveGrid.loadFailed'));
        setErrorDetail(t('liveGrid.loadFailed'));
      }
    }, SKELETON_TIMEOUT);
    return () => clearTimeout(timer);
  }, [loading]);

  // infinite scroll
  useEffect(() => {
    const el = loaderRef.current;
    if (!el) return;
    const obs = new IntersectionObserver((entries) => {
      if (!entries[0].isIntersecting || autoPages.current >= AUTO_PAGES) return;
      autoPages.current += 1;
      loadMore();
    }, { rootMargin: '500px' });
    obs.observe(el);
    return () => obs.disconnect();
    // The loader is only drawn once there are cards.
  }, [loadMore, items.length > 0]); // eslint-disable-line react-hooks/exhaustive-deps

  // live refresh: keeps the grid as-is and only moves genuinely new releases up
  useEffect(() => {
    if (!refreshMs) return;
    const tick = () => {
      if (document.visibilityState === 'visible' && Date.now() - lastTry.current > REFRESH_GAP_MS) loadFirst({ refresh: true });
    };
    const timer = setInterval(tick, refreshMs);
    document.addEventListener('visibilitychange', tick);
    window.addEventListener('focus', tick);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', tick);
      window.removeEventListener('focus', tick);
    };
  }, [loadFirst, refreshMs]);

  // Back online: bring the list up to date without waiting for the next tick.
  const wasOnline = useRef(online);
  useEffect(() => {
    if (online && !wasOnline.current) loadFirst({ refresh: true });
    wasOnline.current = online;
  }, [online, loadFirst]);

  // Release feeds leave out most of what the filter asks about; the facts
  // cache completes each work before it is tested.
  const { rows } = useFilterable(items, section, !!clientFilter);
  const shown = useMemo(
    () => order(withoutDoubles(clientFilter ? rows.filter((r) => clientFilter(r.work)).map((r) => r.item) : items), sort),
    [items, rows, clientFilter, sort, order],
  );
  const groups = days && sort !== 'title' ? groupByDay(shown) : [{ key: 'all', kind: '', items: shown }];
  let index = 0;
  useEffect(() => { autoPages.current = 0; }, [clientFilter, shown.length]);

  // Nothing to show yet
  if (items.length === 0) {
    if (loading) {
      return (
        <GridSkeleton />
      );
    }

    // Some feeds answer an outage with an empty list; do not call that "nothing new".
    if (error || (!online && !refreshOnLibrary)) {
      return (
        <div className="flex flex-col items-center justify-center py-16 gap-3">
          {online && <AlertTriangle size={28} className="text-muted-foreground/60" />}
          {online && <p className="text-[13px] text-muted-foreground">{error}</p>}
          <AutoRetry
            id="live-grid:first"
            onRetry={() => { setError(null); setLoading(true); return loadFirst(); }}
            reason={errorDetail || error || t('autoRetry.reasonNetwork')}
            maxAttempts={3}
            className="items-center text-center max-w-sm"
          />
        </div>
      );
    }

    return (
      <div className="flex flex-col items-center justify-center py-16 gap-2 text-center">
        <p className="text-sm font-bold text-foreground">{emptyTitle || t('liveGrid.noResults')}</p>
        {emptyHint && <p className="text-[11px] text-muted-foreground/70 max-w-[250px] leading-relaxed">{emptyHint}</p>}
        {emptyAction}
      </div>
    );
  }

  const controls = (
    <div className="flex shrink-0 items-center gap-2.5 text-[12px] font-bold text-muted-foreground">
      {/* The total is only true once the whole list is in. */}
      {!hasMore && <span>{countOf(shown.length, 'work', lang)}</span>}
      {lastUpdated && (
        <span className="max-sm:hidden">{t('latest.updatedAt', { time: formatRelativeTime(lastUpdated, lang) })}</span>
      )}
      <button
        type="button"
        onClick={() => loadFirst({ refresh: true })}
        aria-label={t('latest.refresh')}
        title={t('latest.refresh')}
        className="flex h-10 w-10 items-center justify-center rounded-xl border border-border/50 bg-muted/20 text-foreground/75 active:scale-95"
      >
        <RefreshCw size={15} aria-hidden="true" />
      </button>
    </div>
  );

  return (
    <>
      {!groups[0]?.kind && <div className="mb-2 flex justify-end">{controls}</div>}

      {refreshError && online && (
        <div className="w-full mb-2 flex items-center justify-center px-3 py-2 rounded-xl border border-primary/30"
          style={{ background: 'rgb(var(--neon-rgb) / 0.08)' }}>
          <AutoRetry
            compact
            id="live-grid:refresh"
            onRetry={() => { setRefreshError(false); return loadFirst({ refresh: true }); }}
            reason={errorDetail || t('autoRetry.reasonNetwork')}
            maxAttempts={3}
            className="justify-center text-center"
          />
        </div>
      )}

      {groups.map((group) => (
        <section key={group.key} className={group.kind ? 'pb-6' : ''}>
          {group.kind && <DayHead group={group} side={group === groups[0] ? controls : null} />}
          <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 xl:grid-cols-7 2xl:grid-cols-8 gap-x-3 gap-y-4">
            {group.items.map((item) => { const at = index++; return shows(at) ? renderCard(item, at) : <CardSpace key={`space-${at}`} />; })}
          </div>
        </section>
      ))}
      {held && (
        <div className="pointer-events-none fixed inset-x-0 bottom-[calc(104px+env(safe-area-inset-bottom))] z-30 flex justify-center lg:bottom-8">
          <button
            type="button"
            onClick={showHeld}
            className="pointer-events-auto flex min-h-11 items-center gap-2 rounded-full bg-primary px-5 text-[13px] font-black text-primary-foreground shadow-lg shadow-black/50 active:scale-95"
          >
            <ArrowUp size={16} aria-hidden="true" />
            {t('latest.newReleases')}
          </button>
        </div>
      )}
      {clientFilter && shown.length === 0 && (
        <p className="text-center text-xs text-muted-foreground py-8">{hasMore ? t('liveGrid.searchingFilterMatches') : t('liveGrid.noFilterMatches')}</p>
      )}

      <div ref={loaderRef} className="mt-3 min-h-[48px] flex items-center justify-center">
        {loadingMore ? (
          <ZSpinner />
        ) : hasMore ? (
          <button
            onClick={loadMore}
            className="px-5 py-2 rounded-xl text-[11px] font-bold border border-border/40 bg-white/[0.03] text-muted-foreground active:scale-95"
          >
            {t('liveGrid.loadMore')}
          </button>
        ) : (
          <p className="text-[11px] text-muted-foreground/60">{t('liveGrid.allResultsLoaded')}</p>
        )}
      </div>
    </>
  );
}