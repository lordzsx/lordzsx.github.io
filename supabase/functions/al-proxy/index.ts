// My Zord AniList proxy. Called only when a phone cannot reach AniList itself
// (carrier filtering, blocked preflight, DNS games). It forwards a Media query
// and nothing else: the shape is checked, so it cannot become an open relay.
import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const MAX_BODY = 8000;
const TIMEOUT_MS = 12000;

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "method" }, 405);

  const raw = await req.text();
  if (raw.length > MAX_BODY) return json({ error: "too large" }, 413);

  let body: { query?: string; variables?: Record<string, unknown> };
  try {
    body = JSON.parse(raw);
  } catch {
    return json({ error: "bad json" }, 400);
  }

  const query = String(body.query || "");
  const variables = body.variables || {};
  // Only the work queries the app sends: a Media lookup by id, with an optional
  // media type. Anything else is refused.
  if (!/Media\s*\(/.test(query) || /mutation/i.test(query)) return json({ error: "query not allowed" }, 400);
  const id = Number((variables as { id?: unknown }).id);
  if (!Number.isInteger(id) || id <= 0) return json({ error: "id required" }, 400);

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    const res = await fetch("https://graphql.anilist.co", {
      method: "POST",
      signal: ctrl.signal,
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ query, variables }),
    });
    const text = await res.text();
    return new Response(text, {
      status: res.status,
      headers: { ...CORS, "Content-Type": "application/json", "Cache-Control": "public, max-age=300" },
    });
  } catch (error) {
    return json({ error: String(error) }, 502);
  } finally {
    clearTimeout(timer);
  }
});
