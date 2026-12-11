// mu — read-only lookup of a series' latest chapter number on MangaUpdates
// (stores nothing). GET ?t=<title>&t=<alt title>&y=<year>
// → { latest: number|null, series_id, title }
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
};
const json = (b: unknown, maxAge = 0) => new Response(JSON.stringify(b), {
  headers: { ...CORS, "Content-Type": "application/json", "Cache-Control": maxAge ? `public, max-age=${maxAge}` : "no-store" },
});
const norm = (s: string) => String(s || "").normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9぀-ヿ一-鿿가-힯]+/g, "");
const UA = { "User-Agent": "MyZord/2.6 (+https://lordzsx.github.io)", "Content-Type": "application/json" };

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  const u = new URL(req.url);
  const titles = u.searchParams.getAll("t").map((t) => t.slice(0, 200)).filter(Boolean).slice(0, 4);
  const year = Number(u.searchParams.get("y")) || null;
  if (!titles.length) return json({ error: "title_required" });
  const wanted = new Set(titles.map(norm));
  try {
    for (const t of titles) {
      const r = await fetch("https://api.mangaupdates.com/v1/series/search", { method: "POST", headers: UA, body: JSON.stringify({ search: t, perpage: 10 }) });
      if (!r.ok) continue;
      const res = (await r.json())?.results || [];
      // exact title (or an associated name) first; a year match breaks ties
      let best: any = null, bestScore = -1;
      for (const x of res) {
        const rec = x.record || {};
        const names = [rec.title, x.hit_title].map(norm);
        let score = names.some((n) => wanted.has(n)) ? 10 : 0;
        if (year && rec.year && Number(rec.year) === year) score += 3;
        if (/novel/i.test(rec.type || "")) score -= 5;
        if (score > bestScore) { bestScore = score; best = rec; }
      }
      if (!best || bestScore < 10) continue;
      const s = await fetch(`https://api.mangaupdates.com/v1/series/${best.series_id}`, { headers: UA });
      if (!s.ok) continue;
      const d = await s.json();
      return json({ latest: d.latest_chapter ? Number(d.latest_chapter) : null, series_id: best.series_id, title: d.title }, 6 * 3600);
    }
    return json({ latest: null }, 3600);
  } catch (e) {
    return json({ latest: null, error: String(e).slice(0, 120) });
  }
});
