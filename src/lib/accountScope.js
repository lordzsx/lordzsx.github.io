/**
 * accountScope.js — namespaces a localStorage key to whichever account is
 * signed in on this device right now.
 *
 * The app lets several accounts stay saved on one device and switch between
 * them instantly (MultiAccountSwitcher / AccountSheet, see accountsStore.js).
 * A handful of personal caches (read/watched marks, the local library
 * fallback, notification prefs, …) used one flat localStorage key shared by
 * every account on the device, so switching accounts could show one
 * account's data under another. scoped() fixes that by suffixing the key
 * with the current account's id — each account then reads and writes its
 * own slot, and switching back to an earlier account finds its data intact.
 *
 * Catalogue/official data (works, releases, content classification, app
 * appearance, UI language, …) is deliberately NOT run through this helper:
 * that data is the same for everyone, or is a device setting, by design.
 */
import { getCurrentUserId } from './userStore';

// Before userStore has been initialized (first paint, or a module that loads
// before AuthContext's auth check resolves) fall back to the id embedded in
// the active Supabase session token, so scoping is correct from the start.
function tokenUserId() {
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (!k || !/^sb-.*-auth-token$/.test(k)) continue;
      const v = JSON.parse(localStorage.getItem(k) || 'null');
      const id = v?.user?.id || v?.currentSession?.user?.id;
      if (id) return id;
    }
  } catch { /* ignore */ }
  return null;
}

export function currentAccountId() {
  return getCurrentUserId() || tokenUserId() || null;
}

/** Namespaces `key` to the signed-in account. Guests keep the plain key. */
export function scoped(key) {
  const id = currentAccountId();
  return id ? `${key}::acct_${id}` : key;
}
