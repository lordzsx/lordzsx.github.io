// My Zord release notifier. Runs from the database scheduler (pg_cron, every
// 15 min) with the x-cron-secret header.
//  - New anime episodes (AniList airing schedule)  -> Discord anime channel + Telegram "My Zord"
//  - New manga / manhwa / manhua chapters (MangaDex, English, linked to MAL)
//                                                  -> Discord manga channel + Telegram "My Zord"
//  - New articles from the Zord News feed (data/news.json)
//                                                  -> Telegram + Discord + WhatsApp (anime/manga news only, with image)
//  - {"action":"announce", ...}                    -> Discord notifier + Telegram "My Zord" + WhatsApp channel
//  WhatsApp posts are queued in the `whatsapp` function, which paces and sends them.
//  - {"action":"dry"}                              -> report what would be sent, send nothing
//
// Telegram: there is ONE channel now ("My Zord", formerly the manga channel).
// Anime, manga and news all go there, and every post starts with a clear type
// label (أنمي / مانجا / مانهوا / مانها / خبر) plus a matching hashtag so the
// channel can be filtered by type.
//
// Each release is stored once in release_events (unique release_identifier),
// so nothing is posted twice; every delivery attempt is logged in notification_log.
// News articles are de-duplicated by URL in news_posts.
//
// Accuracy/reliability notes:
//  - Every outbound fetch has a hard timeout so one slow host can't eat the
//    cron's time budget and silently cancel the rest of the run.
//  - Both Discord and Telegram senders retry on 429 (rate limit) and on a
//    transient network failure before being counted as failed.
//  - Existing works are refreshed (status, latest number, cover, title) on
//    every sighting, not just set once at creation.
//  - Only RELEASING-status media are posted as new episodes/chapters.
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { announcementImage, buildAnnouncementPost, buildNewsPost, newsImage, newsPriority } from "./whatsappFormat.js";

const SB = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const SITE = Deno.env.get("SITE_URL") || "https://lordzsx.github.io";
const WINDOW_SEC = 40 * 60;
const MAX_MANGA_POSTS = 15;
const MAX_NEWS_POSTS = 8;
const NEWS_MAX_AGE_MS = 24 * 60 * 60 * 1000;
const NEWS_LOOKUP_BATCH = 25;
// The platform stops a run after about 150 s; the rest waits for the next one.
const NEWS_TIME_BUDGET_MS = 90 * 1000;
const FETCH_TIMEOUT_MS = 10000;
const COLORS = { anime: 0x8b5cf6, manga: 0xdc2626, manhwa: 0x2563eb, manhua: 0xd97706, notify: 0xdc2626 };
const KIND_AR: Record<string, string> = { anime: "أنمي", manga: "مانجا", manhwa: "مانهوا", manhua: "مانها", news: "خبر" };
const KIND_ICON: Record<string, string> = { anime: "🎬", manga: "📖", manhwa: "📖", manhua: "📖", news: "📰" };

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
function withTimeout(ms = FETCH_TIMEOUT_MS) {
  return AbortSignal.timeout(ms);
}

const titleOf = (m: any) => m.title?.english || m.title?.romaji || "Untitled";
const statusAr = (s: string) => s === "RELEASING" ? "مستمر" : s === "FINISHED" ? "منتهي" : s === "NOT_YET_RELEASED" ? "قريباً" : s === "HIATUS" ? "متوقف" : "متخلى عنه";
const kindOf = (m: any) => m.type === "ANIME" ? "anime" : m.countryOfOrigin === "KR" ? "manhwa" : (m.countryOfOrigin === "CN" || m.countryOfOrigin === "TW") ? "manhua" : "manga";
const fmtNum = (n: number) => String(n);

async function anilist(query: string, variables: Record<string, unknown>) {
  const r = await fetch("https://graphql.anilist.co", { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify({ query, variables }), signal: withTimeout() });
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
  return out.filter((a) => a.media && !a.media.isAdult && a.media.idMal && a.media.status === "RELEASING");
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
  const r = await fetch(url, { headers: { "User-Agent": "MyZord/2.0 (+https://lordzsx.github.io)" }, signal: withTimeout() });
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
  const q = `query($ids:[Int]){ Page(perPage:50){ media(idMal_in:$ids, type:MANGA){ ${MEDIA} } } }`;
  const media = (await anilist(q, { ids: list.slice(0, 50).map((x) => x.mal) }))?.Page?.media || [];
  const byMal = new Map(media.filter((m: any) => !m.isAdult && m.status === "RELEASING").map((m: any) => [m.idMal, m]));
  return list.filter((x) => byMal.has(x.mal)).map((x) => ({ ...x, media: byMal.get(x.mal) }));
}

