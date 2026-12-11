// NEXUS workspace-patch generator: Android-only feature (theme/layout/section/widget/
// custom-media edits for the NEXUS sandbox - see FirestoreModels.kt/NexusAiRepository.kt
// in the my-zord Android app). There is no website equivalent of this feature. This
// function exists purely so the Android app never ships a raw Gemini API key in the
// APK; it reuses the same `gemini_api_key` secret (and the same auth/rate-limit shape)
// as nova-chat, but is a generic "send a prompt + JSON schema, get structured JSON
// back" proxy rather than nova-chat's spoiler-safe chat persona, since the two features
// (chat assistant vs. UI-customization patch generator) have unrelated system prompts.
import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });

const MODEL = Deno.env.get("NEXUS_PATCH_MODEL") || "gemini-3.5-flash";
const MAX_BODY = 32 * 1024;
const MAX_PROMPT_CHARS = 6000;

let cachedKey: { v: string | null; at: number } | null = null;
async function geminiKey(): Promise<string | null> {
  const env = Deno.env.get("GEMINI_API_KEY");
  if (env) return env;
  if (cachedKey && Date.now() - cachedKey.at < 300_000) return cachedKey.v;
  try {
    const url = Deno.env.get("SUPABASE_URL");
    const srk = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const r = await fetch(`${url}/rest/v1/app_secrets?name=eq.gemini_api_key&select=value`, {
      headers: { apikey: srk, Authorization: `Bearer ${srk}` },
    });
    const rows = r.ok ? await r.json() : [];
    cachedKey = { v: rows?.[0]?.value || null, at: Date.now() };
    return cachedKey.v;
  } catch { return null; }
}

const hits = new Map<string, number[]>();
function limited(user: string) {
  const now = Date.now();
  const list = (hits.get(user) || []).filter((t) => now - t < 60_000);
  list.push(now);
  hits.set(user, list);
  return list.length > 20;
}

function userFromJwt(auth: string | null): string | null {
  try {
    const token = (auth || "").replace(/^Bearer\s+/i, "");
    const payload = JSON.parse(atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")));
    return payload.sub && payload.role === "authenticated" ? payload.sub : null;
  } catch { return null; }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);

  const user = userFromJwt(req.headers.get("Authorization"));
  if (!user) return json({ error: "auth_required" }, 401);

  const declared = Number(req.headers.get("content-length") || "0");
  if (declared > MAX_BODY) return json({ error: "payload_too_large" }, 413);
  let raw: string;
  try { raw = await req.text(); } catch { return json({ error: "bad_body" }, 400); }
  if (raw.length > MAX_BODY) return json({ error: "payload_too_large" }, 413);
  let body: any;
  try { body = JSON.parse(raw); } catch { return json({ error: "bad_json" }, 400); }

  const prompt = typeof body?.prompt === "string" ? body.prompt.slice(0, MAX_PROMPT_CHARS) : "";
  const responseSchema = body?.responseSchema;
  if (!prompt || !responseSchema || typeof responseSchema !== "object") {
    return json({ error: "prompt_and_responseSchema_required" }, 400);
  }

  if (limited(user)) return json({ error: "rate_limited" }, 429);
  const key = await geminiKey();
  if (!key) return json({ error: "not_configured" }, 503);

  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 45_000);
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`, {
      method: "POST",
      signal: ctrl.signal,
      headers: { "Content-Type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify({
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        generationConfig: {
          temperature: 0.4,
          maxOutputTokens: 1024,
          responseMimeType: "application/json",
          responseSchema,
        },
      }),
    });
    clearTimeout(timer);
    if (res.status === 429) return json({ error: "rate_limited" }, 429);
    if (!res.ok) return json({ error: "model_error", status: res.status }, 502);
    const data = await res.json();
    const parts = data?.candidates?.[0]?.content?.parts || [];
    const text = parts.map((p: any) => p.text || "").join("").trim();
    if (!text) return json({ error: "empty_reply" }, 502);
    return json({ text });
  } catch (e) {
    return json({ error: "model_timeout_or_error", detail: String(e) }, 504);
  }
});
