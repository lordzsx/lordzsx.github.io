// My Zord chapter and episode check. Runs from pg_cron every 10 minutes with the
// x-cron-secret header (see 20261230160000_chapter_watch.sql):
//  1. read the chapters MangaDex published since the last runs;
//  2. ask MangaUpdates about the library works that have waited longest;
//  3. keep the newest number of each work in chapter_latest;
//  4. push each new chapter, with the cover, to the devices that follow the work.
// Before all that, it pushes the anime episodes that aired since the last runs
// (AniList's airing schedule) to the devices that follow them, and the reminders
// for those about to air to the devices that asked for one.
//
// GET ?action=key returns the public VAPID key. A browser keeps one push
// subscription per site, so this uses the key pair the site already has.
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import webpush from "npm:web-push@3.6.7";
import { isRise, newestByWork, pickSeries, pushPayload } from "./chapters.js";
import { dueReminders, episodeKey, episodePayload, followKeys, LATEST_LEAD_SEC, newestEpisodes, reminderKey, reminderPayload, SCHEDULE_QUERY } from "./episodes.js";

const SB = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const UA = { "User-Agent": "MyZord/2.8 (+https://lordzsx.github.io)", "Content-Type": "application/json" };
const MU = "https://api.mangaupdates.com/v1";
const FEED_WINDOW_MS = 45 * 60 * 1000; // wider than the schedule, so a missed run loses nothing
const WORKS_PER_RUN = 60;
const BUDGET_MS = 80 * 1000;
const MU_GAP_MS = 600; // their limit is about two searches a second
const RECHECK_FINISHED_MS = 14 * 24 * 60 * 60 * 1000;

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};
const json = (body: unknown, status = 200, maxAge = 0) => new Response(JSON.stringify(body), {
  status, headers: { ...cors, "Content-Type": "application/json", "Cache-Control": maxAge ? `public, max-age=${maxAge}` : "no-store" },
});
const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));

async function secrets(names: string[]): Promise<Record<string, string>> {
  const { data, error } = await SB.from("app_secrets").select("name,value").in("name", names);
  if (error) throw error;
  return Object.fromEntries((data || []).map((r: any) => [r.name, r.value]));
}

type Work = { work_key: string; title: string; titles: string[]; number: number; mu_id: number | null; finished: boolean };
type Rise = { key: string; number: number };

/** Stores a higher number. A work seen for the first time is only noted, never announced. */
async function keep(work: { work_key: string; number: number }, number: number, source: string, url: string | null, rises: Rise[]) {
  if (!isRise(work.number, number)) return;
  const first = !(Number(work.number) > 0);
  const { data } = await SB.from("chapter_latest")
    .update({ number, source, source_url: url, ...(first ? {} : { risen_at: new Date().toISOString() }) })
    .eq("work_key", work.work_key).lt("number", number).select("work_key");
  if (data?.length && !first) rises.push({ key: work.work_key, number });
}

async function fromMangaDex(rises: Rise[]) {
  const feed: any[] = [];
  const since = new Date(Date.now() - FEED_WINDOW_MS).toISOString().slice(0, 19);
  for (let offset = 0; offset < 500; offset += 100) {
    const qs = new URLSearchParams({ limit: "100", offset: String(offset), publishAtSince: since, includeFuturePublishAt: "0", "order[publishAt]": "desc", "includes[]": "manga" });
    for (const lang of ["ar", "en"]) qs.append("translatedLanguage[]", lang);
    for (const rating of ["safe", "suggestive"]) qs.append("contentRating[]", rating);
    const r = await fetch(`https://api.mangadex.org/chapter?${qs}`, { headers: UA, signal: AbortSignal.timeout(15000) });
    if (!r.ok) throw new Error(`MangaDex ${r.status}`);
    const page = (await r.json())?.data || [];
    feed.push(...page);
    if (page.length < 100) break;
  }
  const found = newestByWork(feed);
  const keys = [...found.keys()];
  for (let i = 0; i < keys.length; i += 100) {
    const { data, error } = await SB.from("chapter_latest").select("work_key,number").in("work_key", keys.slice(i, i + 100));
    if (error) throw error;
    // A work whose real number is still unknown waits for MangaUpdates: an old
    // chapter uploaded today must not become its "newest".
    for (const work of data || []) if (Number(work.number) > 0) await keep(work as any, found.get(work.work_key)!, "mangadex", null, rises);
  }
  return feed.length;
}

