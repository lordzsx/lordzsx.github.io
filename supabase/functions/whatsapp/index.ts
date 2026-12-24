// Posts to the My Zord WhatsApp channel from our own linked device (Baileys),
// with no paid gateway. This function keeps the queue and the device's session;
// .github/workflows/whatsapp.yml connects to WhatsApp and does the sending.
//
// verify_jwt is off because each caller proves itself in its own way:
//   1. Admins (admin / super_admin / owner): user access token.
//      POST { action: 'status' } | { action: 'link', phone } | { action: 'recheck' }
//   2. Our other functions: x-cron-secret.
//      POST { action: 'enqueue', posts: [{ kind, text, image_url, priority }] }
//      release-notifier calls it on every run, even with no posts, which is
//      also what sends the posts still waiting for their turn.
//   3. The workflow: a GitHub Actions OIDC token of this repository, this
//      workflow file and main. No shared secret.
//      POST { action: 'claim' | 'code' | 'save' | 'sent' | 'finish', ... }
//   4. channel-specials.yml, proven the same way. It can only add posts:
//      POST { action: 'seen', slugs } | { action: 'enqueue', posts }
//
// The session is only ever returned to the workflow, never to a browser.
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createRemoteJWKSet, jwtVerify } from "npm:jose@5.9.6";
import { choosePosts, cleanPhone, isManager, publicStatus, runnerClaimsOk } from "./policy.js";

const CORS = {
  "Access-Control-Allow-Origin": "https://lordzsx.github.io",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
};
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...CORS, "Content-Type": "application/json" } });
const URL_ = Deno.env.get("SUPABASE_URL")!;
const SRK = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const REPO = "lordzsx/lordzsx.github.io";
const WORKFLOW = "whatsapp.yml";
const SPECIALS_WORKFLOW = "channel-specials.yml";
const AUDIENCE = "my-zord-whatsapp";
const MAX_BODY = 6 * 1024 * 1024;

async function rows(path: string, init: RequestInit = {}) {
  const r = await fetch(`${URL_}/rest/v1/${path}`, { ...init, headers: { apikey: SRK, Authorization: `Bearer ${SRK}`, "Content-Type": "application/json", Prefer: "return=representation", ...(init.headers || {}) } });
  if (!r.ok) throw new Error(`db ${r.status}`);
  return await r.json();
}
const ago = (ms: number) => encodeURIComponent(new Date(Date.now() - ms).toISOString());
const HOUR = 60 * 60 * 1000;
const getLink = async (columns = "status,phone,pairing_code,role,detail,requested_at,linked_at") => (await rows(`whatsapp_link?id=eq.true&select=${columns}`))[0];
const setLink = (row: Record<string, unknown>, only = "") =>
  rows(`whatsapp_link?id=eq.true${only}&select=status`, { method: "PATCH", body: JSON.stringify({ ...row, updated_at: new Date().toISOString() }) });

async function secret(envName: string, rowName: string) {
  const env = envName && Deno.env.get(envName);
  if (env) return env;
  return (await rows(`app_secrets?name=eq.${rowName}&select=value`))?.[0]?.value || "";
}

// ── identity ───────────────────────────────────────────────────────────────
async function manager(req: Request) {
  const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  if (!token) return null;
  const u = await fetch(`${URL_}/auth/v1/user`, { headers: { apikey: SRK, Authorization: `Bearer ${token}` } });
  if (!u.ok) return null;
  const user = await u.json();
  if (!user?.id) return null;
  const profile = (await rows(`profiles?id=eq.${user.id}&select=role,admin_role,suspended`))?.[0];
  return isManager(profile) ? user : null;
}
const JWKS = createRemoteJWKSet(new URL("https://token.actions.githubusercontent.com/.well-known/jwks"));
/** Which of our workflows holds this token, if any. */
async function runnerOf(token: string) {
  try {
    const { payload } = await jwtVerify(token, JWKS, { issuer: "https://token.actions.githubusercontent.com", audience: AUDIENCE });
    return [WORKFLOW, SPECIALS_WORKFLOW].find((name) => runnerClaimsOk(payload, REPO, name)) || "";
  } catch { return ""; }
}
function sameSecret(a: string, b: string) {
  if (!a || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

// ── queue ──────────────────────────────────────────────────────────────────
async function nextPosts() {
  const [waiting, sent] = await Promise.all([
    rows(`whatsapp_posts?sent_at=is.null&created_at=gt.${ago(48 * HOUR)}&order=created_at.desc&limit=200`),
    rows(`whatsapp_posts?kind=in.(news,special)&sent_at=gt.${ago(24 * HOUR)}&select=sent_at`),
  ]);
  return choosePosts(waiting, sent.map((p: any) => p.sent_at));
}

/** Start the workflow now. If this fails, its hourly schedule still runs. */
async function wake() {
  const token = await secret("", "github_actions_token");
  if (!token) return false;
  const r = await fetch(`https://api.github.com/repos/${REPO}/actions/workflows/${WORKFLOW}/dispatches`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, Accept: "application/vnd.github+json", "User-Agent": "my-zord-whatsapp", "Content-Type": "application/json" },
    body: JSON.stringify({ ref: "main" }),
  });
  if (!r.ok) console.warn("dispatch failed", r.status);
  return r.ok;
}

