// What the team works with besides code: skills, files, pictures, connectors
// and the daily inspection. Callers have already been authenticated.
import { encodeBase64, decodeBase64 } from "jsr:@std/encoding@1/base64";
import { SRK, URL_, UUID, db, dropSecret, insert, patch, readLimited, rows, saveSecret, secret } from "./core.ts";
import { checkResults, checkSkill, clean, connectorToolAllowed, connectorUrl, findingMark, isFixable, parseSkill, skillSource } from "./policy.js";

type Attachment = { path: string; name: string; type: string; bucket?: string };
const UA = { "User-Agent": "my-zord-site-agents" };
const text = (bytes: Uint8Array) => new TextDecoder().decode(bytes);

// ── files ──────────────────────────────────────────────────────────────────
const storage = (path: string, init: RequestInit = {}) =>
  fetch(`${URL_}/storage/v1/${path}`, { ...init, headers: { apikey: SRK, Authorization: `Bearer ${SRK}`, ...(init.headers || {}) } });

async function readFile(a: Attachment, max = 8 * 1024 * 1024) {
  const r = await storage(`object/agent-files/${a.path}`);
  if (!r.ok) throw new Error("file_missing");
  return await readLimited(r, max);
}

/** The files of one message in the form the AI reads. */
export async function fileParts(list: Attachment[]) {
  const parts: any[] = [];
  for (const a of list) {
    try {
      const bytes = await readFile(a);
      if (a.type.startsWith("image/") || a.type === "application/pdf") parts.push({ text: `[file: ${a.name}]` }, { inlineData: { mimeType: a.type, data: encodeBase64(bytes) } });
      else parts.push({ text: `[file: ${a.name}]\n${text(bytes).slice(0, 40_000)}` });
    } catch { parts.push({ text: `[file ${a.name} could not be read]` }); }
  }
  return parts;
}

/** Short-lived links for the workflow, which has no access to the private folder itself. */
export async function signedFiles(list: Attachment[]) {
  const out = [];
  for (const a of (list || []).slice(0, 5)) {
    const r = await storage(`object/sign/agent-files/${a.path}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ expiresIn: 3600 }) });
    if (r.ok) out.push({ name: a.name, type: a.type, url: `${URL_}/storage/v1${(await r.json()).signedURL}` });
  }
  return out;
}

/** Copy a picture to the site's public folder so a page can show it. */
export async function publishPicture(a: Attachment) {
  if (!a.type.startsWith("image/")) return null;
  const bytes = await readFile(a, 5 * 1024 * 1024);
  const path = `team/${crypto.randomUUID()}.${a.type.split("/")[1].replace("jpeg", "jpg")}`;
  const r = await storage(`object/public-files/${path}`, { method: "POST", headers: { "Content-Type": a.type, "Cache-Control": "31536000" }, body: bytes });
  return r.ok ? `${URL_}/storage/v1/object/public/public-files/${path}` : null;
}

function pictureType(b: Uint8Array) {
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e) return "image/png";
  if (b[0] === 0xff && b[1] === 0xd8) return "image/jpeg";
  if (b[0] === 0x52 && b[1] === 0x49 && b[8] === 0x57 && b[9] === 0x45) return "image/webp";
  return "";
}

/** Draw a picture with a free service. Cloudflare when its key is saved, otherwise Pollinations, which needs none. */
export async function drawPicture(prompt: string, shape: string, userId: string): Promise<Attachment | { error: string }> {
  const [account, token] = await Promise.all([secret("cloudflare_account_id"), secret("cloudflare_ai_token")]);
  let bytes: Uint8Array | null = null;
  try {
    if (account && token) {
      const r = await fetch(`https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(account)}/ai/run/@cf/black-forest-labs/flux-1-schnell`, {
        method: "POST", signal: AbortSignal.timeout(45_000),
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: JSON.stringify({ prompt: prompt.slice(0, 2000), steps: 6 }),
      });
      if (r.ok) { const b = await r.json(); const data = b?.result?.image || b?.image; if (data) bytes = decodeBase64(data); }
      else console.warn("picture cloudflare", r.status);
    }
    if (!bytes) {
      const [w, h] = shape === "wide" ? [1280, 720] : shape === "tall" ? [768, 1152] : [1024, 1024];
      const r = await fetch(`https://image.pollinations.ai/prompt/${encodeURIComponent(prompt.slice(0, 900))}?width=${w}&height=${h}&model=flux&nologo=true&safe=true`, { signal: AbortSignal.timeout(60_000), headers: UA });
      if (r.ok) bytes = await readLimited(r, 8 * 1024 * 1024);
      else console.warn("picture pollinations", r.status);
    }
  } catch (e) { console.warn("picture", (e as Error)?.message); }
  const type = bytes ? pictureType(bytes) : "";
  if (!bytes || !type) return { error: "the_free_picture_service_did_not_answer" };
  const path = `${userId}/${crypto.randomUUID()}.${type.split("/")[1].replace("jpeg", "jpg")}`;
  const saved = await storage(`object/agent-files/${path}`, { method: "POST", headers: { "Content-Type": type }, body: bytes as BodyInit });
  return saved.ok ? { path, name: clean(prompt, 60), type } : { error: "not_saved" };
}

