// My Zord covers. Keeps every cover a work has had and which one is the newest.
//
// POST with x-cron-secret (pg_cron, every 10 minutes, see 20261231140000_covers.sql):
//  1. read the volume covers MangaDex published since the last runs;
//  2. ask AniList, 50 works at a time, whether the current cover changed;
//  3. ask MangaDex and MyAnimeList's gallery (through Tenrai) about the works
//     that have waited longest.
// GET ?work=anime:52991 returns that work's covers, newest first, and collects
//  them now if nobody has yet.
// GET ?file=<manga id>/<file>&w=512 passes on one MangaDex cover: its picture
//  host does not serve other sites.
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { malPictures, mangaDexCovers, MD_FILE, orderCovers, readKey } from "./covers.js";
import { pickMangaDexMatch } from "../../../src/lib/chapterMatch.js";

const SB = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const UA = { "User-Agent": "MyZord/3.9 (+https://lordzsx.github.io)", Accept: "application/json" };
const MD = "https://api.mangadex.org";
const BUDGET_MS = 90 * 1000;
const FEED_WINDOW_MS = 45 * 60 * 1000; // wider than the schedule, so a missed run loses nothing
const ANILIST_REQUESTS = 12;           // 50 works each; AniList allows 30 requests a minute
const HOUR = 3600 * 1000;
const DAY = 24 * HOUR;

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};
const json = (body: unknown, status = 200, maxAge = 0) => new Response(JSON.stringify(body), {
  status, headers: { ...cors, "Content-Type": "application/json", "Cache-Control": maxAge ? `public, max-age=${maxAge}` : "no-store" },
});
const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));
const ago = (ms: number) => new Date(Date.now() - ms).toISOString();

type Work = {
  work_key: string; titles: string[]; al_id: number | null; md_id: string | null; md_lang: string | null;
  active: boolean; blocked: boolean; al_cover: string | null; al_changed_at: string | null; primary_url: string | null;
  al_checked_at: string | null; md_checked_at: string | null; pics_checked_at: string | null;
};
const FIELDS = "work_key,titles,al_id,md_id,md_lang,active,blocked,al_cover,al_changed_at,primary_url,al_checked_at,md_checked_at,pics_checked_at";

const must = <T>({ data, error }: { data: T; error: any }): T => { if (error) throw new Error(error.message); return data; };
const patch = async (work: Work, values: Partial<Work> & Record<string, unknown>) => {
  Object.assign(work, values);
  must(await SB.from("cover_works").update(values).eq("work_key", work.work_key));
};

async function getJson(url: string) {
  const r = await fetch(url, { headers: UA, signal: AbortSignal.timeout(15000) });
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(`${new URL(url).hostname} ${r.status}`);
  return await r.json();
}

async function saveCovers(work: Work, rows: any[]) {
  if (!rows.length) return;
  must(await SB.from("work_covers").upsert(
    rows.map(({ url, source, volume, published_at, position }) => ({ work_key: work.work_key, url, source, volume, published_at, position })),
    { onConflict: "work_key,url" },
  ));
}

async function coversOf(work: Work) {
  const rows = must(await SB.from("work_covers").select("url,source,volume,published_at,position").eq("work_key", work.work_key).limit(1000)) as any[];
  return orderCovers(rows, { current: work.al_cover, changedAt: work.al_changed_at });
}

/** Points the work at its newest cover. True when that is a different one from before. */
async function settle(work: Work) {
  const first = (await coversOf(work))[0]?.url || null;
  if (!first || first === work.primary_url) return false;
  const replaced = !!work.primary_url;
  await patch(work, { primary_url: first, primary_at: new Date().toISOString() });
  return replaced;
}

// ── AniList: the current cover ───────────────────────────────────────────────
const MEDIA = "id idMal isAdult status(version: 2) title{ english romaji native } coverImage{ extraLarge large }";

