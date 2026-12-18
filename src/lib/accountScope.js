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
 * appearance, …) is deliberately NOT run through this helper: that data is
 * the same for everyone, or is a device setting, by design. UI language is
 * the one exception — it starts as a device setting (see i18n.js's
 * detectDeviceLang()) but is also attached to the signed-in account
 * (i18n.js's hydrateLangFromAccount()/setLang()) through its own
 * UserPreferences row, independent of this per-device scoping helper.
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

/**
 * Same as scoped(), but also carries forward any data already sitting under
 * the old, unscoped `key` the first time it's read after this scoping was
 * introduced — otherwise that data would just look deleted (the new scoped
 * key starts empty) even though nothing was actually lost. Claims the legacy
 * value for whichever account reads it first and removes it, so it can't
 * also bleed into a second account later. Safe to call on every read and
 * write; after the first migration it's a plain scoped() lookup.
 */
export function scopedMigrate(key) {
  const sKey = scoped(key);
  if (sKey === key) return sKey; // no account signed in — nothing to migrate
  try {
    if (localStorage.getItem(sKey) === null) {
      const legacy = localStorage.getItem(key);
      if (legacy !== null) {
        localStorage.setItem(sKey, legacy);
        localStorage.removeItem(key);
      }
    }
  } catch { /* ignore */ }
  return sKey;
}
