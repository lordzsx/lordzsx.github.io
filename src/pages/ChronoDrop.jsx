import { useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Zap, RefreshCw } from 'lucide-react';
import { jikanList } from '../lib/jikan';
import { filterItems } from '../lib/contentFilter';
import { getDisplayTitle } from '../lib/titleSystem';
import { useLongPress } from '../hooks/useLongPress';
import { openQuickActions } from '../lib/quickActions';
import { useScrollRestoration } from '../hooks/useScrollRestoration';

// KSA = UTC+3
function isNewInKSA(dateStr) {
  if (!dateStr) return false;
  const now = new Date();
  const ksaOffset = 3 * 60 * 60 * 1000;
  const nowKSA = new Date(now.getTime() + ksaOffset);
  const itemDate = new Date(dateStr);
  return (nowKSA - itemDate) < 24 * 60 * 60 * 1000;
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
      const { items: raw, hasNext } = await jikanList(`/${type}?order_by=start_date&sort=desc&page=${p}&limit=25&sfw=true`);
      if (myId !== reqId.current) return;
      const cleaned = dedup(filterItems(raw));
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

  return (
    <div className="min-h-screen pb-28 lg:pb-10" style={{ background: '#000' }} dir="rtl">
      {/* Header */}
      <div className="sticky top-header-safe z-30 px-4 pt-4 pb-3 border-b border-border/20" style={{ background: 'rgba(0,0,0,0.95)' }}>
        <div className="flex items-center gap-2 mb-3">
          <Zap size={18} style={{ color: '#DC143C' }} />
          <h2 className="text-base font-black text-foreground">Chrono-Drop</h2>
          <span className="text-[9px] font-black px-2 py-0.5 rounded-full ml-1" style={{ background: 'rgb(var(--neon-rgb) / 0.15)', color: 'rgb(var(--neon-rgb))' }}>LIVE</span>
        </div>
        {/* Tabs */}
        <div className="flex gap-2">
          {['anime', 'manga'].map(t => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className="flex-1 py-2 rounded-xl text-xs font-black transition-all border"
              style={tab === t
                ? { background: 'rgba(220,20,60,0.15)', borderColor: '#DC143C', color: '#DC143C' }
                : { background: 'rgba(255,255,255,0.03)', borderColor: 'rgba(255,255,255,0.08)', color: 'rgba(255,255,255,0.4)' }
              }
            >
              {t === 'anime' ? '🎬 أنمي' : '📖 مانجا'}
            </button>
          ))}
        </div>
      </div>

      <div className="px-4 py-3 space-y-2.5">
        {items.map((item, i) => (
          <ChronoCard key={`${item.mal_id}-${i}`} item={item} i={i} section={tab} onClick={() => navigate(`/discover/${tab}/${item.mal_id}`)} />
        ))}

        {/* Infinite scroll loader */}
        <div ref={loaderRef} className="flex items-center justify-center py-6">
          {loading && <RefreshCw size={18} className="animate-spin" style={{ color: '#DC143C' }} />}
          {!hasMore && items.length > 0 && (
            <p className="text-xs text-muted-foreground">تم عرض جميع النتائج</p>
          )}
          {!loading && items.length === 0 && (
            <p className="text-xs text-muted-foreground">لا توجد نتائج</p>
          )}
        </div>
      </div>
    </div>
  );
}

function ChronoCard({ item, i, section, onClick }) {
  const img = item.images?.jpg?.image_url;
  const isNew = isNewInKSA(item.aired?.from || item.published?.from);
  const year = item.year || item.aired?.prop?.from?.year || item.published?.prop?.from?.year;
  const lp = useLongPress(() => openQuickActions(item, section));
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: Math.min(i * 0.01, 0.3) }}
      onClick={lp.wrapClick(onClick)}
      onPointerDown={lp.onPointerDown}
      onPointerUp={lp.onPointerUp}
      onPointerLeave={lp.onPointerLeave}
      onPointerCancel={lp.onPointerCancel}
      className="flex gap-3 p-3 rounded-2xl border cursor-pointer transition-all hover:border-crimson/30"
      style={{ background: 'rgba(255,255,255,0.02)', borderColor: 'rgba(255,255,255,0.06)' }}
    >
      <div className="flex-shrink-0 w-6 flex items-center">
        <span className="text-[10px] font-black" style={{ color: 'rgba(255,255,255,0.2)' }}>{i + 1}</span>
      </div>
      <div className="w-12 h-16 flex-shrink-0 rounded-xl overflow-hidden" style={{ background: 'rgba(255,255,255,0.05)' }}>
        {img && <img src={img} alt={item.title} className="w-full h-full object-cover" loading="lazy" />}
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-start gap-2">
          <h3 className="text-sm font-bold text-foreground line-clamp-1 flex-1">{getDisplayTitle(item)}</h3>
          {isNew && (
            <span className="flex-shrink-0 text-[8px] font-black px-1.5 py-0.5 rounded-full" style={{ background: 'rgb(var(--neon-rgb))', color: '#000' }}>NEW</span>
          )}
        </div>
        <div className="flex items-center gap-2 mt-1 flex-wrap">
          {year && <span className="text-[10px]" style={{ color: 'rgba(255,255,255,0.35)' }}>{year}</span>}
          {item.score && <span className="text-[10px] font-bold text-yellow-400">★ {item.score}</span>}
          {item.type && <span className="text-[9px] px-1.5 py-0.5 rounded" style={{ background: 'rgba(255,255,255,0.07)', color: 'rgba(255,255,255,0.4)' }}>{item.type}</span>}
        </div>
      </div>
    </motion.div>
  );
}