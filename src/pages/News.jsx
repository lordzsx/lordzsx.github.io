import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell, CalendarDays, ChevronLeft, Newspaper, RefreshCw, Search, X } from 'lucide-react';
import { useScrollRestoration } from '@/hooks/useScrollRestoration';
import { useLang } from '@/lib/i18n';
import { freshOnly, dayLabel } from '@/lib/newsDays';
import { newsAgo, newsCategoryLabel } from '@/lib/news';
import { articleKey } from '@/lib/whatsappFormat';
import { readNewsKeys, useNews } from '@/lib/newsFeed';
import AutoRetry from '@/components/AutoRetry';
import PageHead from '@/components/PageHead';
import NewsCard, { CAT_COLOR } from '@/components/news/NewsCard';
import NewsAlertsSheet from '@/components/news/NewsAlertsSheet';
import SpecialsStrip from '@/components/news/SpecialsStrip';

/**
 * News about anime, manga, films and games. The feed (data/news.json) is
 * refreshed every 3 hours by the "Fetch Anime News" GitHub Action.
 */
const CAT_KEY = 'zord_news_cat';
const ALL = 'الكل';
const CATEGORIES = [ALL, 'أنمي', 'مانغا', 'أفلام', 'ألعاب'];
const PAGE = 12;

function Skeleton() {
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3" role="status" aria-busy="true">
      {Array.from({ length: 6 }, (_, i) => (
        <div key={i} className="slip">
          <div className="shimmer aspect-video" />
          <div className="space-y-2.5 p-4"><div className="h-4 w-11/12 rounded shimmer" /><div className="h-3 w-4/5 rounded shimmer" /></div>
        </div>
      ))}
    </div>
  );
}

