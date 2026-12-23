import { useState, useMemo } from 'react';
import { normalizeTitle } from '../lib/franchise';
import { useNavigate } from 'react-router-dom';
import { getSection, getFavorites, toggleFavorite, bulkUpdateItems, useLibraryVersion } from '../lib/storage';
import SelectableItemCard from '../components/SelectableItemCard';
import FranchiseFolder from '../components/FranchiseFolder';
import BulkActionBar from '../components/BulkActionBar';
import { presentGenreIds } from '../lib/genres';
import UnifiedFilter, { FilterTrigger, FilterChips, EMPTY_FILTER } from '../components/UnifiedFilter';
import { libraryMatches } from '../lib/libraryFilter';
import LibraryContextMenu from '../components/LibraryContextMenu';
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
    const key = item.franchiseId ? `fr|${item.franchiseId}` : normalizeTitle(item.title || '');
    if (!groups[key]) { groups[key] = []; order.push(key); }
    groups[key].push(item);
  });
  return order.map(k => groups[k]);
}

export default function Manga() {
  useScrollRestoration('manga');
  const { t, dir } = useLang();
  useLibraryVersion(); // re-render when cloud sync refreshes the cache
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState('الكل');
  const [search, setSearch] = useState('');
  const [filters, setFilters] = useState(EMPTY_FILTER);
  const [filterOpen, setFilterOpen] = useState(false);
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState([]);
  const [refresh, setRefresh] = useState(0);

  const allItems = useMemo(() => getSection('manga'), [refresh]);
  const favorites = useMemo(() => getFavorites(), [refresh]);
  const availableGenres = useMemo(() => presentGenreIds(allItems), [allItems]);

  const filtered = useMemo(() => {
    let items = allItems;
    if (activeTab !== 'الكل') items = items.filter(i => i.status === activeTab);
    if (search.trim()) items = items.filter(i => i.title?.toLowerCase().includes(search.toLowerCase()));
    items = items.filter(i => libraryMatches(i, filters));
    return items;
  }, [allItems, activeTab, search, filters, refresh]);

  const grouped = useMemo(() => groupByFranchise(filtered), [filtered]);

  const handleSelect = (id, activate) => {
    if (activate) { setSelectionMode(true); setSelectedIds(prev => [...new Set([...prev, id])]); }
    else setSelectedIds(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]);
  };

  const handleBulkApply = (status) => {
    bulkUpdateItems('manga', selectedIds, { status });
    setSelectedIds([]);
    setSelectionMode(false);
    setRefresh(r => r + 1);
  };

  const handleCancelSelection = () => { setSelectionMode(false); setSelectedIds([]); };

  return (
    <div className="p-4 pb-32 lg:pb-10" dir={dir}>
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

      <FilterChips value={filters} onChange={setFilters} />

      {/* Status tabs */}
      <div className="flex gap-1.5 overflow-x-auto pb-2 mb-4 scrollbar-none">
        {STATUS_TABS.map(tab => (
          <button
            key={tab}
            onClick={() => setActiveTab(tab)}
            className="flex-shrink-0 px-3 py-1.5 rounded-xl text-xs font-bold border transition-all"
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
        <div className="flex flex-col items-center justify-center py-24 text-center">
          <p className="text-muted-foreground text-sm">{t('manga.noTitles')}</p>
        </div>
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
                selectionMode={selectionMode}
                selectedIds={selectedIds}
                onSelect={handleSelect}
                onClick={(item) => item.malId && navigate(detailPathFor('manga', item.malId))}
                onFavorite={(item) => { toggleFavorite({ id: `mal_${item.malId}`, title: item.title, imageUrl: item.imageUrl, score: item.score }, 'manga'); setRefresh(r => r + 1); }}
              />
            ) : (
              <LibraryContextMenu key={group[0].id} malId={group[0].malId} title={group[0].title} imageUrl={group[0].imageUrl} score={group[0].score} section="manga">
                <SelectableItemCard
                  item={group[0]}
                  index={gi}
                  isFav={favorites.some(f => f.id === `mal_${group[0].malId}`)}
                  selectionMode={selectionMode}
                  selected={selectedIds.includes(group[0].id)}
                  onSelect={handleSelect}
                  onClick={() => group[0].malId && navigate(detailPathFor('manga', group[0].malId))}
                  onFavorite={() => { toggleFavorite({ id: `mal_${group[0].malId}`, title: group[0].title, imageUrl: group[0].imageUrl, score: group[0].score }, 'manga'); setRefresh(r => r + 1); }}
                />
              </LibraryContextMenu>
            )
          ))}
        </div>
      )}

      <BulkActionBar
        selectedIds={selectedIds}
        section="manga"
        onApply={handleBulkApply}
        onCancel={handleCancelSelection}
      />
      <UnifiedFilter open={filterOpen} onClose={() => setFilterOpen(false)} value={filters} onChange={setFilters} facets={['year', 'score', 'genres']} allowExclude resultCount={filtered.length} availableGenres={availableGenres} />
    </div>
  );
}