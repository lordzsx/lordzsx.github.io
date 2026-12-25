// Orion — the site owner's workshop.
//
// The admin talks here; the work happens in GitHub. A message becomes an issue
// in this repository, the automation watching those issues answers in a
// comment, and this function carries both sides. No model is called here.
//
//   POST { action: 'send', text, issue? }   start a thread, or reply in one
//   POST { action: 'thread', issue }        one thread and its messages
//   POST { action: 'threads' }              the admin's recent threads
//
// Only managers (admin and above, not suspended) may call any of them.
import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const ORIGIN = "https://lordzsx.github.io";
const CORS = {
  "Access-Control-Allow-Origin": ORIGIN,
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
};
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...CORS, "Content-Type": "application/json" } });

const URL_ = Deno.env.get("SUPABASE_URL")!;
const SRK = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const REPO = "lordzsx/lordzsx.github.io";
// Marks the text this app wrote. A comment without it is the agent's answer,
// which holds whoever owns the GitHub token.
const ASK = "<!-- orion:ask -->";
const TITLE = "Orion · ";
const RANK: Record<string, number> = { owner: 4, super_admin: 3, admin: 2, moderator: 1, user: 0 };
const MAX_TEXT = 4000;
const MAX_THREADS = 12;

const rows = async (path: string) => {
  const r = await fetch(`${URL_}/rest/v1/${path}`, { headers: { apikey: SRK, Authorization: `Bearer ${SRK}` } });
  if (!r.ok) throw new Error(`db ${r.status}`);
  return await r.json();
};
const secret = async (name: string) => {
  const r = await rows(`app_secrets?name=eq.${encodeURIComponent(name)}&select=value`).catch(() => []);
  return r?.[0]?.value || "";
};

/** The caller's profile, or null when they are not a manager. */
async function manager(req: Request) {
  const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  if (!token) return null;
  const u = await fetch(`${URL_}/auth/v1/user`, { headers: { apikey: SRK, Authorization: `Bearer ${token}` } });
  if (!u.ok) return null;
  const user = await u.json();
  if (!user?.id) return null;
  const p = (await rows(`profiles?id=eq.${user.id}&select=role,admin_role,suspended,full_name`).catch(() => []))?.[0];
  if (!p || p.suspended) return null;
  const role = p.admin_role || (p.role === "admin" ? "admin" : "user");
  return (RANK[role] ?? 0) >= RANK.admin ? { id: user.id, name: p.full_name || user.email } : null;
}

type Gh = { status: number; error?: string; body?: any };

async function gh(path: string, init: RequestInit = {}): Promise<Gh> {
  const token = await secret("github_actions_token");
  if (!token) return { status: 0, error: "no_token" };
  const r = await fetch(`https://api.github.com/repos/${REPO}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: "application/vnd.github+json",
      "User-Agent": "my-zord-orion",
      "X-GitHub-Api-Version": "2022-11-28",
      "Content-Type": "application/json",
      ...(init.headers || {}),
    },
  });
  const body = r.status === 204 ? null : await r.json().catch(() => null);
  return { status: r.status, body };
}

function failed(r: Gh) {
  if (r.error === "no_token") return json({ error: "no_token" }, 503);
  if (r.status === 401) return json({ error: "bad_token" }, 502);
  if (r.status === 403) return json({ error: "no_permission" }, 502);
  if (r.status === 404) return json({ error: "not_found" }, 404);
  return json({ error: `github_${r.status}` }, 502);
}

const text = (v: unknown) => String(v ?? "").replace(/\u0000/g, "").trim();
const plain = (body: unknown) => text(String(body ?? "").split(ASK).join(""));
const message = (c: any) => ({
  id: String(c.id),
  author: c.user?.login || "ghost",
  avatar: c.user?.avatar_url || "",
  at: c.created_at,
  text: plain(c.body),
  mine: String(c.body ?? "").includes(ASK),
});

async function send(body: any) {
  const words = text(body.text);
  if (!words) return json({ error: "empty" }, 400);
  if (words.length > MAX_TEXT) return json({ error: "too_long" }, 400);

  const issue = Number(body.issue) || 0;
  if (issue) {
    const r = await gh(`/issues/${issue}/comments`, { method: "POST", body: JSON.stringify({ body: `${words}\n\n${ASK}` }) });
    if (r.error || r.status >= 300) return failed(r);
    return json({ issue, comment: message(r.body) });
  }
  const title = `${TITLE}${words.replace(/\s+/g, " ").slice(0, 70)}`;
  const r = await gh(`/issues`, { method: "POST", body: JSON.stringify({ title, body: `${words}\n\n${ASK}` }) });
  if (r.error || r.status >= 300) return failed(r);
  return json({ issue: r.body.number, url: r.body.html_url });
}

async function thread(id: number) {
  const [i, c] = await Promise.all([gh(`/issues/${id}`), gh(`/issues/${id}/comments?per_page=100`)]);
  if (i.error || i.status >= 300) return failed(i);
  if (c.error || c.status >= 300) return failed(c);
  return json({
    issue: id,
    url: i.body.html_url,
    title: plain(i.body.title),
    state: i.body.state,
    messages: [
      message({ id: `issue-${id}`, body: i.body.body, created_at: i.body.created_at, user: i.body.user }),
      ...(c.body || []).map(message),
    ],
  });
}

async function threads() {
  const r = await gh(`/issues?state=all&sort=updated&direction=desc&per_page=50`);
  if (r.error || r.status >= 300) return failed(r);
  const list = (r.body || [])
    .filter((i: any) => !i.pull_request && String(i.title || "").startsWith(TITLE))
    .slice(0, MAX_THREADS)
    .map((i: any) => ({ issue: i.number, title: String(i.title).slice(TITLE.length), state: i.state, at: i.updated_at }));
  return json({ threads: list });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "method" }, 405);

  const admin = await manager(req);
  if (!admin) return json({ error: "forbidden" }, 401);

  let body: any = {};
  try { body = await req.json(); } catch { return json({ error: "bad_body" }, 400); }

  switch (body.action) {
    case "send": return await send(body);
    case "thread": {
      const id = Number(body.issue) || 0;
      return id ? await thread(id) : json({ error: "bad_issue" }, 400);
    }
    case "threads": return await threads();
    default: return json({ error: "unknown_action" }, 400);
  }
});
