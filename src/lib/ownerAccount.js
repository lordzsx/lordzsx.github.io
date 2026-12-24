/**
 * Tells whether the signed-in account is the owner's. Only the default chapter
 * language depends on it; it has no effect on which works are shown.
 */
const OWNER_EMAIL = 'kh.m.ezzi2023@gmail.com';

let currentEmail = null;

export function setCurrentUserEmail(email) {
  currentEmail = email || null;
  storedCache = undefined;
}

// While auth is still resolving, fall back to the email kept with the stored
// Supabase session. Cached, because scanning localStorage is slow.
let storedCache;
let storedAt = 0;
const STORED_TTL = 10000;

function storedEmail() {
  if (storedCache !== undefined && Date.now() - storedAt < STORED_TTL) return storedCache;
  let email = null;
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (!k || !/^sb-.*-auth-token$/.test(k)) continue;
      const v = JSON.parse(localStorage.getItem(k) || 'null');
      email = v?.user?.email || v?.currentSession?.user?.email;
      if (email) break;
    }
  } catch { /* ignore */ }
  storedCache = email;
  storedAt = Date.now();
  return email;
}

export function isOwnerAccount() {
  return String(currentEmail || storedEmail() || '').trim().toLowerCase() === OWNER_EMAIL;
}
