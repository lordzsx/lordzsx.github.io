import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Sparkles, Wrench, CheckCircle2, Calendar, Tag, RefreshCw } from 'lucide-react';
import { getPendingUpdate, markVersionSeen } from '../lib/releaseHistory';
import { useLang } from '../lib/i18n';

export default function UpdatePopup() {
  const { t, dir, lang } = useLang();
  const [open, setOpen] = useState(() => !!getPendingUpdate(lang));
  const [update, setUpdate] = useState(() => getPendingUpdate(lang));
  const onAuthPage = /^\/(login|register|forgot-password|reset-password)(\/|$)/.test(window.location.pathname);
  const [playerOpen, setPlayerOpen] = useState(() => Boolean(document.querySelector('[data-zord-overlay]')));

  useEffect(() => {
    const sync = () => setPlayerOpen(Boolean(document.querySelector('[data-zord-overlay]')));
    sync();
    const observer = new MutationObserver(sync);
    observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-zord-overlay'] });
    return () => observer.disconnect();
  }, []);

  const close = () => {
    if (update) markVersionSeen(update.version);
    setOpen(false);
  };

  if (!open || !update || onAuthPage || playerOpen) return null;

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
        className="fixed inset-x-0 bottom-0 z-[90] flex justify-center p-3 pointer-events-none"
        style={{ paddingBottom: 'calc(var(--safe-bottom, 0px) + 12px)' }}
      >
        <motion.div
          initial={{ scale: 0.9, y: 20 }} animate={{ scale: 1, y: 0 }} exit={{ scale: 0.95, opacity: 0 }}
          transition={{ type: 'spring', damping: 26, stiffness: 280 }}
          className="pointer-events-auto w-full max-w-md rounded-3xl border border-primary/30 overflow-hidden shadow-[0_20px_60px_-20px_rgba(0,0,0,0.9)]"
          style={{ background: 'linear-gradient(180deg, #0a0a0a, #050505)' }}
          dir={dir}
        >
          {/* Header */}
          <div className="relative p-5 pb-4 border-b border-border/30">
            <button onClick={close} className="absolute left-3 top-3 p-1.5 rounded-lg hover:bg-white/5" aria-label={t('update.close')}>
              <X size={18} className="text-muted-foreground" />
            </button>
            <div className="flex items-center gap-2.5 mb-2.5">
              <div className="w-10 h-10 rounded-xl bg-primary/15 border border-primary/30 flex items-center justify-center">
                <RefreshCw size={18} className="text-primary" />
              </div>
              <div>
                <h2 className="text-base font-black text-foreground">{t('update.title')}</h2>
                <p className="text-[11px] text-muted-foreground">{t('update.subtitle')}</p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <span className="inline-flex items-center gap-1 text-xs font-bold text-primary">
                <Tag size={12} /> {t('update.version')} {update.version}
              </span>
              <span className="inline-flex items-center gap-1 text-xs text-muted-foreground" dir="ltr">
                <Calendar size={12} /> {update.date}
              </span>
            </div>
          </div>

          {/* Body */}
          <div className="p-5 space-y-4 max-h-[55vh] overflow-y-auto">
            {update.summary && (
              <p className="rounded-xl bg-primary/10 border border-primary/20 px-3 py-2.5 text-[11px] font-bold text-foreground/85 leading-relaxed">
                {update.summary}
              </p>
            )}
            {update.features?.length > 0 && (
              <Section icon={<Sparkles size={14} />} color="text-primary" title={t('update.features')} items={update.features} />
            )}
            {update.improvements?.length > 0 && (
              <Section icon={<Wrench size={14} />} color="text-blue-400" title={t('update.improvements')} items={update.improvements} />
            )}
            {update.fixes?.length > 0 && (
              <Section icon={<CheckCircle2 size={14} />} color="text-green-400" title={t('update.fixes')} items={update.fixes} />
            )}
            {update.other?.length > 0 && (
              <Section icon={<CheckCircle2 size={14} />} color="text-yellow-400" title={t('update.other')} items={update.other} />
            )}
          </div>

          {/* Footer */}
          <div className="p-4 border-t border-border/30">
            <button onClick={close} className="w-full py-3 rounded-2xl bg-primary text-black text-sm font-black active:scale-95 transition-transform">
              {t('update.done')}
            </button>
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}

function Section({ icon, color, title, items }) {
  return (
    <div>
      <div className={`flex items-center gap-1.5 mb-2 ${color}`}>
        {icon}
        <p className="text-xs font-bold">{title}</p>
      </div>
      <ul className="space-y-1.5 mr-5">
        {items.map((it, i) => (
          <li key={i} className="flex gap-2 text-xs text-foreground/80 leading-relaxed">
            <span className="text-muted-foreground mt-1">•</span>
            <span>{it}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}