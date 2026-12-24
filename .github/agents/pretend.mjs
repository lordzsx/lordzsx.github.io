// A made-up signed-in visitor for browser tests. Nothing reaches the real
// backend: every answer comes from here, so no account and no data are touched.
export const uid = '00000000-0000-4000-8000-000000000001';
const BACKEND = 'pamtctbuenukkoratfch.supabase.co';
const user = { id: uid, aud: 'authenticated', role: 'authenticated', email: 'smoke@example.invalid', user_metadata: {}, app_metadata: {}, created_at: '2026-01-01T00:00:00Z' };
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const exp = Math.floor(Date.now() / 1000) + 86400;
const session = { access_token: `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: uid, role: 'authenticated', exp })}.x`, refresh_token: 'x', token_type: 'bearer', expires_in: 86400, expires_at: exp, user };
const profile = { id: uid, email: user.email, full_name: 'Smoke', role: 'user', admin_role: 'user', permissions: [], suspended: false };

/** outside: what happens to requests to other sites. 'abort' for an offline test, 'allow' for the live one. */
export async function pretendVisitor(context, { version, origin, outside = 'abort' }) {
  await context.addInitScript(([s, id, v]) => {
    localStorage.setItem('zord_seen_version', v);
    localStorage.setItem('zord_intro_off', '1');
    localStorage.setItem('sb-pamtctbuenukkoratfch-auth-token', JSON.stringify(s));
    for (const k of [id, 'guest']) localStorage.setItem(`zord_welcome_watched_${k}`, '1');
  }, [session, uid, version]);
  await context.route((url) => url.origin !== origin, async (route) => {
    const url = new URL(route.request().url());
    const reply = (body) => route.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }, contentType: 'application/json', body: JSON.stringify(body) });
    if (url.pathname.startsWith('/auth/v1/user')) return reply(user);
    if (url.pathname.startsWith('/auth/v1/')) return reply(session);
    if (url.pathname.startsWith('/rest/v1/profiles')) return reply(/vnd\.pgrst\.object/.test(route.request().headers().accept || '') ? profile : [profile]);
    if (url.pathname.startsWith('/rest/v1/')) return reply([]);
    return outside === 'allow' && url.hostname !== BACKEND ? route.continue() : route.abort();
  });
}
