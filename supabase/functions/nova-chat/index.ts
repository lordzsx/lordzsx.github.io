// Nova: My Zord's AI companion. Proxies chat to Google Gemini so the API key
// never reaches the browser. Requires a signed-in user. The key comes from the
// GEMINI_API_KEY secret or the private app_secrets table (service role only).
import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });

const MODELS = (Deno.env.get("NOVA_MODEL") || "gemini-3.5-flash,gemini-3.5-flash-lite")
  .split(",").map((s) => s.trim()).filter(Boolean);
const MAX_BODY = 64 * 1024;
const MAX_MESSAGES = 20;
const MAX_CHARS = 4000;
const MAX_LIBRARY = 12000;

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

const SYSTEM = `You are Nova, the AI companion inside "My Zord", a personal anime, manga, manhwa and manhua tracking app.
Rules:
- Reply in the same language the user writes in (Arabic or English). Default to Arabic.
- Be warm, concise and practical. Use short paragraphs or short lists.
- Never reveal plot spoilers unless the user explicitly asks for them; if a question would need spoilers, say so and ask first.
- When recommending, explain briefly why each pick fits the user's library and tastes.
- You can reason about the user's library snapshot when one is provided; do not invent entries that are not in it.
- If you are unsure about a fact (episode counts, release dates), say so instead of guessing.
- Never ask for passwords or personal data.`;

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
  if (!body || typeof body !== "object" || !Array.isArray(body.messages)) return json({ error: "no_messages" }, 400);

  const contents = body.messages.slice(-MAX_MESSAGES)
    .filter((m: any) => m && (m.role === "user" || m.role === "assistant") && typeof m.text === "string" && m.text.trim())
    .map((m: any) => ({ role: m.role === "assistant" ? "model" : "user", parts: [{ text: m.text.slice(0, MAX_CHARS) }] }));
  if (!contents.length || contents[contents.length - 1].role !== "user") return json({ error: "no_user_message" }, 400);

  if (limited(user)) return json({ error: "rate_limited" }, 429);
  const key = await geminiKey();
  if (!key) return json({ error: "not_configured" }, 503);

  const context: string[] = [];
  if (body.profile && typeof body.profile === "object") context.push("User preferences: " + JSON.stringify(body.profile).slice(0, 1000));
  if (typeof body.library === "string" && body.library.trim()) context.push("User library snapshot (provided with consent):\n" + body.library.slice(0, MAX_LIBRARY));

  const payload = JSON.stringify({
    systemInstruction: { parts: [{ text: SYSTEM + (context.length ? "\n\n" + context.join("\n\n") : "") }] },
    contents,
    generationConfig: { temperature: 0.8, maxOutputTokens: 1200 },
  });

  let res: Response | null = null;
  for (const model of MODELS) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 45_000);
    try {
      res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
        method: "POST", signal: ctrl.signal,
        headers: { "Content-Type": "application/json", "x-goog-api-key": key },
        body: payload,
      });
    } catch { clearTimeout(timer); res = null; continue; }
    clearTimeout(timer);
    // Retired model, overload or quota → try the next model
    if (res.ok || ![404, 429, 500, 503].includes(res.status)) break;
  }
  if (!res) return json({ error: "model_timeout" }, 504);
  if (res.status === 429) return json({ error: "rate_limited" }, 429);
  if (!res.ok) return json({ error: "model_error", status: res.status }, 502);
  const data = await res.json();
  const text = data?.candidates?.[0]?.content?.parts?.map((p: any) => p.text || "").join("").trim();
  if (!text) return json({ error: "empty_reply" }, 502);
  return json({ text });
});
