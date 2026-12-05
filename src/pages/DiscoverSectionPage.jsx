import { useState, useEffect, useRef, useCallback } from 'react';
import { prefetchDetail } from '../lib/prefetch';
import { useParams, useNavigate, useLocation } from 'react-router-dom';
import { Loader2, ArrowRight, Star } from 'lucide-react';
import { discoverFeed } from '@/lib/anilist';
import { getBestImage } from '@/lib/imageUtils';
import { getDisplayTitle } from '@/lib/titleSystem';
import { getSection } from '@/lib/storage';
import { useScrollRestoration } from '@/hooks/useScrollRestoration';

const TITLES = {
  trending: '🔥 الرائج الآن',
  recommended: '✨ مُقترح لك',
  gems: '💎 جواهر خفية',
  airing: '📺 يُعرض الآن',
  upcoming: '🗓️ قادم قريباً',
  top: '🏆 الأعلى تقييماً',
  new: '🆕 جديد',
};

function topGenre(items) {
  const m = {};
  items.forEach(it => (it.genre || '').split(',').map(g => g.trim()).filter(Boolean).forEach(g => { m[g] = (m[g] || 0) + 1; }));
  const top = Object.entries(m).sort((a, b) => b[1] - a[1])[0];
  return top ? top[0] : null;
}

/** Full-page view for a Discover curated section ("عرض الكل") — same ranking. */
export default function DiscoverSectionPage() {
  const { mode } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  useScrollRestoration(`discover_section_${mode}`);
  const urlParams = new URLSearchParams(location.search);
  const type = mode === 'airing' ? 'anime' : (urlParams.get('type') || 'anime');
  const navType = mode === 'airing' ? 'anime' : type;

  const [items, setItems] = useState([]);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(true);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const loaderRef = useRef(null);
  const seen = useRef(new Set());

  const buildOpts = useCallback(() => {
    if (mode !== 'recommended') return { type };
    const all = [...getSection('anime'), ...getSection('manga')];
    return { type, excludeIds: new Set(all.map(i => String(i.malId)).filter(Boolean)), genre: topGenre(all) };
  }, [mode, type]);

  useEffect(() => {
    setLoading(true);
    seen.current = new Set();
    setItems([]);
    setPage(1);
    setHasMore(true);
    discoverFeed(mode, 1, 24, buildOpts())
      .then(r => {
        const uni = r.items.filter(it => { const k = String(it.mal_id); if (seen.current.has(k)) return false; seen.current.add(k); return true; });
        setItems(uni);
        setHasMore(r.hasNext);
        setPage(2);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, [mode, type, buildOpts]);

  const [moreFailed, setMoreFailed] = useState(false);
  const loadMore = useCallback(async () => {
    if (loadingMore || !hasMore || moreFailed) return;
    setLoadingMore(true);
    try {
      const r = await discoverFeed(mode, page, 24, buildOpts());
      const uni = r.items.filter(it => { const k = String(it.mal_id); if (seen.current.has(k)) return false; seen.current.add(k); return true; });
      setItems(prev => [...prev, ...uni]);
      setHasMore(r.hasNext);
      setPage(p => p + 1);
    } catch { setMoreFailed(true); } finally { setLoadingMore(false); }
  }, [mode, page, hasMore, loadingMore, buildOpts, moreFailed]);

  useEffect(() => {
    const el = loaderRef.current;
    if (!el) return;
    const obs = new IntersectionObserver(e => { if (e[0].isIntersecting) loadMore(); }, { rootMargin: '600px' });
    obs.observe(el);
    return () => obs.disconnect();
  }, [loadMore]);

  return (
    <div className="min-h-screen pb-28 lg:pb-10" dir="rtl">
      <div className="flex items-center gap-2 px-4 pb-2" style={{ paddingTop: 'calc(var(--safe-top) + 12px)' }}>
        <button onClick={() => navigate(-1)} className="p-2 -mr-2">
          <ArrowRight size={24} className="text-foreground" strokeWidth={2.5} />
        </button>
        <h2 className="text-base font-black text-foreground">{TITLES[mode] || 'استكشف'}</h2>
      </div>

      <div className="page-x py-4">
        {loading ? (
          <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 xl:grid-cols-7 gap-2">
            {Array.from({ length: 12 }).map((_, i) => (
              <div key={i} className="aspect-[3/4] rounded-xl bg-muted/20 animate-pulse" />
            ))}
          </div>
        ) : items.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-24">
            <p className="text-sm text-muted-foreground">لا توجد نتائج حاليًا</p>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 xl:grid-cols-7 2xl:grid-cols-8 gap-2">
              {items.map((it, i) => {
                const img = getBestImage(it.images);
                return (
                  <button
                    key={`${it.mal_id || it._anilist_id || i}`}
                    onClick={() => it.mal_id && navigate(`/discover/${navType}/${it.mal_id}`)}
                    onPointerDown={() => { if (it.mal_id) prefetchDetail(navType, it.mal_id, it); }}
                    className="text-right active:scale-95 transition-transform"
                  >
                    <div className="aspect-[3/4] rounded-xl overflow-hidden bg-muted/20 relative">
                      {img ? (
                        <img src={img} alt={it.title} className="w-full h-full object-cover" loading="lazy" />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-muted-foreground/30 font-black text-2xl">
                          {(getDisplayTitle(it) || '?')[0]}
                        </div>
                      )}
                      <div className="absolute inset-0 bg-gradient-to-t from-black/90 to-transparent" />
                      {it.score && (
                        <div className="absolute top-1.5 right-1.5 glass rounded-md px-1.5 py-0.5 flex items-center gap-0.5">
                          <Star size={9} className="text-yellow-400" fill="currentColor" />
                          <span className="text-[9px] font-bold text-white">{it.score}</span>
                        </div>
                      )}
                      <div className="absolute bottom-0 inset-x-0 p-2">
                        <p className="text-[10px] font-bold text-white line-clamp-2 leading-tight" dir="auto">{getDisplayTitle(it)}</p>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
            <div ref={loaderRef} className="h-12 flex items-center justify-center mt-2">
              {loadingMore && <Loader2 size={18} className="text-primary animate-spin" />}
              {moreFailed && !loadingMore && <button onClick={() => setMoreFailed(false)} className="text-xs font-bold text-primary border border-primary/30 rounded-full px-4 py-1.5">إعادة المحاولة</button>}
              {!hasMore && items.length > 0 && <p className="text-xs text-muted-foreground">تم تحميل جميع النتائج</p>}
            </div>
          </>
        )}
      </div>
    </div>
  );
}