/** Specials go to Telegram and Discord too; release-notifier posts there. */
async function relay(posts: any[]) {
  if (!posts.length) return;
  const r = await fetch(`${URL_}/functions/v1/release-notifier`, {
    method: "POST", signal: AbortSignal.timeout(25000),
    headers: { "Content-Type": "application/json", apikey: SRK, Authorization: `Bearer ${SRK}`, "x-cron-secret": await secret("CRON_SECRET", "cron_secret") },
    body: JSON.stringify({ action: "relay", posts: posts.map(({ text, image_url }) => ({ text, image_url })) }),
  }).catch(() => null);
  if (!r?.ok) console.warn("relay failed", r?.status || "no answer");
}

const cleanSlug = (value: unknown) => String(value || "").replace(/[^\w-]/g, "").slice(0, 80) || null;

/** Posts with a slug go out once: a second one with the same slug is ignored. */
async function enqueue(posts: any[], kinds = ["news", "announcement"]) {
  const link = await getLink();
  const linked = link.status === "linked";
  const clean = (Array.isArray(posts) ? posts : []).slice(0, 20).filter((p) => p?.text).map((p) => ({
    kind: kinds.includes(p.kind) ? p.kind : kinds[0],
    slug: cleanSlug(p.slug),
    expires_at: Number.isFinite(Date.parse(p.expires_at)) ? new Date(p.expires_at).toISOString() : null,
    text: String(p.text).slice(0, 4000),
    image_url: /^https:\/\//.test(p.image_url || "") ? String(p.image_url).slice(0, 1000) : null,
    priority: Number(p.priority) || 1,
  // An announcement written while nothing is linked is reported as not sent,
  // so it must not go out by surprise later.
  })).filter((p) => linked || p.kind !== "announcement");
  const added = clean.length
    ? await rows("whatsapp_posts?on_conflict=slug&select=id,kind,text,image_url", { method: "POST", headers: { Prefer: "return=representation,resolution=ignore-duplicates" }, body: JSON.stringify(clean) })
    : [];
  // Specials are remembered for over a year, so a yearly list is not repeated.
  await rows(`whatsapp_posts?kind=neq.special&created_at=lt.${ago(14 * 24 * HOUR)}&select=id`, { method: "DELETE" });
  await rows(`whatsapp_posts?created_at=lt.${ago(400 * 24 * HOUR)}&select=id`, { method: "DELETE" });
  await relay(added.filter((p: any) => p.kind === "special"));
  const started = linked && (await nextPosts()).length > 0 ? await wake() : false;
  return { ok: true, linked, queued: added.length, started };
}

/** The daily specials: may ask what was already posted, and add to the queue. */
async function specialsAction(body: any) {
  if (body.action === "seen") {
    const slugs = (Array.isArray(body.slugs) ? body.slugs : []).slice(0, 100).map(cleanSlug).filter(Boolean);
    const found = slugs.length ? await rows(`whatsapp_posts?slug=in.(${slugs.join(",")})&select=slug`) : [];
    return { seen: found.map((p: any) => p.slug) };
  }
  if (body.action === "enqueue") return await enqueue(body.posts, ["special"]);
  return { error: "unknown_action" };
}

