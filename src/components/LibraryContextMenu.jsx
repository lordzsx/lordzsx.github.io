import { askFranchise } from '@/lib/franchiseSync';
import { useState, useRef, useCallback, useEffect } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Eye, CheckCircle, Clock, Pause, Trash2, Heart, X } from 'lucide-react';
import { addItem, updateItem, deleteItem, toggleFavorite, getSection, useLibraryVersion } from '../lib/storage';
import { useLang } from '../lib/i18n';

const ANIME_ACTIONS = [
  { value: 'يشاهد حالياً',   icon: Eye,         dotClass: 'bg-green-400',  textClass: 'text-green-400' },
  { value: 'مكتمل',           icon: CheckCircle,  dotClass: 'bg-red-500',    textClass: 'text-red-500' },
  { value: 'مشاهدة لاحقاً',  icon: Clock,        dotClass: 'bg-blue-400',   textClass: 'text-blue-400' },
  { value: 'معلّق',           icon: Pause,        dotClass: 'bg-orange-400', textClass: 'text-orange-400' },
  { value: 'متروك',           icon: Trash2,       dotClass: 'bg-gray-500',   textClass: 'text-gray-500' },
];

const MANGA_ACTIONS = [
  { value: 'يقرأ حالياً',    icon: Eye,         dotClass: 'bg-green-400',  textClass: 'text-green-400' },
  { value: 'مكتمل',           icon: CheckCircle,  dotClass: 'bg-red-500',    textClass: 'text-red-500' },
  { value: 'قراءة لاحقاً',   icon: Clock,        dotClass: 'bg-blue-400',   textClass: 'text-blue-400' },
  { value: 'معلّق',           icon: Pause,        dotClass: 'bg-orange-400', textClass: 'text-orange-400' },
  { value: 'متروك',           icon: Trash2,       dotClass: 'bg-gray-500',   textClass: 'text-gray-500' },
];

// Status value is the internal matching/storage key (never translate); this
// only maps it to a display label, same pattern as QuickActionsHost.
function statusLabel(status, t) {
  const map = {
    'يشاهد حالياً': t('library.status.watching'),
    'يقرأ حالياً': t('library.status.reading'),
    'مكتمل': t('library.status.completed'),
    'مشاهدة لاحقاً': t('library.status.planToWatch'),
    'قراءة لاحقاً': t('library.status.planToRead'),
    'معلّق': t('library.status.onHold'),
    'متروك': t('library.status.dropped'),
  };
  return map[status] || status;
}

