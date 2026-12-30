import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { X, Sparkles, Wrench, CheckCircle2, Calendar, Tag, ArrowRight } from 'lucide-react';
import { getPendingUpdate, markVersionSeen, localizeEntry, RELEASE_HISTORY } from '../lib/releaseHistory';
import { useLang } from '../lib/i18n';
import { useBackClose } from '@/hooks/useBackClose';

/**
 * Full-screen update notes. It is a page, not a floating card: comfortable
 * text sizes, one clear column and only the changes the reader needs.
 */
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

  useEffect(() => {
    const openNotes = () => {
      const latest = localizeEntry(RELEASE_HISTORY[0], lang);
      setUpdate(latest);
      setOpen(true);
    };
    window.addEventListener('zord-open-update', openNotes);
    return () => window.removeEventListener('zord-open-update', openNotes);
  }, [lang]);

  const close = () => {
    if (update) markVersionSeen(update.version);
    setOpen(false);
  };

  // Lock the page only while the notes are really on screen: on a login page
  // or behind the player the popup is hidden and scrolling must keep working.
  const visible = open && !!update && !onAuthPage && !playerOpen;
  useBackClose(visible, close);
  useEffect(() => {
    if (!visible) return undefined;
    const onKey = (event) => { if (event.key === 'Escape') close(); };
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener('keydown', onKey);
    };
  }, [visible]);

  if (!visible) return null;

  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }}
      className="fixed inset-0 z-[240] overflow-y-auto bg-[#050506] text-white"
      dir={dir} role="dialog" aria-modal="true"
    >
      <div className="pointer-events-none fixed inset-x-0 top-0 h-[420px] bg-[radial-gradient(80%_100%_at_50%_0%,rgb(var(--neon-rgb)/.13),transparent_70%)]" />
      <header className="sticky top-0 z-20 border-b border-white/[0.07] bg-[#050506]/90 backdrop-blur-2xl" style={{ paddingTop: 'var(--safe-top)' }}>
        <div className="mx-auto flex h-16 w-full max-w-3xl items-center gap-3 px-4 sm:px-6">
          <button onClick={close} aria-label={t('update.close')}
            className="grid h-10 w-10 place-items-center rounded-full border border-white/15 bg-white/[0.06] text-white/80 transition-colors hover:bg-white/10 hover:text-white">
            <X size={19} />
          </button>
          <div className="min-w-0">
            <p className="text-[10px] font-black uppercase tracking-[0.22em] text-primary/85">{t('update.title')}</p>
            <h2 className="truncate text-lg font-black">{t('update.subtitle')}</h2>
          </div>
          <span className="ms-auto rounded-full border border-primary/30 bg-primary/10 px-3 py-1 text-[11px] font-black text-primary">v{update.version}</span>
        </div>
      </header>

      <main className="relative mx-auto w-full max-w-3xl px-4 pb-16 pt-7 sm:px-6">
        <div className="mb-7 rounded-3xl border border-primary/20 bg-[linear-gradient(145deg,rgb(var(--neon-rgb)/.10),rgba(255,255,255,.025))] p-5 sm:p-6">
          <p className="text-[15px] font-bold leading-8 text-white/85 sm:text-base sm:leading-9">{update.summary}</p>
          <div className="mt-4 flex flex-wrap items-center gap-3 text-[11px] font-bold text-white/50">
            <span className="inline-flex items-center gap-1.5"><Calendar size={13} /> <span dir="ltr">{update.date}</span></span>
            <span className="inline-flex items-center gap-1.5"><Tag size={13} /> {t('update.version')} {update.version}</span>
          </div>
        </div>

        <div className="space-y-6">
          {update.features?.length > 0 && (
            <NotesSection icon={<Sparkles size={18} />} title={t('update.features')} items={update.features} tone="text-primary" />
          )}
          {update.improvements?.length > 0 && (
            <NotesSection icon={<Wrench size={18} />} title={t('update.improvements')} items={update.improvements} tone="text-sky-300" />
          )}
          {update.fixes?.length > 0 && (
            <NotesSection icon={<CheckCircle2 size={18} />} title={t('update.fixes')} items={update.fixes} tone="text-emerald-300" />
          )}
          {update.other?.length > 0 && (
            <NotesSection icon={<CheckCircle2 size={18} />} title={t('update.other')} items={update.other} tone="text-amber-300" />
          )}
        </div>

        <button onClick={close}
          className="mt-8 flex h-14 w-full items-center justify-center gap-2 rounded-2xl bg-primary text-base font-black text-primary-foreground shadow-[0_18px_44px_-20px_rgb(var(--neon-rgb)/.9)] transition-transform active:scale-[0.99]">
          {t('update.done')} <ArrowRight size={18} className={dir === 'rtl' ? 'rotate-180' : ''} />
        </button>
      </main>
    </motion.div>
  );
}

function NotesSection({ icon, title, items, tone }) {
  return (
    <section>
      <div className={`mb-3 flex items-center gap-2 ${tone}`}>
        {icon}
        <h2 className="text-[15px] font-black">{title}</h2>
      </div>
      <ul className="space-y-2.5">
        {items.map((item, index) => (
          <li key={index} className="flex gap-3 rounded-2xl border border-white/[0.06] bg-white/[0.025] px-4 py-3.5 text-[13px] font-medium leading-7 text-white/78 sm:text-sm sm:leading-7">
            <span className={`mt-[9px] h-1.5 w-1.5 flex-shrink-0 rounded-full ${tone.replace('text-', 'bg-')}`} />
            <span>{item}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
