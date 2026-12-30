import { useEffect, useRef, useState } from 'react';
import { Tag, X } from 'lucide-react';
import { MAX_LABEL_LENGTH } from '@/lib/customLabels';
import { useLang } from '@/lib/i18n';
import { useBackClose } from '@/hooks/useBackClose';

const SUGGESTIONS = {
  chapter: [
    { ar: 'مقدمة', en: 'Prologue' },
    { ar: 'إعلان', en: 'Trailer' },
    { ar: 'نهاية الجزء', en: 'Part finale' },
    { ar: 'نهاية العمل', en: 'Series finale' },
    { ar: 'خاتمة', en: 'Epilogue' },
    { ar: 'فصل إضافي', en: 'Extra chapter' },
  ],
  episode: [
    { ar: 'مقدمة', en: 'Prologue' },
    { ar: 'إعلان', en: 'Trailer' },
    { ar: 'نهاية الموسم', en: 'Season finale' },
    { ar: 'نهاية العمل', en: 'Series finale' },
    { ar: 'ملخص', en: 'Recap' },
    { ar: 'حلقة خاصة', en: 'Special episode' },
  ],
};

/**
 * Small sheet for naming one chapter/episode. Automatic labels are still the
 * default; this writes a reader-chosen override for that exact number.
 */
export default function LabelEditor({ open, unit = 'chapter', number, value = '', onSave, onRemove, onClose }) {
  const { t, lang, dir } = useLang();
  const [text, setText] = useState(value);
  const inputRef = useRef(null);
  useBackClose(open, onClose);

  useEffect(() => {
    if (!open) return;
    setText(value);
    const timer = setTimeout(() => inputRef.current?.focus(), 80);
    return () => clearTimeout(timer);
  }, [open, value, number]);

  if (!open) return null;

  const suggestions = SUGGESTIONS[unit] || SUGGESTIONS.chapter;
  const save = () => {
    const clean = text.trim();
    if (!clean) return;
    onSave?.(clean);
    onClose?.();
  };

  return (
    <div className="fixed inset-0 z-[130] flex items-end justify-center sm:items-center" dir={dir}>
      <button type="button" aria-label={t('labels.cancel')} className="absolute inset-0 bg-black/75 backdrop-blur-sm" onClick={onClose} />
      <div className="relative w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl border border-white/10 bg-[#111] p-4 pb-5 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="flex items-center gap-1.5 text-[13px] font-black text-white">
              <Tag size={14} className="text-primary" /> {t(unit === 'episode' ? 'labels.editTitleEpisode' : 'labels.editTitle', { n: number })}
            </p>
            <p className="mt-0.5 text-[10.5px] leading-relaxed text-white/40">{t('labels.hint')}</p>
          </div>
          <button type="button" onClick={onClose} aria-label={t('labels.cancel')}
            className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full border border-white/10 bg-white/[0.05] text-white/60">
            <X size={14} />
          </button>
        </div>

        <label className="mt-3 flex h-10 items-center gap-2 rounded-xl border border-white/10 bg-white/[0.05] px-3">
          <input
            ref={inputRef}
            value={text}
            maxLength={MAX_LABEL_LENGTH}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') save(); }}
            placeholder={t('labels.placeholder')}
            className="min-w-0 flex-1 bg-transparent text-xs font-bold text-white outline-none placeholder:text-white/30"
            dir="auto"
          />
        </label>

        <div className="mt-3 flex flex-wrap gap-1.5">
          {suggestions.map((item) => {
            const label = lang === 'en' ? item.en : item.ar;
            return (
              <button key={label} type="button" onClick={() => setText(label)}
                className="rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-1 text-[10px] font-bold text-white/65 hover:text-white">
                {label}
              </button>
            );
          })}
        </div>

        <div className="mt-4 flex items-center gap-2">
          {onRemove && value ? (
            <button type="button" onClick={() => { onRemove(); onClose?.(); }}
              className="h-9 rounded-xl border border-red-400/25 bg-red-400/10 px-3 text-[10.5px] font-black text-red-300">
              {t('labels.remove')}
            </button>
          ) : null}
          <button type="button" onClick={onClose}
            className="ms-auto h-9 rounded-xl border border-white/10 bg-white/[0.04] px-3 text-[10.5px] font-bold text-white/65">
            {t('labels.cancel')}
          </button>
          <button type="button" onClick={save} disabled={!text.trim()}
            className="h-9 rounded-xl bg-primary px-4 text-[10.5px] font-black text-primary-foreground disabled:opacity-35">
            {t('labels.save')}
          </button>
        </div>
      </div>
    </div>
  );
}
