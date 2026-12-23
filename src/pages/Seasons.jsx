import { useState, useEffect, useRef, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  Loader2, Search, RefreshCw, X, ChevronRight, ChevronLeft, ChevronDown, CalendarDays,
  AlertCircle,
} from 'lucide-react';
import { jikanGet } from '../lib/jikan';
import { seasonsState, setSeasonsState } from '../lib/seasonsStore';
import { getDisplayTitle, titleMatches } from '../lib/titleSystem';
import { openQuickActions } from '../lib/quickActions';
import { indicatorTransition } from '../lib/motion';
import PosterCard from '@/components/media/PosterCard';
import { prefetchDetail } from '@/lib/prefetch';
import { typeLabelAr } from '@/lib/workKind';
import { ListError } from '@/components/media/ListStates';
import { useScrollRestoration } from '../hooks/useScrollRestoration';
import { filterItems } from '@/lib/contentFilter';
import { useLang } from '@/lib/i18n';
import AutoRetry from '@/components/AutoRetry';
import ErrorDetails from '@/components/diagnostics/ErrorDetails';

// 'winter'/'spring'/... are the API's own season keys (also used for
// indexOf-based stepping below) -- not translated. Display label comes
// from the shared 'season.*' i18n keys via t().
const SEASONS = ['winter', 'spring', 'summer', 'fall'];
const SEASON_EMOJI = { spring: '🌱', summer: '☀️', fall: '🍂', winter: '❄️' };
const PAGE_SIZE = 24;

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
  const { t, dir } = useLang();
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
      /* keep what we already loaded */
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

  // Infinite scroll (all cards of the selected season stay reachable)
  useEffect(() => {
    const el = loaderRef.current;
    // While the search box has text, auto-loading would spin under a single
    // result forever — the explicit «ابحث في كل الموسم» button takes over.
    if (!el || searchQuery.trim()) return;
    const obs = new IntersectionObserver(entries => {
      if (entries[0].isIntersecting) loadMore();
    }, { rootMargin: '500px' });
    obs.observe(el);
    return () => obs.disconnect();
     
  }, [hasMore, loadingMore, loading, page, view, searchQuery]);

  const [sortBy, setSortBy] = useState(() => sessionStorage.getItem('zord_seasons_sort') || 'popularity');
  const displayed = useMemo(() => {
    const list = filterItems(searchQuery.trim() ? items.filter(it => titleMatches(searchQuery, it)) : items);
    if (sortBy === 'popularity') return list; // the API already returns popularity order
    const arr = [...list];
    if (sortBy === 'score') arr.sort((a, b) => (b.score || 0) - (a.score || 0));
    else if (sortBy === 'title') arr.sort((a, b) => String(getDisplayTitle(a)).localeCompare(String(getDisplayTitle(b))));
    else if (sortBy === 'members') arr.sort((a, b) => (b.members || 0) - (a.members || 0));
    return arr;
  }, [items, searchQuery, sortBy]);

  const refresh = () => {
    setSearchQuery('');
    fetchView(view, { force: true });
  };

  return (
    <div className="min-h-screen pb-28 lg:pb-10" dir={dir}>
      <div className="sticky top-header-safe z-30 sticky-bar">
        {/* Navigator: previous season ← [label] → next season */}
        <div className="flex items-center gap-2 px-3 pt-2.5 pb-2">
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
        {pickerOpen && (
          <div className="px-3 pb-3 space-y-2 border-t border-border/20 pt-2.5">
            <p className="text-[11px] font-bold text-muted-foreground">{t('seasons.year')}</p>

            <div className="flex gap-1.5 overflow-x-auto pb-0.5" style={{ scrollbarWidth: 'none' }}>
              {years.map(y => {
                const active = y === view.year;
                return (
                  <button
                    key={y}
                    onClick={() => openView({ year: y, season: view.season })}
                    className="relative flex-shrink-0 px-3 py-1.5 rounded-xl text-[11px] font-black border border-white/[0.08] active:scale-95"
                    style={{ color: active ? 'rgb(var(--neon-rgb))' : 'hsl(var(--muted-foreground))' }}
                  >
                    {active && (
                      <motion.span
                        layoutId="season-year"
                        transition={indicatorTransition}
                        className="absolute inset-0 rounded-xl"
                        style={{ background: 'rgb(var(--neon-rgb) / 0.15)', border: '1px solid rgb(var(--neon-rgb) / 0.5)' }}
                      />
                    )}
                    <span className="relative">{y}</span>
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-4 gap-1.5">
              {SEASONS.map(s => {
                const active = view.season === s;
                return (
                  <button
                    key={s}
                    onClick={() => openView({ year: view.year, season: s })}
                    className="relative flex flex-col items-center gap-1 py-2 rounded-xl border border-white/[0.08] active:scale-95"
                  >
                    {active && (
                      <motion.span
                        layoutId="season-part"
                        transition={indicatorTransition}
                        className="absolute inset-0 rounded-xl"
                        style={{ background: 'rgb(var(--neon-rgb) / 0.12)', border: '1px solid rgb(var(--neon-rgb) / 0.45)' }}
                      />
                    )}
                    <span className="relative text-sm leading-none">{SEASON_EMOJI[s]}</span>
                    <span className="relative text-[11px] font-black" style={{ color: active ? 'rgb(var(--neon-rgb))' : 'hsl(var(--muted-foreground))' }}>
                      {t(`season.${s}`)}
                    </span>
                  </button>
                );
              })}
            </div>

            {!isCurrent && (
              <button
                onClick={() => openView(getCurrentSeasonInfo())}
                className="w-full py-2 rounded-xl text-[11px] font-bold border border-border/30 bg-white/[0.03] text-muted-foreground active:scale-[0.99]"
              >
                {t('seasons.backToCurrent')}
              </button>
            )}
          </div>
        )}

        {/* Search + refresh */}
        <div className="border-t border-border/20 px-3 py-2.5 flex items-center gap-2">
          <div className="flex-1 flex items-center gap-2 rounded-xl bg-muted/15 px-3 py-2">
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
          <select
            value={sortBy}
            onChange={e => { setSortBy(e.target.value); try { sessionStorage.setItem('zord_seasons_sort', e.target.value); } catch {} }}
            aria-label={t('seasons.sortAria')}
            className="px-2 py-2 rounded-xl bg-muted/15 border border-border/20 text-[11px] text-foreground outline-none"
          >
            <option value="popularity">{t('seasons.sort.popularity')}</option>
            <option value="score">{t('seasons.sort.score')}</option>
            <option value="members">{t('seasons.sort.members')}</option>
            <option value="title">{t('seasons.sort.title')}</option>
          </select>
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
          <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 xl:grid-cols-7 2xl:grid-cols-8 gap-3">
            {Array.from({ length: 12 }).map((_, i) => (
              <div key={i} className="aspect-[2/3] rounded-xl shimmer" />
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
              {searchQuery ? t('seasons.noSearchResults') : t('seasons.noWorksThisSeason')}
            </p>
            {searchQuery && hasMore && (
              <button
                onClick={loadAllForSearch}
                disabled={searchAllLoading}
                className="mt-1 flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl text-[11px] font-black text-black active:scale-95 disabled:opacity-60"
                style={{ background: 'rgb(var(--neon-rgb))' }}
              >
                {searchAllLoading && <Loader2 size={12} className="animate-spin" />}
                {t('seasons.searchWholeSeason')}
              </button>
            )}
            {!searchQuery && (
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
            <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 xl:grid-cols-7 2xl:grid-cols-8 gap-3">
              {displayed.map((item, i) => (
                <SeasonCard
                  key={`${item.mal_id}-${i}`}
                  item={item}
                  index={i}
                  onClick={() => navigate(`/discover/anime/${item.mal_id}`)}
                />
              ))}
            </div>

            <div ref={loaderRef} className="h-14 flex items-center justify-center mt-3">
              {searchQuery.trim() ? (
                hasMore ? (
                  <button
                    onClick={loadAllForSearch}
                    disabled={searchAllLoading}
                    className="flex items-center justify-center gap-1.5 px-5 py-2 rounded-xl text-[11px] font-black text-black active:scale-95 disabled:opacity-60"
                    style={{ background: 'rgb(var(--neon-rgb))' }}
                  >
                    {searchAllLoading && <Loader2 size={12} className="animate-spin" />}
                    {t('seasons.searchWholeSeason')}
                  </button>
                ) : (
                  <p className="text-[11px] text-muted-foreground/60">{t('seasons.searchedWholeSeason')}</p>
                )
              ) : loadingMore ? (
                <Loader2 size={18} className="text-neon animate-spin" />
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
    </div>
  );
}

function SeasonCard({ item, index, onClick }) {
  const { t, lang } = useLang();
  const image = item.images?.jpg?.large_image_url || item.images?.jpg?.image_url;
  return (
    <PosterCard
      index={index}
      image={image}
      title={getDisplayTitle(item)}
      meta={item.year ? String(item.year) : ''}
      score={item.score}
      topRight={item.type ? <span className="font-bold text-white">{typeLabelAr(item, lang)}</span> : null}
      isNew={!!item.airing}
      newLabel={t('seasons.ongoing')}
      onClick={onClick}
      onPointerDown={() => { if (item.mal_id) prefetchDetail('anime', item.mal_id, item); }}
      onLongPress={() => openQuickActions(item, 'anime')}
      selectItem={item}
      selectSection="anime"
      libraryId={item.mal_id}
      librarySection="anime"
    />
  );
}