async function askAniList(type: string, by: "idMal_in" | "id_in", ids: number[]) {
  const r = await fetch("https://graphql.anilist.co", {
    method: "POST", headers: { ...UA, "Content-Type": "application/json" }, signal: AbortSignal.timeout(15000),
    body: JSON.stringify({
      query: `query($ids:[Int],$type:MediaType){ Page(perPage:50){ media(${by}:$ids, type:$type){ ${MEDIA} } } }`,
      variables: { ids, type: type === "manga" ? "MANGA" : "ANIME" },
    }),
  });
  if (!r.ok) throw new Error(`AniList ${r.status}`);
  return ((await r.json())?.data?.Page?.media || []) as any[];
}

async function applyAniList(work: Work, media: any): Promise<boolean> {
  const checked = { al_checked_at: new Date().toISOString() };
  if (!media) { await patch(work, checked); return false; }
  if (media.isAdult) { // banned on the site for everyone: nothing about it is kept
    must(await SB.from("work_covers").delete().eq("work_key", work.work_key));
    await patch(work, { ...checked, blocked: true, primary_url: null });
    return false;
  }
  const cover = media.coverImage?.extraLarge || media.coverImage?.large || null;
  const usable = cover && !/\/default\./.test(cover) ? cover : null;
  const changed = !!usable && !!work.al_cover && usable !== work.al_cover;
  const values: Record<string, unknown> = {
    ...checked, al_id: media.id, active: ["RELEASING", "NOT_YET_RELEASED", "HIATUS"].includes(media.status),
    titles: [media.title?.english, media.title?.romaji, media.title?.native].filter(Boolean),
  };
  if (usable && usable !== work.al_cover) {
    const now = new Date().toISOString();
    // The first cover seen has no date: only a change tells when it came out.
    await saveCovers(work, [{ url: usable, source: "anilist", volume: null, published_at: changed ? now : null, position: 0 }]);
    values.al_cover = usable;
    if (changed) values.al_changed_at = now;
  }
  await patch(work, values as any);
  return await settle(work);
}

async function fromAniList(report: any) {
  const due = must(await SB.rpc("cover_works_due", { p_source: "anilist", p_limit: ANILIST_REQUESTS * 50 })) as Work[];
  const groups = new Map<string, Work[]>();
  for (const work of due) {
    const { type, malId, alId } = readKey(work.work_key)!;
    const by = malId ? "idMal_in" : alId || work.al_id ? "id_in" : null;
    if (!by) { await patch(work, { al_checked_at: new Date().toISOString() }); continue; } // MangaDex-only work
    const name = `${type}|${by}`;
    if (!groups.has(name)) groups.set(name, []);
    groups.get(name)!.push(work);
  }
  for (const [name, works] of groups) {
    const [type, by] = name.split("|") as [string, "idMal_in" | "id_in"];
    for (let i = 0; i < works.length; i += 50) {
      const chunk = works.slice(i, i + 50);
      const idOf = (w: Work) => (by === "idMal_in" ? readKey(w.work_key)!.malId! : readKey(w.work_key)!.alId || w.al_id!);
      const found = new Map((await askAniList(type, by, chunk.map(idOf))).map((m) => [by === "idMal_in" ? m.idMal : m.id, m]));
      for (let j = 0; j < chunk.length; j += 10) {
        const results = await Promise.all(chunk.slice(j, j + 10).map((w) => applyAniList(w, found.get(idOf(w)))));
        report.changed += results.filter(Boolean).length;
      }
      report.anilist += chunk.length;
      await wait(2100);
    }
  }
}

