import { useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { Newspaper, RefreshCw, Search, ExternalLink, X, Clock3 } from 'lucide-react';
import { indicatorTransition } from '@/lib/motion';
import { useScrollRestoration } from '@/hooks/useScrollRestoration';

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

function timeAgo(iso) {
  const t = Date.parse(iso || '');
  if (!t) return '';
  const s = Math.max(0, (Date.now() - t) / 1000);
  if (s < 60) return 'الآن';
  const m = Math.floor(s / 60);
  if (m < 60) return `قبل ${m} دقيقة`;
  const h = Math.floor(m / 60);
  if (h < 24) return h === 1 ? 'قبل ساعة' : h === 2 ? 'قبل ساعتين' : `قبل ${h} ساعات`;
  const d = Math.floor(h / 24);
  if (d < 30) return d === 1 ? 'أمس' : d === 2 ? 'قبل يومين' : `قبل ${d} أيام`;
  return new Date(t).toLocaleDateString('ar-SA-u-nu-latn', { day: 'numeric', month: 'short', year: 'numeric' });
}

function readCache() {
  try { return JSON.parse(sessionStorage.getItem(CACHE_KEY) || 'null'); } catch { return null; }
}

function NewsCard({ a, index }) {
  const [open, setOpen] = useState(false);
  const [imgOk, setImgOk] = useState(!!a.image_url);
  const color = CAT_COLOR[a.category] || '#8B5CF6';
  const long = (a.summary || '').length > 160;
  return (
    <motion.article
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25, delay: Math.min(index, 8) * 0.03 }}
      className="rounded-2xl overflow-hidden bg-[#111] border border-white/[0.06]"
    >
      {imgOk ? (
        <div className="relative w-full bg-black" style={{ aspectRatio: '16/9' }}>
          <img src={a.image_url} alt="" loading="lazy" referrerPolicy="no-referrer"
            onError={() => setImgOk(false)} className="absolute inset-0 w-full h-full object-cover" />
          <div className="absolute inset-0 bg-gradient-to-t from-[#111] via-transparent to-transparent" />
        </div>
      ) : (
        <div className="h-1.5 w-full" style={{ background: `linear-gradient(90deg, ${color}, transparent)` }} />
      )}
      <div className="p-4">
        <div className="flex items-center gap-2 mb-2">
          <span className="text-[10px] font-black px-2 py-0.5 rounded-full" style={{ background: `${color}22`, color, border: `1px solid ${color}55` }}>
            {a.category || 'أنمي'}
          </span>
          <span className="flex items-center gap-1 text-[10px] text-muted-foreground">
            <Clock3 size={10} /> {timeAgo(a.published_at)}
          </span>
        </div>
        <h2 className="text-[15px] font-black text-white leading-snug mb-2" dir="auto">{a.headline}</h2>
        {a.summary && (
          <p className={`text-[13px] leading-6 text-white/70 ${open ? '' : 'line-clamp-3'}`} dir="auto">{a.summary}</p>
        )}
        <div className="flex items-center justify-between gap-3 mt-3">
          {long ? (
            <button onClick={() => setOpen((v) => !v)} className="text-[11px] font-bold text-primary">
              {open ? 'عرض أقل' : 'اقرأ المزيد'}
            </button>
          ) : <span />}
          {a.source_url && (
            <a href={a.source_url} target="_blank" rel="noopener noreferrer"
              className="flex items-center gap-1 text-[11px] font-bold text-muted-foreground hover:text-white transition-colors">
              {a.source_name || 'المصدر'} <ExternalLink size={11} />
            </a>
          )}
        </div>
      </div>
    </motion.article>
  );
}

