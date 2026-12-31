// Server side of the social page. Three actions:
//   ice   signed-in member   servers that help two devices find each other for a call
//   key   signed-in member   the public key a browser needs to receive notifications
//   decline  whoever holds the notification of that call: the signature in it proves so
//   push  the database only  (x-cron-secret) notify a member's devices
// verify_jwt is off because each action proves its caller itself.
//
// Optional rows in app_secrets: turn_key_id and turn_key_token (a Cloudflare
// Realtime TURN key). Without them calls use STUN only, which fails on some
// mobile and office networks. The notification key pair is made here once.
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import webpush from "npm:web-push@3.6.7";
import { plainText } from "../../../src/lib/chat/rich.js";
import { readInvite } from "../../../src/lib/chat/partySync.js";

// My Zord's section and Zord Chat, the app of its own.
const ORIGINS = ["https://lordzsx.github.io", "https://zord-chat.github.io"];
const CORS = {
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
};
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...CORS, "Content-Type": "application/json" } });
const URL_ = Deno.env.get("SUPABASE_URL")!;
const SRK = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const STUN = [{ urls: ["stun:stun.cloudflare.com:3478", "stun:stun.l.google.com:19302"] }];

const UUID = /^[0-9a-f-]{36}$/;

const db = (path: string, init: RequestInit = {}) =>
  fetch(`${URL_}/rest/v1/${path}`, { ...init, headers: { apikey: SRK, Authorization: `Bearer ${SRK}`, "Content-Type": "application/json", ...(init.headers || {}) } });
async function rows(path: string) {
  const r = await db(path);
  if (!r.ok) throw new Error(`db ${r.status}`);
  return await r.json();
}
async function secrets(...names: string[]): Promise<Record<string, string>> {
  const list = await rows(`app_secrets?name=in.(${names.join(",")})&select=name,value`);
  return Object.fromEntries(list.map((r: any) => [r.name, r.value]));
}

/** The member behind the request, or null. */
async function member(req: Request) {
  const token = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  if (!token) return null;
  const r = await fetch(`${URL_}/auth/v1/user`, { headers: { apikey: SRK, Authorization: `Bearer ${token}` } });
  if (!r.ok) return null;
  const user = await r.json();
  if (!user?.id) return null;
  const [joined] = await rows(`social_profiles?user_id=eq.${user.id}&select=user_id`);
  return joined ? user.id as string : null;
}

/** The notification key pair, created the first time it is needed. */
async function vapid() {
  let s = await secrets("social_vapid_public", "social_vapid_private");
  if (!s.social_vapid_public || !s.social_vapid_private) {
    const made = webpush.generateVAPIDKeys();
    // One statement, first writer wins: a pair is never mixed from two requests.
    await db("app_secrets", { method: "POST", headers: { Prefer: "resolution=ignore-duplicates" }, body: JSON.stringify([
      { name: "social_vapid_public", value: made.publicKey }, { name: "social_vapid_private", value: made.privateKey }]) });
    s = await secrets("social_vapid_public", "social_vapid_private");
  }
  if (!s.social_vapid_public || !s.social_vapid_private) throw new Error("no key");
  return { publicKey: s.social_vapid_public, privateKey: s.social_vapid_private };
}

const TEXT: Record<string, [string, string]> = {
  text: ["أرسل لك رسالة", "sent you a message"],
  image: ["أرسل لك صورة", "sent you a photo"],
  video: ["أرسل لك مقطعًا", "sent you a clip"],
  audio: ["أرسل لك رسالة صوتية", "sent you a voice message"],
  file: ["أرسل لك ملفًا", "sent you a file"],
  post: ["شارك معك منشورًا", "shared a post with you"],
  work: ["شارك معك عملًا", "shared a title with you"],
  group: ["أضافك إلى المجموعة", "added you to the group"],
  dm_request: ["يريد مراسلتك", "wants to message you"],
  call_audio: ["مكالمة صوتية واردة", "Incoming voice call"],
  call_video: ["مكالمة فيديو واردة", "Incoming video call"],
  answered: ["أُجيب على المكالمة", "The call was answered"],
  declined: ["رُفضت المكالمة", "The call was declined"],
  missed_call: ["مكالمة فائتة", "missed call"],
  follow: ["بدأ بمتابعتك", "started following you"],
  request: ["يطلب متابعتك", "asked to follow you"],
  accepted: ["قبل طلب متابعتك", "accepted your follow request"],
  like: ["أعجبه منشورك", "liked your post"],
  comment: ["علّق على منشورك", "commented on your post"],
};

/** A signature only this server can make, good for declining one call. */
async function signCall(id: string, secret: string) {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", key, enc.encode(`decline:${id}`)));
  return Array.from(sig, (x) => x.toString(16).padStart(2, "0")).join("");
}
/** The caller's picture, and a way to decline without opening the app. */
async function callExtras(id: string, secret: string) {
  if (!UUID.test(id)) return {};
  try {
    const [k] = await rows(`social_calls?id=eq.${id}&select=caller_id`);
    const [who] = k ? await rows(`social_profiles?user_id=eq.${k.caller_id}&select=avatar_url`) : [];
    return { icon: who?.avatar_url || undefined, decline: { url: `${URL_}/functions/v1/social`, call: id, token: await signCall(id, secret) } };
  } catch { return {}; }
}
async function decline(b: any) {
  const id = String(b.call), given = String(b.token);
  if (!UUID.test(id)) return json({ error: "bad" }, 400);
  const right = await signCall(id, (await vapid()).privateKey);
  let diff = given.length ^ right.length;
  for (let i = 0; i < right.length; i++) diff |= right.charCodeAt(i) ^ given.charCodeAt(i);
  if (diff) return json({ error: "denied" }, 403);
  const r = await db("rpc/social_call_decline", { method: "POST", body: JSON.stringify({ p_call: id }) });
  return json({ ok: r.ok }, r.ok ? 200 : 500);
}