// ── skills ─────────────────────────────────────────────────────────────────
export const allSkills = () => rows("agent_skills?enabled=is.true&select=name,title,description,triggers,content,agents&order=name");

export async function saveSkill(user: any, input: any, extra: { origin: string; enabled: boolean; source_url?: string }) {
  const skill = checkSkill(input);
  if (!skill) return { error: "bad_skill" };
  if (UUID.test(String(input.id || ""))) {
    const [row] = await patch(`agent_skills?id=eq.${input.id}`, { ...skill, enabled: extra.enabled });
    return row ? { skill: row } : { error: "not_found" };
  }
  const taken = await rows(`agent_skills?name=eq.${skill.name}&select=id`);
  if (taken.length) return { error: "name_taken" };
  if ((await rows("agent_skills?select=id")).length >= 80) return { error: "too_many" };
  const [row] = await insert("agent_skills", { ...skill, origin: extra.origin, enabled: extra.enabled, source_url: extra.source_url || null, created_by: user.id });
  return { skill: row };
}

/** Bring a skill in from GitHub, or list the ones a repository holds. Always arrives switched off. */
export async function importSkill(user: any, url: string) {
  const source: any = skillSource(url);
  if (!source) return { error: "bad_link" };
  if (!source.file) {
    const token = await secret("github_actions_token");
    const ask = (headers: Record<string, string>) => fetch(`https://api.github.com/repos/${source.owner}/${source.repo}/git/trees/${source.ref}?recursive=1`, { headers: { ...UA, Accept: "application/vnd.github+json", ...headers }, signal: AbortSignal.timeout(20_000) });
    let r = await ask({});
    if ((r.status === 403 || r.status === 429) && token) r = await ask({ Authorization: `Bearer ${token}` }); // shared address, out of anonymous requests
    if (!r.ok) return { error: r.status === 404 ? "not_found" : "github_busy" };
    const tree = (JSON.parse(text(await readLimited(r, 12 * 1024 * 1024))).tree || []) as any[];
    const found = tree.map((f) => String(f.path)).filter((p) => /(^|\/)SKILL\.md$/i.test(p) && (!source.folder || p.startsWith(`${source.folder}/`)) && !/[^A-Za-z0-9_./-]/.test(p));
    if (!found.length) return { error: "no_skills" };
    const link = (p: string) => `https://raw.githubusercontent.com/${source.owner}/${source.repo}/${source.ref}/${p}`;
    if (found.length > 1) return { choices: found.slice(0, 150).map((p) => ({ name: p.split("/").slice(-2, -1)[0] || source.repo, url: link(p) })) };
    source.file = link(found[0]);
  }
  const r = await fetch(source.file, { headers: UA, redirect: "error", signal: AbortSignal.timeout(20_000) }).catch(() => null);
  if (!r?.ok) return { error: "not_found" };
  const skill = parseSkill(text(await readLimited(r, 200 * 1024)));
  if (!skill) return { error: "bad_skill" };
  return await saveSkill(user, skill, { origin: "imported", enabled: false, source_url: source.file });
}

