import { useRef, useCallback } from 'react';

/**
 * useLongPress — unified long-press detection for cards.
 * Stage 1 (delay ms): onLongPress (opens the quick-actions popup).
 * Stage 2 (holdDelay ms later, finger still down): onHold (closes the popup and starts multi-select).
 */
export function useLongPress(onLongPress, delay = 450, onHold = null, holdDelay = 1000) {
  const timer = useRef(null);
  const holdTimer = useRef(null);
  const fired = useRef(false);

  const clear = useCallback(() => {
    if (timer.current) { clearTimeout(timer.current); timer.current = null; }
  }, []);
  const clearHold = useCallback(() => {
    if (holdTimer.current) { clearTimeout(holdTimer.current); holdTimer.current = null; }
    window.removeEventListener('pointerup', clearHold);
    window.removeEventListener('pointercancel', clearHold);
  }, []);

  const start = useCallback(() => {
    fired.current = false;
    clear(); clearHold();
    timer.current = setTimeout(() => {
      fired.current = true;
      onLongPress();
      if (onHold) {
        // the popup may cover the card, so the lift is tracked on the window
        window.addEventListener('pointerup', clearHold);
        window.addEventListener('pointercancel', clearHold);
        holdTimer.current = setTimeout(() => { clearHold(); onHold(); }, holdDelay);
      }
    }, delay);
  }, [onLongPress, onHold, delay, holdDelay, clear, clearHold]);

  const wrapClick = useCallback((onClick) => (e) => {
    clear();
    if (fired.current) { fired.current = false; return; } // long-press consumed the gesture
    onClick?.(e);
  }, [clear]);

  return {
    onPointerDown: start,
    onPointerUp: clear,
    onPointerLeave: clear,
    onPointerCancel: () => { clear(); clearHold(); },
    wrapClick,
  };
}
