import { useFirstScreen } from '@/hooks/useFirstScreen';
import { CardSpace } from '@/components/media/Volume';
import PageHead from '@/components/PageHead';
import { useMemo, useState } from 'react';
import PosterCard from '@/components/media/PosterCard';
import { useAppearance, gridColsClass } from '@/lib/appearance';
import { Heart } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { getSection, useLibraryVersion } from '../lib/storage';
import { openQuickActions } from '../lib/quickActions';
import { useScrollRestoration } from '../hooks/useScrollRestoration';
import { savedWork } from '../lib/multiSelect';
import StatusTabs from '../components/StatusTabs';
import EmptyState from '../components/EmptyState';
import { useLang } from '../lib/i18n';
import { detailPathFor } from '../lib/workId';
import UnifiedFilter, { EMPTY_FILTER, FilterTrigger } from '../components/UnifiedFilter';
import { matchesFilter } from '../lib/filterMatch';
import { forSection } from '../lib/searchUrl';
import { narrows } from '../lib/filterSpec';
import { presentTypes } from '../lib/filterOptions';
import { presentGenreIds } from '../lib/genres';
import { favoriteWorks } from '../lib/favoriteWorks';
import { useFilterable } from '../hooks/useFilterable';

const sectionOf = (item) => (item.type === 'manga' ? 'manga' : 'anime');
const FACETS = ['type', 'status', 'year', 'season', 'length', 'score', 'genres'];
const SHARED = ['type', 'status', 'year', 'score', 'genres']; // what anime and manga both have

export default function Favorites() {
  const shows = useFirstScreen();
  const { t } = useLang();
  const TYPE_TABS = [
    { value: 'all', label: t('favorites.tab.all') },
    { value: 'anime', label: t('favorites.tab.anime') },
    { value: 'manga', label: t('favorites.tab.manga') },
  ];
  const appearance = useAppearance();
  const libVersion = useLibraryVersion(); // re-render when cloud sync refreshes the cache
  const navigate = useNavigate();
  useScrollRestoration('favorites');
  const items = useMemo(() => getSection('favorites'), [libVersion]);
  const [typeFilter, setTypeFilter] = useState('all');

  const [filter, setFilter] = useState(EMPTY_FILTER);
  const [filterOpen, setFilterOpen] = useState(false);
  const kind = typeFilter === 'manga' ? 'manga' : 'anime';

  // A favourite saves only its name and cover; its library row and the facts
  // cache know the rest.
  const works = useMemo(() => {
    const known = new Map(['anime', 'manga'].flatMap((s) => favoriteWorks(s).map((w) => [`${s}:${w.malId}`, w])));
    return items.map((item) => {
      const malId = String(item.originalId || '').replace(/^mal_/, '');
      return { ...item, ...known.get(`${sectionOf(item)}:${malId}`), malId, card: item, section: sectionOf(item) };
    });
  }, [items]);
  const { rows, pending } = useFilterable(works, (work) => work.section, filterOpen || narrows(filter));
  const candidates = useMemo(() => rows.filter(({ work }) => typeFilter === 'all' || work.section === typeFilter), [rows, typeFilter]);
  const filtered = useMemo(() => candidates.filter((r) => matchesFilter(r.work, filter)).map((r) => r.item.card), [candidates, filter]);
  const countFor = (draft) => candidates.reduce((n, r) => n + (matchesFilter(r.work, draft) ? 1 : 0), 0);
  const availableGenres = useMemo(() => presentGenreIds(candidates.map((r) => r.work)), [candidates]);
  const options = useMemo(() => ({ type: presentTypes(candidates.map((r) => r.work)) }), [candidates]);
  const changeTab = (tab) => {
    setTypeFilter(tab);
    setFilter((f) => (tab === 'all' ? { ...f, season: '', length: '' } : { ...forSection(f, tab), length: '' }));
  };

  const tabsWithCount = TYPE_TABS.map(t => ({
    ...t,
    count: t.value === 'all' ? items.length : items.filter(i => i.type === t.value).length
  }));

  return (
    <div className="p-4 lg:p-6">
      <PageHead
        title={t('favorites.title')}
        side={items.length > 0 ? <span className="page-count">{t('favorites.count', { n: items.length })}</span> : null}
      />

      {items.length > 0 && (
        <div className="mb-3">
          <StatusTabs tabs={tabsWithCount} active={typeFilter} onChange={changeTab} />
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <FilterTrigger value={filter} onOpen={() => setFilterOpen(true)} />
          </div>
          {!!pending && narrows(filter) && <p className="mt-2 text-[11.5px] text-muted-foreground" role="status">{t('filter.factsLoading', { n: pending })}</p>}
        </div>
      )}

      {filtered.length === 0 ? (
        narrows(filter)
          ? <EmptyState icon={Heart} title={t('filter.showNone')} subtitle={t('filter.loosen')} />
          : <EmptyState icon={Heart} title={t('favorites.empty.title')} subtitle={t('favorites.empty.subtitle')} />
      ) : (
        <div className={`grid ${gridColsClass(appearance.cardSize)} gap-2.5 lg:gap-3.5`}>
          {filtered.map((item, i) => (!shows(i) ? <CardSpace key={`space-${i}`} /> :
            <FavCard key={item.id} item={item} i={i} t={t} onClick={() => navigate(detailPathFor(item.type || 'anime', String(item.originalId || '').replace(/^mal_/, '')))} />
          ))}
        </div>
      )}

      <UnifiedFilter open={filterOpen} onClose={() => setFilterOpen(false)} value={filter} onChange={setFilter} kind={kind}
        facets={typeFilter === 'all' ? SHARED : FACETS} options={options} countFor={countFor} availableGenres={availableGenres}
        note={pending ? t('filter.factsLoading', { n: pending }) : ''} />
    </div>
  );
}

function FavCard({ item, i, onClick, t }) {
  const type = item.type || 'anime';
  return (
    <div className="relative">
      <PosterCard
        image={item.imageUrl}
        title={item.title}
        type={type === 'manga' ? t('favorites.tab.manga') : t('favorites.tab.anime')}
        score={item.score}
        topRight={<Heart size={11} className="text-crimson" fill="currentColor" />}
        index={i}
        onClick={onClick}
        libraryId={String(item.originalId || '').replace(/^mal_/, '')}
        librarySection={type}
        contextItem={{ ...item, malId: String(item.originalId || '').replace(/^mal_/, '') }}
        selectItem={savedWork(item, item.originalId)}
        selectSection={type}
        onLongPress={() => openQuickActions({ ...item, malId: String(item.originalId || '').replace(/^mal_/, '') }, type)}
      />
    </div>
  );
}
