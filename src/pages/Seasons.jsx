import { useFirstScreen } from '@/hooks/useFirstScreen';
import { useState, useEffect, useRef, useMemo } from 'react';
import { CardSpace, VolumeSkeleton } from '@/components/media/Volume';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Loader2, Search, RefreshCw, X, ChevronRight, ChevronLeft, ChevronDown, CalendarDays,
  AlertCircle, Check,
} from 'lucide-react';
import { jikanGet } from '../lib/jikan';
import { seasonsState, setSeasonsState } from '../lib/seasonsStore';
import { getDisplayTitle, titleMatches } from '../lib/titleSystem';
import { indicatorTransition } from '../lib/motion';
import WorkPoster from '@/components/media/WorkPoster';
import { ListError } from '@/components/media/ListStates';
import { useScrollRestoration } from '../hooks/useScrollRestoration';
import { filterItems } from '@/lib/contentFilter';
import { detailPathFor } from '@/lib/workId';
import { useLang } from '@/lib/i18n';
import UnifiedFilter, { EMPTY_FILTER, FilterTrigger } from '@/components/UnifiedFilter';
import { matchesFilter } from '@/lib/filterMatch';
import { narrows, normalizeFilter } from '@/lib/filterSpec';
import { presentTypes, statusOptions } from '@/lib/filterOptions';
import { presentGenreIds } from '@/lib/genres';
import { loadPageState, savePageState } from '@/lib/pageState';
import { useFilterable } from '@/hooks/useFilterable';
import AutoRetry from '@/components/AutoRetry';
import ErrorDetails from '@/components/diagnostics/ErrorDetails';
import { ZSpinner } from '@/components/LogoLoader';

// 'winter'/'spring'/... are the API's own season keys (also used for
// indexOf-based stepping below) -- not translated. Display label comes
// from the shared 'season.*' i18n keys via t().
const SEASONS = ['winter', 'spring', 'summer', 'fall'];
const SEASON_EMOJI = { spring: '🌱', summer: '☀️', fall: '🍂', winter: '❄️' };
const PAGE_SIZE = 24;

const SEASON_SORTS = ['popularity', 'score', 'title'].map((value) => ({ value, labelKey: `seasons.sort.${value}` }));

function getCurrentSeasonInfo() {
  const now = new Date();
  const month = now.getMonth() + 1;
  const year = now.getFullYear();
  // Anime seasons (not meteorological):
  // winter = Jan–Mar · spring = Apr–Jun · summer = Jul–Sep · fall = Oct–Dec
  let season;
  if (month <= 3) season = 'winter';
  else if (month <= 6) season = 'spring';
  else if (month <= 9) season = 'summer';
  else season = 'fall';
  return { year, season };
}

const vkOf = (v) => `${v.year}:${v.season}`;
const clean = (raw) => {
  const seen = new Set();
  return (raw || []).filter(it => {
    if (it.mal_id == null || seen.has(it.mal_id)) return false;
    if (!it.title && !it.images?.jpg?.image_url && !it.images?.webp?.image_url) return false;
    seen.add(it.mal_id);
    return true;
  });
};

