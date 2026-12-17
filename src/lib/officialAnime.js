/**
 * officialAnime — free, official full episodes, played in our own player.
 *
 * Where the episodes come from: the studios' own YouTube channels (Muse Asia,
 * Ani-One Asia, Muse India, AnimeLog …). They publish licensed episodes as a
 * playlist per series, with English/Arabic/Asian subtitles. We ask YouTube's
 * official Data API for that playlist, read the episode list, and hand the video
 * ids to YouTube's embedded player — the video itself streams from YouTube, so
 * nothing is downloaded, proxied or stored on our side.
 *
 * Cost: zero. The Data API key is the user's own free key (Google Cloud →
 * enable "YouTube Data API v3"; there is no billing and the free daily quota is
 * 10,000 units — a whole series lookup costs ~200). The key is kept in
 * localStorage and sent only to googleapis.com. Results are cached per work for
 * 30 days, so a series is looked up once.
 *
 * If no key is set, nothing breaks: the caller gets `{ status: 'nokey' }` and
 * the UI offers the free key setup plus direct official-channel searches.
 */
import { appLang } from './i18n';

const API = 'https://www.googleapis.com/youtube/v3';
const KEY_STORE = 'zord_yt_key';
const CACHE_PREFIX = 'zord_off_anime_';
const CACHE_TTL = 30 * 24 * 60 * 60 * 1000; // 30 days
const CHANNEL_TTL = 30 * 24 * 60 * 60 * 1000;

/**
 * Licensed channels that upload full episodes for free. Handles (not ids) so a
 * channel rename can never silently break the lookup — ids are resolved once and
 * cached.
 */
export const OFFICIAL_CHANNELS = [
  { handle: '@MuseAsia', name: 'Muse Asia', lang: 'EN/中' },
  { handle: '@AniOneAsia', name: 'Ani-One Asia', lang: 'EN/中' },
  { handle: '@MuseIndia', name: 'Muse India', lang: 'EN/हिं' },
  { handle: '@AnimeLog', name: 'AnimeLog', lang: 'EN/日' },
  { handle: '@MuseIndonesia', name: 'Muse Indonesia', lang: 'ID' },
];

// ── Key ──────────────────────────────────────────────────────────────────────
export function getYtKey() {
  try { return (localStorage.getItem(KEY_STORE) || '').trim(); } catch { return ''; }
}
export function setYtKey(key) {
  try { localStorage.setItem(KEY_STORE, String(key || '').trim()); } catch { /* ignore */ }
}
export function clearYtKey() {
  try { localStorage.removeItem(KEY_STORE); } catch { /* ignore */ }
}

/** One cheap call (1 unit) to prove a key works. */
export async function verifyYtKey(key) {
  const k = String(key || '').trim();
  if (!k) return { ok: false, error: 'empty' };
  try {
    const r = await fetch(`${API}/videos?part=id&id=dQw4w9WgXcQ&key=${encodeURIComponent(k)}`);
    if (r.ok) return { ok: true };
    const body = await r.json().catch(() => ({}));
    const reason = body?.error?.errors?.[0]?.reason;
    if (r.status === 400) return { ok: false, error: 'invalid' };
    if (reason === 'quotaExceeded' || reason === 'dailyLimitExceeded') return { ok: false, error: 'quota' };
    if (reason === 'accessNotConfigured') return { ok: false, error: 'disabled' };
    return { ok: false, error: 'failed' };
  } catch { return { ok: false, error: 'network' }; }
}

export function ytKeyMessage(error) {
  switch (error) {
    case 'empty': return 'الصق المفتاح أولاً.';
    case 'invalid': return 'المفتاح غير صحيح — انسخه كاملاً من Google Cloud.';
    case 'disabled': return 'فعّل "YouTube Data API v3" في مشروع Google Cloud نفسه.';
    case 'quota': return 'انتهت حصة اليوم المجانية — تعمل من جديد بعد منتصف الليل (بتوقيت المحيط الهادئ).';
    case 'network': return 'تعذّر الوصول إلى Google — تحقّق من الاتصال.';
    default: return 'تعذّر التحقق من المفتاح.';
  }
}