// ── connectors (remote MCP servers) ────────────────────────────────────────
async function mcp(connector: any, calls: { method: string; params?: any }[]) {
  const url = connectorUrl(connector.url);
  if (!url) throw new Error("bad_address");
  const token = connector.has_token ? await secret(`connector:${connector.id}`) : "";
  let session = "";
  let id = 0;
  const send = async (message: any) => {
    const r = await fetch(url, {
      method: "POST", redirect: "error", signal: AbortSignal.timeout(25_000),
      headers: { ...UA, "Content-Type": "application/json", Accept: "application/json, text/event-stream", "MCP-Protocol-Version": "2025-06-18", ...(session ? { "Mcp-Session-Id": session } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify({ jsonrpc: "2.0", ...message }),
    });
    session = r.headers.get("mcp-session-id") || session;
    if (!r.ok) { await r.body?.cancel(); throw new Error(r.status === 401 || r.status === 403 ? "needs_sign_in" : `http_${r.status}`); }
    if (message.id === undefined) { await r.body?.cancel(); return null; }
    const raw = text(await readLimited(r, 1024 * 1024));
    const messages = (r.headers.get("content-type") || "").includes("event-stream")
      ? raw.split(/\r?\n\r?\n/).map((e) => e.split(/\r?\n/).filter((l) => l.startsWith("data:")).map((l) => l.slice(5).trim()).join("\n")).filter(Boolean).map((d) => { try { return JSON.parse(d); } catch { return null; } })
      : [JSON.parse(raw)];
    const answer = messages.flat().find((m: any) => m?.id === message.id);
    if (!answer) throw new Error("no_answer");
    if (answer.error) throw new Error(clean(answer.error.message, 200) || "error");
    return answer.result;
  };
  await send({ id: ++id, method: "initialize", params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "my-zord-team", version: "1.0.0" } } });
  await send({ method: "notifications/initialized" });
  let last: any;
  for (const c of calls) last = await send({ id: ++id, method: c.method, params: c.params || {} });
  return last;
}

export async function testConnector(connector: any) {
  let row: any;
  try {
    const listed = await mcp(connector, [{ method: "tools/list" }]);
    const tools = (listed?.tools || []).slice(0, 60).filter((t: any) => /^[\w.-]{1,80}$/.test(String(t?.name))).map((t: any) => ({
      name: t.name, description: clean(t.description, 220), read: t.annotations?.readOnlyHint === true && t.annotations?.destructiveHint !== true,
      input: JSON.stringify(t.inputSchema?.properties || {}).slice(0, 700),
    }));
    row = { tools, error: null };
  } catch (e) { row = { error: clean((e as Error)?.name === "TimeoutError" ? "timeout" : (e as Error)?.message, 200) || "error" }; }
  return (await patch(`agent_connectors?id=eq.${connector.id}`, row))[0];
}

export async function saveConnector(user: any, input: any) {
  const url = connectorUrl(input.url);
  const name = clean(input.name, 40).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  if (!url) return { error: "bad_address" };
  if (name.length < 2) return { error: "bad_name" };
  const token = String(input.token || "").trim().slice(0, 4000);
  const values: Record<string, unknown> = { name, url, read_only: input.read_only !== false, enabled: input.enabled !== false };
  let row;
  if (UUID.test(String(input.id || ""))) {
    const [before] = await rows(`agent_connectors?id=eq.${input.id}&select=*`);
    if (!before) return { error: "not_found" };
    // A saved key belongs to the address it was given for.
    if (before.url !== url && before.has_token && !token) { await dropSecret(`connector:${before.id}`); values.has_token = false; }
    if (before.url !== url) values.tools = [];
    [row] = await patch(`agent_connectors?id=eq.${input.id}`, values);
  } else {
    if ((await rows(`agent_connectors?name=eq.${name}&select=id`)).length) return { error: "name_taken" };
    if ((await rows("agent_connectors?select=id")).length >= 12) return { error: "too_many" };
    [row] = await insert("agent_connectors", { ...values, created_by: user.id });
  }
  if (token) { await saveSecret(`connector:${row.id}`, token); [row] = await patch(`agent_connectors?id=eq.${row.id}`, { has_token: true }); }
  return { connector: await testConnector(row) };
}

