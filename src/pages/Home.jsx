import NewForYou from '@/components/NewForYou';
import ZordEcosystem from '@/components/ZordEcosystem';
import { useState, useEffect } from 'react';
import { Play } from 'lucide-react';
import ForYou from '@/components/discover/ForYou';
import { discoverFeed, recentAiredEpisodes } from '@/lib/anilist';
import { getBestImage } from '@/lib/imageUtils';
import { featuredItems } from '@/lib/featured';
import TodayPanel from '@/components/home/TodayPanel';
import RecapTeaser from '@/components/home/RecapTeaser';
import { releaseLabel } from '@/components/media/Volume';
import FeaturedShelf from '@/components/home/FeaturedShelf';
import DiscoverSection from '@/components/discover/DiscoverSection';
import HomeRow from '@/components/HomeRow';
import ContinueRow from '@/components/ContinueRow';
import { readFeed, writeFeed } from '@/lib/feedCache';
import { filterItems } from '@/lib/contentFilter';
import { useLang } from '@/lib/i18n';
import { useScrollRestoration } from '@/hooks/useScrollRestoration';
import { trackBoot } from '@/lib/boot';

const hasCover = (it) => !!getBestImage(it.images);
const forShelf = (items) => featuredItems(filterItems(items), hasCover);

// ─── Home page ───────────────────────────────────────────────────────────────
export default function Home() {
  const { t, lang, dir } = useLang();
  useScrollRestoration('home');
  const [heroItems, setHeroItems] = useState([]);
  const [newEps, setNewEps] = useState([]);
  const [epsLoading, setEpsLoading] = useState(true);
  const [epsError, setEpsError] = useState(false);
  const [epsTick, setEpsTick] = useState(0);

  // Featured shelf: trending anime (AniList — works even when Jikan/MAL is down)
  useEffect(() => {
    let alive = true;
    const cached = readFeed('home:featured');
    if (cached?.data?.length) setHeroItems(forShelf(cached.data));
    trackBoot('featured', discoverFeed('trending', 1, 10)).then(r => {
      const ranked = r.items.map((it, i) => ({ ...it, trendingRank: i + 1 }));
      writeFeed('home:featured', ranked);
      if (alive) setHeroItems(forShelf(ranked));
    }).catch(() => {});
    return () => { alive = false; };
  }, []);

  // New Releases (anime episodes) — cached first, then a silent refresh
  useEffect(() => {
    let alive = true;
    const cached = readFeed('home:eps');
    if (cached?.data?.length) { setNewEps(filterItems(cached.data)); setEpsLoading(false); }
    setEpsError(false);
    trackBoot('episodes', recentAiredEpisodes(18, 1)).then(r => {
      writeFeed('home:eps', r.items);
      if (alive) { setNewEps(filterItems(r.items)); setEpsLoading(false); setEpsError(false); }
    }).catch(() => { if (alive) { setEpsLoading(false); setEpsError(true); } });
    return () => { alive = false; };
  }, [epsTick]);

  // New Chapters used to live here as a home row. Chapter discovery now lives
  // inside the manga side of the app (work page + manga page), so the home feed
  // stays anime-first and does not duplicate it.

  const epBadge = (it) => { const n = it.nextEpisode || it.episodes; return n ? <><Play size={9} className="text-primary" fill="currentColor" /><span className="text-[10px] font-bold text-white">{releaseLabel(n, 'episode', lang)}</span></> : null; };
  const epBadgeKey = (it) => `ep_${it.mal_id}_${it.nextEpisode || it.episodes || 0}`;

  return (
    <div className="w-full pb-4" dir={dir}>
      <FeaturedShelf items={heroItems} />

      <div className="page-x relative z-10 pt-4">
        <RecapTeaser seasonal />
        <NewForYou />
        <div className="home-top">
          <div className="home-main"><ContinueRow /></div>
          <TodayPanel />
        </div>
        <div className="mt-4">
          <ForYou />
          <DiscoverSection mode="trending" title={t('home.section.trendingNow')}   type="anime" />
          <HomeRow title={t('home.section.newReleases')} items={newEps} section="anime" badgeFn={epBadge} badgeKeyFn={epBadgeKey}
            loading={epsLoading} error={epsError} onRetry={() => { setEpsLoading(true); setEpsTick(n => n + 1); }} />
          <DiscoverSection mode="airing" title={t('home.section.airingNow')}     type="anime" />
          <DiscoverSection mode="trending" title={t('home.section.trendingManga')}    type="manga" />
          <DiscoverSection mode="gems" title={t('home.section.gems')}    type="anime" />
          <DiscoverSection mode="upcoming" title={<span className="soon-text">{t('home.section.upcoming')}</span>} type="anime" />
        </div>
        <ZordEcosystem />
      </div>
    </div>
  );
}