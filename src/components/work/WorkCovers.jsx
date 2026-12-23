import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Images, Star, X } from 'lucide-react';
import { useLang } from '@/lib/i18n';

/**
 * Floating cover gallery for a work. The first item is the newest official
 * cover and is therefore the one used as the work's primary poster.
 */
export default function WorkCovers({ images = [], title = '', open, onClose, onPick }) {
  const { t, dir } = useLang();
  const covers = [...new Set(images.filter(Boolean))];

  // The gallery is a modal: freeze the page behind it so a swipe that starts
  // on a cover never drags the work page (and never opens another route).
  useEffect(() => {
    if (!open) return undefined;
    const previous = document.body.style.overflow;
    const previousOverscroll = document.body.style.overscrollBehavior;
    document.body.style.overflow = 'hidden';
    document.body.style.overscrollBehavior = 'contain';
    return () => {
      document.body.style.overflow = previous;
      document.body.style.overscrollBehavior = previousOverscroll;
    };
  }, [open]);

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
              {covers.map((src, i) => (
                <button
                  key={`${src}-${i}`}
                  type="button"
                  onClick={() => onPick?.(i)}
                  className="relative aspect-[2/3] overflow-hidden rounded-xl border border-white/10 bg-white/[0.04] active:scale-[0.97] transition-transform"
                >
                  <img decoding="async" src={src} alt={t('workCovers.coverN', { n: i + 1 })} loading="lazy" className="w-full h-full object-cover" />
                  {i === 0 && (
                    <span className="absolute top-1.5 start-1.5 flex items-center gap-1 rounded-md bg-black/80 px-1.5 py-0.5 text-[8.5px] font-black text-amber-300 backdrop-blur">
                      <Star size={8} fill="currentColor" /> {t('workCovers.primary')}
                    </span>
                  )}
                  <span className="absolute bottom-1.5 end-1.5 rounded bg-black/70 px-1 py-0.5 text-[8.5px] font-bold text-white/75">
                    {i + 1}
                  </span>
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