/** What a new message says, and its sender's picture. A stranger's request shows no text; a spoiler stays hidden. */
async function words(b: any) {
  const chat = /^chat-([0-9a-f-]{36})$/.exec(String(b.tag))?.[1];
  if (!chat || b.what === "dm_request" || !TEXT[b.what]) return null;
  try {
    const [m] = await rows(`social_messages?chat_id=eq.${chat}&sender_id=neq.${b.user_id}&kind=eq.${b.what}&deleted_at=is.null&select=body,media,sender_id&order=created_at.desc&limit=1`);
    if (!m) return null;
    const [who] = await rows(`social_profiles?user_id=eq.${m.sender_id}&select=avatar_url,display_name`);
    const line = (en: boolean) => {
      const text = readInvite(m.body) ? (en ? "Invitation to watch together" : "دعوة للمشاهدة معا") : plainText(m.body).trim() || (b.what === "work" ? String(m.media?.title || "") : "");
      const said = text.length > 300 ? `${text.slice(0, 299)}…` : text;
      return said && b.group ? `${who?.display_name || b.name}: ${said}` : said;
    };
    return { icon: who?.avatar_url || undefined, line };
  } catch { return null; }
}

async function push(b: any) {
  const text = TEXT[b.what];
  if (!text || !UUID.test(String(b.user_id))) return json({ error: "bad" }, 400);
  const devices = await rows(`social_push?user_id=eq.${b.user_id}&select=endpoint,p256dh,auth,lang`);
  if (!devices.length) return json({ sent: 0 });
  const keys = await vapid();
  const call = b.what.startsWith("call_");
  const done = b.what === "answered" || b.what === "declined"; // stop ringing here too
  const ringing = call ? await callExtras(String(b.tag).slice(5), keys.privateKey) : {};
  const said = await words(b);
  let sent = 0;
  await Promise.all(devices.map(async (d: any) => {
    const payload = JSON.stringify({ title: said && b.group ? b.group : (b.name || "My Zord") + (b.group ? ` · ${b.group}` : ""), body: said?.line(d.lang === "en") || text[d.lang === "en" ? 1 : 0], icon: said?.icon, path: b.path, tag: b.tag, call, done, lang: d.lang, ...ringing });
    try {
      await webpush.sendNotification({ endpoint: d.endpoint, keys: { p256dh: d.p256dh, auth: d.auth } }, payload, {
        vapidDetails: { subject: ORIGINS[0], ...keys }, TTL: call || done ? 40 : 86400, urgency: call || done || String(b.tag).startsWith("chat-") ? "high" : "normal", timeout: 8000 });
      sent += 1;
    } catch (e: any) { // the browser dropped this subscription
      if (e?.statusCode === 404 || e?.statusCode === 410) await db(`social_push?endpoint=eq.${encodeURIComponent(d.endpoint)}`, { method: "DELETE" });
    }
  }));
  return json({ sent });
}

async function ice() {
  const s = await secrets("turn_key_id", "turn_key_token");
  if (s.turn_key_id && s.turn_key_token) {
    try {
      const r = await fetch(`https://rtc.live.cloudflare.com/v1/turn/keys/${s.turn_key_id}/credentials/generate-ice-servers`, {
        method: "POST", headers: { Authorization: `Bearer ${s.turn_key_token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ ttl: 14400 }), signal: AbortSignal.timeout(2000) });
      const out = r.ok ? await r.json() : null;
      if (Array.isArray(out?.iceServers)) return json({ iceServers: out.iceServers, relay: true });
    } catch { /* STUN still helps */ }
  }
  return json({ iceServers: STUN, relay: false });
}

Deno.serve(async (req) => {
  const res = await answer(req);
  const from = req.headers.get("origin") || "";
  res.headers.set("Access-Control-Allow-Origin", ORIGINS.includes(from) ? from : ORIGINS[0]);
  return res;
});

async function answer(req: Request): Promise<Response> {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  if (req.method !== "POST") return json({ error: "method" }, 405);
  let b: any;
  try { b = await req.json(); } catch { return json({ error: "bad" }, 400); }
  try {
    if (b.action === "push") {
      const { cron_secret } = await secrets("cron_secret");
      if (!cron_secret || req.headers.get("x-cron-secret") !== cron_secret) return json({ error: "denied" }, 403);
      return await push(b);
    }
    if (b.action === "decline") return await decline(b);
    if (!(await member(req))) return json({ error: "denied" }, 401);
    if (b.action === "ice") return await ice();
    if (b.action === "key") return json({ publicKey: (await vapid()).publicKey });
    return json({ error: "bad" }, 400);
  } catch (e) {
    console.error("social", String(e));
    return json({ error: "server" }, 500);
  }
}
