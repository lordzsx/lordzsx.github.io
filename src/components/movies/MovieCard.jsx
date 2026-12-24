import { useNavigate } from 'react-router-dom';
import Volume, { VolumeText } from '@/components/media/Volume';
import { getBestImage } from '@/lib/imageUtils';
import { getDisplayTitle } from '@/lib/titleSystem';
import { useLang } from '@/lib/i18n';
import { movieRuntime } from '@/lib/movieMeta';
import { resolveWorkStatus } from '@/lib/workStatus';


export function movieYear(item) {
  return item?.year || item?.aired?.prop?.from?.year || String(item?.aired?.from || '').slice(0, 4) || '';
}

export default function MovieCard({ item, index = 0, onClick }) {
  const navigate = useNavigate();
  const { t, lang } = useLang();
  const image = getBestImage(item?.images);
  const title = getDisplayTitle(item);
  const runtime = movieRuntime(item?.duration, lang);
  // A released film needs no state line; only what is still coming does.
  const state = resolveWorkStatus({ type: 'anime', item });
  const status = state?.code === 'FINISHED' ? null : state;
  const year = movieYear(item);
  const studio = item?.studios?.[0]?.name || '';
  const score = Number(item?.score) || null;
  const open = onClick || (() => navigate(`/movies/${item.mal_id || item.malId}`));

  return (
    <button
      type="button"
      onClick={open}
      aria-label={title}
      className={`vol-card vol-press min-w-0 text-start ${index < 18 ? 'zord-card-in' : 'zord-card-fade'}`}
      style={index < 18 ? { animationDelay: `${Math.min(index * 0.025, 0.3)}s` } : undefined}
    >
      <Volume image={image} title={title} score={score} main={runtime} />
      <VolumeText title={title} status={status} meta={[year, studio].filter(Boolean).join('، ') || t('movies.metaFallback')} />
    </button>
  );
}
