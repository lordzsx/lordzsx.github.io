/**
 * Anime4up direct episode resolver.
 *
 * Anime4up hides provider URLs behind an opaque, POST-only endpoint and its
 * episode page cannot be framed. Its own VnxPlayer route is server-rendered
 * with the final HLS URL, so we read that page through the existing relay and
 * play the stream in My Zord's native player instead of embedding the site.
 */
import { smartPage } from './smartSource.js';

const BASE = 'https://animee4up.com';
const STREAM_PATTERNS = [
  /\b(?:let|const|var)\s+streamUrl\s*=\s*["']([^"']+)["']/i,
  /"streamUrl"\s*:\s*"([^"]+)"/i,
  /"stream_url"\s*:\s*"([^"]+)"/i,
  /data-stream-url=["']([^"']+)["']/i,
];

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

/** Build the server-rendered VnxPlayer URLs for a MAL id + episode number. */
export function vnxEpisodeUrls(malId, episode) {
  const id = String(malId ?? '').replace(/^(?:mal_|mal:)/i, '').trim();
  const ep = Number(episode);
  if (!/^\d+$/.test(id) || !Number.isInteger(ep) || ep <= 0) return [];
  return [
    `${BASE}/Anime4up-S2/mal/${id}/${ep}/sub/`,
    `${BASE}/Anime4up-S2/mal/${id}/${ep}/`,
    `${BASE}/Anime4up-S1/mal/${id}/${ep}/sub/`,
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

/**
 * Resolve one episode to a playable HLS/MP4 URL. Returns null when the work
 * is not available on the fast Anime4up mirror, so callers can fall back to
 * the normal search/focus flow.
 */
export async function resolveAnime4upStream({ malId, episode, signal = null, onStatus = null, fetchPage = smartPage } = {}) {
  const urls = vnxEpisodeUrls(malId, episode);
  if (!urls.length) return null;
  onStatus?.('جاري تجهيز مشغل الأنمي…');
  for (const url of urls) {
    if (signal?.aborted) return null;
    try {
      const html = await fetchPage(url, { bridgeFirst: true, timeout: 12000, fresh: true, signal });
      const media = extractVnxStream(html, url);
      if (media) return media;
    } catch {
      // Try the next mirror; the caller still has the normal source search.
    }
  }
  return null;
}
