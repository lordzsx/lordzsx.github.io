import WorkThumb from '@/components/media/WorkThumb';
import LibraryMark from '@/components/media/LibraryMark';
import { scopedMigrate } from '@/lib/accountScope';
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { createPortal } from 'react-dom';
import { ArrowLeft, BookOpen, Clock3, Loader2, Search, Tv, X } from 'lucide-react';
import { searchCatalogBoth, dedupeSearchItems } from '@/lib/searchCatalog';
import { filterItems } from '@/lib/contentFilter';
import { detailPathFor } from '@/lib/workId';
import { getDisplayTitle } from '@/lib/titleSystem';
import { getBestImage } from '@/lib/imageUtils';
import { useLang } from '@/lib/i18n';
import { useBodyScrollLock } from '@/hooks/useBodyScrollLock';
import { useBackClose } from '@/hooks/useBackClose';

const SUGGESTIONS_AR = ['ون بيس', 'جوجوتسو كايسن', 'سولو ليفيلينج', 'هجوم العمالقة'];
const SUGGESTIONS_EN = ['One Piece', 'Jujutsu Kaisen', 'Solo Leveling', 'Attack on Titan'];
const RECENT_KEY = 'zord_recent_searches';

function readRecent() {
  try {
    const value = JSON.parse(localStorage.getItem(scopedMigrate(RECENT_KEY)) || '[]');
    return Array.isArray(value) ? value.filter((item) => typeof item === 'string').slice(0, 5) : [];
  } catch { return []; }
}

function rememberSearch(query) {
  const value = String(query || '').trim();
  if (!value) return;
  try {
    const next = [value, ...readRecent().filter((item) => item !== value)].slice(0, 5);
    localStorage.setItem(scopedMigrate(RECENT_KEY), JSON.stringify(next));
  } catch { /* storage full */ }
}

function ResultRow({ item, type, onPick, lang }) {
  const image = getBestImage(item.images);
  const workId = item.workId || item.mal_id || item.malId;
  return (
    <button
      type="button"
      onClick={() => onPick(type, workId)}
      className="flex w-full min-w-0 items-center gap-3 rounded-2xl px-2.5 py-2.5 text-start transition-colors hover:bg-white/[0.06] active:bg-white/[0.09]"
    >
      <span className="vol-mini w-10">
        {image ? <WorkThumb section={type} workId={workId} src={image} className="h-full w-full object-cover" /> : null}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[12.5px] font-black text-white/90" dir="auto">{getDisplayTitle(item)}</span>
        <span className="mt-1 flex items-center gap-1.5 text-[9.5px] font-bold text-white/40">
          <span>{type === 'anime' ? (lang === 'en' ? 'Anime' : 'أنمي') : (lang === 'en' ? 'Manga' : 'مانغا')}</span>
          {item.year ? <span>• {item.year}</span> : null}
          {item.score ? <span className="text-yellow-400/90">★ {item.score}</span> : null}
          <LibraryMark section={type} workId={workId} item={item} />
        </span>
      </span>
      <ArrowLeft size={14} className={`flex-shrink-0 text-white/25 ${lang === 'en' ? 'rotate-180' : ''}`} />
    </button>
  );
}

/**
 * Global search. Desktop keeps a compact anchored panel; phones get a
 * full-screen search sheet with large touch targets and real body locking.
 */
