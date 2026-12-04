import { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell, Trash2, CheckCheck } from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import { getNotifications, markAllRead, deleteNotification, clearAllNotifications } from '../lib/storage';

// Relative time in Arabic (compact)
function timeAgo(iso) {
  if (!iso) return '';
  const diff = Date.now() - new Date(iso).getTime();
  const m = Math.floor(diff / 60000);
  if (m < 1) return 'الآن';
  if (m < 60) return `منذ ${m} دقيقة`;
  const h = Math.floor(m / 60);
  if (h < 24) return `منذ ${h} ساعة`;
  const d = Math.floor(h / 24);
  if (d === 1) return 'أمس';
  if (d < 7) return `منذ ${d} أيام`;
  return new Date(iso).toLocaleDateString('ar');
}

export default function NotificationsBell() {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState([]);
  const ref = useRef(null);

  const refresh = () => setItems(getNotifications());
  useEffect(() => { if (open) refresh(); }, [open]);

  useEffect(() => {
    const onDoc = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, []);

  const unread = items.filter(n => !n.read).length;

  const go = (n) => {
    setOpen(false);
    if (!n.read) { markAllRead(); setTimeout(refresh, 0); }
    if (n.path) navigate(n.path);
  };

  const remove = (e, id) => {
    e.stopPropagation();
    deleteNotification(id);
    refresh();
  };

  const clearAll = () => { clearAllNotifications(); refresh(); };

  return (
    <div className="relative" ref={ref}>
      <button
        onClick={() => setOpen(o => !o)}
        aria-label="الإشعارات"
        style={{
          background: '#111111',
          border: '1px solid rgba(255,255,255,0.12)',
          borderRadius: 14,
          width: 46, height: 46,
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          cursor: 'pointer', position: 'relative',
        }}
      >
        <Bell size={20} color="rgba(255,255,255,0.85)" strokeWidth={2} />
        {unread > 0 && (
          <span style={{
            position: 'absolute', top: -2, right: -2, background: '#DC143C', color: '#fff',
            fontSize: 9, fontWeight: 800, minWidth: 16, height: 16, borderRadius: 9,
            display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '0 4px',
          }}>{unread}</span>
        )}
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.18 }}
            dir="rtl"
            className="z-[60] overflow-hidden rounded-2xl border border-border/40 shadow-2xl"
            style={{
              position: 'fixed',
              top: 'calc(var(--header-offset) + 8px)',
              right: 'calc(var(--safe-right) + 12px)',
              width: 'min(360px, calc(100vw - 24px))',
              maxHeight: 'calc(100dvh - var(--header-offset) - 16px)',
              background: 'rgba(5,5,5,0.98)',
              backdropFilter: 'blur(24px)',
              display: 'flex',
              flexDirection: 'column',
            }}
          >
            {/* Header */}
            <div className="flex items-center justify-between px-4 py-3 border-b border-border/20 flex-shrink-0">
              <p className="text-sm font-bold text-foreground">الإشعارات</p>
              {items.length > 0 && (
                <div className="flex items-center gap-3">
                  <button onClick={clearAll} className="text-[10px] text-muted-foreground hover:text-red-400 transition-colors">مسح الكل</button>
                  <button onClick={() => { markAllRead(); refresh(); }} className="flex items-center gap-1 text-[10px] text-primary hover:text-primary/80 transition-colors">
                    <CheckCheck size={12} /> مقروء
                  </button>
                </div>
              )}
            </div>

            {/* Scrollable list — popup stays within screen, only the list scrolls */}
            <div className="overflow-y-auto flex-1" style={{ overscrollBehavior: 'contain' }}>
              {items.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-12 gap-2">
                  <Bell size={28} className="text-muted-foreground/20" />
                  <p className="text-xs text-muted-foreground">لا توجد إشعارات</p>
                </div>
              ) : items.map(n => (
                <NotifCard key={n.id} n={n} onGo={go} onRemove={remove} />
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function NotifCard({ n, onGo, onRemove }) {
  const isAnime = n.type === 'anime';
  const typeBadge = n.type ? (isAnime ? 'أنمي' : 'مانجا') : '';
  const numLabel = n.number ? (isAnime ? `حلقة ${n.number}` : `فصل ${n.number}`) : '';

  return (
    <div
      onClick={() => onGo(n)}
      className={`relative flex gap-3 px-3 py-3 border-b border-border/10 hover:bg-white/[0.03] transition-colors cursor-pointer ${!n.read ? 'border-r-2' : ''}`}
      style={n.read ? {} : { borderRightColor: '#39FF14' }}
    >
      {/* Cover image */}
      <div className="w-12 h-16 flex-shrink-0 rounded-lg overflow-hidden bg-muted/20 border border-border/20">
        {n.imageUrl
          ? <img src={n.imageUrl} alt={n.title || ''} className="w-full h-full object-cover" loading="lazy" />
          : <div className="w-full h-full flex items-center justify-center text-muted-foreground/20 text-lg font-bold">{(n.title || '🎌').charAt(0)}</div>}
      </div>

      {/* Content */}
      <div className="flex-1 min-w-0">
        {typeBadge && (
          <span className="text-[9px] font-bold px-1.5 py-0.5 rounded mb-1 inline-block"
            style={{ background: isAnime ? 'rgba(123,47,190,0.2)' : 'rgba(139,0,0,0.25)', color: isAnime ? '#C084FC' : '#F87171' }}>
            {typeBadge}
          </span>
        )}
        {n.title && <p className="text-xs font-bold text-foreground line-clamp-1 leading-tight">{n.title}</p>}
        {numLabel && <p className="text-[11px] font-bold text-primary mt-0.5">{numLabel}</p>}
        <p className="text-[11px] text-muted-foreground line-clamp-1 mt-0.5">{n.message}</p>
        <p className="text-[9px] text-muted-foreground/60 mt-1">{timeAgo(n.createdAt)}</p>
      </div>

      {/* Delete button — always visible, easy to tap on touch */}
      <button
        onClick={(e) => onRemove(e, n.id)}
        aria-label="حذف الإشعار"
        className="flex-shrink-0 self-start p-1.5 rounded-lg hover:bg-red-500/10 active:scale-90 transition-transform"
        style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}
      >
        <Trash2 size={15} className="text-muted-foreground/70 hover:text-red-400" />
      </button>
    </div>
  );
}