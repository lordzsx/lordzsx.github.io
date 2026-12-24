// Database access shared by the parts of the site-agents function.
export const URL_ = Deno.env.get("SUPABASE_URL")!;
export const SRK = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
export const REPO = "lordzsx/lordzsx.github.io";

export const db = (path: string, init: RequestInit = {}) =>
  fetch(`${URL_}/rest/v1/${path}`, { ...init, headers: { apikey: SRK, Authorization: `Bearer ${SRK}`, "Content-Type": "application/json", ...(init.headers || {}) } });
export async function rows(path: string, init: RequestInit = {}) {
  const r = await db(path, init);
  if (!r.ok) throw new Error(`db ${r.status}`);
  return await r.json();
}
export const insert = (table: string, row: unknown) =>
  rows(table, { method: "POST", headers: { Prefer: "return=representation" }, body: JSON.stringify(row) });
/** Update that only lands while the row still matches the filter. */
export const patch = (path: string, row: Record<string, unknown>) =>
  rows(path, { method: "PATCH", headers: { Prefer: "return=representation" }, body: JSON.stringify({ ...row, updated_at: new Date().toISOString() }) });

export async function secret(name: string) {
  const r = await rows(`app_secrets?name=eq.${encodeURIComponent(name)}&select=value`).catch(() => []);
  return r?.[0]?.value || "";
}
export const saveSecret = (name: string, value: string) =>
  rows("app_secrets?on_conflict=name", { method: "POST", headers: { Prefer: "return=representation,resolution=merge-duplicates" }, body: JSON.stringify({ name, value }) });
export const dropSecret = (name: string) => db(`app_secrets?name=eq.${encodeURIComponent(name)}`, { method: "DELETE" });

export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Read at most `max` bytes of an answer, so no outside server can fill the memory. */
export async function readLimited(r: Response, max: number) {
  const reader = r.body?.getReader();
  if (!reader) return new Uint8Array();
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > max) { await reader.cancel(); throw new Error("too_large"); }
    chunks.push(value);
  }
  const out = new Uint8Array(size);
  let at = 0;
  for (const c of chunks) { out.set(c, at); at += c.length; }
  return out;
}
