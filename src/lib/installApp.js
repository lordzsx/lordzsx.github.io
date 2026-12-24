// My Zord opens as a website or as an app. The browser offers its own install
// window once, early, so the offer is kept here until someone asks for it.

export const APK_URL = '/my-zord.apk';
export const SITE_URL = 'https://lordzsx.github.io';

let offer = null;
let installed = false;
const listeners = new Set();
const tell = () => listeners.forEach((fn) => fn());

/** android, ios or computer, for picking which steps to show first. */
export function platformOf(agent = '', touchPoints = 0) {
  if (/android/i.test(agent)) return 'android';
  // An iPad says it is a Mac; only its touch screen gives it away.
  if (/iphone|ipad|ipod/i.test(agent) || (/macintosh/i.test(agent) && touchPoints > 1)) return 'ios';
  return 'computer';
}

export function watchInstall() {
  installed = window.navigator.standalone === true
    || document.referrer.startsWith('android-app://')
    || ['standalone', 'fullscreen', 'minimal-ui'].some((mode) => window.matchMedia(`(display-mode: ${mode})`).matches);
  window.addEventListener('beforeinstallprompt', (event) => { event.preventDefault(); offer = event; tell(); });
  window.addEventListener('appinstalled', () => { offer = null; tell(); });
}

export const subscribeInstall = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };
export const canInstall = () => !!offer;
export const isInstalled = () => installed;

/** Shows the browser's own install window. True when the person accepted. */
export async function installNow() {
  const event = offer;
  if (!event) return false;
  offer = null; // The browser lets each offer be used once.
  try {
    await event.prompt();
    return (await event.userChoice)?.outcome === 'accepted';
  } catch { return false; } finally { tell(); }
}
