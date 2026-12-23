import { useState, useEffect, useRef, useMemo } from 'react';
import { normalizeTitle } from '../lib/franchise';
import { useNavigate } from 'react-router-dom';
import { Tv, BookOpen, Search, X, Loader2 } from 'lucide-react';
import { getSection, getBlockedSection, getBlockedFavorites, deleteBlockedSection, deleteBlockedFavorites, toggleFavorite, deleteItem, updateItemsBatch, setNotifEnabled, useLibraryVersion } from '../lib/storage';
import SelectableItemCard from '../components/SelectableItemCard';
import FranchiseFolder from '../components/FranchiseFolder';
import BulkActionBar from '../components/BulkActionBar';
import UnifiedFilter, { FilterTrigger, FilterChips, EMPTY_FILTER } from '../components/UnifiedFilter';
import { libraryMatches } from '../lib/libraryFilter';
import { presentGenreIds } from '../lib/genres';
import { getFavorites } from '../lib/storage';
import { getWorkNotifState, isComingSoon } from '../lib/workState';
import { motion } from 'framer-motion';
import { titleMatches, getDisplayTitle } from '../lib/titleSystem';
import { useScrollRestoration } from '../hooks/useScrollRestoration';
import { loadPageState, savePageState } from '../lib/pageState';
import { useLang } from '@/lib/i18n';
import { detailPathFor } from '../lib/workId';
import { isMovieItem } from '../lib/movieMeta';
import { toast } from '@/components/ui/use-toast';

const ANIME_STATUSES = ['الكل', 'يشاهد حالياً', 'مكتمل', 'مشاهدة لاحقاً', 'معلّق', 'متروك', 'قريباً', 'المفضلة', 'الإشعارات'];
const MANGA_STATUSES = ['الكل', 'يقرأ حالياً', 'مكتمل', 'قراءة لاحقاً', 'معلّق', 'متروك', 'قريباً', 'المفضلة', 'الإشعارات'];

const WATCHING = ['يشاهد حالياً', 'يقرأ حالياً'];
const PLAN = ['مشاهدة لاحقاً', 'قراءة لاحقاً'];
const LIB_PAGE_SIZE = 60;

// Status tab/value is the internal matching key (never translate); this only
// maps it to a display label.
function statusTabLabel(label, t) {
  const map = {
    'الكل': t('library.status.all'),
    'يشاهد حالياً': t('library.status.watching'),
    'يقرأ حالياً': t('library.status.reading'),
    'مكتمل': t('library.status.completed'),
    'مشاهدة لاحقاً': t('library.status.planToWatch'),
    'قراءة لاحقاً': t('library.status.planToRead'),
    'يشاهد/يقرأ': t('library.status.watchingReading'),
    'لاحقاً': t('library.status.planned'),
    'معلّق': t('library.status.onHold'),
    'متروك': t('library.status.dropped'),
    'قريباً': t('library.status.comingSoon'),
    'المفضلة': t('library.status.favorites'),
    'الإشعارات': t('library.status.notifications'),
  };
  return map[label] || label;
}

// One matcher drives both the per-tab counts and the grid, for every view.
function statusMatch(label, item, favoriteKeys) {
  if (label === 'الكل') return true;
  if (label === 'المفضلة') return favoriteKeys.has(`${item.section}:${item.malId}`);
  if (label === 'الإشعارات') return getWorkNotifState(item).eligible;
  if (label === 'قريباً') return isComingSoon(item);
  if (label === 'يشاهد/يقرأ') return WATCHING.includes(item.status);
  if (label === 'لاحقاً') return PLAN.includes(item.status) && !isComingSoon(item);
  // Upcoming works live in «قريباً» only; once airing starts they return to their plan tab.
  if (PLAN.includes(label)) return item.status === label && !isComingSoon(item);
  return item.status === label;
}

// Bulk status picked in "All" uses anime labels; map to the manga equivalent.
function mapStatusForSection(status, sec) {
  if (sec === 'manga') {
    if (status === 'يشاهد حالياً') return 'يقرأ حالياً';
    if (status === 'مشاهدة لاحقاً') return 'قراءة لاحقاً';
  }
  return status;
}

