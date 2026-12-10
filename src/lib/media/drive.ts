/**
 * Google Drive — read-only access to a folder in the USER'S OWN Drive.
 *
 * Uses Google Identity Services (token model) with the `drive.readonly` scope.
 * Requires an OAuth "Web application" client ID from Google Cloud Console with
 * this site's origin added and the Google Drive API enabled. The ID comes from
 * VITE_GOOGLE_CLIENT_ID at build time, or can be pasted in Settings.
 */

const SCOPE = 'https://www.googleapis.com/auth/drive.readonly';
const API = 'https://www.googleapis.com/drive/v3';
const CLIENT_KEY = 'zord_google_client_id';
const TOKEN_KEY = 'zord_drive_token';

export class DriveAuthNeeded extends Error {
  constructor(message = 'سجّل الدخول إلى Google Drive للمتابعة') { super(message); this.name = 'DriveAuthNeeded'; }
}

export function getDriveClientId(): string {
  const env = (import.meta as any).env?.VITE_GOOGLE_CLIENT_ID || '';
  try { return localStorage.getItem(CLIENT_KEY) || env; } catch { return env; }
}
export function setDriveClientId(id: string) {
  try { id.trim() ? localStorage.setItem(CLIENT_KEY, id.trim()) : localStorage.removeItem(CLIENT_KEY); } catch { /* ignore */ }
}

let gisLoading: Promise<void> | null = null;
function loadGis(): Promise<void> {
  if ((window as any).google?.accounts?.oauth2) return Promise.resolve();
  if (gisLoading) return gisLoading;
  gisLoading = new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = 'https://accounts.google.com/gsi/client';
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => { gisLoading = null; reject(new Error('تعذّر تحميل خدمة Google')); };
    document.head.appendChild(s);
  });
  return gisLoading;
}

type Tok = { access_token: string; expires_at: number };
function readToken(): Tok | null {
  try {
    const t = JSON.parse(sessionStorage.getItem(TOKEN_KEY) || 'null');
    return t && t.expires_at > Date.now() + 60_000 ? t : null;
  } catch { return null; }
}

/** Get an access token. `interactive` must be called from a user tap. */
export async function driveToken(interactive = false): Promise<string> {
  const cached = readToken();
  if (cached) return cached.access_token;
  if (!interactive) throw new DriveAuthNeeded();
  const clientId = getDriveClientId();
  if (!clientId) throw new Error('أضف معرّف عميل Google (Client ID) في الإعدادات أولاً');
  await loadGis();
  return new Promise((resolve, reject) => {
    const client = (window as any).google.accounts.oauth2.initTokenClient({
      client_id: clientId,
      scope: SCOPE,
      callback: (resp: any) => {
        if (resp?.error || !resp?.access_token) { reject(new Error('لم يتم منح الإذن للوصول إلى Drive')); return; }
        const tok: Tok = { access_token: resp.access_token, expires_at: Date.now() + (Number(resp.expires_in) || 3600) * 1000 };
        try { sessionStorage.setItem(TOKEN_KEY, JSON.stringify(tok)); } catch { /* ignore */ }
        resolve(tok.access_token);
      },
      error_callback: () => reject(new Error('أُغلقت نافذة تسجيل الدخول')),
    });
    client.requestAccessToken({ prompt: '' });
  });
}

export const driveConnected = () => !!readToken();
export function driveSignOut() { try { sessionStorage.removeItem(TOKEN_KEY); } catch { /* ignore */ } }

async function api(path: string, init: RequestInit = {}): Promise<Response> {
  const token = await driveToken(false);
  const r = await fetch(`${API}${path}`, { ...init, headers: { ...(init.headers || {}), Authorization: `Bearer ${token}` } });
  if (r.status === 401) { driveSignOut(); throw new DriveAuthNeeded(); }
  if (!r.ok) throw new Error(`Google Drive: ${r.status}`);
  return r;
}

export interface DriveItem { id: string; name: string; isDir: boolean; size?: number; mime: string }

export async function driveList(folderId: string): Promise<DriveItem[]> {
  const out: DriveItem[] = [];
  let pageToken = '';
  for (let i = 0; i < 20; i++) {
    const q = encodeURIComponent(`'${folderId.replace(/'/g, '')}' in parents and trashed = false`);
    const r = await api(`/files?q=${q}&fields=nextPageToken,files(id,name,mimeType,size)&pageSize=1000&supportsAllDrives=true&includeItemsFromAllDrives=true${pageToken ? `&pageToken=${pageToken}` : ''}`);
    const j = await r.json();
    for (const f of j.files || []) {
      out.push({ id: f.id, name: f.name, mime: f.mimeType, isDir: f.mimeType === 'application/vnd.google-apps.folder', size: f.size ? Number(f.size) : undefined });
    }
    if (!j.nextPageToken) break;
    pageToken = j.nextPageToken;
  }
  return out;
}

export async function driveRead(fileId: string, signal?: AbortSignal): Promise<Blob> {
  const r = await api(`/files/${encodeURIComponent(fileId)}?alt=media&supportsAllDrives=true`, { signal });
  return r.blob();
}

export async function driveFolderName(folderId: string): Promise<string> {
  const r = await api(`/files/${encodeURIComponent(folderId)}?fields=name,mimeType&supportsAllDrives=true`);
  const j = await r.json();
  if (j.mimeType !== 'application/vnd.google-apps.folder') throw new Error('هذا الرابط ليس مجلداً');
  return j.name;
}

/** Accepts a folder link (…/folders/<id>) or a bare id. */
export function parseDriveFolderId(input: string): string | null {
  const s = String(input || '').trim();
  const m = s.match(/folders\/([A-Za-z0-9_-]{10,})/) || s.match(/[?&]id=([A-Za-z0-9_-]{10,})/);
  if (m) return m[1];
  return /^[A-Za-z0-9_-]{10,}$/.test(s) ? s : null;
}
