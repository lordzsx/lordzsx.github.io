// The last signed-in profile, kept on this device so the app can open on the
// real screen at once instead of a loading screen while the server confirms
// the session. It is only trusted while the browser still holds a Supabase
// session for the same account; the server check always follows, and every
// request is still authorised by the server.
const KEY = 'zord_boot_user';
const SESSION_KEY = /^sb-.*-auth-token$/;

function storedSessionUserId() {
  for (const store of [globalThis.sessionStorage, globalThis.localStorage]) {
    try {
      for (let i = 0; i < store.length; i += 1) {
        const key = store.key(i);
        if (!SESSION_KEY.test(key || '')) continue;
        const session = JSON.parse(store.getItem(key) || 'null');
        if (session?.refresh_token && session?.user?.id) return session.user.id;
      }
    } catch { /* storage blocked */ }
  }
  return null;
}

export function readBootUser() {
  try {
    const user = JSON.parse(localStorage.getItem(KEY) || 'null');
    return user?.id && user.id === storedSessionUserId() ? user : null;
  } catch { return null; }
}

export function saveBootUser(user) {
  try {
    if (!user?.id) { localStorage.removeItem(KEY); return; }
    // The role is left out on purpose: admin screens wait for the server.
    localStorage.setItem(KEY, JSON.stringify({
      id: user.id,
      email: user.email,
      full_name: user.full_name || '',
      profile_image: /^https?:/.test(user.profile_image || '') ? user.profile_image : null,
      created_date: user.created_date || null,
      role: 'user',
    }));
  } catch { /* storage full */ }
}
