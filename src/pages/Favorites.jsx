import { useMemo, useState } from 'react';
import PosterCard from '@/components/media/PosterCard';
import { X } from 'lucide-react';
import { useAppearance, gridColsClass } from '@/lib/appearance';
import { Heart } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { getSection, toggleFavorite, useLibraryVersion } from '../lib/storage';
import { openQuickActions } from '../lib/quickActions';
import { useScrollRestoration } from '../hooks/useScrollRestoration';
import StatusTabs from '../components/StatusTabs';
import EmptyState from '../components/EmptyState';
import { useLang } from '../lib/i18n';
import { detailPathFor } from '../lib/workId';

export default function Favorites() {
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

  const filtered = useMemo(
    () => items.filter(item => typeFilter === 'all' || item.type === typeFilter),
    [items, typeFilter],
  );

  const tabsWithCount = TYPE_TABS.map(t => ({
    ...t,
    count: t.value === 'all' ? items.length : items.filter(i => i.type === t.value).length
  }));

  const handleRemove = (item) => {
    toggleFavorite({ id: item.originalId }, item.type);
  };

  return (
    <div className="p-4 lg:p-6">
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-lg font-bold text-foreground">{t('favorites.title')}</h2>
        {items.length > 0 && <span className="text-xs text-muted-foreground">{t('favorites.count', { n: items.length })}</span>}
      </div>

      {items.length > 0 && (
        <div className="mb-3">
          <StatusTabs tabs={tabsWithCount} active={typeFilter} onChange={setTypeFilter} />
        </div>
      )}

      {filtered.length === 0 ? (
        <EmptyState icon={Heart} title={t('favorites.empty.title')} subtitle={t('favorites.empty.subtitle')} />
      ) : (
        <div className={`grid ${gridColsClass(appearance.cardSize)} gap-2.5 lg:gap-3.5`}>
          {filtered.map((item, i) => (
            <FavCard key={item.id} item={item} i={i} t={t} onRemove={() => handleRemove(item)} onClick={() => navigate(detailPathFor(item.type || 'anime', String(item.originalId || '').replace(/^mal_/, '')))} />
          ))}
        </div>
      )}
    </div>
  );
}

function FavCard({ item, i, onRemove, onClick, t }) {
  const type = item.type || 'anime';
  return (
    <div className="relative">
      <PosterCard
        image={item.imageUrl}
        title={item.title}
        meta={type === 'manga' ? t('favorites.tab.manga') : t('favorites.tab.anime')}
        score={item.score}
        topRight={<Heart size={10} className="text-red-400" fill="currentColor" />}
        index={i}
        onClick={onClick}
        libraryId={String(item.originalId || '').replace(/^mal_/, '')}
        librarySection={type}
        contextItem={{ ...item, malId: String(item.originalId || '').replace(/^mal_/, '') }}
        selectSection={type}
        onLongPress={() => openQuickActions({ ...item, malId: String(item.originalId || '').replace(/^mal_/, '') }, type)}
      />
      <button onClick={(e) => { e.stopPropagation(); onRemove(); }} aria-label={t('favorites.remove')}
        className="absolute top-1.5 left-1.5 w-6 h-6 rounded-full bg-black/80 flex items-center justify-center text-white/80 hover:text-red-400">
        <X size={12} />
      </button>
    </div>
  );
}
