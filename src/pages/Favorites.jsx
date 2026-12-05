import { useState } from 'react';
import PosterCard from '@/components/media/PosterCard';
import { X } from 'lucide-react';
import { useAppearance, gridColsClass } from '@/lib/appearance';
import { Heart, Tv, BookOpen } from 'lucide-react';
import { motion } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import { getSection, toggleFavorite, useLibraryVersion } from '../lib/storage';
import { useLongPress } from '../hooks/useLongPress';
import { openQuickActions } from '../lib/quickActions';
import { useScrollRestoration } from '../hooks/useScrollRestoration';
import StatusTabs from '../components/StatusTabs';
import EmptyState from '../components/EmptyState';

const TYPE_TABS = [
  { value: 'all', label: 'الكل' },
  { value: 'anime', label: 'أنمي' },
  { value: 'manga', label: 'مانجا' },
];

export default function Favorites() {
  const appearance = useAppearance();
  useLibraryVersion(); // re-render when cloud sync refreshes the cache
  const navigate = useNavigate();
  useScrollRestoration('favorites');
  const [items, setItems] = useState(() => getSection('favorites'));
  const [typeFilter, setTypeFilter] = useState('all');

  const refresh = () => setItems(getSection('favorites'));

  const filtered = items.filter(item => typeFilter === 'all' || item.type === typeFilter);

  const tabsWithCount = TYPE_TABS.map(t => ({
    ...t,
    count: t.value === 'all' ? items.length : items.filter(i => i.type === t.value).length
  }));

  const handleRemove = (item) => {
    toggleFavorite({ id: item.originalId }, item.type);
    refresh();
  };

  return (
    <div className="p-4 lg:p-6">
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-lg font-bold text-foreground">المفضلة</h2>
        {items.length > 0 && <span className="text-xs text-muted-foreground">{items.length} عنصر</span>}
      </div>

      {items.length > 0 && (
        <div className="mb-3">
          <StatusTabs tabs={tabsWithCount} active={typeFilter} onChange={setTypeFilter} />
        </div>
      )}

      {filtered.length === 0 ? (
        <EmptyState icon={Heart} title="لا توجد مفضلات" subtitle="أضف أعمالك إلى المفضلة من قسم الأنمي أو المانجا" />
      ) : (
        <div className={`grid ${gridColsClass(appearance.cardSize)} gap-2.5 lg:gap-3.5`}>
          {filtered.map((item, i) => (
            <FavCard key={item.id} item={item} i={i} onRemove={() => handleRemove(item)} onClick={() => navigate(`/discover/${item.type || "anime"}/${String(item.originalId || "").replace(/^mal_/, "")}`)} />
          ))}
        </div>
      )}
    </div>
  );
}

function FavCard({ item, i, onRemove, onClick }) {
  const type = item.type || 'anime';
  return (
    <div className="relative">
      <PosterCard
        image={item.imageUrl}
        title={item.title}
        meta={type === 'manga' ? 'مانجا' : 'أنمي'}
        score={item.score}
        topRight={<Heart size={10} className="text-red-400" fill="currentColor" />}
        index={i}
        onClick={onClick}
        onLongPress={() => openQuickActions({ ...item, malId: String(item.originalId || '').replace(/^mal_/, '') }, type)}
      />
      <button onClick={(e) => { e.stopPropagation(); onRemove(); }} aria-label="إزالة من المفضلة"
        className="absolute top-1.5 left-1.5 w-6 h-6 rounded-full bg-black/70 backdrop-blur-sm flex items-center justify-center text-white/80 hover:text-red-400">
        <X size={12} />
      </button>
    </div>
  );
}