async function mu(path: string, body?: unknown) {
  const r = await fetch(`${MU}${path}`, { method: body ? "POST" : "GET", headers: UA, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(12000) });
  if (r.status === 429) throw new Error("MangaUpdates 429");
  await wait(MU_GAP_MS);
  return r.ok ? await r.json() : null;
}

async function fromMangaUpdates(started: number, rises: Rise[]) {
  const old = new Date(Date.now() - RECHECK_FINISHED_MS).toISOString();
  const { data, error } = await SB.from("chapter_latest").select("work_key,title,titles,number,mu_id,finished")
    .or(`finished.is.false,checked_at.is.null,checked_at.lt.${old}`)
    .order("checked_at", { ascending: true, nullsFirst: true }).limit(WORKS_PER_RUN);
  if (error) throw error;
  let asked = 0;
  for (const work of (data || []) as Work[]) {
    if (Date.now() - started > BUDGET_MS) break;
    let id = work.mu_id;
    for (const title of id ? [] : work.titles) {
      id = pickSeries((await mu("/series/search", { search: title.slice(0, 200), perpage: 25 }))?.results, work.titles);
      if (id) break;
    }
    const series = id ? await mu(`/series/${id}`) : null;
    await SB.from("chapter_latest").update({ checked_at: new Date().toISOString(), ...(id ? { mu_id: id } : {}) }).eq("work_key", work.work_key);
    if (series?.latest_chapter) await keep(work, Number(series.latest_chapter), "mangaupdates", series.url || null, rises);
    asked += 1;
  }
  return asked;
}

/** Sends one alert to many devices, and forgets the devices that no longer exist. */
async function pushAll(rows: any[], payloadFor: (row: any, lang: string) => unknown, ttl = 24 * 3600) {
  let sent = 0, failed = 0;
  const gone = new Set<string>();
  for (let i = 0; i < rows.length; i += 20) {
    await Promise.all(rows.slice(i, i + 20).map(async (row: any) => {
      const { p256dh, auth, lang } = row.push_subscriptions;
      try {
        await webpush.sendNotification({ endpoint: row.endpoint, keys: { p256dh, auth } }, JSON.stringify(payloadFor(row, lang)), { TTL: ttl, urgency: "high", timeout: 10000 });
        sent += 1;
      } catch (e) {
        if ([404, 410].includes((e as { statusCode?: number })?.statusCode || 0)) gone.add(row.endpoint);
        else failed += 1;
      }
    }));
  }
  if (gone.size) await SB.from("push_subscriptions").delete().in("endpoint", [...gone]);
  return { sent, failed, gone: gone.size };
}

/** Pushes to the devices whose list has one of the keys, once per claim. */
async function pushOnce(claim: string, works: string[], payloadFor: (row: any, lang: string) => unknown, report: { new: number; sent: number; failed: number }, ttl?: number) {
  const { data: rows, error } = await SB.from("push_news").select("endpoint,push_subscriptions(p256dh,auth,lang)").overlaps("works", works).limit(1000);
  if (error) throw error;
  if (!rows?.length) return;
  // Claimed first, so that a parallel run cannot send it too.
  const { data: claimed, error: claimError } = await SB.from("news_pushed")
    .upsert({ key: claim }, { onConflict: "key", ignoreDuplicates: true }).select("key");
  if (claimError) throw claimError;
  if (!claimed?.length) return;
  const { sent, failed } = await pushAll(rows, payloadFor, ttl);
  report.new += 1;
  report.sent += sent;
  report.failed += failed;
}

