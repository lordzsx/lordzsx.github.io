import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Search as SearchIcon, X, Loader2, Tv, BookOpen, Clock3, Sparkles, Compass, ArrowLeft } from 'lucide-react';
import { searchCatalogBoth, dedupeSearchItems } from '@/lib/searchCatalog';
import { filterItems } from '@/lib/contentFilter';
import { expandSearchTerm } from '@/lib/searchAliases';
import { useLang } from '@/lib/i18n';
import { useScrollRestoration } from '@/hooks/useScrollRestoration';
import { useAppearance, gridColsClass } from '@/lib/appearance';
import { getPref, setPref } from '@/lib/prefs';
import { GENRES, genreLabel } from '@/lib/genres';
import WorkPoster from '@/components/media/WorkPoster';
import ErrorDetails from '@/components/diagnostics/ErrorDetails';
import { reportError } from '@/lib/errorMonitor';

const TRENDING_AR = ['ون بيس', 'جوجوتسو كايسن', 'سولو ليفلينج', 'قاتل الشياطين', 'هجوم العمالقة'];
const TRENDING_EN = ['One Piece', 'Jujutsu Kaisen', 'Solo Leveling', 'Demon Slayer', 'Attack on Titan'];

function normalizeType(value) {
  return value === 'manga' ? 'manga' : value === 'all' ? 'all' : 'anime';
}

