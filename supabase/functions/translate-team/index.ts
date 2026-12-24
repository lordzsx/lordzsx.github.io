// translate-team: one step of the translation team (see team.js).
// POST { step: "translate"|"review", lang, kind, work, brief, glossary, lines, image? }
// Works only on text or an image the signed-in user sends. It never fetches a
// page from a URL and stores nothing.
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { readAnswer, readRequest, reviewPrompt, schemaFor, translatePrompt } from "./team.js";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });

// The reviewer starts on the other model, so the two steps do not share one
// daily quota and the translator does not mark its own work.
const MODELS = {
  translate: ["gemini-3.5-flash", "gemini-3.5-flash-lite"],
  review: ["gemini-3.5-flash-lite", "gemini-3.5-flash"],
};
const MAX_BODY = 6 * 1024 * 1024;

let keyCache: { v: string; at: number } | null = null;
async function geminiKey(): Promise<string | null> {
  const env = Deno.env.get("GEMINI_API_KEY");
  if (env) return env;
  if (keyCache && Date.now() - keyCache.at < 300_000) return keyCache.v;
  try {
    const srk = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const r = await fetch(`${Deno.env.get("SUPABASE_URL")}/rest/v1/app_secrets?name=eq.gemini_api_key&select=value`, {
      headers: { apikey: srk, Authorization: `Bearer ${srk}` },
    });
    const value = r.ok ? (await r.json())?.[0]?.value : null;
    // Only a real key is remembered, so a passing database error is not.
    if (value) keyCache = { v: value, at: Date.now() };
    return value || null;
  } catch { return null; }
}

// Per account: 6 requests a minute, 40 a day. Best effort, kept in memory.
const hits = new Map<string, number[]>();
function limited(user: string) {
  const now = Date.now();
  const list = (hits.get(user) || []).filter((t) => now - t < 86_400_000);
  if (list.length >= 40 || list.filter((t) => now - t < 60_000).length >= 6) return true;
  list.push(now);
  hits.set(user, list);
  return false;
}

// The gateway has already checked the signature (verify_jwt is on).
function userFromJwt(auth: string | null): string | null {
  try {
    const p = JSON.parse(atob((auth || "").replace(/^Bearer\s+/i, "").split(".")[1].replace(/-/g, "+").replace(/_/g, "/")));
    return p.sub && p.role === "authenticated" ? p.sub : null;
  } catch { return null; }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);
  const user = userFromJwt(req.headers.get("Authorization"));
  if (!user) return json({ error: "auth_required" }, 401);

  if (Number(req.headers.get("content-length") || 0) > MAX_BODY) return json({ error: "too_long" }, 413);
  const raw = await req.text();
  if (raw.length > MAX_BODY) return json({ error: "too_long" }, 413);
  let body: unknown;
  try { body = JSON.parse(raw); } catch { return json({ error: "bad_json" }, 400); }
  const r: any = readRequest(body);
  if (r.error) return json({ error: r.error }, 400);
  if (limited(user)) return json({ error: "rate_limited" }, 429);
  const key = await geminiKey();
  if (!key) return json({ error: "not_configured" }, 503);

  const parts: unknown[] = [{ text: r.step === "review" ? reviewPrompt(r) : translatePrompt(r) }];
  if (r.image) parts.push({ inline_data: { mime_type: r.image.mime, data: r.image.data } });
  const request = JSON.stringify({
    contents: [{ role: "user", parts }],
    generationConfig: {
      temperature: r.step === "review" ? 0.1 : 0.4,
      maxOutputTokens: 24000,
      responseMimeType: "application/json",
      responseSchema: schemaFor(r),
    },
  });

  let quota = false;
  for (const model of MODELS[r.step as "translate" | "review"]) {
    try {
      const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
        method: "POST",
        signal: AbortSignal.timeout(65_000),
        headers: { "Content-Type": "application/json", "x-goog-api-key": key },
        body: request,
      });
      if (!res.ok) {
        quota ||= res.status === 429;
        console.error("gemini", model, res.status);
        continue;
      }
      const d = await res.json();
      const text = (d?.candidates?.[0]?.content?.parts || []).map((p: any) => (p.thought ? "" : p.text || "")).join("");
      const answer = readAnswer(r, text);
      if (answer) return json({ ...answer, model });
      console.error("gemini", model, "unusable answer", d?.candidates?.[0]?.finishReason);
    } catch (e) {
      console.error("gemini", model, (e as Error)?.name);
    }
  }
  return json({ error: quota ? "quota" : "failed" }, quota ? 429 : 502);
});
