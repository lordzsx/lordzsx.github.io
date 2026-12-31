import { useSyncExternalStore } from 'react';

// One clock for every countdown on the page. It stops when nobody is counting
// and stays quiet while the app is in the background.
const listeners = new Set();
let timer = null;
const tick = () => { if (document.visibilityState === 'visible') listeners.forEach((fn) => fn()); };

function subscribe(fn) {
  listeners.add(fn);
  if (!timer) {
    timer = setInterval(tick, 1000);
    document.addEventListener('visibilitychange', tick);
  }
  return () => {
    listeners.delete(fn);
    if (!listeners.size) {
      clearInterval(timer);
      timer = null;
      document.removeEventListener('visibilitychange', tick);
    }
  };
}

/** Re-renders only when the text changes, so a card days away costs nothing. */
export function useCountdownText(read) {
  return useSyncExternalStore(subscribe, read);
}
