import { useEffect } from 'react';

const PREFIX = 'zord_scroll_';

/**
 * Long enough for a hard reload (update check / offline return) to fetch and
 * render the first screenful. The loop stops as soon as the document is tall
 * enough and the saved offset is reached.
 */
const RESTORE_MS = 10000;
const RESTORE_STEP_MS = 120;

/**
 * useScrollRestoration — remembers the scroll position of a page across SPA
 * navigations, refreshes, and leaving/re-entering the site, and puts it back
 * when the reader returns.
 *
 * Why the retry loop: pages render in stages (skeletons → cards → images), so a
 * single `scrollTo` right after mount lands on a document that is still too
 * short and gets clamped to the top. We therefore re-apply the saved offset for
 * about a second, or until the reader scrolls themselves — whichever is first.
 *
 * localStorage (not sessionStorage) is deliberate: closing the tab, refreshing,
 * or navigating to another site and coming back must keep the position, which
 * sessionStorage cannot do. The browser's own automatic restoration is turned
 * off so it cannot race this hook. Restoring runs for several seconds because
 * a hard reload mounts cards and images in stages.
 *
 * @param {string} key stable page key, e.g. `library` or `discover:anime`
 */
export function useScrollRestoration(key) {
  useEffect(() => {
    // Include the exact route: a saved position from one query/tab must not
    // be applied to a different result page with the same component key.
    let routeKey = '';
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      // Build/version and episode query params must not split one page's
      // saved position into several keys.
      url.searchParams.delete('v');
      url.searchParams.delete('ep');
      url.searchParams.delete('chapter');
      routeKey = `${url.pathname}${url.search}`;
    }
    const storageKey = `${PREFIX}${key}:${routeKey}`;
    // Restore on reloads and on a fresh visit too: the reader explicitly wants
    // to come back to the same page and place, not to the top.
    let saved = 0;
    try {
      saved = parseInt(localStorage.getItem(storageKey) || '0', 10) || 0;
    } catch {
      saved = 0;
    }

    const previousMode = window.history?.scrollRestoration;
    if (window.history) window.history.scrollRestoration = 'manual';

    let restoring = saved > 0;
    let timer = null;
    let apply = null;
    const stopRestoring = () => {
      restoring = false;
      if (timer) {
        clearTimeout(timer);
        timer = null;
      }
    };
    // Only a real scroll gesture may cancel restoration. A tap on the splash,
    // a link, or the browser chrome must not throw the reader back to the top.
    const onGesture = () => stopRestoring();

    if (restoring) {
      const deadline = Date.now() + RESTORE_MS;
      apply = () => {
        if (!restoring) return;
        const maxY = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
        // While cards/images are still mounting the document can be shorter
        // than the saved offset. Re-apply as it grows instead of clamping to 0
        // and ending the restore.
        const target = Math.min(saved, maxY);
        if (Math.abs(window.scrollY - target) > 1) window.scrollTo(0, target);
        if (Date.now() < deadline) timer = setTimeout(apply, RESTORE_STEP_MS);
        else stopRestoring();
      };
      apply();
      window.addEventListener('load', apply);
      window.addEventListener('wheel', onGesture, { passive: true });
      window.addEventListener('touchmove', onGesture, { passive: true });
      window.addEventListener('keydown', onGesture);
    }

    // localStorage is synchronous; writing it on every scroll frame makes
    // long grids drop frames on mobile. A short trailing throttle still saves
    // the position on pagehide/unload, and keeps scrolling at 60fps.
    let saveTimer = null;
    const persist = () => {
      saveTimer = null;
      if (restoring) return;
      try { localStorage.setItem(storageKey, String(Math.round(window.scrollY))); } catch { /* storage full or blocked — position memory is optional */ }
    };
    const onScroll = () => {
      if (restoring || saveTimer) return;
      saveTimer = setTimeout(persist, 150);
    };
    const saveNow = () => {
      if (saveTimer) { clearTimeout(saveTimer); saveTimer = null; }
      if (restoring) return;
      try { localStorage.setItem(storageKey, String(Math.round(window.scrollY))); } catch { /* ignore */ }
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    // Mobile browsers do not always fire one last scroll event before a tab
    // is backgrounded/closed; pagehide is the reliable final save.
    window.addEventListener('pagehide', saveNow);
    window.addEventListener('beforeunload', saveNow);
    document.addEventListener('visibilitychange', saveNow);

    return () => {
      saveNow();
      if (saveTimer) clearTimeout(saveTimer);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('wheel', onGesture);
      window.removeEventListener('touchmove', onGesture);
      window.removeEventListener('keydown', onGesture);
      if (apply) window.removeEventListener('load', apply);
      window.removeEventListener('pagehide', saveNow);
      window.removeEventListener('beforeunload', saveNow);
      document.removeEventListener('visibilitychange', saveNow);
      if (window.history && previousMode) window.history.scrollRestoration = previousMode;
      if (timer) clearTimeout(timer);
    };
  }, [key]);
}
