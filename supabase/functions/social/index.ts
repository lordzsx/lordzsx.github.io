// Server side of the social page. Three actions:
//   ice   signed-in member   servers that help two devices find each other for a call
//   key   signed-in member   the public key a browser needs to receive notifications
//   decline  whoever holds the notification of that call: the signature in it proves so
//   reply, read  whoever holds the notification of that chat: signed for one member, one chat, two days
//   ring  the caller         ring the other side's devices now, without the database's queue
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

/** The database sends its requests in turn, and a slow one can hold a call back until it is over. So the caller's page asks too. */
async function ringNow(caller: string, id: string) {
  if (!UUID.test(id)) return json({ error: "bad" }, 400);
  const [k] = await rows(`social_calls?id=eq.${id}&caller_id=eq.${caller}&status=eq.ringing&select=chat_id,callee_id,kind`);
  if (!k) return json({ error: "denied" }, 403);
  const [who] = await rows(`social_profiles?user_id=eq.${caller}&select=display_name`);
  return await push({ user_id: k.callee_id, what: `call_${k.kind}`, path: `/social/chat/${k.chat_id}?call=${id}`, tag: `call-${id}`, name: who?.display_name });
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

/** A signature only this server can make. */
async function sign(what: string, secret: string) {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", key, enc.encode(what)));
  return Array.from(sig, (x) => x.toString(16).padStart(2, "0")).join("");
}
function same(given: string, right: string) {
  let diff = given.length ^ right.length;
  for (let i = 0; i < right.length; i++) diff |= right.charCodeAt(i) ^ given.charCodeAt(i);
  return diff === 0;
}
const signCall = (id: string, secret: string) => sign(`decline:${id}`, secret);
const CHAT = /^chat-([0-9a-f-]{36})$/;
/** Lets one member answer one chat, or mark it as read, from its notification. */
async function chatPass(b: any, secret: string) {
  const chat = CHAT.exec(String(b.tag))?.[1];
  if (!chat || b.what === "dm_request") return undefined; // a stranger is accepted in the app first
  const until = Date.now() + 2 * 86400_000;
  return { url: `${URL_}/functions/v1/social`, user: b.user_id, chat, until, token: await sign(`chat:${b.user_id}:${chat}:${until}`, secret) };
}
/** The member's open pages drop the number, and the other side sees that it was read, unless the member hides that. */
async function tellRead(user: string, chat: string, other: string | null, at: string) {
  try {
    const [s] = other ? await rows(`social_settings?user_id=eq.${user}&select=show_read`) : [];
    const messages = [{ topic: `user:${user}`, event: "read_self", payload: { chat_id: chat }, private: true }];
    if (other && s?.show_read) messages.push({ topic: `user:${other}`, event: "read", payload: { chat_id: chat, at } as any, private: true });
    await fetch(`${URL_}/realtime/v1/api/broadcast`, { method: "POST", headers: { apikey: SRK, Authorization: `Bearer ${SRK}`, "Content-Type": "application/json" }, body: JSON.stringify({ messages }) });
  } catch { /* they see it on the next visit */ }
}
/** The same rules as social_send and social_read, for the member the notification was made for. */
async function fromNotice(b: any) {
  const user = String(b.user), chat = String(b.chat), until = Number(b.until);
  if (!UUID.test(user) || !UUID.test(chat) || !(until > Date.now())) return json({ error: "bad" }, 400);
  if (!same(String(b.token), await sign(`chat:${user}:${chat}:${until}`, (await vapid()).privateKey))) return json({ error: "denied" }, 403);
  const [c] = await rows(`social_chats?id=eq.${chat}&select=user_a,user_b,status,ttl_hours`);
  if (!c || c.status !== "open") return json({ error: "denied" }, 403);
  const side = c.user_a === user ? "read_a" : c.user_b === user ? "read_b" : null;
  if (side) {
    const other = side === "read_a" ? c.user_b : c.user_a;
    const cut = await rows(`social_blocks?blocker_id=in.(${user},${other})&blocked_id=in.(${user},${other})&select=blocker_id&limit=1`);
    if (cut.length) return json({ error: "denied" }, 403);
  } else if (!(await rows(`social_members?chat_id=eq.${chat}&user_id=eq.${user}&select=user_id`)).length) return json({ error: "denied" }, 403);
  const now = new Date().toISOString();
  if (b.action === "read") {
    const r = side ? await db(`social_chats?id=eq.${chat}`, { method: "PATCH", body: JSON.stringify({ [side]: now }) })
      : await db(`social_members?chat_id=eq.${chat}&user_id=eq.${user}`, { method: "PATCH", body: JSON.stringify({ read_at: now }) });
    if (r.ok) await tellRead(user, chat, side && (side === "read_a" ? c.user_b : c.user_a), now);
    return json({ ok: r.ok }, r.ok ? 200 : 500);
  }
  const id = String(b.id), text = String(b.text || "").trim();
  if (!UUID.test(id) || !text || text.length > 4000) return json({ error: "bad" }, 400);
  const lately = await rows(`social_messages?sender_id=eq.${user}&created_at=gt.${new Date(Date.now() - 60_000).toISOString()}&select=id&limit=60`);
  if (lately.length >= 60) return json({ error: "too_fast" }, 429);
  // The table's own trigger tells everyone in the chat and moves what the sender has read.
  const r = await db("social_messages", { method: "POST", body: JSON.stringify({ id, chat_id: chat, sender_id: user, kind: "text", body: text, created_at: now, expires_at: c.ttl_hours ? new Date(Date.now() + c.ttl_hours * 3600_000).toISOString() : null }) });
  if (r.status === 409) { // a second try of one that did arrive
    const [m] = await rows(`social_messages?id=eq.${id}&select=sender_id`);
    return m?.sender_id === user ? json({ ok: true }) : json({ error: "denied" }, 403);
  }
  return json({ ok: r.ok }, r.ok ? 200 : 500);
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
/** Who called in vain, and how: their picture, and the same kind of call to give back. */
async function missedCall(id: string) {
  if (!UUID.test(id)) return {};
  try {
    const [k] = await rows(`social_calls?id=eq.${id}&select=caller_id,kind`);
    const [who] = k ? await rows(`social_profiles?user_id=eq.${k.caller_id}&select=avatar_url`) : [];
    return { icon: who?.avatar_url || undefined, kind: k?.kind };
  } catch { return {}; }
}
async function decline(b: any) {
  const id = String(b.call), given = String(b.token);
  if (!UUID.test(id)) return json({ error: "bad" }, 400);
  if (!same(given, await signCall(id, (await vapid()).privateKey))) return json({ error: "denied" }, 403);
  const r = await db("rpc/social_call_decline", { method: "POST", body: JSON.stringify({ p_call: id }) });
  return json({ ok: r.ok }, r.ok ? 200 : 500);
}

/** What a new message says, and its sender's picture. A stranger's request shows no text; a spoiler stays hidden. */
async function words(b: any) {
  const chat = CHAT.exec(String(b.tag))?.[1];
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
  const call = b.what.startsWith("call_"), callId = String(b.tag).slice(5);
  const [devices, keys, [live]] = await Promise.all([
    rows(`social_push?user_id=eq.${b.user_id}&select=endpoint,p256dh,auth,lang`), vapid(),
    call && UUID.test(callId) ? rows(`social_calls?id=eq.${callId}&select=status`) : [{ status: "ringing" }]]);
  // A word that comes too late must not make a phone ring for a call that is over.
  if (!devices.length || live?.status !== "ringing") return json({ sent: 0 });
  const done = b.what === "answered" || b.what === "declined"; // stop ringing here too
  const [ringing, said, msg, missed] = await Promise.all([
    call ? callExtras(callId, keys.privateKey) : {}, words(b), chatPass(b, keys.privateKey), b.what === "missed_call" ? missedCall(callId) : {}]);
  let sent = 0;
  await Promise.all(devices.map(async (d: any) => {
    const payload = JSON.stringify({ title: said && b.group ? b.group : (b.name || "My Zord") + (b.group ? ` · ${b.group}` : ""), body: said?.line(d.lang === "en") || text[d.lang === "en" ? 1 : 0], icon: said?.icon, path: b.path, tag: b.tag, call, done, lang: d.lang, msg, ...ringing, ...missed });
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
    if (b.action === "reply" || b.action === "read") return await fromNotice(b);
    const me = await member(req);
    if (!me) return json({ error: "denied" }, 401);
    if (b.action === "ring") return await ringNow(me, String(b.call));
    if (b.action === "ice") return await ice();
    if (b.action === "key") return json({ publicKey: (await vapid()).publicKey });
    return json({ error: "bad" }, 400);
  } catch (e) {
    console.error("social", String(e));
    return json({ error: "server" }, 500);
  }
}