export default function Search() {
  const location = useLocation();
  const navigate = useNavigate();
  const { t, lang, dir } = useLang();
  const appearance = useAppearance();
  const gridCls = gridColsClass(appearance.cardSize);
  useScrollRestoration('search');

  const params = new URLSearchParams(location.search);
  const urlQuery = params.get('q') || '';
  const typeParam = params.get('type');
  // A searched manhwa often lives only in the manga catalogue. Without an
  // explicit type, show both so an anime-only tab never looks like "no results".
  const type = typeParam ? normalizeType(typeParam) : (urlQuery ? 'all' : 'anime');

  const [query, setQuery] = useState(urlQuery);
  const [anime, setAnime] = useState([]);
  const [manga, setManga] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const [errorDetail, setErrorDetail] = useState('');
  const [retryTick, setRetryTick] = useState(0);
  const [recent, setRecent] = useState(() => {
    const saved = getPref('recentSearches', []);
    return Array.isArray(saved) ? saved.slice(0, 8) : [];
  });
  const reqRef = useRef(0);
  const inputRef = useRef(null);
  const rememberRef = useRef('');

  useEffect(() => {
    setQuery(urlQuery);
  }, [urlQuery]);

  useEffect(() => {
    if (urlQuery) return undefined;
    const id = setTimeout(() => inputRef.current?.focus(), 120);
    return () => clearTimeout(id);
  }, [urlQuery]);

  // Keep the URL shareable while typing, with a short debounce so a request
  // is not fired for every key stroke.
  useEffect(() => {
    const next = query.trim();
    if (next === urlQuery) return undefined;
    const id = setTimeout(() => {
      const p = new URLSearchParams();
      if (next) p.set('q', next);
      if (type !== 'anime') p.set('type', type);
      navigate(`/search${p.toString() ? `?${p}` : ''}`, { replace: true });
    }, 260);
    return () => clearTimeout(id);
  }, [query, urlQuery, type, navigate]);

  useEffect(() => {
    const term = urlQuery.trim();
    const req = ++reqRef.current;
    if (!term) {
      setAnime([]); setManga([]); setLoading(false); setError(false);
      return undefined;
    }
    setLoading(true);
    setError(false);
    setErrorDetail('');
    const id = setTimeout(async () => {
      try {
        const res = await Promise.race([
          searchCatalogBoth(term),
          new Promise((_, reject) => setTimeout(() => reject(new Error('search timed out')), 8000)),
        ]);
        if (reqRef.current !== req) return;
        const a = dedupeSearchItems(filterItems(res.anime || []));
        const m = dedupeSearchItems(filterItems(res.manga || []));
        setAnime(a);
        setManga(m);
        setLoading(false);
        if ((a.length || m.length) && rememberRef.current !== term) {
          rememberRef.current = term;
          setRecent((prev) => {
            const next = [term, ...prev.filter((x) => String(x).toLowerCase() !== term.toLowerCase())].slice(0, 8);
            setPref('recentSearches', next);
            return next;
          });
        }
      } catch (err) {
        if (reqRef.current !== req) return;
        setAnime([]); setManga([]); setLoading(false); setError(true);
        setErrorDetail(err?.message || String(err || ''));
        reportError({ error: err, source: 'SearchPage', notify: false, severity: 'warning', context: { query: term.slice(0, 80) } }).catch(() => {});
      }
    }, 80);
    return () => clearTimeout(id);
  }, [urlQuery, retryTick]);

  const goBack = useCallback(() => {
    // A deep link / fresh tab has no in-app history to pop; go somewhere real
    // instead of leaving the button looking dead.
    if (typeof window !== 'undefined' && window.history.length > 1) navigate(-1);
    else navigate('/discover');
  }, [navigate]);

  const submit = useCallback((event) => {
    event?.preventDefault();
    const next = query.trim();
    const p = new URLSearchParams();
    if (next) p.set('q', next);
    if (type !== 'anime') p.set('type', type);
    navigate(`/search${p.toString() ? `?${p}` : ''}`);
    inputRef.current?.blur();
  }, [query, type, navigate]);

  const changeType = useCallback((nextType) => {
    const p = new URLSearchParams();
    if (urlQuery.trim()) p.set('q', urlQuery.trim());
    if (nextType !== 'anime') p.set('type', nextType);
    navigate(`/search${p.toString() ? `?${p}` : ''}`, { replace: true });
  }, [urlQuery, navigate]);

  const pickRecent = useCallback((value) => {
    setQuery(value);
    const p = new URLSearchParams({ q: value });
    if (type !== 'anime') p.set('type', type);
    navigate(`/search?${p}`);
  }, [type, navigate]);

  const clearRecent = useCallback(() => {
    setRecent([]);
    setPref('recentSearches', []);
  }, []);

  const clearQuery = useCallback(() => {
    setQuery('');
    const p = new URLSearchParams();
    if (type !== 'anime') p.set('type', type);
    navigate(`/search${p.toString() ? `?${p}` : ''}`, { replace: true });
    inputRef.current?.focus();
  }, [type, navigate]);

  const list = type === 'manga'
    ? manga.map((item) => ({ item, section: 'manga' }))
    : type === 'all'
      ? [...anime.map((item) => ({ item, section: 'anime' })), ...manga.map((item) => ({ item, section: 'manga' }))]
      : anime.map((item) => ({ item, section: 'anime' }));
  const total = anime.length + manga.length;
  const alias = urlQuery.trim() ? expandSearchTerm(urlQuery.trim()) : '';
  const trending = lang === 'en' ? TRENDING_EN : TRENDING_AR;
  const genres = useMemo(() => GENRES.slice(0, 24), []);

  return (
    <div className="min-h-screen pb-28 lg:pb-10" dir={dir}>
      <div className="sticky top-header-safe z-30 border-b border-white/[0.06] bg-background/95 backdrop-blur-xl">
        <div className="mx-auto w-full max-w-[1280px] px-3 pt-3 sm:px-5 lg:px-8">
          <div className="mb-2 flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
              <button type="button" onClick={goBack} aria-label={t('videoPlayer.back')}
                className="grid h-8 w-8 shrink-0 place-items-center rounded-full border border-white/10 bg-white/[0.04] text-white/55 active:scale-95">
                <ArrowLeft size={16} className={dir === 'ltr' ? 'rotate-180' : ''} />
              </button>
              <div className="min-w-0">
                <h1 className="truncate text-[15px] font-black text-white">{t('searchPage.title')}</h1>
                <p className="truncate text-[9.5px] font-bold text-muted-foreground/60">{t('searchPage.subtitle')}</p>
              </div>
            </div>
            {total > 0 && (
              <span className="shrink-0 rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-1 text-[9.5px] font-black text-white/55">
                {t('searchPage.results', { n: total })}
              </span>
            )}
          </div>

          <form onSubmit={submit} className="flex h-12 items-center gap-2 rounded-2xl border border-white/10 bg-white/[0.055] px-3 focus-within:border-primary/50">
            <SearchIcon size={18} className="shrink-0 text-primary/80" />
            <input
              ref={inputRef}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t('searchPage.placeholder')}
              className="min-w-0 flex-1 bg-transparent text-[14px] font-bold text-white outline-none placeholder:text-white/30"
              dir="auto"
              autoComplete="off"
              autoCorrect="off"
              spellCheck={false}
              enterKeyHint="search"
            />
            {loading && <Loader2 size={16} className="shrink-0 animate-spin text-primary" />}
            {!!query && !loading && (
              <button type="button" onClick={clearQuery} aria-label={t('search.clear')}
                className="grid h-7 w-7 shrink-0 place-items-center rounded-full text-white/35 hover:text-white/70">
                <X size={14} />
              </button>
            )}
            <button type="submit" aria-label={t('search.submit') || 'Search'}
              className="grid h-8 w-8 shrink-0 place-items-center rounded-xl border border-primary/30 bg-primary/10 text-primary active:scale-95">
              <SearchIcon size={14} />
            </button>
          </form>

          <div className="mt-2 flex items-center gap-1.5 overflow-x-auto scrollbar-hide pb-2">
            <button type="button" onClick={() => changeType('all')}
              className={`flex h-8 shrink-0 items-center gap-1.5 rounded-full border px-3 text-[10.5px] font-black transition-colors ${type === 'all' ? 'border-primary/45 bg-primary/15 text-primary' : 'border-white/[0.07] text-white/45'}`}>
              <Sparkles size={12} /> {lang === 'en' ? 'All' : 'الكل'} {total > 0 && <span className="tabular-nums text-[9px] opacity-70">{total}</span>}
            </button>
            <button type="button" onClick={() => changeType('anime')}
              className={`flex h-8 shrink-0 items-center gap-1.5 rounded-full border px-3 text-[10.5px] font-black transition-colors ${type === 'anime' ? 'border-primary/45 bg-primary/15 text-primary' : 'border-white/[0.07] text-white/45'}`}>
              <Tv size={12} /> {t('searchPage.anime')} {anime.length > 0 && <span className="tabular-nums text-[9px] opacity-70">{anime.length}</span>}
            </button>
            <button type="button" onClick={() => changeType('manga')}
              className={`flex h-8 shrink-0 items-center gap-1.5 rounded-full border px-3 text-[10.5px] font-black transition-colors ${type === 'manga' ? 'border-blue-400/45 bg-blue-400/15 text-blue-300' : 'border-white/[0.07] text-white/45'}`}>
              <BookOpen size={12} /> {t('searchPage.manga')} {manga.length > 0 && <span className="tabular-nums text-[9px] opacity-70">{manga.length}</span>}
            </button>
            {urlQuery.trim() && (
              <button type="button" onClick={() => navigate(`/discover?type=${type === 'manga' ? 'manga' : 'anime'}&q=${encodeURIComponent(urlQuery.trim())}`)}
                className="ms-auto flex h-8 shrink-0 items-center gap-1 rounded-full border border-white/[0.07] px-2.5 text-[9.5px] font-bold text-white/40">
                <Compass size={11} /> {t('searchPage.openDiscover')}
              </button>
            )}
          </div>
        </div>
      </div>

      <div className="mx-auto w-full max-w-[1280px] px-3 py-4 sm:px-5 lg:px-8">
        {!urlQuery.trim() ? (
          <div className="space-y-5">
            {recent.length > 0 && (
              <section>
                <div className="mb-2 flex items-center justify-between">
                  <p className="flex items-center gap-1.5 text-[11px] font-black text-white/55"><Clock3 size={12} /> {t('searchPage.recent')}</p>
                  <button type="button" onClick={clearRecent} className="text-[10px] font-bold text-white/35">{t('searchPage.clearRecent')}</button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {recent.map((value) => (
                    <button key={value} type="button" onClick={() => pickRecent(value)}
                      className="max-w-full truncate rounded-full border border-white/[0.08] bg-white/[0.04] px-3 py-1.5 text-[11px] font-bold text-white/70 active:scale-95">
                      {value}
                    </button>
                  ))}
                </div>
              </section>
            )}

            <section>
              <p className="mb-2 flex items-center gap-1.5 text-[11px] font-black text-primary"><Sparkles size={12} /> {t('searchPage.trending')}</p>
              <div className="flex gap-1.5 overflow-x-auto scrollbar-hide pb-1">
                {trending.map((value) => (
                  <button key={value} type="button" onClick={() => pickRecent(value)}
                    className="shrink-0 rounded-full border border-primary/20 bg-primary/[0.08] px-3 py-1.5 text-[11px] font-bold text-primary active:scale-95">
                    {value}
                  </button>
                ))}
              </div>
            </section>

            <section>
              <p className="mb-2 text-[11px] font-black text-white/55">{t('searchPage.categories')}</p>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4">
                {genres.map((genre) => (
                  <button key={genre.id} type="button"
                    onClick={() => navigate(`/discover?type=${type}&genreId=${genre.id}`)}
                    className="rounded-xl border border-white/[0.07] bg-white/[0.025] px-3 py-2.5 text-start text-[11px] font-bold text-white/65 active:scale-[0.98]">
                    {genreLabel(genre, lang)}
                  </button>
                ))}
              </div>
            </section>

            <div className="rounded-2xl border border-white/[0.07] bg-white/[0.025] p-4 text-center">
              <p className="text-sm font-black text-white/70">{t('searchPage.start')}</p>
              <p className="mt-1 text-[11px] leading-relaxed text-white/35">{t('searchPage.startHint')}</p>
            </div>
          </div>
        ) : (
          <>
            {alias && alias.toLowerCase() !== urlQuery.trim().toLowerCase() && (
              <p className="mb-3 text-[11px] font-bold text-white/40">
                <span className="text-primary">{t('search.smartSearch')}</span> <span dir="auto">{alias}</span>
              </p>
            )}

            {loading && !list.length ? (
              <div className={`grid ${gridCls} gap-2.5 lg:gap-3.5`}>
                {Array.from({ length: 12 }).map((_, i) => (
                  <div key={i}>
                    <div className="aspect-[2/3] animate-pulse rounded-2xl bg-muted/25" />
                    <div className="mt-2 h-2.5 w-4/5 animate-pulse rounded bg-muted/25" />
                  </div>
                ))}
              </div>
            ) : error ? (
              <div className="flex flex-col items-center gap-3 rounded-2xl border border-white/[0.07] bg-white/[0.025] px-4 py-10 text-center">
                <p className="text-sm font-black text-white/75">{t('searchPage.failed')}</p>
                <ErrorDetails details={errorDetail} context={{ source: 'SearchPage', query: urlQuery }} compact />
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <button type="button" onClick={() => setRetryTick((n) => n + 1)}
                    className="whitespace-nowrap rounded-xl px-4 py-2 text-[11px] font-black text-black active:scale-95"
                    style={{ background: 'rgb(var(--neon-rgb))' }}>
                    {t('searchPage.tryAgain')}
                  </button>
                  <button type="button" onClick={() => navigate(`/discover?type=${type === 'manga' ? 'manga' : 'anime'}&q=${encodeURIComponent(urlQuery.trim())}&focus=search`)}
                    className="whitespace-nowrap rounded-xl border border-primary/30 bg-primary/10 px-4 py-2 text-[11px] font-black text-primary active:scale-95">
                    {t('searchPage.openDiscover')}
                  </button>
                </div>
              </div>
            ) : !list.length ? (
              <div className="flex flex-col items-center justify-center rounded-2xl border border-white/[0.07] bg-white/[0.025] px-6 py-14 text-center">
                <SearchIcon size={30} className="text-white/15" />
                <p className="mt-3 text-sm font-black text-white/75">{t('searchPage.empty')}</p>
                <p className="mt-1 max-w-sm text-[11px] leading-relaxed text-white/35">{t('searchPage.emptyHint')}</p>
                <button type="button" onClick={() => navigate(`/discover?type=${type === 'manga' ? 'manga' : 'anime'}&q=${encodeURIComponent(urlQuery.trim())}`)}
                  className="mt-4 rounded-xl border border-primary/30 bg-primary/10 px-4 py-2 text-[11px] font-black text-primary active:scale-95">
                  {t('searchPage.openDiscover')}
                </button>
              </div>
            ) : (
              <>
                <div className="mb-3 flex items-center justify-between gap-2">
                  <p className="text-[11px] font-bold text-white/45">{t('searchPage.resultsFor', { q: urlQuery })}</p>
                  <p className="shrink-0 text-[10px] font-black tabular-nums text-white/30">{list.length}</p>
                </div>
                <div className={`grid ${gridCls} gap-2.5 lg:gap-3.5`}>
                  {list.map(({ item, section }, index) => (
                    <WorkPoster key={`${section}:${item.workId || item.mal_id || item.title}:${index}`} item={item} section={section} index={index % 24} />
                  ))}
                </div>
                <button type="button" onClick={() => navigate(`/discover?type=${type === 'manga' ? 'manga' : 'anime'}&q=${encodeURIComponent(urlQuery.trim())}`)}
                  className="mx-auto mt-6 block rounded-full border border-white/10 bg-white/[0.04] px-4 py-2 text-[11px] font-bold text-white/55 active:scale-95">
                  {t('searchPage.viewAll')}
                </button>
              </>
            )}
          </>
        )}
      </div>
    </div>
  );
}
