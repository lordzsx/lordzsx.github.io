// My Zord news push. Runs from pg_cron every 10 minutes with the x-cron-secret
// header (see 20261230180000_news_push.sql): reads the published feed, takes
// the articles it has not seen, and sends each device the ones it asked for.
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import webpush from "npm:web-push@3.6.7";
import { articleKey } from "../../../src/lib/whatsappFormat.js";
import { alertImage } from "../../../src/lib/newsAlerts.js";
import { alertsFor, newsPayload } from "./payload.js";

const SB = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const FEED = "https://lordzsx.github.io/data/news.json";
const DEVICES_PER_PAGE = 50; // each row carries a whole library

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });

/** The articles nobody was told about yet, claimed so that a parallel run cannot send them too. */
async function claimNew(articles: any[]) {
  const { count, error: countError } = await SB.from("news_pushed").select("key", { count: "exact", head: true });
  if (countError) throw countError;
  const rows = [...new Set(articles.map(articleKey))].map((key) => ({ key }));
  const { data, error } = await SB.from("news_pushed").upsert(rows, { onConflict: "key", ignoreDuplicates: true }).select("key");
  if (error) throw error;
  // The first run only remembers what is already published.
  if (!count) return [];
  const claimed = new Set((data || []).map((r: any) => r.key));
  return articles.filter((a) => claimed.has(articleKey(a)));
}

async function send(fresh: any[]) {
  let sent = 0, failed = 0;
  const gone: string[] = [];
  const images = new Map<string, Promise<string>>();
  const imageOf = (a: any) => {
    if (!images.has(a.source_url)) images.set(a.source_url, alertImage(a));
    return images.get(a.source_url)!;
  };
  for (let from = 0; ; from += DEVICES_PER_PAGE) {
    const { data, error } = await SB.from("push_news").select("endpoint,mode,works,titles,push_subscriptions(p256dh,auth,lang)")
      .neq("mode", "off").order("endpoint").range(from, from + DEVICES_PER_PAGE - 1);
    if (error) throw error;
    await Promise.all((data || []).map(async (row: any) => {
      const { p256dh, auth, lang } = row.push_subscriptions;
      for (const { alert, article } of alertsFor(fresh, row, lang)) {
        try {
          const payload = JSON.stringify(newsPayload(alert, await imageOf(article)));
          await webpush.sendNotification({ endpoint: row.endpoint, keys: { p256dh, auth } }, payload, { TTL: 24 * 3600, urgency: "normal", timeout: 10000 });
          sent += 1;
        } catch (e) {
          if ([404, 410].includes((e as { statusCode?: number })?.statusCode || 0)) { gone.push(row.endpoint); return; }
          failed += 1;
          console.error("news push failed", (e as { statusCode?: number })?.statusCode || String(e));
        }
      }
    }));
    if ((data || []).length < DEVICES_PER_PAGE) break;
  }
  if (gone.length) await SB.from("push_subscriptions").delete().in("endpoint", gone);
  return { sent, failed, gone: gone.length };
}

Deno.serve(async (req) => {
  const { data, error } = await SB.from("app_secrets").select("name,value").in("name", ["cron_secret", "social_vapid_public", "social_vapid_private"]);
  if (error) return json({ error: "secrets unavailable" }, 500);
  const s = Object.fromEntries((data || []).map((r: any) => [r.name, r.value]));
  if (!s.cron_secret || req.headers.get("x-cron-secret") !== s.cron_secret) return json({ error: "forbidden" }, 403);
  try {
    // Set first: once articles are claimed, nothing but the sending may be left.
    webpush.setVapidDetails("mailto:lordzsx@users.noreply.github.com", s.social_vapid_public, s.social_vapid_private);
    const r = await fetch(`${FEED}?v=${Date.now()}`, { signal: AbortSignal.timeout(15000) });
    if (!r.ok) throw new Error(`feed ${r.status}`);
    const articles = ((await r.json())?.articles || []).filter((a: any) => a?.source_url && a?.headline);
    const fresh = articles.length ? await claimNew(articles) : [];
    const report = { new: fresh.length, ...(fresh.length ? await send(fresh) : {}) };
    console.log("news push", JSON.stringify(report));
    return json({ ok: true, ...report });
  } catch (e) {
    const message = (e as Error)?.message || String(e);
    console.error("news push", message);
    return json({ error: message }, 500);
  }
});
