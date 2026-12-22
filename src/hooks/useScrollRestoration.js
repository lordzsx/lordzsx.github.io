import { useEffect } from 'react';

const PREFIX = 'zord_scroll_';

/**
 * Long enough for a hard reload (update check / offline return) to fetch and
 * render the first screenful. The loop stops as soon as the document is tall
 * enough and the saved offset is reached.
 */
const RESTORE_MS = 10000;
const RESTORE_STEP_MS = 120;

// A cold launch should land on the configured start page at the top. Only a
// page reached later in the same open session gets its old scroll position
// back. The short window also covers the redirect from "/" to the start page.
const NAV_ENTRY = typeof performance !== 'undefined' ? performance.getEntriesByType?.('navigation')?.[0] : null;
const COLD_BOOT_UNTIL = (!NAV_ENTRY || NAV_ENTRY.type === 'navigate' || NAV_ENTRY.type === 'reload')
  ? Date.now() + 2500
  : 0;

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
 * localStorage (not sessionStorage) is deliberate: closing the tab or
 * navigating to another site and coming back must keep the position, which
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
      // The update flow reloads with ?v=<build>; it must still resolve the
      // position saved under the normal URL.
      url.searchParams.delete('v');
      routeKey = `${url.pathname}${url.search}`;
    }
    const storageKey = `${PREFIX}${key}:${routeKey}`;
    let saved = 0;
    if (Date.now() >= COLD_BOOT_UNTIL) {
      try {
        saved = parseInt(localStorage.getItem(storageKey) || '0', 10) || 0;
      } catch {
        saved = 0;
      }
    } else {
      // Cold launch: start at the top and do not let a position from the
      // previous session come back on the next visit to this page.
      try { localStorage.setItem(storageKey, '0'); } catch { /* ignore */ }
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
    // A real gesture always wins over a pending restore.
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
      window.addEventListener('touchstart', onGesture, { passive: true });
      window.addEventListener('pointerdown', onGesture, { passive: true });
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
      window.removeEventListener('touchstart', onGesture);
      window.removeEventListener('pointerdown', onGesture);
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
