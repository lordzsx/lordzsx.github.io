/**
 * Anime4up direct episode resolver.
 *
 * Anime4up hides provider URLs behind an opaque, POST-only endpoint and its
 * episode page cannot be framed. Its own VnxPlayer route is server-rendered
 * with the final HLS URL, and the same page also exposes the other viewing
 * servers. We resolve the playable ones and hand the app a clean server list
 * so a dead CDN can be swapped without opening the source website.
 */
import { smartPage } from './smartSource.js';

const BASE = 'https://animee4up.com';
// The old domain keeps serving the same VnxPlayer pages when the new one
// refuses a request (403 from some networks), so it is a second candidate.
const ALT = 'https://anime4up.com';
const STREAM_PATTERNS = [
  /\b(?:let|const|var)\s+streamUrl\s*=\s*["']([^"']+)["']/i,
  /"streamUrl"\s*:\s*"([^"]+)"/i,
  /"stream_url"\s*:\s*"([^"]+)"/i,
  /data-stream-url=["']([^"']+)["']/i,
];

// Providers whose VnxPlayer route embeds the final stream URL in its HTML.
// Other servers (for example zoko/S1) load their player from a separate
// runtime API, so they are intentionally not advertised as direct servers.
const DIRECT_PROVIDERS = new Set(['megaplay', 'novuscloud']);

