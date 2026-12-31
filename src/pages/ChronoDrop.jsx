import PageHead from '@/components/PageHead';
import { useState, useEffect, useRef, useCallback } from 'react';
import WorkVolume from '@/components/media/WorkVolume';
import SelectMark from '@/components/media/SelectMark';
import { useSelectable } from '@/lib/multiSelect';
import { WorkBadges } from '@/components/media/Volume';
import { resolveWorkStatus } from '@/lib/workStatus';
import { useNavigate } from 'react-router-dom';
import { RefreshCw } from 'lucide-react';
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
import { ZSpinner } from '@/components/LogoLoader';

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
      <div className="mx-auto max-w-3xl px-4 pt-4 lg:max-w-[1680px] lg:px-6 lg:pt-6">
        <PageHead
          title="Chrono Drop"
          note={t('chrono.subtitle')}
          side={(
            <button type="button" onClick={() => fetchPage(1, tab, true)} aria-label={t('chrono.refresh')} className="page-icon">
              <RefreshCw size={17} className={loading ? 'animate-spin text-neon' : ''} />
            </button>
          )}
        />
      </div>
      <div className="sticky top-header-safe z-30 px-4 py-2 border-b lg:px-6 border-border/30" style={{ background: 'hsl(var(--background) / 0.98)' }}>
        <div className="mx-auto flex max-w-3xl rounded-2xl p-1 bg-muted/25 border border-border/40 lg:mx-0 lg:max-w-[340px]">
          {[['anime', t('chrono.tab.anime')], ['manga', t('chrono.tab.manga')]].map(([tabKey, l]) => (
            <button key={tabKey} onClick={() => setTab(tabKey)}
              className={`flex-1 h-9 rounded-xl text-xs font-black transition-all ${tab === tabKey ? 'bg-neon text-primary-foreground' : 'text-muted-foreground'}`}>
              {l}
            </button>
          ))}
        </div>
      </div>

      <div className="mx-auto max-w-3xl px-4 py-3 lg:max-w-[1680px] lg:px-6">
        {loading && items.length === 0 && (
          <div className="space-y-3">
            {Array.from({ length: 5 }).map((_, i) => <div key={i} className="h-44 rounded-3xl shimmer" />)}
          </div>
        )}

        {groups.map(g => (
          <section key={g.key} className="mb-5">
            <div className="flex items-center gap-2 mb-2.5 sticky z-20 py-1" style={{ top: 'calc(var(--header-offset) + 62px)' }}>
              <span className={`w-2 h-2 rounded-full ${g.key === 'upcoming' ? 'soon-dot' : 'bg-neon'}`} />
              <h3 className="text-sm font-black text-foreground">{g.label}</h3>
              <span className="text-[10px] text-muted-foreground">{g.items.length}</span>
              <span className="flex-1 h-px bg-border/40" />
            </div>
            <div className="grid gap-3 sm:grid-cols-2 lg:gap-4 xl:grid-cols-3">
              {g.items.map(({ item, i }) => (
                <ChronoCard key={`${item.mal_id}-${i}`} item={item} i={i} section={tab} lang={lang} t={t} onClick={() => navigate(`/discover/${tab}/${item.mal_id}`)} />
              ))}
            </div>
          </section>
        ))}

        <div ref={loaderRef} className="flex items-center justify-center py-6">
          {loading && items.length > 0 && <ZSpinner />}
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

function ChronoCard({ item, i, section, lang, t, onClick }) {
  const img = getBestImage(item.images);
  const isNew = isNewInKSA(item.aired?.from || item.published?.from);
  const d = startDate(item);
  const dateLabel = formatReleaseDate(d, lang) || t('chrono.dateUnknown');
  const pick = useSelectable([{ item, section }]);
  const lp = useLongPress(() => { if (pick.selecting) pick.rangeTo(); else openQuickActions(item, section); });
  const kind = typeLabelAr(item, lang);
  const status = resolveWorkStatus({ type: section, item });
  const soon = status?.code === 'UPCOMING';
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
      {...pick.cardProps}
      ref={(node) => { cardRef.current = node; pick.cardProps.ref?.(node); }}
      data-selected={pick.state === 'all' ? '' : undefined}
      onClick={lp.wrapClick((e) => { if (!pick.press(e)) onClick(e); })}
      onPointerDown={(e) => { if (item.mal_id) prefetchDetail(section, item.mal_id, item); lp.onPointerDown(e); }}
      onPointerUp={lp.onPointerUp}
      onPointerLeave={lp.onPointerLeave}
      onPointerCancel={lp.onPointerCancel}
      onContextMenu={(e) => e.preventDefault()}
      role="link"
      tabIndex={0}
      onKeyDown={(e) => { if (e.key === 'Enter') onClick(e); }}
      className={`slip group !flex cursor-pointer gap-3.5 p-3 ${i < 12 ? 'zord-card-in' : 'zord-card-fade'}`}
      style={i < 12 ? { animationDelay: `${Math.min(i * 0.03, 0.3)}s` } : undefined}
    >
      <WorkVolume section={section} workId={item.mal_id} item={item} className="w-[112px] flex-shrink-0 self-start" image={img} title={getDisplayTitle(item)}
        tab={isNew ? t('chrono.new') : null} tabAccent score={item.score} main={count} soon={soon}>
        <SelectMark pick={pick} />
      </WorkVolume>
      <div className="relative flex-1 min-w-0 flex flex-col">
        <p className={`text-[11.5px] font-extrabold ${soon ? 'soon-text' : 'text-neon'}`}>{dateLabel}</p>
        <h3 className="zord-title text-[15px] font-black text-foreground leading-snug line-clamp-2 mt-1" dir="auto">{getDisplayTitle(item)}</h3>
        <WorkBadges status={status} type={kind} item={item} section={section} />
        {synopsis && <p className={`zord-title text-[11px] leading-relaxed line-clamp-3 mt-1.5 ${arSyn ? 'text-muted-foreground' : 'text-muted-foreground/60'}`} dir="auto">{synopsis}</p>}
        {item.genres?.length > 0 && (
          <p className="text-[10px] text-muted-foreground/70 mt-auto pt-1.5 truncate">{item.genres.slice(0, 3).map(g => g.name).join('، ')}</p>
        )}
      </div>
    </div>
  );
}
