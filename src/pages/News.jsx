import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Newspaper, Search, X, RefreshCw, Clock3, ArrowUpRight, Sparkles, PlayCircle, ExternalLink, Gamepad2, BookOpen } from 'lucide-react';
import { indicatorTransition } from '@/lib/motion';
import { useScrollRestoration } from '@/hooks/useScrollRestoration';
import { isBlockedStorageItem } from '@/lib/contentFilter';
import { useLang } from '@/lib/i18n';
import AutoRetry from '../components/AutoRetry';
import ErrorDetails from '../components/diagnostics/ErrorDetails';
import TrailerModal from '@/components/TrailerModal';
import { getNewsTrailer, getNewsOfficialUrl, isPromoNews } from '@/lib/trailer';
import { newsHeadline, newsSummary, newsCategoryLabel } from '@/lib/news';

/**
 * News — anime / manga / movies / games news in Arabic.
 * The feed (data/news.json) is refreshed every 3 hours by the
 * "Fetch Anime News" GitHub Action and served next to the app.
 */

const DATA_URL = '/data/news.json';
const CACHE_KEY = 'zord_news_cache';
const CAT_KEY = 'zord_news_cat';

const CATEGORIES = ['الكل', 'أنمي', 'مانغا', 'أفلام', 'ألعاب'];
const CAT_COLOR = {
  'أنمي': '#8B5CF6',
  'مانغا': '#DC143C',
  'أفلام': '#F59E0B',
  'ألعاب': '#22C55E',
};

const defaultTr = (key, params) => {
  const n = params?.n;
  const AR = {
    'news.timeAgo.now': 'الآن', 'news.timeAgo.minutes': `قبل ${n} دقيقة`, 'news.timeAgo.hour': 'قبل ساعة',
    'news.timeAgo.twoHours': 'قبل ساعتين', 'news.timeAgo.hours': `قبل ${n} ساعات`, 'news.timeAgo.yesterday': 'أمس',
    'news.timeAgo.twoDays': 'قبل يومين', 'news.timeAgo.days': `قبل ${n} أيام`,
  };
  return AR[key] || '';
};

function timeAgo(iso, tr = defaultTr, lang = 'ar') {
  const t = Date.parse(iso || '');
  if (!t) return '';
  const s = Math.max(0, (Date.now() - t) / 1000);
  if (s < 60) return tr('news.timeAgo.now');
  const m = Math.floor(s / 60);
  if (m < 60) return tr('news.timeAgo.minutes', { n: m });
  const h = Math.floor(m / 60);
  if (h < 24) return h === 1 ? tr('news.timeAgo.hour') : h === 2 ? tr('news.timeAgo.twoHours') : tr('news.timeAgo.hours', { n: h });
  const d = Math.floor(h / 24);
  if (d < 30) return d === 1 ? tr('news.timeAgo.yesterday') : d === 2 ? tr('news.timeAgo.twoDays') : tr('news.timeAgo.days', { n: d });
  return new Date(t).toLocaleDateString(lang === 'en' ? 'en-US' : 'ar-SA-u-nu-latn', { day: 'numeric', month: 'short', year: 'numeric' });
}

function categoryLabel(cat, t) {
  const map = {
    'الكل': t('news.category.all'),
    'أنمي': t('news.category.anime'),
    'مانغا': t('news.category.manga'),
    'أفلام': t('news.category.movies'),
    'ألعاب': t('news.category.games'),
  };
  return map[cat] || cat;
}

function readCache() {
  try { return JSON.parse(sessionStorage.getItem(CACHE_KEY) || 'null'); } catch { return null; }
}

export function articleKey(a) {
  let h = 5381;
  const str = String(a?.source_url || a?.headline || '');
  for (let i = 0; i < str.length; i++) h = ((h << 5) + h + str.charCodeAt(i)) >>> 0;
  return h.toString(36);
}

function CategoryBadge({ cat, lang }) {
  const color = CAT_COLOR[cat] || '#8B5CF6';
  return (
    <span className="inline-flex items-center gap-1 rounded-full px-2 py-1 text-[9.5px] font-black"
      style={{ background: `${color}22`, border: `1px solid ${color}55`, color }}>
      <span className="w-1.5 h-1.5 rounded-full" style={{ background: color }} />
      {newsCategoryLabel(cat, lang)}
    </span>
  );
}

