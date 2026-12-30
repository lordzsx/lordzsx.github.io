import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { Bell, CheckCheck, CheckCircle, Clock, Eye, Heart, Pause, Square, Trash2, Undo2, X, XCircle } from 'lucide-react';
import { clearSelected, isAllSelected, selectAll, stopSelection, useMultiSelect } from '@/lib/multiSelect';
import { countInLibrary, favorite, notify, removeFromLibrary, setStatus, statusFor } from '@/lib/bulkActions';
import { useLang } from '@/lib/i18n';
import { useBackClose } from '@/hooks/useBackClose';

// `value` is the internal storage key (never translate).
const STATUSES = [
  { value: 'يشاهد حالياً', icon: Eye, color: '#22c55e', label: { anime: 'watching', manga: 'reading', mixed: 'watchingReading' } },
  { value: 'مكتمل', icon: CheckCircle, color: '#ef4444', label: 'completed' },
  { value: 'مشاهدة لاحقاً', icon: Clock, color: '#3b82f6', label: { anime: 'planToWatch', manga: 'planToRead', mixed: 'planned' } },
  { value: 'معلّق', icon: Pause, color: '#f97316', label: 'onHold' },
  { value: 'متروك', icon: XCircle, color: '#9ca3af', label: 'dropped' },
];
const UNDO_MS = 7000;

function IconButton({ icon: Icon, label, onClick, disabled, danger }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled} aria-label={label} title={label}
      className={`grid h-10 w-10 flex-shrink-0 place-items-center rounded-xl bg-white/[0.06] transition active:scale-90 disabled:opacity-30 ${danger ? 'text-crimson' : 'text-white/85 hover:bg-white/[0.12]'}`}>
      <Icon size={17} />
    </button>
  );
}

export default function MultiSelectBar() {
  const { t, dir } = useLang();
  const { active, count, entries } = useMultiSelect();
  useBackClose(active, stopSelection);
  const [confirming, setConfirming] = useState(false);
  const [result, setResult] = useState(null); // { text, undo }

  useEffect(() => { setConfirming(false); if (active) setResult(null); }, [active, count]);
  useEffect(() => {
    if (!result) return undefined;
    const timer = setTimeout(() => setResult(null), UNDO_MS);
    return () => clearTimeout(timer);
  }, [result]);

  const kinds = new Set(entries.map((entry) => entry.section));
  const kind = kinds.size === 1 ? [...kinds][0] : 'mixed';
  const none = count === 0;
  const inLibrary = active ? countInLibrary(entries) : 0;
  const all = active && isAllSelected();

  const run = (action, text) => {
    const outcome = action(entries);
    stopSelection();
    const skipped = outcome.skipped ? ` ${t('multiSelectBar.skipped', { n: outcome.skipped })}` : '';
    setResult({ text: `${text(outcome.done)}${skipped}`, undo: outcome.done ? outcome.undo : null });
  };

  return createPortal(
    <AnimatePresence>
      {(active || result) && (
        <motion.div key={active ? 'bar' : 'result'}
          initial={{ y: 90, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 90, opacity: 0 }}
          transition={{ type: 'spring', damping: 30, stiffness: 380 }}
          role="region" aria-label={t('multiSelectBar.title')} dir={dir}
          className="fixed inset-x-3 bottom-[calc(76px+env(safe-area-inset-bottom))] z-[110] mx-auto max-w-2xl rounded-2xl border border-white/10 bg-[#0e0e10]/95 p-2.5 shadow-[0_18px_50px_-12px_rgba(0,0,0,.9)] backdrop-blur-xl lg:bottom-6">
          {!active ? (
            <div className="flex items-center gap-3 px-1.5" role="status">
              <p className="flex-1 text-[12.5px] font-bold text-white">{result.text}</p>
              {result.undo ? (
                <button type="button" onClick={() => { result.undo(); setResult(null); }}
                  className="flex h-10 items-center gap-1.5 rounded-xl px-3 text-[12.5px] font-black text-neon active:scale-95">
                  <Undo2 size={15} /> {t('multiSelectBar.undo')}
                </button>
              ) : null}
            </div>
          ) : confirming ? (
            <div className="flex items-center gap-2 px-1.5">
              <p className="flex-1 text-[12.5px] font-bold text-white">{t('bulkActionBar.removeConfirm', { n: inLibrary })}</p>
              <button type="button" onClick={() => setConfirming(false)} className="h-10 rounded-xl px-3 text-[12px] font-bold text-white/70">{t('multiSelectBar.cancel')}</button>
              <button type="button" onClick={() => run(removeFromLibrary, (n) => t('multiSelectBar.removed', { n }))}
                className="h-10 rounded-xl bg-crimson px-4 text-[12px] font-black text-white active:scale-95">{t('bulkActionBar.remove')}</button>
            </div>
          ) : (
            <>
              <div className="flex items-center gap-1.5">
                <IconButton icon={X} label={t('multiSelectBar.cancel')} onClick={stopSelection} />
                <div className="min-w-0 flex-1 px-1.5" aria-live="polite">
                  <p className="text-[13px] font-black text-white">{t('multiSelectBar.selectedCount', { n: count })}</p>
                  <p className="truncate text-[10.5px] text-white/50">{none ? t('multiSelectBar.hint') : inLibrary ? t('multiSelectBar.inLibrary', { n: inLibrary }) : ''}</p>
                </div>
                <IconButton icon={all ? Square : CheckCheck} label={all ? t('multiSelectBar.selectNone') : t('multiSelectBar.selectAll')} onClick={all ? clearSelected : selectAll} />
                <IconButton icon={Heart} disabled={none} label={t('multiSelectBar.favorite')} onClick={() => run(favorite, (n) => t('multiSelectBar.favorited', { n }))} />
                <IconButton icon={Bell} disabled={none} label={t('multiSelectBar.notify')} onClick={() => run(notify, (n) => t('multiSelectBar.notified', { n }))} />
                <IconButton icon={Trash2} disabled={!inLibrary} danger label={t('multiSelectBar.removeFromLibrary')} onClick={() => setConfirming(true)} />
              </div>
              <div className="scrollbar-hide mt-2 flex gap-1.5 overflow-x-auto" role="group" aria-label={t('bulkActionBar.changeStatus')}>
                {STATUSES.map(({ value, icon: Icon, color, label }) => {
                  const text = t(`library.status.${typeof label === 'string' ? label : label[kind]}`);
                  return (
                    <button key={value} type="button" disabled={none}
                      onClick={() => run((list) => setStatus(list, kind === 'mixed' ? value : statusFor(value, kind)), (n) => t('multiSelectBar.statusSet', { n, status: text }))}
                      className="flex h-10 flex-1 flex-shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-white/[0.06] px-3 text-[11.5px] font-bold text-white transition active:scale-95 disabled:opacity-30">
                      <Icon size={14} style={{ color }} /> {text}
                    </button>
                  );
                })}
              </div>
            </>
          )}
        </motion.div>
      )}
    </AnimatePresence>, document.body);
}
