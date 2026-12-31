import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion, useMotionValue } from 'framer-motion';
import { ChevronLeft, ChevronRight, Download, Forward, X } from 'lucide-react';
import * as api from '@/lib/chat/api';
import { useBackClose } from '@/hooks/useBackClose';
import { useFile, useText, useTry } from './ui';

const round = 'grid h-12 w-12 shrink-0 place-items-center rounded-full bg-black/50 text-white';
export const saveAs = async (path, name) => {
  const link = document.createElement('a');
  const url = await api.fileUrl(path);
  link.href = url.startsWith('blob:') ? url : `${url}&download=${encodeURIComponent(name)}`;
  link.rel = 'noopener'; link.download = name;
  link.click();
};

/** Every picture of the chat, side by side. `at` is the id of the one pressed, or null when closed. */
export default function Gallery({ at, items, nameOf, onClose, onForward = null }) {
  if (!at || !items.some((m) => m.id === at)) return null;
  return createPortal(<Open at={at} items={items} nameOf={nameOf} onClose={onClose} onForward={onForward} />, document.body);
}
function Open({ at, items, nameOf, onClose, onForward }) {
  const L = useText();
  const [run] = useTry();
  const row = useRef(null);
  const [now, setNow] = useState(() => items.findIndex((m) => m.id === at));
  const [bare, setBare] = useState(false);
  const [zoomed, setZoomed] = useState(false);
  const latest = useRef(null);
  useBackClose(true, onClose);
  useLayoutEffect(() => { const el = row.current; el.scrollLeft = now * el.clientWidth; el.focus({ preventScroll: true }); }, []);
  const go = (n) => { const el = row.current; const next = Math.max(0, Math.min(items.length - 1, n)); el.scrollTo({ left: next * el.clientWidth, behavior: 'smooth' }); };
  latest.current = { go, now, onClose };
  useEffect(() => {
    const onKey = (e) => {
      const { go: move, now: n, onClose: close } = latest.current;
      if (e.key === 'Escape') { e.stopPropagation(); close(); }
      if (e.key === 'ArrowLeft') move(n - 1);
      if (e.key === 'ArrowRight') move(n + 1);
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, []);
  const m = items[now] || items[items.length - 1];
  const when = new Date(m.created_at).toLocaleString(L.lang === 'en' ? 'en-GB' : 'ar-u-nu-latn', { day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit' });
  const hide = `transition-opacity duration-200 ${bare ? 'pointer-events-none opacity-0' : ''}`;
  return (
    <motion.div data-zord-overlay role="dialog" aria-modal="true" aria-label={L('صور المحادثة', 'Chat photos')} dir={L.dir} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.16 }} className="on-dark fixed inset-0 z-[84] bg-black font-cairo text-white">
      <div ref={row} dir="ltr" tabIndex={-1} onScroll={(e) => { const el = e.currentTarget; setNow(Math.round(el.scrollLeft / el.clientWidth)); }} className={`flex h-full snap-x snap-mandatory outline-none [scrollbar-width:none] ${zoomed ? 'overflow-hidden' : 'overflow-x-auto'}`}>
        {items.map((x, i) => <div key={x.id} className="h-full w-full shrink-0 snap-center snap-always">{Math.abs(i - now) < 2 && <Picture m={x} here={i === now} onTap={() => setBare((b) => !b)} onZoom={setZoomed} />}</div>)}
      </div>
      <div className={`absolute inset-x-0 top-0 flex items-center gap-2 bg-gradient-to-b from-black/80 to-transparent px-3 pb-8 ${hide}`} style={{ paddingTop: 'calc(var(--safe-top) + 10px)' }}>
        <button type="button" onClick={onClose} aria-label={L('إغلاق', 'Close')} className={round}><X size={22} /></button>
        <span className="min-w-0 flex-1"><b dir="auto" className="block truncate text-start text-[15px]">{nameOf(m.sender_id)}</b><span className="block text-[12.5px] text-white/75">{when}</span></span>
        {items.length > 1 && <span dir="ltr" className="text-[13px] tabular-nums text-white/75">{now + 1} / {items.length}</span>}
        {onForward && <button type="button" onClick={() => onForward(m)} aria-label={L('إعادة إرسال', 'Forward')} className={round}><Forward size={20} className="rtl:-scale-x-100" /></button>}
        <button type="button" onClick={() => run(() => saveAs(m.media.path, `my-zord-${m.id.slice(0, 8)}.${m.media.path.split('.').pop()}`))} aria-label={L('تنزيل', 'Download')} className={round}><Download size={20} /></button>
      </div>
      {m.body && <p dir="auto" className={`absolute inset-x-0 bottom-0 max-h-[30dvh] overflow-y-auto whitespace-pre-wrap bg-gradient-to-t from-black/85 to-transparent px-5 pt-10 text-center text-[15px] leading-relaxed ${hide}`} style={{ paddingBottom: 'calc(var(--safe-bottom) + 20px)' }}>{m.body}</p>}
      {now > 0 && <button type="button" onClick={() => go(now - 1)} aria-label={L('الصورة السابقة', 'Previous photo')} className={`${round} absolute inset-y-0 left-3 my-auto hidden md:grid ${hide}`}><ChevronLeft size={24} /></button>}
      {now < items.length - 1 && <button type="button" onClick={() => go(now + 1)} aria-label={L('الصورة التالية', 'Next photo')} className={`${round} absolute inset-y-0 right-3 my-auto hidden md:grid ${hide}`}><ChevronRight size={24} /></button>}
    </motion.div>
  );
}
/** One picture: two fingers or a double press make it larger, then it can be moved. */
function Picture({ m, here, onTap, onZoom }) {
  const [url] = useFile(m.media.path);
  const [scale, setScale] = useState(1);
  const box = useRef(null); const pinch = useRef(null); const tap = useRef(null);
  const x = useMotionValue(0); const y = useMotionValue(0);
  const put = (s) => { const next = Math.max(1, Math.min(5, s)); setScale(next); onZoom(next > 1); if (next === 1) { x.set(0); y.set(0); } };
  useEffect(() => { if (!here && scale > 1) { setScale(1); x.set(0); y.set(0); } }, [here]);
  useEffect(() => () => clearTimeout(tap.current), []);
  const apart = (e) => Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
  const reach = { left: -(scale - 1) * window.innerWidth / 2, right: (scale - 1) * window.innerWidth / 2, top: -(scale - 1) * window.innerHeight / 2, bottom: (scale - 1) * window.innerHeight / 2 };
  return (
    <div ref={box} className="grid h-full w-full place-items-center overflow-hidden" style={{ touchAction: scale > 1 ? 'none' : 'pan-x' }}
      onClick={() => { if (tap.current) { clearTimeout(tap.current); tap.current = null; put(scale > 1 ? 1 : 2.5); } else tap.current = setTimeout(() => { tap.current = null; onTap(); }, 230); }}
      onWheel={(e) => { if (e.ctrlKey || scale > 1) put(scale * (e.deltaY < 0 ? 1.15 : 0.87)); }}
      onTouchStart={(e) => { if (e.touches.length === 2) pinch.current = { d: apart(e), scale }; }}
      onTouchMove={(e) => { if (pinch.current && e.touches.length === 2) put(pinch.current.scale * (apart(e) / pinch.current.d)); }}
      onTouchEnd={() => { pinch.current = null; }}>
      {url && <motion.img src={url} alt="" draggable={false} drag={scale > 1} dragConstraints={reach} dragElastic={0.1} style={{ x, y }} animate={{ scale }} transition={{ duration: 0.16 }} className="max-h-dvh max-w-full select-none object-contain" />}
    </div>
  );
}
