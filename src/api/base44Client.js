// Supabase adapter that keeps the same API the app used with the Base44 SDK
// (base44.auth.*, base44.entities.*, base44.integrations.*, base44.functions.*),
// so every page keeps working unchanged after leaving Base44.
import { createClient } from '@supabase/supabase-js';
import { readAllRows } from '@/lib/pagedRows';

export const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL;
export const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY;

// Keep the auth session even when localStorage is unavailable/full (private
// mode, quota reached after a large library). sessionStorage still survives a
// reload, which is enough to stop the login → reload → login loop.
const authStorage = {
  getItem(key) {
    try {
      const fallback = sessionStorage.getItem(key);
      if (fallback !== null) return fallback;
    } catch { /* storage blocked */ }
    try { return localStorage.getItem(key); } catch { return null; }
  },
  setItem(key, value) {
    try {
      localStorage.setItem(key, value);
      try { sessionStorage.removeItem(key); } catch { /* ignore */ }
    } catch (error) {
      try { sessionStorage.setItem(key, value); }
      catch { throw error; } // both stores blocked: let login report it instead of looping
    }
  },
  removeItem(key) {
    try { localStorage.removeItem(key); } catch { /* ignore */ }
    try { sessionStorage.removeItem(key); } catch { /* ignore */ }
  },
};

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, storage: authStorage },
});

// ── field mapping ────────────────────────────────────────────────────────────
const toSnake = (k) => k.replace(/([A-Z])/g, '_$1').toLowerCase();
const toCamel = (k) => k.replace(/_([a-z])/g, (_, c) => c.toUpperCase());

const SPECIAL = { WatchHistory: { currentTime: 'current_time_seconds' } };

const TABLES = {
  UserLibrary: {
    table: 'user_library',
    columns: ['id', 'user_id', 'section', 'mal_id', 'title', 'image_url', 'status', 'previous_status', 'score', 'genre', 'type', 'episodes', 'chapters', 'volumes', 'notes', 'anilist_id', 'progress', 'release_status', 'format', 'country', 'title_english', 'title_japanese', 'synonyms', 'airing_status', 'release_date', 'franchise_id', 'created_date', 'updated_date'],
  },
  UserFavorite: { table: 'user_favorites', columns: ['id', 'user_id', 'original_id', 'title', 'image_url', 'score', 'type', 'anilist_id', 'created_date', 'updated_date'] },
  WatchHistory: { table: 'watch_history', columns: ['id', 'user_id', 'mal_id', 'anime_title', 'episode_number', 'current_time_seconds', 'total_episodes', 'created_date', 'updated_date'] },
  UserPreferences: { table: 'user_preferences', columns: ['id', 'user_id', 'key', 'value', 'created_date', 'updated_date'] },
  AuditLog: { table: 'audit_log', columns: ['id', 'user_id', 'actor_user_id', 'actor_email', 'actor_role', 'action', 'target_type', 'target_id', 'target_label', 'changes', 'previous_state', 'new_state', 'result', 'source', 'severity', 'related_id', 'created_date', 'updated_date'] },
  PermissionRequest: { table: 'permission_requests', columns: ['id', 'user_id', 'requester_email', 'requested_permission', 'requested_role', 'reason', 'status', 'reviewed_by_user_id', 'reviewed_by_email', 'reviewed_at', 'review_note', 'created_date', 'updated_date'] },
  User: { table: 'profiles', columns: ['id', 'email', 'full_name', 'profile_image', 'role', 'admin_role', 'secondary_categories', 'permissions', 'suspended', 'created_date', 'updated_date'] },
};

// Rows that belong to one person. An admin's session may read (and change)
// everybody's rows, so these are always asked for by owner: without that, an
// admin sees other people's works in their own library and saves over their
// settings.
const PERSONAL = new Set(['UserLibrary', 'UserFavorite', 'WatchHistory', 'UserPreferences']);

