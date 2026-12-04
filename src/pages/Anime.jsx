import { useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search } from 'lucide-react';
import { getSection, getFavorites, toggleFavorite, bulkUpdateItems } from '../lib/storage';
import SelectableItemCard from '../components/SelectableItemCard';
import FranchiseFolder from '../components/FranchiseFolder';
import BulkActionBar from '../components/BulkActionBar';
import LibraryFilters from '../components/LibraryFilters';
import LibraryContextMenu from '../components/LibraryContextMenu';

const STATUS_TABS = ['الكل', 'يشاهد حالياً', 'مكتمل', 'مشاهدة لاحقاً', 'معلّق', 'متروك'];
const STATUS_COLORS = {
  'يشاهد حالياً':  '#22c55e',
  'مكتمل':         '#DC143C',
  'مشاهدة لاحقاً': '#3b82f6',
  'معلّق':         '#f97316',
  'متروك':         '#6b7280',
};

function normalizeTitle(title) {
  return title
    .toLowerCase()
    .replace(/\s+(season|part|cour|cours)\s*\d+/gi, '')
    .replace(/\s+\d+(st|nd|rd|th)\s+season/gi, '')
    .replace(/\s*:\s*.+/, '')
    .replace(/[^\w\u0600-\u06FF]/g, '')
    .trim();
}

function groupByFranchise(items) {
  const groups = {};
  const order = [];
  items.forEach(item => {
    const key = normalizeTitle(item.title || '');
    if (!groups[key]) { groups[key] = []; order.push(key); }
    groups[key].push(item);
  });
  return order.map(k => groups[k]);
}

export default function Anime() {
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState('الكل');
  const [search, setSearch] = useState('');
  const [filters, setFilters] = useState({ genre: '', score: '', year: '' });
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState([]);
  const [refresh, setRefresh] = useState(0);

  const allItems = useMemo(() => getSection('anime'), [refresh]);
  const favorites = useMemo(() => getFavorites(), [refresh]);

  const filtered = useMemo(() => {
    let items = allItems;
    if (activeTab !== 'الكل') items = items.filter(i => i.status === activeTab);
    if (search.trim()) items = items.filter(i => i.title?.toLowerCase().includes(search.toLowerCase()));
    if (filters.genre) items = items.filter(i => i.genre?.includes(filters.genre));
    if (filters.score) {
      const min = parseFloat(filters.score.replace('+', ''));
      items = items.filter(i => i.score && parseFloat(i.score) >= min);
    }
    if (filters.year) items = items.filter(i => i.notes?.includes(filters.year) || String(i.year || '').includes(filters.year));
    return items;
  }, [allItems, activeTab, search, filters, refresh]);

  const grouped = useMemo(() => groupByFranchise(filtered), [filtered]);

  const handleSelect = (id, activate) => {
    if (activate) { setSelectionMode(true); setSelectedIds(prev => [...new Set([...prev, id])]); }
    else setSelectedIds(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]);
  };

  const handleBulkApply = (status) => {
    bulkUpdateItems('anime', selectedIds, { status });
    setSelectedIds([]);
    setSelectionMode(false);
    setRefresh(r => r + 1);
  };

  const handleCancelSelection = () => { setSelectionMode(false); setSelectedIds([]); };

  return (
    <div className="p-4 pb-32 lg:pb-10" dir="rtl">
      {/* Header */}
      <div className="flex items-center gap-2 mb-4">
        <div className="flex-1 flex items-center gap-2 bg-muted/20 border border-border/30 rounded-xl px-3 h-10">
          <Search size={14} className="text-muted-foreground flex-shrink-0" />
          <input
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="ابحث في مكتبتك..."
            className="flex-1 bg-transparent text-sm text-foreground outline-none placeholder:text-muted-foreground/40"
          />
        </div>
        <LibraryFilters filters={filters} onChange={setFilters} />
        <span className="text-xs font-bold text-muted-foreground flex-shrink-0"
          style={filtered.length > 0 ? { color: '#39FF14', textShadow: '0 0 8px #39FF14' } : {}}>
          {filtered.length}
        </span>
      </div>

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
            {tab}
          </button>
        ))}
      </div>

      {/* Grid */}
      {filtered.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-24 text-center">
          <p className="text-muted-foreground text-sm">لا توجد عناوين</p>
        </div>
      ) : (
        <div className="space-y-3">
          {grouped.map((group, gi) => (
            group.length > 1 ? (
              <FranchiseFolder
                key={gi}
                group={group}
                section="anime"
                favorites={favorites}
                selectionMode={selectionMode}
                selectedIds={selectedIds}
                onSelect={handleSelect}
                onClick={(item) => item.malId && navigate(`/discover/anime/${item.malId}`)}
                onFavorite={(item) => { toggleFavorite({ id: `mal_${item.malId}`, title: item.title, imageUrl: item.imageUrl, score: item.score }, 'anime'); setRefresh(r => r + 1); }}
              />
            ) : (
              <div key={gi} className="grid grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-2">
                {group.map((item, i) => (
                  <LibraryContextMenu key={item.id} malId={item.malId} title={item.title} imageUrl={item.imageUrl} score={item.score} section="anime">
                    <SelectableItemCard
                      item={item}
                      index={i}
                      isFav={favorites.some(f => f.id === `mal_${item.malId}`)}
                      selectionMode={selectionMode}
                      selected={selectedIds.includes(item.id)}
                      onSelect={handleSelect}
                      onClick={() => item.malId && navigate(`/discover/anime/${item.malId}`)}
                      onFavorite={() => { toggleFavorite({ id: `mal_${item.malId}`, title: item.title, imageUrl: item.imageUrl, score: item.score }, 'anime'); setRefresh(r => r + 1); }}
                    />
                  </LibraryContextMenu>
                ))}
              </div>
            )
          ))}
        </div>
      )}

      <BulkActionBar
        selectedIds={selectedIds}
        section="anime"
        onApply={handleBulkApply}
        onCancel={handleCancelSelection}
      />
    </div>
  );
}