/** Episodes that aired since the last runs, and the reminders for the next ones. */
async function announceEpisodes() {
  const now = Math.floor(Date.now() / 1000);
  const schedules: any[] = [];
  for (let page = 1; page <= 4; page++) {
    const r = await fetch("https://graphql.anilist.co", {
      method: "POST", headers: { ...UA, Accept: "application/json" }, signal: AbortSignal.timeout(10000),
      body: JSON.stringify({ query: SCHEDULE_QUERY, variables: { from: now - FEED_WINDOW_MS / 1000, to: now + LATEST_LEAD_SEC, page } }),
    });
    if (!r.ok) throw new Error(`AniList ${r.status}`);
    const list = (await r.json())?.data?.Page;
    schedules.push(...(list?.airingSchedules || []));
    if (!list?.pageInfo?.hasNextPage) break;
  }
  const episodes = newestEpisodes(schedules.filter((x) => x.airingAt <= now));
  const reminders = dueReminders(schedules, now);
  const report = { aired: episodes.length, due: reminders.length, new: 0, sent: 0, failed: 0 };
  for (const e of episodes) await pushOnce(episodeKey(e), followKeys(e), (_row, lang) => episodePayload(e, lang), report);
  // A reminder that could not be delivered before the episode is worth nothing.
  for (const r of reminders) await pushOnce(reminderKey(r), followKeys(r, `remind:${r.lead}`), (_row, lang) => reminderPayload(r, lang), report, r.minutes * 60);
  return report;
}

async function announce(rises: Rise[]) {
  const total = { sent: 0, failed: 0, gone: 0 };
  // The same work can rise twice in one run: tell the last number only.
  for (const [key, number] of new Map(rises.map((r) => [r.key, r.number]))) {
    const { data, error } = await SB.from("push_watch")
      .select("endpoint,work_key,title,cover,path,push_subscriptions(p256dh,auth,lang)").eq("work_key", key).lt("chapters", number).limit(1000);
    if (error) throw error;
    const result = await pushAll(data || [], (row, lang) => pushPayload(row, number, lang));
    total.sent += result.sent;
    total.failed += result.failed;
    total.gone += result.gone;
    await SB.from("push_watch").update({ chapters: number }).eq("work_key", key).lt("chapters", number);
  }
  return total;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const names = ["cron_secret", "social_vapid_public", "social_vapid_private"];
  if (new URL(req.url).searchParams.get("action") === "key") {
    const key = (await secrets(["social_vapid_public"])).social_vapid_public;
    return key ? json({ key }, 200, 3600) : json({ error: "push not configured" }, 503);
  }
  const s = await secrets(names);
  if (!s.cron_secret || req.headers.get("x-cron-secret") !== s.cron_secret) return json({ error: "forbidden" }, 403);

  // The database sends every request through one queue and waits for the slowest before it takes the next,
  // so a chat message or a call would wait for this whole round. Answer now, work on after it.
  EdgeRuntime.waitUntil(round(s));
  return json({ ok: true, started: true });
});

async function round(s: Record<string, string>) {
  const started = Date.now();
  const rises: Rise[] = [];
  const report: Record<string, unknown> = {};
  // One source being down must not stop the others, nor the alerts.
  try {
    webpush.setVapidDetails("mailto:lordzsx@users.noreply.github.com", s.social_vapid_public, s.social_vapid_private);
    report.episodes = await announceEpisodes();
  } catch (e) { report.episodes = String((e as Error)?.message || JSON.stringify(e)); }
  const { error } = await SB.rpc("chapter_latest_seed");
  if (error) report.seed = error.message;
  try { report.mangadex = await fromMangaDex(rises); } catch (e) { report.mangadex = String(e); }
  try { report.mangaupdates = await fromMangaUpdates(started, rises); } catch (e) { report.mangaupdates = String(e); }
  try { report.push = await announce(rises); } catch (e) { report.push = String(e); }
  report.new = rises.length;
  console.log("chapters", JSON.stringify(report));
}
