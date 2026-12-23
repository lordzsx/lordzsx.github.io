import { searchAllNamesIncludingNonMal } from '../lib/anilistWork';
import { searchKitsuPage } from '../lib/kitsu';
import { ListError } from '@/components/media/ListStates';
import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { Search, Loader2, X, Compass, ArrowUp } from 'lucide-react';
import { filterItems, adultGenreIds, canViewAdult } from '../lib/contentFilter';
import { WHITELIST_VISIBLE_GENRE_IDS } from '../lib/contentRules';
import { matchesFilter } from '../lib/filterMatch';
import { jikanList } from '../lib/jikan';
import { useScrollRestoration } from '../hooks/useScrollRestoration';
import { useAppearance, gridColsClass } from '../lib/appearance';
import WorkPoster from '../components/media/WorkPoster';
import LibraryLegend from '../components/media/LibraryLegend';
import { genreById, genreLabel } from '../lib/genres';
import UnifiedFilter, { FilterTrigger, FilterChips } from '../components/UnifiedFilter';
import { mangaTypeFilters } from '../lib/workKind';
import { expandSearchTerm } from '../lib/searchAliases';
import { refineSearchResults, dedupeSearchItems } from '../lib/searchCatalog';
import { discoverStateFromParams, discoverStateToParams } from '../lib/searchUrl';
import { useLang } from '../lib/i18n';
import AutoRetry from '../components/AutoRetry';
import ErrorDetails from '../components/diagnostics/ErrorDetails';
import { reportError } from '../lib/errorMonitor';

// Static (value, labelKey) pairs -- translated with t() at render time.
const TYPES = [
  { value: 'anime', labelKey: 'discover.type.anime' },
  { value: 'manga', labelKey: 'discover.type.manga' },
];

const SEASONS = [
  { value: '', labelKey: 'filter.genreAll' },
  { value: 'winter', labelKey: 'filter.season.winter' },
  { value: 'spring', labelKey: 'filter.season.spring' },
  { value: 'summer', labelKey: 'filter.season.summer' },
  { value: 'fall', labelKey: 'filter.season.fall' },
];

const ANIME_STATUSES = [
  { value: 'airing', labelKey: 'discover.status.airing' },
  { value: 'complete', labelKey: 'discover.status.complete.anime' },
  { value: 'upcoming', labelKey: 'discover.status.upcoming' },
];

const MANGA_STATUSES = [
  { value: 'publishing', labelKey: 'discover.status.publishing' },
  { value: 'complete', labelKey: 'discover.status.complete.manga' },
  { value: 'hiatus', labelKey: 'discover.status.hiatus' },
  { value: 'upcoming', labelKey: 'discover.status.upcoming' },
];

const ANIME_TYPES = [
  { value: 'tv', labelKey: 'anime.type.tv' },
  { value: 'ova', labelKey: 'anime.type.ova' },
  { value: 'ona', labelKey: 'anime.type.ona' },
  { value: 'special', labelKey: 'anime.type.special' },
];


// Unified My Zord sorting (Part B): exactly six standardized methods.
// Discover default = popularity.
const SORT_OPTIONS = [
  { value: 'added_desc', labelKey: 'discover.sort.newest' },
  { value: 'added_asc',  labelKey: 'discover.sort.oldest' },
  { value: 'az',         label: 'A-Z' },
  { value: 'za',         label: 'Z-A' },
  { value: 'rating',     labelKey: 'discover.sort.rating' },
  { value: 'popularity', labelKey: 'discover.sort.popularity' },
];

// Adult categories (Hentai / Erotica / BL / GL) are always excluded

const isMovieResult = (item) => {
  const values = [item?.type, item?.format, item?.mediaType, item?.kind]
    .filter(Boolean)
    .map((value) => String(value).trim().toLowerCase());
  return values.some((value) => value === 'movie' || value === 'film' || value === 'movies');
};

const currentYear = new Date().getFullYear();

const DISCOVER_STATE_KEY = 'zord_discover_state';
function loadDiscoverState() {
  try { return JSON.parse(sessionStorage.getItem(DISCOVER_STATE_KEY) || 'null') || {}; } catch { return {}; }
}
function saveDiscoverState(s) {
  try { sessionStorage.setItem(DISCOVER_STATE_KEY, JSON.stringify(s)); } catch {}
}

