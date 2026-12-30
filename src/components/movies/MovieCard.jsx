import { useNavigate } from 'react-router-dom';
import PosterCard from '@/components/media/PosterCard';
import { getBestImage } from '@/lib/imageUtils';
import { getDisplayTitle } from '@/lib/titleSystem';
import { openQuickActions } from '@/lib/quickActions';
import { detailPathFor } from '@/lib/workId';
import { useLang } from '@/lib/i18n';
import { movieRuntime } from '@/lib/movieMeta';

export function movieYear(item) {
  return item?.year || item?.aired?.prop?.from?.year || String(item?.aired?.from || '').slice(0, 4) || '';
}

/** The shared card, told as a film: runtime on the band, year and studio under it. */
export default function MovieCard({ item, index = 0, onClick }) {
  const navigate = useNavigate();
  const { t, lang } = useLang();
  const id = item.mal_id || item.malId;
  const studio = item.studios?.[0]?.name || '';
  return (
    <PosterCard
      index={index}
      image={getBestImage(item.images)}
      title={getDisplayTitle(item)}
      score={Number(item.score) || null}
      bottomRight={movieRuntime(item.duration, lang) || null}
      meta={[movieYear(item), studio].filter(Boolean).join('، ') || t('movies.metaFallback')}
      type="Movie"
      onClick={onClick || (() => navigate(/^\d+$/.test(String(id)) ? `/movies/${id}` : detailPathFor('anime', id)))}
      onLongPress={() => openQuickActions(item, 'anime')}
      selectItem={item}
      selectSection="anime"
      libraryId={id}
      librarySection="anime"
    />
  );
}