export default function Seasons() {
  const shows = useFirstScreen();
  const { t, lang, dir } = useLang();
  const isEn = lang === 'en';
  const navigate = useNavigate();
  useScrollRestoration('seasons');

  const currentInfo = getCurrentSeasonInfo();

  // Restored season, or the current one (keeps the year picked in «كل السنوات»).
  const [view, setView] = useState(() => {
    const saved = seasonsState.view;
    if (saved && SEASONS.includes(saved.season)) {
      return seasonsState.archiveYear && seasonsState.archiveYear !== saved.year
        ? { year: seasonsState.archiveYear, season: saved.season }
        : saved;
    }
    const y = seasonsState.archiveYear || currentInfo.year;
    return { year: y, season: y === currentInfo.year ? currentInfo.season : 'winter' };
  });

  const initCache = seasonsState.views[vkOf(view)];
  const [items, setItems] = useState(initCache?.items || []);
  const [page, setPage] = useState(initCache?.page || 1);
  const [hasMore, setHasMore] = useState(initCache?.hasMore || false);
  const [loading, setLoading] = useState(!initCache);
  const [loadingMore, setLoadingMore] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchAllLoading, setSearchAllLoading] = useState(false);
  // The season whose remaining pages could not be read; retried only on request.
  const [searchAllFailed, setSearchAllFailed] = useState('');
  const [error, setError] = useState(null);
  const [pickerOpen, setPickerOpen] = useState(false);

  const keyRef = useRef(vkOf(view));
  // Every season switch cancels the previous season's requests, so fast
  // tapping never leaves old requests blocking the season you're on now.
  const abortRef = useRef(null);
  const newSignal = () => {
    if (abortRef.current) abortRef.current.abort();
    abortRef.current = new AbortController();
    return abortRef.current.signal;
  };
  useEffect(() => () => abortRef.current?.abort(), []);
  const loaderRef = useRef(null);
  const mounted = useRef(false);

  const years = useMemo(() => {
    const top = Math.max(currentInfo.year + 2, view.year);
    return Array.from({ length: top - 1980 + 1 }, (_, i) => top - i);
  }, [currentInfo.year, view.year]);

  const label = `${t(`season.${view.season}`)} ${view.year}`;
  const isCurrent = view.year === currentInfo.year && view.season === currentInfo.season;

  const fetchView = async (v, { force = false } = {}) => {
    const vk = vkOf(v);
    const cached = seasonsState.views[vk];
    keyRef.current = vk;

    if (cached?.items?.length && !force) {
      setItems(cached.items); setPage(cached.page); setHasMore(cached.hasMore);
    } else if (!cached?.items?.length) {
      setItems([]); setPage(1); setHasMore(false);
    }

    setLoading(true);
    setLoadingMore(false);
    setError(null);
    const signal = newSignal();
    try {
      const json = await jikanGet(`/seasons/${v.year}/${v.season}?limit=${PAGE_SIZE}&page=1`, { signal, priority: true });
      if (keyRef.current !== vk) return true;
      const data = clean(json.data);
      const more = !!json.pagination?.has_next_page;
      setItems(data); setPage(2); setHasMore(more);
      seasonsState.views[vk] = { items: data, page: 2, hasMore: more };
      return true;
    } catch (err) {
      if (err?.name === 'AbortError') return true;
      // A failed request is not an empty season — surface a retry instead.
      if (keyRef.current === vk && !cached?.items?.length) {
        setItems([]);
        setError(t('seasons.loadFailed'));
      }
      return false;
    } finally {
      if (keyRef.current === vk) setLoading(false);
    }
  };

  const loadMore = async () => {
    if (loadingMore || loading || !hasMore) return;
    const vk = vkOf(view);
    setLoadingMore(true);
    try {
      const json = await jikanGet(`/seasons/${view.year}/${view.season}?limit=${PAGE_SIZE}&page=${page}`, { signal: abortRef.current?.signal });
      if (keyRef.current !== vk) { setLoadingMore(false); return; }
      const more = !!json.pagination?.has_next_page;
      setItems(prev => {
        const seen = new Set(prev.map(i => i.mal_id));
        const extra = clean(json.data).filter(it => !seen.has(it.mal_id));
        const merged = [...prev, ...extra];
        seasonsState.views[vk] = { items: merged, page: page + 1, hasMore: more };
        return merged;
      });
      setHasMore(more);
      setPage(p => p + 1);
    } catch { /* keep the button available */ }
    if (keyRef.current === vk) setLoadingMore(false);
  };

  // "ابحث في كل الموسم" — loads the remaining pages, then filters them.
  const loadAllForSearch = async () => {
    if (searchAllLoading || !hasMore) return;
    const vk = vkOf(view);
    setSearchAllLoading(true);
    setSearchAllFailed('');
    const collected = [...items];
    const seen = new Set(collected.map(i => i.mal_id));
    let p = page;
    let more = hasMore;
    try {
      while (more && keyRef.current === vk && p <= 40) {
        const json = await jikanGet(`/seasons/${view.year}/${view.season}?limit=${PAGE_SIZE}&page=${p}`, { signal: abortRef.current?.signal });
        if (keyRef.current !== vk) return;
        const extra = clean(json.data).filter(it => !seen.has(it.mal_id));
        extra.forEach(it => seen.add(it.mal_id));
        collected.push(...extra);
        more = !!json.pagination?.has_next_page;
        p += 1;
        setItems([...collected]);
        setPage(p);
        setHasMore(more);
        if (!(json.data || []).length) break;
      }
      seasonsState.views[vk] = { items: collected, page: p, hasMore: more };
    } catch {
      // Keep what we already loaded.
      if (keyRef.current === vk) setSearchAllFailed(vk);
    } finally {
      setSearchAllLoading(false);
    }
  };

  // Quick jump: any year + any season opens that season's full grid instantly.
  const openView = (v) => {
    setView(v);
    setSearchQuery('');
    setError(null);
    setSeasonsState({ view: v, archiveYear: v.year });
    setPickerOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
    fetchView(v);
  };

  // Sequential stepping: winter → spring → summer → fall → next year…
  const step = (delta) => {
    let idx = SEASONS.indexOf(view.season) + delta;
    let year = view.year;
    if (idx < 0) { idx = 3; year -= 1; }
    if (idx > 3) { idx = 0; year += 1; }
    openView({ year, season: SEASONS[idx] });
  };

  // First load only — returns to the same season without refetching.
  useEffect(() => {
    if (mounted.current) return;
    mounted.current = true;
    if (!seasonsState.views[vkOf(view)]?.items?.length) fetchView(view);
     
  }, []);


  const [sortBy, setSortBy] = useState(() => { const v = sessionStorage.getItem('zord_seasons_sort'); return !v || v === 'members' ? 'popularity' : v; });
  const [filter, setFilter] = useState(() => normalizeFilter(loadPageState('seasons')?.filter));
  const [filterOpen, setFilterOpen] = useState(false);
  useEffect(() => { savePageState('seasons', { filter }); }, [filter]);
  const filtering = narrows(filter);
  const { rows, pending } = useFilterable(items, 'anime', filterOpen || filtering);
  const candidates = useMemo(() => {
    const allowed = new Set(filterItems(items));
    return rows.filter(({ item }) => allowed.has(item) && (!searchQuery.trim() || titleMatches(searchQuery, item)));
  }, [items, rows, searchQuery]);
  const works = useMemo(() => candidates.map((r) => r.work), [candidates]);
  const filterOptions = useMemo(() => ({ sort: SEASON_SORTS, type: presentTypes(works), status: statusOptions('anime') }), [works]);
  const filterValue = { ...filter, sort: sortBy };
  const setFilterValue = (v) => {
    const next = v.sort || 'popularity';
    setSortBy(next);
    setFilter({ ...v, sort: '' });
    try { sessionStorage.setItem('zord_seasons_sort', next); } catch { /* private mode */ }
  };
  const availableGenres = useMemo(() => presentGenreIds(works), [works]);
  const hasRatings = items.some((it) => it.rating);
  const displayed = useMemo(() => {
    const arr = candidates.filter((r) => matchesFilter(r.work, filter)).map((r) => r.item);
    if (sortBy === 'score') arr.sort((a, b) => (b.score || 0) - (a.score || 0));
    else if (sortBy === 'title') arr.sort((a, b) => String(getDisplayTitle(a)).localeCompare(String(getDisplayTitle(b))));
    // `members` for both: the two catalogues return a season in different orders.
    else arr.sort((a, b) => (b.members || 0) - (a.members || 0));
    return arr;
  }, [candidates, filter, sortBy]);

  // A filter speaks for the whole season, so the rest of it is read first.
  useEffect(() => {
    if ((filterOpen || filtering) && hasMore && !loading && !loadingMore && !searchAllLoading && searchAllFailed !== vkOf(view)) loadAllForSearch();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filterOpen, filtering, hasMore, loading, loadingMore, view, searchAllLoading, searchAllFailed]);

  // Infinite scroll (all cards of the selected season stay reachable)
  useEffect(() => {
    const el = loaderRef.current;
    // While the search box has text, auto-loading would spin under a single
    // result forever — the explicit «ابحث في كل الموسم» button takes over.
    if (!el || searchQuery.trim() || filtering || searchAllLoading) return;
    const obs = new IntersectionObserver(entries => {
      if (entries[0].isIntersecting) loadMore();
    }, { rootMargin: '500px' });
    obs.observe(el);
    return () => obs.disconnect();
     
  }, [hasMore, loadingMore, loading, page, view, searchQuery, filtering, searchAllLoading]);

  const refresh = () => {
    setSearchQuery('');
    fetchView(view, { force: true });
  };

  return (
    <div className="min-h-screen pb-28 lg:pb-10" dir={dir}>
      <div className="sticky top-header-safe z-30 sticky-bar lg:flex lg:flex-wrap lg:items-center lg:px-3">
        {/* Navigator: previous season ← [label] → next season */}
        <div className="flex items-center gap-2 px-3 pt-2.5 pb-2 lg:w-[360px] lg:py-3">
          <button
            onClick={() => step(1)}
            aria-label={t('seasons.nextSeason')}
            className="p-2 rounded-xl border border-border/30 bg-white/[0.03] text-muted-foreground active:scale-95"
          >
            <ChevronLeft size={16} />
          </button>

          <button
            onClick={() => setPickerOpen(o => !o)}
            className="flex-1 flex items-center justify-center gap-2 px-3 py-2 rounded-xl border active:scale-[0.99] transition-transform"
            style={{ background: 'rgb(var(--neon-rgb) / 0.10)', borderColor: 'rgb(var(--neon-rgb) / 0.35)' }}
          >
            <CalendarDays size={13} style={{ color: 'rgb(var(--neon-rgb))' }} />
            <span className="text-[12px] font-black" style={{ color: 'rgb(var(--neon-rgb))' }}>
              {label} {SEASON_EMOJI[view.season]}
            </span>
            <ChevronDown size={13} className={`text-muted-foreground transition-transform ${pickerOpen ? 'rotate-180' : ''}`} />
          </button>

          <button
            onClick={() => step(-1)}
            aria-label={t('seasons.prevSeason')}
            className="p-2 rounded-xl border border-border/30 bg-white/[0.03] text-muted-foreground active:scale-95"
          >
            <ChevronRight size={16} />
          </button>
        </div>

        {/* Year + season picker */}
        <AnimatePresence initial={false}>
          {pickerOpen && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
              className="overflow-hidden border-t border-white/[0.07] bg-[#08090b]/98 lg:order-last lg:-mx-3 lg:w-[calc(100%+1.5rem)]"
            >
              <div className="mx-auto w-full max-w-5xl px-3 pb-3 pt-3">
                <div className="mb-3 flex items-center justify-between gap-2">
                  <div>
                    <p className="text-[12px] font-black text-white">{isEn ? 'Choose a season' : 'اختر الموسم'}</p>
                    <p className="mt-0.5 text-[9.5px] font-bold text-white/35">{isEn ? 'Jump to any year and season' : 'انتقل إلى أي سنة وموسم فوراً'}</p>
                  </div>
                  <button type="button" onClick={() => setPickerOpen(false)} aria-label={t('nav.close')}
                    className="grid h-8 w-8 place-items-center rounded-full bg-white/[0.06] text-white/45 active:scale-90">
                    <X size={15} />
                  </button>
                </div>

                <p className="mb-1.5 text-[9px] font-black uppercase tracking-[0.14em] text-white/30">{t('seasons.year')}</p>
                <div className="mb-3 flex gap-1.5 overflow-x-auto pb-1" style={{ scrollbarWidth: 'none' }}>
                  {years.map((y) => {
                    const active = y === view.year;
                    return (
                      <button
                        key={y}
                        type="button"
                        onClick={() => openView({ year: y, season: view.season })}
                        className={`relative flex-shrink-0 rounded-xl border px-3.5 py-2 text-[11px] font-black transition-colors active:scale-95 ${
                          active ? 'border-transparent text-white' : 'border-white/[0.07] bg-white/[0.025] text-white/45 hover:text-white/75'
                        }`}
                      >
                        {active && (
                          <motion.span
                            layoutId="season-year"
                            transition={indicatorTransition}
                            className="absolute inset-0 rounded-xl bg-primary shadow-[0_8px_20px_-10px_rgb(var(--neon-rgb)/.9)]"
                          />
                        )}
                        <span className="relative">{y}</span>
                      </button>
                    );
                  })}
                </div>

                <p className="mb-1.5 text-[9px] font-black uppercase tracking-[0.14em] text-white/30">{isEn ? 'Season' : 'الفصل'}</p>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {SEASONS.map((season) => {
                    const active = view.season === season;
                    return (
                      <button
                        key={season}
                        type="button"
                        onClick={() => openView({ year: view.year, season })}
                        className={`relative flex items-center gap-2.5 overflow-hidden rounded-2xl border p-3 text-start transition-colors active:scale-[0.98] ${
                          active ? 'border-primary/40 bg-primary/[0.10]' : 'border-white/[0.07] bg-white/[0.025] hover:bg-white/[0.05]'
                        }`}
                      >
                        <span className={`grid h-9 w-9 flex-shrink-0 place-items-center rounded-xl text-lg ${active ? 'bg-primary/20' : 'bg-white/[0.05]'}`}>{SEASON_EMOJI[season]}</span>
                        <span className="min-w-0 flex-1">
                          <span className={`block text-[11.5px] font-black ${active ? 'text-primary' : 'text-white/75'}`}>{t(`season.${season}`)}</span>
                          <span className="mt-0.5 block text-[8.5px] font-bold text-white/30">{view.year}</span>
                        </span>
                        {active ? <Check size={14} className="flex-shrink-0 text-primary" /> : null}
                      </button>
                    );
                  })}
                </div>

                {!isCurrent && (
                  <button
                    type="button"
                    onClick={() => openView(getCurrentSeasonInfo())}
                    className="mt-2.5 w-full rounded-xl border border-primary/20 bg-primary/[0.06] py-2.5 text-[10.5px] font-black text-primary active:scale-[0.99]"
                  >
                    {t('seasons.backToCurrent')}
                  </button>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Search + refresh */}
        <div className="border-t border-border/20 px-3 py-2.5 flex items-center gap-2 lg:min-w-0 lg:flex-1 lg:border-0">
          <div className="flex-1 flex items-center gap-2 rounded-xl bg-muted/15 px-3 py-2 lg:me-auto lg:h-11 lg:max-w-[460px]">
            <Search size={14} className="text-muted-foreground" />
            <input
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              placeholder={t('seasons.searchPlaceholder')}
              className="flex-1 bg-transparent text-xs text-foreground outline-none placeholder:text-muted-foreground/40"
              dir={dir}
            />
            {searchQuery && (
              <button onClick={() => setSearchQuery('')} className="text-muted-foreground">
                <X size={14} />
              </button>
            )}
          </div>
          <FilterTrigger value={filterValue} onOpen={() => setFilterOpen(true)} defaultSort="popularity" />
          <button
            onClick={refresh}
            className="p-2 rounded-xl bg-muted/15 border border-border/20 text-muted-foreground active:scale-95"
            aria-label={t('seasons.refresh')}
          >
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
          </button>
        </div>
      </div>

      <div className="page-x py-4">
        <div className="mb-3 flex flex-wrap items-center gap-2 empty:hidden">
          {searchAllLoading && <span className="flex items-center gap-1.5 text-[11.5px] text-muted-foreground" role="status"><Loader2 size={13} className="animate-spin text-primary" />{t('seasons.readingWhole')}</span>}
          {!searchAllLoading && filtering && hasMore && searchAllFailed === vkOf(view) && (
            <button type="button" onClick={loadAllForSearch} role="status" className="min-h-9 rounded-lg border border-border/50 px-3 text-[11.5px] font-bold text-foreground/80">{t('seasons.wholeFailed')}</button>
          )}
        </div>
        <div className="flex items-center justify-between mb-2.5">
          <h3 className="text-sm font-black text-foreground">
            {label} {SEASON_EMOJI[view.season]}
            {isCurrent && <span className="mr-1.5 text-[10px] font-black px-1.5 py-0.5 rounded" style={{ background: 'rgb(var(--neon-rgb) / 0.15)', color: 'rgb(var(--neon-rgb))' }}>{t('seasons.current')}</span>}
          </h3>
          {displayed.length > 0 && (
            <span className="text-[11px] font-bold text-muted-foreground">
              {t('seasons.titleCount', { n: displayed.length, plus: hasMore ? '+' : '' })}
            </span>
          )}
        </div>

        {error && items.length > 0 && (
          <div className="mb-3">
            <ListError message={t('seasons.updateFailed')} onRetry={() => fetchView(view, { force: true })} />
          </div>
        )}

        {loading && items.length === 0 ? (
          <div className="card-grid grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 gap-3">
            {Array.from({ length: 12 }).map((_, i) => (
              <VolumeSkeleton key={i} />
            ))}
          </div>
        ) : error && items.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 gap-3 text-center">
            <AlertCircle size={26} className="text-muted-foreground/30" />
            <p className="text-sm text-muted-foreground">{error}</p>
            <ErrorDetails details={error} context={{ source: 'Seasons' }} compact className="mt-2" />
            <AutoRetry
              id={`seasons:${view.year}:${view.season}`}
              onRetry={() => fetchView(view, { force: true })}
              reason={t('autoRetry.reasonNetwork')}
              maxAttempts={3}
              className="items-center text-center max-w-sm"
            />
          </div>
        ) : displayed.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 gap-2 text-center">
            <p className="text-sm text-muted-foreground">
              {searchAllLoading ? t('seasons.readingWhole') : filtering ? t('filter.showNone') : searchQuery ? t('seasons.noSearchResults') : t('seasons.noWorksThisSeason')}
            </p>
            {searchQuery && hasMore && (
              <button
                onClick={loadAllForSearch}
                disabled={searchAllLoading}
                className="mt-1 flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl text-[11px] font-black text-primary-foreground active:scale-95 disabled:opacity-60"
                style={{ background: 'rgb(var(--neon-rgb))' }}
              >
                {searchAllLoading && <Loader2 size={12} className="animate-spin" />}
                {t('seasons.searchWholeSeason')}
              </button>
            )}
            {filtering && !searchAllLoading && <button type="button" onClick={() => setFilter(EMPTY_FILTER)} className="h-11 rounded-xl border border-primary/30 px-5 text-[12.5px] font-bold text-primary active:scale-[.97]">{t('filter.clearAll')}</button>}
            {!searchQuery && !filtering && (
              <button
                onClick={() => openView(getCurrentSeasonInfo())}
                className="mt-1 px-4 py-2 rounded-xl text-[11px] font-black active:scale-95"
                style={{ background: 'rgb(var(--neon-rgb))', color: 'hsl(var(--primary-foreground))' }}
              >
                {t('seasons.currentSeasonBtn')}
              </button>
            )}
          </div>
        ) : (
          <>
            <div className="card-grid grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 gap-3">
              {displayed.map((item, i) => (!shows(i) ? <CardSpace key={`space-${i}`} /> :
                <SeasonCard
                  key={`${item.mal_id}-${i}`}
                  item={item}
                  index={i}
                  onClick={() => navigate(detailPathFor('anime', item.mal_id))}
                />
              ))}
            </div>

            <div ref={loaderRef} className="h-14 flex items-center justify-center mt-3">
              {searchQuery.trim() ? (
                hasMore ? (
                  <button
                    onClick={loadAllForSearch}
                    disabled={searchAllLoading}
                    className="flex items-center justify-center gap-1.5 px-5 py-2 rounded-xl text-[11px] font-black text-primary-foreground active:scale-95 disabled:opacity-60"
                    style={{ background: 'rgb(var(--neon-rgb))' }}
                  >
                    {searchAllLoading && <Loader2 size={12} className="animate-spin" />}
                    {t('seasons.searchWholeSeason')}
                  </button>
                ) : (
                  <p className="text-[11px] text-muted-foreground/60">{t('seasons.searchedWholeSeason')}</p>
                )
              ) : loadingMore ? (
                <ZSpinner />
              ) : hasMore ? (
                <button
                  onClick={loadMore}
                  className="px-5 py-2 rounded-xl text-[11px] font-bold border border-border/40 bg-white/[0.03] text-muted-foreground active:scale-95"
                >
                  {t('seasons.loadMore')}
                </button>
              ) : (
                <p className="text-[11px] text-muted-foreground/60">{t('seasons.allResultsLoaded')}</p>
              )}
            </div>
          </>
        )}
      </div>

      <UnifiedFilter open={filterOpen} onClose={() => setFilterOpen(false)} value={filterValue} onChange={setFilterValue} defaultSort="popularity"
        facets={['sort', 'type', 'status', 'length', ...(hasRatings ? ['rating'] : []), 'score', 'genres']} options={filterOptions} availableGenres={availableGenres}
        countFor={(draft) => works.reduce((n, work) => n + (matchesFilter(work, draft) ? 1 : 0), 0)}
        note={searchAllLoading ? t('seasons.readingWhole') : pending ? t('filter.factsLoading', { n: pending }) : ''} />
    </div>
  );
}

function SeasonCard({ item, index, onClick }) {
  return <WorkPoster item={item} section="anime" index={index} context="season" onClick={onClick} />;
}
