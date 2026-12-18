import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Newspaper } from 'lucide-react';
import { indicatorTransition } from '@/lib/motion';
import { useScrollRestoration } from '@/hooks/useScrollRestoration';
import { isBlockedStorageItem } from '@/lib/contentFilter';
import { useLang } from '@/lib/i18n';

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

// Default `tr` (Arabic, matching the original strings) keeps every
// existing caller working unchanged; pass useLang()'s `t` to translate.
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

// Category is the internal matching key (never translate -- matches
// article.category from the news feed); this only maps it to a display label.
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
  // short stable id from the article URL
  let h = 5381;
  const str = String(a?.source_url || a?.headline || '');
  for (let i = 0; i < str.length; i++) h = ((h << 5) + h + str.charCodeAt(i)) >>> 0;
  return h.toString(36);
}

function NewsCard({ a, index }) {
  const navigate = useNavigate();
  const { t, lang } = useLang();
  const [imgOk, setImgOk] = useState(!!a.image_url);
  const color = CAT_COLOR[a.category] || '#8B5CF6';
  return (
    <motion.button
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25, delay: Math.min(index, 8) * 0.03 }}
      onClick={() => navigate(`/news/${articleKey(a)}`)}
      className="block w-full text-right rounded-2xl overflow-hidden bg-[#13161b] border border-white/[0.05] active:scale-[0.99] transition-transform"
    >
      {imgOk ? (
        <div className="relative w-full bg-black" style={{ aspectRatio: '2/1' }}>
          <img decoding="async" src={a.image_url} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setImgOk(false)} className="absolute inset-0 w-full h-full object-contain" />
        </div>
      ) : (
        <div className="relative w-full flex items-center justify-center" style={{ aspectRatio: '3/1', background: `linear-gradient(135deg, ${color}33, #13161b)` }}>
          <Newspaper size={34} style={{ color }} className="opacity-70" />
        </div>
      )}
      <div className="px-4 pt-3 pb-3">
        <h2 className="text-[13.5px] font-bold text-white leading-[1.7]" dir="auto">{a.headline}</h2>
        <p className="mt-2 text-[10.5px] text-white/45">{timeAgo(a.published_at, t, lang)}</p>
      </div>
    </motion.button>
  );
}

export const NEWS_CACHE_KEY = CACHE_KEY;
export { timeAgo, CAT_COLOR };

export default function News() {
  const { t, dir } = useLang();
  const cached = readCache();
  const [data, setData] = useState(cached);
  const [loading, setLoading] = useState(!cached);
  const [error, setError] = useState(null);
  const [cat, setCat] = useState(() => {
    try { const c = sessionStorage.getItem(CAT_KEY); return CATEGORIES.includes(c) ? c : 'الكل'; } catch { return 'الكل'; }
  });
  const q = '';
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
    } catch {
      setError(t('news.loadFailed'));
    } finally {
      setLoading(false);
    }
  };

   
  useEffect(() => { load(); }, []);
  useEffect(() => { try { sessionStorage.setItem(CAT_KEY, cat); } catch { /* ignore */ } }, [cat]);

  const visibleArticles = useMemo(() => (data?.articles || [])
    .filter(a => a.image_url && !isBlockedStorageItem({ title: a.headline, genre: a.summary })), [data]);

  const articles = useMemo(() => {
    const all = visibleArticles.slice().sort((a, b) => String(b.published_at || '').localeCompare(String(a.published_at || '')));
    const needle = q.trim().toLowerCase();
    return all.filter((a) => {
      if (cat !== 'الكل' && a.category !== cat) return false;
      if (!needle) return true;
      return `${a.headline} ${a.summary} ${a.source_name}`.toLowerCase().includes(needle);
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

  return (
    <div className="min-h-screen pb-28 lg:pb-10" dir={dir}>
      <div className="sticky top-header-safe z-30 sticky-bar">
        <div className="page-x flex gap-1.5 py-2.5 overflow-x-auto scrollbar-hide">
          {CATEGORIES.filter(c => c === 'الكل' || counts[c]).map((c) => {
            const active = cat === c;
            const color = CAT_COLOR[c] || 'rgb(var(--neon-rgb))';
            return (
              <button key={c} onClick={() => setCat(c)}
                className={`relative flex-shrink-0 px-3.5 py-1.5 rounded-full text-[11px] font-bold border transition-colors ${active ? 'border-transparent text-white' : 'border-white/[0.07] text-muted-foreground bg-[#141414]'}`}>
                {active && (
                  <motion.span layoutId="news-cat" transition={indicatorTransition}
                    className="absolute inset-0 rounded-full" style={{ background: `${CAT_COLOR[c] || '#39FF14'}33`, border: `1px solid ${color}` }} />
                )}
                <span className="relative">{categoryLabel(c, t)}{counts[c] ? <span className="opacity-60"> ({counts[c]})</span> : null}</span>
              </button>
            );
          })}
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
            <button onClick={() => load(true)} className="px-4 py-2 rounded-xl bg-primary/15 text-primary text-xs font-bold border border-primary/30">{t('news.retry')}</button>
          </div>
        ) : articles.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 gap-2 text-center">
            <Newspaper size={36} className="text-muted-foreground/30" />
            <p className="text-sm text-muted-foreground">{q ? t('news.noSearchResults') : t('news.noCategoryResults')}</p>
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {articles.slice(0, shown).map((a, i) => <NewsCard key={a.source_url || i} a={a} index={i % 12} />)}
          </div>
        )}
        <div ref={sentinel} className="h-6" />
      </div>
    </div>
  );
}
