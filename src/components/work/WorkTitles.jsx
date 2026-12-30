import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import { ChevronDown, Search, X, Languages } from 'lucide-react';
import { getTitleInfo } from '@/lib/titleSystem';
import { useLang } from '@/lib/i18n';
import { useBodyScrollLock } from '@/hooks/useBodyScrollLock';
import { useBackClose } from '@/hooks/useBackClose';

let discoverPromise = null;
const loadDiscover = () => (discoverPromise ||= import('../../pages/Discover'));

/**
 * The work's main name with its second name underneath. Tapping the second
 * name opens every known name (English, Romaji, native, synonyms) with a
 * one-tap "search this name" action -- the same name-switching behaviour
 * Comix readers expect.
 */
export default function WorkTitles({ item, type = 'anime', mangaDexTitle = '', className = '', titleClassName = '' }) {
  const { t, dir } = useLang();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  useBodyScrollLock(open);
  useBackClose(open, () => setOpen(false));
  const info = useMemo(() => getTitleInfo(item || {}, { mangaDexTitle }), [item, mangaDexTitle]);
  const names = info.all.length ? info.all : [info.primary].filter(Boolean);

  // Warm the Discover chunk as soon as the page is idle. Without this, a
  // cold launch can leave the old page (and this sheet's dark backdrop) on
  // screen until React Router finishes loading the lazy route.
  useEffect(() => {
    const timer = setTimeout(() => { loadDiscover().catch(() => {}); }, 80);
    return () => clearTimeout(timer);
  }, []);

  const searchName = (name) => {
    setOpen(false);
    const target = `/discover?type=${type}&q=${encodeURIComponent(name)}`;
    const go = () => requestAnimationFrame(() => navigate(target));
    loadDiscover().then(go).catch(go);
  };

  if (!info.primary) return null;

  return (
    <div className={`min-w-0 ${className}`}>
      <h1 className={`font-black text-white leading-snug tracking-tight ${titleClassName}`}>
        <bdi>{info.primary}</bdi>
      </h1>
      {info.secondary && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          onPointerEnter={() => { loadDiscover().catch(() => {}); }}
          onTouchStart={() => { loadDiscover().catch(() => {}); }}
          className="mt-1 flex items-center gap-1.5 max-w-full text-start text-[11px] text-white/60 hover:text-white/75 transition-colors"
          aria-label={t('workTitles.openAll')}
        >
          <Languages size={11} className="flex-shrink-0" />
          <span className="truncate" dir="auto">{info.secondary}</span>
          <ChevronDown size={11} className="flex-shrink-0 opacity-70" />
        </button>
      )}

      {open && typeof document !== 'undefined' && createPortal(
        <AnimatePresence>
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="fixed inset-0 z-[205] flex items-end sm:items-center justify-center" dir={dir}>
            <button
              type="button"
              aria-label={t('workTitles.close')}
              className="absolute inset-0 bg-black/75 backdrop-blur-sm"
              onClick={() => setOpen(false)}
            />
            <motion.div
              initial={{ y: 36, opacity: 0, scale: 0.98 }}
              animate={{ y: 0, opacity: 1, scale: 1 }}
              exit={{ y: 28, opacity: 0 }}
              transition={{ type: 'spring', stiffness: 420, damping: 34 }}
              className="relative z-10 w-full sm:max-w-md max-h-[78vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl border border-white/10 bg-[#101010] p-4 pb-6 shadow-2xl">
            <div className="flex items-center justify-between gap-2 mb-3">
              <div className="min-w-0">
                <p className="text-[13px] font-black text-white">{t('workTitles.allNames')}</p>
                <p className="text-[10.5px] text-white/40 mt-0.5">{t('workTitles.hint')}</p>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label={t('workTitles.close')}
                className="w-9 h-9 rounded-full bg-white/[0.06] border border-white/10 text-white/60 flex items-center justify-center flex-shrink-0"
              >
                <X size={15} />
              </button>
            </div>
            <div className="space-y-1.5">
              {names.map((name, i) => (
                <button
                  key={`${name}-${i}`}
                  type="button"
                  onClick={() => searchName(name)}
                  onPointerEnter={() => { loadDiscover().catch(() => {}); }}
                  className="w-full flex items-center gap-2 rounded-xl bg-white/[0.03] border border-white/[0.06] px-3 py-2.5 text-start active:scale-[0.99] transition-transform"
                >
                  <span className="flex-1 min-w-0">
                    <span className="block text-[12.5px] font-bold text-white/90 truncate"><bdi>{name}</bdi></span>
                    <span className="block text-[9.5px] text-white/35 mt-0.5">
                      {i === 0 ? t('workTitles.primary') : t('workTitles.alternate')}
                    </span>
                  </span>
                  <Search size={13} className="text-primary flex-shrink-0" />
                </button>
              ))}
            </div>
          </motion.div>
          </motion.div>
        </AnimatePresence>,
        document.body,
      )}
    </div>
  );
}
