import { useState, useEffect, useMemo } from 'react';
import UnifiedFilter, { FilterTrigger, EMPTY_FILTER } from '@/components/UnifiedFilter';
import { motion } from 'framer-motion';
import { Play, Sparkles, Users, Heart, Tv, BookOpen } from 'lucide-react';
import { indicatorTransition } from '@/lib/motion';
import { useScrollRestoration } from '@/hooks/useScrollRestoration';
import { LATEST_TABS, loadLatestState, saveLatestState } from '@/lib/latestState';
import LatestEpisodesPage from '@/components/latest/LatestEpisodesPage';
import NewWorksPage from '@/components/latest/NewWorksPage';
import FollowingPage from '@/components/latest/FollowingPage';
import PageHead from '@/components/PageHead';
import { useLang } from '@/lib/i18n';
import { statusOptions, typeOptions } from '@/lib/filterOptions';
import { narrows, normalizeFilter } from '@/lib/filterSpec';

// Four main pages, each with its own anime / manga section.
const TABS = [
  { key: 'episodes', Icon: Play },
  { key: 'new', labelKey: 'latest.tab.new', Icon: Sparkles },
  { key: 'following', labelKey: 'latest.tab.following', Icon: Users },
  { key: 'favorites', labelKey: 'latest.tab.favorites', Icon: Heart },
];

const DESCRIPTIONS = {
  episodes: { anime: 'latest.desc.episodes.anime', manga: 'latest.desc.episodes.manga' },
  new: { anime: 'latest.desc.new.anime', manga: 'latest.desc.new.manga' },
  following: { anime: 'latest.desc.following.anime', manga: 'latest.desc.following.manga' },
  favorites: { anime: 'latest.desc.favorites.anime', manga: 'latest.desc.favorites.manga' },
};

const SORTS = ['newest', 'oldest', 'title'].map((value) => ({ value, labelKey: `latest.sort.${value}` }));