export default function Discover() {
  const { t, lang } = useLang();
  const labelOf = (opt) => (opt?.labelKey ? t(opt.labelKey) : opt?.label);
  const ADULT_GENRE_IDS = adultGenreIds();
  useScrollRestoration('discover');

  const location = useLocation();
  const navigate = useNavigate();
  // URL is the source of truth for shareable search/filter state.
  const urlParams = new URLSearchParams(location.search);
  const urlState = discoverStateFromParams(location.search);
  const urlHas = (key) => urlParams.has(key);
  const urlGenreId = urlParams.get('genreId') ? parseInt(urlParams.get('genreId')) : null;

  const _s = loadDiscoverState();
  const urlType = urlHas('type') ? urlState.type : null;
  const typeChanged = !!(urlType && _s.type && urlType !== _s.type);
  const saved = typeChanged ? {} : _s;
  const [type, setType] = useState(urlType || _s.type || 'anime');
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [hasMore, setHasMore] = useState(true);
  const [totalResults, setTotalResults] = useState(null);
  const [search, setSearch] = useState(urlHas('q') ? urlState.q : (saved.search || ''));
  const [searchInput, setSearchInput] = useState(urlHas('q') ? urlState.q : (saved.search || ''));
  const [showFilters, setShowFilters] = useState(false);
  const [focusRequested] = useState(() => new URLSearchParams(location.search).get('focus') === 'search');
  const searchRef = useRef(null);
  const loaderRef = useRef(null);
  const [moreFailed, setMoreFailed] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [loadErrorDetail, setLoadErrorDetail] = useState('');
  const [retryTick, setRetryTick] = useState(0);
  const lastUrlRef = useRef('');

  // The global search's "view all" navigates to /discover?type=…&q=… while
  // Discover may already be mounted, so pull the query/type from the URL.
  useEffect(() => {
    if (location.search === lastUrlRef.current) return;
    lastUrlRef.current = location.search;
    const next = discoverStateFromParams(location.search);
    if (urlHas('type') && next.type !== type) { setType(next.type); resetFilters(); }
    if (urlHas('q')) { setSearch(next.q); setSearchInput(next.q); }
  }, [location.search, type]);

  // The header search and the Explore page are one surface: opening search
  // lands here with the field focused, and tapping search while already here
  // just focuses the same field (no duplicate overlay).
  useEffect(() => {
    const focus = () => setTimeout(() => {
      searchRef.current?.focus();
      searchRef.current?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    }, 80);
    if (focusRequested) focus();
    window.addEventListener('zord-focus-search', focus);
    return () => window.removeEventListener('zord-focus-search', focus);
  }, [focusRequested]);

  // Filters (URL wins over the in-session copy so a shared link is exact).
  const [filterYear, setFilterYear] = useState(urlHas('year') ? urlState.year : (saved.filterYear || ''));
  const [filterSeason, setFilterSeason] = useState(urlHas('season') ? urlState.season : (saved.filterSeason || ''));
  const [filterStatus, setFilterStatus] = useState(urlHas('status') ? urlState.status : (saved.filterStatus || ''));
  const [filterAnimeType, setFilterAnimeType] = useState(urlHas('format') ? urlState.format : (saved.filterAnimeType || ''));
  const [filterRating, setFilterRating] = useState(urlHas('rating') ? urlState.rating : (saved.filterRating || ''));
  const [filterMinScore, setFilterMinScore] = useState(urlHas('minScore') ? urlState.minScore : (saved.filterMinScore || ''));
  const [filterGenres, setFilterGenres] = useState(() => {
    const base = urlHas('genres') ? urlState.genres : urlGenreId ? [urlGenreId] : (saved.filterGenres || []);
    return canViewAdult() ? base : base.filter(id => !WHITELIST_VISIBLE_GENRE_IDS.includes(id));
  });
  const [blockedGenres, setBlockedGenres] = useState(() => {
    const extra = urlHas('exclude') ? urlState.exclude : (saved.blockedGenres || []);
    const base = [...ADULT_GENRE_IDS, ...extra.filter(id => !ADULT_GENRE_IDS.includes(id))];
    if (!canViewAdult()) return [...new Set([...ADULT_GENRE_IDS, ...base])];
    return base.filter(id => !WHITELIST_VISIBLE_GENRE_IDS.includes(id));
  });
  const [sortBy, setSortBy] = useState(urlHas('sort') ? urlState.sort : (saved.sortBy || 'popularity'));

  // Keep the address bar shareable without adding a history entry per keystroke.
  useEffect(() => {
    const params = discoverStateToParams({
      type, q: search, sort: sortBy, status: filterStatus, format: filterAnimeType,
      year: filterYear, season: filterSeason, rating: filterRating, minScore: filterMinScore,
      genres: filterGenres, exclude: blockedGenres.filter(id => !ADULT_GENRE_IDS.includes(id)),
    });
    const next = params.toString();
    const current = location.search.replace(/^\?/, '');
    if (next !== current) navigate(`/discover${next ? `?${next}` : ''}`, { replace: true });
  }, [type, search, sortBy, filterStatus, filterAnimeType, filterYear, filterSeason, filterRating, filterMinScore, filterGenres, blockedGenres, location.search, navigate]);

  // Films have their own catalogue now. Never show them inside Discover, and
  // send an old ?format=movie link to the Movies page instead of an empty page.
  useEffect(() => {
    if (filterAnimeType !== 'movie') return;
    setFilterAnimeType('');
    navigate('/movies', { replace: true });
  }, [filterAnimeType, navigate]);

  // A saved anime type/status must not leak into manga (and vice versa).
  useEffect(() => {
    const animeTypes = ['tv', 'movie', 'ova', 'ona', 'special'];
    const mangaTypes = ['manga', 'manhwa', 'manhua', 'lightnovel'];
    if (filterAnimeType && ((type === 'manga' && animeTypes.includes(filterAnimeType)) || (type === 'anime' && mangaTypes.includes(filterAnimeType)))) {
      setFilterAnimeType('');
    }
    const validStatuses = type === 'anime' ? ['airing', 'complete', 'upcoming'] : ['publishing', 'complete', 'hiatus', 'upcoming'];
    if (filterStatus && !validStatuses.includes(filterStatus)) setFilterStatus('');
  }, [type, filterAnimeType, filterStatus]);

  // Persist the active filter set across in-app navigation (cleared on full reload)
  useEffect(() => {
    saveDiscoverState({ type, search, filterYear, filterSeason, filterStatus, filterAnimeType, filterRating, filterMinScore, filterGenres, blockedGenres, sortBy });
  }, [type, search, filterYear, filterSeason, filterStatus, filterAnimeType, filterRating, filterMinScore, filterGenres, blockedGenres, sortBy]);

  const hasActiveFilters = filterYear || filterSeason || filterStatus || filterAnimeType || filterRating || filterMinScore || filterGenres.length > 0 || blockedGenres.length !== ADULT_GENRE_IDS.length;
  const aliasHint = search.trim() ? expandSearchTerm(search.trim()) : '';

  // The unified filter works on one value object; these map it onto the page state
  const fv = {
    sort: sortBy, types: filterAnimeType ? [filterAnimeType] : [], status: filterStatus, year: filterYear, season: filterSeason,
    rating: filterRating, minScore: filterMinScore, genres: filterGenres, exclude: blockedGenres.filter(id => !ADULT_GENRE_IDS.includes(id)),
  };
  const setFv = (v) => {
    setSortBy(v.sort || 'popularity'); setFilterAnimeType(v.types[0] || ''); setFilterStatus(v.status); setFilterYear(v.year);
    setFilterSeason(v.season); setFilterRating(v.rating); setFilterMinScore(v.minScore); setFilterGenres(v.genres);
    setBlockedGenres([...ADULT_GENRE_IDS, ...v.exclude]);
  };

  const abortControllerRef = useRef(null);

  // Text search must not depend on one provider's title matching. Jikan and
  // AniList are queried together and merged, so alternative names and the
  // long tail of matches are not silently dropped.
  const fetchSearchPage = useCallback(async (page, signal) => {
    const term = expandSearchTerm(search) || search;
    const path = `/${type}?${new URLSearchParams({ q: term, page, limit: 24 })}`;
    const jikanOpts = { signal, allowFallback: false, timeoutMs: 4000, maxAttempts: 1 };
    const jikanPage = async () => {
      let lastError;
      for (let attempt = 0; attempt < 1; attempt += 1) {
        try {
          return await jikanList(path, jikanOpts);
        } catch (err) {
          lastError = err;
          if (signal?.aborted) throw err;
          // A timeout or Jikan's short 429 must not truncate the search: retry
          // once before letting AniList answer this page alone.
          await new Promise(r => setTimeout(r, 900));
        }
      }
      throw lastError;
    };
    // One slow provider must not freeze the page while the others already
    // have the next batch. Without this, Jikan's occasional multi-second
    // stall made infinite scroll stop after the first couple of pages.
    const timed = (p, ms = 7000) => new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('search provider timeout')), ms);
      p.then(v => { clearTimeout(timer); resolve(v); }, e => { clearTimeout(timer); reject(e); });
    });
    const [jikan, anilist, kitsu] = await Promise.allSettled([
      // Text search must paginate from Jikan itself. Letting the AniList
      // fallback answer page 2 used to end the search after 26 works even
      // though Jikan had thousands of matches.
      timed(jikanPage(), 4500),
      // includeNonMal: surface a work AniList knows but MAL never listed
      // (e.g. "Magic Emperor") instead of silently dropping it from search.
      timed(searchAllNamesIncludingNonMal(term, type, 50, page), 5000),
      timed(searchKitsuPage(term, type, page, 20, signal), 5000),
    ]);
    if (signal?.aborted) throw Object.assign(new Error('Aborted'), { name: 'AbortError' });
    const j = jikan.status === 'fulfilled' ? jikan.value : null;
    const a = anilist.status === 'fulfilled' ? anilist.value : null;
    const k = kitsu.status === 'fulfilled' ? kitsu.value : null;
    if (!j && !a && !k) throw (jikan.reason || anilist.reason || kitsu.reason || new Error('search failed'));
    const total = j?.total ?? k?.total ?? a?.total ?? null;
    const merged = dedupeSearchItems(filterItems([...(j?.items || []), ...(a?.items || []), ...(k?.items || [])]));
    const refined = refineSearchResults(term, merged);
    // refineSearchResults intentionally drops unrelated fuzzy matches. When it
    // narrows the page, the provider's raw total (often dozens of noise hits)
    // no longer describes what the user sees. Stop at the narrowed page when
    // it is short, otherwise keep paginating for more exact matches.
    const narrowed = refined.length !== merged.length;
    const providerHasNext = !!(j?.hasNext || a?.hasNext || k?.hasNext || (total != null && total > page * 24));
    return {
      items: refined,
      hasNext: refined.length === 0 ? false : narrowed ? refined.length >= 20 : providerHasNext,
      total: narrowed ? refined.length : total,
      jikanUnavailable: !j,
    };
  }, [search, type]);

  const buildUrl = useCallback((p) => {
    if (search) {
      // Acronyms / Arabic community names / near-typos search as the real title.
      const term = expandSearchTerm(search) || search;
      const params = new URLSearchParams({ q: term, page: p, limit: 24 });
      return `/${type}?${params}`;
    }
    if (type === 'anime' && filterYear && filterSeason) {
      return `/seasons/${filterYear}/${filterSeason}?page=${p}`;
    }
    // Map the unified sort method to Jikan order_by/sort.
    const SORT_MAP = {
      added_desc: { order_by: 'start_date', sort: 'desc' },
      added_asc:  { order_by: 'start_date', sort: 'asc' },
      az:         { order_by: 'title',      sort: 'asc' },
      za:         { order_by: 'title',      sort: 'desc' },
      rating:     { order_by: 'score',      sort: 'desc' },
      popularity: { order_by: 'popularity', sort: 'desc' },
    };
    const { order_by: orderBy, sort: sortDir } = SORT_MAP[sortBy] || SORT_MAP.popularity;
    const params = new URLSearchParams({ page: p, limit: 25, order_by: orderBy, sort: sortDir });
    if (filterStatus) params.set('status', filterStatus);
    if (filterAnimeType) params.set('type', filterAnimeType);
    if (filterRating) params.set('rating', filterRating);
    if (filterGenres.length > 0) params.set('genres', filterGenres.join(','));
    if (blockedGenres.length > 0) params.set('genres_exclude', blockedGenres.join(','));
    if (filterYear) params.set('start_date', `${filterYear}-01-01`);
    return `/${type}?${params}`;
  }, [type, search, filterYear, filterSeason, filterStatus, filterAnimeType, filterRating, filterGenres, blockedGenres, sortBy]);

  const seenIdsRef = useRef(new Set());

  // minScore is applied client-side (like Library.jsx's libraryMatches) rather
  // than as a query param: results here are merged from Jikan+AniList+Kitsu,
  // and only Jikan supports a min_score param, so a server-side-only filter
  // would apply inconsistently across providers. Every merged item already
  // carries a normalized `score` out of 10 (see anilistWork.js/jikan.js).
  const passesMinScore = useCallback((item) => {
    if (!filterMinScore) return true;
    const s = parseFloat(item.score);
    return Number.isFinite(s) && s >= parseFloat(filterMinScore);
  }, [filterMinScore]);

  // The `/seasons/{year}/{season}` endpoint cannot take a format/status/genre
  // query, so the same unified filter is also applied client-side. This keeps
  // TV / OVA / ONA / special selections honest when a season is active (and
  // makes search + filters compose the same way as the browse feed).
  const unifiedFilter = useMemo(() => ({
    types: filterAnimeType ? [filterAnimeType] : [],
    status: filterStatus,
    year: filterYear,
    season: filterSeason,
    minScore: filterMinScore,
    genres: filterGenres,
    exclude: blockedGenres.filter(id => !adultGenreIds().includes(id)),
  }), [filterAnimeType, filterStatus, filterYear, filterSeason, filterMinScore, filterGenres, blockedGenres]);
  const passesFilters = useCallback((item) => matchesFilter(item, unifiedFilter), [unifiedFilter]);

  // Initial fetch — reset on filter/search change
  useEffect(() => {
    if (abortControllerRef.current) abortControllerRef.current.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;
    seenIdsRef.current = new Set();
    setLoading(true);
    setItems([]);
    setCurrentPage(1);
    setHasMore(true);
    setTotalResults(null);
    setMoreFailed(false);
    setLoadError(false);
    setLoadErrorDetail('');

    (search ? fetchSearchPage(1, controller.signal) : jikanList(buildUrl(1), { signal: controller.signal }))
      .then(({ items, hasNext, total, jikanUnavailable }) => {
        if (controller.signal.aborted) return;
        const newItems = filterItems(items).filter(item => {
          if (isMovieResult(item)) return false;
          if (!passesMinScore(item)) return false;
          if (!passesFilters(item)) return false;
          const key = item.workId ?? item.mal_id ?? item.anilist_id ?? item.kitsu_id ?? item.title;
          if (seenIdsRef.current.has(key)) return false;
          seenIdsRef.current.add(key);
          return true;
        });
        setItems(newItems);
        setHasMore(hasNext);
        setTotalResults(total ?? null);
        setCurrentPage(2);
        // Jikan being down must not freeze the other providers' pagination.
        setMoreFailed(!!jikanUnavailable && hasNext);
        setLoading(false);
      })
      .catch(err => {
        if (err?.name === 'AbortError' || controller.signal.aborted) return;
        setLoadError(true);
        setLoadErrorDetail(String(err?.message || err || ''));
        reportError({ error: err, source: 'Discover', notify: false, severity: 'warning', context: { type, query: String(search).slice(0, 80) } }).catch(() => {});
        setLoading(false);
      });
  }, [buildUrl, fetchSearchPage, retryTick, search, filterMinScore, passesMinScore, passesFilters]);

  // Load more pages for infinite scroll
  const loadMore = useCallback(async (force = false) => {
    if (loadingMore || (!force && (!hasMore || moreFailed))) return false;
    setLoadingMore(true);
    try {
      const signal = abortControllerRef.current?.signal;
      const readPage = () => (search
        ? fetchSearchPage(currentPage, signal)
        : jikanList(buildUrl(currentPage), { signal }));
      let result = await readPage();
      // All three providers can fail the same page at once (Jikan 429 +
      // AniList/Kitsu hiccup). Retry that page instead of silently ending
      // the result list after the first screenful.
      if (!result.items?.length && !force) {
        await new Promise(r => setTimeout(r, 1200));
        if (signal?.aborted) return false;
        result = await readPage();
      }
      const { items, hasNext, total, jikanUnavailable } = result;
      const newItems = filterItems(items).filter(item => {
        if (isMovieResult(item)) return false;
        if (!passesMinScore(item)) return false;
        if (!passesFilters(item)) return false;
        const key = item.workId ?? item.mal_id ?? item.anilist_id ?? item.kitsu_id ?? item.title;
        if (seenIdsRef.current.has(key)) return false;
        seenIdsRef.current.add(key);
        return true;
      });
      if (newItems.length) setItems(prev => [...prev, ...newItems]);
      else if (!items.length) {
        if (!hasNext) { setHasMore(false); setMoreFailed(false); return true; }
        // Keep the same page so the retry button asks for it again.
        setMoreFailed(true);
        return false;
      }
      if (total != null) setTotalResults(prev => (prev == null ? total : Math.max(prev, total)));
      if (jikanUnavailable && hasNext) {
        // Keep currentPage so the retry asks for the same page from Jikan.
        setMoreFailed(true);
        return false;
      }
      setMoreFailed(false);
      setHasMore(hasNext);
      setCurrentPage(p => p + 1);
      return true;
    } catch (err) {
      if (err?.name === 'AbortError') return false;
      // stop auto-retrying in a loop; the retry button takes over
      setLoadErrorDetail(String(err?.message || err || ''));
      setMoreFailed(true);
      return false;
    } finally {
      setLoadingMore(false);
    }
  }, [buildUrl, currentPage, fetchSearchPage, hasMore, loadingMore, moreFailed, search, passesMinScore, passesFilters]);

  // Intersection observer for infinite scroll
  useEffect(() => {
    const el = loaderRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(entries => {
      if (entries[0].isIntersecting) loadMore();
    }, { rootMargin: '600px' });
    observer.observe(el);
    return () => observer.disconnect();
  }, [loadMore]);

  const handleSearch = (e) => { e.preventDefault(); setSearch(searchInput.trim()); };

  // Live search: results update while typing (short pause avoids a request per key)
  useEffect(() => {
    const q = searchInput.trim();
    if (q === search) return;
    const t = setTimeout(() => setSearch(q), 250);
    return () => clearTimeout(t);
  }, [searchInput]);  

  const appearance = useAppearance();
  const gridCls = gridColsClass(appearance.cardSize);
  const [showTop, setShowTop] = useState(false);
  useEffect(() => {
    const on = () => setShowTop(window.scrollY > 900);
    window.addEventListener('scroll', on, { passive: true });
    return () => window.removeEventListener('scroll', on);
  }, []);
  const SORT_LABEL = { popularity: t('discover.sortLabel.popularity'), rating: t('discover.sortLabel.rating'), added_desc: t('discover.sortLabel.added_desc'), added_asc: t('discover.sortLabel.added_asc'), az: t('discover.sortLabel.az'), za: t('discover.sortLabel.za') };
  const filterSummary = [
    sortBy !== 'popularity' ? SORT_LABEL[sortBy] : '',
    filterAnimeType ? labelOf([...ANIME_TYPES, ...mangaTypeFilters(lang)].find(ty => ty.value === filterAnimeType)) : '',
    filterStatus ? labelOf([...ANIME_STATUSES, ...MANGA_STATUSES].find(x => x.value === filterStatus)) : '',
    filterYear ? String(filterYear) : '',
    filterSeason ? labelOf(SEASONS.find(x => x.value === filterSeason)) : '',
    filterMinScore ? `★ ${filterMinScore}+` : '',
    ...filterGenres.map(id => genreLabel(genreById(id), lang)),
  ].filter(Boolean).join(' • ');

  // One-tap smart presets (each sets a complete filter combination)
  const PRESETS = type === 'anime' ? [
    { label: t('discover.preset.topRatedAnime'), apply: { sortBy: 'rating' } },
    { label: t('discover.preset.airingNow'), apply: { filterStatus: 'airing' } },
    { label: t('discover.preset.upcomingSoon'), apply: { filterStatus: 'upcoming', sortBy: 'popularity' } },
    { label: t('discover.preset.bingeComplete'), apply: { filterStatus: 'complete', sortBy: 'rating' } },
    { label: t('discover.preset.seasonYear', { year: currentYear }), apply: { filterYear: String(currentYear) } },
    { label: t('discover.preset.isekai'), apply: { filterGenres: [62] } },
    { label: t('discover.preset.romcom'), apply: { filterGenres: [22, 4] } },
  ] : [
    { label: t('discover.preset.topRatedManga'), apply: { sortBy: 'rating' } },
    { label: t('discover.preset.popularManhwa'), apply: { filterAnimeType: 'manhwa' } },
    { label: t('discover.preset.popularManhua'), apply: { filterAnimeType: 'manhua' } },
    { label: t('discover.preset.ongoingManga'), apply: { filterAnimeType: 'manga', filterStatus: 'publishing' } },
    { label: t('discover.preset.lightNovels'), apply: { filterAnimeType: 'lightnovel' } },
    { label: t('discover.preset.actionFantasy'), apply: { filterGenres: [1, 10] } },
  ];


  // إظهار: إضافة إلى قائمة الإظهار وإزالة من المحجوبة

  // إخفاء: إضافة إلى المحجوبة وإزالة من الإظهار

  const resetFilters = () => {
    setFilterYear(''); setFilterSeason(''); setFilterStatus('');
    setFilterAnimeType(''); setFilterRating(''); setFilterMinScore(''); setFilterGenres([]);
    setBlockedGenres(ADULT_GENRE_IDS); setSortBy('popularity');
  };



  return (
    <div className="page-x py-4 lg:py-6">
      {/* Hero header */}
      <div className="relative overflow-hidden rounded-3xl border border-border/40 mb-4 p-4 lg:p-6"
        style={{ background: 'radial-gradient(120% 140% at 100% 0%, rgb(var(--neon-rgb) / 0.16) 0%, transparent 55%), hsl(var(--card))' }}>
        <div className="flex items-center justify-between gap-3 mb-4">
          <div className="min-w-0">
            <h1 className="text-xl lg:text-2xl font-black text-foreground flex items-center gap-2">
              <Compass size={20} className="text-neon flex-shrink-0" /> {t('discover.title')}
            </h1>
            <p className="text-[11px] text-muted-foreground mt-0.5">{t('discover.subtitle', { kind: type === 'anime' ? t('discover.subtitle.anime') : t('discover.subtitle.manga') })}</p>
          </div>
          <div className="flex bg-background/60 rounded-2xl p-1 border border-border/40 flex-shrink-0">
            {TYPES.map(ty => (
              <button
                key={ty.value}
                onClick={() => { if (ty.value === type) return; setType(ty.value); resetFilters(); }}
                className={`px-4 h-8 rounded-xl text-xs font-black transition-all ${
                  type === ty.value ? 'bg-neon text-primary-foreground' : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                {labelOf(ty)}
              </button>
            ))}
          </div>
        </div>

        {/* Search + filters */}
        <form onSubmit={handleSearch} className="flex gap-2">
          <div className="flex-1 flex items-center gap-2 bg-background/70 rounded-2xl px-3.5 h-11 border border-border/50 focus-within:border-neon/50 transition-colors">
            <Search size={16} className="text-muted-foreground/60 flex-shrink-0" />
            <input
              ref={searchRef}
              value={searchInput}
              onChange={e => setSearchInput(e.target.value)}
              placeholder={type === 'anime' ? t('discover.search.anime') : t('discover.search.manga')}
              className="flex-1 min-w-0 bg-transparent text-sm outline-none text-foreground placeholder:text-muted-foreground/45"
              enterKeyHint="search"
              dir="auto"
            />
            {searchInput && (
              <button type="button" aria-label={t('discover.clearSearch')} onClick={() => { setSearchInput(''); setSearch(''); }} className="text-muted-foreground/60 hover:text-foreground">
                <X size={15} />
              </button>
            )}
            <button type="submit" aria-label={t('search.submit') || 'Search'}
              className="grid h-8 w-8 shrink-0 place-items-center rounded-xl border border-neon/25 bg-neon/10 text-neon active:scale-95">
              <Search size={14} />
            </button>
          </div>
        </form>
        {aliasHint && aliasHint.toLowerCase() !== search.toLowerCase() && (
          <p className="mt-1.5 px-1 text-[11px] text-muted-foreground">
            <span className="text-neon font-bold">{t('discover.smartSearch')}</span> <span dir="auto">{aliasHint}</span>
          </p>
        )}
        <LibraryLegend className="mt-2 px-1" />
      </div>

      <div className="flex mb-3"><FilterTrigger value={fv} onOpen={() => setShowFilters(true)} defaultSort="popularity" summary={filterSummary} className="w-full justify-center h-12 text-sm" /></div>

      <FilterChips value={fv} onChange={setFv} defaultSort="popularity"
        options={{ type: type === 'anime' ? ANIME_TYPES : mangaTypeFilters(lang), status: type === 'anime' ? ANIME_STATUSES : MANGA_STATUSES, sort: SORT_OPTIONS }} />

      {/* Grid */}
      {loading && items.length === 0 ? (
        <div className={`grid ${gridCls} gap-2.5 lg:gap-3.5`}>
          {Array.from({ length: 18 }).map((_, i) => (
            <div key={i}>
              <div className="aspect-[2/3] rounded-2xl bg-muted/25 animate-pulse" />
              <div className="h-2.5 w-4/5 rounded bg-muted/25 animate-pulse mt-2" />
            </div>
          ))}
        </div>
      ) : loadError && items.length === 0 ? (
        <div className="flex flex-col items-center gap-3 py-16 px-2 text-center">
          <ListError message={t('discover.loadFailed')} onRetry={() => setRetryTick(n => n + 1)} />
          <ErrorDetails details={loadErrorDetail || 'discover load failed'} context={{ source: 'Discover', type, query: search }} compact />
        </div>
      ) : items.length === 0 && !loading ? (
        <div className="flex flex-col items-center justify-center py-20 text-center">
          <div className="w-14 h-14 rounded-2xl bg-muted/30 flex items-center justify-center mb-3"><Search size={22} className="text-muted-foreground" /></div>
          <p className="text-sm font-bold text-foreground">{t('discover.noResults')}</p>
          <p className="text-xs text-muted-foreground mt-1">{t('discover.tryAnother')}</p>
          {(hasActiveFilters || search) && (
            <button onClick={() => { resetFilters(); setSearch(''); setSearchInput(''); }} className="mt-4 text-xs font-bold text-neon border border-neon/30 rounded-full px-4 py-1.5">{t('discover.resetSearch')}</button>
          )}
        </div>
      ) : (
        <>
          <div className="flex items-center justify-between mb-2.5">
            <p className="text-xs font-bold text-muted-foreground">
              {search ? t('discover.resultsFor', { q: search }) : (type === 'anime' ? t('discover.allAnime') : t('discover.allManga'))}
            </p>
            <p className="text-[11px] text-muted-foreground/70">
              {t('discover.shownOf', { shown: items.length, total: totalResults != null && totalResults > items.length ? t('discover.ofTotal', { total: totalResults }) : '' })}
            </p>
          </div>
          <div className={`grid ${gridCls} gap-2.5 lg:gap-3.5`}>
            {items.map((item, i) => (
              <WorkPoster key={`${item.mal_id}-${i}`} item={item} index={i % 24} section={type} />
            ))}
          </div>
          {/* Infinite scroll trigger */}
          <div ref={loaderRef} className="h-16 flex items-center justify-center">
            {loadingMore && <Loader2 size={20} className="text-neon animate-spin" />}
            {moreFailed && !loadingMore && (
              <AutoRetry
                compact
                id={`discover:more:${type}:${search || ''}`}
                onRetry={() => loadMore(true)}
                reason={t('autoRetry.reasonNetwork')}
                maxAttempts={3}
              />
            )}
            {!hasMore && !moreFailed && items.length > 0 && (
              <p className="text-xs text-muted-foreground">{t('discover.endOfResults')}</p>
            )}
          </div>
        </>
      )}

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
        open={showFilters} onClose={() => setShowFilters(false)}
        value={fv} onChange={setFv} defaultSort="popularity"
        facets={['sort', 'type', 'status', 'year', ...(type === 'anime' ? ['season', 'rating'] : []), 'score', 'genres']}
        options={{ sort: SORT_OPTIONS, type: type === 'anime' ? ANIME_TYPES : mangaTypeFilters(lang), status: type === 'anime' ? ANIME_STATUSES : MANGA_STATUSES }}
        allowExclude presets={PRESETS.map(p => ({ label: p.label, apply: {
          sort: p.apply.sortBy || 'popularity', status: p.apply.filterStatus || '', types: p.apply.filterAnimeType ? [p.apply.filterAnimeType] : [],
          year: p.apply.filterYear || '', genres: p.apply.filterGenres || [] } }))}
      />
    </div>
  );
}