// ── Small helpers ────────────────────────────────────────────────────────────
const norm = (s) => String(s || '')
  .toLowerCase()
  .replace(/[’'`]/g, '')
  .replace(/[^a-z0-9\u0600-\u06ff\u3040-\u30ff\u4e00-\u9fff]+/g, ' ')
  .trim();

const STOP = new Set(['the', 'a', 'an', 'of', 'no', 'to', 'in', 'and', 'wa', 'no', 'ni', 'movie', 'season', 'part', 'sub', 'english', 'dub', 'tv']);

function tokens(s) {
  return [...new Set(norm(s).split(' ').filter(w => w.length > 1 && !STOP.has(w)))];
}

/** How much of the anime title the playlist title actually contains (0–1). */
function overlap(title, candidate) {
  const want = tokens(title);
  if (!want.length) return 0;
  const have = new Set(tokens(candidate));
  const hit = want.filter(w => have.has(w)).length;
  return hit / want.length;
}

const TRAILER = /\b(trailer|teaser|preview|pv|cm|opening|ending|op\d?|ed\d?|recap|digest|announcement|short)\b/i;

/** Episode number from a video title, or null. */
function episodeNumber(title) {
  const t = String(title || '');
  const patterns = [
    /\bepisode\s*(\d{1,4})\b/i,
    /\bep\.?\s*(\d{1,4})\b/i,
    /第\s*(\d{1,4})\s*[话話集]/,
    /\[\s*(\d{1,4})\s*\]/,
    /\bE(\d{1,4})\b/,
    /(?:^|\s)-\s*(\d{1,4})(?:\s|$)/,
    /第\s*(\d{1,4})\s*期/,
  ];
  for (const re of patterns) {
    const m = t.match(re);
    if (m) {
      const n = Number(m[1]);
      if (Number.isFinite(n) && n > 0 && n < 2000) return n;
    }
  }
  return null;
}

function cacheGet(key) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const v = JSON.parse(raw);
    if (!v || (v.at && Date.now() - v.at > CACHE_TTL)) return null;
    return v;
  } catch { return null; }
}
function cacheSet(key, value) {
  try { localStorage.setItem(key, JSON.stringify({ ...value, at: Date.now() })); } catch { /* quota — ignore */ }
}

// A resolved work is not re-fetched while it is in flight.
const inflight = new Map();

// ── Preferences: extra channels, captions, last episode ──────────────────────
const pget = (k, d = '') => { try { return localStorage.getItem(k) ?? d; } catch { return d; } };
const pset = (k, v) => { try { localStorage.setItem(k, v); } catch { /* ignore */ } };

/** Channels the user added by handle (one per line, or comma separated). */
export function extraChannelHandles() {
  return String(pget('zord_yt_channels', '') || '')
    .split(/[\s,;]+/)
    .map(s => s.trim())
    .filter(Boolean)
    .map(h => (h.startsWith('@') ? h : `@${h}`));
}
export function setExtraChannelHandles(text) { pset('zord_yt_channels', String(text || '')); }

/** All channels we look in: the licensed defaults plus the user's own. */
export function allChannels() {
  const seen = new Set(OFFICIAL_CHANNELS.map(c => c.handle.toLowerCase()));
  const extra = extraChannelHandles()
    .filter(h => !seen.has(h.toLowerCase()))
    .map(h => ({ handle: h, name: h, lang: '' }));
  return [...OFFICIAL_CHANNELS, ...extra];
}

/** Caption language for the embedded player: 'ar' | 'en' | 'off'. */
export function getCcLang() {
  const v = pget('zord_cc_lang', appLang());
  return v === 'en' || v === 'off' ? v : 'ar';
}
export function setCcLang(v) { pset('zord_cc_lang', v === 'en' || v === 'off' ? v : 'ar'); }

/** Last official episode watched for a work (resume where you stopped). */
export function getOfficialContinue(malId) {
  if (!malId) return null;
  try {
    const v = JSON.parse(pget(`zord_off_cont_${malId}`, 'null'));
    return v && Number.isFinite(Number(v.index)) ? v : null;
  } catch { return null; }
}
export function setOfficialContinue(malId, value) {
  if (!malId) return;
  try { localStorage.setItem(`zord_off_cont_${malId}`, JSON.stringify({ ...value, at: Date.now() })); } catch { /* ignore */ }
}

// ── Channel handle → id (cached) ─────────────────────────────────────────────
async function channelId(handle, key) {
  const ck = `zord_yt_ch_${handle.replace(/^@/, '').toLowerCase()}`;
  const hit = cacheGet(ck);
  if (hit?.id) return hit.id;
  try {
    const r = await fetch(`${API}/channels?part=id&forHandle=${encodeURIComponent(handle)}&key=${encodeURIComponent(key)}`);
    if (!r.ok) return null;
    const d = await r.json();
    const id = d?.items?.[0]?.id || null;
    if (id) cacheSet(ck, { id });
    return id;
  } catch { return null; }
}

async function searchPlaylists(channel, title, key) {
  const q = encodeURIComponent(`${title} episode`);
  const url = `${API}/search?part=snippet&type=playlist&maxResults=5&channelId=${channel}&q=${q}&key=${encodeURIComponent(key)}`;
  try {
    const r = await fetch(url);
    if (!r.ok) return { items: [], status: r.status };
    const d = await r.json();
    return {
      status: r.status,
      items: (d.items || []).map(it => ({
        id: it.id?.playlistId || null,
        title: it.snippet?.title || '',
        channel: it.snippet?.channelTitle || '',
        thumb: it.snippet?.thumbnails?.medium?.url || null,
      })).filter(p => p.id),
    };
  } catch { return { items: [], status: 0 }; }
}

