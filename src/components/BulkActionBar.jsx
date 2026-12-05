import { motion, AnimatePresence } from 'framer-motion';
import { X, ListChecks, Eye, CheckCircle, Clock, Pause, Trash2, Heart, Bell } from 'lucide-react';
import { useState } from 'react';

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
  const [showModal, setShowModal] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const statuses = section === 'manga' ? MANGA_STATUSES : ANIME_STATUSES;
  const count = selectedIds.length;

  const handleApply = (status) => { onApply(status); setShowModal(false); };
  const doRemove = () => { onRemove?.(); setConfirmRemove(false); };

  return (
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
            dir="rtl"
          >
            <button onClick={onCancel} className="text-muted-foreground hover:text-foreground flex-shrink-0" aria-label="إلغاء">
              <X size={18} />
            </button>
            <span className="text-sm font-bold text-foreground flex-shrink-0">{count} محدد</span>
            <div className="flex-1" />
            <div className="flex items-center gap-1.5">
              <IconBtn onClick={() => setShowModal(true)} label="تغيير الحالة"><ListChecks size={16} className="text-primary" /></IconBtn>
              <IconBtn onClick={onFavorite} label="المفضلة"><Heart size={16} /></IconBtn>
              <IconBtn onClick={onNotif} label="الإشعارات"><Bell size={16} /></IconBtn>
              <IconBtn onClick={() => setConfirmRemove(true)} label="إزالة" danger><Trash2 size={16} /></IconBtn>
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
              className="fixed inset-0 bg-black/70 z-[70]"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.9 }}
              className="fixed inset-x-6 top-1/2 -translate-y-1/2 z-[71] rounded-2xl border border-border/50 p-5"
              style={{ background: 'rgba(12,12,12,0.98)', backdropFilter: 'blur(20px)' }}
              dir="rtl"
            >
              <div className="flex items-center justify-between mb-4">
                <button onClick={() => setShowModal(false)} className="text-muted-foreground"><X size={16} /></button>
                <p className="text-sm font-bold text-foreground">تعيين حالة لـ {count} عنوان</p>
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
                      <span className="text-white">{s.value}</span>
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
              className="fixed inset-0 bg-black/70 z-[72]"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.9 }}
              className="fixed inset-x-8 top-1/2 -translate-y-1/2 z-[73] rounded-2xl border border-crimson/40 p-5"
              style={{ background: 'rgba(12,12,12,0.98)', backdropFilter: 'blur(20px)' }}
              dir="rtl"
            >
              <p className="text-sm font-bold text-foreground text-center mb-4">إزالة {count} عنوان من المكتبة؟</p>
              <div className="flex gap-2">
                <button onClick={() => setConfirmRemove(false)} className="flex-1 py-2.5 rounded-xl text-xs font-bold border border-border/40 text-muted-foreground">إلغاء</button>
                <button onClick={doRemove} className="flex-1 py-2.5 rounded-xl text-xs font-bold text-white" style={{ background: '#DC143C' }}>إزالة</button>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </>
  );
}