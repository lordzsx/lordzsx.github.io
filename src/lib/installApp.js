// My Zord opens as a website or as an app. The browser offers its own install
// window once, early, so the offer is kept here until someone asks for it.

export const APK_URL = '/my-zord.apk';
/** My Zord's own APK, served from this site. */
export const SELF_APK_SIZE = 1063201;
export const SITE_URL = 'https://lordzsx.github.io';

let offer = null;
let installed = false;
let android = false;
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
  // The Android app names itself only on the page it opens first, so this visit remembers it.
  try {
    if (document.referrer.startsWith('android-app://io.github.lordzsx.myzord')) sessionStorage.setItem('zord_android_app', '1');
    android = sessionStorage.getItem('zord_android_app') === '1';
  } catch { android = document.referrer.startsWith('android-app://io.github.lordzsx.myzord'); }
  window.addEventListener('beforeinstallprompt', (event) => { event.preventDefault(); offer = event; tell(); });
  window.addEventListener('appinstalled', () => { offer = null; tell(); });
}

export const subscribeInstall = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };
export const canInstall = () => !!offer;
export const isInstalled = () => installed;
/** Inside My Zord's own Android app, not a browser. */
export const inAndroidApp = () => android;
/** The app's own page for calls over the whole screen. An app older than 1.3.0 has none: its download opens instead. */
export const CALL_SETUP_URL = `intent://calls#Intent;scheme=myzord;package=io.github.lordzsx.myzord;S.browser_fallback_url=${encodeURIComponent(`${SITE_URL}/chat?get-app`)};end`;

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

/** A short, localised file size: 1.3 MB, or 1.3 م.ب in Arabic. */
export function sizeLabel(bytes, en) {
  const mb = bytes / 1048576;
  if (mb >= 1) return `${mb.toFixed(1)} ${en ? 'MB' : 'م.ب'}`;
  return `${Math.round(bytes / 1024)} ${en ? 'KB' : 'ك.ب'}`;
}