// Unified My Zord sorting — six standardized methods, no "آخر تحديث".
const SORTS = [
  { key: 'type', labelKey: 'library.sort.type' },
  { key: 'recent', labelKey: 'library.sort.recent' },
  { key: 'oldest', labelKey: 'library.sort.oldest' },
  { key: 'az', labelKey: null, label: 'A-Z' },
  { key: 'za', labelKey: null, label: 'Z-A' },
  { key: 'rating', labelKey: 'library.sort.rating' },
  { key: 'popularity', labelKey: 'library.sort.popularity' },
];

// Automatic type grouping: works are ordered by how they are shown (TV, movie,
// OVA, ONA, specials, manga, novels) so each block stays together.
const TYPE_RANK = {
  'تلفاز': 1, 'TV': 1, 'مسلسل': 1, 'TV Short': 1,
  'فلم': 2, 'فيلم': 2, 'Movie': 2,
  'أوفا': 3, 'OVA': 3,
  'أونا': 4, 'ONA': 4,
  'خاصة': 5, 'Special': 5, 'TV Special': 5,
  'مانجا': 6, 'Manga': 6, 'مانهوا': 6, 'Manhwa': 6, 'مانهوا (مانجا)': 6, 'مانها': 6, 'Manhua': 6,
  'مانجا (رواية)': 7, 'رواية': 7, 'Novel': 7, 'Light Novel': 7,
};
const typeRank = (t) => TYPE_RANK[(t || '').trim()] ?? 50;


// Group parts of one franchise. Works added through the "whole series" popup
// share a franchiseId, so the anime, its movies and the manga sit in ONE card;
// older items fall back to the title-based key (per section).
function groupByFranchise(items) {
  const groups = {};
  items.forEach(item => {
    const key = item.franchiseId ? `fr|${item.franchiseId}` : `${item.section || 'anime'}|${normalizeTitle(item.title)}`;
    if (!groups[key]) groups[key] = [];
    groups[key].push(item);
  });
  return Object.values(groups).map((group) => group.sort((a, b) => (
    (a.timelineIndex || 9999) - (b.timelineIndex || 9999)
    || (a.releaseDate || '').localeCompare(b.releaseDate || '')
    || String(a.title || '').localeCompare(String(b.title || ''))
  )));
}

