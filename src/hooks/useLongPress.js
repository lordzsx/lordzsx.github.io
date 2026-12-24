import { useRef, useCallback } from 'react';

/**
 * useLongPress — unified long-press detection for cards. After `delay` ms it
 * calls onLongPress (the quick-actions sheet) and tells SelectionGestures that
 * the card is held, so dragging on without lifting starts a selection.
 */
export function useLongPress(onLongPress, delay = 450) {
  const timer = useRef(null);
  const fired = useRef(false);

  const clear = useCallback(() => {
    if (timer.current) { clearTimeout(timer.current); timer.current = null; }
  }, []);

  const start = useCallback((event) => {
    // A right/middle click is a context-menu gesture, never a long press.
    // Ignoring it here is what keeps the desktop right-click menu and the
    // touch long-press menu from opening on top of each other.
    if (event && typeof event.button === 'number' && event.button !== 0) return;
    fired.current = false;
    clear();
    timer.current = setTimeout(() => {
      fired.current = true;
      onLongPress();
      window.dispatchEvent(new Event('zord-card-held'));
    }, delay);
  }, [onLongPress, delay, clear]);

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
