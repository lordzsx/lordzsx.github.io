/**
 * Episode / chapter indexing for ONE work.
 *
 * 1. Uses the work's own source if the user picked one for it, otherwise the
 *    library folder (finds the sub-folder whose name best matches the work's
 *    titles — also one level down inside "Anime" / "Manga" category folders).
 * 2. Lists episodes (.mp4 .mkv .webm .m4v .mov) or chapters (.cbz .zip, or
 *    folders of images) up to two levels deep, numbers them from their names,
 *    and sorts them naturally (01, 02, … 10, 10.5, 11).
 * 3. Saves the result in IndexedDB so the list shows instantly next time.
 */
import { idbGet, idbSet, idbDel } from './db';
import { openSource, getWorkConfig, getRootConfig, type Adapter, type Loc, type SourceKind } from './sources';
import { VIDEO_EXT, COMIC_EXT, IMAGE_EXT, SUB_EXT, naturalCompare, parseNumber, titleScore, stripExt, MATCH_THRESHOLD } from './naming';

export type MediaType = 'anime' | 'manga';

export interface SubRef { name: string; loc: Loc; lang: 'ar' | 'en' | string }
export interface MediaEntry {
  num: number;
  season: number | null;
  name: string;
  kind: 'video' | 'comic' | 'images';
  loc: Loc;
  size?: number;
  subs?: SubRef[];
}
export interface MediaIndex {
  key: string;
  type: MediaType;
  malId: string;
  scope: 'work' | 'root';
  source: SourceKind;
  sourceLabel: string;
  folder: string;          // matched folder name ('' for links)
  entries: MediaEntry[];
  indexedAt: number;
  status: 'ok' | 'no-match' | 'empty';
}

export interface WorkRef { type: MediaType; malId: string; titles: string[] }

export const indexKey = (type: string, malId: string) => `${type}:${malId}`;
export const getIndex = (type: string, malId: string) => idbGet<MediaIndex>('indexes', indexKey(type, malId)).catch(() => undefined);
export const dropIndex = (type: string, malId: string) => idbDel('indexes', indexKey(type, malId)).catch(() => {});

const CATEGORY = { anime: /anime|أنمي|انمي|series|tv/i, manga: /manga|manhwa|manhua|webtoon|comic|مانجا|مانهوا|مانها/i };

function subLang(name: string): string {
  if (/(^|[._\-\s[(])(ar|ara|arabic|عربي)([._\-\s\])]|$)/i.test(name)) return 'ar';
  if (/(^|[._\-\s[(])(en|eng|english)([._\-\s\])]|$)/i.test(name)) return 'en';
  return 'ar';
}

async function findWorkFolder(adapter: Adapter, work: WorkRef): Promise<{ loc: Loc; name: string } | null> {
  const top = (await adapter.list({ path: [] })).filter((e) => e.isDir);
  const candidates: { loc: Loc; name: string }[] = top.map((d) => ({ loc: { path: [d.name], id: d.id }, name: d.name }));
  // Look one level deeper inside category folders such as "Anime" or "Manga".
  for (const d of top) {
    if (!CATEGORY[work.type].test(d.name)) continue;
    try {
      const inner = (await adapter.list({ path: [d.name], id: d.id })).filter((e) => e.isDir);
      inner.forEach((x) => candidates.push({ loc: { path: [d.name, x.name], id: x.id }, name: x.name }));
    } catch { /* unreadable folder */ }
  }
  let best: { loc: Loc; name: string } | null = null;
  let bestScore = 0;
  for (const c of candidates) {
    const s = titleScore(c.name, work.titles);
    if (s > bestScore) { bestScore = s; best = c; }
  }
  return bestScore >= MATCH_THRESHOLD ? best : null;
}

