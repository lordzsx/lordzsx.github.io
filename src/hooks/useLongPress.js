import { useRef, useCallback } from 'react';

/**
 * useLongPress — unified long-press detection for cards.
 *
 * Returns pointer handlers + a `wrapClick` that suppresses the click
 * (navigation) when a long-press already fired.
 *
 * Usage:
 *   const lp = useLongPress(() => openQuickActions(item, section));
 *   <div onClick={lp.wrapClick(onTap)} onPointerDown={lp.onPointerDown}
 *        onPointerUp={lp.onPointerUp} onPointerLeave={lp.onPointerLeave} />
 */
export function useLongPress(onLongPress, delay = 450) {
  const timer = useRef(null);
  const fired = useRef(false);

  const start = useCallback(() => {
    fired.current = false;
    timer.current = setTimeout(() => { fired.current = true; onLongPress(); }, delay);
  }, [onLongPress, delay]);

  const clear = useCallback(() => {
    if (timer.current) { clearTimeout(timer.current); timer.current = null; }
  }, []);

  const wrapClick = useCallback((onClick) => (e) => {
    clear();
    if (fired.current) { fired.current = false; return; } // long-press consumed the gesture
    onClick?.(e);
  }, [clear]);

  return {
    onPointerDown: start,
    onPointerUp: clear,
    onPointerLeave: clear,
    onPointerCancel: clear,
    wrapClick,
  };
}