/**
 * The split view shared by every player: when the episodes, the chat or the
 * settings open, the picture shrinks and stays whole, and the panel takes the
 * rest. Any player/Sheet opened inside <Split> docks here by itself.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { SplitContext, setPlayingSplit } from './splitContext';
import { useBox } from './Sheet';
import { splitLayout, splitMode } from '@/lib/splitView';

/** `inline`: the player sits in a page, neither full screen nor enlarged. */
export function useSplit(inline) {
  const stageRef = useRef(null);
  const [el, setEl] = useState(null);
  const box = useBox(stageRef);
  const entered = useRef([]);
  const [open, setOpen] = useState(false);
  const mode = useRef('');
  mode.current = splitMode(mode.current, { open, inline, box });
  const expanded = mode.current === 'expanded';
  const beside = mode.current === 'beside';
  const screen = open && !beside;

  // One panel at a time: a new one closes the one before it.
  const enter = useCallback((close) => {
    const mine = { close };
    const before = entered.current;
    entered.current = [mine];
    before.forEach((item) => item.close());
    setOpen(true);
    return () => {
      entered.current = entered.current.filter((item) => item !== mine);
      setOpen(entered.current.length > 0);
    };
  }, []);
  const close = useCallback(() => entered.current.forEach((item) => item.close()), []);

  // The phone's keyboard covers the page without resizing it, so keep both halves in what is left.
  const [keys, setKeys] = useState({ top: 0, bottom: 0 });
  useEffect(() => {
    const vv = window.visualViewport;
    if (!screen || !vv) return undefined;
    const fit = () => {
      if (vv.scale > 1.01) return;
      const bottom = Math.round(window.innerHeight - vv.height - vv.offsetTop);
      const top = Math.round(vv.offsetTop);
      const next = top + bottom > 80 ? { top, bottom: Math.max(0, bottom) } : { top: 0, bottom: 0 };
      setKeys((now) => (now.top === next.top && now.bottom === next.bottom ? now : next));
    };
    fit();
    vv.addEventListener('resize', fit);
    vv.addEventListener('scroll', fit);
    return () => { vv.removeEventListener('resize', fit); vv.removeEventListener('scroll', fit); setKeys({ top: 0, bottom: 0 }); };
  }, [screen]);

  useEffect(() => {
    if (!expanded) return undefined;
    const before = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = before; };
  }, [expanded]);

  const layout = splitLayout(box, box.h - keys.top - keys.bottom);
  const row = beside || layout.row;
  const ctx = useMemo(() => ({ el, beside, row, enter }), [el, beside, row, enter]);
  return { ctx, stageRef, setEl, open, expanded, beside, row, close, dock: layout.dock || 390, picture: layout.picture, keys };
}

/**
 * Wrap everything that opens panels, so that they know where to dock.
 * `episode`: an episode plays here, so panels from outside the player dock too.
 * @param {{ split: any, episode?: boolean, children: import('react').ReactNode }} props
 */
export function SplitProvider({ split, episode = false, children }) {
  const { ctx } = split;
  useEffect(() => {
    if (!episode) return undefined;
    setPlayingSplit(ctx);
    return () => setPlayingSplit(null, ctx);
  }, [episode, ctx]);
  return <SplitContext.Provider value={split.ctx}>{children}</SplitContext.Provider>;
}

/** @param {{ split: any, className?: string, pictureClass?: string, children: import('react').ReactNode }} props */
export default function Split({ split, className = '', pictureClass = '', children }) {
  const { open, row, dock, picture, keys } = split;
  const column = open && !row;
  return (
    <div ref={split.stageRef} dir="ltr" data-split={open ? (row ? 'row' : 'column') : undefined}
      className={`flex min-h-0 flex-1 overflow-hidden bg-black ${column ? 'flex-col' : ''} ${className}`}
      style={keys.top || keys.bottom ? { paddingTop: keys.top, paddingBottom: keys.bottom } : undefined}>
      <div className={`relative min-h-0 min-w-0 ${column ? 'flex-none' : 'flex-1'} ${pictureClass}`}
        style={column ? { height: `calc(${picture}px + env(safe-area-inset-top))` } : undefined}>
        {children}
      </div>
      <div ref={split.setEl} className={`relative overflow-hidden bg-[#121214] ${column ? 'min-h-0 flex-1' : 'h-full flex-none transition-[width] duration-300 ease-out motion-reduce:transition-none'}`}
        style={column ? undefined : /** @type {any} */ ({ width: open ? dock : 0, '--dock': `${dock}px` })} />
    </div>
  );
}
