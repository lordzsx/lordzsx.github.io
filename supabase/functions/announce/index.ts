// Official My Zord announcements, sent to every official channel at once
// (Discord "My Zord Notifier", the single Telegram "My Zord" channel, and the
// WhatsApp Channel).
// POST { kind: 'update'|'news'|'problem'|'fixed', title, lines: string[],
//        image_url?: string (https, attached as the WhatsApp post's poster/
//        cover image), spoiler?: boolean (adds a spoiler warning line before
//        the details in the WhatsApp caption) }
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

const KINDS: Record<string, { label: string; color: number; icon: string; tag: string }> = {
  update:  { label: "تحديث جديد", color: 0xdc2626, icon: "📢", tag: "تحديث" },
  news:    { label: "خبر", color: 0x7c3aed, icon: "📰", tag: "خبر" },
  problem: { label: "تنبيه: مشكلة", color: 0xf59e0b, icon: "⚠️", tag: "تنبيه" },
  fixed:   { label: "تم الإصلاح", color: 0x22c55e, icon: "✅", tag: "إصلاح" },
};

async function secrets() {
  const r = await db("app_secrets?select=name,value");
  const rows = r.ok ? await r.json() : [];
  const m: Record<string, string> = Object.fromEntries(rows.map((x: any) => [x.name, x.value]));
  return {
    discord: Deno.env.get("DISCORD_NOTIFIER_WEBHOOK") || m.discord_notifier_webhook || "",
    tgToken: Deno.env.get("TELEGRAM_BOT_TOKEN") || m.telegram_bot_token || "",
    // One Telegram channel for everything: "My Zord" (the former manga channel).
    tgChat: Deno.env.get("TELEGRAM_CHAT_ID") || m.telegram_chat_id || m.telegram_manga_chat_id || "",
    // Unofficial WhatsApp Channel (newsletter) gateway — e.g. Whapi.Cloud. Official/news
    // announcements only — never per-episode/chapter releases.
    waApiBase: Deno.env.get("WHATSAPP_API_BASE") || m.whatsapp_api_base || "https://gate.whapi.cloud",
    waToken: Deno.env.get("WHATSAPP_API_TOKEN") || m.whatsapp_api_token || "",
    waChannel: Deno.env.get("WHATSAPP_CHANNEL_ID") || m.whatsapp_channel_id || "",
  };
}

async function postWhatsAppChannel(apiBase: string, token: string, channelId: string, text: string) {
  if (!token || !channelId) return false;
  try {
    const r = await fetch(`${apiBase.replace(/\/$/, "")}/messages/text`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ to: channelId, body: text }),
    });
    return r.ok;
  } catch {
    return false;
  }
}

// Same channel, but with an attached poster/cover image and the text as its
// caption (Whapi.Cloud's image-message shape: { to, media: <url>, caption }).
async function postWhatsAppChannelImage(apiBase: string, token: string, channelId: string, imageUrl: string, caption: string) {
  if (!token || !channelId) return false;
  try {
    const r = await fetch(`${apiBase.replace(/\/$/, "")}/messages/image`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ to: channelId, media: imageUrl, caption }),
    });
    return r.ok;
  } catch {
    return false;
  }
}

const WA_HASHTAGS: Record<string, string> = { update: "#تحديث", news: "#خبر", problem: "#تنبيه", fixed: "#إصلاح" };

// WhatsApp-channel caption styled after "Anime Spotlight"-type anime/manga
// channels: a short bold headline led by a prominent emoji (WhatsApp bolds
// with single asterisks, not Discord/Telegram's conventions), an optional
// spoiler warning placed before any sensitive details, bullet lines, then a
// link and hashtags at the very end. Kept as its own builder — mirrors
// src/lib/channelMessages.js's buildWhatsAppMessage, duplicated here since
// this edge function runs in Deno and can't import the app's src/ modules.
function buildWhatsAppCaption(kind: string, title: string, lines: string[], spoiler: boolean) {
  const K = KINDS[kind];
  return [
    `${K.icon} *${title}*`,
    "",
    ...(spoiler ? ["⚠️ تحذير حرق (سبويلر) — تابع فقط إن كنت لا تمانع معرفة التفاصيل", ""] : []),
    ...lines.map((l) => `▪ ${l}`),
    "",
    `🔗 ${SITE}`,
    "",
    `${WA_HASHTAGS[kind] || WA_HASHTAGS.news} #My_Zord`,
  ].join("\n");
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

const esc = (s: string) => String(s || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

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
  const spoiler = body?.spoiler === true;
  const rawImageUrl = String(body?.image_url || "").trim().slice(0, 600);
  const imageUrl = /^https:\/\/.+/.test(rawImageUrl) ? rawImageUrl : "";

  const s = await secrets();
  const K = KINDS[kind];
  const head = `${K.label} • ${title}`;
  const text = lines.map((l: string) => `• ${l}`).join("\n");

  let discord = false, telegram = false, whatsapp = false;
  if (s.discord) {
    const r = await fetch(s.discord, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({
      username: "My Zord", avatar_url: `${SITE}/icon-512-v2.png`,
      embeds: [{ title: head, url: SITE, color: K.color, description: text || undefined, thumbnail: { url: `${SITE}/icon-512-v2.png` }, footer: { text: "My Zord • القناة الرسمية" }, timestamp: new Date().toISOString() }],
    }) });
    discord = r.ok;
  }
  if (s.tgToken && s.tgChat) {
    const r = await fetch(`https://api.telegram.org/bot${s.tgToken}/sendMessage`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({
      chat_id: s.tgChat, parse_mode: "HTML", disable_web_page_preview: true,
      text: `${K.icon} <b>${esc(K.label)}</b>\n\n<b>${esc(title)}</b>${text ? `\n\n${esc(text)}` : ""}\n\n<a href="${SITE}">افتح My Zord</a>\n\n#${K.tag} #MyZord`,
    }) });
    telegram = r.ok;
  }
  if (s.waToken && s.waChannel) {
    const waCaption = buildWhatsAppCaption(kind, title, lines, spoiler);
    whatsapp = imageUrl
      ? await postWhatsAppChannelImage(s.waApiBase, s.waToken, s.waChannel, imageUrl, waCaption)
      : await postWhatsAppChannel(s.waApiBase, s.waToken, s.waChannel, waCaption);
  }
  await db("audit_log", { method: "POST", body: JSON.stringify({ user_id: admin.id, actor_user_id: admin.id, actor_email: admin.email, action: "announce", target_type: "channels", target_label: head.slice(0, 120), result: discord || telegram || whatsapp ? "success" : "failed", source: "announce", severity: kind === "problem" ? "warning" : "info" }) }).catch(() => {});
  return json({ ok: discord || telegram || whatsapp, discord, telegram, whatsapp });
});
