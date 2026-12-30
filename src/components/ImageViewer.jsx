import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Download, Share2, ChevronLeft, ChevronRight, Loader2, Check } from 'lucide-react';
import { saveImage } from '@/lib/saveImage';
import { useLang } from '@/lib/i18n';
import { useBodyScrollLock } from '@/hooks/useBodyScrollLock';
import { useBackClose } from '@/hooks/useBackClose';

/**
 * Full-screen image viewer. Pass `images` (array) for a gallery — swipe or use
 * the arrows — or a single `imageUrl`. "تنزيل" saves the full-quality file to
 * the device (share sheet on phones → "Save image").
 */
export default function ImageViewer({ imageUrl, images, title, open, onClose, startIndex = 0 }) {
  const { t, dir } = useLang();
  const list = (images && images.length ? images : [imageUrl]).filter(Boolean);
  const [i, setI] = useState(startIndex);
  const [saving, setSaving] = useState('idle'); // idle | busy | done | error
  const touch = useRef(null);
  useBodyScrollLock(!!open);
  useBackClose(open, onClose);

  useEffect(() => { if (open) { setI(Math.min(startIndex, Math.max(0, list.length - 1))); setSaving('idle'); } }, [open, startIndex]);  
  useEffect(() => {
    if (!open) return;
    const h = (e) => {
      if (e.key === 'Escape') onClose?.();
      if (e.key === 'ArrowLeft') setI(x => Math.min(list.length - 1, x + 1));
      if (e.key === 'ArrowRight') setI(x => Math.max(0, x - 1));
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [open, list.length, onClose]);

  const cur = list[i];

  const download = async () => {
    if (!cur || saving === 'busy') return;
    setSaving('busy');
    try { await saveImage(cur, list.length > 1 ? `${title || 'image'} ${i + 1}` : title); setSaving('done'); }
    catch { setSaving('error'); }
    setTimeout(() => setSaving('idle'), 1800);
  };
  const share = async () => {
    try {
      if (navigator.share) await navigator.share({ title: title || t('imageViewer.image'), url: cur });
      else await navigator.clipboard.writeText(cur);
    } catch { /* cancelled */ }
  };

  return createPortal(
    <AnimatePresence>
      {open && cur && (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
          className="fixed inset-0 z-[180] flex touch-pan-y flex-col overscroll-contain bg-black" dir={dir} onClick={onClose}
          role="dialog" aria-modal="true" aria-label={title || t('imageViewer.image')}
          onTouchStart={(e) => { touch.current = e.touches[0].clientX; }}
          onTouchEnd={(e) => {
            if (touch.current == null) return;
            const dx = e.changedTouches[0].clientX - touch.current;
            touch.current = null;
            if (Math.abs(dx) > 50) setI(x => (dx > 0 ? Math.min(list.length - 1, x + 1) : Math.max(0, x - 1)));
          }}>
          <div className="flex items-center justify-between gap-2 px-4 z-10" style={{ paddingTop: 'calc(var(--safe-top, 0px) + 14px)' }} onClick={e => e.stopPropagation()}>
            <button onClick={onClose} aria-label={t('imageViewer.close')} className="w-10 h-10 rounded-full bg-white/10 flex items-center justify-center"><X size={18} className="text-white" /></button>
            {list.length > 1 && <span className="text-white/70 text-xs font-bold tabular-nums" dir="ltr">{i + 1} / {list.length}</span>}
            <div className="flex gap-2">
              <button onClick={share} className="flex items-center gap-1.5 px-3.5 h-10 rounded-xl bg-white/10 text-white text-xs font-bold border border-white/15"><Share2 size={14} /> {t('imageViewer.share')}</button>
              <button onClick={download} className="flex items-center gap-1.5 px-3.5 h-10 rounded-xl text-primary-foreground text-xs font-bold" style={{ background: 'rgb(var(--neon-rgb))' }}>
                {saving === 'busy' ? <Loader2 size={14} className="animate-spin" /> : saving === 'done' ? <Check size={14} /> : <Download size={14} />}
                {saving === 'done' ? t('imageViewer.saved') : saving === 'error' ? t('imageViewer.saveFailed') : t('imageViewer.download')}
              </button>
            </div>
          </div>

          <div className="flex-1 relative flex items-center justify-center p-3 min-h-0">
            <motion.img key={cur} initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.2 }}
              src={cur} alt={title} onClick={e => e.stopPropagation()} draggable={false}
              className="max-w-full max-h-full object-contain rounded-xl shadow-2xl" />
            {list.length > 1 && (
              <>
                <button onClick={(e) => { e.stopPropagation(); setI(x => Math.max(0, x - 1)); }} disabled={i === 0} aria-label={t('imageViewer.previous')}
                  className="hidden sm:flex absolute right-3 w-11 h-11 rounded-full bg-white/10 items-center justify-center text-white disabled:opacity-20"><ChevronRight size={22} /></button>
                <button onClick={(e) => { e.stopPropagation(); setI(x => Math.min(list.length - 1, x + 1)); }} disabled={i === list.length - 1} aria-label={t('imageViewer.next')}
                  className="hidden sm:flex absolute left-3 w-11 h-11 rounded-full bg-white/10 items-center justify-center text-white disabled:opacity-20"><ChevronLeft size={22} /></button>
              </>
            )}
          </div>

          {list.length > 1 && (
            <div className="flex gap-2 overflow-x-auto px-4 pb-4 justify-center" style={{ paddingBottom: 'calc(var(--safe-bottom, 0px) + 14px)' }} onClick={e => e.stopPropagation()}>
              {list.map((u, k) => (
                <button key={u + k} onClick={() => setI(k)} className={`relative flex-shrink-0 w-12 h-16 rounded-lg overflow-hidden border-2 ${k === i ? 'border-primary' : 'border-transparent opacity-60'}`}>
                  <img decoding="async" src={u} alt="" loading="lazy" className="w-full h-full object-cover" />
                  {k === 0 && <span className="absolute bottom-0 inset-x-0 bg-black/70 text-[8px] text-white font-bold">{t('imageViewer.latest')}</span>}
                </button>
              ))}
            </div>
          )}
          {title && list.length <= 1 && <p className="text-center pb-8 text-white/70 text-sm font-bold" onClick={e => e.stopPropagation()}>{title}</p>}
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
