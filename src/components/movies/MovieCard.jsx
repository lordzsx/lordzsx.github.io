import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Clapperboard, Play, Star } from 'lucide-react';
import { getBestImage } from '@/lib/imageUtils';
import { getDisplayTitle } from '@/lib/titleSystem';
import { useLang } from '@/lib/i18n';
import { movieRuntime, movieStatusKey } from '@/lib/movieMeta';


export function movieYear(item) {
  return item?.year || item?.aired?.prop?.from?.year || String(item?.aired?.from || '').slice(0, 4) || '';
}

export default function MovieCard({ item, index = 0, onClick }) {
  const navigate = useNavigate();
  const { t, lang } = useLang();
  const [broken, setBroken] = useState(false);
  const image = getBestImage(item?.images);
  const title = getDisplayTitle(item);
  const runtime = movieRuntime(item?.duration, lang);
  const statusKey = movieStatusKey(item?.status || item?.airingStatus);
  const year = movieYear(item);
  const studio = item?.studios?.[0]?.name || '';
  const score = Number(item?.score) || null;
  const open = onClick || (() => navigate(`/movies/${item.mal_id || item.malId}`));

  return (
    <button
      type="button"
      onClick={open}
      aria-label={title}
      className={`group min-w-0 text-start ${index < 18 ? 'zord-card-in' : 'zord-card-fade'}`}
      style={index < 18 ? { animationDelay: `${Math.min(index * 0.025, 0.3)}s` } : undefined}
    >
      <div className="relative aspect-[2/3] overflow-hidden rounded-2xl border border-white/[0.08] bg-muted/25 transition-colors group-hover:border-neon/45">
        {image && !broken ? (
          <img
            src={image}
            alt={title}
            loading="lazy"
            decoding="async"
            draggable={false}
            onError={() => setBroken(true)}
            className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.04]"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center bg-gradient-to-b from-neon/10 to-card">
            <span className="text-4xl font-black text-muted-foreground/20">{title.charAt(0)}</span>
          </div>
        )}

        <span className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/10 to-transparent" />

        <span className="absolute start-1.5 top-1.5 inline-flex items-center gap-1 rounded-md border border-white/15 bg-black/75 px-1.5 py-0.5 text-[8.5px] font-black leading-none text-white backdrop-blur-sm">
          <Clapperboard size={9} /> {t('movies.badge')}
        </span>

        {statusKey ? (
          <span className="absolute end-1.5 top-1.5 max-w-[68%] truncate rounded-md border border-white/15 bg-black/75 px-1.5 py-0.5 text-[8px] font-black leading-none text-white/85 backdrop-blur-sm">
            {t(statusKey)}
          </span>
        ) : null}

        {score ? (
          <span className="absolute bottom-1.5 start-1.5 inline-flex items-center gap-0.5 rounded-md bg-black/80 px-1.5 py-0.5 text-[10px] font-black leading-none text-white">
            <Star size={9} className="text-yellow-400" fill="currentColor" /> {score.toFixed(1)}
          </span>
        ) : null}

        {runtime ? (
          <span className="absolute bottom-1.5 end-1.5 rounded-md border border-white/15 bg-black/85 px-1.5 py-0.5 text-[9px] font-black leading-none text-white">
            {runtime}
          </span>
        ) : null}

        <span className="absolute inset-0 flex items-center justify-center opacity-0 transition-opacity group-hover:opacity-100">
          <span className="flex h-12 w-12 items-center justify-center rounded-full border border-white/25 bg-black/60 text-white shadow-xl backdrop-blur-sm">
            <Play size={18} fill="currentColor" />
          </span>
        </span>
      </div>

      <div className="px-0.5 pt-1.5">
        <p className="line-clamp-2 text-[11.5px] font-bold leading-snug text-foreground" dir="auto">{title}</p>
        <p className="mt-0.5 truncate text-[10px] text-muted-foreground/80">
          {[year, studio, statusKey ? t(statusKey) : ''].filter(Boolean).join(' • ') || t('movies.metaFallback')}
        </p>
      </div>
    </button>
  );
}
