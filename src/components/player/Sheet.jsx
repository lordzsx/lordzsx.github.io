/**
 * The panel both the player and the reader open: a sheet that is pulled down to
 * close on a phone, and a side panel where the screen has room next to the
 * picture. It is portalled so a small embedded player never clips it. Inside a
 * player it docks beside the picture (Split.jsx) and covers nothing.
 */
import { useContext, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, PresenceContext, motion, useDragControls } from 'framer-motion';
import { X } from 'lucide-react';
import { PANEL_SPRING } from './PlayerChrome';
import { SplitContext } from './splitContext';
import { useBackClose } from '@/hooks/useBackClose';

/** Size of an element, so controls follow the player's own box and not the window. */
export function useBox(ref) {
  const [box, setBox] = useState(() => ({ w: window.innerWidth, h: window.innerHeight }));
  const seen = useRef({ el: null, ro: null });
  // The box can be replaced (an error screen, a new episode), so look again
  // after each render but observe again only when it really changed.
  useLayoutEffect(() => {
    const el = ref.current;
    if (el === seen.current.el) return;
    seen.current.ro?.disconnect();
    seen.current = { el, ro: null };
    if (!el) return;
    const read = () => {
      const w = el.clientWidth, h = el.clientHeight;
      if (w && h) setBox((prev) => (prev.w === w && prev.h === h ? prev : { w, h }));
    };
    read();
    if (typeof ResizeObserver === 'undefined') return;
    seen.current.ro = new ResizeObserver(read);
    seen.current.ro.observe(el);
  });
  useEffect(() => () => { seen.current.ro?.disconnect(); seen.current = { el: null, ro: null }; }, []);
  return box;
}

export const isCoarse = () => typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;

/**
 * True when a touch starts where the phone itself listens: the status bar and
 * notification panel at the top, the home gesture at the bottom.
 */
export const fromScreenEdge = (e) => e.pointerType !== 'mouse' && (e.clientY < 56 || e.clientY > window.innerHeight - 36);

/** Focus, Escape and the back button of an open panel. `quiet`: it is part of the page, so it takes none of them. */
function usePanelKeys(ref, onClose, quiet = false) {
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useBackClose(!quiet, onClose);
  useEffect(() => {
    if (quiet) return undefined;
    const before = /** @type {HTMLElement | null} */ (document.activeElement);
    ref.current?.focus?.({ preventScroll: true });
    const onKey = (e) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      e.stopPropagation();
      closeRef.current?.();
    };
    window.addEventListener('keydown', onKey, true);
    return () => {
      window.removeEventListener('keydown', onKey, true);
      before?.focus?.({ preventScroll: true });
    };
  }, [ref, quiet]);
}

function PanelHead({ title, hint, onClose, closeLabel }) {
  return (
    <div className="flex items-center gap-2">
      <div className="min-w-0 flex-1">
        <p className="truncate text-base font-black">{title}</p>
        {hint && <p className="mt-0.5 truncate text-[12px] text-white/60"><bdi>{hint}</bdi></p>}
      </div>
      <button type="button" onClick={onClose} aria-label={closeLabel}
        className="grid h-11 w-11 flex-shrink-0 place-items-center rounded-full text-white/80 transition-colors hover:bg-white/10 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
        <X size={18} />
      </button>
    </div>
  );
}

