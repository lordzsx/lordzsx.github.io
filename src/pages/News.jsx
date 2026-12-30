import { Fragment } from 'react';
import { freshOnly, dayLabel } from '@/lib/newsDays';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Newspaper, Search, X, RefreshCw, PlayCircle, ExternalLink, Gamepad2, BookOpen } from 'lucide-react';
import { indicatorTransition } from '@/lib/motion';
import { useScrollRestoration } from '@/hooks/useScrollRestoration';
import { isBlockedStorageItem } from '@/lib/contentFilter';
import { useLang } from '@/lib/i18n';
import AutoRetry from '../components/AutoRetry';
import ErrorDetails from '../components/diagnostics/ErrorDetails';
import TrailerModal from '@/components/TrailerModal';
import ZordSeam from '@/components/news/ZordSeam';
import SpecialsStrip from '@/components/news/SpecialsStrip';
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

// Works announced by AniList/MAL come with a book cover, the rest with a wide photo.
const isCoverImage = (url) => /\/cover\/|cdn\.myanimelist\.net\/images\/(anime|manga)\//.test(String(url || ''));

function CategoryTab({ cat, lang }) {
  return (
    <span className="vol-tab" style={{ background: CAT_COLOR[cat] || '#7c3aed' }}>
      <span>{newsCategoryLabel(cat, lang)}</span>
    </span>
  );
}

/** The picture of a news item: a whole volume on a stand, or a full-bleed photo. */
function NewsPicture({ a, eager = false }) {
  const [ok, setOk] = useState(!!a.image_url);
  if (!ok) {
    return (
      <span className="absolute inset-0 grid place-items-center bg-muted">
        <Newspaper size={34} className="text-muted-foreground/50" />
      </span>
    );
  }
  if (isCoverImage(a.image_url)) {
    return (
      <span className="stand">
        <img decoding="async" src={a.image_url} alt="" loading={eager ? undefined : 'lazy'} referrerPolicy="no-referrer" onError={() => setOk(false)} />
        <span className="vol">
          <img decoding="async" src={a.image_url} alt="" loading={eager ? undefined : 'lazy'} referrerPolicy="no-referrer" />
        </span>
      </span>
    );
  }
  return (
    <img decoding="async" src={a.image_url} alt="" loading={eager ? undefined : 'lazy'} referrerPolicy="no-referrer"
      onError={() => setOk(false)} className="absolute inset-0 h-full w-full object-cover" />
  );
}

function NewsCard({ a, index }) {
  const navigate = useNavigate();
  const { t, lang } = useLang();
  const [trailerOpen, setTrailerOpen] = useState(false);
  const [trailer, setTrailer] = useState(null);
  const [trailerBusy, setTrailerBusy] = useState(false);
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
      <button
        type="button"
        onClick={() => navigate(`/news/${articleKey(a)}`)}
        className={`slip group !flex h-full flex-col ${index < 12 ? 'zord-card-in' : 'zord-card-fade'}`}
        style={index < 12 ? { animationDelay: `${Math.min(index * 0.035, 0.32)}s` } : undefined}
      >
        <div className="relative aspect-video w-full flex-shrink-0 overflow-hidden bg-muted">
          <NewsPicture a={a} />
          <ZordSeam />
          <CategoryTab cat={a.category} lang={lang} />
          {promo ? (
            <span role="button" tabIndex={0} onClick={openTrailer}
              onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') openTrailer(event); }}
              className="absolute bottom-2.5 start-3 z-[5] inline-flex min-h-[32px] items-center gap-1.5 rounded-full bg-black/80 px-3 text-[11px] font-extrabold text-white active:scale-95">
              {trailerBusy ? <RefreshCw size={11} className="animate-spin" /> : <PlayCircle size={12} fill="rgba(255,255,255,0.18)" />}
              {lang === 'en' ? 'Watch trailer' : 'شاهد الإعلان'}
            </span>
          ) : null}
        </div>
        <div className="flex w-full flex-1 flex-col px-3.5 pb-3 pt-3">
          <h2 className="text-[14.5px] font-extrabold leading-[1.6] text-foreground line-clamp-2" dir="auto">{newsHeadline(a, lang)}</h2>
          {newsSummary(a, lang) && <p className="mt-1 text-[12px] leading-relaxed text-muted-foreground line-clamp-2" dir="auto">{newsSummary(a, lang)}</p>}
          {(official || work) ? (
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {work ? (
                <span role="button" tabIndex={0} onClick={openWork}
                  onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') openWork(event); }}
                  className="inline-flex min-h-[30px] items-center gap-1.5 rounded-full border border-primary/40 px-3 text-[11px] font-bold text-primary">
                  <BookOpen size={9} /> {lang === 'en' ? 'Work page' : 'صفحة العمل'}
                </span>
              ) : null}
              {official ? (
                <span role="button" tabIndex={0} onClick={openOfficial}
                  onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') openOfficial(event); }}
                  className="inline-flex min-h-[30px] items-center gap-1.5 rounded-full border border-border px-3 text-[11px] font-bold text-foreground/80">
                  {a.category === 'ألعاب' || a.category === 'games' ? <Gamepad2 size={9} /> : <ExternalLink size={9} />}
                  {a.category === 'ألعاب' || a.category === 'games'
                    ? (lang === 'en' ? 'Official game' : 'موقع اللعبة')
                    : (lang === 'en' ? 'Official site' : 'الموقع الرسمي')}
                </span>
              ) : null}
            </div>
          ) : null}
          <div className="mt-auto flex items-center gap-3 pt-3 text-[11px] text-muted-foreground">
            {a.source_name && <span className="min-w-0 truncate font-bold text-foreground/70">{a.source_name}</span>}
            <span className="flex-shrink-0">{timeAgo(a.published_at, t, lang)}</span>
          </div>
        </div>
      </button>
      <TrailerModal open={trailerOpen} onClose={() => setTrailerOpen(false)} youtubeId={trailer?.youtubeId} title={newsHeadline(a, lang)} />
    </>
  );
}

