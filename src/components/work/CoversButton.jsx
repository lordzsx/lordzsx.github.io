import { useState } from 'react';
import { Images } from 'lucide-react';
import ImageViewer from '@/components/ImageViewer';
import WorkCovers from './WorkCovers';
import { useLang } from '@/lib/i18n';

/** The button under a work's cover: every cover it has had, then one of them full screen. */
export default function CoversButton({ covers, title }) {
  const { t } = useLang();
  const [open, setOpen] = useState(false);
  const [at, setAt] = useState(null);
  if (!covers.length) return null;
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={t('workCovers.title')}
        className="mt-2 w-full h-8 rounded-lg flex items-center justify-center gap-1.5 border border-white/10 bg-white/[0.04] text-[10px] font-bold text-white/60 hover:text-white active:scale-95 transition-transform"
      >
        <Images size={12} className="text-primary" />
        <span className="truncate">{t('workCovers.button', { n: covers.length })}</span>
      </button>
      <WorkCovers covers={covers} title={title} open={open} onClose={() => setOpen(false)} onPick={(i) => { setOpen(false); setAt(i); }} />
      <ImageViewer imageUrl={undefined} images={covers.map((c) => c.full)} title={title} open={at !== null} startIndex={at || 0} onClose={() => setAt(null)} />
    </>
  );
}
