import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { ExternalLink, X } from 'lucide-react';
import { useLang } from '@/lib/i18n';
import { useBackClose } from '@/hooks/useBackClose';

/** In-app YouTube player (no new tab, no leaving My Zord). */
export default function TrailerModal({ open, onClose, youtubeId, title = '', poster = '' }) {
  useBackClose(open && youtubeId, onClose);
  const { t, dir, lang } = useLang();

  useEffect(() => {
    if (!open) return undefined;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (event) => { if (event.key === 'Escape') onClose?.(); };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);

  if (typeof document === 'undefined' || !youtubeId) return null;

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
          className="fixed inset-0 z-[260] flex items-center justify-center bg-black/90 p-3 backdrop-blur-sm" dir={dir}>
          <button type="button" aria-label={t('update.close')} onClick={onClose} className="absolute inset-0 cursor-default" />
          <motion.div initial={{ scale: 0.96, y: 12 }} animate={{ scale: 1, y: 0 }} exit={{ scale: 0.97, y: 8 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            className="relative z-10 w-full max-w-4xl overflow-hidden rounded-2xl border border-white/15 bg-black shadow-[0_30px_100px_-20px_rgba(0,0,0,0.95)]">
            <div className="flex items-center gap-2 border-b border-white/10 px-3 py-2">
              <p className="min-w-0 flex-1 truncate text-[12px] font-black text-white" dir="auto">
                {title || (lang === 'en' ? 'Official trailer' : 'العرض الدعائي')}
              </p>
              <a href={`https://www.youtube.com/watch?v=${encodeURIComponent(youtubeId)}`} target="_blank" rel="noopener noreferrer"
                aria-label={lang === 'en' ? 'Open on YouTube' : 'فتح على يوتيوب'}
                className="grid h-8 w-8 place-items-center rounded-lg text-white/50 hover:bg-white/10 hover:text-white">
                <ExternalLink size={14} />
              </a>
              <button type="button" onClick={onClose} aria-label={t('update.close')}
                className="grid h-8 w-8 place-items-center rounded-lg text-white/70 hover:bg-white/10">
                <X size={15} />
              </button>
            </div>
            <div className="relative aspect-video w-full bg-black">
              <iframe
                key={youtubeId}
                title={title || 'YouTube trailer'}
                src={`https://www.youtube-nocookie.com/embed/${encodeURIComponent(youtubeId)}?autoplay=1&rel=0&modestbranding=1&playsinline=1`}
                className="absolute inset-0 h-full w-full"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                allowFullScreen
                referrerPolicy="strict-origin-when-cross-origin"
              />
            </div>
            {poster ? <img src={poster} alt="" className="hidden" /> : null}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
