import { useNavigate } from 'react-router-dom';
import PosterCard from './PosterCard';
import { getDisplayTitle } from '@/lib/titleSystem';
import { getBestImage } from '@/lib/imageUtils';
import { prefetchDetail } from '@/lib/prefetch';
import { openQuickActions } from '@/lib/quickActions';
import { normalizeWorkType, typeLabelAr } from '@/lib/workKind';
import { detailPathFor } from '@/lib/workId';
import { useLang } from '@/lib/i18n';

export function workMeta(item, section, lang = 'ar') {
  const year = item.year || item.aired?.prop?.from?.year || (item.aired?.from || item.published?.from || '').slice(0, 4) || '';
  return [year].filter(Boolean).join(' • ');
}

/**
 * A work (Jikan/AniList-shaped item) as the shared card: tap opens the work
 * page instantly (preview + prefetch), press-and-hold opens quick actions.
 */
export default function WorkPoster({ item, section = 'anime', index = 0, meta, topRight, bottomRight, isNew, newLabel, overlayTitle, onClick }) {
  const navigate = useNavigate();
  const { lang } = useLang();
  if (!item) return null;
  const type = section === 'manga' ? 'manga' : 'anime';
  const workType = type === 'manga' ? typeLabelAr(item, lang) : normalizeWorkType(item, type);
  const isMovie = type === 'anime' && workType === 'Movie';
  const workId = item.workId || item.mal_id || item.malId;
  return (
    <PosterCard
      image={getBestImage(item.images)}
      title={getDisplayTitle(item)}
      meta={meta !== undefined ? meta : workMeta(item, type, lang)}
      score={item.score}
      topLeft={workType || null}
      topRight={topRight !== undefined ? topRight : null}
      bottomRight={bottomRight}
      isNew={isNew}
      newLabel={newLabel}
      overlayTitle={overlayTitle}
      index={index}
      onPointerDown={() => { if (workId && /^\d+$/.test(String(workId))) prefetchDetail(type, workId, item); }}
      onLongPress={() => openQuickActions(item, type)}
      selectItem={item}
      selectSection={type}
      libraryId={workId}
      librarySection={type}
      onClick={onClick || (() => {
        if (workId) { navigate(isMovie ? `/movies/${workId}` : detailPathFor(type, workId)); return; }
        if (item.aniListId) navigate(`/discover/${type}/al/${item.aniListId}`);
      })}
    />
  );
}
