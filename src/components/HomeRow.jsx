import { useNavigate } from 'react-router-dom';
import PosterCard from '@/components/media/PosterCard';
import SectionHeader from '@/components/media/SectionHeader';
import HScrollRow, { ROW_ITEM } from '@/components/media/HScrollRow';
import { RowSkeleton, ListEmpty, ListError } from '@/components/media/ListStates';
import { getBestImage } from '@/lib/imageUtils';
import { getDisplayTitle } from '@/lib/titleSystem';
import { isNewRelease } from '@/lib/newBadge';
import { openQuickActions } from '@/lib/quickActions';
import { typeLabelAr } from '@/lib/workKind';
import { prefetchDetail } from '@/lib/prefetch';
import { useLang } from '@/lib/i18n';
import { detailPathFor } from '@/lib/workId';

const MANGA_TYPES = ['MANGA', 'Manhwa', 'Manhua', 'manga', 'manhwa', 'manhua'];

/**
 * A horizontal Home row built on the shared PosterCard. Long-press starts
 * multi-select (or the quick actions), a tap navigates — same as before.
 */
export default function HomeRow({
  title, emoji, subtitle, items, section, badgeFn, badgeKeyFn, onClick,
  selectionMode, isSelected, onStartSelect, onToggle,
  loading, error, onRetry, onViewAll,
}) {
  const navigate = useNavigate();
  const { t, lang, dir } = useLang();
  const list = items || [];
  const typeOf = (it) => section || (MANGA_TYPES.includes(it.type) ? 'manga' : 'anime');

  const isMovie = (it) => typeOf(it) === 'anime' && (it.type === 'Movie' || it.type === 'MOVIE' || it.format === 'MOVIE');

  const open = (it) => {
    if (onClick) return onClick(it);
    const mid = it.workId || it.mal_id || it.malId;
    if (mid) {
      if (isMovie(it)) { navigate(`/movies/${mid}`); return; }
      navigate(detailPathFor(typeOf(it), mid), {
        state: { autoTab: it.latestChapter ? 'chapters' : 'episodes' },
      });
    }
  };

  const body = () => {
    if (list.length === 0 && loading) return <RowSkeleton />;
    if (list.length === 0 && error) return <ListError onRetry={onRetry} />;
    if (list.length === 0) {
      return <ListEmpty message={t('homerow.empty')} actionLabel={t('nav.discover')} onAction={() => navigate('/discover')} />;
    }
    return (
      <HScrollRow>
        {list.map((it, i) => {
          const mid = it.workId || it.mal_id || it.malId;
          return (
            <PosterCard
              key={`${mid || i}-${i}`}
              className={ROW_ITEM}
              index={i}
              image={getBestImage(it.images) || it.imageUrl}
              title={getDisplayTitle(it) || it.title}
              meta={it.year ? String(it.year) : ''}
              score={it.score}
              topLeft={typeLabelAr(it, lang)}
              topRight={badgeFn?.(it)}
              isNew={isNewRelease(badgeKeyFn?.(it))}
              selectionMode={selectionMode}
              selected={!!isSelected?.(it, section)}
              onPointerDown={() => { if (mid) prefetchDetail(typeOf(it), mid, it); }}
              onClick={() => open(it)}
              onToggle={() => onToggle?.(it, typeOf(it))}
              selectItem={onStartSelect ? undefined : it}
              contextItem={it}
              selectSection={typeOf(it)}
              libraryId={mid}
              librarySection={typeOf(it)}
              onLongPress={() => {
                if (onStartSelect) return onStartSelect(it, typeOf(it));
                openQuickActions(it, typeOf(it));
              }}
            />
          );
        })}
      </HScrollRow>
    );
  };

  return (
    <section className="mb-6" dir={dir}>
      <SectionHeader emoji={emoji} title={title} subtitle={subtitle} onViewAll={onViewAll} />
      {body()}
    </section>
  );
}