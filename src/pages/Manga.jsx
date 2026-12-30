import { matchesAnyName, uniqueParts } from '@/lib/partOrder';
import { seriesFamily } from '@/lib/partOrder';
import { useState, useMemo } from 'react';
import { normalizeTitle } from '../lib/franchise';
import { useNavigate } from 'react-router-dom';
import { getSection, getFavorites, toggleFavorite, useLibraryVersion } from '../lib/storage';
import PageHead from '../components/PageHead';
import { ListEmpty } from '../components/media/ListStates';
import SelectableItemCard from '../components/SelectableItemCard';
import FranchiseFolder from '../components/FranchiseFolder';
import { presentGenreIds } from '../lib/genres';
import UnifiedFilter, { FilterTrigger, EMPTY_FILTER } from '../components/UnifiedFilter';
import { matchesFilter } from '../lib/filterMatch';
import { narrows } from '../lib/filterSpec';
import { presentTypes } from '../lib/filterOptions';
import { useFilterable } from '../hooks/useFilterable';
import { useSelectAllSource } from '../lib/multiSelect';
import { Search } from 'lucide-react';
import { useLang } from '../lib/i18n';
import { detailPathFor } from '../lib/workId';
import { useScrollRestoration } from '../hooks/useScrollRestoration';

const STATUS_TABS = ['الكل', 'يقرأ حالياً', 'مكتمل', 'قراءة لاحقاً', 'معلّق', 'متروك'];
const STATUS_COLORS = {
  'يقرأ حالياً':   '#22c55e',
  'مكتمل':         '#DC143C',
  'قراءة لاحقاً':  '#3b82f6',
  'معلّق':         '#f97316',
  'متروك':         '#6b7280',
};
// Tab value is the internal matching/storage key (never translate); this
// only maps it to a display label, same pattern as QuickActionsHost.
function statusTabLabel(status, t) {
  const map = {
    'الكل': t('library.status.all'),
    'يقرأ حالياً': t('library.status.reading'),
    'مكتمل': t('library.status.completed'),
    'قراءة لاحقاً': t('library.status.planToRead'),
    'معلّق': t('library.status.onHold'),
    'متروك': t('library.status.dropped'),
  };
  return map[status] || status;
}


// Group parts of one franchise. Works added through the "whole series" popup
// (or the library's franchise backfill) carry a franchiseId from AniList's
// own relation graph (prequel/sequel/side-story edges), which is reliable
// across title changes a text heuristic can't follow (different subtitle,
// a romanized vs. official name, etc.) -- this matches Library.jsx's
// grouping. Older items with no franchiseId yet still fall back to the
// title-based key so they aren't left ungrouped.
function groupByFranchise(items) {
  const groups = {};
  const order = [];
  items.forEach(item => {
    const key = item.franchiseId ? `fr|${item.franchiseId}${seriesFamily(item.title)}` : normalizeTitle(item.title || '');
    if (!groups[key]) { groups[key] = []; order.push(key); }
    groups[key].push(item);
  });
  return order.map(k => uniqueParts(groups[k]));
}

