/**
 * accountsStore.js — الحسابات المحفوظة على هذا الجهاز
 *
 * كل حساب سجّل الدخول على هذا الجهاز يُحفظ مع رمز الوصول الذي أصدرته المنصة،
 * لذلك التبديل بين الحسابات فوري بدون إعادة تسجيل الدخول.
 * البيانات محلية فقط (localStorage) ولا تُرسل لأي مكان.
 */

import { safeSetItem } from './safeStorage';

const KEY = 'zord_saved_accounts';
export const ACCOUNTS_KEY = KEY;

export function readAccounts() {
  try {
    const list = JSON.parse(localStorage.getItem(KEY) || '[]');
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

function writeAccounts(list) {
  safeSetItem(KEY, JSON.stringify(list), { label: 'saved-accounts' });
}

// Supabase keeps the signed-in session (access + refresh token) under this key.
const SB_KEY = `sb-${new URL(import.meta.env.VITE_SUPABASE_URL).hostname.split('.')[0]}-auth-token`;

function currentToken() {
  try { return localStorage.getItem(SB_KEY) || null; } catch { return null; }
}

/** يحفظ/يحدّث الحساب الحالي ويربطه برمز جلسته. */
export function rememberAccount(user) {
  if (!user?.email) return readAccounts();
  const list = readAccounts();
  const idx = list.findIndex(a => a.email === user.email);
  let token = idx >= 0 ? list[idx].token : null;
  try {
    const raw = currentToken();
    if (raw && JSON.parse(raw)?.user?.email === user.email) token = raw;
  } catch { /* keep the saved one */ }
  const entry = {
    email: user.email,
    name: user.full_name || user.email,
    avatar: user.profile_image || null,
    role: user.role || 'user',
    token: token || null,
    lastUsed: Date.now(),
  };
  if (idx >= 0) list[idx] = entry; else list.push(entry);
  writeAccounts(list);
  return list;
}

export function forgetAccount(email) {
  const list = readAccounts().filter(a => a.email !== email);
  writeAccounts(list);
  return list;
}

/**
 * تبديل فوري: يعيد رمز الحساب المطلوب كجلسة نشطة.
 * يعيد false إذا لم يكن للحساب رمز صالح (يحتاج تسجيل دخول مرة واحدة).
 */
export function switchToAccount(email) {
  const account = readAccounts().find(a => a.email === email);
  if (!account?.token) return false;
  try {
    // put the saved session back; Supabase refreshes it on the next load
    if (!JSON.parse(account.token)?.refresh_token) return false;
    localStorage.setItem(SB_KEY, account.token);
  } catch {
    return false;
  }
  const list = readAccounts().map(a => (a.email === email ? { ...a, lastUsed: Date.now() } : a));
  writeAccounts(list);
  return true;
}