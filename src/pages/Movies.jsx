import { useCallback, useEffect, useRef, useState } from 'react';
import { VolumeSkeleton } from '@/components/media/Volume';
import { motion, AnimatePresence } from 'framer-motion';
import { ArrowUp, Clapperboard, Loader2, Search, X } from 'lucide-react';
import { jikanList } from '@/lib/jikan';
import { adultGenreIds, canViewAdult, filterItems } from '@/lib/contentFilter';
import { expandSearchTerm } from '@/lib/searchAliases';
import { useScrollRestoration } from '@/hooks/useScrollRestoration';
import { ListError } from '@/components/media/ListStates';
import UnifiedFilter, { FilterTrigger, FilterChips } from '@/components/UnifiedFilter';
import MovieCard from '@/components/movies/MovieCard';
import { useLang } from '@/lib/i18n';

const PAGE_SIZE = 24;
const DEFAULT_SORT = 'popularity';

const SORTS = [
  { value: 'popularity', labelKey: 'movies.sort.popular' },
  { value: 'rating', labelKey: 'movies.sort.rating' },
  { value: 'newest', labelKey: 'movies.sort.newest' },
];

const STATUS_OPTIONS = [
  { value: 'airing', labelKey: 'discover.status.airing' },
  { value: 'complete', labelKey: 'discover.status.complete.anime' },
  { value: 'upcoming', labelKey: 'discover.status.upcoming' },
];

const RATING_OPTIONS = [
  { value: 'g', labelKey: 'filter.rating.g' },
  { value: 'pg13', label: '13+' },
  { value: 'r17', label: '17+' },
];

function MovieSkeletonGrid() {
  return (
    <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 xl:grid-cols-7 2xl:grid-cols-8">
      {Array.from({ length: 18 }).map((_, i) => (
        <VolumeSkeleton key={i} />
      ))}
    </div>
  );
}

/**
 * Dedicated anime-movie catalogue. It uses the shared Jikan/AniList list
 * layer, but only Movie format, and renders cinema-specific cards instead of
 * the generic series cards.
 */