export default function LatestReleases() {
  const { t, dir } = useLang();
  const [saved] = useState(() => loadLatestState() || {});
  const pickTab = () => (LATEST_TABS.includes(saved.tab) ? saved.tab : 'episodes');
  const pickType = (key) => (['anime', 'manga'].includes(saved[key]) ? saved[key] : 'anime');

  const [tab, setTab] = useState(pickTab);
  const [epsType, setEpsType] = useState(pickType('epsType'));
  const [newType, setNewType] = useState(pickType('newType'));
  const [followType, setFollowType] = useState(pickType('followType'));
  const [favType, setFavType] = useState(pickType('favType'));
  const [filters, setFilters] = useState(() => (saved.filters && typeof saved.filters === 'object' ? saved.filters : {}));
  const [freshness, setFreshness] = useState(() => (['all', 'today', 'week'].includes(saved.freshness) ? saved.freshness : 'all'));
  const [sort, setSort] = useState(() => (['newest', 'oldest', 'title'].includes(saved.sort) ? saved.sort : 'newest'));

  useScrollRestoration('latest');

  useEffect(() => {
    saveLatestState({ tab, epsType, newType, followType, favType, filters, freshness, sort });
  }, [tab, epsType, newType, followType, favType, filters, freshness, sort]);

  const [type, setType] = { episodes: [epsType, setEpsType], new: [newType, setNewType], following: [followType, setFollowType], favorites: [favType, setFavType] }[tab];
  const [filterOpen, setFilterOpen] = useState(false);
  const fkey = `${tab}:${type}`;
  // These feeds carry no age rating, so an older saved one is dropped.
  const fv = useMemo(() => normalizeFilter({ ...(filters[fkey] || EMPTY_FILTER), rating: '', sort: '', fresh: '' }), [filters, fkey]);
  const setFv = (v) => setFilters((f) => ({ ...f, [fkey]: v }));
  const filterOptions = { sort: SORTS, type: typeOptions(type), status: statusOptions(type) };
  const active = narrows(fv) ? fv : null;
  // The period and the order are shared by all the lists of this page.
  const value = { ...fv, sort, fresh: freshness === 'all' ? '' : freshness };
  const setValue = (v) => { setSort(v.sort || 'newest'); setFreshness(v.fresh || 'all'); setFv({ ...v, sort: '', fresh: '' }); };

  const changeTab = (key) => {
    if (key === tab) return;
    setTab(key);
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  return (
    <div className="min-h-screen pb-28 lg:pb-10" dir={dir}>
      <div className="mx-auto w-full max-w-[1680px] px-4 pt-4 sm:px-6 lg:pt-6 lg:px-6">
        <PageHead title={t('latest.title')} note={t(DESCRIPTIONS[tab][type])} />
      </div>

      {/* Only the choice of list stays on screen while scrolling. */}
      <div className="sticky top-header-safe z-30 sticky-bar border-b border-white/[0.05] bg-background/92 backdrop-blur-xl">
        <div className="lg:mx-auto lg:flex lg:max-w-[1680px] lg:items-center">
        <div className="mx-auto flex w-full max-w-[1680px] items-center gap-1.5 overflow-x-auto px-4 pt-2 scrollbar-hide sm:gap-2 sm:px-6 lg:mx-0 lg:w-auto lg:pb-2 lg:pe-2 lg:ps-6">
          {TABS.map(({ key, labelKey, Icon }) => {
            const active = tab === key;
            return (
              <button
                key={key}
                onClick={() => changeTab(key)}
                className={`relative flex h-10 flex-shrink-0 flex-grow items-center justify-center gap-1.5 rounded-full border px-2 transition-colors sm:flex-none sm:px-4 active:scale-95 ${
                  active ? 'border-transparent text-primary' : 'border-white/[0.07] text-muted-foreground'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="latest-tab"
                    transition={indicatorTransition}
                    className="absolute inset-0 rounded-full border border-primary/55 bg-primary/[0.13]"
                  />
                )}
                <Icon size={13} className="relative hidden flex-shrink-0 sm:block" />
                <span className="relative text-[11px] font-black whitespace-nowrap">{t(labelKey || `latest.tab.episodes.${epsType}`)}</span>
              </button>
            );
          })}
        </div>

        <div className="mx-auto flex w-full max-w-[1680px] items-center justify-between gap-2 px-4 py-2 sm:px-6 lg:mx-0 lg:min-w-0 lg:flex-1 lg:pe-6 lg:ps-2">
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
                  className={`relative flex items-center gap-1 px-3 py-1.5 rounded-lg text-[11px] font-bold transition-colors ${active ? 'text-primary-foreground' : 'text-muted-foreground'}`}
                >
                  {active && (
                    <motion.span
                      layoutId="latest-type"
                      transition={indicatorTransition}
                      className="absolute inset-0 rounded-lg bg-primary"
                    />
                  )}
                  <Icon size={11} className="relative" /> <span className="relative">{t(labelKey)}</span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2">
            <FilterTrigger value={value} onOpen={() => setFilterOpen(true)} defaultSort="newest" />
          </div>
        </div>
        </div>
      </div>

      <div className="mx-auto w-full max-w-[1680px] px-4 py-4 sm:px-6 lg:px-6">
        {tab === 'episodes' && <LatestEpisodesPage mediaType={epsType} filter={active} freshness={freshness} sort={sort} />}
        {tab === 'new' && <NewWorksPage mediaType={newType} filter={active} freshness={freshness} sort={sort} />}
        {tab === 'following' && <FollowingPage mediaType={followType} filter={active} freshness={freshness} sort={sort} />}
        {tab === 'favorites' && <FollowingPage source="favorites" mediaType={favType} filter={active} freshness={freshness} sort={sort} />}
      </div>

      <UnifiedFilter open={filterOpen} onClose={() => setFilterOpen(false)} value={value} onChange={setValue} defaultSort="newest" kind={type}
        facets={['sort', 'fresh', 'type', 'status', 'year', 'season', 'length', 'score', 'genres']} options={filterOptions} />
    </div>
  );
}