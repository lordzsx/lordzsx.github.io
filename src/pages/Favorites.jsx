import PageHead from '@/components/PageHead';
import { useMemo, useState } from 'react';
import PosterCard from '@/components/media/PosterCard';
import { useAppearance, gridColsClass } from '@/lib/appearance';
import { Heart } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { getSection, useLibraryVersion } from '../lib/storage';
import { openQuickActions } from '../lib/quickActions';
import { useScrollRestoration } from '../hooks/useScrollRestoration';
import StatusTabs from '../components/StatusTabs';
import EmptyState from '../components/EmptyState';
import { useLang } from '../lib/i18n';
import { isNovelFavorite } from '../lib/workKind';
import { detailPathFor } from '../lib/workId';

export default function Favorites() {
  const { t } = useLang();
  const TYPE_TABS = [
    { value: 'all', label: t('favorites.tab.all') },
    { value: 'anime', label: t('favorites.tab.anime') },
    { value: 'manga', label: t('favorites.tab.manga') },
    { value: 'novel', label: t('library.tab.novel') },
  ];
  const appearance = useAppearance();
  const libVersion = useLibraryVersion(); // re-render when cloud sync refreshes the cache
  const navigate = useNavigate();
  useScrollRestoration('favorites');
  const items = useMemo(() => {
    const rows = getSection('manga');
    return getSection('favorites').map((item) => ({ ...item, kind: isNovelFavorite(item, rows) ? 'novel' : item.type }));
  }, [libVersion]);
  const [typeFilter, setTypeFilter] = useState('all');

  const filtered = useMemo(
    () => items.filter(item => typeFilter === 'all' || item.kind === typeFilter),
    [items, typeFilter],
  );

  const tabsWithCount = TYPE_TABS.map(t => ({
    ...t,
    count: t.value === 'all' ? items.length : items.filter(i => i.kind === t.value).length
  }));

  return (
    <div className="p-4 lg:p-6">
      <PageHead
        title={t('favorites.title')}
        side={items.length > 0 ? <span className="page-count">{t('favorites.count', { n: items.length })}</span> : null}
      />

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
            <FavCard key={item.id} item={item} i={i} t={t} onClick={() => navigate(detailPathFor(item.type || 'anime', String(item.originalId || '').replace(/^mal_/, '')))} />
          ))}
        </div>
      )}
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
        meta={item.kind === 'novel' ? t('library.tab.novel') : type === 'manga' ? t('favorites.tab.manga') : t('favorites.tab.anime')}
        score={item.score}
        topRight={<Heart size={11} className="text-crimson" fill="currentColor" />}
        index={i}
        onClick={onClick}
        libraryId={String(item.originalId || '').replace(/^mal_/, '')}
        librarySection={type}
        contextItem={{ ...item, malId: String(item.originalId || '').replace(/^mal_/, '') }}
        selectSection={type}
        onLongPress={() => openQuickActions({ ...item, malId: String(item.originalId || '').replace(/^mal_/, '') }, type)}
      />
    </div>
  );
}
