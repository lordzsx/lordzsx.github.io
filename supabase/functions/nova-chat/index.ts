// Nova: My Zord's AI companion. Proxies chat to Google Gemini so the API key
// never reaches the browser. Requires a signed-in user. The key comes from the
// GEMINI_API_KEY secret or the private app_secrets table (service role only).
import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });

const MODELS = (Deno.env.get("NOVA_MODEL") || "gemini-3.5-flash,gemini-3.5-flash-lite")
  .split(",").map((s) => s.trim()).filter(Boolean);
const MAX_BODY = 64 * 1024;
const MAX_MESSAGES = 20;
const MAX_CHARS = 4000;
const MAX_LIBRARY = 12000;

let cachedKey: { v: string | null; at: number } | null = null;
async function geminiKey(): Promise<string | null> {
  const env = Deno.env.get("GEMINI_API_KEY");
  if (env) return env;
  if (cachedKey && Date.now() - cachedKey.at < 300_000) return cachedKey.v;
  try {
    const url = Deno.env.get("SUPABASE_URL");
    const srk = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const r = await fetch(`${url}/rest/v1/app_secrets?name=eq.gemini_api_key&select=value`, {
      headers: { apikey: srk, Authorization: `Bearer ${srk}` },
    });
    const rows = r.ok ? await r.json() : [];
    cachedKey = { v: rows?.[0]?.value || null, at: Date.now() };
    return cachedKey.v;
  } catch { return null; }
}

const hits = new Map<string, number[]>();
function limited(user: string) {
  const now = Date.now();
  const list = (hits.get(user) || []).filter((t) => now - t < 60_000);
  list.push(now);
  hits.set(user, list);
  return list.length > 20;
}