function toRow(entity, data) {
  const { columns } = TABLES[entity];
  const special = SPECIAL[entity] || {};
  const row = {};
  for (const [k, v] of Object.entries(data || {})) {
    if (v === undefined) continue;
    const col = special[k] || (columns.includes(k) ? k : toSnake(k));
    if (!columns.includes(col) || col === 'id' || col === 'user_id' || col === 'created_date') continue;
    // text columns in the old schema: keep objects readable
    row[col] = v !== null && typeof v === 'object' && !Array.isArray(v) ? JSON.stringify(v) : v;
  }
  return row;
}

function fromRow(entity, row) {
  if (!row) return row;
  const special = Object.fromEntries(Object.entries(SPECIAL[entity] || {}).map(([a, b]) => [b, a]));
  const out = { ...row };
  for (const [k, v] of Object.entries(row)) {
    const camel = special[k] || toCamel(k);
    if (camel !== k && out[camel] === undefined) out[camel] = v;
  }
  return out;
}

function applySort(q, sort) {
  if (!sort) return q.order('created_date', { ascending: false });
  const desc = sort.startsWith('-');
  const field = toSnake(sort.replace(/^[-+]/, ''));
  return q.order(field, { ascending: !desc });
}

async function currentUserId() {
  const { data } = await supabase.auth.getSession();
  return data.session?.user?.id || null;
}

function entityApi(entity) {
  const { table } = TABLES[entity];
  const personal = PERSONAL.has(entity);
  const fail = (error) => { const e = new Error(error.message); e.status = error.code === 'PGRST301' ? 401 : 400; throw e; };
  return {
    async list(sort, limit) {
      return this.filter({}, sort, limit);
    },
    async filter(query = {}, sort, limit) {
      const owner = personal ? await currentUserId() : null;
      if (personal && !owner) fail({ message: 'not signed in', code: 'PGRST301' });
      const row = toRow(entity, query);
      const build = () => {
        let q = supabase.from(table).select('*');
        if (owner) q = q.eq('user_id', owner);
        if (query.id) q = q.eq('id', query.id);
        for (const [k, v] of Object.entries(row)) q = v === null ? q.is(k, null) : q.eq(k, v);
        return applySort(q, sort);
      };
      const read = async (q) => {
        const { data, error } = await q;
        if (error) fail(error);
        return data || [];
      };
      const rows = limit
        ? await read(build().limit(limit))
        // The id settles ties, so no row falls between two pages.
        : await readAllRows((from, to) => read(build().order('id').range(from, to)));
      return rows.map((r) => fromRow(entity, r));
    },
    async get(id) {
      const { data, error } = await supabase.from(table).select('*').eq('id', id).maybeSingle();
      if (error) fail(error);
      return fromRow(entity, data);
    },
    async create(data) {
      const row = toRow(entity, data);
      if (entity !== 'User') {
        const uid = await currentUserId();
        if (uid) row.user_id = uid;
      }
      const { data: out, error } = await supabase.from(table).insert(row).select().single();
      if (error) fail(error);
      return fromRow(entity, out);
    },
    async bulkCreate(list) {
      return Promise.all((list || []).map((d) => this.create(d)));
    },
    async update(id, data) {
      const row = { ...toRow(entity, data), updated_date: new Date().toISOString() };
      let q = supabase.from(table).update(row).eq('id', id);
      if (personal) q = q.eq('user_id', await currentUserId());
      const { data: out, error } = await q.select().maybeSingle();
      if (error) fail(error);
      return fromRow(entity, out);
    },
    async delete(id) {
      let q = supabase.from(table).delete().eq('id', id);
      if (personal) q = q.eq('user_id', await currentUserId());
      const { error } = await q;
      if (error) fail(error);
      return { id };
    },
  };
}

// ── auth ─────────────────────────────────────────────────────────────────────
function authError(message, status = 401) {
  const e = new Error(message);
  e.status = status;
  return e;
}

