// Official My Zord announcements, sent to every official channel at once
// (Discord "My Zord Notifier", the single Telegram "My Zord" channel, and the
// WhatsApp Channel).
// POST { kind: 'update'|'news'|'problem'|'fixed', title, lines: string[],
//        image_url?: string (https; the branded picture of its kind when left
//        out), spoiler?: boolean (adds a spoiler warning), channels?: string[] (any of
//        'telegram', 'discord', 'whatsapp'; all of them when left out) }
// Only signed-in admins (admin / super_admin / owner) may post, not moderators.
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { toEnglish } from "./english.js";
import { announcementImage, buildAnnouncementPost, toDiscord, toTelegram } from "./whatsappFormat.js";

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

const COLORS: Record<string, number> = { update: 0xff2a22, news: 0xff2a22, problem: 0xffb300, fixed: 0x22c55e };

async function secrets() {
  const r = await db("app_secrets?select=name,value");
  const rows = r.ok ? await r.json() : [];
  const m: Record<string, string> = Object.fromEntries(rows.map((x: any) => [x.name, x.value]));
  return {
    discord: Deno.env.get("DISCORD_NOTIFIER_WEBHOOK") || m.discord_notifier_webhook || "",
    tgToken: Deno.env.get("TELEGRAM_BOT_TOKEN") || m.telegram_bot_token || "",
    // One Telegram channel for everything: "My Zord" (the former manga channel).
    tgChat: Deno.env.get("TELEGRAM_CHAT_ID") || m.telegram_chat_id || m.telegram_manga_chat_id || "",
    gemini: Deno.env.get("GEMINI_API_KEY") || m.gemini_api_key || "",
    cron: Deno.env.get("CRON_SECRET") || m.cron_secret || "",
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
  if (["admin", "super_admin", "owner"].includes(pr.admin_role)) return user;
  return pr.role === "admin" && (!pr.admin_role || pr.admin_role === "user") ? user : null;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);
  const admin = await callerIsAdmin(req.headers.get("Authorization"));
  if (!admin) return json({ error: "forbidden" }, 403);
  let body: any;
  try { body = JSON.parse((await req.text()).slice(0, 8000)); } catch { return json({ error: "bad_json" }, 400); }
  const kind = COLORS[body?.kind] ? body.kind : "news";
  const title = String(body?.title || "").trim().slice(0, 180);
  const lines = (Array.isArray(body?.lines) ? body.lines : []).map((l: unknown) => String(l).trim()).filter(Boolean).slice(0, 15).map((l: string) => l.slice(0, 300));
  if (!title) return json({ error: "title_required" }, 400);
  const spoiler = body?.spoiler === true;
  const rawImageUrl = String(body?.image_url || "").trim().slice(0, 600);
  const imageUrl = /^https:\/\/.+/.test(rawImageUrl) ? rawImageUrl : "";

  const wanted = (id: string) => !Array.isArray(body?.channels) || body.channels.includes(id);

  const s = await secrets();
  const image = imageUrl || announcementImage(kind, SITE);
  // The channels are in English; an announcement written in Arabic is translated.
  const text = await toEnglish(buildAnnouncementPost({ kind, title, lines, spoiler }, SITE), s.gemini);

  let discord = false, telegram = false, whatsapp = false;
  if (s.discord && wanted("discord")) {
    const r = await fetch(s.discord, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({
      username: "My Zord", avatar_url: `${SITE}/icon-512-v3.png`,
      embeds: [{ ...toDiscord(text, SITE), color: COLORS[kind], image: { url: image }, timestamp: new Date().toISOString() }],
    }) }).catch(() => null);
    discord = !!r?.ok;
  }
  if (s.tgToken && s.tgChat && wanted("telegram")) {
    const { html, buttons } = toTelegram(text, SITE);
    const send = (method: string, content: Record<string, unknown>) => fetch(`https://api.telegram.org/bot${s.tgToken}/${method}`, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ chat_id: s.tgChat, parse_mode: "HTML", reply_markup: buttons, ...content }),
    }).then((r) => r.ok, () => false);
    // A caption holds 1024 characters; a longer announcement goes without the picture.
    telegram = (html.length <= 1000 && await send("sendPhoto", { photo: image, caption: html }))
      || await send("sendMessage", { text: html, link_preview_options: { is_disabled: true } });
  }
  if (wanted("whatsapp")) {
    // Queued: the `whatsapp` function posts it within a minute or two. It
    // queues nothing while no number is linked.
    const r = await fetch(`${URL_}/functions/v1/whatsapp`, { method: "POST", headers: { "Content-Type": "application/json", "x-cron-secret": s.cron }, body: JSON.stringify({
      action: "enqueue",
      posts: [{ kind: "announcement", text, image_url: image }],
    }) }).catch(() => null);
    whatsapp = !!r?.ok && (await r.json()).queued > 0;
  }
  await db("audit_log", { method: "POST", body: JSON.stringify({ user_id: admin.id, actor_user_id: admin.id, actor_email: admin.email, action: "announce", target_type: "channels", target_label: `${kind}: ${title}`.slice(0, 120), result: discord || telegram || whatsapp ? "success" : "failed", source: "announce", severity: kind === "problem" ? "warning" : "info" }) }).catch(() => {});
  return json({ ok: discord || telegram || whatsapp, discord, telegram, whatsapp });
});
