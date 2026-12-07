// My Zord release notifier. Runs from the database scheduler (pg_cron, every
// 15 min) with the x-cron-secret header.
//  - New anime episodes (AniList airing schedule)  -> Discord anime channel (+ Telegram if set)
//  - New manga / manhwa / manhua chapters (MangaDex, English, linked to MAL)
//                                                  -> Discord manga channel (+ Telegram if set)
//  - {"action":"announce", ...}                    -> Discord notifier channel (app updates)
//  - {"action":"dry"}                              -> report what would be sent, send nothing
// Each release is stored once in release_events (unique release_identifier),
// so nothing is posted twice; every delivery attempt is logged in notification_log.
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";

const SB = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const SITE = Deno.env.get("SITE_URL") || "https://lordzsx.github.io";
const WINDOW_SEC = 40 * 60;
const MAX_MANGA_POSTS = 15;
const COLORS = { anime: 0x8b5cf6, manga: 0xdc2626, manhwa: 0x2563eb, manhua: 0xd97706, notify: 0xdc2626 };
const KIND_AR: Record<string, string> = { manga: "مانجا", manhwa: "مانهوا", manhua: "مانها" };

const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { "Content-Type": "application/json" } });

// Secrets: Edge Function env first, then the private app_secrets table (service role only)
let secretRows: Record<string, string> | null = null;
async function secret(envName: string, rowName: string): Promise<string> {
  const env = Deno.env.get(envName);
  if (env) return env;
  if (!secretRows) {
    const { data } = await SB.from("app_secrets").select("name,value");
    secretRows = Object.fromEntries((data || []).map((r: any) => [r.name, r.value]));
  }
  return secretRows[rowName] || "";
}
function sameString(a: string, b: string) {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

const titleOf = (m: any) => m.title?.english || m.title?.romaji || "Untitled";
const statusAr = (s: string) => s === "RELEASING" ? "مستمر" : s === "FINISHED" ? "منتهي" : s === "NOT_YET_RELEASED" ? "قريباً" : s === "HIATUS" ? "متوقف" : "متخلى عنه";
const kindOf = (m: any) => m.type === "ANIME" ? "anime" : m.countryOfOrigin === "KR" ? "manhwa" : (m.countryOfOrigin === "CN" || m.countryOfOrigin === "TW") ? "manhua" : "manga";
const fmtNum = (n: number) => Number.isInteger(n) ? String(n) : String(n);

async function anilist(query: string, variables: Record<string, unknown>) {
  const r = await fetch("https://graphql.anilist.co", { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify({ query, variables }) });
  if (!r.ok) throw new Error(`AniList ${r.status}`);
  return (await r.json())?.data;
}

const MEDIA = `id idMal isAdult type countryOfOrigin format status episodes chapters title{ romaji english } coverImage{ extraLarge large } description(asHtml:false)`;

async function airedRecently() {
  const now = Math.floor(Date.now() / 1000);
  const q = `query($from:Int,$to:Int,$page:Int){ Page(page:$page, perPage:50){ pageInfo{ hasNextPage } airingSchedules(airingAt_greater:$from, airingAt_lesser:$to, sort:[TIME]){ episode airingAt media{ ${MEDIA} } } } }`;
  const out: any[] = [];
  for (let page = 1; page <= 4; page++) {
    const d = await anilist(q, { from: now - WINDOW_SEC, to: now, page });
    out.push(...(d?.Page?.airingSchedules || []));
    if (!d?.Page?.pageInfo?.hasNextPage) break;
  }
  return out.filter((a) => a.media && !a.media.isAdult && a.media.idMal);
}

// Latest English chapters from MangaDex that link to a MAL entry; newest chapter per work.
async function chaptersRecently() {
  const since = new Date(Date.now() - WINDOW_SEC * 1000).toISOString().slice(0, 19);
  const qs = new URLSearchParams();
  qs.set("limit", "100");
  qs.append("translatedLanguage[]", "en");
  qs.set("order[publishAt]", "desc");
  qs.append("includes[]", "manga");
  qs.append("contentRating[]", "safe");
  qs.append("contentRating[]", "suggestive");
  qs.set("publishAtSince", since);
  const url = `https://api.mangadex.org/chapter?${qs}`;
  const r = await fetch(url, { headers: { "User-Agent": "MyZord/2.0 (+https://lordzsx.github.io)" } });
  if (!r.ok) throw new Error(`MangaDex ${r.status}: ${(await r.text()).slice(0, 200)}`);
  const d = await r.json();
  const best = new Map<number, { mal: number; chapter: number; mdx: string; at: string }>();
  for (const ch of d?.data || []) {
    const num = parseFloat(ch.attributes?.chapter);
    if (!isFinite(num)) continue;
    const manga = (ch.relationships || []).find((x: any) => x.type === "manga");
    const mal = parseInt(manga?.attributes?.links?.mal);
    if (!mal) continue;
    const prev = best.get(mal);
    if (!prev || num > prev.chapter) best.set(mal, { mal, chapter: num, mdx: ch.id, at: ch.attributes?.publishAt });
  }
  const list = [...best.values()];
  if (!list.length) return [];
  // Covers, titles, kind and adult filter from AniList in one call
  const q = `query($ids:[Int]){ Page(perPage:50){ media(idMal_in:$ids, type:MANGA){ ${MEDIA} } } }`;
  const media = (await anilist(q, { ids: list.slice(0, 50).map((x) => x.mal) }))?.Page?.media || [];
  const byMal = new Map(media.filter((m: any) => !m.isAdult).map((m: any) => [m.idMal, m]));
  return list.filter((x) => byMal.has(x.mal)).map((x) => ({ ...x, media: byMal.get(x.mal) }));
}

async function workId(m: any): Promise<string | null> {
  const mal = String(m.idMal);
  const kind = kindOf(m);
  const types = kind === "anime" ? ["anime"] : ["manga", "manhwa", "manhua"];
  const { data: found } = await SB.from("works").select("id").eq("mal_id", mal).in("content_type", types).limit(1).maybeSingle();
  if (found) return found.id;
  const { data, error } = await SB.from("works").insert({
    content_type: kind, display_title: titleOf(m), mal_id: mal, anilist_id: String(m.id),
    cover_image_url: m.coverImage?.extraLarge || m.coverImage?.large || null,
    release_status: statusAr(m.status),
    description_en: m.description ? String(m.description).replace(/<[^>]+>/g, "").slice(0, 2000) : null,
  }).select("id").single();
  return error ? null : data.id;
}

async function postDiscord(hook: string, embed: Record<string, unknown>) {
  if (!hook) return false;
  for (let attempt = 0; attempt < 2; attempt++) {
    const r = await fetch(hook, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ username: "My Zord", avatar_url: `${SITE}/icon-512.png`, embeds: [embed] }) });
    if (r.ok) return true;
    if (r.status === 429) { const w = Number((await r.json().catch(() => ({})))?.retry_after || 2); await new Promise((s) => setTimeout(s, Math.min(w, 10) * 1000)); continue; }
    return false;
  }
  return false;
}

