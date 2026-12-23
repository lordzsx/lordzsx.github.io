import { useState, useEffect, useLayoutEffect, useMemo, useRef, useCallback } from 'react';
import { getSynopsisAr, cachedSynopsisAr } from '../lib/synopsisAr';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { Play, Sparkles } from 'lucide-react';
import { discoverFeed, recentAiredEpisodes } from '@/lib/anilist';
import { getSection, useLibraryVersion } from '@/lib/storage';
import { getBestImage } from '@/lib/imageUtils';
import { getDisplayTitle } from '@/lib/titleSystem';
import DiscoverSection from '@/components/discover/DiscoverSection';
import HomeRow from '@/components/HomeRow';
import ContinueRow from '@/components/ContinueRow';
import BulkActionBar from '@/components/BulkActionBar';
import { readFeed, writeFeed } from '@/lib/feedCache';
import { useBulkSelection } from '@/hooks/useBulkSelection';
import { filterItems } from '@/lib/contentFilter';
import { useLang } from '@/lib/i18n';
import { releasedEpisodeCount } from '@/lib/episodeCount';
import { useScrollRestoration } from '@/hooks/useScrollRestoration';

const ANIME_TYPE_KEY = { TV: 'anime.type.tv', MOVIE: 'anime.type.movie', OVA: 'anime.type.ova', ONA: 'anime.type.ona', SPECIAL: 'anime.type.special', TV_SHORT: 'anime.type.tvshort' };
const formatMeta = (it, t) => {
  const parts = [];
  if (it.type) parts.push(ANIME_TYPE_KEY[it.type] ? t(ANIME_TYPE_KEY[it.type]) : it.type);
  if (it.score) parts.push(`★ ${it.score}`);
  if (it.airing) parts.push(t('status.airingNow'));
  else if (it.status === 'Finished' || it.status === 'FINISHED') parts.push(t('status.finished'));
  return parts.join('  •  ');
};
const SEASON_KEY = { winter: 'season.winter', spring: 'season.spring', summer: 'season.summer', fall: 'season.fall' };
const yearSeason = (it, t) => {
  const y = it.year || it.seasonYear || (it.startDate?.year);
  const s = SEASON_KEY[it.season] ? t(SEASON_KEY[it.season]) : null;
  return [s, y].filter(Boolean).join(' ') || (y ? String(y) : '');
};
const epInfo = (it, t) => {
  const total = Number(it.episodes) || 0;
  const released = releasedEpisodeCount(it);
  if (released && total && released < total) return t('home.episodesOfTotal', { released, total });
  if (total) return t('home.episodesCount', { n: total });
  if (it.chapters) return t('home.chaptersCount', { n: it.chapters });
  if (it.nextEpisode) return t('home.nextEpisode', { n: it.nextEpisode });
  return '';
};

