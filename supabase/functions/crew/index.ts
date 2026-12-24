// Server side of the AI accounts on the social page. verify_jwt is off because
// each caller proves itself:
//   1. social-crew.yml on main, with its GitHub Actions identity token:
//        state | seen { slugs } | write { ideas } | upload { key, files } |
//        avatar { key } | publish { ...idea } | finish { detail }
//   2. the database (x-cron-secret): talk, answers members' comments and
//      private messages | shift, starts the workflow on time
//   3. a site manager (access token): status | set { enabled }
// The model is asked once per run and once per batch of comments, never more
// than DAILY times a day. Without it, posts go out with their plain captions.
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createRemoteJWKSet, jwtVerify } from "npm:jose@5.9.6";
import { applyCaptions, applyChats, applyReplies, captionsPrompt, chatsPrompt, isManager, MEMBERS, repliesPrompt, runnerClaimsOk } from "./words.js";

const REPO = "lordzsx/lordzsx.github.io";
const WORKFLOW = "social-crew.yml";
const MODEL = "gemini-3.5-flash-lite";
const DAILY = 40;
const CORS = {
  "Access-Control-Allow-Origin": "https://lordzsx.github.io",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
};
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...CORS, "Content-Type": "application/json" } });
const URL_ = Deno.env.get("SUPABASE_URL")!;
const SRK = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const idOf = (key: string) => { const n = Object.keys(MEMBERS).indexOf(key) + 1; if (!n) throw new Error("bad_member"); return `00000000-0000-4a1a-8000-00000000000${n}`; };