// ── MangaDex: one cover per volume ───────────────────────────────────────────
async function matchMangaDex(work: Work) {
  const { malId, alId, mdId } = readKey(work.work_key)!;
  if (mdId) {
    const entry = (await getJson(`${MD}/manga/${mdId}`))?.data;
    const shown = ["safe", "suggestive"].includes(entry?.attributes?.contentRating);
    return shown ? { id: entry.id, lang: entry.attributes?.originalLanguage || null } : null;
  }
  for (const title of work.titles.slice(0, 3)) {
    const q = new URLSearchParams({ title, limit: "100", "order[relevance]": "desc" });
    for (const rating of ["safe", "suggestive"]) q.append("contentRating[]", rating);
    const list = (await getJson(`${MD}/manga?${q}`))?.data || [];
    // Only an entry linked to this very work: a title alone could be another one.
    const linked = list.filter((m: any) => (malId && String(m.attributes?.links?.mal || "") === String(malId))
      || ((alId || work.al_id) && String(m.attributes?.links?.al || "") === String(alId || work.al_id)));
    const match = pickMangaDexMatch(linked, { malId, aniListId: alId || work.al_id, titles: work.titles });
    if (match) return { id: match.id, lang: match.attributes?.originalLanguage || null };
    await wait(250);
  }
  return null;
}

async function refreshMangaDex(work: Work): Promise<boolean> {
  if (!work.md_id) {
    const match = await matchMangaDex(work);
    if (match) await patch(work, { md_id: match.id, md_lang: match.lang });
  }
  if (work.md_id) {
    const entries: any[] = [];
    for (let offset = 0; offset < 1000; offset += 100) {
      const page = (await getJson(`${MD}/cover?manga[]=${work.md_id}&limit=100&offset=${offset}&order[createdAt]=desc`))?.data || [];
      entries.push(...page);
      if (page.length < 100) break;
      await wait(250);
    }
    await saveCovers(work, mangaDexCovers(entries, work.md_lang));
  }
  await patch(work, { md_checked_at: new Date().toISOString() });
  return await settle(work);
}

async function fromMangaDex(started: number, report: any) {
  const since = Date.now() - FEED_WINDOW_MS;
  const fresh = new Set<string>();
  for (let offset = 0; offset < 300; offset += 100) {
    const page = (await getJson(`${MD}/cover?limit=100&offset=${offset}&order[createdAt]=desc`))?.data || [];
    const recent = page.filter((c: any) => Date.parse(c.attributes?.createdAt || "") > since);
    for (const c of recent) fresh.add((c.relationships || []).find((r: any) => r.type === "manga")?.id);
    if (recent.length < 100) break;
    await wait(250);
  }
  fresh.delete(undefined as any);
  const ids = [...fresh];
  const now: Work[] = [];
  for (let i = 0; i < ids.length; i += 100) {
    now.push(...must(await SB.from("cover_works").select(FIELDS).in("md_id", ids.slice(i, i + 100)).eq("blocked", false)) as any);
  }
  report.published = now.length;
  const waiting = must(await SB.rpc("cover_works_due", { p_source: "mangadex", p_limit: 150 })) as Work[];
  for (const work of [...now, ...waiting]) {
    if (Date.now() - started > BUDGET_MS) break;
    try { if (await refreshMangaDex(work)) report.changed += 1; } catch (e) {
      if (/ (429|403)$/.test(String(e))) throw e;
      await patch(work, { md_checked_at: new Date().toISOString() }); // one bad work must not hold the queue
    }
    report.mangadex += 1;
    await wait(250);
  }
}

// ── MyAnimeList's gallery, through Tenrai (120 requests a minute, 4 a second) ──
async function refreshPictures(work: Work): Promise<boolean> {
  const { type, malId } = readKey(work.work_key)!;
  if (malId) await saveCovers(work, malPictures((await getJson(`https://api.tenrai.org/v1/${type}/${malId}/pictures`))?.data));
  await patch(work, { pics_checked_at: new Date().toISOString() });
  return await settle(work);
}

async function fromGallery(started: number, report: any) {
  for (const work of must(await SB.rpc("cover_works_due", { p_source: "gallery", p_limit: 150 })) as Work[]) {
    if (Date.now() - started > BUDGET_MS) break;
    if (await refreshPictures(work)) report.changed += 1;
    report.gallery += 1;
    await wait(550);
  }
}

