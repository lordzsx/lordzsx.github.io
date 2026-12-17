// translate-page — smart manga page translation (OCR + translation).
//
// POST { url: "https://uploads.mangadex.org/...", lang: "ar"|"en" }
//   → { bubbles: [{ box: [ymin,xmin,ymax,xmax], original, text }], cached }
//
// The server fetches the page image itself (the browser cannot read MangaDex
// pixels: CORS taints the canvas), asks Gemini for every text region plus its
// translation, and caches the result per page+language so a chapter is only
// ever translated once for everyone. Signed-in users only; the API key never
// leaves the server.
//
// Cache table (create once, see supabase/migrations/*_manga_page_tr.sql):
//   manga_page_tr(hash text, lang text, url text, bubbles jsonb,
//                 created_at timestamptz default now(), primary key (hash, lang))
import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (b: unknown, s = 200) =>
  new Response(JSON.stringify(b), { status: s, headers: { ...CORS, "Content-Type": "application/json" } });

const URL_ = Deno.env.get("SUPABASE_URL")!;
const SRK = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const MODELS = ["gemini-3.5-flash", "gemini-3.5-flash-lite"];
const MAX_BYTES = 8 * 1024 * 1024;

const db = (path: string, init: RequestInit = {}) =>
  fetch(`${URL_}/rest/v1/${path}`, {
    ...init,
    headers: { apikey: SRK, Authorization: `Bearer ${SRK}`, "Content-Type": "application/json", ...(init.headers || {}) },
  });

// ── Per-source allowlist (host + path shape) ─────────────────────────────────
// This function fetches whatever URL it's given, server-side, with no CORS to
// stop it — so the allowlist below is the only thing keeping it from being
// used to proxy/translate arbitrary attacker-supplied URLs (SSRF). Each
// source needs both its host AND its known page-path shape to match; adding a
// new source means confirming its real CDN pattern first, not just its host.
const MANGADEX_HOST = (h: string) =>
  h === "uploads.mangadex.org" || /^[a-z0-9-]+(\.[a-z0-9-]+)*\.mangadex\.network$/.test(h);
const MANGADEX_PATH = /^\/(data|data-saver)\/[0-9a-f]{32}\/[A-Za-z0-9._-]+\.(png|jpe?g|gif|webp)$/;
// Mgeko's page CDN: imgsrv5.com/mg2/cdn_mangaraw/<slug>/<chapter>/<n>.jpg
const MGEKO_HOST = (h: string) => h === "imgsrv5.com";
const MGEKO_PATH = /^\/mg2\/cdn_mangaraw\/[^/]+\/[^/]+\/\d+\.(png|jpe?g|webp)$/;

function safeUrl(raw: string): URL | null {
  try {
    const u = new URL(raw);
    if (u.protocol !== "https:") return null;
    // MD@Home puts a token segment before /data; strip it for validation.
    const mdPath = u.pathname.replace(/^\/[A-Za-z0-9_-]{20,}(?=\/data)/, "");
    if (MANGADEX_HOST(u.hostname) && MANGADEX_PATH.test(mdPath)) return u;
    if (MGEKO_HOST(u.hostname) && MGEKO_PATH.test(u.pathname)) return u;
    return null;
  } catch { return null; }
}

async function sha1(text: string) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("").slice(0, 40);
}

let keyCache: { v: string | null; at: number } | null = null;
async function geminiKey(): Promise<string | null> {
  const env = Deno.env.get("GEMINI_API_KEY");
  if (env) return env;
  if (keyCache && Date.now() - keyCache.at < 300_000) return keyCache.v;
  const r = await db("app_secrets?name=eq.gemini_api_key&select=value");
  const rows = r.ok ? await r.json() : [];
  keyCache = { v: rows?.[0]?.value || null, at: Date.now() };
  return keyCache.v;
}

// 120 pages/minute per user is plenty (a whole chapter is ~20–60 pages).
const hits = new Map<string, number[]>();
function limited(user: string) {
  const now = Date.now();
  const list = (hits.get(user) || []).filter((t) => now - t < 60_000);
  list.push(now);
  hits.set(user, list);
  return list.length > 120;
}

function userFromJwt(auth: string | null): string | null {
  try {
    const p = JSON.parse(
      atob((auth || "").replace(/^Bearer\s+/i, "").split(".")[1].replace(/-/g, "+").replace(/_/g, "/")),
    );
    return p.sub && p.role === "authenticated" ? p.sub : null;
  } catch { return null; }
}

// ── Fetch the page image as base64 ───────────────────────────────────────────
async function fetchImage(u: URL): Promise<{ b64: string; mime: string } | null> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 20_000);
  try {
    const r = await fetch(u.toString(), {
      signal: ctrl.signal,
      headers: { "User-Agent": "MyZord/2.3 (+https://lordzsx.github.io)" },
    });
    if (!r.ok) return null;
    const type = (r.headers.get("content-type") || "").split(";")[0].trim();
    if (!/^image\/(png|jpe?g|gif|webp)$/.test(type)) return null;
    const buf = new Uint8Array(await r.arrayBuffer());
    if (!buf.length || buf.length > MAX_BYTES) return null;
    let bin = "";
    const CHUNK = 0x8000;
    for (let i = 0; i < buf.length; i += CHUNK) bin += String.fromCharCode(...buf.subarray(i, i + CHUNK));
    return { b64: btoa(bin), mime: type };
  } catch { return null; } finally { clearTimeout(t); }
}

