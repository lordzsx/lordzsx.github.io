import { useCallback, useMemo, useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell, Trash2, CheckCheck, Settings2, Inbox, Sparkles, BookOpen, Tv, ChevronLeft, Newspaper, CalendarDays } from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import { getNotifications, markAllRead, markNotificationRead, deleteNotification, clearAllNotifications } from '../lib/storage';
import { isBlockedNotification } from '../lib/contentFilter';
import { useLang } from '../lib/i18n';
import { useBackClose } from '@/hooks/useBackClose';

function timeAgo(iso, t, lang) {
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
  return new Date(iso).toLocaleDateString(lang === 'en' ? 'en-GB' : 'ar-u-nu-latn');
}

function dayBucket(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'earlier';
  const now = new Date();
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const t = d.getTime();
  if (t >= start) return 'today';
  if (t >= start - 86400000) return 'yesterday';
  return 'earlier';
}

const TABS = [
  { key: 'all', labelKey: 'notif.tab.all' },
  { key: 'unread', labelKey: 'notif.tab.unread' },
  { key: 'anime', labelKey: 'notif.kind.anime' },
  { key: 'manga', labelKey: 'notif.kind.manga' },
  { key: 'news', labelKey: 'notif.kind.news' },
];

export default function NotificationsBell() {
  const { t, dir, lang } = useLang();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  useBackClose(open, () => setOpen(false));
  const [tab, setTab] = useState('all');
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
    const onKey = (e) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', onDoc);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDoc);
      window.removeEventListener('keydown', onKey);
    };
  }, []);

  const unread = items.filter(n => !n.read).length;
  const shown = useMemo(() => {
    if (tab === 'unread') return items.filter(n => !n.read);
    return tab === 'all' ? items : items.filter(n => n.type === tab);
  }, [items, tab]);
  const groups = useMemo(() => {
    const out = { today: [], yesterday: [], earlier: [] };
    shown.forEach(n => out[dayBucket(n.createdAt)].push(n));
    return out;
  }, [shown]);

  const go = (n) => {
    setOpen(false);
    if (!n.read) markNotificationRead(n.id);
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
        aria-expanded={open}
        className="zord-icon-btn"
      >
        <Bell size={18} strokeWidth={2} />
        {unread > 0 && (
          <span key={unread} className="notif-count-pop" style={{
            position: 'absolute', top: -4, right: -4, background: 'linear-gradient(180deg,#ff3b5c,#c9102f)', color: '#fff',
            fontSize: 8.5, fontWeight: 900, minWidth: 16, height: 16, borderRadius: 9,
            display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '0 4px',
            boxShadow: '0 0 0 2px #0b0b0d, 0 0 12px rgba(220,20,60,0.55)',
          }}>{unread > 99 ? '99+' : unread}</span>
        )}
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -10, scale: 0.985 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.99 }}
            transition={{ type: 'spring', stiffness: 420, damping: 32, mass: 0.6 }}
            dir={dir}
            className="notif-panel z-[60] overflow-hidden rounded-[22px] border border-white/10 shadow-2xl"
            style={{
              position: 'fixed',
              top: 'calc(var(--header-offset) + 7px)',
              width: 'min(380px, calc(100vw - 16px))',
              maxHeight: 'calc(100dvh - var(--header-offset) - 18px)',
              background: 'linear-gradient(180deg, rgba(16,16,18,0.99), rgba(5,5,7,0.995))',
              backdropFilter: 'blur(28px) saturate(150%)',
              WebkitBackdropFilter: 'blur(28px) saturate(150%)',
              display: 'flex',
              flexDirection: 'column',
              boxShadow: '0 30px 80px -28px rgba(0,0,0,1), inset 0 1px 0 rgba(255,255,255,0.06)',
            }}
          >
            <div className="flex items-center justify-between gap-2 px-4 pt-3.5 pb-2.5 flex-shrink-0">
              <div className="min-w-0">
                <p className="flex items-center gap-2 text-[14px] font-black text-white">
                  {t('notif.title')}
                  {unread > 0 && <span className="rounded-full bg-primary/15 px-1.5 py-0.5 text-[9px] font-black text-primary">{unread}</span>}
                </p>
                <p className="mt-0.5 text-[11.5px] text-white/50">{t('notif.subtitle')}</p>
              </div>
              <div className="flex items-center gap-1">
                {items.length > 0 && (
                  <>
                    <button onClick={() => { markAllRead(); refresh(); }} title={t('notif.markRead')} aria-label={t('notif.markRead')} className="flex h-8 w-8 items-center justify-center rounded-xl border border-white/[0.07] bg-white/[0.035] text-primary/80 hover:text-primary active:scale-95">
                      <CheckCheck size={14} />
                    </button>
                    <button onClick={clearAll} title={t('notif.clearAll')} aria-label={t('notif.clearAll')} className="flex h-8 w-8 items-center justify-center rounded-xl border border-white/[0.07] bg-white/[0.035] text-white/45 hover:text-red-400 active:scale-95">
                      <Trash2 size={14} />
                    </button>
                  </>
                )}
              </div>
            </div>

            <div className="mx-3 mb-2 flex flex-shrink-0 gap-1.5 overflow-x-auto [scrollbar-width:none]">
              {TABS.map(({ key, labelKey }) => {
                const active = tab === key;
                const count = key === 'unread' ? unread : key === 'all' ? items.length : items.filter(n => n.type === key).length;
                return (
                  <button key={key} onClick={() => setTab(key)} className={`relative min-h-9 shrink-0 rounded-full bg-white/[0.04] px-3.5 text-[12.5px] font-black transition-colors ${active ? 'text-white' : 'text-white/50'}`}>
                    {active && <motion.span layoutId="notif-tab" transition={{ type: 'spring', stiffness: 500, damping: 36 }} className="absolute inset-0 rounded-full border border-primary/40 bg-primary/25" />}
                    <span className="relative">{t(labelKey)}{count > 0 ? ` ${count}` : ''}</span>
                  </button>
                );
              })}
            </div>

            <div className="overflow-y-auto flex-1" style={{ overscrollBehavior: 'contain' }}>
              {shown.length === 0 ? (
                <div className="flex flex-col items-center justify-center gap-2 px-6 py-12 text-center">
                  <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-white/[0.07] bg-white/[0.03]">
                    <Inbox size={24} className="text-white/20" />
                  </div>
                  <p className="text-xs font-black text-white/70">{t('notif.none')}</p>
                  <p className="max-w-[230px] text-[10px] leading-relaxed text-white/35">{t('notif.emptyHint')}</p>
                  <button onClick={() => { setOpen(false); navigate('/latest'); }} className="mt-1 inline-flex items-center gap-1 rounded-full border border-primary/25 bg-primary/10 px-3 py-1.5 text-[10px] font-black text-primary active:scale-95">
                    <Sparkles size={11} /> {t('notif.browseLatest')}
                  </button>
                </div>
              ) : ['today', 'yesterday', 'earlier'].map((bucket) => (
                groups[bucket].length > 0 && (
                  <div key={bucket}>
                    <p className="sticky top-0 z-[1] bg-[#0b0b0d]/95 px-4 py-1.5 text-[9px] font-black uppercase tracking-wider text-white/30 backdrop-blur">
                      {t(`notif.bucket.${bucket}`)}
                    </p>
                    <AnimatePresence initial={false}>{groups[bucket].map(n => (
                      <motion.div key={n.id} layout drag="x" dragSnapToOrigin dragDirectionLock dragElastic={0.7} dragConstraints={{ left: 0, right: 0 }}
                        onDragEnd={(_, i) => { if (Math.abs(i.offset.x) > 110) { deleteNotification(n.id); refresh(); } }}
                        exit={{ opacity: 0, height: 0 }} style={{ touchAction: 'pan-y' }}>
                        <NotifCard n={n} onGo={go} onRemove={remove} t={t} lang={lang} />
                      </motion.div>
                    ))}</AnimatePresence>
                  </div>
                )
              ))}
            </div>

            <button onClick={() => { setOpen(false); navigate('/notifications'); }} className="flex flex-shrink-0 items-center justify-between border-t border-white/[0.06] px-4 py-2.5 text-[10.5px] font-bold text-white/45 hover:text-white/80">
              <span className="flex items-center gap-1.5"><Settings2 size={12} /> {t('notif.settings')}</span>
              <ChevronLeft size={13} />
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

