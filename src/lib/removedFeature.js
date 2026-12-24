/**
 * Clears what removed features left on this device: the 2.35.0 text-book store,
 * its saved places, a last page or filter that no longer exists, and the old
 * content switch.
 * Runs before the first route is restored.
 */
const GONE = /^\/novel(?:\/|\?|$)|[?&](?:type=novel|format=(?:light)?novel)\b/;

export function clearRemovedFeature() {
  sessionStorage.removeItem('zord_adult_unlocked');
  for (const store of [localStorage, sessionStorage]) {
    for (const key of Object.keys(store)) {
      if (key.startsWith('zord_novel')) store.removeItem(key);
    }
  }
  if (GONE.test(localStorage.getItem('zord_last_route') || '')) localStorage.removeItem('zord_last_route');
  globalThis.indexedDB?.deleteDatabase('zord_novels');
}
