import { useState } from 'react';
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
        <div className="grid grid-cols-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-2 lg:gap-3">
          {filtered.map((item, i) => (
            <FavCard key={item.id} item={item} i={i} onRemove={() => handleRemove(item)} onClick={() => navigate(`/discover/${item.type || "anime"}/${String(item.originalId || "").replace(/^mal_/, "")}`)} />
          ))}
        </div>
      )}
    </div>
  );
}

function FavCard({ item, i, onRemove, onClick }) {
  const lp = useLongPress(() => openQuickActions(
    { ...item, malId: item.originalId?.replace(/^mal_/, '') },
    item.type || 'anime'
  ));
  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: i * 0.05 }}
      whileHover={{ y: -4 }}
      onClick={lp.wrapClick(onClick)}
      onPointerDown={lp.onPointerDown}
      onPointerUp={lp.onPointerUp}
      onPointerLeave={lp.onPointerLeave}
      onPointerCancel={lp.onPointerCancel}
      className="group relative rounded-xl overflow-hidden bg-card border border-crimson/20 hover:border-crimson/40 transition-all cursor-pointer"
    >
      <div className="aspect-[3/4] relative overflow-hidden">
        {item.imageUrl ? (
          <img src={item.imageUrl} alt={item.title} className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105" loading="lazy" />
        ) : (
          <div className="w-full h-full bg-gradient-to-b from-crimson/10 to-charcoal flex items-center justify-center">
            <span className="text-3xl font-bold text-muted-foreground/20">{item.title?.charAt(0)}</span>
          </div>
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/10 to-transparent" />
        <div className="absolute top-1.5 left-1.5 flex items-center gap-0.5 glass rounded-md px-1.5 py-0.5">
          <Heart size={9} className="text-crimson" fill="currentColor" />
          <span className="text-[9px] text-crimson font-bold">نخبة</span>
        </div>
        <div className="absolute top-1.5 right-1.5">
          {item.type === 'anime' ? <Tv size={11} className="text-neon" /> : <BookOpen size={11} className="text-blue-400" />}
        </div>
        <button onClick={onRemove} className="absolute bottom-10 left-1 opacity-0 group-hover:opacity-100 transition-opacity text-[9px] text-crimson glass rounded px-1.5 py-0.5">إزالة</button>
        <div className="absolute bottom-0 left-0 right-0 p-2">
          <h3 className="text-xs font-bold text-white line-clamp-2" dir="auto">{item.title}</h3>
        </div>
      </div>
    </motion.div>
  );
}