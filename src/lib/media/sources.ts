/**
 * Media sources — ONLY things the user owns or links themselves:
 *  - a folder on this device (File System Access API; on browsers without it,
 *    e.g. Android Chrome / the APK WebView, a folder picked with
 *    <input webkitdirectory> that stays available for this session)
 *  - a folder in the user's own Google Drive (read-only OAuth, see drive.ts)
 *  - direct media links the user pastes for a work
 * No third-party site scraping of any kind.
 *
 * Every source is exposed through the same small Adapter interface so the
 * indexer and the cache never care where a file lives.
 */
import { idbGet, idbSet, idbDel } from './db';
import { driveList, driveRead } from './drive';
import { isJunk } from './naming';

export type SourceKind = 'fs' | 'session' | 'drive' | 'url';

/** Where something lives inside a source: a path of names (+ Drive id). */
export interface Loc { path: string[]; id?: string }
export interface DirEntry { name: string; isDir: boolean; size?: number; id?: string; mime?: string }

export interface Adapter {
  kind: SourceKind;
  label: string;
  list(dir: Loc): Promise<DirEntry[]>;
  read(file: Loc, signal?: AbortSignal): Promise<Blob>;
  /** A URL the <video> element can stream directly (no full download), if possible. */
  streamUrl?(file: Loc): Promise<string | null>;
}

/** Saved description of a source (the handle / files themselves are kept elsewhere). */
export interface SourceConfig { kind: SourceKind; label: string; driveId?: string; urls?: string[] }

export class PermissionNeeded extends Error {
  constructor() { super('يلزم السماح بالوصول إلى المجلد مرة أخرى'); this.name = 'PermissionNeeded'; }
}
export class SourceOffline extends Error {
  constructor(message = 'المصدر غير متصل في هذه الجلسة — أعد اختيار المجلد') { super(message); this.name = 'SourceOffline'; }
}

export const fsAccessSupported = () => typeof window !== 'undefined' && 'showDirectoryPicker' in window;

// ── Local folder via File System Access API ──────────────────────────────────
type DirHandle = any; // FileSystemDirectoryHandle (typed loosely: not in every TS lib)

async function ensurePermission(handle: DirHandle, interactive: boolean): Promise<boolean> {
  try {
    if ((await handle.queryPermission?.({ mode: 'read' })) === 'granted') return true;
    if (!interactive) return false;
    return (await handle.requestPermission?.({ mode: 'read' })) === 'granted';
  } catch { return false; }
}

async function walk(root: DirHandle, path: string[]): Promise<DirHandle> {
  let h = root;
  for (const p of path) h = await h.getDirectoryHandle(p);
  return h;
}

function fsAdapter(handle: DirHandle, label: string): Adapter {
  return {
    kind: 'fs', label,
    async list(dir) {
      if (!(await ensurePermission(handle, false))) throw new PermissionNeeded();
      const h = await walk(handle, dir.path);
      const out: DirEntry[] = [];
      for await (const [name, child] of h.entries()) {
        if (isJunk(name)) continue;
        if (child.kind === 'directory') out.push({ name, isDir: true });
        else out.push({ name, isDir: false });
      }
      return out;
    },
    async read(file) {
      if (!(await ensurePermission(handle, false))) throw new PermissionNeeded();
      const parent = await walk(handle, file.path.slice(0, -1));
      const fh = await parent.getFileHandle(file.path[file.path.length - 1]);
      return fh.getFile();
    },
    async streamUrl(file) {
      // A File from disk streams fine through an object URL (no copy is made).
      return URL.createObjectURL(await this.read(file));
    },
  };
}

// ── Local folder picked with <input webkitdirectory> (session only) ─────────
function sessionAdapter(files: File[], label: string): Adapter {
  // Paths are relative to the picked folder (its own name is dropped).
  const byPath = new Map<string, File>();
  for (const f of files) {
    const rel = ((f as any).webkitRelativePath || f.name).split('/').slice(1).join('/') || f.name;
    byPath.set(rel, f);
  }
  return {
    kind: 'session', label,
    async list(dir) {
      const prefix = dir.path.length ? dir.path.join('/') + '/' : '';
      const seen = new Map<string, DirEntry>();
      byPath.forEach((f, p) => {
        if (!p.startsWith(prefix)) return;
        const rest = p.slice(prefix.length).split('/');
        const name = rest[0];
        if (!name || isJunk(name) || seen.has(name)) return;
        seen.set(name, rest.length > 1 ? { name, isDir: true } : { name, isDir: false, size: f.size });
      });
      return [...seen.values()];
    },
    async read(file) {
      const f = byPath.get(file.path.join('/'));
      if (!f) throw new SourceOffline();
      return f;
    },
    async streamUrl(file) { return URL.createObjectURL(await this.read(file)); },
  };
}

// ── Google Drive (user's own folder) ─────────────────────────────────────────
function driveAdapter(rootId: string, label: string): Adapter {
  return {
    kind: 'drive', label,
    async list(dir) {
      const items = await driveList(dir.id || rootId);
      return items.filter((x) => !isJunk(x.name)).map((x) => ({ name: x.name, isDir: x.isDir, size: x.size, id: x.id, mime: x.mime }));
    },
    async read(file, signal) {
      if (!file.id) throw new Error('ملف Drive بلا معرّف');
      return driveRead(file.id, signal);
    },
    // Drive needs an Authorization header, which <video src> cannot send, so
    // Drive files are fetched first (streamUrl = null → caller downloads).
    async streamUrl() { return null; },
  };
}