// ── One work, asked for by its page ──────────────────────────────────────────
async function oneWork(key: string) {
  const known = readKey(key)!;
  const read = async () => (must(await SB.from("cover_works").select(FIELDS).eq("work_key", key).limit(1)) as Work[])[0];
  let work = await read();
  if (!work) {
    must(await SB.rpc("cover_primaries", { p_keys: [key] })); // adds it, within the table's limit
    work = await read();
    if (!work) return { primary: null, covers: [] };
  }
  const old = (at: string | null, ms: number) => !at || at < ago(ms);
  if (!work.blocked) {
    // Checked at most this often however many people open the page.
    if ((known.malId || known.alId) && old(work.al_checked_at, HOUR / 4)) {
      try {
        const [media] = await askAniList(known.type, known.malId ? "idMal_in" : "id_in", [(known.malId || known.alId)!]);
        await applyAniList(work, media);
      } catch (e) { console.warn("anilist", key, String(e)); }
    }
    // A number that no catalogue knows is not worth any more requests.
    if (!work.blocked && (work.al_id || known.mdId)) {
      await Promise.all([
        known.type === "manga" && old(work.md_checked_at, DAY) ? refreshMangaDex(work).catch((e) => console.warn("mangadex", key, String(e))) : null,
        known.malId && old(work.pics_checked_at, 7 * DAY) ? refreshPictures(work).catch((e) => console.warn("gallery", key, String(e))) : null,
      ]);
      await settle(work);
    }
  }
  if (work.blocked) return { primary: null, covers: [] };
  const covers = await coversOf(work);
  return { primary: covers[0]?.url || null, covers: covers.map(({ url, source, volume, published_at }: any) => ({ url, source, volume, at: published_at })) };
}

async function passCover(file: string, width: string | null) {
  if (!MD_FILE.test(`https://uploads.mangadex.org/covers/${file}`)) return json({ error: "not allowed" }, 400);
  const size = width === "256" ? ".256.jpg" : width === "full" ? "" : ".512.jpg";
  const r = await fetch(`https://uploads.mangadex.org/covers/${file}${size}`, { headers: { "User-Agent": UA["User-Agent"] }, signal: AbortSignal.timeout(15000) }).catch(() => null);
  if (!r?.ok) return json({ error: "upstream" }, 502);
  // The name changes with the picture, so a copy never goes out of date.
  return new Response(r.body, { headers: { ...cors, "Content-Type": r.headers.get("content-type") || "image/jpeg", "Cache-Control": "public, max-age=31536000, immutable", "Cross-Origin-Resource-Policy": "cross-origin" } });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const params = new URL(req.url).searchParams;
  if (req.method === "GET") {
    const file = params.get("file");
    if (file) return await passCover(file, params.get("w"));
    const key = params.get("work") || "";
    if (!readKey(key)) return json({ error: "unknown work" }, 400);
    try { return json(await oneWork(key), 200, 300); } catch (e) { console.error(key, String(e)); return json({ error: "unavailable" }, 503); }
  }

  const secret = must(await SB.from("app_secrets").select("value").eq("name", "cron_secret").limit(1))?.[0]?.value;
  if (!secret || req.headers.get("x-cron-secret") !== secret) return json({ error: "forbidden" }, 403);
  // The database sends every request through one queue and waits for the slowest before it takes the next,
  // so a chat message or a call would wait for this whole round. Answer now, work on after it.
  EdgeRuntime.waitUntil(round());
  return json({ ok: true, started: true });
});

async function round() {
  const started = Date.now();
  const report: any = { published: 0, anilist: 0, mangadex: 0, gallery: 0, changed: 0, errors: [] };
  const { error } = await SB.rpc("cover_works_seed");
  if (error) report.errors.push(error.message);
  // One source being down must not stop the others.
  const results = await Promise.allSettled([fromAniList(report), fromMangaDex(started, report), fromGallery(started, report)]);
  for (const r of results) if (r.status === "rejected") report.errors.push(String(r.reason?.message || r.reason));
  console.log("covers", JSON.stringify(report));
}