async function workId(m: any): Promise<string | null> {
  const mal = String(m.idMal);
  const kind = kindOf(m);
  const types = kind === "anime" ? ["anime"] : ["manga", "manhwa", "manhua"];
  const fresh = {
    display_title: titleOf(m),
    cover_image_url: m.coverImage?.extraLarge || m.coverImage?.large || null,
    release_status: statusAr(m.status),
    latest_official_number: kind === "anime" ? (m.episodes ?? null) : (m.chapters ?? null),
  };
  const { data: found } = await SB.from("works").select("id").eq("mal_id", mal).in("content_type", types).limit(1).maybeSingle();
  if (found) {
    await SB.from("works").update(fresh).eq("id", found.id);
    return found.id;
  }
  const { data, error } = await SB.from("works").insert({
    content_type: kind, mal_id: mal, anilist_id: String(m.id), ...fresh,
    description_en: m.description ? String(m.description).replace(/<[^>]+>/g, "").slice(0, 2000) : null,
  }).select("id").single();
  return error ? null : data.id;
}

async function postDiscord(hook: string, embed: Record<string, unknown>) {
  if (!hook) return false;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const r = await fetch(hook, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ username: "My Zord", avatar_url: `${SITE}/icon-512.png`, embeds: [embed] }), signal: withTimeout() });
      if (r.ok) return true;
      if (r.status === 429) { const w = Number((await r.json().catch(() => ({})))?.retry_after || 2); await new Promise((s) => setTimeout(s, Math.min(w, 10) * 1000)); continue; }
      if (r.status >= 500 && attempt < 2) { await new Promise((s) => setTimeout(s, 1500)); continue; }
      return false;
    } catch {
      if (attempt < 2) { await new Promise((s) => setTimeout(s, 1500)); continue; }
      return false;
    }
  }
  return false;
}

async function postTelegram(token: string, chat: string, photo: string | undefined, caption: string) {
  if (!token || !chat) return false;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const r = await fetch(`https://api.telegram.org/bot${token}/${photo ? "sendPhoto" : "sendMessage"}`, {
        method: "POST", headers: { "Content-Type": "application/json" }, signal: withTimeout(),
        body: JSON.stringify(photo ? { chat_id: chat, photo, caption: caption.slice(0, 1024), parse_mode: "HTML" } : { chat_id: chat, text: caption, parse_mode: "HTML" }),
      });
      if (r.ok) return true;
      if (r.status === 429) { const w = Number((await r.json().catch(() => ({})))?.parameters?.retry_after || 2); await new Promise((s) => setTimeout(s, Math.min(w, 10) * 1000)); continue; }
      // A bad/unreachable photo URL: fall back to a plain text post once
      if (r.status === 400 && photo) { photo = undefined; continue; }
      if (r.status >= 500 && attempt < 2) { await new Promise((s) => setTimeout(s, 1500)); continue; }
      return false;
    } catch {
      if (attempt < 2) { await new Promise((s) => setTimeout(s, 1500)); continue; }
      return false;
    }
  }
  return false;
}

