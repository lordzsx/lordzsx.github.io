// Official My Zord announcements, sent to every official channel at once
// (Discord "My Zord Notifier" + the Telegram official channel).
// POST { kind: 'update'|'news'|'problem'|'fixed', title, lines: string[] }
// Only signed-in admins (profiles.role = 'admin' or an admin_role) may post.
import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...CORS, "Content-Type": "application/json" } });
const URL_ = Deno.env.get("SUPABASE_URL")!;
const SRK = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const SITE = Deno.env.get("SITE_URL") || "https://lordzsx.github.io";
const db = (path: string, init: RequestInit = {}) =>
  fetch(`${URL_}/rest/v1/${path}`, { ...init, headers: { apikey: SRK, Authorization: `Bearer ${SRK}`, "Content-Type": "application/json", ...(init.headers || {}) } });

const KINDS: Record<string, { label: string; color: number }> = {
  update:  { label: "تحديث جديد", color: 0xdc2626 },
  news:    { label: "خبر", color: 0x7c3aed },
  problem: { label: "تنبيه: مشكلة", color: 0xf59e0b },
  fixed:   { label: "تم الإصلاح", color: 0x22c55e },
};

async function secrets() {
  const r = await db("app_secrets?select=name,value");
  const rows = r.ok ? await r.json() : [];
  const m: Record<string, string> = Object.fromEntries(rows.map((x: any) => [x.name, x.value]));
  return {
    discord: Deno.env.get("DISCORD_NOTIFIER_WEBHOOK") || m.discord_notifier_webhook || "",
    tgToken: Deno.env.get("TELEGRAM_BOT_TOKEN") || m.telegram_bot_token || "",
    tgChat: Deno.env.get("TELEGRAM_NOTIFIER_CHAT_ID") || m.telegram_notifier_chat_id || "",
  };
}

async function callerIsAdmin(auth: string | null) {
  const token = (auth || "").replace(/^Bearer\s+/i, "");
  const u = await fetch(`${URL_}/auth/v1/user`, { headers: { apikey: SRK, Authorization: `Bearer ${token}` } });
  if (!u.ok) return null;
  const user = await u.json();
  const p = await db(`profiles?id=eq.${user.id}&select=role,admin_role,suspended`);
  const rows = p.ok ? await p.json() : [];
  const pr = rows?.[0];
  if (!pr || pr.suspended) return null;
  return pr.role === "admin" || (pr.admin_role && pr.admin_role !== "user") ? user : null;
}

const esc = (s: string) => s.replace(/[<>&]/g, "");

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);
  const admin = await callerIsAdmin(req.headers.get("Authorization"));
  if (!admin) return json({ error: "forbidden" }, 403);
  let body: any;
  try { body = JSON.parse((await req.text()).slice(0, 8000)); } catch { return json({ error: "bad_json" }, 400); }
  const kind = KINDS[body?.kind] ? body.kind : "news";
  const title = String(body?.title || "").trim().slice(0, 180);
  const lines = (Array.isArray(body?.lines) ? body.lines : []).map((l: unknown) => String(l).trim()).filter(Boolean).slice(0, 15).map((l: string) => l.slice(0, 300));
  if (!title) return json({ error: "title_required" }, 400);

  const s = await secrets();
  const head = `${KINDS[kind].label} • ${title}`;
  const text = lines.map((l: string) => `• ${l}`).join("\n");

  let discord = false, telegram = false;
  if (s.discord) {
    const r = await fetch(s.discord, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({
      username: "My Zord", avatar_url: `${SITE}/icon-512-v2.png`,
      embeds: [{ title: head, url: SITE, color: KINDS[kind].color, description: text || undefined, thumbnail: { url: `${SITE}/icon-512-v2.png` }, footer: { text: "My Zord • القناة الرسمية" }, timestamp: new Date().toISOString() }],
    }) });
    discord = r.ok;
  }
  if (s.tgToken && s.tgChat) {
    const r = await fetch(`https://api.telegram.org/bot${s.tgToken}/sendMessage`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({
      chat_id: s.tgChat, parse_mode: "HTML", disable_web_page_preview: true,
      text: `<b>${esc(head)}</b>${text ? `\n\n${esc(text)}` : ""}\n\n<a href="${SITE}">افتح My Zord</a>`,
    }) });
    telegram = r.ok;
  }
  await db("audit_log", { method: "POST", body: JSON.stringify({ user_id: admin.id, actor_user_id: admin.id, actor_email: admin.email, action: "announce", target_type: "channels", target_label: head.slice(0, 120), result: discord || telegram ? "success" : "failed", source: "announce", severity: kind === "problem" ? "warning" : "info" }) }).catch(() => {});
  return json({ ok: discord || telegram, discord, telegram });
});
