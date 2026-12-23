import { useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { Zap, RefreshCw, Star, CalendarDays } from 'lucide-react';
import { getBestImage } from '../lib/imageUtils';
import { prefetchDetail } from '../lib/prefetch';
import { typeLabelAr } from '../lib/workKind';
import { getSynopsisAr, cachedSynopsisAr } from '../lib/synopsisAr';
import { anilistFallback } from '../lib/anilist';
import { filterItems } from '../lib/contentFilter';
import { getDisplayTitle } from '../lib/titleSystem';
import { formatReleaseDate } from '../lib/relativeTime';
import { useLongPress } from '../hooks/useLongPress';
import { openQuickActions } from '../lib/quickActions';
import { useScrollRestoration } from '../hooks/useScrollRestoration';
import { useLang } from '../lib/i18n';

// KSA = UTC+3
function isNewInKSA(dateStr) {
  if (!dateStr) return false;
  const now = new Date();
  const ksaOffset = 3 * 60 * 60 * 1000;
  const nowKSA = new Date(now.getTime() + ksaOffset);
  const itemDate = new Date(dateStr);
  const diff = nowKSA - itemDate;
  return diff >= 0 && diff < 24 * 60 * 60 * 1000; // released within the last day (never future dates)
}

function dedup(items) {
  const seen = new Set();
  return items.filter(item => {
    if (seen.has(item.mal_id)) return false;
    seen.add(item.mal_id);
    return true;
  });
}

export default function ChronoDrop() {
  const navigate = useNavigate();
  const { t, dir, lang } = useLang();
  useScrollRestoration('chrono');
  const [tab, setTab] = useState('anime');
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(false);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(true);
  const loaderRef = useRef(null);
  const reqId = useRef(0);

  const fetchPage = useCallback(async (p, type, reset = false) => {
    const myId = ++reqId.current;
    if (reset) setLoading(true);
    try {
      // Released works only, newest release date first (AniList supports a
      // "released before today" filter that MyAnimeList's API does not).
      const res = await anilistFallback(`/${type}?order_by=start_date&sort=desc&released=1&page=${p}&limit=25`);
      const raw = res?.data || [];
      const hasNext = !!res?.pagination?.has_next_page;
      if (myId !== reqId.current) return;
      const cleaned = dedup(filterItems(raw)).filter(it => it.aired?.from || it.published?.from);
      setItems(prev => reset ? cleaned : dedup([...prev, ...cleaned]));
      setHasMore(hasNext);
      setPage(p);
    } catch {
      if (myId === reqId.current && reset) setHasMore(false);
    } finally {
      if (myId === reqId.current) setLoading(false);
    }
  }, []);

  // Reset on tab change
  useEffect(() => {
    setItems([]);
    setPage(1);
    setHasMore(true);
    fetchPage(1, tab, true);
  }, [tab, fetchPage]);

  // Infinite scroll observer
  useEffect(() => {
    const el = loaderRef.current;
    if (!el) return;
    const obs = new IntersectionObserver(entries => {
      if (entries[0].isIntersecting && hasMore && !loading) {
        fetchPage(page + 1, tab, false);
      }
    }, { threshold: 0.1 });
    obs.observe(el);
    return () => obs.disconnect();
  }, [hasMore, loading, page, tab, fetchPage]);

  const groups = groupByDate(items, t);

  return (
    <div className="min-h-screen pb-28 lg:pb-10" dir={dir}>
      {/* Header */}
      <div className="sticky top-header-safe z-30 px-4 pt-4 pb-3 border-b border-border/30" style={{ background: 'hsl(var(--background) / 0.98)' }}>
        <div className="flex items-center justify-between mb-3">
          <div>
            <h2 className="text-lg font-black text-foreground flex items-center gap-2">
              <Zap size={18} className="text-neon" /> Chrono Drop
              <span className="flex items-center gap-1 text-[9px] font-black px-2 py-0.5 rounded-full bg-red-500/15 text-red-400">
                <span className="w-1.5 h-1.5 rounded-full bg-red-500 animate-pulse" /> {t('chrono.live')}
              </span>
            </h2>
            <p className="text-[11px] text-muted-foreground mt-0.5">{t('chrono.subtitle')}</p>
          </div>
          <button onClick={() => fetchPage(1, tab, true)} aria-label={t('chrono.refresh')} className="w-9 h-9 rounded-xl bg-muted/30 border border-border/40 flex items-center justify-center">
            <RefreshCw size={15} className={loading ? 'animate-spin text-neon' : 'text-muted-foreground'} />
          </button>
        </div>
        <div className="flex rounded-2xl p-1 bg-muted/25 border border-border/40">
          {[['anime', t('chrono.tab.anime')], ['manga', t('chrono.tab.manga')]].map(([tabKey, l]) => (
            <button key={tabKey} onClick={() => setTab(tabKey)}
              className={`flex-1 h-9 rounded-xl text-xs font-black transition-all ${tab === tabKey ? 'bg-neon text-primary-foreground' : 'text-muted-foreground'}`}>
              {l}
            </button>
          ))}
        </div>
      </div>

      <div className="px-4 py-3 max-w-3xl lg:max-w-5xl mx-auto">
        {loading && items.length === 0 && (
          <div className="space-y-3">
            {Array.from({ length: 5 }).map((_, i) => <div key={i} className="h-44 rounded-3xl bg-muted/25 animate-pulse" />)}
          </div>
        )}

        {groups.map(g => (
          <section key={g.key} className="mb-5">
            <div className="flex items-center gap-2 mb-2.5 sticky z-20 py-1" style={{ top: 'calc(var(--header-offset) + 118px)' }}>
              <span className={`w-2 h-2 rounded-full ${g.key === 'upcoming' ? 'bg-amber-400' : 'bg-neon'}`} />
              <h3 className="text-sm font-black text-foreground">{g.label}</h3>
              <span className="text-[10px] text-muted-foreground">{g.items.length}</span>
              <span className="flex-1 h-px bg-border/40" />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              {g.items.map(({ item, i }) => (
                <ChronoCard key={`${item.mal_id}-${i}`} item={item} i={i} section={tab} lang={lang} t={t} onClick={() => navigate(`/discover/${tab}/${item.mal_id}`)} />
              ))}
            </div>
          </section>
        ))}

        <div ref={loaderRef} className="flex items-center justify-center py-6">
          {loading && items.length > 0 && <RefreshCw size={18} className="animate-spin text-neon" />}
          {!hasMore && items.length > 0 && <p className="text-xs text-muted-foreground">{t('chrono.allShown')}</p>}
          {!loading && items.length === 0 && <p className="text-xs text-muted-foreground">{t('chrono.noResults')}</p>}
        </div>
      </div>
    </div>
  );
}

function startDate(item) {
  const s = item.aired?.from || item.published?.from;
  const d = s ? new Date(s) : null;
  return d && !isNaN(d) ? d : null;
}

function groupByDate(items, t) {
  const now = new Date();
  const day = 86400000;
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const order = [
    ['today', t('chrono.group.today')], ['yesterday', t('chrono.group.yesterday')], ['week', t('chrono.group.week')],
    ['month', t('chrono.group.month')], ['upcoming', t('chrono.group.upcoming')], ['older', t('chrono.group.older')],
  ];
  const buckets = Object.fromEntries(order.map(([k]) => [k, []]));
  items.forEach((item, i) => {
    const d = startDate(item);
    const t = d ? d.getTime() : 0;
    const k = !d ? 'older' : t >= today + day ? 'upcoming' : t >= today ? 'today' : t >= today - day ? 'yesterday'
      : t >= today - 7 * day ? 'week' : t >= today - 31 * day ? 'month' : 'older';
    buckets[k].push({ item, i });
  });
  return order.filter(([k]) => buckets[k].length).map(([key, label]) => ({ key, label, items: buckets[key] }));
}

function statusLabel(status, t) {
  const map = {
    'Currently Airing': t('chrono.status.airing'), 'Finished Airing': t('chrono.status.finishedAiring'),
    'Not yet aired': t('chrono.status.notYetAired'), Publishing: t('chrono.status.publishing'),
    Finished: t('chrono.status.finished'), 'Not yet published': t('chrono.status.notYetPublished'),
    'On Hiatus': t('chrono.status.hiatus'),
  };
  return map[status] || null;
}

function ChronoCard({ item, i, section, lang, t, onClick }) {
  const img = getBestImage(item.images);
  const isNew = isNewInKSA(item.aired?.from || item.published?.from);
  const d = startDate(item);
  const dateLabel = formatReleaseDate(d, lang) || t('chrono.dateUnknown');
  const lp = useLongPress(() => openQuickActions(item, section));
  const kind = section === 'manga' ? typeLabelAr(item, lang) : ({ TV: t('chrono.kind.tv'), Movie: t('chrono.kind.movie'), OVA: 'OVA', ONA: 'ONA', Special: t('chrono.kind.special') }[item.type] || item.type);
  const count = section === 'manga' ? (item.chapters ? t('chrono.chapters', { n: item.chapters }) : '') : (item.episodes ? t('chrono.episodes', { n: item.episodes }) : '');
  const enSyn = (item.synopsis || '').replace(/\[Written by MAL Rewrite\]/g, '').trim();
  const [arSyn, setArSyn] = useState(() => (item.mal_id ? cachedSynopsisAr(section, item.mal_id) : null));
  const cardRef = useRef(null);
  useEffect(() => {
    if (arSyn || !enSyn || !item.mal_id || !cardRef.current) return;
    const ob = new IntersectionObserver((es) => {
      if (es[0].isIntersecting) { ob.disconnect(); getSynopsisAr(section, item.mal_id).then(t => t && setArSyn(t)).catch(() => {}); }
    }, { rootMargin: '200px' });
    ob.observe(cardRef.current);
    return () => ob.disconnect();
  }, [arSyn, enSyn, item.mal_id, section]);
  const synopsis = arSyn || enSyn;
  return (
    <div
      ref={cardRef}
      onClick={lp.wrapClick(onClick)}
      onPointerDown={(e) => { if (item.mal_id) prefetchDetail(section, item.mal_id, item); lp.onPointerDown(e); }}
      onPointerUp={lp.onPointerUp}
      onPointerLeave={lp.onPointerLeave}
      onPointerCancel={lp.onPointerCancel}
      onContextMenu={(e) => e.preventDefault()}
      className={`relative flex gap-3 p-3 rounded-3xl border border-border/40 bg-card cursor-pointer overflow-hidden hover:border-neon/40 transition-colors active:scale-[0.98] ${i < 12 ? 'zord-card-in' : 'zord-card-fade'}`}
      style={i < 12 ? { animationDelay: `${Math.min(i * 0.03, 0.3)}s` } : undefined}
    >
      {/* A full-card blur filter per row was expensive while scrolling; a dim
          cover wash gives the same mood with no filter cost. */}
      {img && <div className="absolute inset-0 opacity-[0.12] scale-110 pointer-events-none" style={{ backgroundImage: `url(${img})`, backgroundSize: 'cover', backgroundPosition: 'center' }} />}
      <div className="relative w-[104px] flex-shrink-0 aspect-[2/3] rounded-2xl overflow-hidden bg-muted/30 border border-border/40">
        {img && <img decoding="async" src={img} alt="" className="w-full h-full object-cover" loading="lazy" draggable={false} />}
        {isNew && <span className="absolute top-1.5 right-1.5 text-[9px] font-black px-1.5 py-0.5 rounded-md bg-neon text-primary-foreground">{t('chrono.new')}</span>}
        {item.score ? (
          <span data-score className="absolute bottom-1.5 left-1.5 flex items-center gap-0.5 rounded-md px-1.5 py-0.5 bg-black/70 text-[10px] font-black text-white">
            <Star size={9} className="text-yellow-400" fill="currentColor" />{Number(item.score).toFixed(1)}
          </span>
        ) : null}
      </div>
      <div className="relative flex-1 min-w-0 flex flex-col">
        <p className="text-[10px] font-bold text-neon flex items-center gap-1"><CalendarDays size={11} /> {dateLabel}</p>
        <h3 className="text-[15px] font-black text-foreground leading-snug line-clamp-2 mt-1" dir="auto">{getDisplayTitle(item)}</h3>
        <div className="flex flex-wrap gap-1 mt-1.5">
          {[kind, statusLabel(item.status, t), count].filter(Boolean).map(label => (
            <span key={label} className="text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-muted/40 text-muted-foreground">{label}</span>
          ))}
        </div>
        {synopsis && <p className={`text-[11px] leading-relaxed line-clamp-3 mt-1.5 ${arSyn ? 'text-muted-foreground' : 'text-muted-foreground/60'}`} dir="auto">{synopsis}</p>}
        {item.genres?.length > 0 && (
          <p className="text-[10px] text-muted-foreground/70 mt-auto pt-1.5 truncate">{item.genres.slice(0, 3).map(g => g.name).join(' • ')}</p>
        )}
      </div>
    </div>
  );
}
