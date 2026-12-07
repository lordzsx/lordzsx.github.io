import { useEffect } from 'react';

const PREFIX = 'zord_scroll_';

/** How long we keep re-applying the saved position while the page mounts. */
const RESTORE_MS = 1100;
const RESTORE_STEP_MS = 120;

/**
 * useScrollRestoration — remembers the scroll position of a page across SPA
 * navigations and puts it back when the reader returns.
 *
 * Why the retry loop: pages render in stages (skeletons → cards → images), so a
 * single `scrollTo` right after mount lands on a document that is still too
 * short and gets clamped to the top. We therefore re-apply the saved offset for
 * about a second, or until the reader scrolls themselves — whichever is first.
 *
 * The stored keys are cleared on a full app reload (App.jsx), so a refresh or
 * an app restart starts at the top while in-app back-and-forth keeps position.
 *
 * @param {string} key stable page key, e.g. `library` or `discover:anime`
 */
export function useScrollRestoration(key) {
  useEffect(() => {
    const storageKey = PREFIX + key;
    let saved = 0;
    try {
      saved = parseInt(sessionStorage.getItem(storageKey) || '0', 10) || 0;
    } catch {
      saved = 0;
    }

    let restoring = saved > 0;
    let timer = null;
    const stopRestoring = () => {
      restoring = false;
      if (timer) {
        clearTimeout(timer);
        timer = null;
      }
    };
    // A real gesture always wins over a pending restore.
    const onGesture = () => stopRestoring();

    if (restoring) {
      const deadline = Date.now() + RESTORE_MS;
      const apply = () => {
        if (!restoring) return;
        if (Math.abs(window.scrollY - saved) > 1) window.scrollTo(0, saved);
        if (Date.now() < deadline) timer = setTimeout(apply, RESTORE_STEP_MS);
        else stopRestoring();
      };
      apply();
      window.addEventListener('wheel', onGesture, { passive: true });
      window.addEventListener('touchstart', onGesture, { passive: true });
      window.addEventListener('keydown', onGesture);
    }

    let ticking = false;
    const onScroll = () => {
      if (restoring || ticking) return;
      ticking = true;
      requestAnimationFrame(() => {
        try {
          sessionStorage.setItem(storageKey, String(Math.round(window.scrollY)));
        } catch { /* storage full or blocked — position memory is optional */ }
        ticking = false;
      });
    };
    window.addEventListener('scroll', onScroll, { passive: true });

    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('wheel', onGesture);
      window.removeEventListener('touchstart', onGesture);
      window.removeEventListener('keydown', onGesture);
      if (timer) clearTimeout(timer);
    };
  }, [key]);
}
