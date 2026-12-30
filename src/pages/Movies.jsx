import PageHead from '@/components/PageHead';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { ArrowUp, Clapperboard, Search, X } from 'lucide-react';
import { useScrollRestoration } from '@/hooks/useScrollRestoration';
import { useCatalog } from '@/hooks/useCatalog';
import UnifiedFilter, { FilterTrigger, FilterChips } from '@/components/UnifiedFilter';
import CatalogList from '@/components/media/CatalogList';
import MovieCard from '@/components/movies/MovieCard';
import { CATALOG_SORTS, SEARCH_SORTS, statusOptions } from '@/lib/filterOptions';
import { EMPTY_FILTER, narrows } from '@/lib/filterSpec';
import { ownedTest } from '@/lib/ownedWorks';
import { useLibraryVersion } from '@/lib/storage';
import { discoverStateFromParams, discoverStateToParams } from '@/lib/searchUrl';
import { useLang } from '@/lib/i18n';

const QUICK_SORTS = [
  { value: 'popularity', labelKey: 'movies.sort.popular' },
  { value: 'rating', labelKey: 'movies.sort.rating' },
  { value: 'added_desc', labelKey: 'movies.sort.newest' },
];
const KINDS = ['movie'];
const STATUSES = statusOptions('anime', { all: false });
const GRID = 'grid grid-cols-3 gap-2.5 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 xl:grid-cols-7 2xl:grid-cols-8';

/** The anime film catalogue: the same engine and filter as Explore, films only. */
export default function Movies() {
  const { t } = useLang();
  useScrollRestoration('movies');
  const location = useLocation();
  const navigate = useNavigate();
  const libVersion = useLibraryVersion();
  const { q, filter } = useMemo(() => {
    const state = discoverStateFromParams(location.search);
    return { q: state.q, filter: { ...state.filter, types: [], length: '' } };
  }, [location.search]);

  const update = useCallback((patch) => {
    const next = discoverStateToParams({ q, filter, ...patch }).toString();
    navigate(`/movies${next ? `?${next}` : ''}`, { replace: true });
  }, [q, filter, navigate]);

  const defaultSort = q ? 'relevance' : 'popularity';
  const value = useMemo(() => ({ ...filter, sort: filter.sort || defaultSort }), [filter, defaultSort]);
  const setValue = (next) => update({ filter: { ...next, sort: next.sort === defaultSort ? '' : next.sort } });

  const owned = useMemo(() => ownedTest('anime'), [libVersion]);
  const request = useMemo(() => ({ type: 'anime', q, filter, kinds: KINDS }), [q, filter]);
  const list = useCatalog(request, { skip: filter.hideMine ? owned : null });
  const items = useMemo(() => (filter.hideMine ? list.items.filter((it) => !owned(it)) : list.items), [list.items, filter.hideMine, owned]);

  const [typed, setTyped] = useState(q);
  const sent = useRef(q);
  useEffect(() => { if (q !== sent.current) { sent.current = q; setTyped(q); } }, [q]);
  const search = useCallback((text) => {
    const next = text.trim();
    if (next === q) return;
    sent.current = next;
    update({ q: next });
  }, [q, update]);
  useEffect(() => {
    const timer = setTimeout(() => search(typed), 350);
    return () => clearTimeout(timer);
  }, [typed, search]);

  const [showFilters, setShowFilters] = useState(false);
  const [showTop, setShowTop] = useState(false);
  useEffect(() => {
    const onScroll = () => setShowTop(window.scrollY > 700);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const clearAll = () => { setTyped(''); sent.current = ''; update({ q: '', filter: EMPTY_FILTER }); };
  const options = { sort: q ? SEARCH_SORTS : CATALOG_SORTS, status: STATUSES };

  return (
    <div className="page-x py-4 lg:py-6">
      <PageHead title={t('movies.title')} note={t('movies.subtitle')}>
        <form onSubmit={(event) => { event.preventDefault(); search(typed); }} className="flex gap-2">
          <div className="flex h-11 flex-1 items-center gap-2 rounded-2xl border border-border/50 bg-background/70 px-3.5 transition-colors focus-within:border-neon/50">
            <Search size={16} className="flex-shrink-0 text-muted-foreground/60" />
            <input
              value={typed}
              onChange={(event) => setTyped(event.target.value)}
              placeholder={t('movies.searchPlaceholder')}
              aria-label={t('movies.searchPlaceholder')}
              autoComplete="off"
              enterKeyHint="search"
              className="min-w-0 flex-1 bg-transparent text-sm text-foreground outline-none placeholder:text-muted-foreground/45"
              dir="auto"
            />
            {typed && (
              <button type="button" onClick={() => { setTyped(''); search(''); }} aria-label={t('movies.clearSearch')}
                className="text-muted-foreground/60 hover:text-foreground">
                <X size={15} />
              </button>
            )}
          </div>
        </form>

        <div className="mt-3 flex gap-1.5 overflow-x-auto pb-0.5 scrollbar-hide">
          {QUICK_SORTS.map((option) => {
            const active = value.sort === option.value;
            return (
              <button key={option.value} type="button" aria-pressed={active} onClick={() => setValue({ ...value, sort: option.value })}
                className={`h-8 flex-shrink-0 rounded-full border px-3 text-[10px] font-black transition-colors ${
                  active ? 'border-neon/45 bg-neon/15 text-neon' : 'border-white/[0.08] bg-white/[0.035] text-muted-foreground'
                }`}>
                {t(option.labelKey)}
              </button>
            );
          })}
        </div>
      </PageHead>

      <div className="mb-3 flex flex-wrap items-center gap-2">
        <FilterTrigger value={value} onOpen={() => setShowFilters(true)} defaultSort={defaultSort} className="w-full sm:w-auto sm:min-w-40" />
        <FilterChips value={value} onChange={setValue} defaultSort={defaultSort} options={options} className="" />
      </div>

      <CatalogList
        id="movies" list={list} items={items} gridClass={GRID} Icon={Clapperboard}
        heading={q ? t('movies.resultsFor', { q }) : narrows(filter) ? t('filter.matching') : t('movies.allMovies')}
        emptyTitle={t('movies.noResults')} emptyHint={t('movies.tryAnother')} endText={t('movies.end')}
        onReset={q || narrows(filter) ? clearAll : null}
        renderItem={(item, index) => <MovieCard key={item.workId || item.mal_id} item={item} index={index % 24} />}
      />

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
        open={showFilters} onClose={() => setShowFilters(false)} catalog
        value={value} onChange={setValue} defaultSort={defaultSort} options={options}
        facets={['sort', 'status', 'year', 'season', 'rating', 'score', 'genres', 'mine']}
      />
    </div>
  );
}
