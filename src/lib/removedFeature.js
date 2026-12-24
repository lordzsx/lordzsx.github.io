/**
 * Clears what version 2.35.0 left on this device: the text-book store, its
 * saved places, and a last page or filter that no longer exists.
 * Runs before the first route is restored.
 */
const GONE = /^\/novel(?:\/|\?|$)|[?&](?:type=novel|format=(?:light)?novel)\b/;

export function clearRemovedFeature() {
  for (const store of [localStorage, sessionStorage]) {
    for (const key of Object.keys(store)) {
      if (key.startsWith('zord_novel')) store.removeItem(key);
    }
  }
  if (GONE.test(localStorage.getItem('zord_last_route') || '')) localStorage.removeItem('zord_last_route');
  globalThis.indexedDB?.deleteDatabase('zord_novels');
}
