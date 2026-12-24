// Shared pieces of the social pages.
import { at } from '@/lib/social/base';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Loader2, Users, X } from 'lucide-react';
import { useLang } from '@/lib/i18n';
import { sheetTransition } from '@/lib/motion';
import { toast } from '@/components/ui/use-toast';
import { useBodyScrollLock } from '@/hooks/useBodyScrollLock';
import * as api from '@/lib/social/api';
import { errorText } from '@/lib/social/format';

/** Inline bilingual text: L('عربي', 'English'). L.lang and L.dir come along. */
export function useText() {
  const { lang, dir } = useLang();
  const L = (ar, en) => (lang === 'en' ? en : ar);
  L.lang = lang; L.dir = dir;
  return L;
}
export const say = (title) => toast({ title });
/** Run an action once at a time and tell the member if it failed. */
export function useTry() {
  const { lang } = useLang();
  const [busy, setBusy] = useState(false);
  const running = useRef(false);
  const run = async (action) => {
    if (running.current) return undefined;
    running.current = true; setBusy(true);
    try { return await action(); } catch (e) { say(errorText(e, lang)); return undefined; } finally { running.current = false; setBusy(false); }
  };
  return [run, busy];
}

export const solid = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-primary px-4 text-[13.5px] font-black text-primary-foreground transition-transform active:scale-[.97] disabled:opacity-45';
export const plain = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-white/[0.14] bg-white/[0.05] px-4 text-[13.5px] font-bold text-foreground transition-transform active:scale-[.97] disabled:opacity-45';
export const iconBtn = 'grid h-11 w-11 shrink-0 place-items-center rounded-full text-white/85 transition-colors hover:bg-white/[0.08] active:bg-white/[0.12] disabled:opacity-40';
export const field = 'w-full rounded-xl border border-white/[0.14] bg-white/[0.05] px-3.5 text-[16px] text-foreground outline-none placeholder:text-muted-foreground focus:border-primary';

export const Busy = ({ className = 'py-16' }) => <div role="status" className={`flex justify-center ${className}`}><Loader2 className="animate-spin text-white/45" size={24} /></div>;
export function Empty({ Icon, title, note, children }) {
  return (
    <div className="flex flex-col items-center px-6 py-14 text-center">
      {Icon && <Icon size={30} strokeWidth={1.6} className="mb-3 text-white/40" />}
      <p className="text-[15px] font-black text-foreground">{title}</p>
      {note && <p className="mt-1 max-w-[34ch] text-[13px] leading-relaxed text-muted-foreground">{note}</p>}
      {children && <div className="mt-4 flex flex-wrap justify-center gap-2">{children}</div>}
    </div>
  );
}
export function Failed({ onRetry }) {
  const L = useText();
  return <Empty title={L('تعذّر التحميل', 'Could not load')} note={L('تحقق من الاتصال ثم أعد المحاولة.', 'Check your connection, then try again.')}><button type="button" className={plain} onClick={onRetry}>{L('إعادة المحاولة', 'Try again')}</button></Empty>;
}

export function Avatar({ person, size = 48, online = false }) {
  const [broken, setBroken] = useState(false);
  const letter = String(person?.display_name || '?').trim().charAt(0).toUpperCase();
  return (
    <span className="relative inline-block shrink-0" style={{ width: size, height: size }}>
      <span className="grid h-full w-full place-items-center overflow-hidden rounded-full bg-white/[0.12] font-black text-white" style={{ fontSize: size * 0.4 }}>
        {person?.avatar_url && !broken ? <img src={person.avatar_url} alt="" loading="lazy" decoding="async" onError={() => setBroken(true)} className="h-full w-full object-cover" /> : person?.members ? <Users size={size * 0.44} strokeWidth={2} /> : letter}
      </span>
      {online && <span className="absolute bottom-0 end-0 rounded-full bg-primary ring-[3px] ring-background" style={{ width: Math.max(10, size * 0.24), height: Math.max(10, size * 0.24) }} />}
    </span>
  );
}
export function PersonRow({ person, children, onOpen }) {
  return (
    <div className="flex min-h-[64px] items-center gap-3">
      <Link to={at(`/u/${person.handle}`)} onClick={onOpen} className="flex min-w-0 flex-1 items-center gap-3 rounded-xl py-1.5">
        <Avatar person={person} size={46} />
        <span className="min-w-0">
          <span dir="auto" className="block truncate text-[14.5px] font-black text-foreground">{person.display_name}</span>
          <span dir="ltr" className="block truncate text-start text-[12.5px] text-muted-foreground">@{person.handle}</span>
        </span>
      </Link>
      {children}
    </div>
  );
}