export default function Manga() {
  useScrollRestoration('manga');
  const { t, dir } = useLang();
  const libVersion = useLibraryVersion(); // re-render when cloud sync refreshes the cache
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState('الكل');
  const [search, setSearch] = useState('');
  const [filters, setFilters] = useState(EMPTY_FILTER);
  const [filterOpen, setFilterOpen] = useState(false);
  const [refresh, setRefresh] = useState(0);

  const allItems = useMemo(() => getSection('manga'), [refresh, libVersion]);
  const favorites = useMemo(() => getFavorites(), [refresh, libVersion]);
  const { rows, pending } = useFilterable(allItems, 'manga', filterOpen || narrows(filters));
  const availableGenres = useMemo(() => presentGenreIds(rows.map((r) => r.work)), [rows]);
  const filterOptions = useMemo(() => ({ type: presentTypes(rows.map((r) => r.work)) }), [rows]);

  const candidates = useMemo(() => rows.filter(({ item }) => (activeTab === 'الكل' || item.status === activeTab)
    && (!search.trim() || matchesAnyName(item, search))), [rows, activeTab, search]);
  const filtered = useMemo(() => candidates.filter((r) => matchesFilter(r.work, filters)).map((r) => r.item), [candidates, filters]);
  const countFor = (draft) => candidates.reduce((n, r) => n + (matchesFilter(r.work, draft) ? 1 : 0), 0);

  const grouped = useMemo(() => groupByFranchise(filtered), [filtered]);

  useSelectAllSource(filtered, 'manga');

  return (
    <div className="p-4 pb-32 lg:pb-10" dir={dir}>
      <PageHead title={t('library.tab.manga')} />
      {/* Header */}
      <div className="flex items-center gap-2 mb-4">
        <div className="flex-1 flex items-center gap-2 bg-muted/20 border border-border/30 rounded-xl px-3 h-10">
          <Search size={14} className="text-muted-foreground flex-shrink-0" />
          <input
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder={t('manga.searchPlaceholder')}
            className="flex-1 bg-transparent text-sm text-foreground outline-none placeholder:text-muted-foreground/40"
          />
        </div>
        <FilterTrigger value={filters} onOpen={() => setFilterOpen(true)} />
        <span className="text-xs font-bold flex-shrink-0"
          style={filtered.length > 0 ? { color: 'rgb(var(--neon-rgb))', textShadow: '0 0 8px rgb(var(--neon-rgb))' } : { color: 'hsl(var(--muted-foreground))' }}>
          {filtered.length}
        </span>
      </div>


      {/* Status tabs */}
      <div className="flex gap-1.5 overflow-x-auto pb-2 mb-4 scrollbar-none">
        {STATUS_TABS.map(tab => (
          <button
            key={tab}
            onClick={() => setActiveTab(tab)}
            className="flex-shrink-0 min-h-[40px] px-3.5 rounded-xl text-xs font-bold border transition-all"
            style={activeTab === tab ? {
              background: `${STATUS_COLORS[tab] || '#DC143C'}22`,
              borderColor: `${STATUS_COLORS[tab] || '#DC143C'}60`,
              color: STATUS_COLORS[tab] || '#DC143C',
            } : {
              background: 'rgba(255,255,255,0.04)',
              borderColor: 'rgba(255,255,255,0.12)',
              color: 'hsl(var(--muted-foreground))'
            }}
          >
            {statusTabLabel(tab, t)}
          </button>
        ))}
      </div>

      {/* Grid */}
      {filtered.length === 0 ? (
        search.trim() || narrows(filters) || activeTab !== 'الكل'
          ? <ListEmpty message={t('manga.noTitles')} />
          : <ListEmpty message={t('library.emptyHint')} actionLabel={t('library.exploreWorks')} onAction={() => navigate('/discover?type=manga')} />
      ) : (
        /* One flat grid: a franchise folder is one cell, exactly like a single work */
        <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 xl:grid-cols-7 2xl:grid-cols-8 gap-2 lg:gap-3 items-stretch">
          {grouped.map((group, gi) => (
            group.length > 1 ? (
              <FranchiseFolder
                key={`folder-${gi}`}
                group={group}
                section="manga"
                favorites={favorites}
                onClick={(item) => item.malId && navigate(detailPathFor('manga', item.malId))}
                onFavorite={(item) => { toggleFavorite({ id: `mal_${item.malId}`, title: item.title, imageUrl: item.imageUrl, score: item.score }, 'manga'); setRefresh(r => r + 1); }}
              />
            ) : (
              <SelectableItemCard
                key={group[0].id}
                section="manga"
                item={group[0]}
                index={gi}
                isFav={favorites.some(f => f.id === `mal_${group[0].malId}`)}
                onClick={() => group[0].malId && navigate(detailPathFor('manga', group[0].malId))}
                onFavorite={() => { toggleFavorite({ id: `mal_${group[0].malId}`, title: group[0].title, imageUrl: group[0].imageUrl, score: group[0].score }, 'manga'); setRefresh(r => r + 1); }}
              />
            )
          ))}
        </div>
      )}

      <UnifiedFilter open={filterOpen} onClose={() => setFilterOpen(false)} value={filters} onChange={setFilters} kind="manga"
        facets={['type', 'status', 'year', 'season', 'length', 'score', 'genres']} options={filterOptions}
        countFor={countFor} availableGenres={availableGenres} note={pending ? t('filter.factsLoading', { n: pending }) : ''} />
    </div>
  );
}