function cleanStreamUrl(raw) {
  const value = String(raw || '')
    .replace(/\\\//g, '/')
    .replace(/&amp;/g, '&')
    .trim();
  if (!/^https?:\/\//i.test(value)) return null;
  // Subtitles, posters and tracking pixels are not playable media.
  if (/\.(?:vtt|srt|ass|ssa|jpe?g|png|webp|gif)(?:\?|$)/i.test(value)) return null;
  return value;
}

function cleanHttpUrl(raw) {
  const value = cleanStreamUrl(raw);
  return value && /^https?:\/\//i.test(value) ? value : null;
}

function cleanTextUrl(raw) {
  const value = String(raw || '')
    .replace(/\\\//g, '/')
    .replace(/&amp;/g, '&')
    .trim();
  if (!/^https?:\/\//i.test(value)) return null;
  return value;
}

/** Build the server-rendered VnxPlayer URLs for a MAL id + episode number. */
export function vnxEpisodeUrls(malId, episode) {
  const id = String(malId ?? '').replace(/^(?:mal_|mal:)/i, '').trim();
  const ep = Number(episode);
  if (!/^\d+$/.test(id) || !Number.isInteger(ep) || ep <= 0) return [];
  return [
    `${BASE}/Anime4up-S2/mal/${id}/${ep}/sub/`,
    `${BASE}/Anime4up-S2/mal/${id}/${ep}/`,
    `${BASE}/Anime4up-S4/mal/${id}/${ep}/sub/`,
    `${BASE}/Anime4up-S1/mal/${id}/${ep}/sub/`,
    `${ALT}/Anime4up-S2/mal/${id}/${ep}/sub/`,
    `${ALT}/Anime4up-S2/mal/${id}/${ep}/`,
    `${ALT}/Anime4up-S4/mal/${id}/${ep}/sub/`,
    `${ALT}/Anime4up-S1/mal/${id}/${ep}/sub/`,
  ];
}

/** Pull the final stream URL out of a VnxPlayer page. */
export function extractVnxStream(html, pageUrl) {
  const source = String(html || '').replace(/\\\//g, '/');
  for (const pattern of STREAM_PATTERNS) {
    const match = source.match(pattern);
    const url = cleanStreamUrl(match?.[1]);
    if (url) {
      return {
        kind: 'video',
        url,
        pageUrl,
        type: /\.mp4(?:\?|$)/i.test(url) ? 'mp4' : 'hls',
        source: 'anime4up',
        direct: true,
      };
    }
  }
  return null;
}

function readJsonArray(source, name) {
  const match = source.match(new RegExp(`(?:const|let|var)\\s+${name}\\s*=\\s*(\\[[\\s\\S]*?\\])\\s*;`, 'i'));
  if (!match) return [];
  try {
    const parsed = JSON.parse(match[1].replace(/\\\//g, '/'));
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function pathOf(url) {
  try { return new URL(url).pathname.replace(/\/+$/, ''); } catch { return ''; }
}

/** Parse the viewing-server choices embedded in a VnxPlayer page. */
export function extractVnxServers(html) {
  const source = String(html || '').replace(/\\\//g, '/');
  const currentKey = source.match(/(?:const|let|var)\s+currentServerKey\s*=\s*["']([^"']+)["']/i)?.[1] || '';
  const raw = readJsonArray(source, 'serverChoices');
  return {
    currentKey,
    servers: raw
      .map((item, index) => ({
        key: String(item?.key || item?.provider || `server-${index + 1}`),
        label: String(item?.label || item?.providerText || `سيرفر ${index + 1}`),
        provider: String(item?.provider || ''),
        providerText: String(item?.providerText || ''),
        language: String(item?.language || ''),
        watchUrl: cleanHttpUrl(item?.watch_url),
        downloadUrl: cleanHttpUrl(item?.download_url),
      }))
      .filter((item) => item.watchUrl),
  };
}

/** Parse the subtitle tracks embedded in a VnxPlayer page. */
export function extractVnxTracks(html) {
  const source = String(html || '').replace(/\\\//g, '/');
  const raw = readJsonArray(source, 'tracks');
  return raw.map((item) => ({
    file: cleanTextUrl(item?.file) || cleanTextUrl(item?.fallbacks?.[0]),
    label: String(item?.label || item?.srclang || ''),
    lang: String(item?.srclang || item?.language || '').toLowerCase(),
    kind: 'captions',
    default: item?.default === true,
  })).filter((track) => track.file);
}

function shortLabel(server, index) {
  const n = server.providerText.match(/S(\d+)/i)?.[1]
    || server.label.match(/\(\s*(\d+)\s*\)/)?.[1]
    || String(index + 1);
  return `سيرفر ${n}`;
}

function sameServerPage(a, b) {
  const pa = pathOf(a);
  const pb = pathOf(b);
  return !!pa && pa === pb;
}

/**
 * Resolve one advertised server to a direct stream.
 * @param {{watchUrl?: string, signal?: AbortSignal|null, fetchPage?: Function, timeout?: number}} [options]
 */
export async function resolveAnime4upServer({ watchUrl, signal = null, fetchPage = smartPage, timeout = 10000 } = {}) {
  if (!cleanHttpUrl(watchUrl)) return null;
  try {
    const html = await fetchPage(watchUrl, { bridgeFirst: true, timeout, fresh: true, signal });
    return extractVnxStream(html, watchUrl);
  } catch {
    return null;
  }
}

/**
 * @param {{server: any, currentUrl?: string, signal?: AbortSignal|null, fetchPage?: Function}} args
 */
async function findServerMedia({ server, currentUrl, signal, fetchPage }) {
  if (!server.watchUrl || server.watchUrl === currentUrl) return null;
  if (!DIRECT_PROVIDERS.has(server.provider)) return null;
  return resolveAnime4upServer({ watchUrl: server.watchUrl, signal, fetchPage });
}

/**
 * Resolve one episode to a playable HLS/MP4 URL plus every directly playable
 * server. Returns null when the work is not available on the fast Anime4up
 * mirror, so callers can fall back to the normal search flow.
 * @param {{malId?: string|number, episode?: string|number, signal?: AbortSignal|null, onStatus?: Function|null, fetchPage?: Function}} [options]
 */
export async function resolveAnime4upStream({ malId, episode, signal = null, onStatus = null, fetchPage = smartPage } = {}) {
  const urls = vnxEpisodeUrls(malId, episode);
  if (!urls.length) return null;
  onStatus?.('جاري تجهيز مشغل الأنمي…');
  for (const url of urls) {
    if (signal?.aborted) return null;
    let html;
    try {
      html = await fetchPage(url, { bridgeFirst: true, timeout: 12000, fresh: true, signal });
    } catch {
      continue;
    }
    const media = extractVnxStream(html, url);
    if (!media) continue;

    const { currentKey, servers: choices } = extractVnxServers(html);
    const current = choices.find((server) => server.key === currentKey)
      || choices.find((server) => sameServerPage(server.watchUrl, url))
      || null;

    const servers = [];
    if (current) {
      servers.push({
        ...current,
        shortLabel: shortLabel(current, 0),
        url: media.url,
        type: media.type,
        direct: true,
        current: true,
      });
    }
    for (let index = 0; index < choices.length; index += 1) {
      const server = choices[index];
      if (server === current) continue;
      if (!DIRECT_PROVIDERS.has(server.provider)) continue;
      if (signal?.aborted) break;
      const resolved = await findServerMedia({ server, currentUrl: url, signal, fetchPage });
      if (resolved?.url) {
        servers.push({
          ...server,
          shortLabel: shortLabel(server, index),
          url: resolved.url,
          type: resolved.type,
          direct: true,
          current: false,
        });
      }
    }

    const directServer = current
      ? { key: current.key, label: current.label, shortLabel: shortLabel(current, 0) }
      : { key: 'direct', label: 'سيرفر مباشر', shortLabel: 'سيرفر مباشر' };

    return {
      ...media,
      subtitleTracks: extractVnxTracks(html),
      currentServerKey: directServer.key,
      servers: servers.length ? servers : [{
        ...directServer, url: media.url, type: media.type, direct: true, current: true,
      }],
    };
  }
  return null;
}
