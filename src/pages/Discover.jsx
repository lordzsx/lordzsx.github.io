import PageHead from '@/components/PageHead';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { Search, X, ArrowUp } from 'lucide-react';
import { useScrollRestoration } from '../hooks/useScrollRestoration';
import { useCatalog } from '../hooks/useCatalog';
import { useAppearance, gridColsClass } from '../lib/appearance';
import WorkPoster from '../components/media/WorkPoster';
import CatalogList from '../components/media/CatalogList';
import LibraryLegend from '../components/media/LibraryLegend';
import UnifiedFilter, { FilterTrigger, FilterChips } from '../components/UnifiedFilter';
import { CATALOG_SORTS, SEARCH_SORTS, statusOptions, typeOptions, nearSeasons } from '../lib/filterOptions';
import { EMPTY_FILTER, narrows } from '../lib/filterSpec';
import { DISCOVER_KINDS } from '../lib/catalogPlan';
import { ownedTest } from '../lib/ownedWorks';
import { useLibraryVersion } from '../lib/storage';
import { expandSearchTerm } from '../lib/searchAliases';
import { discoverStateFromParams, discoverStateToParams } from '../lib/searchUrl';
import { useLang } from '../lib/i18n';

const TYPES = [
  { value: 'anime', labelKey: 'discover.type.anime' },
  { value: 'manga', labelKey: 'discover.type.manga' },
];
const NO_KINDS = [];
const YEAR = String(new Date().getFullYear());

// Opening Explore from the menu goes back to the last list of this visit.
const LAST = 'zord_discover_last';
const lastSearch = () => { try { return sessionStorage.getItem(LAST) || ''; } catch { return ''; } };
const keepLast = (value) => { try { sessionStorage.setItem(LAST, value); } catch { /* private mode */ } };

