// mdx-img — fallback relay for MangaDex chapter page images (stores nothing).
// Only used when a page fails to load directly in the browser.
const HOST_OK = (h: string) => h === 'uploads.mangadex.org' || /^[a-z0-9-]+(\.[a-z0-9-]+)*\.mangadex\.network$/.test(h);
const PATH_OK = /^\/(data|data-saver)\/[0-9a-f]{32}\/[A-Za-z0-9._-]+\.(png|jpe?g|gif|webp)$/;

Deno.serve(async (req) => {
  if (req.method !== 'GET') return new Response('method', { status: 405 });
  const raw = new URL(req.url).searchParams.get('u') || '';
  let u: URL;
  try { u = new URL(raw); } catch { return new Response('bad url', { status: 400 }); }
  // MD@Home URLs may carry a token segment before /data
  const path = u.pathname.replace(/^\/[A-Za-z0-9_-]{20,}(?=\/data)/, '');
  if (u.protocol !== 'https:' || !HOST_OK(u.hostname) || !PATH_OK.test(path)) return new Response('not allowed', { status: 400 });
  const headers = { 'User-Agent': 'MyZord/2.3 (+https://lordzsx.github.io)' };
  let r = await fetch(u.toString(), { headers }).catch(() => null);
  if (!r || !r.ok) r = await fetch(`https://uploads.mangadex.org${path}`, { headers }).catch(() => null);
  if (!r || !r.ok) return new Response('upstream', { status: 502, headers: { 'Access-Control-Allow-Origin': '*' } });
  return new Response(r.body, {
    status: 200,
    headers: {
      'Content-Type': r.headers.get('content-type') || 'image/jpeg',
      'Cache-Control': 'public, max-age=86400, immutable',
      'Access-Control-Allow-Origin': '*',
    },
  });
});