export default function News() {
  const cached = readCache();
  const [data, setData] = useState(cached);
  const [loading, setLoading] = useState(!cached);
  const [error, setError] = useState(null);
  const [cat, setCat] = useState(() => {
    try { const c = sessionStorage.getItem(CAT_KEY); return CATEGORIES.includes(c) ? c : 'الكل'; } catch { return 'الكل'; }
  });
  const [q, setQ] = useState('');
  const [showSearch, setShowSearch] = useState(false);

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
      setError('تعذّر تحميل الأخبار. تحقق من الاتصال ثم حاول مجدداً.');
    } finally {
      setLoading(false);
    }
  };

  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { load(); }, []);
  useEffect(() => { try { sessionStorage.setItem(CAT_KEY, cat); } catch { /* ignore */ } }, [cat]);

  const articles = useMemo(() => {
    const all = [...(data?.articles || [])].sort((a, b) => String(b.published_at || '').localeCompare(String(a.published_at || '')));
    const needle = q.trim().toLowerCase();
    return all.filter((a) => {
      if (cat !== 'الكل' && a.category !== cat) return false;
      if (!needle) return true;
      return `${a.headline} ${a.summary} ${a.source_name}`.toLowerCase().includes(needle);
    });
  }, [data, cat, q]);

  const counts = useMemo(() => {
    const c = { 'الكل': data?.articles?.length || 0 };
    (data?.articles || []).forEach((a) => { c[a.category] = (c[a.category] || 0) + 1; });
    return c;
  }, [data]);

  return (
    <div className="min-h-screen pb-28 lg:pb-10" dir="rtl">
      <div className="sticky top-header-safe z-30 sticky-bar">
        <div className="page-x flex items-center justify-between gap-3 pt-3">
          <div className="flex items-center gap-2 min-w-0">
            <span className="w-8 h-8 rounded-xl bg-primary/15 text-primary flex items-center justify-center flex-shrink-0">
              <Newspaper size={16} />
            </span>
            <div className="min-w-0">
              <h1 className="text-base font-black text-white leading-tight">الأخبار</h1>
              <p className="text-[10px] text-muted-foreground truncate">
                {data?.last_updated ? `آخر تحديث ${timeAgo(data.last_updated)} • تُحدَّث كل 3 ساعات` : 'أخبار الأنمي والمانغا بالعربية'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            <button onClick={() => setShowSearch((v) => !v)} aria-label="بحث"
              className={`w-9 h-9 rounded-xl flex items-center justify-center border transition-colors ${showSearch ? 'bg-primary/15 border-primary/40 text-primary' : 'bg-[#141414] border-white/[0.07] text-muted-foreground'}`}>
              <Search size={15} />
            </button>
            <button onClick={() => load(true)} aria-label="تحديث"
              className="w-9 h-9 rounded-xl flex items-center justify-center border bg-[#141414] border-white/[0.07] text-muted-foreground active:scale-95">
              <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
            </button>
          </div>
        </div>

        {showSearch && (
          <div className="page-x pt-2.5">
            <div className="flex items-center gap-2 h-10 px-3 rounded-xl bg-[#141414] border border-white/[0.07]">
              <Search size={14} className="text-muted-foreground flex-shrink-0" />
              <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="ابحث في الأخبار…"
                className="flex-1 min-w-0 bg-transparent outline-none text-sm text-white placeholder:text-muted-foreground/60" />
              {q && <button onClick={() => setQ('')} aria-label="مسح"><X size={14} className="text-muted-foreground" /></button>}
            </div>
          </div>
        )}

        <div className="page-x flex gap-1.5 py-2.5 overflow-x-auto scrollbar-hide">
          {CATEGORIES.map((c) => {
            const active = cat === c;
            const color = CAT_COLOR[c] || 'rgb(var(--neon-rgb))';
            return (
              <button key={c} onClick={() => setCat(c)}
                className={`relative flex-shrink-0 px-3.5 py-1.5 rounded-full text-[11px] font-bold border transition-colors ${active ? 'border-transparent text-white' : 'border-white/[0.07] text-muted-foreground bg-[#141414]'}`}>
                {active && (
                  <motion.span layoutId="news-cat" transition={indicatorTransition}
                    className="absolute inset-0 rounded-full" style={{ background: `${CAT_COLOR[c] || '#39FF14'}33`, border: `1px solid ${color}` }} />
                )}
                <span className="relative">{c}{counts[c] ? <span className="opacity-60"> ({counts[c]})</span> : null}</span>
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
            <button onClick={() => load(true)} className="px-4 py-2 rounded-xl bg-primary/15 text-primary text-xs font-bold border border-primary/30">إعادة المحاولة</button>
          </div>
        ) : articles.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 gap-2 text-center">
            <Newspaper size={36} className="text-muted-foreground/30" />
            <p className="text-sm text-muted-foreground">{q ? 'لا توجد أخبار تطابق بحثك' : 'لا توجد أخبار في هذا التصنيف حالياً'}</p>
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {articles.map((a, i) => <NewsCard key={a.source_url || i} a={a} index={i} />)}
          </div>
        )}
      </div>
    </div>
  );
}