const ERRORS_AR = {
  'Invalid login credentials': 'البريد أو كلمة المرور غير صحيحة',
  'User already registered': 'هذا البريد مسجّل مسبقاً',
  'Email not confirmed': 'لم يتم تأكيد البريد بعد',
};
const CAPTCHA_RE = /captcha|no captcha_token/i;
const ar = (m) => (CAPTCHA_RE.test(String(m || ''))
  ? 'تحقق الأمان لم يكتمل. أكمل التحقق الظاهر ثم أعد المحاولة.'
  : (ERRORS_AR[m] || m));

const auth = {
  async me() {
    const { data } = await supabase.auth.getSession();
    const user = data.session?.user;
    if (!user) throw authError('Authentication required');
    let profile = null;
    try {
      const { data } = await supabase.from('profiles').select('*').eq('id', user.id).maybeSingle();
      profile = data;
    } catch { /* the auth session is enough even if the profile read fails */ }
    const merged = {
      id: user.id,
      email: user.email,
      full_name: profile?.full_name || user.user_metadata?.full_name || '',
      profile_image: profile?.profile_image || null,
      role: profile?.role || 'user',
      created_date: profile?.created_date || user.created_at,
      ...(profile || {}),
    };
    return fromRow('User', merged);
  },
  async isAuthenticated() {
    const { data } = await supabase.auth.getSession();
    return !!data.session;
  },
  async updateMe(patch) {
    const { data } = await supabase.auth.getSession();
    const user = data.session?.user;
    if (!user) throw authError('Authentication required');
    const row = toRow('User', patch);
    const { error } = await supabase.from('profiles').update(row).eq('id', user.id);
    if (error) throw new Error(error.message);
    if (patch.full_name) await supabase.auth.updateUser({ data: { full_name: patch.full_name } });
    return auth.me();
  },
  async loginViaEmailPassword(email, password, captchaToken = '') {
    const { data, error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
      ...(captchaToken ? { options: { captchaToken } } : {}),
    });
    if (error) throw authError(ar(error.message), 400);
    return { access_token: data.session?.access_token, user: data.user };
  },
  async register({ email, password, full_name, captchaToken = '' }) {
    // Supabase's signUp() does not switch the active session to the account
    // being created when the browser already holds a different one (another
    // account's session just stays active after a "successful" sign-up) —
    // clear the local session first so the new account is the one that ends
    // up signed in. "local" scope only drops this browser's copy; it never
    // revokes the previous account's session on its other devices.
    try { await supabase.auth.signOut({ scope: 'local' }); } catch { /* no session to clear */ }
    const { data, error } = await supabase.auth.signUp({
      email: email.trim(), password,
      options: {
        data: { full_name: full_name || '' },
        emailRedirectTo: `${window.location.origin}/`,
        ...(captchaToken ? { captchaToken } : {}),
      },
    });
    if (error) throw authError(ar(error.message), 400);
    return { access_token: data.session?.access_token || null, needs_verification: !data.session };
  },
  async verifyOtp({ email, otpCode }) {
    const { data, error } = await supabase.auth.verifyOtp({ email, token: otpCode, type: 'signup' });
    if (error) throw authError(ar(error.message), 400);
    return { access_token: data.session?.access_token };
  },
  async resendOtp(email) {
    const { error } = await supabase.auth.resend({ type: 'signup', email });
    if (error) throw new Error(error.message);
  },
  async resetPasswordRequest(email, captchaToken = '') {
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${window.location.origin}/reset-password`,
      ...(captchaToken ? { captchaToken } : {}),
    });
    if (error) throw new Error(error.message);
  },
  async resetPassword({ newPassword }) {
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    if (error) throw new Error(error.message);
  },
  async changePassword(newPassword) {
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    if (error) throw new Error(error.message);
  },
  async loginWithProvider(provider, redirect = '/') {
    const { error } = await supabase.auth.signInWithOAuth({ provider, options: {
      redirectTo: `${window.location.origin}${redirect}`,
      // Without this Google silently signs the same account in again, so a second one can never be added.
      ...(provider === 'google' ? { queryParams: { prompt: 'select_account' } } : {}),
    } });
    if (error) throw new Error(error.message);
  },
  setToken() { /* sessions are managed by Supabase */ },
  async logout(redirectUrl) {
    const { data } = await supabase.auth.getSession();
    const id = data.session?.user?.id;
    // While still signed in: chat notifications must not reach the next person here.
    if (id) await Promise.race([import('../lib/chat/push').then((m) => m.pausePush(id)).catch(() => {}), new Promise((resolve) => { setTimeout(resolve, 2500); })]);
    clearLocalUserData(id);
    await supabase.auth.signOut({ scope: 'local' });
    if (redirectUrl !== undefined) window.location.href = '/login';
  },
  redirectToLogin(nextUrl) {
    const from = nextUrl ? `?from_url=${encodeURIComponent(nextUrl)}` : '';
    if (!window.location.pathname.startsWith('/login')) window.location.href = `/login${from}`;
  },
};

// Shows a provider's button only once that provider is switched on in
// Supabase (Authentication → Sign In / Providers), each with its own Client
// ID/Secret from that provider's own developer console.
let _providers;
function providerSettings() {
  if (_providers === undefined) {
    _providers = fetch(`${SUPABASE_URL}/auth/v1/settings`, { headers: { apikey: SUPABASE_ANON_KEY } })
      .then((r) => r.json()).then((j) => j?.external || {}).catch(() => ({}));
  }
  return _providers;
}
export async function isAuthProviderEnabled(provider) {
  return !!(await providerSettings())[provider];
}
export async function isGoogleLoginEnabled() {
  return isAuthProviderEnabled('google');
}

// ── integrations / functions ────────────────────────────────────────────────
const integrations = {
  Core: {
    // No AI provider is connected yet: callers already fall back to English.
    async InvokeLLM() { throw new Error('AI translation is not configured'); },
    async UploadPublicFile({ file }) {
      const uid = await currentUserId();
      if (!uid) throw authError('Authentication required');
      const ext = (file.name?.split('.').pop() || 'jpg').toLowerCase();
      const path = `${uid}/upload-${Date.now()}.${ext}`;
      const { error } = await supabase.storage.from('public-files').upload(path, file, { upsert: true, contentType: file.type });
      if (error) throw new Error(error.message);
      return { file_url: supabase.storage.from('public-files').getPublicUrl(path).data.publicUrl };
    },
  },
};

const functions = {
  async invoke(name) {
    if (name === 'delete-account') {
      const { data } = await supabase.auth.getSession();
      const token = data.session?.access_token;
      if (!token) throw authError('Authentication required');
      const res = await fetch(`${SUPABASE_URL}/functions/v1/delete-account`, {
        method: 'POST',
        headers: { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: '{}',
      });
      const out = await res.json().catch(() => ({}));
      if (!res.ok || !out.ok) throw new Error(out.error || 'تعذّر حذف الحساب');
      clearLocalUserData(data.session.user.id);
      await supabase.auth.signOut().catch(() => {});
      return { data: out };
    }
    throw new Error(`Function ${name} is not available`);
  },
};

// Remove everything this app cached on the device for a user (library,
// notes, favorites, Nova chat) — used on logout and account deletion.
export function clearLocalUserData(uid) {
  try {
    Object.keys(localStorage).forEach((k) => {
      if (k === 'myzord_data' || k === 'base44_access_token' || k === 'token' ||
          (uid && k.includes(uid)) || k.startsWith('zord_nova_')) localStorage.removeItem(k);
    });
    sessionStorage.clear();
  } catch { /* ignore */ }
}

export const base44 = {
  auth,
  entities: new Proxy({}, { get: (_, name) => (TABLES[name] ? entityApi(name) : undefined) }),
  integrations,
  functions,
};