export default function SearchPopover({ open, onClose }) {
  const { t, lang, dir } = useLang();
  const navigate = useNavigate();
  const inputRef = useRef(null);
  const timerRef = useRef(null);
  const reqRef = useRef(0);
  const [query, setQuery] = useState('');
  const [anime, setAnime] = useState([]);
  const [manga, setManga] = useState([]);
  const [loading, setLoading] = useState(false);
  const [recent, setRecent] = useState(readRecent);

  useBodyScrollLock(open);
  useBackClose(open, onClose);

  useEffect(() => {
    if (!open) {
      clearTimeout(timerRef.current);
      reqRef.current += 1;
      setQuery('');
      setAnime([]);
      setManga([]);
      setLoading(false);
      return undefined;
    }
    setRecent(readRecent());
    const focusTimer = setTimeout(() => inputRef.current?.focus(), 70);
    const onKeyDown = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      clearTimeout(focusTimer);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose]);

  useEffect(() => {
    clearTimeout(timerRef.current);
    const q = query.trim();
    const req = ++reqRef.current;
    if (!q) {
      setAnime([]);
      setManga([]);
      setLoading(false);
      return undefined;
    }
    setLoading(true);
    timerRef.current = setTimeout(async () => {
      try {
        const res = await Promise.race([
          searchCatalogBoth(q),
          new Promise((_, reject) => setTimeout(() => reject(new Error('search timeout')), 5000)),
        ]);
        if (req !== reqRef.current) return;
        setAnime(dedupeSearchItems(filterItems(res.anime || [])).slice(0, 6));
        setManga(dedupeSearchItems(filterItems(res.manga || [])).slice(0, 6));
      } catch {
        if (req === reqRef.current) { setAnime([]); setManga([]); }
      } finally {
        if (req === reqRef.current) setLoading(false);
      }
    }, 240);
    return () => clearTimeout(timerRef.current);
  }, [query]);

  const remember = (value) => {
    rememberSearch(value);
    setRecent(readRecent());
  };

  const goToDiscover = () => {
    const q = query.trim();
    if (q) remember(q);
    onClose();
    // The footer is labelled "Discover", so it must actually land there.
    navigate(`/discover${q ? `?q=${encodeURIComponent(q)}&focus=search` : ''}`);
  };

  const openResult = (type, id) => {
    if (!id) return;
    remember(query);
    onClose();
    navigate(detailPathFor(type, id));
  };

  const submit = (event) => {
    event.preventDefault();
    goToDiscover();
  };

  const hasResults = anime.length > 0 || manga.length > 0;
  const suggestions = lang === 'en' ? SUGGESTIONS_EN : SUGGESTIONS_AR;

  return createPortal(
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[80]" dir={dir}>
          <motion.button
            type="button"
            aria-label={t('search.close') || 'Close search'}
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="absolute inset-0 cursor-default bg-black/55 backdrop-blur-[2px]"
            onClick={onClose}
          />
          <motion.div
            initial={{ opacity: 0, y: -10, scale: 0.985 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.99 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            className="fixed inset-0 flex h-[100dvh] flex-col overflow-hidden bg-[#07080a] sm:inset-auto sm:left-1/2 sm:top-[calc(var(--header-offset,56px)+8px)] sm:h-auto sm:max-h-[min(78vh,660px)] sm:w-[calc(100%-20px)] sm:max-w-xl sm:-translate-x-1/2 sm:rounded-3xl sm:border sm:border-white/10 sm:shadow-[0_28px_80px_-20px_rgba(0,0,0,0.95)] sm:backdrop-blur-2xl"
            style={{ paddingTop: 'var(--safe-top)' }}
            role="dialog"
            aria-modal="true"
            aria-label={t('header.searchAria')}
          >
            <div className="flex items-center gap-2 border-b border-white/[0.07] p-3">
              <button type="button" onClick={onClose} aria-label={t('nav.close')}
                className="grid h-10 w-10 flex-shrink-0 place-items-center rounded-xl bg-white/[0.05] text-white/60 active:scale-95">
                <X size={18} />
              </button>
              <form onSubmit={submit} className="flex min-w-0 flex-1 items-center gap-2 rounded-2xl border border-white/[0.08] bg-white/[0.045] px-3">
                <Search size={16} className="flex-shrink-0 text-primary" />
                <input
                  ref={inputRef}
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder={t('search.placeholder')}
                  className="h-11 min-w-0 flex-1 bg-transparent text-[14px] font-bold text-white outline-none placeholder:text-white/30"
                  dir={dir}
                  autoComplete="off"
                  autoCorrect="off"
                  spellCheck={false}
                  enterKeyHint="search"
                />
                {loading ? <Loader2 size={15} className="animate-spin text-primary" /> : null}
                {query ? (
                  <button type="button" onClick={() => setQuery('')} aria-label={t('search.clear')}
                    className="grid h-8 w-8 flex-shrink-0 place-items-center rounded-lg text-white/35 hover:bg-white/5 hover:text-white">
                    <X size={15} />
                  </button>
                ) : null}
              </form>
              <button type="submit" aria-label={t('search.submit') || 'Search'}
                className="grid h-10 w-10 flex-shrink-0 place-items-center rounded-xl bg-primary text-primary-foreground active:scale-95">
                <ArrowLeft size={17} className={dir === 'rtl' ? '' : 'rotate-180'} />
              </button>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-3">
              {!query.trim() ? (
                <div className="px-1">
                  {recent.length > 0 ? (
                    <section className="mb-4">
                      <div className="mb-2 flex items-center justify-between gap-2">
                        <p className="flex items-center gap-1.5 text-[9.5px] font-black uppercase tracking-[0.12em] text-white/35">
                          <Clock3 size={11} /> {lang === 'en' ? 'Recent' : 'بحث سابق'}
                        </p>
                        <button type="button" onClick={() => { try { localStorage.removeItem(scopedMigrate(RECENT_KEY)); } catch { /* ignore */ } setRecent([]); }}
                          className="text-[9.5px] font-bold text-white/30 hover:text-white/60">
                          {lang === 'en' ? 'Clear' : 'مسح'}
                        </button>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {recent.map((value) => (
                          <button key={value} type="button" onClick={() => setQuery(value)}
                            className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-1.5 text-[11px] font-bold text-white/65 active:scale-95">
                            {value}
                          </button>
                        ))}
                      </div>
                    </section>
                  ) : null}

                  <p className="mb-2 text-[9.5px] font-black uppercase tracking-[0.12em] text-white/35">
                    {lang === 'en' ? 'Quick searches' : 'بحث سريع'}
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {suggestions.map((suggestion) => (
                      <button key={suggestion} type="button" onClick={() => setQuery(suggestion)}
                        className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-1.5 text-[11px] font-bold text-white/65 active:scale-95">
                        {suggestion}
                      </button>
                    ))}
                  </div>
                  <button type="button" onClick={goToDiscover}
                    className="mt-4 flex w-full items-center justify-center gap-1.5 rounded-2xl border border-primary/25 bg-primary/10 px-3 py-2.5 text-[11px] font-black text-primary active:scale-[0.99]">
                    <Search size={13} /> {lang === 'en' ? 'Open full search' : 'فتح البحث الكامل'}
                  </button>
                </div>
              ) : loading && !hasResults ? (
                <div className="flex items-center justify-center gap-2 py-12 text-[11px] font-bold text-white/40">
                  <Loader2 size={15} className="animate-spin" /> {t('search.searching') || (lang === 'en' ? 'Searching…' : 'جارٍ البحث…')}
                </div>
              ) : hasResults ? (
                <div className="space-y-1">
                  {anime.length > 0 ? (
                    <section>
                      <p className="flex items-center gap-1.5 px-2 pb-1 pt-2 text-[9.5px] font-black uppercase tracking-[0.12em] text-primary/80"><Tv size={10} /> {lang === 'en' ? 'Anime' : 'أنمي'}</p>
                      {anime.map((item) => <ResultRow key={`a-${item.workId || item.mal_id}`} item={item} type="anime" onPick={openResult} lang={lang} />)}
                    </section>
                  ) : null}
                  {manga.length > 0 ? (
                    <section>
                      <p className="flex items-center gap-1.5 px-2 pb-1 pt-2 text-[9.5px] font-black uppercase tracking-[0.12em] text-sky-300/80"><BookOpen size={10} /> {lang === 'en' ? 'Manga' : 'مانغا'}</p>
                      {manga.map((item) => <ResultRow key={`m-${item.workId || item.mal_id}`} item={item} type="manga" onPick={openResult} lang={lang} />)}
                    </section>
                  ) : null}
                </div>
              ) : (
                <div className="py-14 text-center">
                  <Search size={26} className="mx-auto mb-2 text-white/15" />
                  <p className="text-[11.5px] font-bold text-white/35">{t('search.noResults')}</p>
                </div>
              )}
            </div>

            <button type="button" onClick={goToDiscover}
              className="flex flex-shrink-0 items-center justify-between gap-3 border-t border-white/[0.07] px-4 py-3.5 text-[11px] font-black text-white/65 hover:bg-white/[0.04]"
              style={{ paddingBottom: 'calc(var(--safe-bottom, 0px) + 12px)' }}>
              <span>{lang === 'en' ? 'Open full search in Discover' : 'فتح البحث الكامل في استكشف'}</span>
              <ArrowLeft size={14} className={dir === 'rtl' ? '' : 'rotate-180'} />
            </button>
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
