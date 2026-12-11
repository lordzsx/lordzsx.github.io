// img — read-only image relay so covers / character pictures can be saved to
// the device (their CDNs don't send CORS headers). Stores nothing.
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, apikey", "Access-Control-Allow-Methods": "GET, OPTIONS" };
const HOSTS = [/^cdn\.myanimelist\.net$/, /^s4\.anilist\.co$/, /^img\.anili\.st$/, /^uploads\.mangadex\.org$/, /^i\.ytimg\.com$/];
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  let u: URL;
  try { u = new URL(new URL(req.url).searchParams.get("u") || ""); } catch { return new Response("bad", { status: 400, headers: CORS }); }
  if (u.protocol !== "https:" || !HOSTS.some((h) => h.test(u.hostname)) || !/\.(jpe?g|png|webp|gif)(\?|$)/i.test(u.pathname + u.search)) {
    return new Response("not allowed", { status: 400, headers: CORS });
  }
  const r = await fetch(u.toString(), { headers: { "User-Agent": "MyZord/2.6 (+https://lordzsx.github.io)" } }).catch(() => null);
  if (!r || !r.ok) return new Response("upstream", { status: 502, headers: CORS });
  return new Response(r.body, { headers: { ...CORS, "Content-Type": r.headers.get("content-type") || "image/jpeg", "Cache-Control": "public, max-age=86400" } });
});
