import { Star } from 'lucide-react';
import { useLang } from '@/lib/i18n';
import { libraryKey } from '@/lib/libraryKey';
import { openRating, saveRating, useRatings } from '@/lib/ratings';
import { isEmpty } from '@/lib/ratingsCore';
import ScorePicker from './ScorePicker';

/**
 * The reader's rating on a work's page. `children` is the library button, which
 * shares its line. A finished work without a rating asks once, in place: no
 * window opens by itself.
 */
export default function RateWork({ work, finished = false, released = true, children }) {
  const { t } = useLang();
  const saved = useRatings()[libraryKey(work.section, work.id)];
  const mine = isEmpty(saved) ? null : saved;
  const score = mine?.s;
  return (
    <>
      <div className="flex gap-2">
        <div className="min-w-0 flex-1">{children}</div>
        {(released || mine) && (
          <button type="button" onClick={() => openRating(work)} aria-haspopup="dialog"
            aria-label={score ? `${t('rating.yours')}: ${score}` : t('rating.rate')}
            className={`flex shrink-0 items-center gap-1.5 rounded-xl border px-3.5 text-[11.5px] font-bold transition-colors ${score ? 'border-primary/40 bg-primary/10 text-primary' : 'border-border/30 bg-[#1c1c1c] text-white/85 hover:bg-[#242424]'}`}>
            <Star size={14} fill={score ? 'currentColor' : 'none'} />
            {score ? <><b className="text-[14px] font-black tabular-nums">{score}</b> {t(`rating.score.${score}`)}</> : t('rating.rate')}
          </button>
        )}
      </div>
      {finished && !mine && (
        <div className="rounded-xl border border-border/30 bg-[#1c1c1c] p-3">
          <p className="mb-2.5 text-[13px] font-black text-white">{t(work.section === 'manga' ? 'rating.askManga' : 'rating.askAnime')}</p>
          <ScorePicker onPick={(n) => saveRating(work, { score: n })} />
        </div>
      )}
      {mine?.n && (
        <button type="button" onClick={() => openRating(work)} className="block w-full rounded-xl border border-border/30 bg-[#1c1c1c] px-3 py-2.5 text-start">
          <span className="block text-[11px] font-bold text-white/50">{t('rating.note')}</span>
          <span dir="auto" className="mt-0.5 line-clamp-2 block whitespace-pre-line text-[13px] leading-relaxed text-white/85">{mine.n}</span>
        </button>
      )}
    </>
  );
}