// ── the workflow ───────────────────────────────────────────────────────────
async function runnerAction(body: any) {
  const now = new Date().toISOString();
  if (body.action === "claim") {
    await setLink({ last_run_at: now });
    const link = await getLink("status,phone,session,requested_at");
    const fresh = Date.now() - Date.parse(link.requested_at || 0) < 15 * 60 * 1000;
    if (["requested", "code"].includes(link.status) && link.phone && fresh) {
      return { mode: "link", phone: link.phone, channel: await secret("WHATSAPP_CHANNEL_ID", "whatsapp_channel_id") };
    }
    if (link.status !== "linked" || !link.session) return { mode: "idle" };
    const posts = await nextPosts();
    if (!posts.length && !body.force) {
      const { role } = await getLink("role");
      if (role) return { mode: "idle" };
    }
    for (const p of posts) await rows(`whatsapp_posts?id=eq.${p.id}&select=id`, { method: "PATCH", body: JSON.stringify({ attempts: p.attempts + 1 }) });
    return {
      mode: "send", session: link.session, channel: await secret("WHATSAPP_CHANNEL_ID", "whatsapp_channel_id"),
      posts: posts.map((p: any) => ({ id: p.id, text: p.text, image_url: p.image_url })),
    };
  }
  if (body.action === "code") {
    await setLink({ status: "code", pairing_code: String(body.code).slice(0, 16), pairing_code_at: now, detail: null }, "&status=in.(requested,code)");
    return { ok: true };
  }
  if (body.action === "save") {
    if (typeof body.session !== "string" || body.session.length < 100) return { error: "bad_session" };
    await setLink(body.linked
      ? { session: body.session, status: "linked", linked_at: now, phone: null, pairing_code: null, pairing_code_at: null, detail: null, role: null }
      : { session: body.session }, body.linked ? "" : "&status=eq.linked");
    return { ok: true };
  }
  if (body.action === "sent") {
    const id = String(body.id).replace(/[^0-9a-f-]/gi, "");
    // An unanswered send may still have arrived: count it as sent, never repeat it.
    const row = body.ok || body.unknown ? { sent_at: now, error: body.ok ? null : "unconfirmed" } : { error: String(body.error || "failed").slice(0, 200) };
    await rows(`whatsapp_posts?id=eq.${id}&select=id`, { method: "PATCH", body: JSON.stringify(row) });
    return { ok: true };
  }
  if (body.action === "finish") {
    const detail = body.detail ? String(body.detail).slice(0, 200) : null;
    if (body.outcome === "logged_out") await setLink({ status: "logged_out", session: null, role: null, detail });
    else if (body.outcome === "link_failed") await setLink({ status: "failed", phone: null, pairing_code: null, detail }, "&status=in.(requested,code)");
    else await setLink({ detail, ...(body.role ? { role: String(body.role).slice(0, 20) } : {}) });
    return { ok: true };
  }
  return { error: "unknown_action" };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);
  const raw = await req.text();
  if (raw.length > MAX_BODY) return json({ error: "too_large" }, 413);
  let body: any;
  try { body = JSON.parse(raw); } catch { return json({ error: "bad_json" }, 400); }

  try {
    const runnerToken = req.headers.get("x-runner-token");
    if (runnerToken) {
      const workflow = await runnerOf(runnerToken);
      if (!workflow) return json({ error: "forbidden" }, 403);
      return json(await (workflow === SPECIALS_WORKFLOW ? specialsAction(body) : runnerAction(body)));
    }

    const given = req.headers.get("x-cron-secret");
    if (given) {
      if (!sameSecret(given, await secret("CRON_SECRET", "cron_secret"))) return json({ error: "forbidden" }, 403);
      return body.action === "enqueue" ? json(await enqueue(body.posts)) : json({ error: "unknown_action" }, 400);
    }

    const admin = await manager(req);
    if (!admin) return json({ error: "forbidden" }, 403);
    if (body.action === "link") {
      const phone = cleanPhone(body.phone);
      if (!phone) return json({ error: "bad_phone" }, 400);
      await setLink({ status: "requested", phone, pairing_code: null, pairing_code_at: null, session: null, role: null, detail: null, requested_at: new Date().toISOString() });
      await rows("audit_log", { method: "POST", body: JSON.stringify({ user_id: admin.id, actor_user_id: admin.id, actor_email: admin.email, action: "whatsapp_link", target_type: "channels", target_label: "WhatsApp", result: "success", source: "whatsapp", severity: "warning" }) }).catch(() => {});
      if (!(await wake())) {
        await setLink({ status: "failed", phone: null, detail: "no_start" });
      }
    } else if (body.action === "recheck") {
      await setLink({ role: null, detail: null }, "&status=eq.linked");
      await wake();
    } else if (body.action !== "status") return json({ error: "unknown_action" }, 400);

    const [link, sent, waiting] = await Promise.all([
      getLink(),
      rows(`whatsapp_posts?sent_at=gt.${ago(24 * HOUR)}&select=sent_at&order=sent_at.desc`),
      rows(`whatsapp_posts?sent_at=is.null&created_at=gt.${ago(12 * HOUR)}&select=id`),
    ]);
    return json(publicStatus(link, { sentToday: sent.length, lastSentAt: sent[0]?.sent_at, waiting: waiting.length }));
  } catch (e) {
    console.error("whatsapp", body?.action, String((e as Error)?.message || e));
    return json({ error: "failed" }, 500);
  }
});
