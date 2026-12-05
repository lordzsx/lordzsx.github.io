import { useState, useEffect, useCallback, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { Search, SlidersHorizontal, ChevronDown, Loader2, X, Star, Compass, ArrowUp, Wand2 } from 'lucide-react';
import { filterItems } from '../lib/contentFilter';
import { jikanList } from '../lib/jikan';
import { getDisplayTitle } from '../lib/titleSystem';
import { getBestImage } from '../lib/imageUtils';
import { useLongPress } from '../hooks/useLongPress';
import { openQuickActions } from '../lib/quickActions';
import { prefetchDetail } from '../lib/prefetch';
import { useScrollRestoration } from '../hooks/useScrollRestoration';
import { useAppearance, gridColsClass } from '../lib/appearance';
import WorkPoster from '../components/media/WorkPoster';
import { mangaKind, typeLabelAr, KIND_BADGE, MANGA_TYPE_FILTERS } from '../lib/workKind';

const TYPES = [
  { value: 'anime', label: 'أنمي' },
  { value: 'manga', label: 'مانجا' },
];

const SEASONS = [
  { value: '', label: 'الكل' },
  { value: 'winter', label: 'شتاء' },
  { value: 'spring', label: 'ربيع' },
  { value: 'summer', label: 'صيف' },
  { value: 'fall', label: 'خريف' },
];

const ANIME_STATUSES = [
  { value: 'airing', label: 'مستمرة' },
  { value: 'complete', label: 'مكتمل' },
  { value: 'upcoming', label: 'قريباً' },
];

const MANGA_STATUSES = [
  { value: 'publishing', label: 'مستمرة' },
  { value: 'complete', label: 'مكتملة' },
  { value: 'hiatus', label: 'متوقفة' },
  { value: 'upcoming', label: 'قريباً' },
];

const ANIME_TYPES = [
  { value: 'tv', label: 'مسلسل' },
  { value: 'movie', label: 'فلم' },
  { value: 'ova', label: 'اوفا' },
  { value: 'ona', label: 'اونا' },
  { value: 'special', label: 'خاصة' },
];

const RATINGS = [
  { value: 'g', label: 'للجميع' },
  { value: 'pg13', label: '13+' },
  { value: 'r17', label: '17+' },
];

// Unified My Zord sorting (Part B): exactly six standardized methods.
// Discover default = الشعبية (popularity).
const SORT_OPTIONS = [
  { value: 'added_desc', label: 'الأحدث إضافة' },
  { value: 'added_asc',  label: 'الأقدم إضافة' },
  { value: 'az',         label: 'A-Z' },
  { value: 'za',         label: 'Z-A' },
  { value: 'rating',     label: 'التقييم' },
  { value: 'popularity', label: 'الشعبية' },
];

const GENRES_AR = [
  // Genres (MAL ids)
  { id: 1, name: 'أكشن' }, { id: 2, name: 'مغامرات' }, { id: 4, name: 'كوميديا' },
  { id: 8, name: 'دراما' }, { id: 10, name: 'فانتازيا' }, { id: 14, name: 'رعب' },
  { id: 7, name: 'غموض' }, { id: 22, name: 'رومانسي' }, { id: 24, name: 'خيال علمي' },
  { id: 36, name: 'شريحة من الحياة' }, { id: 30, name: 'رياضي' }, { id: 37, name: 'خارق للطبيعة' },
  { id: 41, name: 'تشويق' }, { id: 46, name: 'حائز على جوائز' }, { id: 47, name: 'طبخ' },
  { id: 5, name: 'تجريبي' }, { id: 9, name: 'إيتشي' },
  // Demographics
  { id: 27, name: 'شونين' }, { id: 42, name: 'سينين' }, { id: 25, name: 'شوجو' },
  { id: 43, name: 'جوسي' }, { id: 15, name: 'أطفال' },
  // Themes
  { id: 62, name: 'إيسيكاي' }, { id: 72, name: 'تناسخ' }, { id: 23, name: 'مدرسي' },
  { id: 17, name: 'فنون قتالية' }, { id: 38, name: 'عسكري' }, { id: 18, name: 'ميكا' },
  { id: 40, name: 'نفسي' }, { id: 13, name: 'تاريخي' }, { id: 6, name: 'أساطير' },
  { id: 21, name: 'ساموراي' }, { id: 29, name: 'فضاء' }, { id: 32, name: 'مصاصو دماء' },
  { id: 31, name: 'قوى خارقة' }, { id: 76, name: 'بقاء' }, { id: 78, name: 'سفر عبر الزمن' },
  { id: 79, name: 'ألعاب فيديو' }, { id: 11, name: 'ألعاب استراتيجية' }, { id: 59, name: 'رهانات عالية' },
  { id: 58, name: 'دموي' }, { id: 39, name: 'تحقيق' }, { id: 68, name: 'جريمة منظمة' },
  { id: 55, name: 'جانحون' }, { id: 19, name: 'موسيقى' }, { id: 60, name: 'آيدول' },
  { id: 20, name: 'محاكاة ساخرة' }, { id: 57, name: 'كوميديا ساخرة' }, { id: 63, name: 'إياشيكي (مريح)' },
  { id: 48, name: 'مكان العمل' }, { id: 50, name: 'شخصيات بالغة' }, { id: 67, name: 'طبي' },
  { id: 3, name: 'سباقات' }, { id: 77, name: 'رياضات جماعية' }, { id: 54, name: 'رياضات قتالية' },
  { id: 66, name: 'فتاة ساحرة' }, { id: 82, name: 'فانتازيا حضرية' }, { id: 83, name: 'الشريرة' },
  { id: 35, name: 'حريم' }, { id: 73, name: 'حريم عكسي' }, { id: 64, name: 'مثلث حب' },
  { id: 53, name: 'رعاية أطفال' }, { id: 71, name: 'حيوانات أليفة' }, { id: 69, name: 'ثقافة الأوتاكو' },
  // Adult (hidden from the filter)
  { id: 12, name: 'Hentai' }, { id: 49, name: 'Erotica' }, { id: 26, name: 'Girls Love' }, { id: 28, name: 'Boys Love' },
];

// تصنيفات محجوبة تلقائياً (Hentai/Erotica/BL/GL فقط — Ecchi وHarem مسموح بهما)
const ADULT_GENRE_IDS = [12, 26, 28, 49];
// Hidden from filter UI entirely (these never appear as options)
const HIDDEN_FROM_FILTER_IDS = new Set([12, 26, 28, 49]);

// One-tap genre shortcuts shown above the grid (MAL ids, same as GENRES_AR)
const QUICK_GENRES = [1, 22, 4, 10, 62, 2, 8, 7, 14, 24, 36, 30, 40, 37];
const QUICK_SORTS = [
  { value: 'popularity', label: 'الأشهر' },
  { value: 'rating',     label: 'الأعلى تقييماً' },
  { value: 'added_desc', label: 'الأحدث' },
  { value: 'az',         label: 'أبجدي' },
];

const currentYear = new Date().getFullYear();
const years = Array.from({ length: currentYear - 1959 }, (_, i) => currentYear - i);

const DISCOVER_STATE_KEY = 'zord_discover_state';
function loadDiscoverState() {
  try { return JSON.parse(sessionStorage.getItem(DISCOVER_STATE_KEY) || 'null') || {}; } catch { return {}; }
}
function saveDiscoverState(s) {
  try { sessionStorage.setItem(DISCOVER_STATE_KEY, JSON.stringify(s)); } catch {}
}

export default function Discover() {
  const navigate = useNavigate();
  useScrollRestoration('discover');

  // قراءة معاملات URL (genreId و type و q)
  const urlParams = new URLSearchParams(window.location.search);
  const urlGenreId = urlParams.get('genreId') ? parseInt(urlParams.get('genreId')) : null;
  const urlType = urlParams.get('type');
  const urlQ = urlParams.get('q') || '';

  const _s = loadDiscoverState();
  const [type, setType] = useState(urlType || _s.type || 'anime');
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [hasMore, setHasMore] = useState(true);
  const [search, setSearch] = useState(urlQ || _s.search || '');
  const [searchInput, setSearchInput] = useState(urlQ || _s.search || '');
  const [showFilters, setShowFilters] = useState(false);
  const loaderRef = useRef(null);
  const [moreFailed, setMoreFailed] = useState(false);

  // Filters (all inside the sheet) — restored from session unless URL overrides
  const [filterYear, setFilterYear] = useState(_s.filterYear || '');
  const [filterSeason, setFilterSeason] = useState(_s.filterSeason || '');
  const [filterStatus, setFilterStatus] = useState(_s.filterStatus || '');
  const [filterAnimeType, setFilterAnimeType] = useState(_s.filterAnimeType || '');
  const [filterRating, setFilterRating] = useState(_s.filterRating || '');
  const [filterGenres, setFilterGenres] = useState(urlGenreId ? [urlGenreId] : (_s.filterGenres || []));
  const [blockedGenres, setBlockedGenres] = useState(urlGenreId ? ADULT_GENRE_IDS.filter(id => id !== urlGenreId) : (_s.blockedGenres || [...ADULT_GENRE_IDS]));
  const [sortBy, setSortBy] = useState(_s.sortBy || 'popularity');

  // Persist the active filter set across in-app navigation (cleared on full reload)
  useEffect(() => {
    saveDiscoverState({ type, search, filterYear, filterSeason, filterStatus, filterAnimeType, filterRating, filterGenres, blockedGenres, sortBy });
  }, [type, search, filterYear, filterSeason, filterStatus, filterAnimeType, filterRating, filterGenres, blockedGenres, sortBy]);

  const hasActiveFilters = filterYear || filterSeason || filterStatus || filterAnimeType || filterRating || filterGenres.length > 0 || blockedGenres.length !== ADULT_GENRE_IDS.length;

  const abortControllerRef = useRef(null);

  const buildUrl = useCallback((p) => {
    if (search) {
      const params = new URLSearchParams({ q: search, page: p, limit: 24 });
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
    const params = new URLSearchParams({ page: p, limit: 24, order_by: orderBy, sort: sortDir });
    if (filterStatus) params.set('status', filterStatus);
    if (filterAnimeType) params.set('type', filterAnimeType);
    if (filterRating) params.set('rating', filterRating);
    if (filterGenres.length > 0) params.set('genres', filterGenres.join(','));
    if (blockedGenres.length > 0) params.set('genres_exclude', blockedGenres.join(','));
    if (filterYear) params.set('start_date', `${filterYear}-01-01`);
    return `/${type}?${params}`;
  }, [type, search, filterYear, filterSeason, filterStatus, filterAnimeType, filterRating, filterGenres, blockedGenres, sortBy]);

  const seenIdsRef = useRef(new Set());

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
    setMoreFailed(false);

    jikanList(buildUrl(1), { signal: controller.signal })
      .then(({ items, hasNext }) => {
        if (controller.signal.aborted) return;
        const newItems = filterItems(items).filter(item => {
          if (seenIdsRef.current.has(item.mal_id)) return false;
          seenIdsRef.current.add(item.mal_id);
          return true;
        });
        setItems(newItems);
        setHasMore(hasNext);
        setCurrentPage(2);
        setLoading(false);
      })
      .catch(err => {
        if (err.name === 'AbortError') return;
        setLoading(false);
      });
  }, [buildUrl]);

  // Load more pages for infinite scroll
  const loadMore = useCallback(async () => {
    if (loadingMore || !hasMore || moreFailed) return;
    setLoadingMore(true);
    try {
      const { items, hasNext } = await jikanList(buildUrl(currentPage), { signal: abortControllerRef.current?.signal });
      const newItems = filterItems(items).filter(item => {
        if (seenIdsRef.current.has(item.mal_id)) return false;
        seenIdsRef.current.add(item.mal_id);
        return true;
      });
      setItems(prev => [...prev, ...newItems]);
      setHasMore(hasNext);
      setCurrentPage(p => p + 1);
    } catch (err) {
      // stop auto-retrying in a loop; the retry button takes over
      if (err?.name !== 'AbortError') setMoreFailed(true);
    } finally {
      setLoadingMore(false);
    }
  }, [buildUrl, currentPage, hasMore, loadingMore, moreFailed]);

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
    const t = setTimeout(() => setSearch(q), 450);
    return () => clearTimeout(t);
  }, [searchInput]); // eslint-disable-line react-hooks/exhaustive-deps

  const appearance = useAppearance();
  const gridCls = gridColsClass(appearance.cardSize);
  const [showTop, setShowTop] = useState(false);
  useEffect(() => {
    const on = () => setShowTop(window.scrollY > 900);
    window.addEventListener('scroll', on, { passive: true });
    return () => window.removeEventListener('scroll', on);
  }, []);
  const SORT_LABEL = { popularity: 'الأشهر', rating: 'الأعلى تقييماً', added_desc: 'الأحدث', added_asc: 'الأقدم', az: 'أ-ي', za: 'ي-أ' };
  const filterSummary = [
    sortBy !== 'popularity' ? SORT_LABEL[sortBy] : '',
    filterAnimeType ? [...ANIME_TYPES, ...MANGA_TYPE_FILTERS].find(t => t.value === filterAnimeType)?.label : '',
    filterStatus ? [...ANIME_STATUSES, ...MANGA_STATUSES].find(x => x.value === filterStatus)?.label : '',
    filterYear ? String(filterYear) : '',
    filterSeason ? SEASONS.find(x => x.value === filterSeason)?.label : '',
    ...filterGenres.map(id => GENRES_AR.find(g => g.id === id)?.name),
  ].filter(Boolean).join(' • ');

  // One-tap smart presets (each sets a complete filter combination)
  const PRESETS = type === 'anime' ? [
    { label: 'الأعلى تقييماً على الإطلاق', apply: { sortBy: 'rating' } },
    { label: 'يُعرض الآن', apply: { filterStatus: 'airing' } },
    { label: 'قادم قريباً', apply: { filterStatus: 'upcoming', sortBy: 'popularity' } },
    { label: 'مكتمل للمشاهدة دفعة واحدة', apply: { filterStatus: 'complete', sortBy: 'rating' } },
    { label: 'أفلام', apply: { filterAnimeType: 'movie', sortBy: 'rating' } },
    { label: `موسم ${currentYear}`, apply: { filterYear: String(currentYear) } },
    { label: 'إيسيكاي', apply: { filterGenres: [62] } },
    { label: 'رومانسي كوميدي', apply: { filterGenres: [22, 4] } },
  ] : [
    { label: 'الأعلى تقييماً', apply: { sortBy: 'rating' } },
    { label: 'مانهوا شائعة', apply: { filterAnimeType: 'manhwa' } },
    { label: 'مانها شائعة', apply: { filterAnimeType: 'manhua' } },
    { label: 'مانجا مستمرة', apply: { filterAnimeType: 'manga', filterStatus: 'publishing' } },
    { label: 'روايات خفيفة', apply: { filterAnimeType: 'lightnovel' } },
    { label: 'أكشن وفانتازيا', apply: { filterGenres: [1, 10] } },
  ];
  const applyPreset = (p) => {
    resetFilters();
    const a = p.apply;
    if (a.sortBy) setSortBy(a.sortBy);
    if (a.filterStatus) setFilterStatus(a.filterStatus);
    if (a.filterAnimeType) setFilterAnimeType(a.filterAnimeType);
    if (a.filterYear) setFilterYear(a.filterYear);
    if (a.filterGenres) { setFilterGenres(a.filterGenres); setBlockedGenres(prev => prev.filter(g => !a.filterGenres.includes(g))); }
    setShowFilters(false);
  };

  const toggleQuickGenre = (id) => {
    setFilterGenres(prev => prev.includes(id) ? prev.filter(g => g !== id) : [...prev, id]);
    setBlockedGenres(prev => prev.filter(g => g !== id));
  };

  // إظهار: إضافة إلى قائمة الإظهار وإزالة من المحجوبة
  const showGenre = (id) => {
    setFilterGenres(prev => prev.includes(id) ? prev.filter(g => g !== id) : [...prev, id]);
    setBlockedGenres(prev => prev.filter(g => g !== id));
  };

  // إخفاء: إضافة إلى المحجوبة وإزالة من الإظهار
  const blockGenre = (id) => {
    setBlockedGenres(prev => prev.includes(id) ? prev.filter(g => g !== id) : [...prev, id]);
    setFilterGenres(prev => prev.filter(g => g !== id));
  };

  const resetFilters = () => {
    setFilterYear(''); setFilterSeason(''); setFilterStatus('');
    setFilterAnimeType(''); setFilterRating(''); setFilterGenres([]);
    setBlockedGenres(ADULT_GENRE_IDS); setSortBy('popularity');
  };

  const activeFilterCount = [filterYear, filterSeason, filterStatus, filterAnimeType, filterRating].filter(Boolean).length + filterGenres.length + (blockedGenres.length !== ADULT_GENRE_IDS.length ? 1 : 0);

  const chip = (active) => `flex-shrink-0 px-3.5 h-8 rounded-full text-xs font-bold border transition-all whitespace-nowrap ${
    active ? 'bg-neon text-primary-foreground border-neon shadow-[0_0_14px_rgb(var(--neon-rgb)/0.35)]' : 'bg-muted/25 text-muted-foreground border-border/40 hover:text-foreground'
  }`;

  return (
    <div className="page-x py-4 lg:py-6">
      {/* Hero header */}
      <div className="relative overflow-hidden rounded-3xl border border-border/40 mb-4 p-4 lg:p-6"
        style={{ background: 'radial-gradient(120% 140% at 100% 0%, rgb(var(--neon-rgb) / 0.16) 0%, transparent 55%), hsl(var(--card))' }}>
        <div className="flex items-center justify-between gap-3 mb-4">
          <div className="min-w-0">
            <h1 className="text-xl lg:text-2xl font-black text-foreground flex items-center gap-2">
              <Compass size={20} className="text-neon flex-shrink-0" /> استكشف
            </h1>
            <p className="text-[11px] text-muted-foreground mt-0.5">ابحث وصفِّ آلاف {type === 'anime' ? 'الأنميات' : 'المانجا والمانهوا والمانها'}</p>
          </div>
          <div className="flex bg-background/60 rounded-2xl p-1 border border-border/40 flex-shrink-0">
            {TYPES.map(t => (
              <button
                key={t.value}
                onClick={() => { if (t.value === type) return; setType(t.value); setSearch(''); setSearchInput(''); resetFilters(); }}
                className={`px-4 h-8 rounded-xl text-xs font-black transition-all ${
                  type === t.value ? 'bg-neon text-primary-foreground' : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        {/* Search + filters */}
        <form onSubmit={handleSearch} className="flex gap-2">
          <div className="flex-1 flex items-center gap-2 bg-background/70 rounded-2xl px-3.5 h-11 border border-border/50 focus-within:border-neon/50 transition-colors">
            <Search size={16} className="text-muted-foreground/60 flex-shrink-0" />
            <input
              value={searchInput}
              onChange={e => setSearchInput(e.target.value)}
              placeholder={type === 'anime' ? 'ابحث عن أنمي بالاسم…' : 'ابحث عن مانجا أو مانهوا…'}
              className="flex-1 min-w-0 bg-transparent text-sm outline-none text-foreground placeholder:text-muted-foreground/45"
              enterKeyHint="search"
              dir="auto"
            />
            {searchInput && (
              <button type="button" aria-label="مسح البحث" onClick={() => { setSearchInput(''); setSearch(''); }} className="text-muted-foreground/60 hover:text-foreground">
                <X size={15} />
              </button>
            )}
          </div>
        </form>
      </div>

      {/* One button → the smart filter */}
      <button
        onClick={() => setShowFilters(true)}
        className="w-full flex items-center gap-3 rounded-2xl border border-border/40 bg-card px-3.5 py-3 mb-3 text-right active:scale-[0.99] transition-transform"
      >
        <span className="w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0" style={{ background: 'rgb(var(--neon-rgb) / 0.14)' }}>
          <Wand2 size={18} className="text-neon" />
        </span>
        <span className="flex-1 min-w-0">
          <span className="block text-sm font-black text-foreground">الفلتر الذكي</span>
          <span className="block text-[11px] text-muted-foreground truncate">{filterSummary || 'الترتيب، النوع، الحالة، التصنيفات، السنة والموسم'}</span>
        </span>
        {activeFilterCount > 0 && (
          <span className="min-w-[22px] h-[22px] px-1.5 rounded-full bg-neon text-primary-foreground text-[11px] flex items-center justify-center font-black">{activeFilterCount}</span>
        )}
        <SlidersHorizontal size={16} className="text-muted-foreground flex-shrink-0" />
      </button>

      {/* Active filter chips */}
      {hasActiveFilters && (
        <div className="flex flex-wrap items-center gap-1.5 mb-3">
          {filterYear && <Chip label={`سنة: ${filterYear}`} onRemove={() => setFilterYear('')} />}
          {filterSeason && <Chip label={SEASONS.find(s => s.value === filterSeason)?.label} onRemove={() => setFilterSeason('')} />}
          {filterStatus && <Chip label={[...ANIME_STATUSES, ...MANGA_STATUSES].find(s => s.value === filterStatus)?.label} onRemove={() => setFilterStatus('')} />}
          {filterAnimeType && <Chip label={[...ANIME_TYPES, ...MANGA_TYPE_FILTERS].find(t => t.value === filterAnimeType)?.label} onRemove={() => setFilterAnimeType('')} />}
          {filterRating && <Chip label={RATINGS.find(r => r.value === filterRating)?.label} onRemove={() => setFilterRating('')} />}
          {filterGenres.map(id => {
            const g = GENRES_AR.find(g => g.id === id);
            return g ? <Chip key={id} label={g.name} onRemove={() => showGenre(id)} /> : null;
          })}
          <button onClick={resetFilters} className="text-[11px] font-bold text-muted-foreground hover:text-foreground px-2">مسح الكل</button>
        </div>
      )}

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
      ) : items.length === 0 && !loading ? (
        <div className="flex flex-col items-center justify-center py-20 text-center">
          <div className="w-14 h-14 rounded-2xl bg-muted/30 flex items-center justify-center mb-3"><Search size={22} className="text-muted-foreground" /></div>
          <p className="text-sm font-bold text-foreground">لا توجد نتائج</p>
          <p className="text-xs text-muted-foreground mt-1">جرّب كلمة أخرى أو خفّف الفلاتر</p>
          {(hasActiveFilters || search) && (
            <button onClick={() => { resetFilters(); setSearch(''); setSearchInput(''); }} className="mt-4 text-xs font-bold text-neon border border-neon/30 rounded-full px-4 py-1.5">إعادة تعيين البحث</button>
          )}
        </div>
      ) : (
        <>
          <div className="flex items-center justify-between mb-2.5">
            <p className="text-xs font-bold text-muted-foreground">
              {search ? <>نتائج «<span className="text-foreground" dir="auto">{search}</span>»</> : (type === 'anime' ? 'كل الأنمي' : 'كل المانجا')}
            </p>
            <p className="text-[11px] text-muted-foreground/70">{items.length} عمل معروض</p>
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
              <button onClick={() => setMoreFailed(false)} className="text-xs font-bold text-neon border border-neon/30 rounded-full px-4 py-1.5">إعادة المحاولة</button>
            )}
            {!hasMore && items.length > 0 && (
              <p className="text-xs text-muted-foreground">وصلت إلى نهاية النتائج</p>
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
            aria-label="العودة للأعلى"
            className="fixed left-4 z-30 w-11 h-11 rounded-full bg-neon text-primary-foreground flex items-center justify-center shadow-lg"
            style={{ bottom: 'calc(var(--bottomnav-offset) + 14px)' }}
          >
            <ArrowUp size={18} />
          </motion.button>
        )}
      </AnimatePresence>

      {/* Filter Bottom Sheet */}
      <AnimatePresence>
        {showFilters && (
          <>
            <motion.div
              initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              className="fixed inset-0 bg-black/60 z-50"
              onClick={() => setShowFilters(false)}
            />
            <motion.div
              initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }}
              transition={{ type: 'spring', damping: 30, stiffness: 300 }}
              drag="y"
              dragConstraints={{ top: 0, bottom: 0 }}
              dragElastic={0.2}
              onDragEnd={(_, info) => { if (info.offset.y > 80) setShowFilters(false); }}
              className="fixed bottom-0 left-0 right-0 z-[60] bg-card border-t border-border/40 rounded-t-3xl h-[92vh] flex flex-col"
            >
              {/* Sheet Header */}
              <div className="flex items-center justify-between px-5 py-4 border-b border-border/20 flex-shrink-0">
                <button onClick={resetFilters} className="text-xs text-muted-foreground hover:text-foreground transition-colors">إعادة تعيين</button>
                <div className="w-10 h-1 rounded-full bg-border" />
                <button
                  onClick={() => setShowFilters(false)}
                  className="text-xs font-bold text-black bg-neon px-4 py-1.5 rounded-xl"
                >
                  تطبيق
                </button>
              </div>

              <div className="overflow-y-auto flex-1">
                <div className="p-5 space-y-6 pb-16">
                  <div>
                    <p className="text-base font-black text-foreground flex items-center gap-2 mb-1"><Wand2 size={17} className="text-neon" /> الفلتر الذكي</p>
                    <p className="text-[11px] text-muted-foreground mb-3">اختر اقتراحاً جاهزاً بضغطة، أو خصّص كل شيء بالأسفل</p>
                    <div className="grid grid-cols-2 gap-2">
                      {PRESETS.map(p => (
                        <button key={p.label} onClick={() => applyPreset(p)}
                          className="rounded-2xl border border-border/40 bg-muted/20 px-3 py-3 text-right text-xs font-black text-foreground hover:border-neon/50 active:scale-[0.98] transition-all">
                          {p.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Sort */}
                  <div>
                    <p className="text-sm font-bold text-foreground mb-3">الترتيب حسب</p>
                    <div className="flex flex-wrap gap-2">
                      {SORT_OPTIONS.map(s => (
                        <button key={s.value} onClick={() => setSortBy(s.value)}
                          className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-all ${sortBy === s.value ? 'bg-neon/15 text-neon border-neon/30' : 'bg-muted/20 text-muted-foreground border-border/30'}`}>
                          {s.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Year */}
                  <div>
                    <p className="text-sm font-bold text-foreground mb-3">السنة</p>
                    <div className="relative inline-block">
                      <select
                        value={filterYear}
                        onChange={e => setFilterYear(e.target.value)}
                        className="appearance-none bg-muted/30 border border-border/40 text-foreground text-sm rounded-xl px-4 pr-9 py-2.5 outline-none cursor-pointer w-40"
                      >
                        <option value="">كل السنوات</option>
                        {years.map(y => <option key={y} value={y}>{y}</option>)}
                      </select>
                      <ChevronDown size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
                    </div>
                  </div>

                  {/* Season */}
                  {type === 'anime' && (
                    <div>
                      <p className="text-sm font-bold text-foreground mb-3">الموسم</p>
                      <div className="flex flex-wrap gap-2">
                        {SEASONS.map(s => (
                          <button key={s.value} onClick={() => setFilterSeason(s.value)}
                            className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-all ${filterSeason === s.value ? 'bg-neon/15 text-neon border-neon/30' : 'bg-muted/20 text-muted-foreground border-border/30'}`}>
                            {s.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Status */}
                  {(
                    <div>
                      <p className="text-sm font-bold text-foreground mb-3">الحالة</p>
                      <div className="flex flex-wrap gap-2">
                        {(type === 'anime' ? ANIME_STATUSES : MANGA_STATUSES).map(s => (
                          <button key={s.value} onClick={() => setFilterStatus(filterStatus === s.value ? '' : s.value)}
                            className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-all ${filterStatus === s.value ? 'bg-neon/15 text-neon border-neon/30' : 'bg-muted/20 text-muted-foreground border-border/30'}`}>
                            {s.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Anime Type */}
                  {type === 'anime' && (
                    <div>
                      <p className="text-sm font-bold text-foreground mb-3">نوع الأنمي</p>
                      <div className="flex flex-wrap gap-2">
                        {ANIME_TYPES.map(t => (
                          <button key={t.value} onClick={() => setFilterAnimeType(filterAnimeType === t.value ? '' : t.value)}
                            className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-all ${filterAnimeType === t.value ? 'bg-neon/15 text-neon border-neon/30' : 'bg-muted/20 text-muted-foreground border-border/30'}`}>
                            {t.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Manga kind: manga / manhwa / manhua … */}
                  {type === 'manga' && (
                    <div>
                      <p className="text-sm font-bold text-foreground mb-3">النوع</p>
                      <div className="flex flex-wrap gap-2">
                        {MANGA_TYPE_FILTERS.map(t => (
                          <button key={t.value} onClick={() => setFilterAnimeType(filterAnimeType === t.value ? '' : t.value)}
                            className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-all ${filterAnimeType === t.value ? 'bg-neon/15 text-neon border-neon/30' : 'bg-muted/20 text-muted-foreground border-border/30'}`}>
                            {t.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Rating/Age */}
                  {type === 'anime' && (
                    <div>
                      <p className="text-sm font-bold text-foreground mb-3">العمر</p>
                      <div className="flex flex-wrap gap-2">
                        {RATINGS.map(r => (
                          <button key={r.value} onClick={() => setFilterRating(filterRating === r.value ? '' : r.value)}
                            className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-all ${filterRating === r.value ? 'bg-neon/15 text-neon border-neon/30' : 'bg-muted/20 text-muted-foreground border-border/30'}`}>
                            {r.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Genres */}
                  <div>
                    <div className="flex items-center justify-between mb-3">
                      <p className="text-sm font-bold text-foreground">النوع</p>
                      <div className="flex items-center gap-1 text-[10px] text-muted-foreground">
                        <span className="w-2 h-2 rounded-full bg-neon inline-block"></span> إظهار فقط
                        <span className="w-2 h-2 rounded-full bg-destructive inline-block mr-2"></span> إخفاء
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {GENRES_AR.filter(g => !HIDDEN_FROM_FILTER_IDS.has(g.id)).map(g => {
                        const isShown = filterGenres.includes(g.id);
                        const isBlocked = blockedGenres.includes(g.id);
                        return (
                          <div key={g.id} className={`flex items-center rounded-full border overflow-hidden transition-all ${
                            isShown ? 'border-neon/40' : isBlocked ? 'border-destructive/40' : 'border-border/30'
                          }`}>
                            <button
                              onClick={() => showGenre(g.id)}
                              className={`px-2.5 py-1.5 text-xs font-medium transition-all ${isShown ? 'bg-neon/20 text-neon' : 'bg-muted/10 text-muted-foreground hover:text-neon'}`}
                              title="إظهار فقط"
                            >
                              {g.name}
                            </button>
                            <button
                              onClick={() => blockGenre(g.id)}
                              className={`px-2 py-1.5 text-xs border-r border-border/30 transition-all ${isBlocked ? 'bg-destructive/20 text-destructive' : 'bg-muted/10 text-muted-foreground hover:text-destructive'}`}
                              title="إخفاء"
                            >
                              ✕
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
}

function Chip({ label, onRemove }) {
  return (
    <span className="flex items-center gap-1 px-2.5 py-1 rounded-full bg-neon/10 text-neon text-[11px] font-medium border border-neon/20">
      {label}
      <button onClick={onRemove} className="text-neon/60 hover:text-neon text-xs leading-none">✕</button>
    </span>
  );
}
