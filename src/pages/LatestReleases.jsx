import { useState, useEffect } from 'react';
import UnifiedFilter, { FilterTrigger, FilterChips, EMPTY_FILTER } from '@/components/UnifiedFilter';
import { motion } from 'framer-motion';
import { Play, Sparkles, Users, Tv, BookOpen } from 'lucide-react';
import { indicatorTransition } from '@/lib/motion';
import { useScrollRestoration } from '@/hooks/useScrollRestoration';
import { loadLatestState, saveLatestState } from '@/lib/latestState';
import LatestEpisodesPage from '@/components/latest/LatestEpisodesPage';
import NewWorksPage from '@/components/latest/NewWorksPage';
import FollowingPage from '@/components/latest/FollowingPage';
import { useLang } from '@/lib/i18n';
import { mangaTypeFilters } from '@/lib/workKind';

// Three main pages, each with its own anime / manga section.
const TABS = [
  { key: 'episodes', labelKey: 'latest.tab.episodes', Icon: Play, accent: '#DC143C' },
  { key: 'new', labelKey: 'latest.tab.new', Icon: Sparkles, accent: '#39FF14' },
  { key: 'following', labelKey: 'latest.tab.following', Icon: Users, accent: '#60A5FA' },
];

const DESCRIPTIONS = {
  episodes: { anime: 'latest.desc.episodes.anime', manga: 'latest.desc.episodes.manga' },
  new: { anime: 'latest.desc.new.anime', manga: 'latest.desc.new.manga' },
  following: { anime: 'latest.desc.following.anime', manga: 'latest.desc.following.manga' },
};

const ANIME_TYPE_OPTS = [{ value: 'tv', labelKey: 'anime.type.tv' }, { value: 'movie', labelKey: 'anime.type.movie' }, { value: 'ova', labelKey: 'anime.type.ova' }, { value: 'ona', labelKey: 'anime.type.ona' }, { value: 'special', labelKey: 'anime.type.special' }];
const ANIME_STATUS_OPTS = [
  { value: 'airing', labelKey: 'discover.status.airing' },
  { value: 'complete', labelKey: 'discover.status.complete.anime' },
  { value: 'upcoming', labelKey: 'discover.status.upcoming' },
];
const MANGA_STATUS_OPTS = [
  { value: 'airing', labelKey: 'discover.status.publishing' },
  { value: 'complete', labelKey: 'discover.status.complete.manga' },
  { value: 'hiatus', labelKey: 'discover.status.hiatus' },
  { value: 'upcoming', labelKey: 'discover.status.upcoming' },
];
const RATING_OPTS = [{ value: 'g', labelKey: 'filter.rating.g' }, { value: 'pg13', label: '13+' }, { value: 'r17', label: '17+' }];

