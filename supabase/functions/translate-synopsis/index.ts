// Arabic story summaries for My Zord.
// POST { type: 'anime'|'manga'|'character', malId: number } (signed-in users only).
// 1. Returns the shared cached translation if it exists.
// 2. Otherwise fetches the summary itself from AniList (the client never
//    supplies the text, so nobody can plant a fake summary), translates it with
//    Gemini, stores it once for everyone, and returns it.
import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...CORS, "Content-Type": "application/json" } });

const URL_ = Deno.env.get("SUPABASE_URL")!;
const SRK = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const MODELS = ["gemini-3.5-flash-lite", "gemini-3.5-flash"];
const db = (path: string, init: RequestInit = {}) =>
  fetch(`${URL_}/rest/v1/${path}`, { ...init, headers: { apikey: SRK, Authorization: `Bearer ${SRK}`, "Content-Type": "application/json", ...(init.headers || {}) } });

let keyCache: { v: string | null; at: number } | null = null;
async function geminiKey() {
  const env = Deno.env.get("GEMINI_API_KEY");
  if (env) return env;
  if (keyCache && Date.now() - keyCache.at < 300_000) return keyCache.v;
  const r = await db("app_secrets?name=eq.gemini_api_key&select=value");
  const rows = r.ok ? await r.json() : [];
  keyCache = { v: rows?.[0]?.value || null, at: Date.now() };
  return keyCache.v;
}

const hits = new Map<string, number[]>();
function limited(user: string) {
  const now = Date.now();
  const list = (hits.get(user) || []).filter((t) => now - t < 60_000);
  list.push(now); hits.set(user, list);
  return list.length > 40;
}
function userFromJwt(auth: string | null): string | null {
  try {
    const p = JSON.parse(atob((auth || "").replace(/^Bearer\s+/i, "").split(".")[1].replace(/-/g, "+").replace(/_/g, "/")));
    return p.sub && p.role === "authenticated" ? p.sub : null;
  } catch { return null; }
}

async function characterText(malId: number): Promise<string | null> {
  const r = await fetch(`https://api.jikan.moe/v4/characters/${malId}`, { headers: { Accept: "application/json" } });
  if (!r.ok) return null;
  const about = (await r.json())?.data?.about;
  return about ? String(about).replace(/\n{3,}/g, "\n\n").trim().slice(0, 3500) : null;
}

async function sourceText(type: string, malId: number): Promise<string | null> {
  if (type === "character") return characterText(malId);
  const q = `query($id:Int){ Media(idMal:$id, type:${type === "manga" ? "MANGA" : "ANIME"}){ description(asHtml:false) isAdult } }`;
  const r = await fetch("https://graphql.anilist.co", { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify({ query: q, variables: { id: malId } }) });
  if (!r.ok) return null;
  const m = (await r.json())?.data?.Media;
  if (!m?.description || m.isAdult) return null;
  return String(m.description)
    .replace(/~!([\s\S]*?)!~/g, "")          // spoiler blocks
    .replace(/<br\s*\/?>/gi, "\n").replace(/<[^>]+>/g, "")
    .replace(/\(Source:[^)]*\)/gi, "").replace(/\[Written by[^\]]*\]/gi, "")
    .replace(/&quot;/g, '"').replace(/&#039;/g, "'").replace(/&amp;/g, "&")
    .replace(/\n{3,}/g, "\n\n").trim().slice(0, 3500);
}

async function translate(text: string, key: string, type = "anime"): Promise<string | null> {
  const what = type === "character" ? "نبذة شخصية الأنمي/المانجا" : "ملخص قصة الأنمي/المانجا";
  const prompt = `ترجم ${what} التالي إلى العربية الفصحى بأسلوب سلس وطبيعي.
- احتفظ بأسماء الشخصيات والأماكن كما هي مكتوبة بالحروف العربية (مثال: Luffy ← لوفي).
- لا تضف أي مقدمة أو تعليق أو علامات تنسيق؛ أعد نص الترجمة فقط.

${text}`;
  for (const model of MODELS) {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 30_000);
    try {
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
        method: "POST", signal: ctrl.signal,
        headers: { "Content-Type": "application/json", "x-goog-api-key": key },
        body: JSON.stringify({ contents: [{ role: "user", parts: [{ text: prompt }] }], generationConfig: { temperature: 0.2, maxOutputTokens: 2000 } }),
      });
      clearTimeout(t);
      if (!r.ok) { if ([404, 429, 500, 503].includes(r.status)) continue; return null; }
      const d = await r.json();
      const out = d?.candidates?.[0]?.content?.parts?.map((p: any) => p.text || "").join("").trim();
      if (out) return out.slice(0, 6000);
    } catch { clearTimeout(t); }
  }
  return null;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);
  const user = userFromJwt(req.headers.get("Authorization"));
  if (!user) return json({ error: "auth_required" }, 401);
  let body: any;
  try { body = JSON.parse((await req.text()).slice(0, 2000)); } catch { return json({ error: "bad_json" }, 400); }
  const type = ["anime", "manga", "character"].includes(body?.type) ? body.type : null;
  const malId = Number(body?.malId);
  if (!type || !Number.isInteger(malId) || malId <= 0 || malId > 10_000_000) return json({ error: "bad_request" }, 400);

  const cached = await db(`synopsis_ar?media_type=eq.${type}&mal_id=eq.${malId}&select=text_ar`);
  const rows = cached.ok ? await cached.json() : [];
  if (rows?.[0]?.text_ar) return json({ text: rows[0].text_ar, cached: true });

  if (limited(user)) return json({ error: "rate_limited" }, 429);
  const key = await geminiKey();
  if (!key) return json({ error: "not_configured" }, 503);
  const src = await sourceText(type, malId);
  if (!src) return json({ error: "no_source" }, 404);
  const ar = await translate(src, key, type);
  if (!ar) return json({ error: "translate_failed" }, 502);
  await db("synopsis_ar", { method: "POST", headers: { Prefer: "resolution=ignore-duplicates" }, body: JSON.stringify({ media_type: type, mal_id: malId, text_ar: ar, source_len: src.length }) });
  return json({ text: ar, cached: false });
});