/** Bottom sheet on a phone, centred panel with room to spare. */
export function Sheet({ open, onClose, title, children, tall = false }) {
  const L = useText();
  const box = useRef(null);
  const close = useRef(onClose); close.current = onClose;
  useBodyScrollLock(open);
  useEffect(() => {
    if (!open) return undefined;
    const before = document.activeElement;
    const onKey = (e) => { if (e.key === 'Escape') { e.stopPropagation(); close.current(); } };
    window.addEventListener('keydown', onKey, true);
    const t = setTimeout(() => { if (!box.current?.contains(document.activeElement)) box.current?.focus(); }, 30);
    return () => { clearTimeout(t); window.removeEventListener('keydown', onKey, true); before?.focus?.({ preventScroll: true }); };
  }, [open]);
  return createPortal(
    <AnimatePresence>
      {open && (
        <div data-zord-overlay dir={L.dir} className="fixed inset-0 z-[82] flex items-end">
          <motion.div className="absolute inset-0 bg-black/70" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} />
          <motion.section ref={box} tabIndex={-1} role="dialog" aria-modal="true" aria-label={title} transition={sheetTransition}
            initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }}
            className={`zord-sheet relative flex w-full flex-col overflow-hidden rounded-t-3xl border-t border-white/[0.12] bg-[#121113] text-foreground outline-none ${tall ? 'h-[82dvh]' : 'max-h-[86dvh]'}`}
            style={{ paddingBottom: 'var(--safe-bottom)' }}>
            <header className="flex shrink-0 items-center ps-5">
              <h2 className="flex-1 truncate text-[16px] font-black">{title}</h2>
              <button type="button" onClick={onClose} aria-label={L('إغلاق', 'Close')} className="grid h-14 w-14 place-items-center text-white/70"><X size={20} /></button>
            </header>
            {children}
          </motion.section>
        </div>
      )}
    </AnimatePresence>, document.body);
}
/** A sheet that is only a list of actions. */
export function ActionSheet({ open, onClose, title, actions }) {
  return (
    <Sheet open={open} onClose={onClose} title={title}>
      <ul className="overflow-y-auto px-3 pb-4">
        {actions.filter(Boolean).map(({ Icon, label, run, danger }) => (
          <li key={label}>
            <button type="button" onClick={() => { onClose(); run(); }} className={`flex min-h-[52px] w-full items-center gap-3.5 rounded-xl px-3 text-start text-[14.5px] font-bold hover:bg-white/[0.06] active:bg-white/[0.1] ${danger ? 'text-[#ff8c9b]' : 'text-foreground'}`}>
              <Icon size={19} className="shrink-0" />{label}
            </button>
          </li>
        ))}
      </ul>
    </Sheet>
  );
}