function NewsCard({ a, index }) {
  const navigate = useNavigate();
  const { t, lang } = useLang();
  const [imgOk, setImgOk] = useState(!!a.image_url);
  const [trailerOpen, setTrailerOpen] = useState(false);
  const [trailer, setTrailer] = useState(null);
  const [trailerBusy, setTrailerBusy] = useState(false);
  const color = CAT_COLOR[a.category] || '#8B5CF6';
  const promo = isPromoNews(a);
  const official = getNewsOfficialUrl(a);
  const work = a.work?.malId ? a.work : null;

  const openTrailer = async (event) => {
    event.preventDefault();
    event.stopPropagation();
    if (trailerBusy) return;
    setTrailerBusy(true);
    const found = trailer || await getNewsTrailer(a);
    setTrailerBusy(false);
    if (found?.youtubeId) {
      setTrailer(found);
      setTrailerOpen(true);
    } else {
      navigate(`/news/${articleKey(a)}`);
    }
  };

  const openOfficial = (event) => {
    event.preventDefault();
    event.stopPropagation();
    window.open(official, '_blank', 'noopener,noreferrer');
  };

  const openWork = (event) => {
    event.preventDefault();
    event.stopPropagation();
    navigate(`/discover/${work.type === 'manga' ? 'manga' : 'anime'}/${work.malId}`);
  };

  return (
    <>
      <motion.button
        whileTap={{ scale: 0.985 }}
        onClick={() => navigate(`/news/${articleKey(a)}`)}
        className={`group block w-full overflow-hidden rounded-2xl bg-[#11151b] border border-white/[0.07] text-right transition-colors hover:border-white/[0.16] ${index < 12 ? 'zord-card-in' : 'zord-card-fade'}`}
        style={index < 12 ? { animationDelay: `${Math.min(index * 0.035, 0.32)}s` } : undefined}
      >
        <div className="relative w-full overflow-hidden bg-black" style={{ aspectRatio: '16/9' }}>
          {imgOk ? (
            <img decoding="async" src={a.image_url} alt="" loading="lazy" referrerPolicy="no-referrer"
              onError={() => setImgOk(false)}
              className="absolute inset-0 w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.04]" />
          ) : (
            <div className="absolute inset-0 flex items-center justify-center" style={{ background: `linear-gradient(135deg, ${color}33, #11151b)` }}>
              <Newspaper size={34} style={{ color }} className="opacity-70" />
            </div>
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-black/65 via-transparent to-transparent" />
          <div className="absolute top-2.5 right-2.5"><CategoryBadge cat={a.category} lang={lang} /></div>
          {promo ? (
            <span role="button" tabIndex={0} onClick={openTrailer}
              onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') openTrailer(event); }}
              className="absolute bottom-2.5 left-2.5 z-[2] inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-black/75 px-2.5 py-1.5 text-[10px] font-black text-white backdrop-blur-md active:scale-95">
              {trailerBusy ? <RefreshCw size={11} className="animate-spin" /> : <PlayCircle size={12} fill="rgba(255,255,255,0.18)" />}
              {lang === 'en' ? 'Watch trailer' : 'شاهد الإعلان'}
            </span>
          ) : null}
        </div>
        <div className="px-3.5 pt-3 pb-3.5">
          <h2 className="text-[13.5px] font-black text-white leading-[1.65] line-clamp-2" dir="auto">{newsHeadline(a, lang)}</h2>
          {newsSummary(a, lang) && <p className="mt-1.5 text-[11px] leading-relaxed text-white/45 line-clamp-2" dir="auto">{newsSummary(a, lang)}</p>}
          {(official || work) ? (
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {work ? (
                <span role="button" tabIndex={0} onClick={openWork}
                  onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') openWork(event); }}
                  className="inline-flex items-center gap-1 rounded-full border border-primary/25 bg-primary/10 px-2 py-1 text-[9.5px] font-black text-primary">
                  <BookOpen size={9} /> {lang === 'en' ? 'Work page' : 'صفحة العمل'}
                </span>
              ) : null}
              {official ? (
                <span role="button" tabIndex={0} onClick={openOfficial}
                  onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') openOfficial(event); }}
                  className="inline-flex items-center gap-1 rounded-full border border-emerald-400/25 bg-emerald-400/10 px-2 py-1 text-[9.5px] font-black text-emerald-300">
                  {a.category === 'ألعاب' || a.category === 'games' ? <Gamepad2 size={9} /> : <ExternalLink size={9} />}
                  {a.category === 'ألعاب' || a.category === 'games'
                    ? (lang === 'en' ? 'Official game' : 'موقع اللعبة')
                    : (lang === 'en' ? 'Official site' : 'الموقع الرسمي')}
                </span>
              ) : null}
            </div>
          ) : null}
          <div className="mt-3 flex items-center gap-1.5 text-[10px] text-white/35">
            {a.source_name && <span className="truncate max-w-[45%] font-bold text-white/50">{a.source_name}</span>}
            {a.source_name && <span className="opacity-40">•</span>}
            <Clock3 size={10} className="flex-shrink-0" />
            <span className="flex-shrink-0">{timeAgo(a.published_at, t, lang)}</span>
            <ArrowUpRight size={12} className="ms-auto opacity-0 group-hover:opacity-60 transition-opacity" />
          </div>
        </div>
      </motion.button>
      <TrailerModal open={trailerOpen} onClose={() => setTrailerOpen(false)} youtubeId={trailer?.youtubeId} title={newsHeadline(a, lang)} />
    </>
  );
}

function FeaturedCard({ a }) {
  const navigate = useNavigate();
  const { t, lang } = useLang();
  const [imgOk, setImgOk] = useState(!!a.image_url);
  const [trailerOpen, setTrailerOpen] = useState(false);
  const [trailer, setTrailer] = useState(null);
  const [trailerBusy, setTrailerBusy] = useState(false);
  const color = CAT_COLOR[a.category] || '#8B5CF6';
  const promo = isPromoNews(a);
  const play = async (event) => {
    event.preventDefault();
    event.stopPropagation();
    if (trailerBusy) return;
    setTrailerBusy(true);
    const found = trailer || await getNewsTrailer(a);
    setTrailerBusy(false);
    if (found?.youtubeId) { setTrailer(found); setTrailerOpen(true); }
    else navigate(`/news/${articleKey(a)}`);
  };
  return (
    <>
    <motion.button
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
      whileTap={{ scale: 0.99 }}
      onClick={() => navigate(`/news/${articleKey(a)}`)}
      className="relative block w-full overflow-hidden rounded-3xl border border-white/[0.09] text-right"
      style={{ minHeight: 300, background: '#11151b' }}
    >
      {imgOk ? (
        <img decoding="async" src={a.image_url} alt="" referrerPolicy="no-referrer"
          onError={() => setImgOk(false)}
          className="absolute inset-0 w-full h-full object-cover" />
      ) : (
        <div className="absolute inset-0" style={{ background: `linear-gradient(135deg, ${color}44, #0b0d12 70%)` }} />
      )}
      <div className="absolute inset-0" style={{ background: 'linear-gradient(to top, rgba(0,0,0,.96) 0%, rgba(0,0,0,.5) 48%, rgba(0,0,0,.05) 100%)' }} />
      <div className="relative flex min-h-[300px] flex-col justify-end p-4 sm:p-5">
        <div className="flex items-center gap-2 mb-2">
          <span className="inline-flex items-center gap-1 rounded-full px-2 py-1 text-[9.5px] font-black text-white"
            style={{ background: color }}>
            <Sparkles size={10} /> {t('news.featured')}
          </span>
          <CategoryBadge cat={a.category} lang={lang} />
        </div>
        <h2 className="text-[19px] sm:text-[23px] font-black leading-[1.45] text-white line-clamp-3" dir="auto">{newsHeadline(a, lang)}</h2>
        {newsSummary(a, lang) && <p className="mt-2 text-[11.5px] leading-relaxed text-white/65 line-clamp-2" dir="auto">{newsSummary(a, lang)}</p>}
        <div className="mt-3 flex items-center gap-2 text-[10.5px] text-white/55">
          {a.source_name && <span className="font-bold text-white/75">{a.source_name}</span>}
          <span className="opacity-40">•</span>
          <Clock3 size={11} />
          <span>{timeAgo(a.published_at, t, lang)}</span>
          {promo ? (
            <span role="button" tabIndex={0} onClick={play}
              onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') play(event); }}
              className="ms-auto inline-flex items-center gap-1 rounded-full border border-primary/30 bg-primary/15 px-2.5 py-1 text-[10px] font-black text-primary">
              {trailerBusy ? <RefreshCw size={11} className="animate-spin" /> : <PlayCircle size={11} />}
              {lang === 'en' ? 'Trailer' : 'الإعلان'}
            </span>
          ) : null}
          <span className={`${promo ? '' : 'ms-auto '}inline-flex items-center gap-1 rounded-full bg-white/10 border border-white/15 px-2.5 py-1 text-[10px] font-black text-white`}>
            {t('news.readMore')} <ArrowUpRight size={11} />
          </span>
        </div>
      </div>
    </motion.button>
    <TrailerModal open={trailerOpen} onClose={() => setTrailerOpen(false)} youtubeId={trailer?.youtubeId} title={newsHeadline(a, lang)} />
    </>
  );
}

export const NEWS_CACHE_KEY = CACHE_KEY;
export { timeAgo, CAT_COLOR };

export default function News() {
  const { t, dir, lang } = useLang();
  const cached = readCache();
  const [data, setData] = useState(cached);
  const [loading, setLoading] = useState(!cached);
  const [error, setError] = useState(null);
  const [cat, setCat] = useState(() => {
    try { const c = sessionStorage.getItem(CAT_KEY); return CATEGORIES.includes(c) ? c : 'الكل'; } catch { return 'الكل'; }
  });
  const [q, setQ] = useState('');
  const [shown, setShown] = useState(12);
  const sentinel = useRef(null);

  useScrollRestoration('news');

  const load = async (force = false) => {
    setError(null);
    if (force || !data) setLoading(true);
    try {
      const r = await fetch(`${DATA_URL}?v=${Date.now()}`, { cache: 'no-store' });
      if (!r.ok) throw new Error(String(r.status));
      const j = await r.json();
      setData(j);
      try { sessionStorage.setItem(CACHE_KEY, JSON.stringify(j)); } catch { /* full */ }
      return true;
    } catch {
      setError(t('news.loadFailed'));
      return false;
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);
  useEffect(() => { try { sessionStorage.setItem(CAT_KEY, cat); } catch { /* ignore */ } }, [cat]);

  const visibleArticles = useMemo(() => (data?.articles || [])
    .filter(a => a.image_url && !isBlockedStorageItem({ title: `${a.headline} ${a.headline_en || ''}`, genre: `${a.summary} ${a.summary_en || ''}` })), [data]);

  const articles = useMemo(() => {
    const all = visibleArticles.slice().sort((a, b) => String(b.published_at || '').localeCompare(String(a.published_at || '')));
    const needle = q.trim().toLowerCase();
    return all.filter((a) => {
      if (cat !== 'الكل' && a.category !== cat) return false;
      if (!needle) return true;
      return `${a.headline} ${a.summary} ${a.headline_en || ''} ${a.summary_en || ''} ${a.source_name}`.toLowerCase().includes(needle);
    });
  }, [visibleArticles, cat, q]);

  useEffect(() => { setShown(12); }, [cat, q]);
  useEffect(() => {
    const el = sentinel.current;
    if (!el) return;
    const ob = new IntersectionObserver((es) => { if (es[0].isIntersecting) setShown(n => n + 12); }, { rootMargin: '800px' });
    ob.observe(el);
    return () => ob.disconnect();
  });

  const counts = useMemo(() => {
    const c = { 'الكل': visibleArticles.length };
    visibleArticles.forEach((a) => { c[a.category] = (c[a.category] || 0) + 1; });
    return c;
  }, [visibleArticles]);

  const featured = cat === 'الكل' && !q.trim() ? articles[0] : null;
  const rest = featured ? articles.slice(1) : articles;

  return (
    <div className="min-h-screen pb-28 lg:pb-10" dir={dir}>
      <div className="sticky top-header-safe z-30 sticky-bar">
        <div className="page-x pt-2.5 pb-2">
          <div className="flex items-center gap-2">
            <label className="flex flex-1 min-w-0 items-center gap-2 h-10 rounded-2xl bg-[#15171d] border border-white/[0.08] px-3 focus-within:border-primary/50 transition-colors">
              <Search size={15} className="text-white/40 flex-shrink-0" />
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder={lang === 'en' ? 'Search news…' : 'ابحث في الأخبار…'}
                className="flex-1 min-w-0 bg-transparent outline-none text-xs text-white placeholder:text-white/30"
                dir={dir}
              />
              {q && (
                <button type="button" onClick={() => setQ('')} aria-label={t('news.clearSearch')} className="text-white/35 hover:text-white/70">
                  <X size={14} />
                </button>
              )}
            </label>
            <button type="button" onClick={() => load(true)} aria-label={t('news.refresh')}
              className="w-10 h-10 rounded-2xl bg-[#15171d] border border-white/[0.08] text-white/55 flex items-center justify-center active:scale-95 transition-transform">
              <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
            </button>
          </div>
          <div className="mt-2 flex gap-1.5 overflow-x-auto scrollbar-hide pb-0.5">
            {CATEGORIES.filter(c => c === 'الكل' || counts[c]).map((c) => {
              const active = cat === c;
              const color = CAT_COLOR[c] || 'rgb(var(--neon-rgb))';
              return (
                <button key={c} onClick={() => setCat(c)}
                  className={`relative flex-shrink-0 px-3.5 py-1.5 rounded-full text-[11px] font-bold border transition-colors ${active ? 'border-transparent text-white' : 'border-white/[0.07] text-white/45 bg-[#141414]'}`}>
                  {active && (
                    <motion.span layoutId="news-cat" transition={indicatorTransition}
                      className="absolute inset-0 rounded-full" style={{ background: `${CAT_COLOR[c] || '#39FF14'}2b`, border: `1px solid ${color}` }} />
                  )}
                  <span className="relative">{categoryLabel(c, t)}{counts[c] ? <span className="opacity-60"> ({counts[c]})</span> : null}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <div className="page-x py-4">
        {loading && !data ? (
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="rounded-2xl bg-[#111] border border-white/[0.06] overflow-hidden">
                <div className="bg-muted/20 animate-pulse" style={{ aspectRatio: '16/9' }} />
                <div className="p-4 space-y-2">
                  <div className="h-3 w-16 rounded bg-muted/25 animate-pulse" />
                  <div className="h-4 w-11/12 rounded bg-muted/25 animate-pulse" />
                  <div className="h-3 w-full rounded bg-muted/15 animate-pulse" />
                  <div className="h-3 w-4/5 rounded bg-muted/15 animate-pulse" />
                </div>
              </div>
            ))}
          </div>
        ) : error && !data ? (
          <div className="flex flex-col items-center justify-center py-20 gap-3 text-center">
            <Newspaper size={36} className="text-muted-foreground/30" />
            <p className="text-sm text-muted-foreground">{error}</p>
            <ErrorDetails details={error} context={{ source: 'News' }} compact />
            <AutoRetry
              id="news:feed"
              onRetry={() => load(true)}
              reason={t('autoRetry.reasonNetwork')}
              maxAttempts={3}
              className="items-center text-center max-w-sm"
            />
          </div>
        ) : articles.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 gap-2 text-center">
            <Newspaper size={36} className="text-muted-foreground/30" />
            <p className="text-sm text-muted-foreground">{q ? t('news.noSearchResults') : t('news.noCategoryResults')}</p>
            {q && <button onClick={() => setQ('')} className="mt-2 text-[11px] font-bold text-primary">{t('news.clearSearch')}</button>}
          </div>
        ) : (
          <div className="space-y-4">
            {featured && <FeaturedCard a={featured} />}
            <div className="flex items-center justify-between gap-2 pt-1">
              <h3 className="text-[13px] font-black text-white">
                {featured ? t('news.latest') : categoryLabel(cat, t)}
                <span className="ms-1.5 text-[10px] font-bold text-white/30">({articles.length})</span>
              </h3>
              {q && <span className="text-[10px] text-white/35">{t('news.searchFor')} «{q}»</span>}
            </div>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {rest.slice(0, shown).map((a, i) => <NewsCard key={a.source_url || i} a={a} index={i % 12} />)}
            </div>
          </div>
        )}
        <div ref={sentinel} className="h-6" />
      </div>
    </div>
  );
}
