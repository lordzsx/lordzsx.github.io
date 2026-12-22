import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowUp, Check, Clock, Flame, Heart, Loader2, Search, SlidersHorizontal, Users, X } from 'lucide-react';
import { anilistCharactersDirectory } from '@/lib/anilist';
import { useScrollRestoration } from '@/hooks/useScrollRestoration';
import { ListError } from '@/components/media/ListStates';
import { useLang } from '@/lib/i18n';

const PAGE_SIZE = 30;
const DEFAULT_SORT = 'FAVOURITES_DESC';

const SORTS = [
  { value: 'FAVOURITES_DESC', labelKey: 'charactersDirectory.sort.popular', Icon: Flame },
  { value: 'ID_DESC', labelKey: 'charactersDirectory.sort.newest', Icon: Clock },
];

const GENDERS = [
  { value: '', labelKey: 'charactersDirectory.gender.all' },
  { value: 'Male', labelKey: 'charactersDirectory.gender.male' },
  { value: 'Female', labelKey: 'charactersDirectory.gender.female' },
  { value: 'Non-binary', labelKey: 'charactersDirectory.gender.nonBinary' },
];

const GENDER_KEYS = {
  Male: 'charactersDirectory.gender.male',
  Female: 'charactersDirectory.gender.female',
  'Non-binary': 'charactersDirectory.gender.nonBinary',
};

const genderLabel = (value, t) => (GENDER_KEYS[value] ? t(GENDER_KEYS[value]) : value);

const compactNumber = (n) => {
  const num = Number(n) || 0;
  if (num < 1000) return String(num);
  if (num < 10000) return `${(num / 1000).toFixed(1)}k`;
  if (num < 1000000) return `${Math.round(num / 1000)}k`;
  return `${(num / 1000000).toFixed(1)}m`;
};

function CharacterCard({ character, index, onOpen }) {
  const { t } = useLang();
  const [broken, setBroken] = useState(false);
  const showImage = character.image && !broken;
  return (
    <button
      type="button"
      onClick={() => onOpen(character)}
      aria-label={character.name}
      className={`group min-w-0 text-start ${index < 18 ? 'zord-card-in' : 'zord-card-fade'}`}
      style={index < 18 ? { animationDelay: `${Math.min(index * 0.025, 0.3)}s` } : undefined}
    >
      <div className="relative aspect-[3/4] overflow-hidden rounded-2xl border border-white/[0.08] bg-muted/25 transition-colors group-hover:border-neon/40">
        {showImage ? (
          <img
            src={character.image}
            alt={character.name}
            loading="lazy"
            decoding="async"
            draggable={false}
            onError={() => setBroken(true)}
            className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.04]"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center bg-gradient-to-b from-neon/10 to-card">
            <span className="text-4xl font-black text-muted-foreground/20">{character.name?.charAt(0)}</span>
          </div>
        )}
        {character.favorites > 0 && (
          <span className="absolute end-1.5 top-1.5 inline-flex items-center gap-1 rounded-md border border-white/10 bg-black/75 px-1.5 py-0.5 text-[9px] font-black leading-none text-rose-300 backdrop-blur-sm">
            <Heart size={8} fill="currentColor" /> {compactNumber(character.favorites)}
          </span>
        )}
        {character.gender && (
          <span className="absolute start-1.5 top-1.5 max-w-[75%] truncate rounded-md border border-white/10 bg-black/65 px-1.5 py-0.5 text-[8.5px] font-bold leading-none text-white/75 backdrop-blur-sm">
            {genderLabel(character.gender, t)}
          </span>
        )}
      </div>
      <div className="px-0.5 pt-1.5">
        <p className="truncate text-[11.5px] font-bold leading-snug text-foreground" dir="auto">{character.name}</p>
        <p className="mt-0.5 truncate text-[10px] text-muted-foreground/75" dir="auto">
          {[character.native, character.gender ? genderLabel(character.gender, t) : ''].filter(Boolean).join(' · ')
            || t('charactersDirectory.character')}
        </p>
      </div>
    </button>
  );
}

function SkeletonGrid() {
  return (
    <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 xl:grid-cols-7 2xl:grid-cols-8">
      {Array.from({ length: 18 }).map((_, i) => (
        <div key={i}>
          <div className="aspect-[3/4] rounded-2xl shimmer" />
          <div className="mt-2 h-2.5 w-4/5 rounded bg-muted/25 shimmer" />
          <div className="mt-1.5 h-2 w-1/2 rounded bg-muted/20 shimmer" />
        </div>
      ))}
    </div>
  );
}

