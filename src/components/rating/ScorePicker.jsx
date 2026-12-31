import { useLang } from '@/lib/i18n';

const SCORES = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

/** Ten numbers, one tap. Every number up to the chosen one is tinted. */
export default function ScorePicker({ value = null, onPick }) {
  const { t } = useLang();
  return (
    <div role="radiogroup" aria-label={t('rating.yours')} className="grid grid-cols-5 gap-1.5 sm:grid-cols-10">
      {SCORES.map((n) => (
        <button key={n} type="button" role="radio" aria-checked={value === n} aria-label={`${n}: ${t(`rating.score.${n}`)}`} onClick={() => onPick(n)}
          className={`h-11 rounded-xl border text-[15px] font-black tabular-nums transition-colors active:scale-95 ${
            value === n ? 'border-primary bg-primary text-primary-foreground'
              : value > n ? 'border-primary/25 bg-primary/15 text-primary'
                : 'border-white/[0.08] bg-white/[0.05] text-white/75 hover:border-primary/50 hover:text-white'}`}>
          {n}
        </button>
      ))}
    </div>
  );
}