async function collect(adapter: Adapter, type: MediaType, folder: Loc): Promise<MediaEntry[]> {
  const out: MediaEntry[] = [];
  const subs: { name: string; loc: Loc }[] = [];

  const visit = async (dir: Loc, depth: number, seasonHint: number | null) => {
    let items;
    try { items = await adapter.list(dir); } catch { return; }
    const files = items.filter((i) => !i.isDir);
    const dirs = items.filter((i) => i.isDir);
    const at = (e: { name: string; id?: string }): Loc => ({ path: [...dir.path, e.name], id: e.id });

    if (type === 'anime') {
      for (const f of files) {
        if (VIDEO_EXT.test(f.name)) {
          const p = parseNumber(f.name);
          out.push({ num: p.num ?? NaN, season: p.season ?? seasonHint, name: f.name, kind: 'video', loc: at(f), size: f.size });
        } else if (SUB_EXT.test(f.name)) subs.push({ name: f.name, loc: at(f) });
      }
    } else {
      for (const f of files) {
        if (COMIC_EXT.test(f.name)) {
          const p = parseNumber(f.name);
          out.push({ num: p.num ?? NaN, season: null, name: f.name, kind: 'comic', loc: at(f), size: f.size });
        }
      }
      // A folder that directly holds images is one chapter.
      if (depth > 0 && files.some((f) => IMAGE_EXT.test(f.name))) {
        const name = dir.path[dir.path.length - 1];
        const p = parseNumber(name);
        out.push({ num: p.num ?? NaN, season: null, name, kind: 'images', loc: dir, size: files.reduce((s, f) => s + (f.size || 0), 0) || undefined });
        return; // its sub-folders are not chapters
      }
    }
    if (depth >= 2) return;
    for (const d of dirs) {
      const season = parseNumber(d.name).season ?? (/(?:season|s)\s?(\d{1,2})$/i.exec(d.name)?.[1] ? Number(/(?:season|s)\s?(\d{1,2})$/i.exec(d.name)![1]) : seasonHint);
      await visit(at(d), depth + 1, season);
    }
  };
  await visit(folder, 0, null);

  // Files without a readable number keep their natural order.
  out.sort((a, b) => naturalCompare(a.name, b.name));
  let next = 1;
  for (const e of out) {
    if (Number.isNaN(e.num)) e.num = next;
    next = Math.floor(e.num) + 1;
  }
  // Attach subtitles to their video: same file stem, or same episode number.
  if (type === 'anime' && subs.length) {
    for (const e of out) {
      const stem = stripExt(e.name).toLowerCase();
      e.subs = subs
        .filter((s) => stripExt(s.name).toLowerCase().startsWith(stem) || parseNumber(s.name).num === e.num)
        .map((s) => ({ name: s.name, loc: s.loc, lang: subLang(s.name) }));
    }
  }
  // One entry per number (first one wins), ascending.
  const byNum = new Map<number, MediaEntry>();
  for (const e of out) if (!byNum.has(e.num)) byNum.set(e.num, e);
  return [...byNum.values()].sort((a, b) => a.num - b.num);
}

function urlEntries(type: MediaType, urls: string[]): MediaEntry[] {
  const out = urls.map((u, i) => {
    let name = u;
    try { name = decodeURIComponent(new URL(u).pathname.split('/').pop() || u); } catch { /* keep */ }
    const p = parseNumber(name);
    const kind: MediaEntry['kind'] = type === 'anime' ? 'video' : 'comic';
    return { num: p.num ?? i + 1, season: p.season, name, kind, loc: { path: [name], id: u } } as MediaEntry;
  });
  const byNum = new Map<number, MediaEntry>();
  out.forEach((e) => { if (!byNum.has(e.num)) byNum.set(e.num, e); });
  return [...byNum.values()].sort((a, b) => a.num - b.num);
}

/** True when this work can be indexed at all (it or the library has a source). */
export const hasAnySource = (type: string, malId: string) => !!(getWorkConfig(type, malId) || getRootConfig());

/**
 * (Re)build the index. `interactive` must come from a user tap so the browser
 * can show its folder-permission or Google sign-in prompt.
 */
export async function buildIndex(work: WorkRef, interactive = false): Promise<MediaIndex | null> {
  const target = { type: work.type, malId: String(work.malId) };
  const workCfg = getWorkConfig(target.type, target.malId);
  const scope: 'work' | 'root' = workCfg ? 'work' : 'root';
  const cfg = workCfg || getRootConfig();
  if (!cfg) return null;

  const base = { key: indexKey(work.type, target.malId), type: work.type, malId: target.malId, scope, source: cfg.kind, sourceLabel: cfg.label, indexedAt: Date.now() };
  let index: MediaIndex;

  if (cfg.kind === 'url') {
    const entries = urlEntries(work.type, cfg.urls || []);
    index = { ...base, folder: '', entries, status: entries.length ? 'ok' : 'empty' };
  } else {
    const adapter = await openSource(scope === 'work' ? target : null, interactive);
    if (!adapter) return null;
    let folder: { loc: Loc; name: string } | null;
    if (scope === 'work') folder = { loc: { path: [], id: cfg.driveId }, name: cfg.label };
    else folder = await findWorkFolder(adapter, work);
    if (!folder) {
      index = { ...base, folder: '', entries: [], status: 'no-match' };
    } else {
      const entries = await collect(adapter, work.type, folder.loc);
      index = { ...base, folder: folder.name, entries, status: entries.length ? 'ok' : 'empty' };
    }
  }
  try { await idbSet('indexes', index.key, index); } catch { /* storage full: still return it */ }
  return index;
}