export default function News() {
  const { t, dir, lang } = useLang();
  const navigate = useNavigate();
  const { articles, updated, ready, loading, failed, reload } = useNews();
  const [cat, setCat] = useState(() => {
    try { const c = sessionStorage.getItem(CAT_KEY); return CATEGORIES.includes(c) ? c : ALL; } catch { return ALL; }
  });
  const [q, setQ] = useState('');
  const [shown, setShown] = useState(PAGE);
  const [alertsOpen, setAlertsOpen] = useState(false);
  const [read] = useState(readNewsKeys);
  const sentinel = useRef(null);
  useScrollRestoration('news');

  const needle = q.trim().toLowerCase();
  const list = useMemo(() => {
    const inSection = articles.filter((a) => cat === ALL || a.category === cat);
    // A search reaches the whole archive; the page itself shows the last month.
    if (!needle) return freshOnly(inSection);
    return inSection.filter((a) => `${a.headline} ${a.summary} ${a.headline_en || ''} ${a.summary_en || ''} ${a.work?.title || ''} ${a.source_name}`.toLowerCase().includes(needle));
  }, [articles, cat, needle]);

  useEffect(() => { try { sessionStorage.setItem(CAT_KEY, cat); } catch { /* ignore */ } }, [cat]);
  useEffect(() => { setShown(PAGE); }, [cat, needle]);
  useEffect(() => {
    const el = sentinel.current;
    if (!el) return undefined;
    const watcher = new IntersectionObserver(([e]) => { if (e.isIntersecting) setShown((n) => n + PAGE); }, { rootMargin: '800px' });
    watcher.observe(el);
    return () => watcher.disconnect();
  }, [shown, list.length]);

  // Catalogue additions from AniList arrive in batches; a written story leads.
  const lead = !needle ? list.slice(0, 20).find((a) => a.source_name !== 'AniList') || list[0] : null;
  const rest = list.filter((a) => a !== lead).slice(0, shown);
  const day = (a) => dayLabel(a.published_at, lang);

  return (
    <div className="min-h-screen pb-28 lg:pb-10" dir={dir}>
      <div className="page-x pt-4 lg:pt-6">
        <PageHead title={t('nav.news')} note={updated ? t('news.updated', { ago: newsAgo(updated, lang) }) : t('news.latest')}
          side={(
            <div className="flex gap-2">
              <button type="button" className="page-icon" onClick={() => setAlertsOpen(true)} aria-label={t('newsAlerts.title')}><Bell size={18} /></button>
              <button type="button" className="page-icon" onClick={reload} disabled={loading} aria-label={t('news.refresh')}><RefreshCw size={18} className={loading ? 'animate-spin' : ''} /></button>
            </div>
          )} />
      </div>

      <div className="sticky top-header-safe z-30 sticky-bar">
        <div className="page-x flex flex-col gap-2 py-2.5 lg:flex-row-reverse lg:items-center">
          <label className="flex h-11 min-w-0 items-center gap-2.5 rounded-xl border border-border bg-card px-3.5 focus-within:border-primary/60 lg:w-80">
            <Search size={16} className="shrink-0 text-muted-foreground" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('news.searchPlaceholder')} dir={dir} enterKeyHint="search"
              className="min-w-0 flex-1 bg-transparent text-[14px] text-foreground outline-none placeholder:text-muted-foreground" />
            {q && <button type="button" onClick={() => setQ('')} aria-label={t('news.clearSearch')} className="grid h-9 w-9 place-items-center text-muted-foreground"><X size={16} /></button>}
          </label>
          <div className="flex gap-1.5 overflow-x-auto scrollbar-hide lg:flex-1" role="tablist" aria-label={t('nav.news')}>
            {CATEGORIES.map((c) => (
              <button key={c} type="button" role="tab" aria-selected={cat === c} onClick={() => { setCat(c); window.scrollTo({ top: 0 }); }}
                className={`flex h-10 shrink-0 items-center rounded-full border px-4 text-[13px] font-bold transition-colors ${cat === c ? 'text-foreground' : 'border-border text-muted-foreground'}`}
                style={cat === c ? { borderColor: CAT_COLOR[c] || 'rgb(var(--neon-rgb))', background: `color-mix(in srgb, ${CAT_COLOR[c] || 'rgb(var(--neon-rgb))'} 18%, transparent)` } : undefined}>
                {newsCategoryLabel(c, lang)}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="page-x space-y-5 pt-2">
        {!ready && !failed && <Skeleton />}
        {!ready && failed && (
          <div className="flex flex-col items-center gap-3 py-20 text-center">
            <Newspaper size={36} className="text-muted-foreground/40" />
            <p className="text-sm text-muted-foreground">{t('news.loadFailed')}</p>
            <AutoRetry id="news:feed" onRetry={reload} reason={t('autoRetry.reasonNetwork')} maxAttempts={3} className="max-w-sm items-center text-center" />
          </div>
        )}
        {ready && !list.length && (
          <div className="flex flex-col items-center gap-2 py-20 text-center">
            <Newspaper size={36} className="text-muted-foreground/40" />
            <p className="text-sm text-muted-foreground">{needle ? t('news.noSearchResults') : t('news.noCategoryResults')}</p>
            {needle && <button type="button" onClick={() => setQ('')} className="min-h-10 px-3 text-[13px] font-bold text-primary">{t('news.clearSearch')}</button>}
          </div>
        )}
        {lead && <NewsCard article={lead} read={read.has(articleKey(lead))} lead />}
        {lead && cat === ALL && (
          <>
            <button type="button" data-route="/week" onClick={() => navigate('/week')} className="slip !flex min-h-[60px] items-center gap-3.5 px-4 py-3">
              <CalendarDays size={21} className="shrink-0 text-primary" />
              <span className="min-w-0 flex-1">
                <span className="block text-[14.5px] font-black text-foreground">{t('week.title')}</span>
                <span className="block text-[12.5px] text-muted-foreground">{t('week.teaser')}</span>
              </span>
              <ChevronLeft size={17} className="shrink-0 text-muted-foreground [[dir=ltr]_&]:rotate-180" />
            </button>
            <SpecialsStrip />
          </>
        )}
        {rest.length > 0 && (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {rest.map((a, i) => (
              <Fragment key={a.source_url}>
                {!needle && (i === 0 || day(a) !== day(rest[i - 1])) && <h2 className="section-title col-span-full pt-2">{day(a)}</h2>}
                <NewsCard article={a} read={read.has(articleKey(a))} />
              </Fragment>
            ))}
          </div>
        )}
        {rest.length < list.length - (lead ? 1 : 0) && <div ref={sentinel} className="h-6" />}
      </div>
      <NewsAlertsSheet open={alertsOpen} onClose={() => setAlertsOpen(false)} />
    </div>
  );
}