async function postTelegram(token: string, chat: string, photo: string | undefined, caption: string) {
  if (!token || !chat) return false;
  const r = await fetch(`https://api.telegram.org/bot${token}/${photo ? "sendPhoto" : "sendMessage"}`, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify(photo ? { chat_id: chat, photo, caption, parse_mode: "HTML" } : { chat_id: chat, text: caption, parse_mode: "HTML" }),
  });
  return r.ok;
}

const esc = (s: string) => s.replace(/[<>&]/g, "");

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);
  const cron = await secret("CRON_SECRET", "cron_secret");
  const given = req.headers.get("x-cron-secret") || "";
  if (!cron || !sameString(given, cron)) return json({ error: "forbidden" }, 403);

  let body: any = {};
  try { body = await req.json(); } catch { /* scheduler sends {} */ }

  const hooks = {
    anime: await secret("DISCORD_ANIME_WEBHOOK", "discord_anime_webhook"),
    manga: await secret("DISCORD_MANGA_WEBHOOK", "discord_manga_webhook"),
    notify: await secret("DISCORD_NOTIFIER_WEBHOOK", "discord_notifier_webhook"),
  };
  const tg = {
    token: await secret("TELEGRAM_BOT_TOKEN", "telegram_bot_token"),
    anime: await secret("TELEGRAM_ANIME_CHAT_ID", "telegram_anime_chat_id"),
    manga: await secret("TELEGRAM_MANGA_CHAT_ID", "telegram_manga_chat_id"),
    notify: await secret("TELEGRAM_NOTIFIER_CHAT_ID", "telegram_notifier_chat_id"),
  };

  // ── App update announcement ──
  if (body.action === "announce") {
    const title = String(body.title || "تحديث جديد لـ My Zord").slice(0, 200);
    const lines = (Array.isArray(body.lines) ? body.lines : []).map((l: unknown) => String(l).slice(0, 300)).slice(0, 15);
    const text = lines.map((l: string) => `• ${l}`).join("\n").slice(0, 3800);
    const d = await postDiscord(hooks.notify, { title, url: SITE, color: COLORS.notify, description: text, thumbnail: { url: `${SITE}/icon-512.png` }, footer: { text: "My Zord • التحديثات" }, timestamp: new Date().toISOString() });
    const t = await postTelegram(tg.token, tg.notify, undefined, `<b>${esc(title)}</b>\n\n${esc(text)}\n\n${SITE}`);
    return json({ ok: d || t, discord: d, telegram: t });
  }

  const dry = body.action === "dry";
  const report: any = { ok: true, anime: { found: 0, new: 0, sent: 0 }, manga: { found: 0, new: 0, sent: 0, error: null }, channels: { discord_anime: !!hooks.anime, discord_manga: !!hooks.manga, telegram: !!tg.token } };

  // ── Anime episodes ──
  let aired: any[] = [];
  try { aired = await airedRecently(); } catch (e) { report.anime.error = String(e); }
  report.anime.found = aired.length;
  if (dry) report.anime.sample = aired.slice(0, 3).map((a) => `${titleOf(a.media)} ep ${a.episode}`);
  for (const a of dry ? [] : aired) {
    const wid = await workId(a.media);
    if (!wid) continue;
    const { data: ev, error } = await SB.from("release_events")
      .insert({ work_id: wid, content_type: "episode", number: a.episode, release_identifier: `anime:${a.media.idMal}:ep:${a.episode}`, source: "anilist", detected_at: new Date().toISOString() })
      .select("id").single();
    if (error) continue; // already handled
    report.anime.new++;
    const m = a.media, link = `${SITE}/discover/anime/${m.idMal}`;
    const line = `الحلقة ${a.episode}${m.episodes ? ` من ${m.episodes}` : ""} متاحة الآن`;
    let d = false, t = false, err = "";
    try { d = await postDiscord(hooks.anime, { title: titleOf(m), url: link, color: COLORS.anime, description: line, image: { url: m.coverImage?.extraLarge || m.coverImage?.large }, footer: { text: "My Zord • أنمي" }, timestamp: new Date(a.airingAt * 1000).toISOString() }); } catch (e) { err += `discord: ${e} `; }
    try { t = await postTelegram(tg.token, tg.anime, m.coverImage?.extraLarge || m.coverImage?.large, `<b>${esc(titleOf(m))}</b>\n${line}\n\n<a href="${link}">افتح في My Zord</a>`); } catch (e) { err += `telegram: ${e}`; }
    if (d || t) report.anime.sent++;
    await SB.from("notification_log").insert({ release_event_id: ev.id, sent_to_discord: d, sent_to_telegram: t, sent_push: false, status: d || t ? "sent" : "failed", error: err || null, sent_at: new Date().toISOString() });
    await new Promise((r) => setTimeout(r, 400));
  }

  // ── Manga / manhwa / manhua chapters ──
  let chapters: any[] = [];
  try { chapters = await chaptersRecently(); } catch (e) { report.manga.error = String(e); }
  report.manga.found = chapters.length;
  if (dry) report.manga.sample = chapters.slice(0, 5).map((c) => `${titleOf(c.media)} [${kindOf(c.media)}] ch ${c.chapter}`);
  let posted = 0;
  for (const c of dry ? [] : chapters) {
    if (posted >= MAX_MANGA_POSTS) break;
    const m = c.media, kind = kindOf(m);
    const wid = await workId(m);
    if (!wid) continue;
    const { data: ev, error } = await SB.from("release_events")
      .insert({ work_id: wid, content_type: "chapter", number: c.chapter, release_identifier: `manga:${m.idMal}:ch:${c.chapter}`, source: "mangadex", detected_at: new Date().toISOString() })
      .select("id").single();
    if (error) continue;
    report.manga.new++;
    posted++;
    const link = `${SITE}/discover/manga/${m.idMal}`;
    const line = `الفصل ${fmtNum(c.chapter)} متاح الآن • ${KIND_AR[kind]}`;
    let d = false, t = false, err = "";
    try { d = await postDiscord(hooks.manga, { title: titleOf(m), url: link, color: (COLORS as any)[kind], description: line, image: { url: m.coverImage?.extraLarge || m.coverImage?.large }, footer: { text: `My Zord • ${KIND_AR[kind]}` }, timestamp: c.at || new Date().toISOString() }); } catch (e) { err += `discord: ${e} `; }
    try { t = await postTelegram(tg.token, tg.manga, m.coverImage?.extraLarge || m.coverImage?.large, `<b>${esc(titleOf(m))}</b>\n${line}\n\n<a href="${link}">افتح في My Zord</a>`); } catch (e) { err += `telegram: ${e}`; }
    if (d || t) report.manga.sent++;
    await SB.from("notification_log").insert({ release_event_id: ev.id, sent_to_discord: d, sent_to_telegram: t, sent_push: false, status: d || t ? "sent" : "failed", error: err || null, sent_at: new Date().toISOString() });
    await new Promise((r) => setTimeout(r, 400));
  }
  return json(report);
});