function FeaturedCard({ a }) {
  const navigate = useNavigate();
  const { t, lang } = useLang();
  const [trailerOpen, setTrailerOpen] = useState(false);
  const [trailer, setTrailer] = useState(null);
  const [trailerBusy, setTrailerBusy] = useState(false);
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
    <button
      type="button"
      onClick={() => navigate(`/news/${articleKey(a)}`)}
      className="slip lg:!grid lg:grid-cols-[1.35fr_1fr]"
    >
      <div className="relative aspect-video w-full overflow-hidden bg-muted lg:min-h-[320px]">
        <NewsPicture a={a} eager />
        <ZordSeam />
        <CategoryTab cat={a.category} lang={lang} />
      </div>
      <div className="flex w-full flex-col justify-center p-4 lg:p-7">
        <h2 className="text-[20px] font-black leading-[1.5] text-foreground line-clamp-3 lg:text-[26px]" dir="auto">{newsHeadline(a, lang)}</h2>
        {newsSummary(a, lang) && <p className="mt-2 text-[13px] leading-relaxed text-muted-foreground line-clamp-3" dir="auto">{newsSummary(a, lang)}</p>}
        <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-2 text-[11.5px] text-muted-foreground">
          {a.source_name && <span className="font-bold text-foreground/70">{a.source_name}</span>}
          <span>{timeAgo(a.published_at, t, lang)}</span>
          {promo ? (
            <span role="button" tabIndex={0} onClick={play}
              onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') play(event); }}
              className="ms-auto inline-flex min-h-[36px] items-center gap-1.5 rounded-full bg-primary px-4 text-[12px] font-extrabold text-primary-foreground active:scale-95">
              {trailerBusy ? <RefreshCw size={13} className="animate-spin" /> : <PlayCircle size={14} />}
              {lang === 'en' ? 'Watch trailer' : 'شاهد الإعلان'}
            </span>
          ) : null}
        </div>
      </div>
    </button>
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
    const all = freshOnly(visibleArticles.slice().sort((a, b) => String(b.published_at || '').localeCompare(String(a.published_at || ''))));
    const needle = q.trim().toLowerCase();
    const seen = new Set();
    return all.filter((a) => {
      // The same story published twice shows once (newest first).
      const id = String(a.headline || '').replace(/[^\p{L}\p{N}]+/gu, '').toLowerCase();
      if (id && seen.has(id)) return false;
      seen.add(id);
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
                      className="absolute inset-0 rounded-full" style={{ background: `color-mix(in srgb, ${color} 17%, transparent)`, border: `1px solid ${color}` }} />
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
              <div key={i} className="slip">
                <div className="shimmer" style={{ aspectRatio: '16/9' }} />
                <div className="p-4 space-y-2">
                  <div className="h-3 w-16 rounded shimmer" />
                  <div className="h-4 w-11/12 rounded shimmer" />
                  <div className="h-3 w-full rounded shimmer" />
                  <div className="h-3 w-4/5 rounded shimmer" />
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
            {featured && <SpecialsStrip />}
            <div className="flex items-center justify-between gap-2 pt-1">
              <h3 className="text-[13px] font-black text-white">
                {featured ? t('news.latest') : categoryLabel(cat, t)}
                <span className="ms-1.5 text-[10px] font-bold text-white/30">({articles.length})</span>
              </h3>
              {q && <span className="text-[10px] text-white/35">{t('news.searchFor')} «{q}»</span>}
            </div>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {rest.slice(0, shown).map((a, i) => (
                <Fragment key={a.source_url || i}>
                  {(i === 0 || dayLabel(a.published_at, lang) !== dayLabel(rest[i - 1].published_at, lang)) && (
                    <h4 className="col-span-full flex items-center gap-2 pt-1 text-[13px] font-black text-primary">
                      {dayLabel(a.published_at, lang)}<span className="h-px flex-1 bg-border" />
                    </h4>
                  )}
                  <NewsCard a={a} index={i % 12} />
                </Fragment>
              ))}
            </div>
          </div>
        )}
        <div ref={sentinel} className="h-6" />
      </div>
    </div>
  );
}
