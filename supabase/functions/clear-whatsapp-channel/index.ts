// Admin-only maintenance tool: wipes every post currently in the official
// My Zord WhatsApp Channel (via the Whapi.Cloud gateway already used by
// supabase/functions/announce). Irreversible — there is no "undo" on the
// WhatsApp side once a channel post is deleted.
//
// The WhatsApp API credentials (whatsapp_api_token / whatsapp_channel_id)
// never leave this server: they are read from app_secrets here, used to
// call Whapi.Cloud, and never echoed back in any response.
//
// POST { action: "inspect" }
//   Read-only. Fetches ONE page of channel messages as-is and returns the
//   raw shape (top-level keys, array length, first item) so the exact
//   Whapi response schema can be confirmed before anything depends on it —
//   their public docs for this endpoint don't publish a sample body.
//
// POST { action: "count" }
//   Read-only. Paginates through the whole channel history and returns how
//   many posts currently exist. Nothing is deleted.
//
// POST { action: "delete", confirm: "DELETE" }
//   Paginates through the whole channel history and deletes every post
//   found, one DELETE call per message id. Requires the literal string
//   "DELETE" in `confirm` as a guard against an accidental click.
//   Returns { found, deleted, failed } — counts only.
//
// Only signed-in admins (profiles.role = 'admin' or an admin_role) may call
// this at all — same check as supabase/functions/announce.
import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...CORS, "Content-Type": "application/json" } });
const URL_ = Deno.env.get("SUPABASE_URL")!;
const SRK = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const db = (path: string, init: RequestInit = {}) =>
  fetch(`${URL_}/rest/v1/${path}`, { ...init, headers: { apikey: SRK, Authorization: `Bearer ${SRK}`, "Content-Type": "application/json", ...(init.headers || {}) } });

async function secrets() {
  const r = await db("app_secrets?select=name,value");
  const rows = r.ok ? await r.json() : [];
  const m: Record<string, string> = Object.fromEntries(rows.map((x: any) => [x.name, x.value]));
  return {
    waApiBase: Deno.env.get("WHATSAPP_API_BASE") || m.whatsapp_api_base || "https://gate.whapi.cloud",
    waToken: Deno.env.get("WHATSAPP_API_TOKEN") || m.whatsapp_api_token || "",
    waChannel: Deno.env.get("WHATSAPP_CHANNEL_ID") || m.whatsapp_channel_id || "",
  };
}

async function callerIsAdmin(auth: string | null) {
  const token = (auth || "").replace(/^Bearer\s+/i, "");
  const u = await fetch(`${URL_}/auth/v1/user`, { headers: { apikey: SRK, Authorization: `Bearer ${token}` } });
  if (!u.ok) return null;
  const user = await u.json();
  const p = await db(`profiles?id=eq.${user.id}&select=role,admin_role,suspended`);
  const rows = p.ok ? await p.json() : [];
  const pr = rows?.[0];
  if (!pr || pr.suspended) return null;
  return pr.role === "admin" || (pr.admin_role && pr.admin_role !== "user") ? user : null;
}

// Pulls whatever array of message objects the response actually contains,
// trying the shapes Whapi.Cloud is known to use elsewhere in its API
// (a bare array, or one nested under a common key) since this endpoint's
// docs don't publish a sample body.
function extractMessages(parsed: any): any[] {
  if (Array.isArray(parsed)) return parsed;
  for (const key of ["messages", "data", "list", "items"]) {
    if (Array.isArray(parsed?.[key])) return parsed[key];
  }
  return [];
}

function extractId(item: any): string | null {
  for (const key of ["id", "message_id", "messageId", "_id"]) {
    if (typeof item?.[key] === "string" && item[key]) return item[key];
  }
  return null;
}

// Best-effort cursor for the next page: Whapi's "before" param wants "a
// number"; try common timestamp-like fields on the oldest item returned.
function extractCursor(item: any): number | null {
  for (const key of ["timestamp", "t", "created", "id"]) {
    const v = item?.[key];
    if (typeof v === "number") return v;
    if (typeof v === "string" && /^\d+$/.test(v)) return Number(v);
  }
  return null;
}

async function fetchAllMessageIds(apiBase: string, token: string, channel: string) {
  const ids: string[] = [];
  let before: number | null = null;
  let firstPageRaw: any = null;
  for (let page = 0; page < 50; page++) { // hard cap: 50 pages * 500 = 25,000 messages
    const params = new URLSearchParams({ count: "500" });
    if (before != null) params.set("before", String(before));
    const r = await fetch(`${apiBase.replace(/\/$/, "")}/newsletters/${channel}/messages?${params}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!r.ok) break;
    const parsed = await r.json().catch(() => null);
    if (page === 0) firstPageRaw = parsed;
    const items = extractMessages(parsed);
    if (items.length === 0) break;
    for (const it of items) {
      const id = extractId(it);
      if (id) ids.push(id);
    }
    if (items.length < 500) break; // last page
    const cursor = extractCursor(items[items.length - 1]);
    if (cursor == null || cursor === before) break; // can't paginate further safely
    before = cursor;
  }
  return { ids, firstPageRaw };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);
  const admin = await callerIsAdmin(req.headers.get("Authorization"));
  if (!admin) return json({ error: "forbidden" }, 403);
  let body: any;
  try { body = JSON.parse((await req.text()).slice(0, 2000)); } catch { return json({ error: "bad_json" }, 400); }
  const action = body?.action;
  if (!["inspect", "count", "delete"].includes(action)) return json({ error: "invalid_action" }, 400);

  const s = await secrets();
  if (!s.waToken || !s.waChannel) return json({ error: "whatsapp_not_configured" }, 400);

  if (action === "inspect") {
    const r = await fetch(`${s.waApiBase.replace(/\/$/, "")}/newsletters/${s.waChannel}/messages?count=5`, {
      headers: { Authorization: `Bearer ${s.waToken}` },
    });
    const parsed = await r.json().catch(() => null);
    const items = extractMessages(parsed);
    return json({
      ok: r.ok,
      status: r.status,
      top_level_keys: parsed && typeof parsed === "object" ? Object.keys(parsed) : null,
      is_array: Array.isArray(parsed),
      array_len: items.length,
      sample_item: items[0] ?? null,
    });
  }

  const { ids, firstPageRaw } = await fetchAllMessageIds(s.waApiBase, s.waToken, s.waChannel);

  if (action === "count") {
    return json({ ok: true, found: ids.length, note: ids.length === 0 ? "لم يتم العثور على معرّفات رسائل — افحص /inspect أولاً" : undefined, debug_first_page: ids.length === 0 ? firstPageRaw : undefined });
  }

  // action === "delete"
  if (body?.confirm !== "DELETE") return json({ error: "confirmation_required", found: ids.length }, 400);
  let deleted = 0, failed = 0;
  for (const id of ids) {
    try {
      const r = await fetch(`${s.waApiBase.replace(/\/$/, "")}/messages/${id}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${s.waToken}` },
      });
      if (r.ok) deleted++; else failed++;
    } catch {
      failed++;
    }
  }
  await db("audit_log", { method: "POST", body: JSON.stringify({ user_id: admin.id, actor_user_id: admin.id, actor_email: admin.email, action: "clear_whatsapp_channel", target_type: "channels", target_label: `found=${ids.length} deleted=${deleted} failed=${failed}`, result: failed === 0 ? "success" : "partial", source: "clear-whatsapp-channel", severity: "warning" }) }).catch(() => {});
  return json({ ok: true, found: ids.length, deleted, failed });
});
