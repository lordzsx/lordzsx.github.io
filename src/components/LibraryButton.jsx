import { useState, useRef, useEffect } from 'react';
import { BookMarked, ChevronDown, Eye, CheckCircle, Clock, Pause, Trash2, X } from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';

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
  'متروك':          'text-gray-500',
};

export default function LibraryButton({ selectedStatus, onSelect, onRemove, section = 'anime' }) {
  const STATUS_LIST = section === 'manga' ? MANGA_STATUS_LIST : ANIME_STATUS_LIST;
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    const close = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', close);
    document.addEventListener('touchstart', close);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('touchstart', close);
    };
  }, []);

  const statusColor = selectedStatus ? STATUS_COLOR[selectedStatus] : null;

  return (
    <div ref={ref} className="relative" dir="rtl">
      <button
        onClick={() => setOpen(o => !o)}
        className="w-full min-w-0 flex items-center gap-1.5 px-2.5 py-2.5 rounded-xl bg-[#1c1c1c] border border-border/30 hover:bg-[#242424] transition-all"
      >
        <BookMarked size={14} className="text-white/60 flex-shrink-0 hidden sm:block" />
        {selectedStatus
          ? <span className={`text-[11.5px] font-bold truncate ${statusColor}`}>{selectedStatus}</span>
          : <span className="text-[11.5px] font-bold text-white/85 truncate">أضف للمكتبة</span>}
        <ChevronDown size={12} className={`flex-shrink-0 ms-auto text-muted-foreground/50 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -4, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -4, scale: 0.97 }}
            transition={{ duration: 0.12 }}
            className="absolute top-full mt-2 right-0 z-50 w-52 rounded-2xl bg-[#1c1c1c] border border-border/30 overflow-hidden shadow-2xl"
          >
            {STATUS_LIST.map(({ value, icon: Icon, color }) => {
              const isActive = selectedStatus === value;
              return (
                <button
                  key={value}
                  onClick={() => { onSelect(value); setOpen(false); }}
                  className={`flex items-center gap-3 w-full px-4 py-3 transition-all hover:bg-white/5 ${isActive ? 'bg-white/5' : ''}`}
                >
                  <Icon size={13} className={isActive ? color : 'text-muted-foreground/50'} />
                  <span className={`text-xs font-bold flex-1 text-right ${isActive ? color : 'text-white/70'}`}>{value}</span>
                  {isActive && <span className={`text-[10px] font-black ${color}`}>✓</span>}
                </button>
              );
            })}
            {selectedStatus && (
              <>
                <div className="h-px bg-border/20 mx-3 my-0.5" />
                <button
                  onClick={() => { onRemove?.(); setOpen(false); }}
                  className="flex items-center gap-3 w-full px-4 py-3 hover:bg-red-500/5 transition-all"
                >
                  <X size={13} className="text-red-400/70" />
                  <span className="text-xs font-bold text-red-400/80">إزالة من المكتبة</span>
                </button>
              </>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}