// Smart search: local first; Jikan API only in a single-section view.
function useSmartSearch(section, searchQuery) {
  const [apiResults, setApiResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const timerRef = useRef(null);

  useEffect(() => {
    let cancelled = false;
    if (!searchQuery || searchQuery.trim().length < 2) {
      setApiResults([]);
      setSearching(false);
      return;
    }

    const localItems = section === 'all' ? [...getSection('anime'), ...getSection('manga')] : getSection(section);
    const localMatch = localItems.filter(item => titleMatches(searchQuery, item));
    if (localMatch.length > 0 || section === 'all') {
      setApiResults([]);
      setSearching(false);
      return;
    }

    clearTimeout(timerRef.current);
    setSearching(true);
    setApiResults([]);
    timerRef.current = setTimeout(async () => {
      try {
        const res = await fetch(`https://api.jikan.moe/v4/${section}?q=${encodeURIComponent(searchQuery)}&limit=12`);
        const json = await res.json();
        const libraryMalIds = new Set(localItems.map(i => String(i.malId)));
        const matched = (json.data || []).filter(item => libraryMalIds.has(String(item.mal_id)));
        if (!cancelled) setApiResults(matched.map(item => item.mal_id));
      } catch {
        if (!cancelled) setApiResults([]);
      } finally {
        if (!cancelled) setSearching(false);
      }
    }, 500);

    return () => { cancelled = true; clearTimeout(timerRef.current); };
  }, [searchQuery, section]);

  return { apiResults, searching };
}

export default function Library() {
  const libVersion = useLibraryVersion(); // re-render when cloud sync refreshes the cache
  const navigate = useNavigate();
  const { t, dir, lang } = useLang();
  useScrollRestoration('library');
  const [savedLib] = useState(() => loadPageState('library') || {});
  const [section, setSection] = useState(['anime', 'manga'].includes(savedLib.section) ? savedLib.section : 'anime');
  const [activeStatus, setActiveStatus] = useState(typeof savedLib.activeStatus === 'string' ? savedLib.activeStatus : 'الكل');
  const [search, setSearch] = useState(typeof savedLib.search === 'string' ? savedLib.search : '');
  const [, setRefresh] = useState(0);
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState([]);
  const [sortBy, setSortBy] = useState(() => {
    const s = localStorage.getItem('zord_lib_sort');
    return (s && ['type', 'recent', 'oldest', 'az', 'za', 'rating', 'popularity'].includes(s)) ? s : 'type';
  });
  const [typeFilter, setTypeFilter] = useState(Array.isArray(savedLib.typeFilter) ? savedLib.typeFilter : []);
  const [genreFilter, setGenreFilter] = useState(Array.isArray(savedLib.genreFilter) ? savedLib.genreFilter.filter(Number.isInteger) : []);
  const [excludeFilter, setExcludeFilter] = useState([]);
  const [minScore, setMinScore] = useState('');
  const [yearFilter, setYearFilter] = useState('');
  const [seasonFilter, setSeasonFilter] = useState('');
  const [advOpen, setAdvOpen] = useState(false);
  const [visibleCount, setVisibleCount] = useState(LIB_PAGE_SIZE);
  const loadMoreRef = useRef(null);

  useEffect(() => { localStorage.setItem('zord_lib_sort', sortBy); }, [sortBy]);
  useEffect(() => { savePageState('library', { section, activeStatus, search, typeFilter, genreFilter }); }, [section, activeStatus, search, typeFilter, genreFilter]);

  // Every new view starts from the first batch, so a filter never mounts
  // thousands of cards at once.
  useEffect(() => {
    setVisibleCount(LIB_PAGE_SIZE);
  }, [section, activeStatus, search, typeFilter, genreFilter, excludeFilter, minScore, yearFilter, seasonFilter, sortBy]);

  // Smart sticky header + floating selection FAB
  const lastScrollY = useRef(0);
  const [headerVisible, setHeaderVisible] = useState(true);

  useEffect(() => {
    const onScroll = () => {
      const y = window.scrollY;
      if (y < 80) setHeaderVisible(true);
      else if (y > lastScrollY.current + 5) setHeaderVisible(false);
      else if (y < lastScrollY.current - 5) setHeaderVisible(true);
      lastScrollY.current = y;
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const { apiResults, searching } = useSmartSearch(section, search);

  const statuses = section === 'anime' ? ANIME_STATUSES : MANGA_STATUSES;
  // Guard: a status tab saved from another view never blanks the current one.
  const activeTab = statuses.includes(activeStatus) ? activeStatus : 'الكل';

  // Every item carries its real section so nothing merges anime with manga.
  const animeItems = useMemo(
    () => getSection('anime').map(i => ({ ...i, section: 'anime' })),
    [libVersion],
  );
  const mangaItems = useMemo(
    () => getSection('manga').map(i => ({ ...i, section: 'manga' })),
    [libVersion],
  );
  const favorites = useMemo(() => getFavorites(), [libVersion]);
  const blockedRows = useMemo(
    () => [...getBlockedSection('anime'), ...getBlockedSection('manga'), ...getBlockedFavorites()],
    [libVersion],
  );
  const favoriteKeys = useMemo(
    () => new Set(favorites.map(f => `${f.type}:${String(f.originalId || '').replace(/^mal_/, '')}`)),
    [favorites],
  );
  // A favourite is a standalone relationship, not a library status. Build a
  // minimal card for every favourite that has no library row so the Favorites
  // tab can show it (and its count) immediately after favouriting.
  const favoriteOnly = useMemo(() => {
    const libraryKeys = new Set([...animeItems, ...mangaItems].map(i => `${i.section}:${String(i.malId)}`));
    const build = (type) => favorites
      .filter(f => f.type === type)
      .map(f => {
        const malId = String(f.originalId || f.malId || f.mal_id || '').replace(/^mal_/, '');
        return malId && !libraryKeys.has(`${type}:${malId}`) ? {
          id: f.id || `fav_${type}_${malId}`,
          malId,
          title: f.title || '',
          imageUrl: f.imageUrl || '',
          score: f.score || null,
          genre: f.genre || '',
          type: f.type === 'manga' ? 'مانجا' : 'تلفاز',
          status: '',
          section: type,
          favoriteOnly: true,
        } : null;
      })
      .filter(Boolean);
    return { anime: build('anime'), manga: build('manga') };
  }, [favorites, animeItems, mangaItems]);

  const baseItems = section === 'anime' ? animeItems : mangaItems;
  // The Favorites tab must show favourites that were never added to the
  // library. Other tabs keep the library-only list (and its semantics).
  const allItems = activeTab === 'المفضلة'
    ? [...baseItems, ...favoriteOnly[section]]
    : baseItems;

  // Only the genres/tags that exist in the current section (anime and manga are separate)
  const libGenres = useMemo(() => presentGenreIds(allItems), [allItems]);

  const statusCounts = useMemo(() => {
    const counts = {};
    const statusesForSection = section === 'anime' ? ANIME_STATUSES : MANGA_STATUSES;
    statusesForSection.forEach(label => { counts[label] = 0; });
    // One pass over the library instead of one filter per tab. This keeps the
    // 5,000-item case responsive (the old favorites.some() was O(n × tabs × favs)).
    for (const item of (section === 'anime' ? animeItems : mangaItems)) {
      for (const label of statusesForSection) {
        if (statusMatch(label, item, favoriteKeys)) counts[label] += 1;
      }
    }
    // Favourites are independent of library membership: count every visible
    // favourite for this section, including ones with no library row.
    counts['المفضلة'] = favorites.filter(f => f.type === section).length;
    return counts;
  }, [animeItems, mangaItems, favoriteKeys, favorites, section]);

  const availableTypes = useMemo(
    () => Array.from(new Set(allItems.map(i => i.type).filter(Boolean))),
    [allItems],
  );

  const firstSectionChange = useRef(true);
  useEffect(() => {
    if (firstSectionChange.current) { firstSectionChange.current = false; return; }
    setActiveStatus('الكل'); setSelectedIds([]); setSelectionMode(false); setTypeFilter([]); setGenreFilter([]); setExcludeFilter([]); setMinScore(''); setYearFilter(''); setSeasonFilter('');
  }, [section]);

  const filtered = useMemo(() => allItems.filter(item => {
    const matchStatus = statusMatch(activeTab, item, favoriteKeys);
    const matchSearch = !search || titleMatches(search, item) || (apiResults.length > 0 && apiResults.includes(Number(item.malId)));
    const matchType = typeFilter.length === 0 || typeFilter.includes(item.type);
    const matchExtra = libraryMatches(item, { genres: genreFilter, exclude: excludeFilter, minScore, year: yearFilter, season: seasonFilter });
    return matchStatus && matchSearch && matchType && matchExtra;
  }), [allItems, activeTab, favoriteKeys, search, apiResults, typeFilter, genreFilter, excludeFilter, minScore, yearFilter, seasonFilter]);

  const sortedFiltered = useMemo(() => {
    const a = [...filtered];
    const addedAt = (it) => { const t = new Date(it.createdAt || it.id || 0).getTime(); return isNaN(t) ? 0 : t; };
    const name = (it) => getDisplayTitle(it) || it.title || '';
    const pop = (it) => it.members || it.popularity || 0;
    switch (sortBy) {
      case 'type':       a.sort((x, y) => typeRank(x.type) - typeRank(y.type) || name(x).localeCompare(name(y), 'en')); break;
      case 'oldest':     a.sort((x, y) => addedAt(x) - addedAt(y)); break;
      case 'az':         a.sort((x, y) => name(x).localeCompare(name(y), 'en')); break;
      case 'za':         a.sort((x, y) => name(y).localeCompare(name(x), 'en')); break;
      case 'rating':     a.sort((x, y) => (y.score || 0) - (x.score || 0) || pop(y) - pop(x) || name(x).localeCompare(name(y), 'en')); break;
      case 'popularity': a.sort((x, y) => pop(y) - pop(x) || (y.score || 0) - (x.score || 0) || name(x).localeCompare(name(y), 'en')); break;
      default:           a.sort((x, y) => addedAt(y) - addedAt(x));
    }
    return a;
  }, [filtered, sortBy]);
  const grouped = useMemo(() => groupByFranchise(sortedFiltered), [sortedFiltered]);
  const visibleGroups = grouped.slice(0, visibleCount);

  // Load the next batch just before the user reaches the end of the grid.
  useEffect(() => {
    const el = loadMoreRef.current;
    if (!el || visibleCount >= grouped.length) return;
    const observer = new IntersectionObserver((entries) => {
      if (entries[0].isIntersecting) {
        setVisibleCount(count => Math.min(count + LIB_PAGE_SIZE, grouped.length));
      }
    }, { rootMargin: '600px' });
    observer.observe(el);
    return () => observer.disconnect();
  }, [visibleCount, grouped.length]);

  const lf = { ...EMPTY_FILTER, sort: sortBy, types: typeFilter, genres: genreFilter, exclude: excludeFilter, minScore, year: yearFilter, season: seasonFilter };
  const setLf = (v) => { setSortBy(v.sort || 'type'); setTypeFilter(v.types); setGenreFilter(v.genres); setExcludeFilter(v.exclude); setMinScore(v.minScore); setYearFilter(v.year); setSeasonFilter(v.season || ''); };

  const handleSelect = (id) => {
    setSelectedIds(prev => prev.includes(id) ? prev.filter(i => i !== id) : [...prev, id]);
  };

  const handleBulkApply = (status) => {
    const byId = new Map(allItems.map(i => [i.id, i.section]));
    // One save + one re-render per section, not one per selected item.
    const perSection = new Map();
    selectedIds.forEach(id => {
      const sec = byId.get(id) || (section === 'all' ? 'anime' : section);
      if (!perSection.has(sec)) perSection.set(sec, new Map());
      perSection.get(sec).set(id, { status: mapStatusForSection(status, sec) });
    });
    perSection.forEach((updates, sec) => updateItemsBatch(sec, updates));
    setSelectedIds([]);
    setSelectionMode(false);
    setRefresh(r => r + 1);
  };

  const handleBulkFavorite = () => {
    const byId = new Map(allItems.map(i => [i.id, i]));
    const favs = getFavorites();
    selectedIds.forEach(id => {
      const it = byId.get(id); if (!it) return;
      const favId = `mal_${it.malId}`;
      if (!favs.some(f => f.originalId === favId && f.type === it.section)) {
        toggleFavorite({ id: favId, title: it.title, imageUrl: it.imageUrl, score: it.score }, it.section);
      }
    });
    setSelectedIds([]); setSelectionMode(false); setRefresh(r => r + 1);
  };

  const handleBulkNotif = () => {
    const byId = new Map(allItems.map(i => [i.id, i]));
    selectedIds.forEach(id => { const it = byId.get(id); if (it?.malId) setNotifEnabled(`mal_${it.malId}`, it.section, true); });
    setSelectedIds([]); setSelectionMode(false); setRefresh(r => r + 1);
  };

  const handleBulkRemove = () => {
    const byId = new Map(allItems.map(i => [i.id, i]));
    selectedIds.forEach(id => { const it = byId.get(id); if (it) deleteItem(it.section, id); });
    setSelectedIds([]); setSelectionMode(false); setRefresh(r => r + 1);
  };


  // A film already saved in the library must use the standalone film page,
  // not the series work page that AnimeDetail would otherwise redirect from.
  const openLibraryItem = (item, section) => {
    if (!item?.malId) return;
    navigate(isMovieItem(item) ? `/movies/${item.malId}` : detailPathFor(section, item.malId));
  };

  return (
    <div className="min-h-screen pb-28 lg:pb-10" dir={dir}>

      {/* Smart Sticky Header */}
      <motion.div
        animate={{ y: headerVisible ? 0 : -160, opacity: headerVisible ? 1 : 0 }}
        transition={{ duration: 0.25, ease: 'easeOut' }}
        className="sticky top-header-safe z-30 bg-background/95 border-b border-border/20 px-4 pt-3 pb-2"
      >
        {/* Unified section switch: All / Anime / Manga */}
        <div className="flex bg-[#121212] rounded-2xl p-1 border border-border/30 mb-3 gap-1">
          {[
            { key: 'anime', label: t('library.tab.anime'), icon: Tv, count: animeItems.length + favoriteOnly.anime.length },
            { key: 'manga', label: t('library.tab.manga'), icon: BookOpen, count: mangaItems.length + favoriteOnly.manga.length },
          ].map(t => {
            const Icon = t.icon;
            const active = section === t.key;
            return (
              <button
                key={t.key}
                onClick={() => setSection(t.key)}
                className={`flex-1 flex items-center justify-center gap-1.5 py-2.5 rounded-xl text-xs font-bold transition-all ${active ? 'text-black' : 'text-muted-foreground'}`}
                style={active ? { background: '#DC143C', boxShadow: '0 0 12px rgba(220,20,60,0.3)' } : {}}
              >
                <Icon size={13} /> {t.label}
                <span className={`text-[10px] font-black ${active ? 'text-black/55' : 'text-muted-foreground/50'}`}>{t.count}</span>
              </button>
            );
          })}
        </div>

        {/* Search + Advanced Filter button */}
        <div className="flex gap-2 mb-2">
          <div className="relative flex-1">
            <Search size={14} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground/50" />
            <input
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder={t('library.search.placeholder')}
              className="w-full bg-[#1a1a1a] border border-border/30 rounded-xl pr-9 pl-9 py-2.5 text-sm text-foreground placeholder:text-muted-foreground/50 outline-none"
            />
            {searching && (
              <Loader2 size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-primary animate-spin" />
            )}
            {search && !searching && (
              <button onClick={() => setSearch('')} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground/50">
                <X size={14} />
              </button>
            )}
          </div>
          <FilterTrigger value={lf} onOpen={() => setAdvOpen(true)} defaultSort="type" className="h-auto" />
        </div>

        <FilterChips value={lf} onChange={setLf} defaultSort="type" options={{ sort: SORTS.map(x => ({ value: x.key, label: x.labelKey ? t(x.labelKey) : x.label })), type: availableTypes.map(ty => ({ value: ty, label: ty })) }} />

        {/* Sticky status bar with live counts */}
        <div className="flex gap-1.5 pb-1 overflow-x-auto -mx-4 px-4" style={{ scrollbarWidth: 'none' }}>
          {statuses.map(s => (
            <button
              key={s}
              onClick={() => setActiveStatus(s)}
              className="flex-shrink-0 px-3 py-1.5 rounded-xl text-[11px] font-bold border transition-all"
              style={activeTab === s ? {
                background: 'rgba(220,20,60,0.15)',
                borderColor: 'rgba(220,20,60,0.5)',
                color: '#DC143C',
              } : {
                background: 'rgba(255,255,255,0.04)',
                borderColor: 'rgba(255,255,255,0.08)',
                color: 'hsl(var(--muted-foreground))',
              }}
            >
              {statusTabLabel(s, t)}
              {activeTab !== s && statusCounts[s] > 0 && (
                <span className="mr-1 text-[9px] font-black opacity-60">{statusCounts[s]}</span>
              )}
            </button>
          ))}
        </div>
      </motion.div>

      <div className="p-4">
        {blockedRows.length > 0 && (
          <div className="mb-3 flex items-center gap-3 rounded-2xl border border-amber-500/25 bg-amber-500/[0.07] px-3 py-2.5">
            <div className="min-w-0 flex-1">
              <p className="text-[11.5px] font-black text-amber-200">
                {lang === 'en' ? `${blockedRows.length} restricted row(s) hidden` : `${blockedRows.length} عنصر محجوب مخفي`}
              </p>
              <p className="mt-0.5 text-[10px] text-white/45">
                {lang === 'en' ? 'Hidden by the content policy. You can still remove them from the account.' : 'مخفي وفق سياسة المحتوى، ويمكنك إزالته نهائياً من الحساب.'}
              </p>
            </div>
            <button type="button"
              onClick={() => { deleteBlockedSection('anime'); deleteBlockedSection('manga'); deleteBlockedFavorites(); setRefresh(r => r + 1); }}
              className="flex-shrink-0 rounded-xl border border-amber-400/30 bg-amber-400/15 px-3 py-2 text-[10.5px] font-black text-amber-200 active:scale-95">
              {lang === 'en' ? 'Remove' : 'إزالة'}
            </button>
          </div>
        )}
        {/* Result count */}
        <div className="flex items-center gap-2 mb-3">
          <span className="text-xs text-muted-foreground">
            {t('library.resultCount', { n: filtered.length })}
            {searching && <span className="text-primary mr-1">· {t('library.searching')}</span>}
          </span>
          {filtered.length > 0 && (
            <button type="button"
              onClick={() => { setSelectionMode(v => !v); setSelectedIds([]); }}
              className={`ms-auto rounded-xl border px-3 py-1.5 text-[10.5px] font-black transition-colors ${
                selectionMode ? 'border-primary/50 bg-primary/15 text-primary' : 'border-white/10 bg-white/[0.04] text-white/55'
              }`}>
              {selectionMode
                ? (lang === 'en' ? 'Done' : 'تم')
                : (lang === 'en' ? 'Select' : 'تحديد')}
            </button>
          )}
        </div>

        {/* Grid */}
        {filtered.length === 0 && !searching ? (
          <div className="flex flex-col items-center justify-center py-20 text-center gap-3">
            <div className="w-14 h-14 rounded-2xl bg-white/[0.04] border border-border/25 flex items-center justify-center">
              {section === 'anime'
                ? <Tv size={22} className="text-muted-foreground/40" />
                : <BookOpen size={22} className="text-muted-foreground/40" />}
            </div>
            <div>
              <p className="text-sm font-bold text-foreground">{search ? t('library.noResults') : t('library.emptyHere')}</p>
              <p className="text-[11px] text-muted-foreground/60 mt-1">
                {search ? t('library.tryAnotherName') : t('library.emptyHint')}
              </p>
            </div>
            {!search && (
              <button
                onClick={() => navigate('/discover')}
                className="px-4 py-2 rounded-xl text-[11px] font-black text-white active:scale-95 transition-transform"
                style={{ background: '#DC143C' }}
              >
                {t('library.exploreWorks')}
              </button>
            )}
          </div>
        ) : (
          /* One flat grid: each franchise folder is a single cell, exactly like a
             standalone work, so every row keeps the same level top and bottom and
             a newly added work fills the next cell from the right. */
          <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 xl:grid-cols-7 2xl:grid-cols-8 gap-2 lg:gap-3 items-stretch">
            {visibleGroups.map((group, gi) => {
              const groupSection = group[0].section || 'anime';
              if (group.length > 1) {
                return (
                  <FranchiseFolder
                    key={`folder-${gi}`}
                    group={group}
                    section={groupSection}
                    favorites={favorites}
                    selectionMode={selectionMode}
                    selectedIds={selectedIds}
                    onSelect={handleSelect}
                    onClick={(item) => openLibraryItem(item, item.section || groupSection)}
                    onFavorite={(item) => { const next = toggleFavorite({ id: `mal_${item.malId}`, title: item.title, imageUrl: item.imageUrl, score: item.score }, item.section || groupSection); toast({ title: next ? t('library.toast.favoriteAdded') : t('library.toast.favoriteRemoved') }); setRefresh(r => r + 1); }}
                    onLongPress={(item) => { setSelectionMode(true); handleSelect(item.id); }}
                  />
                );
              }
              const item = group[0];
              return (
                <SelectableItemCard
                  key={item.id}
                  item={item}
                  index={gi}
                  section={item.section}
                  isFav={favorites.some(f => f.originalId === `mal_${item.malId}` && f.type === item.section)}
                  selectionMode={selectionMode}
                  selected={selectedIds.includes(item.id)}
                  onSelect={handleSelect}
                  onClick={() => openLibraryItem(item, item.section)}
                  onFavorite={() => { const next = toggleFavorite({ id: `mal_${item.malId}`, title: item.title, imageUrl: item.imageUrl, score: item.score }, item.section); toast({ title: next ? t('library.toast.favoriteAdded') : t('library.toast.favoriteRemoved') }); setRefresh(r => r + 1); }}
                  onLongPress={() => { setSelectionMode(true); handleSelect(item.id); }}
                />
              );
            })}
          </div>
        )}
        {filtered.length > 0 && visibleCount < grouped.length && (
          <div ref={loadMoreRef} className="flex justify-center pt-5">
            <button
              onClick={() => setVisibleCount(count => Math.min(count + LIB_PAGE_SIZE, grouped.length))}
              className="px-5 py-2.5 rounded-xl text-xs font-black text-white border border-border/40 bg-muted/20 active:scale-95 transition-transform"
            >
              {t('library.showMore', { n: grouped.length - visibleCount })}
            </button>
          </div>
        )}
      </div>

      <BulkActionBar
        selectedIds={selectedIds}
        section={section}
        onApply={handleBulkApply}
        onFavorite={handleBulkFavorite}
        onNotif={handleBulkNotif}
        onRemove={handleBulkRemove}
        onCancel={() => { setSelectionMode(false); setSelectedIds([]); }}
      />

      <UnifiedFilter
        open={advOpen} onClose={() => setAdvOpen(false)} value={lf} onChange={setLf} defaultSort="type"
        facets={['sort', 'type', 'year', 'season', 'score', 'genres']} multiType allowExclude
        options={{ sort: SORTS.map(x => ({ value: x.key, label: x.label })), type: availableTypes.map(t => ({ value: t, label: t })) }}
        resultCount={filtered.length}
        availableGenres={libGenres}
      />

    </div>
  );
}