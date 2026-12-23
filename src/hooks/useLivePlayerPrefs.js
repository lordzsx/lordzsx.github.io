import { useEffect, useRef } from 'react';
import { PREFS_EVENT } from '@/lib/prefs';

/**
 * Apply preference changes written anywhere in the app to an already-open
 * player. Handlers are looked up by preference key, so Settings and the player
 * settings panel stay in sync without remounting the player.
 */
export function useLivePlayerPrefs(handlers) {
  const ref = useRef(handlers);
  ref.current = handlers;

  useEffect(() => {
    const onPref = (event) => {
      const key = event?.detail?.key;
      if (!key) return;
      const handler = ref.current?.[key];
      if (handler) handler(event.detail.value);
    };
    window.addEventListener(PREFS_EVENT, onPref);
    return () => window.removeEventListener(PREFS_EVENT, onPref);
  }, []);
}