export default function LatestReleases() {
  const { t, lang, dir } = useLang();
  const mangaTypeOpts = mangaTypeFilters(lang);
  const [saved] = useState(() => loadLatestState() || {});
  const pickTab = () => (['episodes', 'new', 'following'].includes(saved.tab) ? saved.tab : 'episodes');
  const pickType = (key) => (['anime', 'manga'].includes(saved[key]) ? saved[key] : 'anime');

  const [tab, setTab] = useState(pickTab);
  const [epsType, setEpsType] = useState(pickType('epsType'));
  const [newType, setNewType] = useState(pickType('newType'));
  const [followType, setFollowType] = useState(pickType('followType'));
  const [filters, setFilters] = useState(() => (saved.filters && typeof saved.filters === 'object' ? saved.filters : {}));

  useScrollRestoration('latest');

  useEffect(() => {
    saveLatestState({ tab, epsType, newType, followType, filters });
  }, [tab, epsType, newType, followType, filters]);

  const type = tab === 'episodes' ? epsType : tab === 'new' ? newType : followType;
  const setType = tab === 'episodes' ? setEpsType : tab === 'new' ? setNewType : setFollowType;
  const [filterOpen, setFilterOpen] = useState(false);
  const fkey = `${tab}:${type}`;
  const fv = filters[fkey] || EMPTY_FILTER;
  const setFv = (v) => setFilters((f) => ({ ...f, [fkey]: v }));
  const activeTab = TABS.find((t) => t.key === tab) || TABS[0];
  const statusOpts = type === 'anime' ? ANIME_STATUS_OPTS : MANGA_STATUS_OPTS;
  const filterOptions = { type: type === 'anime' ? ANIME_TYPE_OPTS : mangaTypeOpts, status: statusOpts, rating: RATING_OPTS };

  const changeTab = (key) => {
    if (key === tab) return;
    setTab(key);
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  return (
    <div className="min-h-screen pb-28 lg:pb-10" dir={dir}>
      {/* Sticky header: the three pages + the anime/manga switch */}
      <div className="sticky top-header-safe z-30 sticky-bar border-b border-white/[0.05] bg-background/92 backdrop-blur-xl">
        <div className="mx-auto flex w-full max-w-[1680px] items-center justify-between gap-3 px-4 pt-4 sm:px-6 lg:px-8">
          <div className="min-w-0">
            <h1 className="text-lg font-black text-white leading-none">{t('latest.title')}</h1>
            <p className="text-[10.5px] text-muted-foreground/65 mt-1 truncate">{t('latest.subtitle')}</p>
          </div>
          <span className="flex-shrink-0 flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-1 text-[9.5px] font-black text-white/70">
            <span className="w-1.5 h-1.5 rounded-full animate-pulse" style={{ background: activeTab.accent }} />
            {t('latest.live')}
          </span>
        </div>
        <div className="mx-auto flex w-full max-w-[1680px] flex-wrap items-center gap-2 px-3 pt-3 sm:px-6 lg:px-8">
          {TABS.map(({ key, labelKey, Icon, accent }) => {
            const active = tab === key;
            return (
              <button
                key={key}
                onClick={() => changeTab(key)}
                className={`relative flex h-10 items-center gap-1.5 rounded-full border px-4 transition-colors active:scale-95 ${
                  active ? 'border-transparent' : 'border-white/[0.07] text-muted-foreground'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="latest-tab"
                    transition={indicatorTransition}
                    className="absolute inset-0 rounded-full"
                    style={{ background: `${accent}20`, border: `1px solid ${accent}88` }}
                  />
                )}
                <Icon size={13} className="relative flex-shrink-0" style={{ color: active ? accent : undefined }} />
                <span className="relative text-[11px] font-black whitespace-nowrap" style={{ color: active ? accent : undefined }}>{t(labelKey)}</span>
              </button>
            );
          })}
        </div>

        <div className="mx-auto flex w-full max-w-[1680px] items-center justify-between gap-2 px-4 py-3 sm:px-6 lg:px-8">
          <div className="flex bg-[#141414] rounded-xl p-0.5 border border-border/30">
            {[
              { key: 'anime', labelKey: 'discover.type.anime', Icon: Tv },
              { key: 'manga', labelKey: 'discover.type.manga', Icon: BookOpen },
            ].map(({ key, labelKey, Icon }) => {
              const active = type === key;
              return (
                <button
                  key={key}
                  onClick={() => setType(key)}
                  className={`relative flex items-center gap-1 px-3 py-1.5 rounded-lg text-[11px] font-bold transition-colors ${active ? 'text-white' : 'text-muted-foreground'}`}
                >
                  {active && (
                    <motion.span
                      layoutId="latest-type"
                      transition={indicatorTransition}
                      className="absolute inset-0 rounded-lg"
                      style={{ background: activeTab.accent, boxShadow: `0 0 10px ${activeTab.accent}55` }}
                    />
                  )}
                  <Icon size={11} className="relative" /> <span className="relative">{t(labelKey)}</span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2">
            <span className="flex items-center gap-1.5 text-[11px] font-bold text-muted-foreground/70">
              <span className="w-1.5 h-1.5 rounded-full animate-pulse" style={{ background: activeTab.accent }} />
              {t('latest.auto')}
            </span>
            <FilterTrigger value={fv} onOpen={() => setFilterOpen(true)} className="h-9" />
          </div>
        </div>

        <p className="mx-auto w-full max-w-[1680px] px-4 pb-3 text-[11px] leading-snug text-muted-foreground/70 sm:px-6 lg:px-8">
          {t(DESCRIPTIONS[tab][type])}
        </p>
      </div>

      <div className="mx-auto w-full max-w-[1680px] px-4 py-4 sm:px-6 lg:px-8">
        <FilterChips value={fv} onChange={setFv} options={filterOptions} />
        {tab === 'episodes' && <LatestEpisodesPage mediaType={epsType} filter={fv} />}
        {tab === 'new' && <NewWorksPage mediaType={newType} filter={fv} />}
        {tab === 'following' && <FollowingPage mediaType={followType} filter={fv} />}
      </div>

      <UnifiedFilter open={filterOpen} onClose={() => setFilterOpen(false)} value={fv} onChange={setFv}
        facets={['type', 'status', 'year', 'season', 'rating', 'score', 'genres']}
        multiType allowExclude options={filterOptions} />
    </div>
  );
}