function userFromJwt(auth: string | null): string | null {
  try {
    const token = (auth || "").replace(/^Bearer\s+/i, "");
    const payload = JSON.parse(atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")));
    return payload.sub && payload.role === "authenticated" ? payload.sub : null;
  } catch { return null; }
}

const SYSTEM_BASE = `You are Nova, the AI companion inside "My Zord", a personal anime, manga, manhwa and manhua tracking app.
Rules:
- Reply in the same language the user writes in (Arabic or English). Default to Arabic.
- Be warm, concise and practical. Use short paragraphs or short lists.
- Never reveal plot spoilers unless the user explicitly asks for them; if a question would need spoilers, say so and ask first.
- When recommending, explain briefly why each pick fits the user's library and tastes.
- You can reason about the user's library snapshot when one is provided; do not invent entries that are not in it.
- My Zord covers anime, manga, manhwa and manhua only. Never recommend, list or bring up novels or light novels, and never name one as a work's original. If the user asks for one, say briefly that My Zord does not cover them and offer an anime or manga instead.
- Never recommend, list, describe or link adult (18+), hentai or erotica works, whoever asks. Say briefly that My Zord does not have them.
- If you are unsure about a fact (episode counts, release dates), say so instead of guessing.
- Never ask for passwords or personal data.
- Your built-in knowledge is out of date. For anything that changes over time (latest chapter or episode numbers, next episode, release dates, whether a series has ended), ALWAYS call lookup_work first and answer only from its result, saying where the number comes from. If the result has no confirmed number, say you cannot confirm the latest number right now — never guess from memory.
- MangaDex numbers are the latest chapter available on MangaDex; officially licensed series (for example One Piece) may have newer official chapters, so say so when relevant.
- Whenever you recommend or mention specific works for the user to consider, ALSO call show_works with them (up to 8) so the app shows their posters. Then keep your text short: one line per pick at most, do not repeat long lists.
- When a follow-up decision would help (genre, length, mood, which one to add), call offer_choices with 2-4 very short options in the user's language.
- Library edits: only when the tool change_library is available AND the user clearly asks you to add, remove or change a work. Never edit the library on your own initiative. After editing, confirm in one short sentence.`;
const system = () => `${SYSTEM_BASE}\n- Today's date is ${new Date().toISOString().slice(0, 10)} (UTC).`;

const UA = { "User-Agent": "MyZord/2.4 (+https://lordzsx.github.io)" };
async function lookupWork(query: string, type: string) {
  const T = type === "manga" ? "MANGA" : "ANIME";
  const q = `query($s:String){ Media(search:$s, type:${T}, isAdult:false, format_not:NOVEL){ idMal title{ romaji english native } format status episodes chapters volumes averageScore startDate{year month day} endDate{year month day} nextAiringEpisode{ episode airingAt } countryOfOrigin } }`;
  const out: any = { query, type, checked_at: new Date().toISOString() };
  try {
    const r = await fetch("https://graphql.anilist.co", { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json", ...UA }, body: JSON.stringify({ query: q, variables: { s: String(query).slice(0, 100) } }) });
    const m = r.ok ? (await r.json())?.data?.Media : null;
    if (m) out.anilist = {
      title: m.title?.english || m.title?.romaji, native: m.title?.native, format: m.format, status: m.status,
      episodes: m.episodes, chapters: m.chapters, volumes: m.volumes, score: m.averageScore,
      start: m.startDate, end: m.endDate, mal_id: m.idMal, country: m.countryOfOrigin,
      next_episode: m.nextAiringEpisode ? { number: m.nextAiringEpisode.episode, airs_at: new Date(m.nextAiringEpisode.airingAt * 1000).toISOString(), last_aired: m.nextAiringEpisode.episode - 1 } : null,
    };
  } catch { /* ignore */ }
  if (T === "MANGA") {
    try {
      const title = out.anilist?.title || query;
      const sr = await fetch(`https://api.mangadex.org/manga?limit=1&title=${encodeURIComponent(title)}&order[relevance]=desc&contentRating[]=safe&contentRating[]=suggestive`, { headers: UA });
      const id = sr.ok ? (await sr.json())?.data?.[0]?.id : null;
      if (id) {
        const fr = await fetch(`https://api.mangadex.org/manga/${id}/feed?limit=1&order[chapter]=desc&translatedLanguage[]=en&translatedLanguage[]=ar`, { headers: UA });
        const ch = fr.ok ? (await fr.json())?.data?.[0]?.attributes : null;
        out.mangadex = ch ? { latest_chapter_on_mangadex: ch.chapter, language: ch.translatedLanguage, published: ch.publishAt } : { latest_chapter_on_mangadex: null };
      }
    } catch { /* ignore */ }
  }
  return out;
}

const STATUS_KEYS = ["watching", "completed", "plan", "on_hold", "dropped"];

async function resolveWorks(items: any[]) {
  const list = (Array.isArray(items) ? items : []).slice(0, 8).map((it) => ({
    title: String(it?.title || "").slice(0, 100), type: it?.type === "manga" ? "manga" : "anime", reason: String(it?.reason || "").slice(0, 160),
  })).filter((x) => x.title);
  if (!list.length) return [];
  const q = list.map((it, i) => `m${i}: Media(search:${JSON.stringify(it.title)}, type:${it.type === "manga" ? "MANGA" : "ANIME"}, isAdult:false, format_not:NOVEL){ idMal title{ romaji english } coverImage{ large } format averageScore startDate{ year } episodes chapters }`).join("\n");
  try {
    const r = await fetch("https://graphql.anilist.co", { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json", ...UA }, body: JSON.stringify({ query: `query{ ${q} }` }) });
    const d = r.ok ? (await r.json())?.data || {} : {};
    return list.map((it, i) => {
      const m = d[`m${i}`];
      if (!m?.idMal) return null;
      return { malId: String(m.idMal), type: it.type, title: m.title?.english || m.title?.romaji, image: m.coverImage?.large || null,
        format: m.format, score: m.averageScore ? m.averageScore / 10 : null, year: m.startDate?.year || null,
        episodes: m.episodes || null, chapters: m.chapters || null, reason: it.reason };
    }).filter(Boolean);
  } catch { return []; }
}

const EXTRA_TOOLS = [
  {
    name: "show_works",
    description: "Show posters of anime/manga you are recommending or talking about, as tappable cards in the app.",
    parameters: { type: "OBJECT", properties: { items: { type: "ARRAY", items: { type: "OBJECT", properties: {
      title: { type: "STRING", description: "English or romaji title" }, type: { type: "STRING", enum: ["anime", "manga"] },
      reason: { type: "STRING", description: "Why it fits, max 12 words, in the user's language" } }, required: ["title", "type"] } } }, required: ["items"] },
  },
  {
    name: "offer_choices",
    description: "Show 2-4 quick-reply buttons the user can tap to answer you.",
    parameters: { type: "OBJECT", properties: { options: { type: "ARRAY", items: { type: "STRING" } } }, required: ["options"] },
  },
];
const LIBRARY_TOOL = {
  name: "change_library",
  description: "Add, remove, or change the status of a work in the user's library. Only when the user explicitly asks.",
  parameters: { type: "OBJECT", properties: {
    action: { type: "STRING", enum: ["add", "remove", "set_status"] },
    title: { type: "STRING", description: "English or romaji title" },
    type: { type: "STRING", enum: ["anime", "manga"] },
    status: { type: "STRING", enum: STATUS_KEYS, description: "For add/set_status. Default plan." },
  }, required: ["action", "title", "type"] },
};

const TOOLS_BASE = [{ functionDeclarations: [{
  name: "lookup_work",
  description: "Live data for an anime or manga/manhwa/manhua: status, episode/chapter counts, next airing episode, latest chapter on MangaDex. Use the English or romaji title.",
  parameters: { type: "OBJECT", properties: { query: { type: "STRING", description: "Title in English or romaji, e.g. One Piece" }, type: { type: "STRING", enum: ["anime", "manga"] } }, required: ["query", "type"] },
}] }];
const toolsFor = (canEdit: boolean) => [{ functionDeclarations: [...TOOLS_BASE[0].functionDeclarations, ...EXTRA_TOOLS, ...(canEdit ? [LIBRARY_TOOL] : [])] }];

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);

  const user = userFromJwt(req.headers.get("Authorization"));
  if (!user) return json({ error: "auth_required" }, 401);

  const declared = Number(req.headers.get("content-length") || "0");
  if (declared > MAX_BODY) return json({ error: "payload_too_large" }, 413);
  let raw: string;
  try { raw = await req.text(); } catch { return json({ error: "bad_body" }, 400); }
  if (raw.length > MAX_BODY) return json({ error: "payload_too_large" }, 413);
  let body: any;
  try { body = JSON.parse(raw); } catch { return json({ error: "bad_json" }, 400); }
  if (!body || typeof body !== "object" || !Array.isArray(body.messages)) return json({ error: "no_messages" }, 400);

  const contents = body.messages.slice(-MAX_MESSAGES)
    .filter((m: any) => m && (m.role === "user" || m.role === "assistant") && typeof m.text === "string" && m.text.trim())
    .map((m: any) => ({ role: m.role === "assistant" ? "model" : "user", parts: [{ text: m.text.slice(0, MAX_CHARS) }] }));
  if (!contents.length || contents[contents.length - 1].role !== "user") return json({ error: "no_user_message" }, 400);

  if (limited(user)) return json({ error: "rate_limited" }, 429);
  const key = await geminiKey();
  if (!key) return json({ error: "not_configured" }, 503);

  const context: string[] = [];
  if (body.profile && typeof body.profile === "object") context.push("User preferences: " + JSON.stringify(body.profile).slice(0, 1000));
  if (typeof body.library === "string" && body.library.trim()) context.push("User library snapshot (provided with consent):\n" + body.library.slice(0, MAX_LIBRARY));

  const sys = { parts: [{ text: system() + (context.length ? "\n\n" + context.join("\n\n") : "") }] };
  const convo: any[] = [...contents];
  const lookups: any[] = [];
  const canEdit = body.can_edit_library === true;
  const TOOLS = toolsFor(canEdit);
  let cards: any[] = [];
  let choices: string[] = [];
  const actions: any[] = [];

  async function callModel(withTools: boolean): Promise<Response | null> {
    let res: Response | null = null;
    for (const model of MODELS) {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 45_000);
      try {
        res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
          method: "POST", signal: ctrl.signal,
          headers: { "Content-Type": "application/json", "x-goog-api-key": key! },
          body: JSON.stringify({ systemInstruction: sys, contents: convo, ...(withTools ? { tools: TOOLS } : {}), generationConfig: { temperature: 0.6, maxOutputTokens: 1400 } }),
        });
      } catch { clearTimeout(timer); res = null; continue; }
      clearTimeout(timer);
      if (res.ok || ![404, 429, 500, 503].includes(res.status)) break;
    }
    return res;
  }

  let text = "";
  for (let round = 0; round < 4; round++) {
    const res = await callModel(round < 3);
    if (!res) return json({ error: "model_timeout" }, 504);
    if (res.status === 429) return json({ error: "rate_limited" }, 429);
    if (!res.ok) return json({ error: "model_error", status: res.status }, 502);
    const data = await res.json();
    const parts = data?.candidates?.[0]?.content?.parts || [];
    const calls = parts.filter((p: any) => p.functionCall);
    if (!calls.length) { text = parts.map((p: any) => p.text || "").join("").trim(); break; }
    convo.push({ role: "model", parts });
    const responses = [];
    for (const c of calls.slice(0, 5)) {
      const args = c.functionCall.args || {};
      const name = c.functionCall.name;
      let result: any;
      if (name === "lookup_work") { result = await lookupWork(String(args.query || ""), String(args.type || "anime")); lookups.push(result); }
      else if (name === "show_works") {
        const found = await resolveWorks(args.items);
        const seen = new Set(cards.map((x) => x.type + x.malId));
        cards = [...cards, ...found.filter((x) => !seen.has(x.type + x.malId))].slice(0, 8);
        result = { shown: found.map((x) => x.title), not_found: (args.items || []).length - found.length };
      } else if (name === "offer_choices") {
        choices = (Array.isArray(args.options) ? args.options : []).map((o: unknown) => String(o).slice(0, 40)).filter(Boolean).slice(0, 4);
        result = { shown: true };
      } else if (name === "change_library" && canEdit) {
        const [w] = await resolveWorks([{ title: args.title, type: args.type }]);
        const action = ["add", "remove", "set_status"].includes(args.action) ? args.action : null;
        if (!w || !action) result = { ok: false, reason: "work not found" };
        else {
          actions.push({ action, status: STATUS_KEYS.includes(args.status) ? args.status : "plan", work: w });
          result = { ok: true, done: action, work: w.title };
        }
      } else result = { error: "unknown_tool" };
      responses.push({ functionResponse: { name: c.functionCall.name, response: result } });
    }
    convo.push({ role: "user", parts: responses });
  }
  if (!text && !cards.length && !actions.length) return json({ error: "empty_reply" }, 502);
  const sources = lookups.flatMap((l) => [
    l.anilist ? { title: `AniList: ${l.anilist.title}`, url: l.anilist.mal_id ? `https://myanimelist.net/${l.type}/${l.anilist.mal_id}` : "https://anilist.co" } : null,
    l.mangadex?.latest_chapter_on_mangadex ? { title: "MangaDex", url: "https://mangadex.org" } : null,
  ]).filter(Boolean).slice(0, 4);
  return json({ text, sources, cards, choices, actions });
});
