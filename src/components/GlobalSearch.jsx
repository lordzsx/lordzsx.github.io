import { useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { Search, X, Loader2, Tv, BookOpen, User } from 'lucide-react';
import { filterItems, canViewAdult, adultGenreIds } from '../lib/contentFilter';
import { jikanGet } from '../lib/jikan';
import { searchAllNames } from '../lib/anilistWork';
import { getDisplayTitle } from '../lib/titleSystem';
import { expandSearchTerm } from '../lib/searchAliases';
import { prefetchDetail } from '../lib/prefetch';
import { useLibraryIndex, libraryKey } from '../lib/libraryMarks';
import LibraryMark from './media/LibraryMark';
import LibraryLegend from './media/LibraryLegend';
import { useLang } from '../lib/i18n';

const JIKAN_LIMIT = 25; // Jikan's max per page
const QUICK_LIMIT = 50;  // AniList can return 50 per page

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
  const [animeResults, setAnimeResults] = useState([]);
  const [mangaResults, setMangaResults] = useState([]);
  const [charResults, setCharResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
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
      setQuery(''); setAnimeResults([]); setMangaResults([]); setCharResults([]); setLoading(false); setError(false);
    } else {
      clearTimeout(debounceRef.current);
      reqIdRef.current += 1;
      setQuery(''); setAnimeResults([]); setMangaResults([]); setCharResults([]); setLoading(false); setError(false);
    }
  }, [open]);

  const handleSearch = useCallback((val) => {
    setQuery(val);
    clearTimeout(debounceRef.current);
    const v = val.trim();
    // Acronyms, Arabic community names and near-typos ("op", "ون بيس",
    // "jujutsu kaisn") resolve to the real title before the request.
    const q = expandSearchTerm(v) || v;
    // Every search owns an id: only the newest one may apply its results.
    const reqId = ++reqIdRef.current;
    if (!v) { setAnimeResults([]); setMangaResults([]); setCharResults([]); setLoading(false); setError(false); return; }
    setLoading(true);
    setError(false);
    debounceRef.current = setTimeout(async () => {
      try {
        // Anime/Manga via the unified client (retry + AniList fallback) so search
        // keeps working during Jikan outages. Supports partial + alt-title matching.
        // MyAnimeList + AniList together: AniList matches every official name
        // (English, Romaji, Japanese, alternative names), so any of them finds the work.
        const safe = (p) => p.then(j => j, () => null);
        // Adult genres stay excluded until the authorized account unlocks them.
        const safeQ = `&genres_exclude=${adultGenreIds().join(',')}${canViewAdult() ? '' : '&sfw=true'}`;
        const [animeJson, mangaJson, alA, alM] = await Promise.all([
          safe(jikanGet(`/anime?q=${encodeURIComponent(q)}&limit=${JIKAN_LIMIT}${safeQ}`)),
          safe(jikanGet(`/manga?q=${encodeURIComponent(q)}&limit=${JIKAN_LIMIT}${safeQ}`)),
          safe(searchAllNames(q, 'anime', QUICK_LIMIT)),
          safe(searchAllNames(q, 'manga', QUICK_LIMIT)),
        ]);
        if (reqIdRef.current !== reqId) return; // a newer search owns the screen
        if (!animeJson && !mangaJson && !alA && !alM) throw new Error('offline');
        const merge = (a, b) => {
          const seen = new Set();
          const out = [];
          // AniList first when it found an exact/alternative-name match the MAL search missed
          for (const it of [...(b || []), ...(a || [])]) {
            const k = String(it.mal_id);
            if (!it.mal_id || seen.has(k)) continue;
            seen.add(k);
            out.push(it);
          }
          return out;
        };
        setAnimeResults(filterItems(merge(animeJson?.data, alA)));
        setMangaResults(filterItems(merge(mangaJson?.data, alM)));
        setLoading(false);
        // Characters load only after anime+manga are on screen, through the
        // same client (cache + retries + AniList fallback).
        try {
          const charJson = await jikanGet(`/characters?q=${encodeURIComponent(q)}&limit=4`);
          if (reqIdRef.current !== reqId) return;
          setCharResults(charJson?.data || []);
        } catch {
          if (reqIdRef.current === reqId) setCharResults([]);
        }
      } catch {
        if (reqIdRef.current !== reqId) return;
        // A network failure is not "no results" — show a retry instead.
        setAnimeResults([]); setMangaResults([]); setCharResults([]);
        setError(true);
        setLoading(false);
      }
    }, 350);
  }, []);

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!query.trim()) return;
    onClose();
    navigate(`/discover?q=${encodeURIComponent(query.trim())}`);
  };

  // Fix for mobile: blur input before closing to release keyboard lock
  const handleClose = useCallback(() => {
    inputRef.current?.blur();
    // Small delay ensures keyboard fully dismisses before overlay closes
    setTimeout(onClose, 50);
  }, [onClose]);

  // Handle backdrop click — ensure pointer events restored
  const handleBackdropClick = useCallback((e) => {
    e.preventDefault();
    e.stopPropagation();
    handleClose();
  }, [handleClose]);

  const goTo = useCallback((path) => {
    inputRef.current?.blur();
    setTimeout(() => { onClose(); navigate(path); }, 30);
  }, [onClose, navigate]);

  const hasResults = animeResults.length > 0 || mangaResults.length > 0 || charResults.length > 0;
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
              <div className="flex items-center gap-3 px-4 py-3 border-b border-border/20">
                <Search size={18} className="text-muted-foreground flex-shrink-0" />
                <input
                  ref={inputRef}
                  value={query}
                  onChange={e => handleSearch(e.target.value)}
                  placeholder={t('search.placeholder')}
                  className="flex-1 bg-transparent text-base text-foreground outline-none placeholder:text-muted-foreground/40"
                  dir={dir}
                  autoComplete="off"
                  autoCorrect="off"
                  spellCheck={false}
                />
                {loading && <Loader2 size={16} className="text-primary animate-spin flex-shrink-0" />}
                {/* Discover lives inside the search sheet: one tap from search
                    straight into browsing, without leaving the sheet half-open. */}
                <button
                  type="button"
                  onPointerDown={e => e.preventDefault()}
                  onClick={() => goTo('/discover')}
                  aria-label={t('search.discoverAria')}
                  className="flex-shrink-0 px-3 py-1.5 rounded-full text-[11px] font-black
                             text-primary border border-primary/40 bg-primary/10
                             hover:bg-primary/20 active:scale-95 transition-all touch-manipulation"
                >
                  {t('search.discover')}
                </button>
                <button
                  type="button"
                  onPointerDown={e => { e.preventDefault(); handleClose(); }}
                  className="text-muted-foreground hover:text-foreground flex-shrink-0 p-1 touch-manipulation"
                >
                  <X size={20} />
                </button>
              </div>
            </form>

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
                  {animeResults.length > 0 && (
                    <section>
                      <div className="flex items-center gap-1.5 mb-2">
                        <Tv size={12} className="text-primary" />
                        <p className="text-[11px] font-bold text-primary">{t('search.anime')}</p>
                      </div>
                      <div className="space-y-1">
                        {animeResults.map(item => (
                          <ResultRow key={item.mal_id} item={item} type="anime" onGo={goTo} t={t}
                            entry={libIndex.get(libraryKey('anime', item.mal_id))} />
                        ))}
                      </div>
                      <button
                        onClick={() => goTo(`/discover?type=anime&q=${encodeURIComponent(query.trim())}`)}
                        className="mt-1 w-full py-2 rounded-xl text-[11px] font-bold text-primary border border-primary/20 bg-primary/5 active:scale-[0.99]"
                      >
                        {t('search.viewAllAnime')}
                      </button>
                    </section>
                  )}

                  {/* Manga / Manhwa / Manhua */}
                  {mangaResults.length > 0 && (
                    <section>
                      <div className="flex items-center gap-1.5 mb-2">
                        <BookOpen size={12} className="text-blue-400" />
                        <p className="text-[11px] font-bold text-blue-400">{t('search.manga')}</p>
                      </div>
                      <div className="space-y-1">
                        {mangaResults.map(item => (
                          <ResultRow key={item.mal_id} item={item} type="manga" onGo={goTo} t={t}
                            entry={libIndex.get(libraryKey('manga', item.mal_id))} />
                        ))}
                      </div>
                      <button
                        onClick={() => goTo(`/discover?type=manga&q=${encodeURIComponent(query.trim())}`)}
                        className="mt-1 w-full py-2 rounded-xl text-[11px] font-bold text-blue-400 border border-blue-400/20 bg-blue-400/5 active:scale-[0.99]"
                      >
                        {t('search.viewAllManga')}
                      </button>
                    </section>
                  )}

                  {/* Characters */}
                  {charResults.length > 0 && (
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
                      <button
                        onClick={() => handleSearch(query)}
                        className="px-4 py-2 rounded-xl text-[11px] font-bold border border-primary/30 bg-primary/15 text-primary active:scale-95"
                      >
                        {t('search.retry')}
                      </button>
                    </div>
                  )}

                  {!loading && !error && !hasResults && (
                    <p className="text-center text-sm text-muted-foreground py-6">{t('search.noResults')}</p>
                  )}

                  {/* The per-section "view all" buttons above open the full
                      paginated search; no duplicate global button here. */}
                </div>
              ) : (
                <div className="px-4 pt-4">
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
      onPointerDown={() => { if (item.mal_id) prefetchDetail(type, item.mal_id, item); }}
      onClick={() => onGo(`/discover/${type}/${item.mal_id}`)}
      className="w-full flex items-center gap-3 p-2 rounded-xl hover:bg-muted/20 transition-colors text-right touch-manipulation"
    >
      <div className="w-10 h-14 flex-shrink-0 rounded-lg overflow-hidden bg-muted/20">
        {image && <img decoding="async" src={image} alt={item.title} className="w-full h-full object-cover" loading="lazy" />}
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-sm font-bold text-foreground line-clamp-1">{getDisplayTitle(item)}</p>
        <p className="text-[10px] text-muted-foreground flex items-center gap-1.5">
          <span>{typeLabel}{item.score ? ` • ★ ${item.score}` : ''}</span>
          {entry && <LibraryMark entry={entry} />}
        </p>
      </div>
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