const esc = (s: string) => String(s || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

// Every Telegram post starts with its type, e.g. "🎬 أنمي" or "📖 مانهوا",
// and ends with a hashtag (#أنمي, #مانجا, ...) so the channel can be filtered.
function tgCaption(kind: string, title: string, line: string, link: string, linkText = "افتح في My Zord") {
  const label = KIND_AR[kind] || kind;
  return `${KIND_ICON[kind] || "•"} <b>${label}</b>\n\n<b>${esc(title)}</b>\n${esc(line)}\n\n<a href="${link}">${linkText}</a>\n\n#${label.replace(/\s+/g, "_")} #MyZord`;
}

// ── News feed (Zord News, refreshed by GitHub Actions every 3 hours) ──
async function newsToPost(dry: boolean) {
  const r = await fetch(`${SITE}/data/news.json?v=${Date.now()}`, { signal: withTimeout() });
  if (!r.ok) throw new Error(`news ${r.status}`);
  const articles: any[] = ((await r.json())?.articles || []).filter((a: any) => a?.source_url && a?.headline && a?.image_url && (a.category === "أنمي" || a.category === "مانغا"));
  if (!articles.length) return [];
  const urls = articles.map((a) => a.source_url);
  // The URLs travel in the request's query string, so look them up in small
  // batches: the whole feed at once is too long and the request is rejected.
  const seenSet = new Set<string>();
  for (let i = 0; i < urls.length; i += NEWS_LOOKUP_BATCH) {
    const { data: seen, error } = await SB.from("news_posts").select("url").in("url", urls.slice(i, i + NEWS_LOOKUP_BATCH));
    if (error) throw new Error(`news_posts: ${error.message}`);
    for (const row of seen || []) seenSet.add(row.url);
  }
  // First run ever: mark the whole current feed as seen so the channel is not
  // flooded with old articles — only articles that appear after today get posted.
  const { count } = await SB.from("news_posts").select("url", { count: "exact", head: true });
  if (!count) {
    if (!dry) await SB.from("news_posts").upsert(urls.map((url) => ({ url, posted: false })), { onConflict: "url", ignoreDuplicates: true });
    return [];
  }
  // After an outage, mark old unseen articles as seen instead of flooding the
  // channels with them; only the last day's news is posted.
  const unseen = articles.filter((a) => !seenSet.has(a.source_url));
  const cutoff = Date.now() - NEWS_MAX_AGE_MS;
  const isStale = (a: any) => Date.parse(a.published_at || "") < cutoff;
  const stale = unseen.filter(isStale);
  if (stale.length && !dry) {
    const { error } = await SB.from("news_posts").upsert(stale.map((a) => ({ url: a.source_url, posted: false })), { onConflict: "url", ignoreDuplicates: true });
    if (error) throw new Error(`news_posts: ${error.message}`);
  }
  return unseen
    .filter((a) => !isStale(a))
    .sort((a, b) => String(a.published_at || "").localeCompare(String(b.published_at || ""))); // oldest first
}

/** Hands posts to the WhatsApp queue. Called with none, it moves the queue on. */
async function queueWhatsApp(cron: string, posts: unknown[]) {
  try {
    const r = await fetch(`${Deno.env.get("SUPABASE_URL")}/functions/v1/whatsapp`, {
      method: "POST", headers: { "Content-Type": "application/json", "x-cron-secret": cron },
      body: JSON.stringify({ action: "enqueue", posts }), signal: withTimeout(20000),
    });
    if (!r.ok) throw new Error(`whatsapp ${r.status}`);
    return await r.json();
  } catch (e) {
    console.warn("whatsapp", String(e));
    return { linked: false, queued: 0, error: String(e) };
  }
}

Deno.serve(async (req) => {
  const startedAt = Date.now();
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
  // One Telegram channel for everything ("My Zord" — the former manga channel).
  const tg = {
    token: await secret("TELEGRAM_BOT_TOKEN", "telegram_bot_token"),
    chat: (await secret("TELEGRAM_CHAT_ID", "telegram_chat_id")) || (await secret("TELEGRAM_MANGA_CHAT_ID", "telegram_manga_chat_id")),
  };

  // ── App update announcement ──
  if (body.action === "announce") {
    const title = String(body.title || "تحديث جديد لـ My Zord").slice(0, 200);
    const lines = (Array.isArray(body.lines) ? body.lines : []).map((l: unknown) => String(l).slice(0, 300)).slice(0, 15);
    const text = lines.map((l: string) => `• ${l}`).join("\n").slice(0, 3800);
    const d = await postDiscord(hooks.notify, { title, url: SITE, color: COLORS.notify, description: text, thumbnail: { url: `${SITE}/icon-512.png` }, footer: { text: "My Zord • التحديثات" }, timestamp: new Date().toISOString() });
    const t = await postTelegram(tg.token, tg.chat, undefined, `📢 <b>تحديث</b>\n\n<b>${esc(title)}</b>\n\n${esc(text)}\n\n${SITE}\n\n#تحديث #MyZord`);
    const wa = (await queueWhatsApp(cron, [{ kind: "announcement", text: buildAnnouncementPost({ kind: "update", title, lines }, SITE), image_url: announcementImage("update", SITE) }])).queued > 0;
    return json({ ok: d || t || wa, discord: d, telegram: t, whatsapp: wa });
  }

  const dry = body.action === "dry";
  const report: any = {
    ok: true,
    anime: { found: 0, new: 0, sent: 0 },
    manga: { found: 0, new: 0, sent: 0, error: null },
    news: { found: 0, sent: 0, whatsapp_queued: 0, whatsapp_linked: false, error: null },
    channels: { discord_anime: !!hooks.anime, discord_manga: !!hooks.manga, discord_notify: !!hooks.notify, telegram_bot: !!tg.token, telegram_channel: !!tg.chat },
  };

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
    try { t = await postTelegram(tg.token, tg.chat, m.coverImage?.extraLarge || m.coverImage?.large, tgCaption("anime", titleOf(m), line, link)); } catch (e) { err += `telegram: ${e}`; }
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
    const line = `الفصل ${fmtNum(c.chapter)} متاح الآن`;
    let d = false, t = false, err = "";
    try { d = await postDiscord(hooks.manga, { title: titleOf(m), url: link, color: (COLORS as any)[kind], description: `${line} • ${KIND_AR[kind]}`, image: { url: m.coverImage?.extraLarge || m.coverImage?.large }, footer: { text: `My Zord • ${KIND_AR[kind]}` }, timestamp: c.at || new Date().toISOString() }); } catch (e) { err += `discord: ${e} `; }
    try { t = await postTelegram(tg.token, tg.chat, m.coverImage?.extraLarge || m.coverImage?.large, tgCaption(kind, titleOf(m), line, link)); } catch (e) { err += `telegram: ${e}`; }
    if (d || t) report.manga.sent++;
    await SB.from("notification_log").insert({ release_event_id: ev.id, sent_to_discord: d, sent_to_telegram: t, sent_push: false, status: d || t ? "sent" : "failed", error: err || null, sent_at: new Date().toISOString() });
    await new Promise((r) => setTimeout(r, 400));
  }

  // ── News (Telegram, then Discord and WhatsApp) ──
  let news: any[] = [];
  try { news = await newsToPost(dry); } catch (e) { report.news.error = String(e); }
  report.news.found = news.length;
  if (dry) report.news.sample = news.slice(0, 3).map((a) => a.headline);
  const forWhatsApp: unknown[] = [];
  for (const a of dry ? [] : news.slice(0, MAX_NEWS_POSTS)) {
    if (Date.now() - startedAt > NEWS_TIME_BUDGET_MS) break;
    // Claim the URL first so a parallel run can never post it twice
    const { error } = await SB.from("news_posts").insert({ url: a.source_url, posted: false });
    if (error) continue;
    const summary = String(a.summary || "").slice(0, 600);
    const cat = a.category ? ` • ${a.category}` : "";
    const caption = `📰 <b>خبر${esc(cat)}</b>\n\n<b>${esc(a.headline)}</b>\n\n${esc(summary)}\n\n${a.work?.malId ? `<a href="${SITE}/discover/${a.work.type}/${a.work.malId}">${esc(a.work.title)}</a> • ` : ""}<a href="${esc(a.source_url)}">${esc(a.source_name || "المصدر")}</a>\n\n#خبر #MyZord`;
    const ok = await postTelegram(tg.token, tg.chat, a.image_url, caption);
    if (ok) { try { await postDiscord(hooks.notify, { title: a.headline, url: a.work?.malId ? `${SITE}/discover/${a.work.type}/${a.work.malId}` : a.source_url, color: COLORS.notify, description: summary, image: { url: a.image_url }, footer: { text: `My Zord • ${a.category}` } }); } catch { /* ignore */ } }
    if (ok) forWhatsApp.push({ kind: "news", text: buildNewsPost(a, SITE), image_url: await newsImage(a), priority: newsPriority(a) });
    await SB.from("news_posts").update({ posted: ok, posted_at: new Date().toISOString() }).eq("url", a.source_url);
    if (ok) report.news.sent++;
    await new Promise((r) => setTimeout(r, 400));
  }
  if (!dry) {
    const wa = await queueWhatsApp(cron, forWhatsApp);
    report.news.whatsapp_queued = wa.queued;
    report.news.whatsapp_linked = wa.linked;
  }
  if (!dry) console.log("news", JSON.stringify(report.news));
  return json(report);
});
