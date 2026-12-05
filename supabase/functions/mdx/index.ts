// mdx — read-only relay for the MangaDex API (stores nothing).
// MangaDex now sends browsers a bot challenge, so the app asks this function,
// which calls MangaDex with a proper app User-Agent and returns the JSON as is.
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
};
// Only these read endpoints are allowed
const ALLOWED = [
  /^\/manga$/,
  /^\/manga\/[0-9a-f-]{36}$/,
  /^\/manga\/[0-9a-f-]{36}\/feed$/,
  /^\/chapter$/,
  /^\/cover$/,
  /^\/chapter\/[0-9a-f-]{36}$/,
  /^\/at-home\/server\/[0-9a-f-]{36}$/,
];

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'GET') return new Response('method', { status: 405, headers: CORS });
  const u = new URL(req.url);
  const path = u.searchParams.get('p') || '';
  if (!ALLOWED.some(r => r.test(path))) {
    return new Response(JSON.stringify({ error: 'path not allowed' }), { status: 400, headers: { ...CORS, 'Content-Type': 'application/json' } });
  }
  const q = new URLSearchParams(u.searchParams);
  q.delete('p');
  const target = `https://api.mangadex.org${path}${q.toString() ? '?' + q.toString() : ''}`;
  try {
    const r = await fetch(target, { headers: { 'User-Agent': 'MyZord/2.3 (+https://lordzsx.github.io)', Accept: 'application/json' } });
    const body = await r.text();
    const maxAge = path.startsWith('/at-home') ? 60 : path.endsWith('/feed') ? 300 : 900;
    return new Response(body, {
      status: r.status,
      headers: { ...CORS, 'Content-Type': 'application/json', 'Cache-Control': r.ok ? `public, max-age=${maxAge}` : 'no-store' },
    });
  } catch (e) {
    return new Response(JSON.stringify({ error: 'upstream', detail: String(e).slice(0, 120) }), { status: 502, headers: { ...CORS, 'Content-Type': 'application/json' } });
  }
});