/** The panel's half of the split view: nothing is dimmed and the picture stays usable. @param {any} props */
function DockBody({ split, onClose, closeLabel, title, hint, dir, children }) {
  const ref = useRef(null);
  usePanelKeys(ref, onClose, split.beside);
  return (
    <motion.div ref={ref} role="dialog" aria-label={title} tabIndex={-1} dir={dir}
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }}
      onClick={(e) => e.stopPropagation()} onWheel={(e) => e.stopPropagation()}
      className={`absolute inset-y-0 left-0 flex flex-col text-white outline-none ${split.row ? 'w-[var(--dock)] border-l border-white/10 pr-[env(safe-area-inset-right)]' : 'w-full border-t border-white/10'}`}>
      <div className={`flex-shrink-0 border-b border-white/[0.08] px-4 pb-1.5 ${split.row ? 'pt-[max(6px,env(safe-area-inset-top))]' : 'pt-1.5'}`}>
        <PanelHead title={title} hint={hint} onClose={onClose} closeLabel={closeLabel} />
      </div>
      {/* A named container, so that a panel can drop its extras where the dock is short: `@container dock (max-height: …)`. */}
      <div className="mb-[env(safe-area-inset-bottom)] flex min-h-0 flex-1 flex-col overscroll-contain" style={{ container: 'dock / size' }}>
        <PresenceContext.Provider value={null}>{children}</PresenceContext.Provider>
      </div>
    </motion.div>
  );
}

/** @param {any} props */
function SheetBody({ side, onClose, closeLabel, title, hint, dir, children }) {
  const drag = useDragControls();
  const ref = useRef(null);
  usePanelKeys(ref, onClose);
  const hidden = side ? { x: '100%' } : { y: '100%' };
  return (
    <>
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }}
        className={`fixed inset-0 z-[185] ${side ? 'bg-black/25' : 'bg-black/60'}`} onClick={(e) => { e.stopPropagation(); onClose(); }} />
      <motion.div ref={ref} role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} dir={dir}
        initial={hidden} animate={{ x: 0, y: 0 }} exit={hidden} transition={PANEL_SPRING}
        drag={side ? false : 'y'} dragListener={false} dragControls={drag} dragConstraints={{ top: 0, bottom: 0 }} dragElastic={{ top: 0, bottom: 1 }}
        onDragEnd={(_, info) => { if (info.offset.y > 110 || info.velocity.y > 550) onClose(); }}
        onClick={(e) => e.stopPropagation()} onWheel={(e) => e.stopPropagation()}
        className={`fixed z-[186] flex flex-col bg-[#121214] text-white outline-none ${side
          ? 'inset-y-0 right-0 w-[min(390px,56vw)] min-w-[320px] pr-[env(safe-area-inset-right)] shadow-[-24px_0_80px_rgba(0,0,0,.5)]'
          : 'inset-x-0 bottom-0 mx-auto max-h-[min(82dvh,720px)] w-full max-w-xl rounded-t-3xl shadow-[0_-24px_80px_rgba(0,0,0,.6)]'}`}>
        <div className={`flex-shrink-0 border-b border-white/[0.08] px-4 pb-2.5 ${side ? 'pt-[max(12px,env(safe-area-inset-top))]' : 'cursor-grab touch-none pt-2 active:cursor-grabbing'}`}
          onPointerDown={side ? undefined : (e) => { if (!e.target.closest('button')) drag.start(e); }}>
          {!side && <span className="mx-auto mb-2 block h-1 w-10 rounded-full bg-white/30" />}
          <PanelHead title={title} hint={hint} onClose={onClose} closeLabel={closeLabel} />
        </div>
        <div className="flex min-h-0 flex-1 flex-col pb-[env(safe-area-inset-bottom)]">
          {/* Sliding tabs inside must not hold back the panel's own closing. */}
          <PresenceContext.Provider value={null}>{children}</PresenceContext.Provider>
        </div>
      </motion.div>
    </>
  );
}

/** @param {any} props */
export default function Sheet({ open, ...props }) {
  const split = useContext(SplitContext);
  const enter = split?.enter;
  const closeRef = useRef(props.onClose);
  closeRef.current = props.onClose;
  useEffect(() => (open && enter ? enter(() => closeRef.current?.()) : undefined), [open, enter]);
  return createPortal(
    <AnimatePresence>{open && (split?.el ? <DockBody key="dock" split={split} {...props} /> : <SheetBody key="sheet" {...props} />)}</AnimatePresence>,
    split?.el || document.fullscreenElement || document.body,
  );
}
