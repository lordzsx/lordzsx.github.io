import { useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { Search, X, Loader2, Tv, BookOpen, User, Clock3, ArrowUpRight, Sparkles } from 'lucide-react';
import { filterItems, canViewAdult, adultGenreIds } from '../lib/contentFilter';
import { jikanGet } from '../lib/jikan';
import { searchCatalogBoth } from '../lib/searchCatalog';
import { detailPathFor } from '../lib/workId';
import { getDisplayTitle } from '../lib/titleSystem';
import { expandSearchTerm } from '../lib/searchAliases';
import { prefetchDetail } from '../lib/prefetch';
import { useLibraryIndex, libraryKey } from '../lib/libraryMarks';
import LibraryMark from './media/LibraryMark';
import LibraryLegend from './media/LibraryLegend';
import { useLang } from '../lib/i18n';
import AutoRetry from './AutoRetry';
import ErrorDetails from './diagnostics/ErrorDetails';
import { reportError } from '../lib/errorMonitor';
import { getPref, setPref } from '../lib/prefs';

// This quick-filter grid's own (id, ar, en) genre list -- these ids feed the
// discover page's genreId filter and are independent of lib/genres.js.
const GENRES_LIST = [
  { id: 1, ar: 'اكشن', en: 'Action' }, { id: 2, ar: 'مغامرات', en: 'Adventure' }, { id: 4, ar: 'كوميديا', en: 'Comedy' },
  { id: 6, ar: 'مصاص دماء', en: 'Vampire' }, { id: 7, ar: 'غموض', en: 'Mystery' }, { id: 8, ar: 'دراما', en: 'Drama' },
  { id: 9, ar: 'إيتشي', en: 'Ecchi' }, { id: 10, ar: 'فانتازيا', en: 'Fantasy' }, { id: 11, ar: 'لعبة', en: 'Game' },
  { id: 13, ar: 'تاريخي', en: 'Historical' }, { id: 14, ar: 'رعب', en: 'Horror' }, { id: 16, ar: 'خارق للطبيعة', en: 'Supernatural' },
  { id: 17, ar: 'فنون قتالية', en: 'Martial Arts' }, { id: 18, ar: 'موسيقى', en: 'Music' }, { id: 19, ar: 'سامواري', en: 'Samurai' },
  { id: 20, ar: 'أبطال خارقون', en: 'Super Power' }, { id: 21, ar: 'شيطاني', en: 'Demons' }, { id: 22, ar: 'رومانسي', en: 'Romance' },
  { id: 23, ar: 'مدرسي', en: 'School' }, { id: 24, ar: 'خيال علمي', en: 'Sci-Fi' }, { id: 25, ar: 'نبلاء', en: 'Nobles' },
  { id: 27, ar: 'سحر', en: 'Magic' }, { id: 30, ar: 'رياضي', en: 'Sports' }, { id: 32, ar: 'فضاء', en: 'Space' },
  { id: 33, ar: 'شريحة من الحياة', en: 'Slice of Life' }, { id: 34, ar: 'بناء مملكة', en: 'Kingdom Building' }, { id: 35, ar: 'حريم', en: 'Harem' },
  { id: 36, ar: 'شونين', en: 'Shounen' }, { id: 38, ar: 'عسكري', en: 'Military' }, { id: 40, ar: 'نفسي', en: 'Psychological' },
  { id: 41, ar: 'قراصنة', en: 'Pirates' }, { id: 44, ar: 'تنانين', en: 'Dragons' }, { id: 45, ar: 'أشباح', en: 'Ghosts' },
  { id: 46, ar: 'جوسي', en: 'Josei' }, { id: 47, ar: 'عودة بالزمن', en: 'Time Travel' }, { id: 48, ar: 'محاكاة ساخرة', en: 'Parody' },
  { id: 50, ar: 'مأساة', en: 'Tragedy' }, { id: 51, ar: 'بطل مضاد', en: 'Anti-Hero' }, { id: 52, ar: 'عبقري', en: 'Genius' },
  { id: 54, ar: 'سياسة', en: 'Politics' }, { id: 56, ar: 'زواج مدبر', en: 'Arranged Marriage' }, { id: 57, ar: 'مثلث حب', en: 'Love Triangle' },
  { id: 62, ar: 'ايسيكاي', en: 'Isekai' }, { id: 63, ar: 'جريمة', en: 'Crime' },
];

// Hentai + Erotica: normal genres for the whitelisted account only.
const ADULT_GENRES = [
  { id: 12, ar: 'هنتاي', en: 'Hentai' }, { id: 49, ar: 'إيروتيكا', en: 'Erotica' },
];
const genreName = (g, lang) => (lang === 'en' ? g.en : g.ar);
const visibleGenres = (lang) => {
  const list = canViewAdult() ? [...GENRES_LIST, ...ADULT_GENRES] : GENRES_LIST;
  return [...list].sort((a, b) => genreName(a, lang).localeCompare(genreName(b, lang), lang === 'en' ? 'en' : 'ar'));
};

export default function GlobalSearch({ open, onClose }) {
  const { t, lang, dir } = useLang();
  const navigate = useNavigate();
  const libIndex = useLibraryIndex();
  const [query, setQuery] = useState('');
  const [scope, setScope] = useState('all');
  const [recent, setRecent] = useState(() => {
    const saved = getPref('recentSearches', []);
    return Array.isArray(saved) ? saved.slice(0, 8) : [];
  });
  const [animeResults, setAnimeResults] = useState([]);
  const [mangaResults, setMangaResults] = useState([]);
  const [charResults, setCharResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const [errorDetail, setErrorDetail] = useState('');
  const inputRef = useRef(null);
  const debounceRef = useRef(null);
  const containerRef = useRef(null);
  const reqIdRef = useRef(0);

  useEffect(() => {
    if (open) {
      // Use requestAnimationFrame to ensure DOM is ready before focusing
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          inputRef.current?.focus();
        });
      });
      reqIdRef.current += 1;
      setQuery(''); setScope('all'); setAnimeResults([]); setMangaResults([]); setCharResults([]); setLoading(false); setError(false);
    } else {
      clearTimeout(debounceRef.current);
      reqIdRef.current += 1;
      setQuery(''); setAnimeResults([]); setMangaResults([]); setCharResults([]); setLoading(false); setError(false);
    }
  }, [open]);

  const runSearch = useCallback(async (val) => {
    const v = String(val || '').trim();
    if (!v) {
      setAnimeResults([]); setMangaResults([]); setCharResults([]);
      setLoading(false); setError(false);
      return true;
    }
    const q = expandSearchTerm(v) || v;
    const reqId = ++reqIdRef.current;
    setLoading(true);
    setError(false);
    try {
      const safeQ = `&genres_exclude=${adultGenreIds().join(',')}${canViewAdult() ? '' : '&sfw=true'}`;
      const { anime, manga } = await Promise.race([
        searchCatalogBoth(v, { extraJikanQuery: safeQ }),
        new Promise((_, reject) => setTimeout(() => reject(new Error('search timed out')), 4500)),
      ]);
      if (reqIdRef.current !== reqId) return true;
      setAnimeResults(filterItems(anime));
      setMangaResults(filterItems(manga));
      setLoading(false);
      try {
        const charJson = await jikanGet(`/characters?q=${encodeURIComponent(q)}&limit=4`);
        if (reqIdRef.current === reqId) setCharResults(charJson?.data || []);
      } catch {
        if (reqIdRef.current === reqId) setCharResults([]);
      }
      return true;
    } catch (err) {
      if (reqIdRef.current !== reqId) return true;
      setAnimeResults([]); setMangaResults([]); setCharResults([]);
      console.error('GlobalSearch failed', err);
      setErrorDetail(err?.message || String(err || ''));
      reportError({ error: err, source: 'GlobalSearch', notify: false, severity: 'warning', context: { query: String(v).slice(0, 80) } }).catch(() => {});
      setError(true);
      setLoading(false);
      return false;
    }
  }, []);

  const handleSearch = useCallback((val) => {
    setQuery(val);
    clearTimeout(debounceRef.current);
    const v = val.trim();
    ++reqIdRef.current;
    if (!v) {
      setAnimeResults([]); setMangaResults([]); setCharResults([]);
      setLoading(false); setError(false);
      return;
    }
    setLoading(true);
    setError(false);
    debounceRef.current = setTimeout(() => { runSearch(v); }, 250);
  }, [runSearch]);

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!query.trim()) return;
    rememberSearch(query);
    onClose();
    navigate(`/search?q=${encodeURIComponent(query.trim())}`);
  };

  // Fix for mobile: blur input before closing to release keyboard lock.
  // Close in the same tap; a delayed close reads as input lag.
  const handleClose = useCallback(() => {
    inputRef.current?.blur();
    onClose();
  }, [onClose]);

  const rememberSearch = useCallback((value) => {
    const v = String(value || '').trim();
    if (v.length < 2) return;
    setRecent(prev => {
      const next = [v, ...prev.filter(x => x.toLowerCase() !== v.toLowerCase())].slice(0, 8);
      setPref('recentSearches', next);
      return next;
    });
  }, []);

  // Handle backdrop click — ensure pointer events restored
  const handleBackdropClick = useCallback((e) => {
    e.preventDefault();
    e.stopPropagation();
    handleClose();
  }, [handleClose]);

  const goTo = useCallback((path) => {
    inputRef.current?.blur();
    onClose();
    navigate(path);
  }, [onClose, navigate]);

  const showAnime = scope === 'all' || scope === 'anime';
  const showManga = scope === 'all' || scope === 'manga';
  const showChars = scope === 'all' || scope === 'characters';
  const hasResults = (showAnime && animeResults.length > 0)
    || (showManga && mangaResults.length > 0)
    || (showChars && charResults.length > 0);
  const alias = query.trim() ? expandSearchTerm(query.trim()) : '';

  return (
    <AnimatePresence>
      {open && (
        <>
          {/* Backdrop — pointer-events explicitly set */}
          <motion.div
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            style={{ pointerEvents: 'auto' }}
            onClick={handleBackdropClick}
            className="fixed inset-0 bg-black/80 backdrop-blur-sm z-[60]"
          />
          <motion.div
            ref={containerRef}
            initial={{ opacity: 0, y: -20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -20 }}
            transition={{ type: 'spring', damping: 30, stiffness: 300 }}
            className="fixed top-0 left-0 right-0 z-[61] flex flex-col"
            style={{
              maxHeight: '92vh',
              background: 'rgba(5,5,5,0.98)',
              borderBottom: '1px solid rgb(var(--neon-rgb) / 0.15)',
              pointerEvents: 'auto',
            }}
            onClick={e => e.stopPropagation()}
          >
            {/* Input */}
            <form onSubmit={handleSubmit}>
              <div className="flex items-center gap-2.5 px-4 pt-3 pb-2">
                <div className="flex flex-1 min-w-0 items-center gap-2.5 h-11 rounded-2xl bg-white/[0.045] border border-white/[0.08] px-3 focus-within:border-primary/45 transition-colors">
                  <Search size={18} className="text-primary/80 flex-shrink-0" />
                  <input
                    ref={inputRef}
                    value={query}
                    onChange={e => handleSearch(e.target.value)}
                    placeholder={t('search.placeholder')}
                    className="flex-1 min-w-0 bg-transparent text-[15px] text-foreground outline-none placeholder:text-muted-foreground/40"
                    dir={dir}
                    autoComplete="off"
                    autoCorrect="off"
                    spellCheck={false}
                  />
                  {loading && <Loader2 size={16} className="text-primary animate-spin flex-shrink-0" />}
                  {query && !loading && (
                    <button type="button" onClick={() => handleSearch('')} aria-label={t('search.clear')} className="text-white/35 hover:text-white/70">
                      <X size={15} />
                    </button>
                  )}
                </div>
                <button
                  type="button"
                  onPointerDown={e => { e.preventDefault(); handleClose(); }}
                  className="w-10 h-10 rounded-2xl bg-white/[0.045] border border-white/[0.08] text-muted-foreground hover:text-foreground flex-shrink-0 flex items-center justify-center touch-manipulation active:scale-95 transition-transform"
                >
                  <X size={19} />
                </button>
              </div>
            </form>
            <div className="flex gap-1.5 px-4 pb-3 overflow-x-auto scrollbar-hide">
              {[
                ['all', t('search.scope.all')],
                ['anime', t('search.anime')],
                ['manga', t('search.manga')],
                ['characters', t('search.characters')],
              ].map(([key, label]) => (
                <button key={key} type="button" onClick={() => setScope(key)}
                  className={`relative flex-shrink-0 h-8 px-3 rounded-full text-[10.5px] font-black border transition-colors ${scope === key
                    ? 'text-white border-primary/50 bg-primary/15'
                    : 'text-white/45 border-white/[0.08] bg-white/[0.025]'}`}>
                  {label}
                </button>
              ))}
            </div>

            <div className="overflow-y-auto flex-1 pb-6" dir={dir}>
              {query ? (
                <div className="px-4 pt-4 space-y-5">
                  <LibraryLegend className="-mt-1" />
                  {alias && alias.toLowerCase() !== query.trim().toLowerCase() && (
                    <div className="flex items-center gap-1.5 -mt-1 text-[11px] text-muted-foreground">
                      <span className="text-primary font-bold">{t('search.smartSearch')}</span>
                      <span dir="auto">{alias}</span>
                    </div>
                  )}
                  {/* Anime */}
                  {showAnime && animeResults.length > 0 && (
                    <section>
                      <div className="flex items-center gap-1.5 mb-2">
                        <Tv size={12} className="text-primary" />
                        <p className="text-[11px] font-bold text-primary">{t('search.anime')}</p>
                      </div>
                      <div className="space-y-1">
                        {animeResults.map(item => (
                          <ResultRow key={item.workId} item={item} type="anime" onGo={goTo} t={t}
                            entry={libIndex.get(libraryKey('anime', item.workId || item.mal_id))} />
                        ))}
                      </div>
                      <button
                        onClick={() => goTo(`/search?type=anime&q=${encodeURIComponent(query.trim())}`)}
                        className="mt-1 w-full py-2 rounded-xl text-[11px] font-bold text-primary border border-primary/20 bg-primary/5 active:scale-[0.99]"
                      >
                        {t('search.viewAllAnime')}
                      </button>
                    </section>
                  )}

                  {/* Manga / Manhwa / Manhua */}
                  {showManga && mangaResults.length > 0 && (
                    <section>
                      <div className="flex items-center gap-1.5 mb-2">
                        <BookOpen size={12} className="text-blue-400" />
                        <p className="text-[11px] font-bold text-blue-400">{t('search.manga')}</p>
                      </div>
                      <div className="space-y-1">
                        {mangaResults.map(item => (
                          <ResultRow key={item.workId} item={item} type="manga" onGo={goTo} t={t}
                            entry={libIndex.get(libraryKey('manga', item.workId || item.mal_id))} />
                        ))}
                      </div>
                      <button
                        onClick={() => goTo(`/search?type=manga&q=${encodeURIComponent(query.trim())}`)}
                        className="mt-1 w-full py-2 rounded-xl text-[11px] font-bold text-blue-400 border border-blue-400/20 bg-blue-400/5 active:scale-[0.99]"
                      >
                        {t('search.viewAllManga')}
                      </button>
                    </section>
                  )}

                  {/* Characters */}
                  {showChars && charResults.length > 0 && (
                    <section>
                      <div className="flex items-center gap-1.5 mb-2">
                        <User size={12} className="text-yellow-400" />
                        <p className="text-[11px] font-bold text-yellow-400">{t('search.characters')}</p>
                      </div>
                      <div className="flex gap-3 overflow-x-auto pb-1">
                        {charResults.map(c => (
                          <CharCard key={c.character?.mal_id || c.mal_id} c={c} onGo={goTo} />
                        ))}
                      </div>
                    </section>
                  )}

                  {!loading && error && (
                    <div className="flex flex-col items-center gap-2 py-6">
                      <p className="text-center text-sm text-muted-foreground">{t('search.failed')}</p>
                      <ErrorDetails details={errorDetail} context={{ source: 'GlobalSearch', query }} compact />
                      <AutoRetry
                        id={`search:${query}`}
                        onRetry={() => runSearch(query)}
                        reason={t('autoRetry.reasonNetwork')}
                        maxAttempts={3}
                        className="items-center text-center max-w-sm"
                      />
                    </div>
                  )}

                  {!loading && !error && !hasResults && (
                    <div className="flex flex-col items-center gap-2 py-6">
                      <p className="text-center text-sm text-muted-foreground">{t('search.noResults')}</p>
                      <button
                        type="button"
                        onClick={() => goTo(`/discover?type=${scope === 'manga' ? 'manga' : 'anime'}&q=${encodeURIComponent(query.trim())}&focus=search`)}
                        className="rounded-xl border border-primary/30 bg-primary/10 px-4 py-2 text-[11px] font-black text-primary active:scale-95"
                      >
                        {t('searchPage.openDiscover')}
                      </button>
                    </div>
                  )}

                  {/* The per-section "view all" buttons above open the full
                      paginated search; no duplicate global button here. */}
                </div>
              ) : (
                <div className="px-4 pt-4">
                  {recent.length > 0 && (
                    <div className="mb-5">
                      <div className="flex items-center justify-between mb-2">
                        <p className="text-[11px] text-muted-foreground font-bold flex items-center gap-1.5"><Clock3 size={11} /> {t('search.recent')}</p>
                        <button type="button" onClick={() => { setRecent([]); setPref('recentSearches', []); }}
                          className="text-[10px] font-bold text-white/35">{t('search.clear')}</button>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {recent.map((r) => (
                          <button key={r} type="button" onClick={() => { setQuery(r); rememberSearch(r); handleSearch(r); }}
                            className="max-w-full truncate h-8 px-3 rounded-full bg-white/[0.04] border border-white/[0.08] text-[11px] font-bold text-white/70 active:scale-95 transition-transform">
                            {r}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                  <div className="mb-5">
                    <p className="text-[11px] text-muted-foreground font-bold flex items-center gap-1.5 mb-2"><Sparkles size={11} className="text-primary" /> {t('search.trending')}</p>
                    <div className="flex gap-1.5 overflow-x-auto scrollbar-hide pb-0.5">
                      {(lang === 'en' ? ['One Piece', 'Jujutsu Kaisen', 'Solo Leveling', 'Demon Slayer', 'Attack on Titan'] : ['ون بيس', 'جوجوتسو كايسن', 'سولو ليفلينج', 'قاتل الشياطين', 'هجوم العمالقة']).map((r) => (
                        <button key={r} type="button" onClick={() => { setQuery(r); rememberSearch(r); handleSearch(r); }}
                          className="flex-shrink-0 h-8 px-3 rounded-full bg-primary/[0.08] border border-primary/20 text-[11px] font-bold text-primary active:scale-95 transition-transform">
                          {r}
                        </button>
                      ))}
                    </div>
                  </div>
                  <p className="text-[11px] text-muted-foreground font-bold mb-3">{t('search.categories')}</p>
                  <div className="grid grid-cols-3 gap-2">
                    {visibleGenres(lang).map(g => (
                      <button
                        key={g.id}
                        onClick={() => goTo(`/discover?type=anime&genreId=${g.id}`)}
                        className="py-2.5 px-2 rounded-xl text-xs font-bold text-foreground border border-border/30 bg-muted/10 hover:border-primary/40 hover:text-primary transition-all active:scale-95 line-clamp-1 touch-manipulation"
                      >
                        {genreName(g, lang)}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}

function ResultRow({ item, type, onGo, entry, t }) {
  const image = item.images?.webp?.large_image_url || item.images?.jpg?.large_image_url || item.images?.jpg?.image_url;
  const typeLabel = type === 'manga'
    ? (item.type === 'Manhwa' ? t('search.type.manhwa') : item.type === 'Manhua' ? t('search.type.manhua') : t('search.type.manga'))
    : item.type || t('search.type.animeDefault');
  return (
    <button
      onPointerDown={() => {
        const numeric = item.mal_id && /^\d+$/.test(String(item.mal_id));
        if (numeric) prefetchDetail(type, item.mal_id, item);
      }}
      onClick={() => onGo(detailPathFor(type, item.workId || item.mal_id))}
      className="group w-full flex items-center gap-3 p-2.5 rounded-2xl bg-white/[0.025] border border-white/[0.06] hover:bg-white/[0.055] hover:border-white/[0.14] transition-all text-right touch-manipulation active:scale-[0.99]"
    >
      <div className="w-12 h-16 flex-shrink-0 rounded-xl overflow-hidden bg-muted/20 border border-white/[0.06]">
        {image && <img decoding="async" src={image} alt={item.title} className="w-full h-full object-cover" loading="lazy" />}
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-[13.5px] font-black text-foreground line-clamp-1">{getDisplayTitle(item)}</p>
        <div className="mt-1 flex items-center gap-1.5 flex-wrap text-[9.5px]">
          <span className="rounded-md px-1.5 py-0.5 bg-white/[0.06] border border-white/[0.08] text-white/55 font-bold">{typeLabel}</span>
          {item.year && <span className="text-white/35 font-bold">{item.year}</span>}
          {item.score && <span className="text-amber-300/80 font-black">★ {item.score}</span>}
          {entry && <LibraryMark entry={entry} />}
        </div>
      </div>
      <ArrowUpRight size={15} className="text-white/20 group-hover:text-primary/70 transition-colors flex-shrink-0" />
    </button>
  );
}

function CharCard({ c, onGo }) {
  const char = c.character || c;
  const img = char.images?.webp?.image_url || char.images?.jpg?.image_url;
  return (
    <button
      onClick={() => onGo(`/character/${char.mal_id}`)}
      className="flex-shrink-0 flex flex-col items-center gap-1.5 p-2 rounded-xl bg-yellow-400/5 border border-yellow-400/20 hover:border-yellow-400/50 transition-all w-20 touch-manipulation"
    >
      <div className="w-14 h-14 rounded-full overflow-hidden bg-muted/20 border-2 border-yellow-400/30">
        {img && <img decoding="async" src={img} alt={char.name} className="w-full h-full object-cover" loading="lazy" />}
      </div>
      <p className="text-[10px] font-bold text-yellow-300 line-clamp-2 text-center leading-tight">{char.name}</p>
    </button>
  );
}