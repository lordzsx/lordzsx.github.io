import { useEffect } from 'react';

const PREFIX = 'zord_scroll_';

/**
 * useScrollRestoration — remembers the window scroll position for a page key
 * across SPA navigations (via sessionStorage) and restores it on return.
 * The keys are cleared on a full app reload (App.jsx clears them on mount),
 * so a reload starts fresh while in-app back-and-forth preserves position.
 */
export function useScrollRestoration(key) {
  useEffect(() => {
    const saved = sessionStorage.getItem(PREFIX + key);
    if (saved) {
      requestAnimationFrame(() => window.scrollTo(0, parseInt(saved, 10) || 0));
    }
    let ticking = false;
    const onScroll = () => {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(() => {
        try { sessionStorage.setItem(PREFIX + key, String(window.scrollY)); } catch {}
        ticking = false;
      });
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [key]);
}