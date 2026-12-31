import { useBodyScrollLock } from '@/hooks/useBodyScrollLock';
import Volume from '@/components/media/Volume';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Images, X } from 'lucide-react';
import { useLang } from '@/lib/i18n';
import { useBackClose } from '@/hooks/useBackClose';

/**
 * Floating gallery of every cover a work has had, newest first. The first one is
 * the primary cover shown on the work's cards (see supabase/functions/covers).
 */
export default function WorkCovers({ covers = [], title = '', open, onClose, onPick }) {
  const { t, dir } = useLang();
  useBodyScrollLock(open);
  useBackClose(open, onClose);

  if (typeof document === 'undefined') return null;

  return createPortal(
    <AnimatePresence>
      {open && covers.length > 0 && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[215] flex items-end sm:items-center justify-center"
          dir={dir}
        >
          <button
            type="button"
            aria-label={t('workCovers.close')}
            className="absolute inset-0 bg-black/75 backdrop-blur-sm"
            onClick={onClose}
          />
          <motion.section
            initial={{ y: 40, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 32, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 420, damping: 34 }}
            className="relative z-10 w-full sm:max-w-lg max-h-[82vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl border border-white/10 bg-[#101010] shadow-2xl"
          >
            <header className="sticky top-0 z-10 flex items-start justify-between gap-3 px-4 pt-4 pb-3 bg-[#101010]/95 backdrop-blur border-b border-white/[0.06]">
              <div className="min-w-0">
                <p className="text-sm font-black text-white flex items-center gap-2">
                  <Images size={15} className="text-primary" /> {t('workCovers.title')}
                </p>
                <p className="text-[10.5px] text-white/40 mt-0.5 truncate">
                  {title ? `${title} • ` : ''}{t('workCovers.count', { n: covers.length })}
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label={t('workCovers.close')}
                className="w-9 h-9 rounded-full bg-white/[0.06] border border-white/10 text-white/60 flex items-center justify-center flex-shrink-0"
              >
                <X size={15} />
              </button>
            </header>

            <p className="px-4 pt-3 text-[10.5px] leading-relaxed text-white/40">{t('workCovers.hint')}</p>

            <div className="grid grid-cols-3 gap-2.5 p-4">
              {covers.map((cover, i) => (
                <button
                  key={cover.full}
                  type="button"
                  onClick={() => onPick?.(i)}
                  aria-label={t('workCovers.coverN', { n: i + 1 })}
                  className="vol-card vol-press"
                >
                  <Volume {.../** @type {any} */ ({})} image={cover.thumb} title={String(i + 1)} tab={i === 0 ? t('workCovers.primary') : i + 1} tabAccent={i === 0}
                    main={cover.volume !== null && cover.volume !== undefined ? t('workCovers.volume', { n: cover.volume }) : null} />
                </button>
              ))}
            </div>
          </motion.section>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
