import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowLeft, BookOpen, Loader2, Search, Tv, X } from 'lucide-react';
import { searchCatalogBoth, dedupeSearchItems } from '@/lib/searchCatalog';
import { filterItems } from '@/lib/contentFilter';
import { detailPathFor } from '@/lib/workId';
import { getDisplayTitle } from '@/lib/titleSystem';
import { getBestImage } from '@/lib/imageUtils';
import { useLang } from '@/lib/i18n';

const SUGGESTIONS_AR = ['ون بيس', 'جوجوتسو كايسن', 'سولو ليفلينج', 'هجوم العمالقة'];
const SUGGESTIONS_EN = ['One Piece', 'Jujutsu Kaisen', 'Solo Leveling', 'Attack on Titan'];

function ResultRow({ item, type, onPick, lang }) {
  const image = getBestImage(item.images);
  const workId = item.workId || item.mal_id || item.malId;
  return (
    <button
      type="button"
      onClick={() => onPick(type, workId)}
      className="flex w-full min-w-0 items-center gap-3 rounded-xl px-2.5 py-2 text-start transition-colors hover:bg-white/[0.06] active:bg-white/[0.08]"
    >
      <span className="h-12 w-9 flex-shrink-0 overflow-hidden rounded-lg border border-white/10 bg-white/[0.04]">
        {image ? <img src={image} alt="" loading="lazy" className="h-full w-full object-cover" /> : null}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[12.5px] font-black text-white/90" dir="auto">{getDisplayTitle(item)}</span>
        <span className="mt-0.5 flex items-center gap-1.5 text-[9.5px] font-bold text-white/40">
          <span>{type === 'anime' ? (lang === 'en' ? 'Anime' : 'أنمي') : (lang === 'en' ? 'Manga' : 'مانغا')}</span>
          {item.year ? <span>• {item.year}</span> : null}
          {item.score ? <span className="text-amber-300/75">★ {item.score}</span> : null}
        </span>
      </span>
      <ArrowLeft size={13} className="flex-shrink-0 text-white/25" />
    </button>
  );
}

