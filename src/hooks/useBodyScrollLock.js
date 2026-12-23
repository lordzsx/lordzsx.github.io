import { useEffect } from 'react';

let lockCount = 0;
let saved = null;

/**
 * Locks the document while any overlay is open. The counter keeps nested
 * sheets (for example a series sheet plus a confirmation dialog) safe.
 */
export function useBodyScrollLock(active) {
  useEffect(() => {
    if (!active) return undefined;
    if (lockCount === 0) {
      const html = document.documentElement;
      const body = document.body;
      saved = {
        htmlOverflow: html.style.overflow,
        bodyOverflow: body.style.overflow,
        bodyPaddingRight: body.style.paddingRight,
        bodyOverscroll: body.style.overscrollBehavior,
      };
      const scrollbar = window.innerWidth - html.clientWidth;
      html.style.overflow = 'hidden';
      body.style.overflow = 'hidden';
      body.style.overscrollBehavior = 'contain';
      if (scrollbar > 0) body.style.paddingRight = `${scrollbar}px`;
    }
    lockCount += 1;
    return () => {
      lockCount = Math.max(0, lockCount - 1);
      if (lockCount === 0 && saved) {
        document.documentElement.style.overflow = saved.htmlOverflow;
        document.body.style.overflow = saved.bodyOverflow;
        document.body.style.paddingRight = saved.bodyPaddingRight;
        document.body.style.overscrollBehavior = saved.bodyOverscroll;
        saved = null;
      }
    };
  }, [active]);
}
