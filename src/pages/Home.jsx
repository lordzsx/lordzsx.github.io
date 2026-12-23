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
  const libVersion = useLibraryVersion();
  const lib = useMemo(() => getSection('anime'), [libVersion]);
  const heroImgRef = useRef(null);

  useLayoutEffect(() => {
    // The poster is the LCP image; cards below must not download ahead of it.
    heroImgRef.current?.setAttribute('fetchpriority', 'high');
  }, [idx, items]);

  useEffect(() => { if (items.length) setIdx(0); }, [items]);
  useEffect(() => {
    if (paused || items.length <= 1) return undefined;
    const timer = setInterval(() => setIdx(i => (i + 1) % items.length), 8000);
    return () => clearInterval(timer);
  }, [paused, items.length]);

  const go = useCallback((d) => setIdx(i => (i + d + items.length) % items.length), [items.length]);
  useEffect(() => {
    const id = items[idx]?.mal_id;
    if (!id || arSyn[id]) return;
    const cached = cachedSynopsisAr('anime', id);
    if (cached) { setArSyn(m => ({ ...m, [id]: cached })); return; }
    getSynopsisAr('anime', id).then(text => { if (text) setArSyn(m => ({ ...m, [id]: text })); }).catch(() => {});
  }, [idx, items]);

  if (!items.length) {
    return (
      <section className="px-4 pb-2 pt-4 lg:px-6">
        <div className="h-[520px] rounded-[28px] bg-[#0b0b0d] shimmer" />
      </section>
    );
  }

  const it = items[idx];
  const img = getBestImage(it.images);
  const inLib = lib.find(l => String(l.malId) === String(it.mal_id));
  const watching = inLib?.status === 'يشاهد حالياً';
  const meta = [formatMeta(it, t), yearSeason(it, t), epInfo(it, t)].filter(Boolean).join('  •  ');

  return (
    <section
      dir={dir}
      data-no-swipe
      className="relative mx-auto w-full max-w-[1680px] overflow-hidden px-3 pt-3 sm:px-4 lg:px-6 lg:pt-5"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onTouchStart={e => { touchX.current = e.touches[0].clientX; setPaused(true); }}
      onTouchEnd={e => {
        if (touchX.current == null) return;
        const dx = e.changedTouches[0].clientX - touchX.current;
        if (Math.abs(dx) > 44) go(dx > 0 ? -1 : 1);
        touchX.current = null;
        setPaused(false);
      }}
    >
      <div className="relative overflow-hidden rounded-[26px] border border-white/[0.07] bg-[#08080a] shadow-[0_30px_90px_-38px_rgba(0,0,0,1)]">
        {/* Ambient backdrop: never a crop of the poster, just atmosphere. */}
        {img && <img src={img} alt="" aria-hidden="true" className="pointer-events-none absolute inset-0 h-full w-full scale-125 object-cover opacity-20 blur-3xl" />}
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(110%_130%_at_15%_-10%,rgb(var(--neon-rgb)/.16),transparent_52%),linear-gradient(90deg,#08080a_0%,rgba(8,8,10,.84)_50%,rgba(8,8,10,.55)_100%)]" />

        <div className="relative grid min-h-[560px] lg:min-h-[540px] lg:grid-cols-[minmax(260px,34%)_minmax(0,1fr)] lg:items-stretch">
          {/* Poster panel — object-contain so portrait, landscape and square art
              are all shown completely, never cropped and never under text. */}
          <div className="relative flex items-center justify-center p-5 sm:p-7 lg:p-8">
            <div className="absolute inset-5 rounded-[22px] bg-white/[0.025] border border-white/[0.05]" aria-hidden="true" />
            <AnimatePresence initial={false} mode="wait">
              <motion.div
                key={it.mal_id}
                initial={{ opacity: 0, scale: 0.975 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.985 }}
                transition={{ duration: 0.35, ease: 'easeOut' }}
                className="relative flex h-[300px] w-full items-center justify-center sm:h-[390px] lg:h-[430px]"
              >
                {img ? (
                  <img
                    ref={heroImgRef}
                    decoding="async"
                    src={img}
                    alt={getDisplayTitle(it)}
                    className="max-h-full max-w-full rounded-2xl object-contain shadow-[0_28px_60px_-18px_rgba(0,0,0,.9)]"
                  />
                ) : (
                  <div className="grid h-full w-full place-items-center rounded-2xl bg-white/[0.04] text-5xl font-black text-white/20">
                    {getDisplayTitle(it).charAt(0)}
                  </div>
                )}
              </motion.div>
            </AnimatePresence>
          </div>

          {/* Information panel — completely separate from the cover. */}
          <div className="relative flex min-w-0 flex-col justify-center px-5 pb-6 pt-1 sm:px-8 lg:px-10 lg:py-9">
            <div className="mb-3 flex items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[rgb(var(--neon-rgb)/.32)] bg-[rgb(var(--neon-rgb)/.12)] px-2.5 py-1 text-[9.5px] font-black tracking-[0.12em] text-[rgb(var(--neon-rgb))]">
                <Sparkles size={11} /> {t('home.featured')}
              </span>
              {it.airing ? (
                <span className="rounded-full border border-emerald-400/25 bg-emerald-400/10 px-2 py-1 text-[9.5px] font-black text-emerald-300">
                  {t('status.airingNow')}
                </span>
              ) : null}
            </div>
            <h1 className="max-w-3xl text-[26px] font-black leading-[1.08] tracking-[-0.02em] text-white sm:text-4xl lg:text-[46px]" dir="auto">
              {getDisplayTitle(it)}
            </h1>
            <p className="mt-2.5 text-[11px] font-bold text-white/55 sm:text-xs" dir="auto">{meta}</p>
            {Array.isArray(it.genres) && it.genres.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-1.5">
                {it.genres.slice(0, 4).map(g => {
                  const name = typeof g === 'string' ? g : (g?.name || g?.mal_id);
                  return name ? <span key={g?.mal_id || name} className="rounded-full border border-white/10 bg-white/[0.055] px-2.5 py-1 text-[9.5px] font-bold text-white/65">{name}</span> : null;
                })}
              </div>
            )}
            {(arSyn[it.mal_id] || it.synopsis) && (
              <p className="mt-4 max-w-2xl text-[11.5px] leading-6 text-white/62 line-clamp-3 sm:text-xs sm:leading-6" dir="auto">
                {arSyn[it.mal_id] || it.synopsis}
              </p>
            )}
            <div className="mt-6 flex flex-wrap items-center gap-2">
              <button
                onClick={() => it.mal_id && navigate(`/discover/anime/${it.mal_id}`, { state: { autoTab: 'episodes' } })}
                className="inline-flex h-11 items-center gap-2 rounded-xl px-5 text-xs font-black text-black transition-transform active:scale-95"
                style={{ background: 'rgb(var(--neon-rgb))', boxShadow: '0 10px 30px -12px rgb(var(--neon-rgb)/.8)' }}
              >
                <Play size={15} fill="currentColor" /> {watching ? t('home.continue') : (inLib ? t('home.continue') : t('home.startWatching'))}
              </button>
              <button
                onClick={() => it.mal_id && navigate(`/discover/anime/${it.mal_id}`)}
                className="inline-flex h-11 items-center gap-2 rounded-xl border border-white/15 bg-white/[0.06] px-4 text-xs font-black text-white/85 transition-transform active:scale-95"
              >
                {t('home.details')}
              </button>
            </div>
          </div>
        </div>

        {/* Slide controls */}
        {items.length > 1 && (
          <div className="relative flex items-center justify-between gap-3 border-t border-white/[0.06] px-5 py-3 sm:px-8">
            <div className="flex items-center gap-1.5">
              {items.map((_, i) => {
                const active = i === idx;
                return (
                  <button
                    key={i}
                    onClick={() => setIdx(i)}
                    aria-label={t('home.slide', { n: i + 1 })}
                    className="h-1.5 overflow-hidden rounded-full transition-all duration-200"
                    style={{ width: active ? 26 : 7, background: active ? 'rgb(var(--neon-rgb)/.25)' : 'rgba(255,255,255,.22)' }}
                  >
                    {active && <span className="block h-full w-full origin-right rounded-full hero-progress" style={{ background: 'rgb(var(--neon-rgb))', animationPlayState: paused ? 'paused' : 'running' }} />}
                  </button>
                );
              })}
            </div>
            <div className="flex items-center gap-1.5">
              <button onClick={() => go(-1)} aria-label={t('list.previous')} className="grid h-8 w-8 place-items-center rounded-full border border-white/10 bg-white/[0.04] text-white/65 hover:text-white"><span aria-hidden="true">‹</span></button>
              <button onClick={() => go(1)} aria-label={t('list.next')} className="grid h-8 w-8 place-items-center rounded-full border border-white/10 bg-white/[0.04] text-white/65 hover:text-white"><span aria-hidden="true">›</span></button>
            </div>
          </div>
        )}
      </div>
    </section>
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

      <div className="page-x relative z-10 pt-4">
        <ContinueRow />
        <div className="mt-1">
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