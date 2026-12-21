import { useCallback, useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell, Trash2, CheckCheck } from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import { getNotifications, markAllRead, deleteNotification, clearAllNotifications } from '../lib/storage';
import { isBlockedNotification } from '../lib/contentFilter';
import { useLang } from '../lib/i18n';

// Relative time, translated via t() -- compact.
function timeAgo(iso, t) {
  if (!iso) return '';
  const diff = Date.now() - new Date(iso).getTime();
  const m = Math.floor(diff / 60000);
  if (m < 1) return t('notif.timeAgo.now');
  if (m < 60) return t('notif.timeAgo.minutes', { n: m });
  const h = Math.floor(m / 60);
  if (h < 24) return t('notif.timeAgo.hours', { n: h });
  const d = Math.floor(h / 24);
  if (d === 1) return t('notif.timeAgo.yesterday');
  if (d < 7) return t('notif.timeAgo.days', { n: d });
  return new Date(iso).toLocaleDateString('ar-u-nu-latn');
}

export default function NotificationsBell() {
  const { t, dir } = useLang();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState(() => getNotifications().filter(n => !isBlockedNotification(n)));
  const ref = useRef(null);

  const refresh = useCallback(() => {
    setItems(getNotifications().filter(n => !isBlockedNotification(n)));
  }, []);
  useEffect(() => {
    refresh();
    const onChanged = () => refresh();
    window.addEventListener('zord_notifications_changed', onChanged);
    window.addEventListener('storage', onChanged);
    return () => {
      window.removeEventListener('zord_notifications_changed', onChanged);
      window.removeEventListener('storage', onChanged);
    };
  }, [refresh]);
  useEffect(() => { if (open) refresh(); }, [open, refresh]);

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
        aria-label={t('notif.aria')}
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
          <span key={unread} className="notif-count-pop" style={{
            position: 'absolute', top: -2, right: -2, background: '#DC143C', color: '#fff',
            fontSize: 9, fontWeight: 800, minWidth: 16, height: 16, borderRadius: 9,
            display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '0 4px',
          }}>{unread > 99 ? '99+' : unread}</span>
        )}
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.18 }}
            dir={dir}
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
              <p className="text-sm font-bold text-foreground">{t('notif.title')}</p>
              {items.length > 0 && (
                <div className="flex items-center gap-3">
                  <button onClick={clearAll} className="text-[10px] text-muted-foreground hover:text-red-400 transition-colors">{t('notif.clearAll')}</button>
                  <button onClick={() => { markAllRead(); refresh(); }} className="flex items-center gap-1 text-[10px] text-primary hover:text-primary/80 transition-colors">
                    <CheckCheck size={12} /> {t('notif.markRead')}
                  </button>
                </div>
              )}
            </div>

            {/* Scrollable list — popup stays within screen, only the list scrolls */}
            <div className="overflow-y-auto flex-1" style={{ overscrollBehavior: 'contain' }}>
              {items.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-12 gap-2">
                  <Bell size={28} className="text-muted-foreground/20" />
                  <p className="text-xs text-muted-foreground">{t('notif.none')}</p>
                </div>
              ) : items.map(n => (
                <NotifCard key={n.id} n={n} onGo={go} onRemove={remove} t={t} />
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function NotifCard({ n, onGo, onRemove, t }) {
  const kind = n.type === 'anime' ? t('notif.kind.anime') : n.type === 'manga' ? t('notif.kind.manga') : '';
  return (
    <div
      onClick={() => onGo(n)}
      className="relative px-3 py-3 border-b border-border/15 hover:bg-white/[0.03] transition-colors cursor-pointer"
      style={n.read ? {} : { background: 'rgb(var(--neon-rgb) / 0.05)' }}
    >
      {/* App line: logo • name • kind • time */}
      <div className="flex items-center gap-1.5 mb-1.5">
        <img decoding="async" src="/my-zord-logo-160.jpg" alt="" className="w-4 h-4 rounded" />
        <span className="text-[10px] font-bold text-foreground/80">My Zord</span>
        {kind && <span className="text-[10px] text-muted-foreground">• {kind}</span>}
        <span className="text-[10px] text-muted-foreground">• {timeAgo(n.createdAt, t)}</span>
        {!n.read && <span className="w-1.5 h-1.5 rounded-full bg-neon mr-auto" aria-label={t('notif.unread')} />}
      </div>
      <div className="flex gap-3 items-start">
        <div className="flex-1 min-w-0">
          {n.title && <p className="text-[13px] font-bold text-foreground line-clamp-1 leading-snug" dir="auto">{n.title}</p>}
          <p className="text-xs text-muted-foreground line-clamp-2 mt-0.5 leading-snug">{n.message}</p>
        </div>
        {n.imageUrl && (
          <img decoding="async" src={n.imageUrl} alt="" className="w-11 h-11 flex-shrink-0 rounded-lg object-cover border border-border/30" loading="lazy" />
        )}
        <button
          onClick={(e) => onRemove(e, n.id)}
          aria-label={t('notif.delete')}
          className="flex-shrink-0 p-1.5 -m-1 rounded-lg hover:bg-red-500/10 active:scale-90 transition-transform"
        >
          <Trash2 size={14} className="text-muted-foreground/60 hover:text-red-400" />
        </button>
      </div>
    </div>
  );
}