/**
 * Small search popover anchored to the header. Typing searches both catalogues
 * in place; Enter always opens Discover with the field focused, even when the
 * input is empty (Discover then owns the full search experience).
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

  useEffect(() => {
    if (!open) {
      clearTimeout(timerRef.current);
      reqRef.current += 1;
      setQuery('');
      setAnime([]);
      setManga([]);
      setLoading(false);
      return;
    }
    const focus = setTimeout(() => inputRef.current?.focus(), 50);
    return () => clearTimeout(focus);
  }, [open]);

  useEffect(() => {
    clearTimeout(timerRef.current);
    const q = query.trim();
    const req = ++reqRef.current;
    if (q.length < 2) {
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
        setAnime(dedupeSearchItems(filterItems(res.anime || [])).slice(0, 5));
        setManga(dedupeSearchItems(filterItems(res.manga || [])).slice(0, 5));
      } catch {
        if (req === reqRef.current) { setAnime([]); setManga([]); }
      } finally {
        if (req === reqRef.current) setLoading(false);
      }
    }, 220);
    return () => clearTimeout(timerRef.current);
  }, [query]);

  const goToDiscover = () => {
    const q = query.trim();
    onClose();
    navigate(`/search${q ? `?q=${encodeURIComponent(q)}` : ''}`);
  };

  const openResult = (type, id) => {
    if (!id) return;
    onClose();
    navigate(detailPathFor(type, id));
  };

  const submit = (event) => {
    event.preventDefault();
    goToDiscover();
  };

  const hasResults = anime.length > 0 || manga.length > 0;
  const suggestions = lang === 'en' ? SUGGESTIONS_EN : SUGGESTIONS_AR;

  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.button
            type="button"
            aria-label={t('search.close') || 'Close search'}
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="fixed inset-0 z-[78] cursor-default bg-black/35"
            onClick={onClose}
          />
          <motion.div
            initial={{ opacity: 0, y: -10, scale: 0.985 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.99 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            className="fixed left-1/2 z-[80] w-[calc(100%-20px)] max-w-xl -translate-x-1/2 overflow-hidden rounded-3xl border border-white/12 bg-[#08090b]/98 shadow-[0_28px_80px_-20px_rgba(0,0,0,0.95)] backdrop-blur-2xl"
            style={{ top: 'calc(var(--header-offset, 56px) + 8px)' }}
            dir={dir}
            role="dialog"
            aria-modal="true"
            aria-label={t('header.searchAria')}
          >
            <form onSubmit={submit} className="flex items-center gap-2 border-b border-white/[0.07] p-2.5">
              <span className="grid h-10 w-10 flex-shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
                <Search size={17} />
              </span>
              <input
                ref={inputRef}
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder={t('search.placeholder')}
                className="min-w-0 flex-1 bg-transparent px-1 text-[14px] font-bold text-white outline-none placeholder:text-white/30"
                dir={dir}
                autoComplete="off"
                autoCorrect="off"
                spellCheck={false}
              />
              {loading ? <Loader2 size={15} className="animate-spin text-primary" /> : null}
              {query ? (
                <button type="button" onClick={() => setQuery('')} aria-label={t('search.clear')}
                  className="grid h-8 w-8 place-items-center rounded-lg text-white/35 hover:bg-white/5 hover:text-white">
                  <X size={15} />
                </button>
              ) : null}
              <button type="submit" aria-label={t('search.submit') || 'Search'}
                className="grid h-9 w-9 flex-shrink-0 place-items-center rounded-xl bg-primary text-black active:scale-95">
                <ArrowLeft size={17} className={dir === 'rtl' ? '' : 'rotate-180'} />
              </button>
            </form>

            <div className="max-h-[min(68vh,520px)] overflow-y-auto overscroll-contain p-2">
              {!query.trim() ? (
                <div className="p-2">
                  <p className="mb-2 px-1 text-[9.5px] font-black uppercase tracking-wider text-white/30">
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
                    className="mt-4 flex w-full items-center justify-center gap-1.5 rounded-xl border border-primary/25 bg-primary/10 px-3 py-2 text-[11px] font-black text-primary active:scale-[0.99]">
                    <Search size={13} /> {lang === 'en' ? 'Open full search' : 'فتح البحث الكامل'}
                  </button>
                  <p className="mt-3 px-1 text-[10px] leading-relaxed text-white/30">
                    {lang === 'en'
                      ? 'Press Enter with an empty field to open Discover with the search field focused.'
                      : 'اضغط Enter بدون كتابة لفتح صفحة استكشف مع تفعيل حقل البحث.'}
                  </p>
                </div>
              ) : loading && !hasResults ? (
                <div className="flex items-center justify-center gap-2 py-10 text-[11px] font-bold text-white/40">
                  <Loader2 size={15} className="animate-spin" /> {t('search.searching') || (lang === 'en' ? 'Searching…' : 'جارٍ البحث…')}
                </div>
              ) : hasResults ? (
                <div className="space-y-1">
                  {anime.length > 0 ? (
                    <section>
                      <p className="flex items-center gap-1.5 px-2 pb-1 pt-2 text-[9.5px] font-black uppercase tracking-wider text-primary/80"><Tv size={10} /> {lang === 'en' ? 'Anime' : 'أنمي'}</p>
                      {anime.map((item) => <ResultRow key={`a-${item.workId || item.mal_id}`} item={item} type="anime" onPick={openResult} lang={lang} />)}
                    </section>
                  ) : null}
                  {manga.length > 0 ? (
                    <section>
                      <p className="flex items-center gap-1.5 px-2 pb-1 pt-2 text-[9.5px] font-black uppercase tracking-wider text-sky-300/80"><BookOpen size={10} /> {lang === 'en' ? 'Manga' : 'مانغا'}</p>
                      {manga.map((item) => <ResultRow key={`m-${item.workId || item.mal_id}`} item={item} type="manga" onPick={openResult} lang={lang} />)}
                    </section>
                  ) : null}
                </div>
              ) : (
                <p className="py-9 text-center text-[11.5px] font-bold text-white/35">
                  {t('search.noResults')}
                </p>
              )}
            </div>

            <button type="button" onClick={goToDiscover}
              className="flex w-full items-center justify-between gap-3 border-t border-white/[0.07] px-4 py-3 text-[11px] font-black text-white/65 hover:bg-white/[0.04]">
              <span>{lang === 'en' ? 'Open full search in Discover' : 'فتح البحث الكامل في استكشف'}</span>
              <ArrowLeft size={14} />
            </button>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