function FilterSheet({ open, onClose, sort, onSort, gender, onGender, onReset, count }) {
  const { t, dir } = useLang();
  useEffect(() => {
    if (!open) return undefined;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (event) => { if (event.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);

  if (typeof document === 'undefined') return null;

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
          className="fixed inset-0 z-[210] flex items-end justify-center" dir={dir}
          role="dialog" aria-modal="true" aria-label={t('charactersDirectory.filterAria')}>
          <button type="button" aria-label={t('charactersDirectory.close')}
            className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={onClose} />
          <motion.div initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }}
            transition={{ type: 'spring', damping: 30, stiffness: 320 }}
            className="relative z-10 flex max-h-[82vh] w-full flex-col overflow-hidden rounded-t-3xl border border-white/10 bg-card shadow-2xl">
            <div className="flex items-center justify-between border-b border-white/[0.06] px-5 py-4">
              <button type="button" onClick={onReset}
                className="text-[11px] font-bold text-muted-foreground">
                {t('charactersDirectory.reset')}
              </button>
              <div className="w-10 h-1 rounded-full bg-border" />
              <button type="button" onClick={onClose}
                className="rounded-xl bg-neon px-4 py-1.5 text-[11px] font-black text-primary-foreground">
                {t('charactersDirectory.apply', { n: count })}
              </button>
            </div>

            <div className="overflow-y-auto p-5 pb-10 space-y-6">
              <section>
                <p className="mb-3 text-sm font-black text-foreground">{t('charactersDirectory.sortLabel')}</p>
                <div className="flex flex-wrap gap-2">
                  {SORTS.map(({ value, labelKey, Icon }) => {
                    const active = sort === value;
                    return (
                      <button key={value} type="button" onClick={() => onSort(value)}
                        className={`flex items-center gap-1.5 rounded-full border px-3 py-2 text-[11px] font-bold transition-colors ${
                          active ? 'border-neon/40 bg-neon/15 text-neon' : 'border-border/30 bg-muted/15 text-muted-foreground'
                        }`}>
                        <Icon size={12} /> {t(labelKey)}
                        {active && <Check size={11} />}
                      </button>
                    );
                  })}
                </div>
              </section>

              <section>
                <p className="mb-3 text-sm font-black text-foreground">{t('charactersDirectory.genderLabel')}</p>
                <div className="flex flex-wrap gap-2">
                  {GENDERS.map(({ value, labelKey }) => {
                    const active = gender === value;
                    return (
                      <button key={value || 'all'} type="button" onClick={() => onGender(value)}
                        className={`rounded-full border px-3 py-2 text-[11px] font-bold transition-colors ${
                          active ? 'border-neon/40 bg-neon/15 text-neon' : 'border-border/30 bg-muted/15 text-muted-foreground'
                        }`}>
                        {t(labelKey)}
                      </button>
                    );
                  })}
                </div>
              </section>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}

/**
 * Global character directory, opened from the hamburger menu. It is a
 * discover-style surface: server-side name search, sort/gender filters,
 * a responsive poster grid and infinite scrolling.
 */
export default function CharactersDirectory() {
  const { t, dir } = useLang();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  useScrollRestoration('characters-directory');

  const q = params.get('q') || '';
  const sortParam = params.get('sort') || DEFAULT_SORT;
  const sort = SORTS.some((entry) => entry.value === sortParam) ? sortParam : DEFAULT_SORT;
  const gender = GENDERS.some((entry) => entry.value === (params.get('gender') || '')) ? (params.get('gender') || '') : '';

  const [searchInput, setSearchInput] = useState(q);
  const [items, setItems] = useState([]);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [hasMore, setHasMore] = useState(true);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState(false);
  const [moreError, setMoreError] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [showTop, setShowTop] = useState(false);
  const requestRef = useRef(0);
  const loadingMoreRef = useRef(false);
  const loaderRef = useRef(null);

  const updateParams = useCallback((patch) => {
    const next = new URLSearchParams(params);
    Object.entries(patch).forEach(([key, value]) => {
      if (value) next.set(key, value);
      else next.delete(key);
    });
    setParams(next, { replace: true });
  }, [params, setParams]);

  // Keep the URL in step with the typed query without a history entry per key.
  useEffect(() => {
    const timer = setTimeout(() => {
      const next = searchInput.trim();
      if (next === q) return;
      const values = new URLSearchParams(params);
      if (next) values.set('q', next);
      else values.delete('q');
      setParams(values, { replace: true });
    }, 350);
    return () => clearTimeout(timer);
  }, [searchInput, q, params, setParams]);

  // A back/forward URL change (or a shared link) updates the field too.
  useEffect(() => { setSearchInput(q); }, [q]);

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
      const result = await anilistCharactersDirectory({
        page: targetPage,
        perPage: PAGE_SIZE,
        search: q,
        sort,
      });
      if (request !== requestRef.current) return;
      if (replace) {
        setItems(result.items || []);
        setPage(1);
      } else {
        setItems((prev) => {
          const seen = new Set(prev.map((entry) => String(entry.alId)));
          return [...prev, ...(result.items || []).filter((entry) => !seen.has(String(entry.alId)))];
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
  }, [q, sort]);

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

  const visible = useMemo(() => (
    gender
      ? items.filter((entry) => String(entry.gender || '').toLowerCase() === gender.toLowerCase())
      : items
  ), [items, gender]);

  const activeFilters = (sort !== DEFAULT_SORT ? 1 : 0) + (gender ? 1 : 0);
  // AniList caps PageInfo.total at 5000; show "5k+" instead of a false exact count.
  const totalLabel = total >= 5000 ? `${compactNumber(total)}+` : compactNumber(total);
  const openCharacter = (character) => {
    navigate(`/character/al-${character.alId}`);
  };
  const clearAll = () => {
    setSearchInput('');
    setParams(new URLSearchParams(), { replace: true });
  };

  return (
    <div className="page-x py-4 lg:py-6" dir={dir}>
      <div className="relative mb-4 overflow-hidden rounded-3xl border border-border/40 p-4 lg:p-6"
        style={{ background: 'radial-gradient(120% 140% at 100% 0%, rgb(var(--neon-rgb) / 0.17) 0%, transparent 55%), hsl(var(--card))' }}>
        <div className="mb-4 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h1 className="flex items-center gap-2 text-xl font-black text-foreground lg:text-2xl">
              <Users size={20} className="flex-shrink-0 text-neon" /> {t('charactersDirectory.title')}
            </h1>
            <p className="mt-0.5 text-[11px] text-muted-foreground">{t('charactersDirectory.subtitle')}</p>
          </div>
          <span className="flex-shrink-0 rounded-full border border-white/10 bg-black/20 px-2.5 py-1 text-[9.5px] font-black text-white/65">
            {t('charactersDirectory.total', { n: total > 0 ? totalLabel : '…' })}
          </span>
        </div>

        <form onSubmit={(event) => {
          event.preventDefault();
          const next = new URLSearchParams(params);
          if (searchInput.trim()) next.set('q', searchInput.trim());
          else next.delete('q');
          setParams(next, { replace: true });
        }} className="flex gap-2">
          <div className="flex h-11 flex-1 items-center gap-2 rounded-2xl border border-border/50 bg-background/70 px-3.5 transition-colors focus-within:border-neon/50">
            <Search size={16} className="flex-shrink-0 text-muted-foreground/60" />
            <input
              value={searchInput}
              onChange={(event) => setSearchInput(event.target.value)}
              placeholder={t('charactersDirectory.searchPlaceholder')}
              aria-label={t('charactersDirectory.searchPlaceholder')}
              autoComplete="off"
              enterKeyHint="search"
              className="min-w-0 flex-1 bg-transparent text-sm text-foreground outline-none placeholder:text-muted-foreground/45"
              dir="auto"
            />
            {searchInput && (
              <button type="button" onClick={() => setSearchInput('')} aria-label={t('charactersDirectory.clearSearch')}
                className="text-muted-foreground/60 hover:text-foreground">
                <X size={15} />
              </button>
            )}
          </div>
        </form>

        <div className="mt-3 flex gap-1.5 overflow-x-auto pb-0.5 scrollbar-hide">
          {SORTS.map(({ value, labelKey, Icon }) => {
            const active = sort === value;
            return (
              <button key={value} type="button" onClick={() => updateParams({ sort: value === DEFAULT_SORT ? '' : value })}
                className={`flex h-8 flex-shrink-0 items-center gap-1.5 rounded-full border px-3 text-[10px] font-black transition-colors ${
                  active ? 'border-neon/45 bg-neon/15 text-neon' : 'border-white/[0.08] bg-white/[0.035] text-muted-foreground'
                }`}>
                <Icon size={11} /> {t(labelKey)}
              </button>
            );
          })}
        </div>
      </div>

      <div className="mb-3 flex items-center gap-2">
        <button type="button" onClick={() => setFiltersOpen(true)} aria-label={t('charactersDirectory.filterAria')}
          className={`flex h-10 flex-1 items-center justify-center gap-2 rounded-xl border text-xs font-bold transition-colors ${
            activeFilters ? 'border-neon/40 bg-neon/10 text-neon' : 'border-border/40 bg-muted/20 text-muted-foreground'
          }`}>
          <SlidersHorizontal size={14} /> {t('charactersDirectory.filter')}
          {activeFilters > 0 && (
            <span className="flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-neon px-1 text-[10px] font-black text-primary-foreground">
              {activeFilters}
            </span>
          )}
        </button>
        {(q || activeFilters > 0) && (
          <button type="button" onClick={clearAll}
            className="h-10 rounded-xl border border-border/40 bg-muted/20 px-3 text-[11px] font-bold text-muted-foreground">
            {t('charactersDirectory.reset')}
          </button>
        )}
      </div>

      {loading && items.length === 0 ? (
        <SkeletonGrid />
      ) : error ? (
        <div className="py-16">
          <ListError message={t('charactersDirectory.loadFailed')} onRetry={() => fetchPage(1, true)} retryId="characters-directory" />
        </div>
      ) : visible.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-20 text-center">
          <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-muted/30">
            <Users size={22} className="text-muted-foreground" />
          </div>
          <p className="text-sm font-bold text-foreground">{t('charactersDirectory.noResults')}</p>
          <p className="mt-1 text-xs text-muted-foreground">{t('charactersDirectory.tryAnother')}</p>
          <button type="button" onClick={clearAll}
            className="mt-4 rounded-full border border-neon/30 px-4 py-1.5 text-xs font-bold text-neon">
            {t('charactersDirectory.reset')}
          </button>
        </div>
      ) : (
        <>
          <div className="mb-2.5 flex items-center justify-between gap-2">
            <p className="truncate text-xs font-bold text-muted-foreground">
              {q ? t('charactersDirectory.resultsFor', { q }) : t('charactersDirectory.allCharacters')}
            </p>
            <p className="flex-shrink-0 text-[11px] text-muted-foreground/70">
              {t('charactersDirectory.shownOf', { shown: visible.length, total: total > 0 ? totalLabel : '…' })}
            </p>
          </div>
          <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 xl:grid-cols-7 2xl:grid-cols-8">
            {visible.map((character, index) => (
              <CharacterCard key={character.alId} character={character} index={index} onOpen={openCharacter} />
            ))}
          </div>
        </>
      )}

      <div ref={loaderRef} className="mt-3 flex min-h-[52px] items-center justify-center">
        {loadingMore && <Loader2 size={19} className="animate-spin text-neon" />}
        {moreError && !loadingMore && (
          <ListError message={t('charactersDirectory.loadFailed')} onRetry={loadMore} retryId="characters-directory:more" />
        )}
        {!hasMore && !loading && !moreError && visible.length > 0 && (
          <p className="text-[11px] text-muted-foreground/70">{t('charactersDirectory.end')}</p>
        )}
      </div>

      <AnimatePresence>
        {showTop && (
          <motion.button initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.8 }}
            type="button" onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
            aria-label={t('charactersDirectory.backToTop')}
            className="fixed start-4 z-30 flex h-11 w-11 items-center justify-center rounded-full bg-neon text-primary-foreground shadow-lg"
            style={{ bottom: 'calc(var(--bottomnav-offset) + 14px)' }}>
            <ArrowUp size={18} />
          </motion.button>
        )}
      </AnimatePresence>

      <FilterSheet
        open={filtersOpen}
        onClose={() => setFiltersOpen(false)}
        sort={sort}
        onSort={(value) => updateParams({ sort: value === DEFAULT_SORT ? '' : value })}
        gender={gender}
        onGender={(value) => updateParams({ gender: value })}
        onReset={() => {
          const next = new URLSearchParams(params);
          next.delete('sort');
          next.delete('gender');
          setParams(next, { replace: true });
        }}
        count={visible.length}
      />
    </div>
  );
}
