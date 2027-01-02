import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { useBackClose } from '@/hooks/useBackClose';
import Bubble, { FROZEN } from './Bubble';
import { useText } from './ui';

export const REACTIONS = ['❤️', '😂', '🔥', '😮', '😢', '👍'];

/**
 * A held message comes forward, with its reactions above and what can be done
 * below. `what` is { m, box, bubble } or null; `box` is where its row stands.
 */
export default function MessageMenu({ what, actions, onReact, myId, onClose }) {
  return createPortal(<AnimatePresence>{what && <Open key={what.m.id} what={what} actions={actions} onReact={onReact} myId={myId} onClose={onClose} />}</AnimatePresence>, document.body);
}
function Open({ what, actions, onReact, myId, onClose }) {
  const L = useText();
  const { m, box, bubble } = what;
  const stack = useRef(null);
  const armed = useRef(false); // set by a new touch on the menu; the release that opened it is ignored
  const [top, setTop] = useState(null);
  const latest = useRef(onClose); latest.current = onClose;
  useBackClose(true, onClose);
  // The message stays where it is when the rest fits around it, and moves just enough when it does not.
  useLayoutEffect(() => {
    const room = window.visualViewport?.height || window.innerHeight;
    const tall = stack.current.offsetHeight;
    const above = onReact ? 64 : 0;
    setTop(Math.max(12, Math.min(box.top - above, room - tall - 16)));
  }, [box, onReact]);
  useEffect(() => {
    const before = /** @type {HTMLElement | null} */ (document.activeElement);
    stack.current?.querySelector('button')?.focus({ preventScroll: true });
    const onKey = (e) => {
      if (e.key === 'Escape') { e.stopPropagation(); latest.current(); }
      if (e.key !== 'Tab') return;
      const all = [...stack.current.querySelectorAll('[data-act]')];
      const i = all.indexOf(document.activeElement);
      e.preventDefault(); all[(i + (e.shiftKey ? -1 : 1) + all.length) % all.length]?.focus();
    };
    window.addEventListener('keydown', onKey, true);
    return () => { window.removeEventListener('keydown', onKey, true); if (before?.isConnected && before.tagName !== 'TEXTAREA') before.focus?.({ preventScroll: true }); };
  }, []);
  const spring = { type: 'spring', stiffness: 520, damping: 36 };
  const side = bubble.mine ? 'self-end' : 'self-start';
  return (
    <div data-zord-overlay onPointerDownCapture={() => { armed.current = true; }} onClickCapture={(e) => { if (e.detail && !armed.current) { e.preventDefault(); e.stopPropagation(); } }} role="dialog" aria-modal="true" aria-label={L('الرسالة', 'Message')} dir={L.dir} className="fixed inset-0 z-[82] font-cairo text-foreground">
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.16 }} onClick={onClose} onContextMenu={(e) => e.preventDefault()} className="absolute inset-0 bg-black/75 backdrop-blur-[6px]" />
      <motion.div ref={stack} initial={false} exit={{ opacity: 0 }} transition={{ duration: 0.12 }} className="pointer-events-none absolute flex flex-col gap-2" style={{ left: box.left, width: box.width, top: top ?? box.top, visibility: top === null ? 'hidden' : undefined }}>
        {onReact && (
          <motion.div initial={{ opacity: 0, scale: 0.7, y: 12 }} animate={{ opacity: 1, scale: 1, y: 0 }} transition={spring} className={`pointer-events-auto flex rounded-full bg-[#1d1b1f] p-1 shadow-2xl ${side}`}>
            {REACTIONS.map((e) => <motion.button key={e} data-act type="button" whileTap={{ scale: 1.4 }} aria-pressed={m.reactions?.[myId] === e} aria-label={L(`تفاعل ${e}`, `React ${e}`)} onClick={() => { onReact(m, e); onClose(); }} className={`grid h-12 w-12 place-items-center rounded-full text-[26px] hover:bg-white/10 ${m.reactions?.[myId] === e ? 'bg-primary/35' : ''}`}>{e}</motion.button>)}
          </motion.div>
        )}
        <motion.div initial={{ y: box.top - (top ?? box.top) - (onReact ? 64 : 0) }} animate={{ y: 0 }} transition={spring} className="chat-lifted" {...FROZEN}><Bubble {...bubble} still /></motion.div>
        <motion.ul initial={{ opacity: 0, scale: 0.86, y: -10 }} animate={{ opacity: 1, scale: 1, y: 0 }} transition={spring} className={`pointer-events-auto w-[236px] overflow-hidden rounded-2xl bg-[#1d1b1f] py-1 shadow-2xl ${side}`}>
          {actions.filter(Boolean).map(({ Icon, label, run, danger }) => (
            <li key={label}><button data-act type="button" onClick={() => { onClose(); run(); }} className={`flex min-h-[46px] w-full items-center gap-3 px-4 text-start text-[14.5px] font-bold hover:bg-white/[0.07] active:bg-white/[0.12] ${danger ? 'text-danger' : ''}`}><Icon size={18} className="shrink-0 rtl:[&.lucide-forward]:-scale-x-100 rtl:[&.lucide-reply]:-scale-x-100" /><span className="flex-1">{label}</span></button></li>
          ))}
        </motion.ul>
      </motion.div>
    </div>
  );
}
