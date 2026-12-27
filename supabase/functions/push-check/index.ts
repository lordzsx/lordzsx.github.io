// My Zord push poller. Runs from pg_cron every minute with the x-cron-secret
// header (see 20261226090000_push_subscriptions.sql).
//
// Once per minute:
//  1. take the twelve watched titles that have waited longest;
//  2. ask Comix for the newest chapter of each — one request per title, however
//     many readers watch it;
//  3. push to every device whose stored number is lower;
//  4. move the stored number up so the same chapter never rings twice;
//  5. delete subscriptions the push service has thrown away (404 / 410).
//
// GET ?action=key returns the public VAPID key, so the app subscribes without a
// build-time secret.
//
// The page never polls the whole library. This does, for every reader at once,
// at the one place where a per-minute schedule is cheap.
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import webpush from "npm:web-push@3.6.7";

const SB = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
  auth: { persistSession: false },
});
const PUBLIC_KEY = Deno.env.get("VAPID_PUBLIC_KEY") || "";
const PRIVATE_KEY = Deno.env.get("VAPID_PRIVATE_KEY") || "";
const SUBJECT = Deno.env.get("VAPID_SUBJECT") || "mailto:lordzsx@users.noreply.github.com";
const CRON_SECRET = Deno.env.get("PUSH_CRON_SECRET") || Deno.env.get("CRON_SECRET") || "";
const TITLES_PER_RUN = 12;
const FETCH_TIMEOUT = 15000;

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-cron-secret",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

/** Newest chapter Comix lists for one title, or 0 when the page cannot be read. */
async function comixLatest(title: string): Promise<number> {
  const url = `https://r.jina.ai/https://comix.st/browse?q=${encodeURIComponent(title)}`;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), FETCH_TIMEOUT);
  try {
    const res = await fetch(url, { signal: ctrl.signal, headers: { Accept: "text/plain" } });
    if (!res.ok) return 0;
    const lines = (await res.text()).split("\n");
    const head = lines.findIndex((line) => /^\s*###\s*\[/.test(line));
    if (head < 0) return 0;
    for (let i = head + 1; i < Math.min(head + 6, lines.length); i += 1) {
      const m = lines[i].match(/\bCH\.\s*(\d+(?:\.\d+)?)/i);
      if (m) return Number(m[1]) || 0;
    }
    return 0;
  } catch {
    return 0;
  } finally {
    clearTimeout(timer);
  }
}

type WatchRow = { endpoint: string; title: string; chapters: number };

async function subscriptionOf(endpoint: string) {
  const { data } = await SB.from("push_subscriptions")
    .select("endpoint,p256dh,auth")
    .eq("endpoint", endpoint)
    .maybeSingle();
  if (!data) return null;
  return { endpoint: data.endpoint as string, keys: { p256dh: data.p256dh as string, auth: data.auth as string } };
}

async function pollOnce() {
  const { data: rows, error } = await SB.from("push_watch")
    .select("endpoint,title,chapters")
    .order("checked_at", { ascending: true, nullsFirst: true })
    .limit(400);
  if (error) throw error;

  const byTitle = new Map<string, WatchRow[]>();
  for (const row of (rows || []) as WatchRow[]) {
    const list = byTitle.get(row.title) || [];
    list.push(row);
    byTitle.set(row.title, list);
  }
  const titles = [...byTitle.keys()].slice(0, TITLES_PER_RUN);
  if (!titles.length) return { titles: 0, pushed: 0, removed: 0 };

  const { data: subs } = await SB.from("push_subscriptions").select("endpoint,lang");
  const langOf = new Map<string, string>(((subs || []) as { endpoint: string; lang: string }[]).map((s) => [s.endpoint, s.lang]));

  let pushed = 0;
  const dead: string[] = [];

  for (const title of titles) {
    const latest = await comixLatest(title);
    if (!latest) continue; // a failed read is not "nothing new": retry next minute
    const watchers = byTitle.get(title) || [];
    for (const row of watchers) {
      if (latest <= Number(row.chapters || 0)) continue;
      const arabic = langOf.get(row.endpoint) !== "en";
      try {
        const sub = await subscriptionOf(row.endpoint);
        if (!sub) { dead.push(row.endpoint); continue; }
        await webpush.sendNotification(sub, JSON.stringify({
          title: "My Zord",
          body: `${title} — ${arabic ? "فصل" : "chapter"} ${latest}`,
          tag: `zord_chapter_${title}_${latest}`,
          data: { url: `/discover?type=manga&q=${encodeURIComponent(title)}` },
        }), { TTL: 3600, urgency: "normal" });
        pushed += 1;
      } catch (error) {
        const status = (error as { statusCode?: number })?.statusCode;
        if (status === 404 || status === 410) dead.push(row.endpoint);
      }
    }
    await SB.from("push_watch")
      .update({ chapters: latest, checked_at: new Date().toISOString() })
      .eq("title", title);
  }

  const unique = [...new Set(dead)];
  if (unique.length) await SB.from("push_subscriptions").delete().in("endpoint", unique);
  return { titles: titles.length, pushed, removed: unique.length };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });

  const url = new URL(req.url);
  if (url.searchParams.get("action") === "key" || url.pathname.endsWith("/key")) {
    if (!PUBLIC_KEY) return json({ error: "push not configured" }, 503);
    return json({ key: PUBLIC_KEY });
  }

  const secret = req.headers.get("x-cron-secret") || "";
  if (!CRON_SECRET || secret !== CRON_SECRET) return json({ error: "forbidden" }, 403);
  if (!PUBLIC_KEY || !PRIVATE_KEY) return json({ error: "missing VAPID keys" }, 503);

  webpush.setVapidDetails(SUBJECT, PUBLIC_KEY, PRIVATE_KEY);
  try {
    const result = await pollOnce();
    return json({ ok: true, ...result });
  } catch (error) {
    return json({ ok: false, error: String(error) }, 500);
  }
});