// ─── Featured hero ───────────────────────────────────────────────────────────
function FeaturedHero({ items }) {
  const navigate = useNavigate();
  const { t, dir } = useLang();
  const [idx, setIdx] = useState(0);
  const [paused, setPaused] = useState(false);
  const [arSyn, setArSyn] = useState({});
  const touchX = useRef(null);
  // Re-read on every library change (add/remove/status edit anywhere in the
  // app), not just once at mount -- otherwise the "في مكتبتك" badge here goes
  // stale the moment the item is added/changed without a full page reload.
  const libVersion = useLibraryVersion();
  const lib = useMemo(() => getSection('anime'), [libVersion]);
  const heroImgRef = useRef(null);
  useLayoutEffect(() => {
    // React 18.2 does not forward fetchPriority as a prop; set it directly so
    // the hero (the LCP image) downloads ahead of card covers.
    heroImgRef.current?.setAttribute('fetchpriority', 'high');
  }, [idx, items]);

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
  }, [idx, items]);  
  if (!items.length) return <div className="h-[56vh] min-h-[340px] rounded-b-3xl shimmer" />;

  const it = items[idx];
  const img = getBestImage(it.images);
  const inLib = lib.find(l => String(l.malId) === String(it.mal_id));
  const watching = inLib?.status === 'يشاهد حالياً';

  return (
    <div
      className="relative w-full h-[58vh] min-h-[360px] max-h-[560px] overflow-hidden"
      dir={dir}
      onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}
      onTouchStart={e => { touchX.current = e.touches[0].clientX; setPaused(true); }}
      onTouchEnd={e => {
        if (touchX.current == null) return;
        const dx = e.changedTouches[0].clientX - touchX.current;
        if (Math.abs(dx) > 40) go(dx > 0 ? -1 : 1); // RTL: swipe right → prev
        touchX.current = null; setPaused(false);
      }}
    >
      <AnimatePresence initial={false}>
        <motion.div
          key={it.mal_id}
          initial={{ opacity: 0, scale: 1.04 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.6, ease: 'easeOut' }}
          className="absolute inset-0"
        >
          {img && <img ref={heroImgRef} decoding="async" src={img} alt={getDisplayTitle(it)} className="w-full h-full object-cover" />}
        </motion.div>
      </AnimatePresence>
      {/* Cinematic overlays */}
      <div className="absolute inset-0 bg-gradient-to-t from-black via-black/55 to-black/20" />
      <div className="absolute inset-0 bg-gradient-to-l from-black/70 via-transparent to-transparent" />

      {/* Content */}
      <div className="absolute inset-x-0 bottom-0 p-4 lg:p-8 max-w-3xl lg:max-w-5xl">
        <span className="inline-flex items-center gap-1 text-[10px] font-black tracking-wider px-2 py-0.5 rounded-full mb-2"
          style={{ background: 'rgb(var(--neon-rgb) / 0.15)', color: 'rgb(var(--neon-rgb))', border: '1px solid rgb(var(--neon-rgb) / 0.3)' }}>
          <Sparkles size={10} /> {t('home.featured')}
        </span>
        <h1 className="text-2xl lg:text-4xl font-black text-white leading-tight mb-1.5 drop-shadow-lg line-clamp-2 sm:line-clamp-3">
          {getDisplayTitle(it)}
        </h1>
        <p className="text-[11px] lg:text-xs text-white/70 mb-2">{formatMeta(it, t)}{yearSeason(it, t) ? `  •  ${yearSeason(it, t)}` : ''}{epInfo(it, t) ? `  •  ${epInfo(it, t)}` : ''}</p>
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
            <Play size={15} fill="currentColor" /> {watching ? t('home.continue') : (inLib ? t('home.continue') : t('home.startWatching'))}
          </button>
          <button
            onClick={() => it.mal_id && navigate(`/discover/anime/${it.mal_id}`)}
            className="flex items-center gap-1.5 px-4 py-2.5 rounded-xl font-bold text-sm text-white bg-white/10 border border-white/15 active:scale-95 transition-transform"
          >
            {t('home.details')}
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
                aria-label={t('home.slide', { n: i + 1 })}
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
  const { t, dir } = useLang();
  useScrollRestoration('home');
  const sel = useBulkSelection();
  const [heroItems, setHeroItems] = useState([]);
  const [newEps, setNewEps] = useState([]);
  const [epsLoading, setEpsLoading] = useState(true);
  const [epsError, setEpsError] = useState(false);
  const [epsTick, setEpsTick] = useState(0);

  // Hero: trending anime (AniList — works even when Jikan/MAL is down)
  useEffect(() => {
    let alive = true;
    const cached = readFeed('home:hero');
    if (cached?.data?.length) setHeroItems(filterItems(cached.data));
    discoverFeed('trending', 1, 6).then(r => {
      const list = filterItems(r.items).filter(it => getBestImage(it.images)).slice(0, 5);
      writeFeed('home:hero', list);
      if (alive) setHeroItems(list);
    }).catch(() => {});
    return () => { alive = false; };
  }, []);

  // New Releases (anime episodes) — cached first, then a silent refresh
  useEffect(() => {
    let alive = true;
    const cached = readFeed('home:eps');
    if (cached?.data?.length) { setNewEps(filterItems(cached.data)); setEpsLoading(false); }
    setEpsError(false);
    recentAiredEpisodes(18, 1).then(r => {
      writeFeed('home:eps', r.items);
      if (alive) { setNewEps(filterItems(r.items)); setEpsLoading(false); setEpsError(false); }
    }).catch(() => { if (alive) { setEpsLoading(false); setEpsError(true); } });
    return () => { alive = false; };
  }, [epsTick]);

  // New Chapters used to live here as a home row. Chapter discovery now lives
  // inside the manga side of the app (work page + manga page), so the home feed
  // stays anime-first and does not duplicate it.

  const epBadge = (it) => { const n = it.nextEpisode || it.episodes; return n ? <><Play size={9} className="text-crimson" fill="currentColor" /><span className="text-[10px] font-bold text-white">EP {n}</span></> : null; };
  const epBadgeKey = (it) => `ep_${it.mal_id}_${it.nextEpisode || it.episodes || 0}`;

  return (
    <div className="mx-auto w-full max-w-[1680px] pb-4" dir={dir}>
      <FeaturedHero items={heroItems} />

      <div className="page-x pt-4 relative z-10">
        <ContinueRow />
        <div className="grid gap-x-8 lg:grid-cols-2">
          <DiscoverSection mode="trending"  emoji="🔥" title={t('home.section.trendingNow')}   type="anime" />
          <HomeRow title={t('home.section.newReleases')} emoji="⚡" items={newEps} section="anime" badgeFn={epBadge} badgeKeyFn={epBadgeKey}
            loading={epsLoading} error={epsError} onRetry={() => { setEpsLoading(true); setEpsTick(n => n + 1); }}
            selectionMode={sel.mode} isSelected={sel.isSelected} onStartSelect={sel.start} onToggle={sel.toggle} />
          <DiscoverSection mode="airing"    emoji="📺" title={t('home.section.airingNow')}     type="anime" />
          <DiscoverSection mode="trending"  emoji="📖" title={t('home.section.trendingManga')}    type="manga" />
          <DiscoverSection mode="recommended" emoji="✨" title={t('home.section.recommended')}    type="anime" />
          <DiscoverSection mode="gems"      emoji="💎" title={t('home.section.gems')}    type="anime" />
          <DiscoverSection mode="upcoming"  emoji="🕒" title={t('home.section.upcoming')}        type="anime" />
        </div>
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