const KINDS = {
  anime: { Icon: Tv, accent: '#60A5FA' },
  manga: { Icon: BookOpen, accent: '#F59E0B' },
  news: { Icon: Newspaper, accent: '#22C55E' },
  digest: { Icon: CalendarDays, accent: '#A78BFA' },
};

function NotifCard({ n, onGo, onRemove, t, lang }) {
  const known = KINDS[n.type];
  const kind = known ? t(`notif.kind.${n.type}`) : '';
  const Icon = known?.Icon || Bell;
  const accent = known?.accent || '#DC143C';
  // News has its own picture, shown whole and large under its text.
  const isNews = n.type === 'news';
  return (
    <div
      onClick={() => onGo(n)}
      className="group relative mx-2 mb-1.5 cursor-pointer overflow-hidden rounded-2xl border border-white/[0.055] px-2.5 py-2.5 transition-colors hover:border-white/[0.12]"
      style={{ background: n.read ? 'rgba(255,255,255,0.025)' : `linear-gradient(135deg, ${accent}14, rgba(255,255,255,0.025))` }}
    >
      {!n.read && <span className="absolute inset-y-3 start-0 w-[2px] rounded-full" style={{ background: accent, boxShadow: `0 0 10px ${accent}` }} />}
      <div className="flex items-start gap-2.5">
        <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border" style={{ background: `${accent}18`, borderColor: `${accent}38`, color: accent }}>
          <Icon size={15} strokeWidth={2.1} />
        </span>
        <div className="min-w-0 flex-1">
          <div className="mb-0.5 flex items-center gap-1.5 text-[11px] font-bold text-white/50">
            <span className="text-white/55">My Zord</span>
            {kind && <span>• {kind}</span>}
            <span>• {timeAgo(n.createdAt, t, lang)}</span>
            {!n.read && <span className="ms-auto h-1.5 w-1.5 rounded-full" style={{ background: accent }} aria-label={t('notif.unread')} />}
          </div>
          {n.title && <p className={`${isNews || n.type === 'digest' ? 'line-clamp-2' : 'line-clamp-1'} text-[14px] font-black leading-snug text-white/90`} dir="auto">{n.title}</p>}
          <p className="mt-0.5 line-clamp-2 text-[12.5px] leading-relaxed text-white/65">{n.message}</p>
        </div>
        {n.imageUrl && !isNews && (
          <img decoding="async" src={n.imageUrl} alt="" className="h-11 w-11 shrink-0 rounded-xl border border-white/10 object-cover" loading="lazy" />
        )}
        <button
          onClick={(e) => onRemove(e, n.id)}
          aria-label={t('notif.delete')}
          className="flex shrink-0 items-center justify-center rounded-lg p-1 text-white/20 transition-all hover:bg-red-500/10 hover:text-red-400 [@media(hover:hover)]:opacity-0 group-hover:!opacity-100 active:scale-90"
        >
          <Trash2 size={13} />
        </button>
      </div>
      {isNews && n.imageUrl && (
        <img decoding="async" src={n.imageUrl} alt="" loading="lazy" referrerPolicy="no-referrer" onError={(e) => { e.currentTarget.hidden = true; }}
          className="mt-2 h-40 w-full rounded-xl bg-black/50 object-contain" />
      )}
    </div>
  );
}
