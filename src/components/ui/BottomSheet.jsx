import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { X } from 'lucide-react';
import { useLang } from '@/lib/i18n';
import { sheetTransition } from '@/lib/motion';
import { useBodyScrollLock } from '@/hooks/useBodyScrollLock';
import { useBackClose } from '@/hooks/useBackClose';

/** Bottom sheet on a phone, centred panel with room to spare. */
export default function BottomSheet({ open, onClose, title, children, tall = false, layer = 'z-[82]' }) {
  const { lang, dir } = useLang();
  const box = useRef(null);
  const close = useRef(onClose); close.current = onClose;
  useBodyScrollLock(open);
  useBackClose(open, onClose);
  useEffect(() => {
    if (!open) return undefined;
    const before = document.activeElement;
    const onKey = (e) => { if (e.key === 'Escape') { e.stopPropagation(); close.current(); } };
    window.addEventListener('keydown', onKey, true);
    const t = setTimeout(() => { if (!box.current?.contains(document.activeElement)) box.current?.focus(); }, 30);
    return () => { clearTimeout(t); window.removeEventListener('keydown', onKey, true); before?.focus?.({ preventScroll: true }); };
  }, [open]);
  return createPortal(
    <AnimatePresence>
      {open && (
        <div data-zord-overlay dir={dir} className={`fixed inset-0 ${layer} flex items-end`}>
          <motion.div className="absolute inset-0 bg-black/70" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} />
          <motion.section ref={box} tabIndex={-1} role="dialog" aria-modal="true" aria-label={title} transition={sheetTransition}
            initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }}
            className={`zord-sheet relative flex w-full flex-col overflow-hidden rounded-t-3xl border-t border-white/[0.12] bg-[#121113] text-foreground outline-none ${tall ? 'h-[82dvh]' : 'max-h-[86dvh]'}`}
            style={{ paddingBottom: 'var(--safe-bottom)' }}>
            <header className="flex shrink-0 items-center ps-5">
              <h2 className="flex-1 truncate text-[16px] font-black">{title}</h2>
              <button type="button" onClick={onClose} aria-label={lang === 'en' ? 'Close' : 'إغلاق'} className="grid h-14 w-14 place-items-center text-white/70"><X size={20} /></button>
            </header>
            {children}
          </motion.section>
        </div>
      )}
    </AnimatePresence>,
    // Over a player or reader that fills the screen, only what sits inside it shows.
    document.fullscreenElement || document.body);
}