/** The private link of a stored file. */
export function useFile(path) {
  const [url, setUrl] = useState(() => (path ? api.knownUrl(path) : null));
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!path) return undefined;
    let live = true;
    setFailed(false);
    api.fileUrl(path).then((u) => live && setUrl(u), () => live && setFailed(true));
    return () => { live = false; };
  }, [path]);
  return [url, failed];
}
export function Photo({ item, className = '', alt = '', onClick }) {
  const [url] = useFile(item.path);
  const box = { aspectRatio: item.w && item.h ? `${item.w} / ${item.h}` : undefined };
  const img = url ? <img src={url} alt={alt} loading="lazy" decoding="async" className="h-full w-full object-cover" /> : <span className="block h-full min-h-24 w-full animate-pulse bg-white/[0.07]" />;
  return onClick
    ? <button type="button" onClick={() => url && onClick(url)} aria-label={alt} className={`block overflow-hidden ${className}`} style={box}>{img}</button>
    : <span className={`block overflow-hidden ${className}`} style={box}>{img}</span>;
}
/** A clip that loads only when pressed. */
export function Clip({ item, className = '' }) {
  const L = useText();
  const [on, setOn] = useState(false);
  const [poster] = useFile(item.poster);
  const [url] = useFile(on ? item.path : null);
  const box = { aspectRatio: item.w && item.h ? `${item.w} / ${item.h}` : '16 / 9' };
  if (on && url) return <video src={url} poster={poster || undefined} controls autoPlay playsInline className={`bg-black object-contain ${className}`} style={box} />;
  return (
    <button type="button" onClick={() => setOn(true)} aria-label={L('تشغيل المقطع', 'Play clip')} className={`relative block overflow-hidden bg-white/[0.07] ${className}`} style={box}>
      {poster && <img src={poster} alt="" className="h-full w-full object-cover" />}
      <span className="absolute inset-0 grid place-items-center">
        <span className="grid h-14 w-14 place-items-center rounded-full bg-black/65 text-white">{on ? <Loader2 className="animate-spin" size={22} /> : <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true"><path d="M5 2.5v15l12.5-7.5z" fill="currentColor" /></svg>}</span>
      </span>
    </button>
  );
}
export function Viewer({ url, onClose }) {
  const L = useText();
  useEffect(() => {
    if (!url) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') { e.stopPropagation(); onClose(); } };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [url, onClose]);
  if (!url) return null;
  return createPortal(
    <div data-zord-overlay role="dialog" aria-modal="true" aria-label={L('صورة', 'Photo')} className="fixed inset-0 z-[84] grid place-items-center bg-black/95" onClick={onClose}>
      <img src={url} alt="" className="max-h-dvh max-w-full object-contain" />
      <button type="button" aria-label={L('إغلاق', 'Close')} className="absolute end-2 grid h-12 w-12 place-items-center rounded-full bg-black/60 text-white" style={{ top: 'calc(var(--safe-top) + 8px)' }}><X size={22} /></button>
    </div>, document.body);
}

const REASONS = [
  ['spam', 'إزعاج أو إعلان', 'Spam or advertising'],
  ['abuse', 'إساءة أو تهديد', 'Abuse or threats'],
  ['sexual', 'محتوى جنسي', 'Sexual content'],
  ['minor', 'خطر على قاصر', 'A minor is at risk'],
  ['other', 'سبب آخر', 'Something else'],
];
/** `what` is { kind, target, item }, or null when closed. */
export function ReportSheet({ what, onClose }) {
  const L = useText();
  const [run, busy] = useTry();
  const [reason, setReason] = useState('');
  const [details, setDetails] = useState('');
  useEffect(() => { setReason(''); setDetails(''); }, [what]);
  const sendIt = () => run(async () => { await api.report({ ...what, reason, details }); say(L('وصل بلاغك إلى الإدارة', 'Your report reached the admins')); onClose(); });
  return (
    <Sheet open={!!what} onClose={onClose} title={L('إبلاغ', 'Report')}>
      <div className="space-y-3 overflow-y-auto px-5 pb-5">
        {what?.kind === 'message' && <p className="text-[13px] leading-relaxed text-muted-foreground">{L('سترى الإدارة هذه الرسالة وحدها، لا بقية المحادثة.', 'Admins will see this one message, not the rest of the chat.')}</p>}
        <div role="radiogroup" aria-label={L('السبب', 'Reason')} className="space-y-1">
          {REASONS.map(([id, ar, en]) => (
            <button key={id} type="button" role="radio" aria-checked={reason === id} onClick={() => setReason(id)} className={`flex min-h-12 w-full items-center rounded-xl px-4 text-start text-[14px] font-bold ${reason === id ? 'bg-primary text-primary-foreground' : 'bg-white/[0.05]'}`}>{L(ar, en)}</button>
          ))}
        </div>
        <textarea value={details} onChange={(e) => setDetails(e.target.value)} maxLength={500} rows={2} placeholder={L('تفاصيل إضافية (اختياري)', 'More details (optional)')} className={`${field} py-3`} />
        <button type="button" disabled={!reason || busy} onClick={sendIt} className={`${solid} w-full`}>{L('إرسال البلاغ', 'Send report')}</button>
      </div>
    </Sheet>
  );
}

export function Tabs({ items, value, onChange, label }) {
  return (
    <div role="tablist" aria-label={label} className="flex gap-1">
      {items.map(({ id, text }) => (
        <button key={id} type="button" role="tab" aria-selected={value === id} onClick={() => onChange(id)}
          className={`min-h-11 rounded-xl px-4 text-[13.5px] font-black ${value === id ? 'bg-white/[0.12] text-foreground' : 'text-muted-foreground hover:text-foreground'}`}>{text}</button>
      ))}
    </div>
  );
}