/** Read the raw bytes of one entry from its source. */
export async function readEntry(index: MediaIndex, entry: MediaEntry, signal?: AbortSignal, interactive = false): Promise<Blob> {
  const adapter = await openSource(index.scope === 'work' ? { type: index.type, malId: index.malId } : null, interactive);
  if (!adapter) throw new Error('لم يعد المصدر متصلاً');
  if (index.source === 'url') {
    const r = await fetch(entry.loc.id || '', { signal });
    if (!r.ok) throw new Error(`تعذّر تحميل الرابط (${r.status})`);
    return r.blob();
  }
  return adapter.read(entry.loc, signal);
}

/** A URL the video element can play straight from the source, or null if it must be downloaded first. */
export async function streamEntry(index: MediaIndex, entry: MediaEntry, interactive = false): Promise<string | null> {
  if (index.source === 'url') return entry.loc.id || null;
  const adapter = await openSource(index.scope === 'work' ? { type: index.type, malId: index.malId } : null, interactive);
  return adapter?.streamUrl ? adapter.streamUrl(entry.loc) : null;
}

/** Subtitle files next to an episode, as text. */
export async function readSubs(index: MediaIndex, entry: MediaEntry): Promise<{ name: string; lang: string; text: string }[]> {
  if (!entry.subs?.length) return [];
  const adapter = await openSource(index.scope === 'work' ? { type: index.type, malId: index.malId } : null, false).catch(() => null);
  if (!adapter) return [];
  const out = [];
  for (const s of entry.subs) {
    try { out.push({ name: s.name, lang: s.lang, text: await (await adapter.read(s.loc)).text() }); } catch { /* skip */ }
  }
  return out;
}

/** Page images of a chapter entry (from a .cbz/.zip or an image folder), in reading order. */
export async function readChapterPages(index: MediaIndex, entry: MediaEntry, signal?: AbortSignal, interactive = false): Promise<Blob[]> {
  if (entry.kind === 'images') {
    const adapter = await openSource(index.scope === 'work' ? { type: index.type, malId: index.malId } : null, interactive);
    if (!adapter) throw new Error('لم يعد المصدر متصلاً');
    const files = (await adapter.list(entry.loc)).filter((f) => !f.isDir && IMAGE_EXT.test(f.name)).sort((a, b) => naturalCompare(a.name, b.name));
    const pages: Blob[] = [];
    for (const f of files) {
      if (signal?.aborted) throw new DOMException('aborted', 'AbortError');
      pages.push(await adapter.read({ path: [...entry.loc.path, f.name], id: f.id }, signal));
    }
    return pages;
  }
  return unzipPages(await readEntry(index, entry, signal, interactive));
}

const MIME: Record<string, string> = { png: 'image/png', webp: 'image/webp', gif: 'image/gif', avif: 'image/avif', bmp: 'image/bmp' };

/** .cbz / .zip → page images sorted naturally (junk entries skipped). */
export async function unzipPages(zipBlob: Blob): Promise<Blob[]> {
  const { default: JSZip } = await import('jszip');
  const zip = await JSZip.loadAsync(zipBlob);
  const entries = Object.values(zip.files)
    .filter((f: any) => !f.dir && IMAGE_EXT.test(f.name) && !/(^|\/)(__MACOSX|\.)/.test(f.name))
    .sort((a: any, b: any) => naturalCompare(a.name, b.name));
  const pages: Blob[] = [];
  for (const e of entries as any[]) {
    const ext = (e.name.split('.').pop() || '').toLowerCase();
    pages.push(new Blob([await e.async('blob')], { type: MIME[ext] || 'image/jpeg' }));
  }
  if (!pages.length) throw new Error('لا توجد صور داخل ملف الفصل');
  return pages;
}