export default function Movies() {
  const { t } = useLang();
  useScrollRestoration('movies');

  const [items, setItems] = useState([]);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [hasMore, setHasMore] = useState(true);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState(false);
  const [moreError, setMoreError] = useState(false);
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState(DEFAULT_SORT);
  const [filterYear, setFilterYear] = useState('');
  const [filterStatus, setFilterStatus] = useState('');
  const [filterRating, setFilterRating] = useState('');
  const [genres, setGenres] = useState([]);
  const [showFilters, setShowFilters] = useState(false);
  const [showTop, setShowTop] = useState(false);
  const requestRef = useRef(0);
  const loadingMoreRef = useRef(false);
  const loaderRef = useRef(null);

  useEffect(() => {
    const timer = setTimeout(() => setSearch(searchInput.trim()), 350);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const buildPath = useCallback((targetPage) => {
    const params = new URLSearchParams({ page: targetPage, limit: PAGE_SIZE });
    const term = expandSearchTerm(search) || search;
    if (term) params.set('q', term);
    params.set('type', 'movie');
    params.set('order_by', sort === 'rating' ? 'score' : sort === 'newest' ? 'start_date' : 'popularity');
    params.set('sort', 'desc');
    if (filterYear) params.set('start_date', `${filterYear}-01-01`);
    if (filterStatus) params.set('status', filterStatus);
    if (filterRating) params.set('rating', filterRating);
    if (genres.length) params.set('genres', genres.join(','));
    params.set('genres_exclude', adultGenreIds().join(','));
    if (!canViewAdult()) params.set('sfw', 'true');
    return `/anime?${params.toString()}`;
  }, [search, sort, filterYear, filterStatus, filterRating, genres]);

  const fetchPage = useCallback(async (targetPage, replace = false) => {
    const request = ++requestRef.current;
    if (replace) {
      setLoading(true);
      setError(false);
      setMoreError(false);
    } else {
      setLoadingMore(true);
      setMoreError(false);
    }
    try {
      const result = await jikanList(buildPath(targetPage), { timeoutMs: 5500, maxAttempts: 2 });
      if (request !== requestRef.current) return;
      const rows = filterItems(result.items || []).filter((row) => String(row?.type || '').toLowerCase() === 'movie');
      setError(false);
      setMoreError(false);
      if (replace) {
        setItems(rows);
        setPage(1);
      } else {
        setItems((prev) => {
          const seen = new Set(prev.map((row) => String(row.mal_id)));
          return [...prev, ...rows.filter((row) => !seen.has(String(row.mal_id)))];
        });
        setPage(targetPage);
      }
      setTotal(result.total || 0);
      setHasMore(!!result.hasNext);
    } catch {
      if (request !== requestRef.current) return;
      if (replace) {
        setItems([]);
        setHasMore(false);
        setError(true);
      } else {
        setMoreError(true);
      }
    } finally {
      if (request === requestRef.current) {
        setLoading(false);
        setLoadingMore(false);
      }
      if (!replace) loadingMoreRef.current = false;
    }
  }, [buildPath]);

  useEffect(() => {
    requestRef.current += 1;
    setItems([]);
    setPage(1);
    setTotal(0);
    setHasMore(true);
    setError(false);
    setMoreError(false);
    fetchPage(1, true);
    return () => { requestRef.current += 1; };
  }, [fetchPage]);

  // A provider can stall without rejecting (Jikan rate limit + backup). Never
  // leave the catalogue on a skeleton forever: show the retry state instead.
  useEffect(() => {
    if (!loading && !loadingMore) return undefined;
    const timer = setTimeout(() => {
      if (loading) {
        setLoading(false);
        if (items.length === 0) setError(true);
      }
      if (loadingMore) {
        setLoadingMore(false);
        loadingMoreRef.current = false;
        setMoreError(true);
      }
    }, 12000);
    return () => clearTimeout(timer);
  }, [loading, loadingMore, items.length]);

  const loadMore = useCallback(() => {
    if (loadingMoreRef.current || loading || !hasMore) return;
    loadingMoreRef.current = true;
    fetchPage(page + 1, false);
  }, [fetchPage, page, hasMore, loading]);

  useEffect(() => {
    const node = loaderRef.current;
    if (!node || loading || loadingMore || !hasMore) return undefined;
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) loadMore();
    }, { rootMargin: '500px' });
    observer.observe(node);
    return () => observer.disconnect();
  }, [loading, loadingMore, hasMore, loadMore]);

  useEffect(() => {
    const onScroll = () => setShowTop(window.scrollY > 700);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const fv = {
    sort, types: [], status: filterStatus, year: filterYear, season: '', rating: filterRating, minScore: '', genres, exclude: [],
  };
  const setFv = (value) => {
    setSort(value.sort || DEFAULT_SORT);
    setFilterYear(value.year || '');
    setFilterStatus(value.status || '');
    setFilterRating(value.rating || '');
    setGenres(value.genres || []);
  };
  const activeFilters = (sort !== DEFAULT_SORT ? 1 : 0) + (filterYear ? 1 : 0) + (filterStatus ? 1 : 0) + (filterRating ? 1 : 0) + genres.length;
  const hasFilters = !!search || activeFilters > 0;
  const clearAll = () => {
    setSearchInput('');
    setSearch('');
    setSort(DEFAULT_SORT);
    setFilterYear('');
    setFilterStatus('');
    setFilterRating('');
    setGenres([]);
  };
  const totalLabel = total ? total.toLocaleString('en-US') : '…';

  return (
    <div className="page-x py-4 lg:py-6">
      <div className="relative mb-4 overflow-hidden rounded-3xl border border-border/40 p-4 lg:p-6"
        style={{ background: 'radial-gradient(120% 140% at 100% 0%, rgb(var(--neon-rgb) / 0.17) 0%, transparent 55%), hsl(var(--card))' }}>
        <div className="mb-4 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h1 className="flex items-center gap-2 text-xl font-black text-foreground lg:text-2xl">
              <Clapperboard size={21} className="flex-shrink-0 text-neon" /> {t('movies.title')}
            </h1>
            <p className="mt-0.5 text-[11px] text-muted-foreground">{t('movies.subtitle')}</p>
          </div>
          <span className="flex-shrink-0 rounded-full border border-white/10 bg-black/20 px-2.5 py-1 text-[9.5px] font-black text-white/65">
            {t('movies.total', { n: totalLabel })}
          </span>
        </div>

        <form onSubmit={(event) => { event.preventDefault(); setSearch(searchInput.trim()); }} className="flex gap-2">
          <div className="flex h-11 flex-1 items-center gap-2 rounded-2xl border border-border/50 bg-background/70 px-3.5 transition-colors focus-within:border-neon/50">
            <Search size={16} className="flex-shrink-0 text-muted-foreground/60" />
            <input
              value={searchInput}
              onChange={(event) => setSearchInput(event.target.value)}
              placeholder={t('movies.searchPlaceholder')}
              aria-label={t('movies.searchPlaceholder')}
              autoComplete="off"
              enterKeyHint="search"
              className="min-w-0 flex-1 bg-transparent text-sm text-foreground outline-none placeholder:text-muted-foreground/45"
              dir="auto"
            />
            {searchInput && (
              <button type="button" onClick={() => setSearchInput('')} aria-label={t('movies.clearSearch')}
                className="text-muted-foreground/60 hover:text-foreground">
                <X size={15} />
              </button>
            )}
          </div>
        </form>

        <div className="mt-3 flex gap-1.5 overflow-x-auto pb-0.5 scrollbar-hide">
          {SORTS.map((option) => {
            const active = sort === option.value;
            return (
              <button key={option.value} type="button" onClick={() => setSort(option.value)}
                className={`h-8 flex-shrink-0 rounded-full border px-3 text-[10px] font-black transition-colors ${
                  active ? 'border-neon/45 bg-neon/15 text-neon' : 'border-white/[0.08] bg-white/[0.035] text-muted-foreground'
                }`}>
                {t(option.labelKey)}
              </button>
            );
          })}
        </div>
      </div>

      <div className="mb-3 flex items-center gap-2">
        <div className="flex-1">
          <FilterTrigger value={fv} onOpen={() => setShowFilters(true)} defaultSort={DEFAULT_SORT}
            className="w-full justify-center h-10" />
        </div>
        {hasFilters && (
          <button type="button" onClick={clearAll}
            className="h-10 rounded-xl border border-border/40 bg-muted/20 px-3 text-[11px] font-bold text-muted-foreground">
            {t('movies.reset')}
          </button>
        )}
      </div>

      <FilterChips value={fv} onChange={setFv} defaultSort={DEFAULT_SORT} options={{ sort: SORTS, status: STATUS_OPTIONS, rating: RATING_OPTIONS }} />

      {loading && items.length === 0 ? (
        <MovieSkeletonGrid />
      ) : error ? (
        <div className="py-16">
          <ListError message={t('movies.loadFailed')} onRetry={() => fetchPage(1, true)} retryId="movies" />
        </div>
      ) : items.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-20 text-center">
          <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-muted/30">
            <Clapperboard size={22} className="text-muted-foreground" />
          </div>
          <p className="text-sm font-bold text-foreground">{t('movies.noResults')}</p>
          <p className="mt-1 text-xs text-muted-foreground">{t('movies.tryAnother')}</p>
          {hasFilters && (
            <button type="button" onClick={clearAll}
              className="mt-4 rounded-full border border-neon/30 px-4 py-1.5 text-xs font-bold text-neon">
              {t('movies.reset')}
            </button>
          )}
        </div>
      ) : (
        <>
          <div className="mb-2.5 flex items-center justify-between gap-2">
            <p className="truncate text-xs font-bold text-muted-foreground">
              {search ? t('movies.resultsFor', { q: search }) : t('movies.allMovies')}
            </p>
            <p className="flex-shrink-0 text-[11px] text-muted-foreground/70">
              {t('movies.shownOf', { shown: items.length, total: totalLabel })}
            </p>
          </div>
          <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 xl:grid-cols-7 2xl:grid-cols-8">
            {items.map((item, index) => (
              <MovieCard key={item.mal_id} item={item} index={index} />
            ))}
          </div>
        </>
      )}

      <div ref={loaderRef} className="mt-3 flex min-h-[52px] items-center justify-center">
        {loadingMore && <Loader2 size={19} className="animate-spin text-neon" />}
        {moreError && !loadingMore && (
          <ListError message={t('movies.loadFailed')} onRetry={loadMore} retryId="movies:more" />
        )}
        {!hasMore && !loading && !moreError && items.length > 0 && (
          <p className="text-[11px] text-muted-foreground/70">{t('movies.end')}</p>
        )}
      </div>

      <AnimatePresence>
        {showTop && (
          <motion.button initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.8 }}
            type="button" onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
            aria-label={t('movies.backToTop')}
            className="fixed start-4 z-30 flex h-11 w-11 items-center justify-center rounded-full bg-neon text-primary-foreground shadow-lg"
            style={{ bottom: 'calc(var(--bottomnav-offset) + 14px)' }}>
            <ArrowUp size={18} />
          </motion.button>
        )}
      </AnimatePresence>

      <UnifiedFilter
        open={showFilters}
        onClose={() => setShowFilters(false)}
        value={fv}
        onChange={setFv}
        defaultSort={DEFAULT_SORT}
        facets={['sort', 'status', 'year', 'rating', 'genres']}
        options={{ sort: SORTS, status: STATUS_OPTIONS, rating: RATING_OPTIONS }}
        resultCount={items.length}
      />
    </div>
  );
}
