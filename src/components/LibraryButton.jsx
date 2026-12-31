import { useState, useRef, useEffect } from 'react';
import { BookMarked, ChevronDown, Eye, CheckCircle, Clock, Pause, Trash2 } from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import { createPortal } from 'react-dom';
import { useLang } from '../lib/i18n';
import { useBackClose } from '@/hooks/useBackClose';

const ANIME_STATUS_LIST = [
  { value: 'يشاهد حالياً',    icon: Eye,         color: 'text-green-400' },
  { value: 'مكتمل',            icon: CheckCircle,  color: 'text-red-500' },
  { value: 'مشاهدة لاحقاً',   icon: Clock,        color: 'text-blue-400' },
  { value: 'معلّق',            icon: Pause,        color: 'text-orange-400' },
  { value: 'متروك',            icon: Trash2,       color: 'text-gray-500' },
];

const MANGA_STATUS_LIST = [
  { value: 'يقرأ حالياً',     icon: Eye,         color: 'text-green-400' },
  { value: 'مكتمل',            icon: CheckCircle,  color: 'text-red-500' },
  { value: 'قراءة لاحقاً',    icon: Clock,        color: 'text-blue-400' },
  { value: 'معلّق',            icon: Pause,        color: 'text-orange-400' },
  { value: 'متروك',            icon: Trash2,       color: 'text-gray-500' },
];

const STATUS_COLOR = {
  'يشاهد حالياً':   'text-green-400',
  'يقرأ حالياً':    'text-green-400',
  'مكتمل':          'text-red-500',
  'مشاهدة لاحقاً':  'text-blue-400',
  'قراءة لاحقاً':   'text-blue-400',
  'معلّق':          'text-orange-400',
  'قريباً':         'soon-text',
  'متروك':          'text-gray-500',
};

// value is the internal matching key (never translate); this only maps it
// to a display label.
function statusValueLabel(value, t) {
  const map = {
    'يشاهد حالياً': t('library.status.watching'),
    'يقرأ حالياً': t('library.status.reading'),
    'مكتمل': t('library.status.completed'),
    'مشاهدة لاحقاً': t('library.status.planToWatch'),
    'قراءة لاحقاً': t('library.status.planToRead'),
    'معلّق': t('library.status.onHold'),
    'قريباً': t('library.status.comingSoon'),
    'متروك': t('library.status.dropped'),
  };
  return map[value] || value;
}

export default function LibraryButton({ selectedStatus, onSelect, onRemove, section = 'anime' }) {
  const { t, dir } = useLang();
  const STATUS_LIST = section === 'manga' ? MANGA_STATUS_LIST : ANIME_STATUS_LIST;
  const [open, setOpen] = useState(false);
  useBackClose(open, () => setOpen(false));
  const ref = useRef(null);
  const sheetRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') { e.preventDefault(); setOpen(false); return; }
      if (e.key !== 'Tab') return;
      const items = Array.from(sheetRef.current?.querySelectorAll('button:not([disabled])') || []);
      if (!items.length) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    };
    const timer = setTimeout(() => sheetRef.current?.querySelector('button')?.focus(), 30);
    window.addEventListener('keydown', onKey);
    return () => { clearTimeout(timer); window.removeEventListener('keydown', onKey); };
  }, [open]);


  const statusColor = selectedStatus ? STATUS_COLOR[selectedStatus] : null;

  return (
    <div ref={ref} className="relative" dir={dir}>
      <button
        onClick={() => setOpen(o => !o)}
        aria-haspopup="dialog"
        aria-expanded={open}
        className="w-full min-w-0 flex items-center gap-1.5 px-2.5 py-2.5 rounded-xl bg-[#1c1c1c] border border-border/30 hover:bg-[#242424] transition-all"
      >
        <BookMarked size={14} className="text-white/60 flex-shrink-0 hidden sm:block" />
        {selectedStatus
          ? <span className={`text-[11.5px] font-bold truncate ${statusColor}`}>{statusValueLabel(selectedStatus, t)}</span>
          : <span className="text-[11.5px] font-bold text-white/85 truncate">{t('libraryButton.addToLibrary')}</span>}
        <ChevronDown size={12} className={`flex-shrink-0 ms-auto text-muted-foreground/50 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {createPortal(
        <AnimatePresence>
          {open && (
            <div className="fixed inset-0 z-[300]" dir={dir}>
              <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="absolute inset-0 bg-black/60" onClick={() => setOpen(false)} />
              <motion.div
                ref={sheetRef}
                role="dialog"
                aria-modal="true"
                aria-label={t('libraryButton.workStatus')}
                initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 40, opacity: 0 }} transition={{ duration: 0.18 }}
                className="absolute inset-x-0 bottom-0 rounded-t-3xl bg-[#1a1a1a] border-t border-white/10 pb-[max(env(safe-area-inset-bottom),12px)] pt-2"
              >
                <div className="mx-auto w-10 h-1 rounded-full bg-white/20 mb-2" />
                <p className="px-5 py-2 text-[11px] font-bold text-white/45">{t('libraryButton.workStatus')}</p>
                {STATUS_LIST.map(({ value, icon: Icon, color }) => {
                  const isActive = selectedStatus === value;
                  return (
                    <button key={value} onClick={() => { onSelect(value); setOpen(false); }}
                      className={`flex items-center gap-3 w-full px-5 h-12 transition-colors active:bg-white/10 ${isActive ? 'bg-white/5' : ''}`}>
                      <Icon size={16} className={isActive ? color : 'text-white/40'} />
                      <span className={`text-sm font-bold flex-1 text-right ${isActive ? color : 'text-white/80'}`}>{statusValueLabel(value, t)}</span>
                      {isActive && <span className={`text-xs font-black ${color}`}>✓</span>}
                    </button>
                  );
                })}
                {selectedStatus && (
                  <>
                    <div className="h-px bg-white/10 mx-5 my-1" />
                    <button onClick={() => { onRemove?.(); setOpen(false); }} className="flex items-center gap-3 w-full px-5 h-12 active:bg-red-500/10">
                      <Trash2 size={16} className="text-red-400" />
                      <span className="text-sm font-bold text-red-400">{t('libraryButton.removeFromLibrary')}</span>
                    </button>
                  </>
                )}
              </motion.div>
            </div>
          )}
        </AnimatePresence>,
        document.body,
      )}
    </div>
  );
}