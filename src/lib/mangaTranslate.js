/**
 * mangaTranslate — device + shared cache in front of the `translate-page`
 * edge function (Gemini vision: finds every bubble and translates it).
 *
 * Why a server function: MangaDex serves page images without CORS headers, so
 * the browser cannot read their pixels. The function downloads the page, asks
 * Gemini, and caches the result per page+language for everyone.
 *
 * Everything here degrades to "no translation" instead of breaking the reader:
 * no session, function not deployed, rate limit, local file pages — the reader
 * keeps working and simply reports the state.
 */
import { supabase } from '@/api/base44Client';

const URL = import.meta.env.VITE_SUPABASE_URL;
const ANON = import.meta.env.VITE_SUPABASE_ANON_KEY;
const ENDPOINT = `${URL}/functions/v1/translate-page`;
const BRIDGE = 'https://mangabridge.kh-m-ezzi2023.workers.dev';
const PREFIX = 'zord_tr_';
const MAX_DEVICE_ENTRIES = 400;

const inflight = new Map();
// A missing function (404) will not appear by retrying; back off for 5 minutes.
let unavailableUntil = 0;

// Tiny stable hash for cache keys (FNV-1a, 32-bit).
function hashUrl(url = '') {
  let h = 0x811c9dc5;
  for (let i = 0; i < url.length; i++) {
    h ^= url.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(36);
}

const cacheKey = (url, lang) => `${PREFIX}${hashUrl(url)}_${lang}`;

/**
 * Which page URLs the server will fetch and translate. Kept to a strict
 * per-source allowlist (host + path shape) — the server fetches whatever URL
 * is passed, so this is also what keeps that endpoint from being used to
 * proxy/translate arbitrary attacker-supplied URLs (SSRF).
 */
export function isTranslatablePage(url) {
  const u = String(url || '');
  if (/^https:\/\/([a-z0-9-]+\.)*(mangadex\.network|uploads\.mangadex\.org)\//i.test(u)) return true;
  // Mgeko's page CDN (imgsrv5.com/mg2/cdn_mangaraw/<slug>/<chapter>/<n>.jpg).
  if (/^https:\/\/imgsrv5\.com\/mg2\/cdn_mangaraw\/[^/]+\/[^/]+\/\d+\.(jpe?g|png|webp)$/i.test(u)) return true;
  return false;
}

/** Synchronous device cache — used to paint instantly before any request. */
export function cachedPageTranslation(url, lang) {
  if (!isTranslatablePage(url)) return null;
  try {
    const raw = localStorage.getItem(cacheKey(url, lang));
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed?.b) ? parsed.b : null;
  } catch { return null; }
}

function saveDevice(url, lang, bubbles) {
  const k = cacheKey(url, lang);
  try {
    localStorage.setItem(k, JSON.stringify({ b: bubbles, at: Date.now() }));
  } catch {
    // Quota: drop every cached page and try once more.
    try {
      Object.keys(localStorage).filter(x => x.startsWith(PREFIX)).forEach(x => localStorage.removeItem(x));
      localStorage.setItem(k, JSON.stringify({ b: bubbles, at: Date.now() }));
    } catch { /* give up quietly */ }
    return;
  }
  pruneDevice();
}

function pruneDevice() {
  try {
    const keys = Object.keys(localStorage).filter(k => k.startsWith(PREFIX));
    if (keys.length <= MAX_DEVICE_ENTRIES) return;
    keys
      .map(k => ({ k, at: (() => { try { return JSON.parse(localStorage.getItem(k))?.at || 0; } catch { return 0; } })() }))
      .sort((a, b) => a.at - b.at)
      .slice(0, keys.length - MAX_DEVICE_ENTRIES)
      .forEach(e => localStorage.removeItem(e.k));
  } catch { /* ignore */ }
}

async function fetchAsDataUrl(src) {
  // MangaDex pages have no CORS; the bridge can relay them.
  const tries = [src, `${BRIDGE}/proxy?url=${encodeURIComponent(src)}`];
  for (const u of tries) {
    try {
      const r = await fetch(u);
      if (!r.ok) continue;
      const blob = await r.blob();
      if (!/^image\//i.test(blob.type || '')) continue;
      const dataUrl = await new Promise((resolve, reject) => {
        const fr = new FileReader();
        fr.onload = () => resolve(String(fr.result || ''));
        fr.onerror = () => reject(new Error('read'));
        fr.readAsDataURL(blob);
      });
      const m = String(dataUrl).match(/^data:([^;]+);base64,(.+)$/);
      if (m) return { mimeType: m[1], imageBase64: m[2] };
    } catch { /* try next */ }
  }
  return null;
}

function normalizeBridgeBubbles(payload) {
  const raw = Array.isArray(payload) ? payload
    : Array.isArray(payload?.bubbles) ? payload.bubbles
    : Array.isArray(payload?.data) ? payload.data
    : [];
  return raw.map((b) => {
    const box = b?.box || b?.bbox;
    if (!Array.isArray(box) || box.length < 4) return null;
    const nums = box.map(Number);
    if (nums.some((n) => !Number.isFinite(n))) return null;
    // Accept [ymin,xmin,ymax,xmax] (0-1 or 0-1000) and [x,y,w,h].
    let ymin, xmin, ymax, xmax;
    const looksYxyx = (nums[2] > nums[0] && nums[3] > nums[1] && Math.max(...nums) <= 1005);
    if (looksYxyx) { [ymin, xmin, ymax, xmax] = nums; }
    else { xmin = nums[0]; ymin = nums[1]; xmax = nums[0] + nums[2]; ymax = nums[1] + nums[3]; }
    const scale = Math.max(ymin, xmin, ymax, xmax) > 1.5 ? 1000 : 1;
    const ar = String(b?.ar || b?.text || b?.translation || '').trim();
    if (!ar) return null;
    return { box: [ymin / scale, xmin / scale, ymax / scale, xmax / scale], ar };
  }).filter(Boolean);
}

async function translateViaBridge(url, target) {
  const img = await fetchAsDataUrl(url);
  if (!img) return null;
  try {
    const r = await fetch(`${BRIDGE}/translate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ imageBase64: img.imageBase64, mimeType: img.mimeType, lang: target, target }),
    });
    if (!r.ok) return null;
    const data = await r.json().catch(() => null);
    const bubbles = normalizeBridgeBubbles(data);
    return bubbles.length ? bubbles : null;
  } catch {
    return null;
  }
}

/**
 * Translate one page.
 * @returns {Promise<{bubbles?: Array, error?: 'unsupported'|'auth'|'rate'|'unavailable'|'failed'}>}
 */
export async function getPageTranslation(url, lang = 'ar') {
  const target = lang === 'en' ? 'en' : 'ar';
  if (!isTranslatablePage(url)) return { error: 'unsupported' };

  const device = cachedPageTranslation(url, target);
  if (device) return { bubbles: device };

  const k = cacheKey(url, target);
  if (inflight.has(k)) return inflight.get(k);

  const p = (async () => {
    if (!URL || !ANON) return { error: 'unavailable' };
    let primaryError = 'unavailable';
    if (Date.now() >= unavailableUntil) {
      try {
        const sess = await supabase.auth.getSession();
        const token = sess?.data?.session?.access_token;
        if (!token) {
          primaryError = 'auth';
        } else {
          const r = await fetch(ENDPOINT, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', apikey: ANON, Authorization: `Bearer ${token}` },
            body: JSON.stringify({ url, lang: target }),
          });

          if (r.status === 404) { unavailableUntil = Date.now() + 300_000; primaryError = 'unavailable'; }
          else if (r.status === 401) primaryError = 'auth';
          else if (r.status === 429) primaryError = 'rate';
          else if (!r.ok) primaryError = 'failed';
          else {
            const data = await r.json();
            const bubbles = Array.isArray(data?.bubbles) ? data.bubbles : [];
            // An empty result is a valid answer (page with no dialogue).
            saveDevice(url, target, bubbles);
            return { bubbles };
          }
        }
      } catch {
        primaryError = 'failed';
      }
    }

    // Fallback: the public bridge can translate when the edge function is down/missing.
    const bridged = await translateViaBridge(url, target);
    if (bridged) {
      saveDevice(url, target, bridged);
      return { bubbles: bridged };
    }
    return { error: primaryError };
  })().finally(() => inflight.delete(k));

  inflight.set(k, p);
  return p;
}

/**
 * Translate a whole chapter, two pages at a time so it feels instant.
 * @param {string[]} pages
 * @param {'ar'|'en'} lang
 * @param {(done: number, total: number, url: string) => void} [onProgress]
 * @param {() => boolean} [cancelled]
 */
export async function translateChapterPages(pages = [], lang = 'ar', onProgress, cancelled) {
  const list = (pages || []).filter(isTranslatablePage);
  let done = 0;
  const results = new Map();

  const worker = async () => {
    while (list.length) {
      if (cancelled?.()) return;
      const url = list.shift();
      const res = await getPageTranslation(url, lang);
      done++;
      results.set(url, res);
      onProgress?.(done, pages.length, url);
    }
  };

  await Promise.all([worker(), worker()]);
  return results;
}

/** Human message for each error state (Arabic UI). */
export function translationErrorMessage(error) {
  switch (error) {
    case 'unsupported': return 'الترجمة متاحة لصفحات MangaDex فقط (ليست للملفات المحلية).';
    case 'auth': return 'سجّل الدخول لاستخدام الترجمة الذكية.';
    case 'rate': return 'طلبات كثيرة في وقت قصير — انتظر قليلاً ثم أعد المحاولة.';
    case 'unavailable': return 'خدمة الترجمة غير مفعّلة على الخادم بعد.';
    default: return 'تعذّرت ترجمة هذه الصفحة — يمكنك المتابعة بدون ترجمة.';
  }
}