// ── Ask Gemini for the bubbles ───────────────────────────────────────────────
type Bubble = { box: number[]; original: string; text: string };

const PROMPT = `You are a professional manga translator preparing an overlay for a reader.
Look at the page and find EVERY text region: speech bubbles, thought bubbles, captions, signs and sound effects.
For each region return:
- box_2d: [ymin, xmin, ymax, xmax] normalised to 0–1000 on the page (integers),
- original: the text exactly as written,
- text: a natural, faithful translation in the requested language that fits a small speech bubble,
- style: "light" when the bubble itself is white/light, "dark" when it is black/dark.
Rules:
- Read right-to-left for Japanese-style layouts when the page is manga.
- Keep character names in their commonly used form (do not transliterate into another script).
- Shorten long sentences; never add commentary, notes, or the original language.
- Skip regions with no readable text (pure art, logos, credits).
- Order the array top-to-bottom, then right-to-left.
Return JSON only, as an array of objects.`;

async function translateImage(
  b64: string,
  mime: string,
  lang: "ar" | "en",
  key: string,
): Promise<Bubble[] | null> {
  const target = lang === "ar" ? "Arabic (Modern Standard, natural manga dialogue)" : "English";
  const body = {
    contents: [{
      role: "user",
      parts: [
        { text: `${PROMPT}\nTarget language: ${target}.` },
        { inline_data: { mime_type: mime, data: b64 } },
      ],
    }],
    generationConfig: {
      temperature: 0.15,
      maxOutputTokens: 4096,
      responseMimeType: "application/json",
      responseSchema: {
        type: "ARRAY",
        items: {
          type: "OBJECT",
          properties: {
            box_2d: { type: "ARRAY", items: { type: "NUMBER" } },
            original: { type: "STRING" },
            text: { type: "STRING" },
            style: { type: "STRING" },
          },
          required: ["box_2d", "text"],
        },
      },
    },
  };

  for (const model of MODELS) {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 45_000);
    try {
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
        method: "POST",
        signal: ctrl.signal,
        headers: { "Content-Type": "application/json", "x-goog-api-key": key },
        body: JSON.stringify(body),
      });
      clearTimeout(t);
      if (!r.ok) { if ([404, 429, 500, 503].includes(r.status)) continue; return null; }
      const d = await r.json();
      const raw = d?.candidates?.[0]?.content?.parts?.map((p: any) => p.text || "").join("").trim();
      if (!raw) continue;
      let parsed: any;
      try { parsed = JSON.parse(raw); } catch {
        const m = raw.match(/\[[\s\S]*\]/);
        parsed = m ? JSON.parse(m[0]) : null;
      }
      const out = (Array.isArray(parsed) ? parsed : [])
        .map((b: any) => ({
          box: Array.isArray(b?.box_2d) && b.box_2d.length === 4 ? b.box_2d.map(Number) : null,
          original: String(b?.original ?? "").slice(0, 500),
          text: String(b?.text ?? "").slice(0, 500),
          style: b?.style === "dark" ? "dark" : "light",
        }))
        .filter((b: Bubble | { box: null }) => b.box && b.text && b.box.every(Number.isFinite))
        .slice(0, 40);
      return out as Bubble[];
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
  try { body = JSON.parse((await req.text()).slice(0, 4000)); } catch { return json({ error: "bad_json" }, 400); }
  const lang = body?.lang === "en" ? "en" : "ar";
  const u = safeUrl(String(body?.url || ""));
  if (!u) return json({ error: "bad_url" }, 400);

  const hash = await sha1(u.toString());
  const cachePath = `manga_page_tr?hash=eq.${hash}&lang=eq.${lang}&select=bubbles`;
  const cached = await db(cachePath);
  const rows = cached.ok ? await cached.json() : [];
  if (Array.isArray(rows?.[0]?.bubbles)) return json({ bubbles: rows[0].bubbles, cached: true });

  if (limited(user)) return json({ error: "rate_limited" }, 429);
  const key = await geminiKey();
  if (!key) return json({ error: "not_configured" }, 503);

  const img = await fetchImage(u);
  if (!img) return json({ error: "image_unavailable" }, 404);

  const bubbles = await translateImage(img.b64, img.mime, lang, key);
  if (!bubbles) return json({ error: "translate_failed" }, 502);

  await db(`manga_page_tr?on_conflict=hash,lang`, {
    method: "POST",
    headers: { Prefer: "resolution=merge-duplicates" },
    body: JSON.stringify({ hash, lang, url: u.toString(), bubbles }),
  });

  return json({ bubbles, cached: false });
});