export default function Discover() {
  const { t } = useLang();
  useScrollRestoration('discover');
  const location = useLocation();
  const navigate = useNavigate();
  const appearance = useAppearance();
  const libVersion = useLibraryVersion();

  // The address is the state; a bare /discover shows the last list again.
  const own = useMemo(() => {
    const params = new URLSearchParams(location.search);
    params.delete('focus');
    return params.toString();
  }, [location.search]);
  const address = own || lastSearch();
  const { type, q, filter } = useMemo(() => discoverStateFromParams(address), [address]);

  const update = useCallback((patch) => {
    const next = discoverStateToParams({ type, q, filter, ...patch }).toString();
    keepLast(next);
    navigate(`/discover${next ? `?${next}` : ''}`, { replace: true });
  }, [type, q, filter, navigate]);

  useEffect(() => {
    // Films have their own page.
    if (new URLSearchParams(address).get('format') === 'movie') { keepLast(''); navigate('/movies', { replace: true }); return; }
    keepLast(address);
    if (!own && address) navigate(`/discover?${address}`, { replace: true });
  }, [own, address, navigate]);

  const defaultSort = q ? 'relevance' : 'popularity';
  const value = useMemo(() => ({ ...filter, sort: filter.sort || defaultSort }), [filter, defaultSort]);
  const setValue = (next) => update({ filter: { ...next, sort: next.sort === defaultSort ? '' : next.sort } });

  const owned = useMemo(() => ownedTest(type), [type, libVersion]);
  const request = useMemo(() => ({ type, q, filter, kinds: type === 'anime' ? DISCOVER_KINDS : NO_KINDS }), [type, q, filter]);
  const list = useCatalog(request, { skip: filter.hideMine ? owned : null });
  const items = useMemo(() => (filter.hideMine ? list.items.filter((it) => !owned(it)) : list.items), [list.items, filter.hideMine, owned]);

  // Results follow the typing; a short pause avoids a request per letter.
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

  // Search anywhere in the app lands here with the field focused.
  const searchRef = useRef(null);
  const [focusRequested] = useState(() => new URLSearchParams(location.search).get('focus') === 'search');
  useEffect(() => {
    const focus = () => setTimeout(() => {
      searchRef.current?.focus();
      searchRef.current?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    }, 80);
    if (focusRequested) focus();
    window.addEventListener('zord-focus-search', focus);
    return () => window.removeEventListener('zord-focus-search', focus);
  }, [focusRequested]);

  const [showFilters, setShowFilters] = useState(false);
  const [showTop, setShowTop] = useState(false);
  useEffect(() => {
    const on = () => setShowTop(window.scrollY > 900);
    window.addEventListener('scroll', on, { passive: true });
    return () => window.removeEventListener('scroll', on);
  }, []);

  const clearAll = () => { setTyped(''); sent.current = ''; update({ q: '', filter: EMPTY_FILTER }); };
  const aliasHint = q ? expandSearchTerm(q) : '';
  const options = {
    sort: q ? SEARCH_SORTS : CATALOG_SORTS,
    type: typeOptions(type, { movies: false }),
    status: statusOptions(type),
  };
  const presets = type === 'anime' ? [
    { label: t('discover.preset.topRatedAnime'), apply: { sort: 'rating' } },
    { label: t('discover.preset.airingNow'), apply: { status: 'airing' } },
    { label: t('discover.preset.upcomingSoon'), apply: { status: 'upcoming' } },
    { label: t('discover.preset.bingeComplete'), apply: { status: 'complete', length: 'short', sort: 'rating' } },
    { label: t('discover.preset.seasonYear', { year: YEAR }), apply: { year: YEAR } },
    { label: t('discover.preset.isekai'), apply: { genres: [62] } },
    { label: t('discover.preset.romcom'), apply: { genres: [22, 4] } },
  ] : [
    { label: t('discover.preset.topRatedManga'), apply: { sort: 'rating' } },
    { label: t('discover.preset.popularManhwa'), apply: { types: ['manhwa'] } },
    { label: t('discover.preset.popularManhua'), apply: { types: ['manhua'] } },
    { label: t('discover.preset.ongoingManga'), apply: { types: ['manga'], status: 'airing' } },
    { label: t('discover.preset.actionFantasy'), apply: { genres: [1, 10] } },
    { label: t('discover.preset.webtoon'), apply: { genres: [1272] } },
    { label: t('discover.preset.yonkoma'), apply: { genres: [1273] } },
  ];

  return (
    <div className="page-x py-4 lg:py-6">
      {/* Hero header */}
      <PageHead title={t('discover.title')} note={t('discover.subtitle', { kind: type === 'anime' ? t('discover.subtitle.anime') : t('discover.subtitle.manga') })} side={(
          <div className="flex bg-background/60 rounded-2xl p-1 border border-border/40 flex-shrink-0">
            {TYPES.map(ty => (
              <button
                key={ty.value}
                aria-pressed={type === ty.value}
                onClick={() => { if (ty.value !== type) update({ type: ty.value, filter: EMPTY_FILTER }); }}
                className={`px-4 h-8 rounded-xl text-xs font-black transition-all ${
                  type === ty.value ? 'bg-neon text-primary-foreground' : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                {t(ty.labelKey)}
              </button>
            ))}
          </div>
      )}>
        <form onSubmit={(e) => { e.preventDefault(); search(typed); searchRef.current?.blur(); }} className="flex gap-2">
          <div className="flex-1 flex items-center gap-2 bg-background/70 rounded-2xl px-3.5 h-11 border border-border/50 focus-within:border-neon/50 transition-colors">
            <Search size={16} className="text-muted-foreground/60 flex-shrink-0" />
            <input
              ref={searchRef}
              value={typed}
              onChange={e => setTyped(e.target.value)}
              placeholder={type === 'anime' ? t('discover.search.anime') : t('discover.search.manga')}
              className="flex-1 min-w-0 bg-transparent text-sm outline-none text-foreground placeholder:text-muted-foreground/45"
              enterKeyHint="search"
              dir="auto"
            />
            {typed && (
              <button type="button" aria-label={t('discover.clearSearch')} onClick={() => { setTyped(''); search(''); searchRef.current?.focus(); }} className="text-muted-foreground/60 hover:text-foreground">
                <X size={15} />
              </button>
            )}
            <button type="submit" aria-label={t('search.submit') || 'Search'}
              className="grid h-8 w-8 shrink-0 place-items-center rounded-xl border border-neon/25 bg-neon/10 text-neon active:scale-95">
              <Search size={14} />
            </button>
          </div>
        </form>
        {aliasHint && aliasHint.toLowerCase() !== q.toLowerCase() && (
          <p className="mt-1.5 px-1 text-[11px] text-muted-foreground">
            <span className="text-neon font-bold">{t('discover.smartSearch')}</span> <span dir="auto">{aliasHint}</span>
          </p>
        )}
        <LibraryLegend className="mt-2 px-1" />
      </PageHead>

      <div className="mb-3 flex flex-wrap items-center gap-2">
        <FilterTrigger value={value} onOpen={() => setShowFilters(true)} defaultSort={defaultSort} className="w-full sm:w-auto sm:min-w-40" />
        <FilterChips value={value} onChange={setValue} defaultSort={defaultSort} kind={type} options={options} className="" />
      </div>

      {type === 'anime' && !q && (
        <div className="-mx-1 mb-4 flex gap-2 overflow-x-auto px-1 scrollbar-hide" role="group" aria-label={t('filter.group.season')}>
          {nearSeasons().map((s) => {
            const on = filter.season === s.season && filter.year === s.year && !filter.yearTo;
            return (
              <button key={s.key} type="button" aria-pressed={on} data-season={s.key}
                onClick={() => setValue({ ...value, season: on ? '' : s.season, year: on ? '' : s.year, yearTo: '' })}
                className={`flex h-10 flex-shrink-0 items-center gap-1.5 rounded-xl border px-3.5 text-[12.5px] font-bold transition active:scale-[.97] ${on ? 'border-primary bg-primary text-primary-foreground' : 'border-border/50 bg-muted/20 text-foreground/80'}`}>
                <span className={on ? '' : 'text-muted-foreground'}>{t(`filter.season.${s.key}`)}</span>
                <span>{t(`filter.season.${s.season}`)} {s.year}</span>
              </button>
            );
          })}
          <button type="button" onClick={() => navigate('/seasons')} className="h-10 flex-shrink-0 rounded-xl px-3 text-[12.5px] font-bold text-primary">{t('filter.allSeasons')}</button>
        </div>
      )}

      <CatalogList
        id={`discover:${type}`}
        list={list} items={items}
        gridClass={`grid ${gridColsClass(appearance.cardSize)} gap-2.5 lg:gap-3.5`}
        heading={q ? t('discover.resultsFor', { q }) : narrows(filter) ? t('filter.matching') : (type === 'anime' ? t('discover.allAnime') : t('discover.allManga'))}
        onReset={q || narrows(filter) ? clearAll : null}
        renderItem={(item, i) => <WorkPoster key={item.workId || item.mal_id} item={item} index={i % 24} section={type} context="browse" />}
      />

      {/* Back to top */}
      <AnimatePresence>
        {showTop && (
          <motion.button
            initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.8 }}
            onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
            aria-label={t('discover.backToTop')}
            className="fixed left-4 z-30 w-11 h-11 rounded-full bg-neon text-primary-foreground flex items-center justify-center shadow-lg"
            style={{ bottom: 'calc(var(--bottomnav-offset) + 14px)' }}
          >
            <ArrowUp size={18} />
          </motion.button>
        )}
      </AnimatePresence>

      <UnifiedFilter
        open={showFilters} onClose={() => setShowFilters(false)} catalog kind={type}
        value={value} onChange={setValue} defaultSort={defaultSort} options={options} presets={presets}
        facets={['sort', 'type', 'status', 'year', 'season', 'length', 'rating', 'score', 'genres', 'mine']}
      />
    </div>
  );
}