async function api(path: string, body?: unknown, method = body === undefined ? "GET" : "POST") {
  const r = await fetch(`${URL_}${path}`, { method, headers: { apikey: SRK, Authorization: `Bearer ${SRK}`, "Content-Type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
  const text = await r.text();
  if (!r.ok) throw new Error(`${path.split("?")[0]} ${r.status} ${text.slice(0, 200)}`);
  return text ? JSON.parse(text) : null;
}
const rpc = (name: string, args: Record<string, unknown> = {}) => api(`/rest/v1/rpc/crew_${name}`, args);
const secret = async (name: string) => (await api(`/rest/v1/app_secrets?name=eq.${name}&select=value`))?.[0]?.value || "";

/** The model's answer as data, or null when it is unavailable or used up. */
async function ask({ system, text, schema }: { system: string; text: string; schema: unknown }) {
  try {
    if (!(await rpc("ask", { p_limit: DAILY }))) return null;
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`, {
      method: "POST", signal: AbortSignal.timeout(45000),
      headers: { "Content-Type": "application/json", "x-goog-api-key": Deno.env.get("GEMINI_API_KEY") || await secret("gemini_api_key") },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: system }] }, contents: [{ role: "user", parts: [{ text }] }],
        generationConfig: { temperature: 0.9, maxOutputTokens: 1500, responseMimeType: "application/json", responseSchema: schema },
      }),
    });
    if (!r.ok) { console.warn("model", r.status); return null; }
    const data = await r.json();
    return JSON.parse((data?.candidates?.[0]?.content?.parts || []).map((p: any) => p.text || "").join(""));
  } catch (e) { console.warn("model", (e as Error).message); return null; }
}

const JWKS = createRemoteJWKSet(new URL("https://token.actions.githubusercontent.com/.well-known/jwks"));
async function isRunner(token: string) {
  try {
    const { payload } = await jwtVerify(token, JWKS, { issuer: "https://token.actions.githubusercontent.com", audience: "my-zord-crew" });
    return runnerClaimsOk(payload, REPO, WORKFLOW);
  } catch { return false; }
}
async function manager(req: Request) {
  const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  if (!token) return null;
  const r = await fetch(`${URL_}/auth/v1/user`, { headers: { apikey: SRK, Authorization: `Bearer ${token}` } });
  const user = r.ok ? await r.json() : null;
  if (!user?.id) return null;
  return isManager((await api(`/rest/v1/profiles?id=eq.${user.id}&select=role,admin_role,suspended`))?.[0]) ? user : null;
}
function sameSecret(a: string, b: string) {
  if (!a || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
const setState = (row: Record<string, unknown>) => api("/rest/v1/social_crew_state?id=eq.true", row, "PATCH");

const signed = async (bucket: string, path: string) =>
  `${URL_}/storage/v1${(await api(`/storage/v1/object/upload/sign/${bucket}/${path}`, {})).url}`;

const runner: Record<string, (b: any) => Promise<unknown>> = {
  state: () => rpc("state"),
  seen: async ({ slugs }) => {
    const wanted = (Array.isArray(slugs) ? slugs : []).slice(0, 60).map((s: unknown) => String(s).replace(/[^\w-]/g, "").slice(0, 80)).filter(Boolean);
    const found = wanted.length ? await api(`/rest/v1/social_crew_log?slug=in.(${wanted.join(",")})&select=slug`) : [];
    return { seen: found.map((r: any) => r.slug) };
  },
  write: async ({ ideas }) => {
    const list = (Array.isArray(ideas) ? ideas : []).slice(0, 6);
    return { texts: applyCaptions(list, list.length ? await ask(captionsPrompt(list)) : null) };
  },
  upload: async ({ key }) => {
    const base = `post/${idOf(key)}/${crypto.randomUUID()}`;
    const [video, poster] = await Promise.all([signed("social-media", `${base}.mp4`), signed("social-media", `${base}.jpg`)]);
    return { video: { path: `${base}.mp4`, url: video }, poster: { path: `${base}.jpg`, url: poster } };
  },
  avatar: async ({ key, done }) => {
    // The number after v changes with the drawing, so no old picture stays cached.
    const path = `crew/${key}-v2.jpg`;
    if (!done) return { url: await signed("public-files", path) };
    await api(`/rest/v1/social_profiles?user_id=eq.${idOf(key)}`, { avatar_url: `${URL_}/storage/v1/object/public/public-files/${path}` }, "PATCH");
    return { ok: true };
  },
  publish: async ({ slug, key, kind, body, media, work, comments }) => ({ id: await rpc("publish", { p: { slug, key, kind, body, media, work, comments } }) }),
  finish: async ({ detail }) => {
    await setState({ last_run: new Date().toISOString(), detail: detail ? String(detail).slice(0, 200) : null });
    const old = await rpc("tidy");
    if (old?.length) await api("/storage/v1/object/social-media", { prefixes: old }, "DELETE");
    return { removed: old?.length || 0 };
  },
};

async function talk() {
  let answered = 0, later = false;
  const chats = await rpc("waiting_dm");
  if (chats.length) answered += await rpc("dm_reply", { p: applyChats(chats, await ask(chatsPrompt(chats))) });
  const waiting = await rpc("waiting");
  if (waiting.length) {
    const answers = await ask(repliesPrompt(waiting));
    if (answers) answered += await rpc("reply", { p: applyReplies(waiting, answers) });
    else later = true; // they stay unread for the next round
  }
  return { answered, later };
}
async function wake() {
  const token = await secret("github_actions_token");
  if (!token) return false;
  const r = await fetch(`https://api.github.com/repos/${REPO}/actions/workflows/${WORKFLOW}/dispatches`, {
    method: "POST", headers: { Authorization: `Bearer ${token}`, Accept: "application/vnd.github+json", "User-Agent": "my-zord-crew", "Content-Type": "application/json" },
    body: JSON.stringify({ ref: "main" }),
  });
  if (!r.ok) console.warn("dispatch failed", r.status);
  return r.ok;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);
  const raw = await req.text();
  if (raw.length > 100_000) return json({ error: "too_large" }, 413);
  let body: any;
  try { body = JSON.parse(raw); } catch { return json({ error: "bad_json" }, 400); }
  try {
    const token = req.headers.get("x-runner-token");
    if (token) {
      if (!(await isRunner(token))) return json({ error: "forbidden" }, 403);
      const act = Object.hasOwn(runner, body.action) ? runner[body.action] : null;
      return act ? json(await act(body)) : json({ error: "unknown_action" }, 400);
    }
    const given = req.headers.get("x-cron-secret");
    if (given) {
      if (!sameSecret(given, await secret("cron_secret"))) return json({ error: "forbidden" }, 403);
      if (body.action === "talk") return json(await talk());
      if (body.action === "shift") return json({ started: (await rpc("state")).enabled ? await wake() : false });
      return json({ error: "unknown_action" }, 400);
    }
    if (!(await manager(req))) return json({ error: "forbidden" }, 403);
    let started = false;
    if (body.action === "set") {
      await setState({ enabled: body.enabled === true });
      if (body.enabled === true) started = await wake();
    } else if (body.action !== "status") return json({ error: "unknown_action" }, 400);
    return json({ ...(await rpc("state")), started });
  } catch (e) {
    console.error("crew", (e as Error).message);
    return json({ error: "failed" }, 500);
  }
});