// ── Direct links (one URL per episode / chapter, pasted by the user) ─────────
function urlAdapter(label: string): Adapter {
  return {
    kind: 'url', label,
    async list() { return []; },
    async read(file, signal) {
      const url = file.id || '';
      const r = await fetch(url, { signal });
      if (!r.ok) throw new Error(`تعذّر تحميل الرابط (${r.status})`);
      return r.blob();
    },
    async streamUrl(file) { return file.id || null; },
  };
}

// ── Saved sources: the library root + optional per-work folders ──────────────
const ROOT_KEY = 'zord_media_root';
const workKey = (type: string, malId: string) => `zord_media_work_${type}_${malId}`;
const sessionFiles = new Map<string, { files: File[]; label: string }>(); // key → files picked this session

function readCfg(key: string): SourceConfig | null {
  try { return JSON.parse(localStorage.getItem(key) || 'null'); } catch { return null; }
}
function writeCfg(key: string, cfg: SourceConfig | null) {
  try { cfg ? localStorage.setItem(key, JSON.stringify(cfg)) : localStorage.removeItem(key); } catch { /* full */ }
  window.dispatchEvent(new Event('zord_media_sources_changed'));
}

export const getRootConfig = () => readCfg(ROOT_KEY);
export const getWorkConfig = (type: string, malId: string) => readCfg(workKey(type, malId));

/** Ask the user for a folder. Returns the saved config, or null if cancelled. */
export async function pickFolder(target: { type: string; malId: string } | null): Promise<SourceConfig | null> {
  const key = target ? workKey(target.type, target.malId) : ROOT_KEY;
  const handleKey = target ? `work:${target.type}:${target.malId}` : 'root';
  if (fsAccessSupported()) {
    try {
      const handle = await (window as any).showDirectoryPicker({ id: target ? 'zord-work' : 'zord-library', mode: 'read' });
      await idbSet('handles', handleKey, handle);
      const cfg: SourceConfig = { kind: 'fs', label: handle.name };
      writeCfg(key, cfg);
      return cfg;
    } catch (e: any) {
      if (e?.name === 'AbortError') return null;
      // Some embedded browsers expose the API but block it — fall through.
    }
  }
  const files = await pickWithInput();
  if (!files || !files.length) return null;
  const label = ((files[0] as any).webkitRelativePath || '').split('/')[0] || 'مجلد';
  sessionFiles.set(handleKey, { files, label });
  const cfg: SourceConfig = { kind: 'session', label };
  writeCfg(key, cfg);
  return cfg;
}

function pickWithInput(): Promise<File[] | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    (input as any).webkitdirectory = true;
    input.multiple = true;
    input.style.display = 'none';
    input.onchange = () => { resolve(input.files ? [...input.files] : null); input.remove(); };
    // "cancel" fires on modern browsers; older ones simply never resolve, which is harmless
    input.addEventListener('cancel', () => { resolve(null); input.remove(); });
    document.body.appendChild(input);
    input.click();
  });
}

export function setDriveFolder(target: { type: string; malId: string } | null, driveId: string, label: string) {
  writeCfg(target ? workKey(target.type, target.malId) : ROOT_KEY, { kind: 'drive', label, driveId });
}

export function setWorkUrls(type: string, malId: string, urls: string[]) {
  const clean = urls.map((u) => u.trim()).filter((u) => /^https?:\/\//i.test(u));
  writeCfg(workKey(type, malId), clean.length ? { kind: 'url', label: 'روابط مباشرة', urls: clean } : null);
}

export async function forgetSource(target: { type: string; malId: string } | null) {
  const handleKey = target ? `work:${target.type}:${target.malId}` : 'root';
  sessionFiles.delete(handleKey);
  try { await idbDel('handles', handleKey); } catch { /* ignore */ }
  writeCfg(target ? workKey(target.type, target.malId) : ROOT_KEY, null);
}

/**
 * Build the adapter for a saved source. With `interactive` (must be inside a
 * user tap) the browser may show its "allow access" prompt for a local folder.
 */
export async function openSource(target: { type: string; malId: string } | null, interactive = false): Promise<Adapter | null> {
  const cfg = target ? getWorkConfig(target.type, target.malId) : getRootConfig();
  if (!cfg) return null;
  const handleKey = target ? `work:${target.type}:${target.malId}` : 'root';
  if (cfg.kind === 'fs') {
    const handle = await idbGet<any>('handles', handleKey);
    if (!handle) throw new SourceOffline('لم يعد المجلد محفوظاً — اختره من جديد');
    if (!(await ensurePermission(handle, interactive))) throw new PermissionNeeded();
    return fsAdapter(handle, cfg.label);
  }
  if (cfg.kind === 'session') {
    const s = sessionFiles.get(handleKey);
    if (!s) throw new SourceOffline();
    return sessionAdapter(s.files, cfg.label);
  }
  if (cfg.kind === 'drive' && cfg.driveId) return driveAdapter(cfg.driveId, cfg.label);
  if (cfg.kind === 'url') return urlAdapter(cfg.label);
  return null;
}

export const sourceKindLabel: Record<SourceKind, string> = {
  fs: 'مجلد على الجهاز',
  session: 'مجلد على الجهاز (لهذه الجلسة)',
  drive: 'Google Drive',
  url: 'روابط مباشرة',
};
