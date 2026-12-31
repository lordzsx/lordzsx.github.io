import { useEffect, useState } from 'react';
import BottomSheet from '@/components/ui/BottomSheet';
import { enterToSend } from '@/lib/enterToSend';
import { useLang } from '@/lib/i18n';
import { getRating, saveRating } from '@/lib/ratings';
import { MAX_NOTE } from '@/lib/ratingsCore';
import ScorePicker from './ScorePicker';

/** The one rating window of the app; openRating(work) opens it. */
export default function RatingHost() {
  const { t } = useLang();
  const [open, setOpen] = useState(false);
  const [work, setWork] = useState(null);
  const [had, setHad] = useState(false);
  const [score, setScore] = useState(null);
  const [note, setNote] = useState('');

  useEffect(() => {
    const show = (event) => {
      const next = event.detail;
      const saved = getRating(next.section, next.id);
      setWork(next); setHad(!!saved); setScore(saved?.s ?? null); setNote(saved?.n || ''); setOpen(true);
    };
    window.addEventListener('zord-rate', show);
    return () => window.removeEventListener('zord-rate', show);
  }, []);

  const close = () => setOpen(false);
  const save = () => { if (score || note.trim() || had) saveRating(work, { score, note }); close(); };
  const remove = () => { saveRating(work, {}); close(); };

  return (
    <BottomSheet open={open} onClose={close} title={t('rating.yours')} layer="z-[310]">
      <div className="overflow-y-auto px-5 pb-5">
        <p dir="auto" className="truncate text-right text-[13px] text-muted-foreground">{work?.title}</p>
        <p className="mb-3 mt-4 flex h-9 items-baseline gap-2" aria-live="polite">
          {score ? (
            <><b className="text-[32px] font-black leading-none tabular-nums text-primary">{score}</b><span className="text-[16px] font-black text-foreground">{t(`rating.score.${score}`)}</span></>
          ) : <span className="text-[15px] text-muted-foreground">{t('rating.pick')}</span>}
        </p>
        <ScorePicker value={score} onPick={(n) => setScore(n === score ? null : n)} />
        <label htmlFor="rating-note" className="mb-1.5 mt-5 block text-[14px] font-black text-foreground">{t('rating.note')}</label>
        <textarea id="rating-note" dir="auto" rows={3} maxLength={MAX_NOTE} value={note} onChange={(e) => setNote(e.target.value)} onKeyDown={enterToSend(save)}
          placeholder={t('rating.notePlaceholder')}
          className="w-full resize-none rounded-xl border border-white/10 bg-white/[0.05] px-3.5 py-2.5 text-[16px] leading-relaxed text-foreground outline-none placeholder:text-white/40 focus:border-primary" />
        <p className="mt-1 text-[12px] text-muted-foreground">{t('rating.notePrivate')}</p>
        <div className="mt-4 flex gap-2.5">
          <button type="button" onClick={save} disabled={!score && !note.trim() && !had} className="h-12 flex-1 rounded-xl bg-primary text-[15px] font-black text-primary-foreground disabled:opacity-40">{t('rating.save')}</button>
          {had && <button type="button" onClick={remove} className="h-12 rounded-xl border border-red-400/25 px-4 text-[14px] font-bold text-red-400">{t('rating.remove')}</button>}
        </div>
      </div>
    </BottomSheet>
  );
}