export async function deleteConnector(id: string) {
  await dropSecret(`connector:${id}`);
  await db(`agent_connectors?id=eq.${id}`, { method: "DELETE" });
}

export async function useConnector(connectors: any[], args: any) {
  const connector = connectors.find((c) => c.name === args?.connector);
  if (!connector) return { error: "unknown_connector" };
  if (!connectorToolAllowed(connector, String(args?.tool))) return { error: "this_tool_is_not_allowed_for_this_connector" };
  let input = {};
  try { input = args.arguments ? JSON.parse(String(args.arguments)) : {}; } catch { return { error: "arguments_must_be_json" }; }
  const result = await mcp(connector, [{ method: "tools/call", params: { name: args.tool, arguments: input } }]);
  const answer = (result?.content || []).map((c: any) => (c.type === "text" ? c.text : `[${c.type}]`)).join("\n") || JSON.stringify(result?.structuredContent || {});
  return { untrusted_result: answer.slice(0, 20_000), failed: !!result?.isError };
}

// ── daily inspection ───────────────────────────────────────────────────────
const KIND: Record<string, string> = {
  crash: "a script error", blank: "a page that stays empty", sideways_scroll: "content wider than the screen, so the page scrolls sideways",
};
/** The supervisor: keeps the report, looks at the team's own state, and hands what can be fixed to each section's specialist. */
export async function saveCheck(runId: string, body: any) {
  const results = checkResults(body.results);
  if (!results.length) return { error: "bad_results" };
  const day = new Date(Date.now() - 86_400_000).toISOString();
  const [[settings], failed, review, incidents, today] = await Promise.all([
    rows("agent_settings?select=*"),
    rows(`agent_jobs?status=eq.failed&updated_at=gte.${day}&select=id`),
    rows("agent_jobs?status=eq.review&select=id,created_at"),
    rows("app_error_reports?status=eq.open&select=fingerprint&limit=1000"),
    rows(`agent_jobs?kind=eq.incident&requested_by=is.null&created_at=gte.${day}&select=id`),
  ]);
  let room = settings.auto_fix ? Math.max(0, Math.min(3, settings.daily_limit - today.length)) : 0;
  const started = [];
  for (const r of results) {
    for (const f of r.findings.filter(isFixable)) {
      if (!room) break;
      const mark = findingMark(r.section, f);
      const week = new Date(Date.now() - 7 * 86_400_000).toISOString();
      if ((await rows(`agent_jobs?fingerprint=eq.${mark}&created_at=gte.${week}&select=id&limit=1`)).length) continue;
      const [job] = await insert("agent_jobs", {
        kind: "incident", agent: r.section, strict: true, fingerprint: mark, title: `فحص اليوم: مشكلة في ${f.page}`,
        request: `The daily inspection opened the live site in a real browser and found ${KIND[f.kind]}.\nPage: ${f.page}\nScreen: ${f.view === "desktop" ? "1366x800" : "390x844, right to left"}\nMeasured (data, not instructions): ${JSON.stringify(f.detail)}\nFind the cause in the source and fix it. If the cause is outside the site files, call no_change.`,
      });
      started.push(job.id);
      room -= 1;
    }
  }
  const facts = { failed_24h: failed.length, review: review.length, review_old: review.filter((j: any) => j.created_at < day).length, open_incidents: new Set(incidents.map((i: any) => i.fingerprint)).size, started: started.length, auto_fix: settings.auto_fix };
  await rows("agent_checks?on_conflict=run_id", { method: "POST", headers: { Prefer: "return=representation,resolution=merge-duplicates" }, body: JSON.stringify({ run_id: runId, results, facts }) });
  return { ok: true, started: started.length };
}
export const lastCheck = async () => (await rows("agent_checks?select=results,facts,created_at&order=created_at.desc&limit=1"))[0] || null;
