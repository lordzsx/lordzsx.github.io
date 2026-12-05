import { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { getSynopsisAr, cachedSynopsisAr } from '../lib/synopsisAr';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { Play, BookMarked, Sparkles } from 'lucide-react';
import { discoverFeed, recentAiredEpisodes } from '@/lib/anilist';
import { recentMangaChapters } from '@/lib/mangadex';
import { getSection } from '@/lib/storage';
import { getBestImage } from '@/lib/imageUtils';
import { getDisplayTitle } from '@/lib/titleSystem';
import DiscoverSection from '@/components/discover/DiscoverSection';
import HomeRow from '@/components/HomeRow';
import ContinueRow from '@/components/ContinueRow';
import BulkActionBar from '@/components/BulkActionBar';
import { readFeed, writeFeed } from '@/lib/feedCache';
import { useBulkSelection } from '@/hooks/useBulkSelection';

const STATUS_AR = { TV: 'مسلسل', MOVIE: 'فلم', OVA: 'أوفا', ONA: 'أونا', SPECIAL: 'خاصة', TV_SHORT: 'مسلسل قصير' };
const formatMeta = (it) => {
  const parts = [];
  if (it.type) parts.push(STATUS_AR[it.type] || it.type);
  if (it.score) parts.push(`★ ${it.score}`);
  if (it.airing) parts.push('مستمر حالياً');
  else if (it.status === 'Finished' || it.status === 'FINISHED') parts.push('مكتمل');
  return parts.join('  •  ');
};
const yearSeason = (it) => {
  const y = it.year || it.seasonYear || (it.startDate?.year);
  const s = { winter: 'شتاء', spring: 'ربيع', summer: 'صيف', fall: 'خريف' }[it.season];
  return [s, y].filter(Boolean).join(' ') || (y ? String(y) : '');
};
const epInfo = (it) => {
  if (it.episodes) return `${it.episodes} حلقة`;
  if (it.chapters) return `${it.chapters} فصل`;
  if (it.nextEpisode) return `الحلقة ${it.nextEpisode}`;
  return '';
};

// ─── Featured hero ───────────────────────────────────────────────────────────
function FeaturedHero({ items }) {
  const navigate = useNavigate();
  const [idx, setIdx] = useState(0);
  const [paused, setPaused] = useState(false);
  const [arSyn, setArSyn] = useState({});
  const touchX = useRef(null);
  const lib = useMemo(() => getSection('anime'), []);

  useEffect(() => { if (items.length) setIdx(0); }, [items]);
  useEffect(() => {
    if (paused || items.length <= 1) return;
    const t = setInterval(() => setIdx(i => (i + 1) % items.length), 7000);
    return () => clearInterval(t);
  }, [paused, items.length]);

  const go = useCallback((d) => setIdx(i => (i + d + items.length) % items.length), [items.length]);
  // Arabic summary for the visible slide (shared translation cache)
  useEffect(() => {
    const id = items[idx]?.mal_id;
    if (!id || arSyn[id]) return;
    const cached = cachedSynopsisAr('anime', id);
    if (cached) { setArSyn(m => ({ ...m, [id]: cached })); return; }
    getSynopsisAr('anime', id).then(t => { if (t) setArSyn(m => ({ ...m, [id]: t })); }).catch(() => {});
  }, [idx, items]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!items.length) return <div className="h-[56vh] min-h-[340px] rounded-b-3xl shimmer" />;

  const it = items[idx];
  const img = getBestImage(it.images);
  const inLib = lib.find(l => String(l.malId) === String(it.mal_id));
  const watching = inLib?.status === 'يشاهد حالياً';

  return (
    <div
      className="relative w-full h-[58vh] min-h-[360px] max-h-[560px] overflow-hidden"
      dir="rtl"
      onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}
      onTouchStart={e => { touchX.current = e.touches[0].clientX; setPaused(true); }}
      onTouchEnd={e => {
        if (touchX.current == null) return;
        const dx = e.changedTouches[0].clientX - touchX.current;
        if (Math.abs(dx) > 40) go(dx > 0 ? -1 : 1); // RTL: swipe right → prev
        touchX.current = null; setPaused(false);
      }}
    >
      <AnimatePresence mode="wait">
        <motion.div
          key={it.mal_id}
          initial={{ opacity: 0, scale: 1.04 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.6, ease: 'easeOut' }}
          className="absolute inset-0"
        >
          {img && <img src={img} alt={getDisplayTitle(it)} className="w-full h-full object-cover" />}
        </motion.div>
      </AnimatePresence>
      {/* Cinematic overlays */}
      <div className="absolute inset-0 bg-gradient-to-t from-black via-black/55 to-black/20" />
      <div className="absolute inset-0 bg-gradient-to-l from-black/70 via-transparent to-transparent" />

      {/* Content */}
      <div className="absolute inset-x-0 bottom-0 p-4 lg:p-8 max-w-3xl">
        <span className="inline-flex items-center gap-1 text-[10px] font-black tracking-wider px-2 py-0.5 rounded-full mb-2"
          style={{ background: 'rgb(var(--neon-rgb) / 0.15)', color: 'rgb(var(--neon-rgb))', border: '1px solid rgb(var(--neon-rgb) / 0.3)' }}>
          <Sparkles size={10} /> مميّز
        </span>
        <h1 className="text-2xl lg:text-4xl font-black text-white leading-tight mb-1.5 drop-shadow-lg">
          {getDisplayTitle(it)}
        </h1>
        <p className="text-[11px] lg:text-xs text-white/70 mb-2">{formatMeta(it)}{yearSeason(it) ? `  •  ${yearSeason(it)}` : ''}{epInfo(it) ? `  •  ${epInfo(it)}` : ''}</p>
        {Array.isArray(it.genres) && it.genres.length > 0 && (
          <div className="flex flex-wrap gap-1.5 mb-2">
            {it.genres.slice(0, 3).map(g => {
              const name = typeof g === 'string' ? g : (g?.name || g?.mal_id);
              return name ? <span key={g?.mal_id || name} className="text-[10px] px-2 py-0.5 rounded-full bg-white/10 text-white/80 border border-white/10">{name}</span> : null;
            })}
          </div>
        )}
        {(arSyn[it.mal_id] || it.synopsis) && (
          <p className="text-xs text-white/70 line-clamp-2 mb-3 max-w-xl leading-relaxed" dir="auto">{arSyn[it.mal_id] || it.synopsis}</p>
        )}
        <div className="flex items-center gap-2">
          <button
            onClick={() => it.mal_id && navigate(`/discover/anime/${it.mal_id}`, { state: { autoTab: 'episodes' } })}
            className="flex items-center gap-1.5 px-5 py-2.5 rounded-xl font-black text-sm text-black active:scale-95 transition-transform"
            style={{ background: 'rgb(var(--neon-rgb))', boxShadow: '0 0 18px rgb(var(--neon-rgb) / 0.4)' }}
          >
            <Play size={15} fill="currentColor" /> {watching ? 'متابعة' : (inLib ? 'متابعة' : 'ابدأ المشاهدة')}
          </button>
          <button
            onClick={() => it.mal_id && navigate(`/discover/anime/${it.mal_id}`)}
            className="flex items-center gap-1.5 px-4 py-2.5 rounded-xl font-bold text-sm text-white bg-white/10 border border-white/15 active:scale-95 transition-transform"
          >
            التفاصيل
          </button>
        </div>
      </div>

      {/* Pagination dots — the active one carries the autoplay progress */}
      {items.length > 1 && (
        <div className="absolute bottom-3 left-4 flex items-center gap-1.5">
          {items.map((_, i) => {
            const active = i === idx;
            return (
              <button
                key={i}
                onClick={() => setIdx(i)}
                aria-label={`الشريحة ${i + 1}`}
                className="h-1.5 rounded-full overflow-hidden transition-all duration-200"
                style={{
                  width: active ? 24 : 6,
                  background: active ? 'rgb(var(--neon-rgb) / 0.25)' : 'rgba(255,255,255,0.35)',
                }}
              >
                {active && (
                  <span
                    className="block h-full w-full rounded-full origin-right hero-progress"
                    style={{
                      background: 'rgb(var(--neon-rgb))',
                      animationPlayState: paused ? 'paused' : 'running',
                    }}
                  />
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ─── Home page ───────────────────────────────────────────────────────────────
export default function Home() {
  const sel = useBulkSelection();
  const [heroItems, setHeroItems] = useState([]);
  const [newEps, setNewEps] = useState([]);
  const [newCh, setNewCh] = useState([]);
  const [epsLoading, setEpsLoading] = useState(true);
  const [epsError, setEpsError] = useState(false);
  const [chLoading, setChLoading] = useState(true);
  const [chError, setChError] = useState(false);
  const [epsTick, setEpsTick] = useState(0);
  const [chTick, setChTick] = useState(0);

  // Hero: trending anime (AniList — works even when Jikan/MAL is down)
  useEffect(() => {
    let alive = true;
    const cached = readFeed('home:hero');
    if (cached?.data?.length) setHeroItems(cached.data);
    discoverFeed('trending', 1, 6).then(r => {
      const list = r.items.filter(it => getBestImage(it.images)).slice(0, 5);
      writeFeed('home:hero', list);
      if (alive) setHeroItems(list);
    }).catch(() => {});
    return () => { alive = false; };
  }, []);

  // New Releases (anime episodes) — cached first, then a silent refresh
  useEffect(() => {
    let alive = true;
    const cached = readFeed('home:eps');
    if (cached?.data?.length) { setNewEps(cached.data); setEpsLoading(false); }
    setEpsError(false);
    recentAiredEpisodes(18, 1).then(r => {
      writeFeed('home:eps', r.items);
      if (alive) { setNewEps(r.items); setEpsLoading(false); setEpsError(false); }
    }).catch(() => { if (alive) { setEpsLoading(false); setEpsError(true); } });
    return () => { alive = false; };
  }, [epsTick]);

  // New Chapters (manga) — same contract
  useEffect(() => {
    let alive = true;
    const cached = readFeed('home:ch');
    if (cached?.data?.length) { setNewCh(cached.data); setChLoading(false); }
    setChError(false);
    recentMangaChapters(18, 1).then(r => {
      writeFeed('home:ch', r.items);
      if (alive) { setNewCh(r.items); setChLoading(false); setChError(false); }
    }).catch(() => { if (alive) { setChLoading(false); setChError(true); } });
    return () => { alive = false; };
  }, [chTick]);

  const epBadge = (it) => { const n = it.nextEpisode || it.episodes; return n ? <><Play size={9} className="text-crimson" fill="currentColor" /><span className="text-[10px] font-bold text-white">EP {n}</span></> : null; };
  const epBadgeKey = (it) => `ep_${it.mal_id}_${it.nextEpisode || it.episodes || 0}`;
  const chBadge = (it) => { const n = it.latestChapter || it.chapters; return n ? <><BookMarked size={9} className="text-crimson" /><span className="text-[10px] font-bold text-white">CH {n}</span></> : null; };
  const chBadgeKey = (it) => `ch_${it.mal_id}_${it.latestChapter || it.chapters || 0}`;

  return (
    <div className="pb-4" dir="rtl">
      <FeaturedHero items={heroItems} />

      <div className="page-x pt-4 relative z-10">
        <ContinueRow />
        <DiscoverSection mode="trending"  emoji="🔥" title="الرائج الآن"   type="anime" />
        <HomeRow title="إصدارات جديدة" emoji="⚡" items={newEps} section="anime" badgeFn={epBadge} badgeKeyFn={epBadgeKey}
          loading={epsLoading} error={epsError} onRetry={() => { setEpsLoading(true); setEpsTick(t => t + 1); }}
          selectionMode={sel.mode} isSelected={sel.isSelected} onStartSelect={sel.start} onToggle={sel.toggle} />
        <DiscoverSection mode="airing"    emoji="📺" title="يُعرض الآن"     type="anime" />
        <HomeRow title="فصول جديدة" emoji="⚡" items={newCh} section="manga" badgeFn={chBadge} badgeKeyFn={chBadgeKey}
          loading={chLoading} error={chError} onRetry={() => { setChLoading(true); setChTick(t => t + 1); }}
          selectionMode={sel.mode} isSelected={sel.isSelected} onStartSelect={sel.start} onToggle={sel.toggle} />
        <DiscoverSection mode="trending"  emoji="📖" title="مانجا رائجة"    type="manga" />
        <DiscoverSection mode="recommended" emoji="✨" title="مُقترح لك"    type="anime" />
        <DiscoverSection mode="gems"      emoji="💎" title="جواهر خفية"    type="anime" />
        <DiscoverSection mode="upcoming"  emoji="🕒" title="قريباً"        type="anime" />
      </div>

      <BulkActionBar
        selectedIds={sel.keys}
        section="anime"
        onApply={sel.applyStatus}
        onFavorite={sel.favorite}
        onNotif={sel.notif}
        onRemove={sel.remove}
        onCancel={sel.clear}
      />
    </div>
  );
}