import { motion, AnimatePresence } from 'framer-motion';
import { X, ListChecks, Eye, CheckCircle, Clock, Pause, Trash2, Heart, Bell } from 'lucide-react';
import { useState } from 'react';
import { createPortal } from 'react-dom';
import { useLang } from '../lib/i18n';
import { useBodyScrollLock } from '../hooks/useBodyScrollLock';

const ANIME_STATUSES = [
  { value: 'يشاهد حالياً',   icon: Eye,        color: '#22c55e' },
  { value: 'مكتمل',           icon: CheckCircle, color: '#ef4444' },
  { value: 'مشاهدة لاحقاً',  icon: Clock,       color: '#3b82f6' },
  { value: 'معلّق',           icon: Pause,       color: '#f97316' },
  { value: 'متروك',           icon: Trash2,      color: '#9ca3af' },
];

const MANGA_STATUSES = [
  { value: 'يقرأ حالياً',    icon: Eye,        color: '#22c55e' },
  { value: 'مكتمل',           icon: CheckCircle, color: '#ef4444' },
  { value: 'قراءة لاحقاً',   icon: Clock,       color: '#3b82f6' },
  { value: 'معلّق',           icon: Pause,       color: '#f97316' },
  { value: 'متروك',           icon: Trash2,      color: '#9ca3af' },
];

function hexA(hex, a) {
  const n = parseInt(hex.slice(1), 16);
  const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  return `rgba(${r},${g},${b},${a})`;
}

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
    'متروك': t('library.status.dropped'),
  };
  return map[value] || value;
}

function IconBtn({ onClick, label, danger, children }) {
  return (
    <button
      onClick={onClick}
      aria-label={label}
      className={`w-9 h-9 rounded-xl flex items-center justify-center border transition-all active:scale-90 ${
        danger ? 'border-crimson/40 text-crimson' : 'border-white/10 text-foreground'
      }`}
      style={{ background: 'rgba(255,255,255,0.05)' }}
    >
      {children}
    </button>
  );
}

export default function BulkActionBar({ selectedIds, section, onApply, onCancel, onFavorite, onNotif, onRemove }) {
  const { t, dir } = useLang();
  const [showModal, setShowModal] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const statuses = section === 'manga' ? MANGA_STATUSES : ANIME_STATUSES;
  const count = selectedIds.length;
  useBodyScrollLock(showModal || confirmRemove);

  const handleApply = (status) => { onApply(status); setShowModal(false); };
  const doRemove = () => { onRemove?.(); setConfirmRemove(false); };

  return createPortal(
    <>
      {/* Bottom action bar */}
      <AnimatePresence>
        {count > 0 && (
          <motion.div
            initial={{ y: 100, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 100, opacity: 0 }}
            className="fixed bottom-20 left-4 right-4 z-50 rounded-2xl border border-primary/30 flex items-center gap-2 px-3 py-2.5"
            style={{ background: 'rgba(5,5,5,0.95)', backdropFilter: 'blur(20px)', boxShadow: '0 0 20px rgb(var(--neon-rgb) / 0.15)' }}
            dir={dir}
          >
            <button onClick={onCancel} className="text-muted-foreground hover:text-foreground flex-shrink-0" aria-label={t('settings.cancel')}>
              <X size={18} />
            </button>
            <span className="text-sm font-bold text-foreground flex-shrink-0">{t('bulkActionBar.selectedCount', { n: count })}</span>
            <div className="flex-1" />
            <div className="flex items-center gap-1.5">
              <IconBtn onClick={() => setShowModal(true)} label={t('bulkActionBar.changeStatus')}><ListChecks size={16} className="text-primary" /></IconBtn>
              <IconBtn onClick={onFavorite} label={t('library.status.favorites')}><Heart size={16} /></IconBtn>
              <IconBtn onClick={onNotif} label={t('library.status.notifications')}><Bell size={16} /></IconBtn>
              <IconBtn onClick={() => setConfirmRemove(true)} label={t('bulkActionBar.remove')} danger><Trash2 size={16} /></IconBtn>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Status sheet */}
      <AnimatePresence>
        {showModal && (
          <>
            <motion.div
              initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              onClick={() => setShowModal(false)}
              className="fixed inset-0 bg-black/70 z-[70] overscroll-contain"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.9 }}
              className="fixed inset-x-6 top-1/2 -translate-y-1/2 z-[71] rounded-2xl border border-border/50 p-5"
              style={{ background: 'rgba(12,12,12,0.98)', backdropFilter: 'blur(20px)' }}
              dir={dir}
            >
              <div className="flex items-center justify-between mb-4">
                <button onClick={() => setShowModal(false)} className="text-muted-foreground"><X size={16} /></button>
                <p className="text-sm font-bold text-foreground">{t('bulkActionBar.setStatusFor', { n: count })}</p>
              </div>
              <div className="space-y-2.5">
                {statuses.map(s => {
                  const Icon = s.icon;
                  return (
                    <button
                      key={s.value}
                      onClick={() => handleApply(s.value)}
                      className="w-full flex items-center justify-center gap-3 rounded-xl text-sm font-bold text-white transition-all active:opacity-80"
                      style={{ background: hexA(s.color, 0.16), border: `1px solid ${hexA(s.color, 0.45)}`, padding: '14px 16px' }}
                    >
                      <Icon size={17} style={{ color: s.color }} />
                      <span className="text-white">{statusValueLabel(s.value, t)}</span>
                    </button>
                  );
                })}
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* Two-step remove confirmation (no typing) */}
      <AnimatePresence>
        {confirmRemove && (
          <>
            <motion.div
              initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              onClick={() => setConfirmRemove(false)}
              className="fixed inset-0 bg-black/70 z-[72] overscroll-contain"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.9 }}
              className="fixed inset-x-8 top-1/2 -translate-y-1/2 z-[73] rounded-2xl border border-crimson/40 p-5"
              style={{ background: 'rgba(12,12,12,0.98)', backdropFilter: 'blur(20px)' }}
              dir={dir}
            >
              <p className="text-sm font-bold text-foreground text-center mb-4">{t('bulkActionBar.removeConfirm', { n: count })}</p>
              <div className="flex gap-2">
                <button onClick={() => setConfirmRemove(false)} className="flex-1 py-2.5 rounded-xl text-xs font-bold border border-border/40 text-muted-foreground">{t('settings.cancel')}</button>
                <button onClick={doRemove} className="flex-1 py-2.5 rounded-xl text-xs font-bold text-white" style={{ background: '#DC143C' }}>{t('bulkActionBar.remove')}</button>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </>,
    document.body,
  );
}