export default function LibraryContextMenu({ children, malId, title, imageUrl, score, section = 'anime' }) {
  const { t, dir } = useLang();
  useLibraryVersion();
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState({ x: 0, y: 0 });
  const timerRef = useRef(null);
  const longPressedRef = useRef(false);
  const menuRef = useRef(null);
  const openedAtRef = useRef(0);

  // Close on outside click / Escape — no full-screen backdrop needed
  useEffect(() => {
    if (!open) return;
    const handleDown = (e) => {
      // Ignore the synthetic mouse/touch events fired right after the long-press finger lifts
      if (Date.now() - openedAtRef.current < 700) return;
      if (menuRef.current && !menuRef.current.contains(e.target)) setOpen(false);
    };
    const handleEsc = (e) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', handleDown);
    document.addEventListener('touchstart', handleDown, { passive: true });
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleDown);
      document.removeEventListener('touchstart', handleDown);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [open]);

  const ACTIONS = section === 'manga' ? MANGA_ACTIONS : ANIME_ACTIONS;
  const existing = malId ? getSection(section).find(i => i.malId === String(malId)) : null;
  const currentStatus = existing?.status;

  const openAt = useCallback((x, y) => {
    openedAtRef.current = Date.now();
    setPos({ x, y });
    setOpen(true);
  }, []);

  const startLongPress = (x, y) => {
    longPressedRef.current = false;
    timerRef.current = setTimeout(() => {
      longPressedRef.current = true;
      openAt(x, y);
    }, 500);
  };

  const cancelLongPress = () => clearTimeout(timerRef.current);

  const handleTouchStart = (e) => startLongPress(e.touches[0].clientX, e.touches[0].clientY);
  const handleTouchEnd   = (e) => { cancelLongPress(); if (longPressedRef.current) e.preventDefault(); };
  const handleTouchMove  = () => cancelLongPress();
  const handleMouseDown  = (e) => { if (e.button === 0) startLongPress(e.clientX, e.clientY); };
  const handleMouseUp    = () => cancelLongPress();
  const handleContextMenu = (e) => { e.preventDefault(); openAt(e.clientX, e.clientY); };

  const applyStatus = (value) => {
    if (!malId) return;
    if (existing) {
      updateItem(section, existing.id, { status: value });
    } else {
      addItem(section, { title, score: score || null, imageUrl, status: value, notes: '', malId: String(malId), type: section === 'anime' ? 'TV' : 'Manga', genre: '' });
      askFranchise(section, malId, value);
    }
    setOpen(false);
  };

  const applyFavorite = () => {
    if (!malId) return;
    toggleFavorite({ id: `mal_${malId}`, title, imageUrl, score }, section);
    setOpen(false);
  };

  const applyRemove = () => {
    if (existing) deleteItem(section, existing.id);
    setOpen(false);
  };

  const vw = typeof window !== 'undefined' ? window.innerWidth : 400;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 800;
  const menuX = Math.max(4, Math.min(pos.x - 110, vw - 224));
  const menuY = Math.min(pos.y + 8, vh - 340);

  return (
    <>
      <div
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
        onTouchMove={handleTouchMove}
        onMouseDown={handleMouseDown}
        onMouseUp={handleMouseUp}
        onContextMenu={handleContextMenu}
        onClickCapture={(e) => { if (longPressedRef.current || Date.now() - openedAtRef.current < 700) { e.preventDefault(); e.stopPropagation(); longPressedRef.current = false; } }}
        className="no-callout"
        style={{ userSelect: 'none', WebkitUserSelect: 'none', WebkitTouchCallout: 'none' }}
      >
        {children}
      </div>

      <AnimatePresence>
        {open && (
          <motion.div
            ref={menuRef}
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.9 }}
            transition={{ duration: 0.1 }}
            className="fixed z-[61] w-56 rounded-2xl bg-[#1c1c1c] border border-border/30 shadow-2xl overflow-hidden"
            style={{ top: menuY, left: menuX }}
            dir={dir}
          >
              {ACTIONS.map(({ value, icon: Icon, dotClass, textClass }) => {
                const active = currentStatus === value;
                return (
                  <button key={value} onClick={() => applyStatus(value)}
                    className={`flex items-center gap-3 w-full px-4 py-3 hover:bg-white/5 transition-all ${active ? 'bg-white/5' : ''}`}
                  >
                    <Icon size={15} className={`flex-shrink-0 ${active ? textClass : 'text-white/50'}`} />
                    <span className={`text-sm font-bold flex-1 text-right ${active ? textClass : 'text-white/70'}`}>{statusLabel(value, t)}</span>
                    {active && <span className={`text-[10px] font-black ${textClass}`}>✓</span>}
                  </button>
                );
              })}
              <div className="h-px bg-border/20 my-0.5" />
              <button onClick={applyFavorite}
                className="flex items-center gap-3 w-full px-4 py-3 hover:bg-white/5 transition-all">
                <Heart size={15} className="text-red-400 flex-shrink-0" />
                <span className="text-sm font-bold text-white/70">{t('libraryContextMenu.toggleFavorite')}</span>
              </button>
              {existing && (
                <>
                  <div className="h-px bg-border/20 my-0.5" />
                  <button onClick={applyRemove}
                    className="flex items-center gap-3 w-full px-4 py-3 hover:bg-red-500/5 transition-all">
                    <X size={15} className="text-red-400/70" />
                    <span className="text-sm font-bold text-red-400/80">{t('libraryContextMenu.removeFromLibrary')}</span>
                  </button>
                </>
              )}
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}