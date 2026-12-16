import { initializeApp } from 'firebase/app';
import { getMessaging, getToken, onMessage, isSupported } from 'firebase/messaging';

const firebaseConfig = {
  projectId: 'my-zord',
  storageBucket: 'my-zord.firebasestorage.app',
  messagingSenderId: '249427456235',
  appId: '1:249427456235:android:4fc12aabd6e147de320eae',
  apiKey: 'AIzaSyCs7EfOD3Xrsd5VoNzscBuKmrHdzjN0nLA',
};

const app = initializeApp(firebaseConfig);

// Messaging is only available in browsers that support the FCM Web SDK.
// Fall back to a no-op when unsupported (e.g. Safari, in-app preview).
let messaging = null;
const ready = isSupported()
  .then((ok) => {
    if (ok) messaging = getMessaging(app);
  })
  .catch(() => {});

// Synchronously export a getter so callers never hit an uninitialized module.
export function isMessagingSupported() {
  return messaging != null;
}

// ─── FCM Token ────────────────────────────────────────────────────────────────
export async function getFCMToken() {
  if (!messaging) return null;
  try {
    const token = await getToken(messaging, {
      vapidKey: '', // Add VAPID key if using web push
    });
    if (token) {
      localStorage.setItem('zord_fcm_token', token);
      return token;
    }
  } catch (e) {
    // FCM not available (native app handles it via Android SDK)
    console.warn('FCM web token unavailable — Android SDK handles push');
  }
  return null;
}

// ─── Foreground message handler ───────────────────────────────────────────────
export function onForegroundMessage(callback) {
  if (!messaging) return () => {};
  return onMessage(messaging, callback);
}

/** Like onForegroundMessage, but waits until messaging support has been detected. */
export async function subscribeForeground(callback) {
  await ready;
  return onForegroundMessage(callback);
}