async function playlistItems(playlistId, key) {
  const out = [];
  let pageToken = '';
  for (let page = 0; page < 3; page++) {
    const url = `${API}/playlistItems?part=snippet,contentDetails&maxResults=50&playlistId=${encodeURIComponent(playlistId)}`
      + `&key=${encodeURIComponent(key)}${pageToken ? `&pageToken=${pageToken}` : ''}`;
    const r = await fetch(url);
    if (!r.ok) break;
    const d = await r.json();
    for (const it of (d.items || [])) {
      const videoId = it.contentDetails?.videoId || it.snippet?.resourceId?.videoId;
      const title = it.snippet?.title || '';
      if (!videoId || title === 'Private video' || title === 'Deleted video') continue;
      out.push({
        videoId,
        title,
        thumb: it.snippet?.thumbnails?.medium?.url || `https://i.ytimg.com/vi/${videoId}/mqdefault.jpg`,
        at: it.contentDetails?.videoPublishedAt || it.snippet?.publishedAt || null,
      });
    }
    pageToken = d.nextPageToken || '';
    if (!pageToken) break;
  }
  return out;
}

/** Turn playlist items into ordered episodes, in the order the channel published. */
function toEpisodes(items) {
  const clean = items.filter(it => !TRAILER.test(it.title));
  const numbered = clean.map(it => ({ ...it, n: episodeNumber(it.title) }));
  const known = numbered.filter(it => it.n).length;
  const trustNumbers = known >= Math.max(1, Math.ceil(clean.length * 0.6));
  return numbered.map((it, i) => ({
    n: trustNumbers && it.n ? it.n : i + 1,
    videoId: it.videoId,
    title: it.title,
    thumb: it.thumb,
  })).sort((a, b) => a.n - b.n);
}

export function cachedOfficial(malId) {
  if (!malId) return null;
  return cacheGet(`${CACHE_PREFIX}${malId}`);
}

/**
 * Resolve the official playlist(s) for a work.
 * @returns {Promise<{status:'ok'|'nokey'|'quota'|'error'|'none', episodes?:Array, channel?:string, playlistUrl?:string}>}
 */
export async function resolveOfficialEpisodes({ malId, title, episodeCount } = {}) {
  const key = getYtKey();
  if (!key) return { status: 'nokey' };

  const name = String(title || '').trim();
  if (!name) return { status: 'none' };

  const ck = `${CACHE_PREFIX}${malId || norm(name).replace(/\s+/g, '_')}`;
  const hit = cacheGet(ck);
  if (hit) {
    // "no official release" is cached for 3 days only: a series can get licensed.
    const ttl = hit.status === 'none' ? 3 * 24 * 60 * 60 * 1000 : CACHE_TTL;
    if (Date.now() - (hit.at || 0) < ttl) return hit;
  }

  if (inflight.has(ck)) return inflight.get(ck);

  const run = (async () => {
    // 1) Resolve the licensed channels, then search each one for this series.
    const ids = [];
    for (const ch of allChannels()) {
      const id = await channelId(ch.handle, key);
      if (id) ids.push({ ...ch, id });
    }

    const wanted = Number(episodeCount) || 0;
    let best = null;
    let hardStatus = null;

    for (const ch of ids) {
      const { items, status } = await searchPlaylists(ch.id, name, key);
      if (status === 403) hardStatus = 'quota';
      if (status === 400) hardStatus = hardStatus || 'error';
      for (const p of items) {
        const score = overlap(name, p.title)
          + (/\b(episode|episodes|全集|full)\b/i.test(p.title) ? 0.1 : 0)
          - (TRAILER.test(p.title) ? 1 : 0);
        if (score <= 0.34) continue;
        if (!best || score > best.score) best = { ...p, score, channelName: ch.name };
      }
      // A confident match from one channel is enough; stop spending quota.
      if (best && best.score >= 0.75) break;
    }

    if (!best) {
      const res = { status: hardStatus || 'none' };
      if (res.status === 'none') cacheSet(ck, res); // avoid re-searching the same miss
      return res;
    }

    // 2) Read the episodes.
    const items = await playlistItems(best.id, key);
    const episodes = toEpisodes(items);
    if (!episodes.length) {
      const res = { status: hardStatus || 'none' };
      return res;
    }

    // Keep the episodes that exist on the page (a 24-ep work shouldn't show 60).
    const trimmed = wanted > 0 && episodes.length > wanted ? episodes.slice(0, wanted) : episodes;
    const res = {
      status: 'ok',
      episodes: trimmed,
      channel: best.channelName || best.channel || '',
      playlistUrl: `https://www.youtube.com/playlist?list=${best.id}`,
      title: best.title,
    };
    cacheSet(ck, res);
    return res;
  })().finally(() => inflight.delete(ck));

  inflight.set(ck, run);
  return run;
}

/** Direct official searches — used when there is no key yet. */
export const OFFICIAL_SEARCH = [
  { name: 'Muse Asia', url: (t) => `https://www.youtube.com/@MuseAsia/search?query=${encodeURIComponent(t)}` },
  { name: 'Ani-One Asia', url: (t) => `https://www.youtube.com/@AniOneAsia/search?query=${encodeURIComponent(t)}` },
  { name: 'Muse India', url: (t) => `https://www.youtube.com/@MuseIndia/search?query=${encodeURIComponent(t)}` },
  { name: 'AnimeLog', url: (t) => `https://www.youtube.com/@AnimeLog/search?query=${encodeURIComponent(t)}` },
];
