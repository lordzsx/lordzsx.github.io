import { useState, useEffect, useLayoutEffect, useMemo, useRef, useCallback } from 'react';
import { getSynopsisAr, cachedSynopsisAr } from '../lib/synopsisAr';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { Play, Sparkles, Info, ChevronLeft, ChevronRight, Star } from 'lucide-react';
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
import { typeLabelAr } from '@/lib/workKind';
import { releasedEpisodeCount } from '@/lib/episodeCount';
import { useScrollRestoration } from '@/hooks/useScrollRestoration';

const formatMeta = (it) => (it.type || it.format ? typeLabelAr(it) : '');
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

// A banner makes the cinematic hero feel intentional; works without one are
// still included, just after the ones that have key art.
const heroCandidates = (items) => {
  const list = (items || []).filter(it => getBestImage(it.images));
  return [...list.filter(it => it.banner_image), ...list.filter(it => !it.banner_image)].slice(0, 5);
};

// ─── Featured hero ───────────────────────────────────────────────────────────
function FeaturedHero({ items }) {
  const navigate = useNavigate();
  const { t, dir } = useLang();
  const [idx, setIdx] = useState(0);
  const [paused, setPaused] = useState(false);
  const [arSyn, setArSyn] = useState({});
  const [bannerFailed, setBannerFailed] = useState(false);
  const touchX = useRef(null);
  const libVersion = useLibraryVersion();
  const lib = useMemo(() => getSection('anime'), [libVersion]);
  const heroImgRef = useRef(null);

  useLayoutEffect(() => {
    // The hero art is the LCP image; cards below must not download ahead of it.
    heroImgRef.current?.setAttribute('fetchpriority', 'high');
  }, [idx, items, bannerFailed]);

  useEffect(() => { if (items.length) setIdx(0); }, [items]);
  useEffect(() => { setBannerFailed(false); }, [idx]);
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

  // Warm the next slide so the art never flashes black during a transition.
  useEffect(() => {
    const next = items[(idx + 1) % items.length];
    const src = next?.banner_image || getBestImage(next?.images);
    if (!src) return;
    const img = new Image();
    img.decoding = 'async';
    img.src = src;
  }, [idx, items]);

  if (!items.length) {
    return (
      <section className="px-3 pb-2 pt-3 sm:px-4 lg:px-6 lg:pt-5">
        <div className="h-[clamp(460px,calc(100svh-170px),630px)] rounded-[28px] sm:h-[670px] lg:h-[710px] bg-[#0b0b0d] shimmer" />
      </section>
    );
  }

  const it = items[idx];
  const poster = getBestImage(it.images);
  const banner = it.banner_image || null;
  const showBanner = !!banner && !bannerFailed;
  const inLib = lib.find(l => String(l.malId) === String(it.mal_id));
  const watching = inLib?.status === 'يشاهد حالياً';
  const meta = [formatMeta(it), yearSeason(it, t), epInfo(it, t)].filter(Boolean);
  const title = getDisplayTitle(it);
  const titleSize = title.length > 90
    ? 'text-[clamp(1.25rem,1.9vw,1.75rem)] leading-[1.14]'
    : title.length > 62
      ? 'text-[clamp(1.35rem,2.25vw,2.2rem)] leading-[1.12]'
      : title.length > 38
        ? 'text-[clamp(1.65rem,3vw,3rem)] leading-[1.08]'
        : 'text-[clamp(2rem,4.2vw,4rem)] leading-[1.04]';
  const sideGradient = dir === 'rtl'
    ? 'linear-gradient(to left, #08080a 0%, rgba(8,8,10,.94) 34%, rgba(8,8,10,.58) 68%, rgba(8,8,10,.8) 100%)'
    : 'linear-gradient(to right, #08080a 0%, rgba(8,8,10,.94) 34%, rgba(8,8,10,.58) 68%, rgba(8,8,10,.8) 100%)';

  return (
    <section
      dir={dir}
      data-no-swipe
      aria-roledescription={t('home.carousel')}
      className="relative mx-auto w-full max-w-[1680px] px-3 pt-3 sm:px-4 lg:px-6 lg:pt-5"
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
      <div className="relative isolate overflow-hidden rounded-[28px] border border-white/[0.08] bg-[#08080a] shadow-[0_36px_100px_-38px_rgba(0,0,0,1)]">
        {/* Cinematic key art. A banner is used when AniList has one; a portrait
            cover is kept intact over a blurred version instead of being cropped. */}
        <div className="absolute inset-0 -z-10" aria-hidden="true">
          <AnimatePresence initial={false} mode="sync">
            <motion.div
              key={it.mal_id}
              initial={{ opacity: 0, scale: 1.035 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.55, ease: 'easeOut' }}
              className="absolute inset-0"
            >
              {poster && (
                <img
                  src={poster}
                  alt=""
                  className={`absolute inset-0 h-full w-full scale-125 object-cover ${showBanner ? 'opacity-25' : 'opacity-40'} blur-3xl`}
                />
              )}
              {showBanner ? (
                <img
                  ref={heroImgRef}
                  src={banner}
                  alt=""
                  decoding="async"
                  onError={() => setBannerFailed(true)}
                  className="absolute inset-0 h-full w-full object-cover object-center"
                />
              ) : poster ? (
                <img
                  ref={heroImgRef}
                  src={poster}
                  alt=""
                  decoding="async"
                  className="absolute inset-y-0 end-0 h-full w-[72%] object-contain p-8 opacity-95 drop-shadow-[0_30px_60px_rgba(0,0,0,.8)] sm:w-[54%] sm:p-10 lg:w-[46%]"
                />
              ) : null}
            </motion.div>
          </AnimatePresence>
        </div>

        <div className="pointer-events-none absolute inset-0 -z-10 hidden lg:block" style={{ backgroundImage: sideGradient }} />
        <div
          className="pointer-events-none absolute inset-0 -z-10"
          style={{ backgroundImage: 'linear-gradient(to top, #08080a 0%, rgba(8,8,10,.94) 22%, rgba(8,8,10,.46) 58%, rgba(8,8,10,.08) 100%)' }}
        />
        <div className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-44 bg-gradient-to-b from-black/55 to-transparent" />
        <div className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(70%_80%_at_8%_0%,rgb(var(--neon-rgb)/.14),transparent_60%)]" />

        <div className="relative flex min-h-[clamp(400px,calc(100svh-230px),570px)] flex-col sm:min-h-[610px] lg:min-h-[650px]">
          <div className="flex flex-wrap items-start justify-between gap-2 p-5 sm:p-8 lg:px-12 lg:pt-10">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[rgb(var(--neon-rgb)/.35)] bg-black/35 px-3 py-1.5 text-[9.5px] font-black uppercase tracking-[0.16em] text-[rgb(var(--neon-rgb))] backdrop-blur-md">
                <Sparkles size={11} /> {t('home.featured')}
              </span>
              {it.airing ? (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/25 bg-black/40 px-2.5 py-1.5 text-[9.5px] font-black text-emerald-300 backdrop-blur-md">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,.9)]" />
                  {t('status.airingNow')}
                </span>
              ) : (it.status === 'Finished' || it.status === 'FINISHED') ? (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-black/40 px-2.5 py-1.5 text-[9.5px] font-black text-white/65 backdrop-blur-md">
                  {t('status.finished')}
                </span>
              ) : null}
            </div>
            <span className="rounded-full border border-white/10 bg-black/30 px-3 py-1.5 text-[10px] font-black tabular-nums text-white/65 backdrop-blur-md" dir="ltr">
              {String(idx + 1).padStart(2, '0')} <span className="text-white/25">/</span> {String(items.length).padStart(2, '0')}
            </span>
          </div>

          <div className="mt-auto px-5 pb-5 sm:px-8 sm:pb-7 lg:px-12 lg:pb-8">
            <div className="max-w-[740px]">
              <h1 className={`zord-title max-w-3xl ${titleSize} line-clamp-3 font-black tracking-[-0.03em] text-white drop-shadow-[0_6px_28px_rgba(0,0,0,.55)]`} dir="auto" title={title}>
                {title}
              </h1>

              <div className="mt-3 flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-[10.5px] font-bold text-white/70 sm:text-xs">
                {it.score ? (
                  <span className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-black/30 px-2 py-1 backdrop-blur-md">
                    <Star size={11} className="text-yellow-400" fill="currentColor" />
                    <span className="tabular-nums text-white">{Number(it.score).toFixed(1)}</span>
                  </span>
                ) : null}
                {meta.map((part, i) => (
                  <span key={part} className="inline-flex items-center gap-2.5">
                    {i > 0 || it.score ? <span className="text-white/30" aria-hidden="true">•</span> : null}
                    <bdi>{part}</bdi>
                  </span>
                ))}
              </div>

              {Array.isArray(it.genres) && it.genres.length > 0 && (
                <div className="mt-3.5 flex flex-wrap gap-1.5">
                  {it.genres.slice(0, 4).map(g => {
                    const name = typeof g === 'string' ? g : (g?.name || g?.mal_id);
                    return name ? <span key={g?.mal_id || name} className="rounded-full border border-white/15 bg-black/25 px-2.5 py-1 text-[9.5px] font-bold text-white/80 backdrop-blur-md">{name}</span> : null;
                  })}
                </div>
              )}

              {(arSyn[it.mal_id] || it.synopsis) && (
                <p className="zord-title mt-4 max-w-xl text-[11.5px] leading-6 text-white/70 line-clamp-2 sm:text-xs sm:leading-6 md:line-clamp-3" dir="auto">
                  {arSyn[it.mal_id] || it.synopsis}
                </p>
              )}

              <div className="mt-6 flex flex-wrap items-center gap-2.5">
                <button
                  onClick={() => it.mal_id && navigate(`/discover/anime/${it.mal_id}`, { state: { autoTab: 'episodes' } })}
                  className="inline-flex h-12 items-center gap-2.5 rounded-xl px-6 text-[12.5px] font-black text-black transition-transform active:scale-95"
                  style={{ background: 'rgb(var(--neon-rgb))', boxShadow: '0 14px 38px -14px rgb(var(--neon-rgb)/.9)' }}
                >
                  <Play size={16} fill="currentColor" /> {watching || inLib ? t('home.continue') : t('home.startWatching')}
                </button>
                <button
                  onClick={() => it.mal_id && navigate(`/discover/anime/${it.mal_id}`)}
                  className="inline-flex h-12 items-center gap-2 rounded-xl border border-white/20 bg-black/30 px-5 text-[12.5px] font-black text-white/90 backdrop-blur-md transition-colors hover:bg-white/10 active:scale-95"
                >
                  <Info size={16} /> {t('home.details')}
                </button>
              </div>
            </div>
          </div>
        </div>

        {items.length > 1 && (
          <div className="relative z-10 flex items-center justify-between gap-3 border-t border-white/[0.08] bg-black/30 px-5 py-3 backdrop-blur-md sm:px-8 lg:px-12">
            <div className="flex items-center gap-1.5">
              {items.map((item, i) => {
                const active = i === idx;
                return (
                  <button
                    key={item.mal_id || i}
                    onClick={() => setIdx(i)}
                    aria-label={t('home.slide', { n: i + 1 })}
                    aria-current={active ? 'true' : undefined}
                    className="grid h-8 min-w-5 place-items-center"
                  >
                    <span
                      className="block h-1.5 overflow-hidden rounded-full transition-all duration-200"
                      style={{ width: active ? 34 : 8, background: active ? 'rgb(var(--neon-rgb)/.28)' : 'rgba(255,255,255,.25)' }}
                    >
                      {active && <span className={`hero-progress block h-full w-full rounded-full ${dir === 'rtl' ? 'origin-right' : 'origin-left'}`} style={{ background: 'rgb(var(--neon-rgb))', animationPlayState: paused ? 'paused' : 'running' }} />}
                    </span>
                  </button>
                );
              })}
            </div>
            <div className="flex items-center gap-1.5">
              <button
                onClick={() => go(-1)}
                aria-label={t('list.previous')}
                className="grid h-9 w-9 place-items-center rounded-full border border-white/10 bg-white/[0.06] text-white/70 transition-colors hover:bg-white/[0.12] hover:text-white"
              >
                <ChevronLeft size={16} className={dir === 'rtl' ? 'rotate-180' : ''} />
              </button>
              <button
                onClick={() => go(1)}
                aria-label={t('list.next')}
                className="grid h-9 w-9 place-items-center rounded-full border border-white/10 bg-white/[0.06] text-white/70 transition-colors hover:bg-white/[0.12] hover:text-white"
              >
                <ChevronRight size={16} className={dir === 'rtl' ? 'rotate-180' : ''} />
              </button>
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
    if (cached?.data?.length) setHeroItems(heroCandidates(filterItems(cached.data)));
    discoverFeed('trending', 1, 6).then(r => {
      const list = heroCandidates(filterItems(r.items));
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