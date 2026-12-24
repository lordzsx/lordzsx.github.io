import { useSyncExternalStore } from 'react';

/** The device's own word: false only when there is certainly no network. */
export const isOnline = () => typeof navigator === 'undefined' || navigator.onLine !== false;

function subscribe(changed) {
  window.addEventListener('online', changed);
  window.addEventListener('offline', changed);
  return () => {
    window.removeEventListener('online', changed);
    window.removeEventListener('offline', changed);
  };
}

export const useOnline = () => useSyncExternalStore(subscribe, isOnline, () => true);
