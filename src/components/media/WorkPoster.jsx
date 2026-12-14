import { useNavigate } from 'react-router-dom';
import PosterCard from './PosterCard';
import { getDisplayTitle } from '@/lib/titleSystem';
import { getBestImage } from '@/lib/imageUtils';
import { prefetchDetail } from '@/lib/prefetch';
import { openQuickActions } from '@/lib/quickActions';
import { mangaKind, typeLabelAr } from '@/lib/workKind';
import { isBlocked } from '@/lib/contentFilter';

const ANIME_TYPE_AR = { TV: 'مسلسل', Movie: 'فلم', OVA: 'OVA', ONA: 'ONA', Special: 'خاصة', Music: 'موسيقى', 'TV Special': 'خاصة' };

export function workMeta(item, section) {
  const year = item.year || item.aired?.prop?.from?.year || (item.aired?.from || item.published?.from || '').slice(0, 4) || '';
  const kind = section === 'manga' ? typeLabelAr(item) : (ANIME_TYPE_AR[item.type] || item.type);
  return [kind, year].filter(Boolean).join(' • ');
}

/**
 * A work (Jikan/AniList-shaped item) as the shared card: tap opens the work
 * page instantly (preview + prefetch), press-and-hold opens quick actions.
 */
export default function WorkPoster({ item, section = 'anime', index = 0, meta, topRight, bottomRight, isNew, newLabel, overlayTitle, onClick }) {
  const navigate = useNavigate();
  if (!item || isBlocked(item)) return null;
  const type = section === 'manga' ? 'manga' : 'anime';
  const kind = type === 'manga' ? mangaKind(item) : null;
  return (
    <PosterCard
      image={getBestImage(item.images)}
      title={getDisplayTitle(item)}
      meta={meta !== undefined ? meta : workMeta(item, type)}
      score={item.score}
      topRight={topRight !== undefined ? topRight : (kind ? typeLabelAr(item) : null)}
      bottomRight={bottomRight}
      isNew={isNew}
      newLabel={newLabel}
      overlayTitle={overlayTitle}
      index={index}
      onPointerDown={() => { if (item.mal_id) prefetchDetail(type, item.mal_id, item); }}
      onLongPress={() => openQuickActions(item, type)}
      selectItem={item}
      selectSection={type}
      libraryId={item.mal_id || item.malId}
      librarySection={type}
      onClick={onClick || (() => item.mal_id && navigate(`/discover/${type}/${item.mal_id}`))}
    />
  );
}
