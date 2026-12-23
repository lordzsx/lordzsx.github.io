/**
 * Short-lived memory cache for the episode/chapter the viewer is about to open.
 *
 * The detail page warms this cache as soon as the work loads and again when a
 * row is touched. SmartSource consults it before doing any source lookup, so a
 * normal open starts the player/reader immediately instead of repeating the
 * search -> work -> chapter -> media chain.
 */
import { resolveAutoSource } from '../autoSource';
import { resolveAnime4upStream } from '../anime4up';
import { instantKey, getInstantSource, rememberInstantSource } from './instantCache';

const pending = new Map();

function warmMedia(media) {
  if (!media?.url || typeof document === 'undefined') return;
  try {
    const origin = new URL(media.url).origin;
    if (!document.querySelector(`link[data-zord-preconnect="${origin}"]`)) {
      const link = document.createElement('link');
      link.rel = 'preconnect';
      link.href = origin;
      link.crossOrigin = 'anonymous';
      link.dataset.zordPreconnect = origin;
      document.head.appendChild(link);
    }
  } catch { /* not a normal URL */ }
  if (media.type === 'hls' || /\.m3u8(?:\?|$)/i.test(media.url)) {
    // The manifest is tiny; fetching it now lets the player parse it from cache.
    fetch(media.url, { mode: 'cors', credentials: 'omit', cache: 'force-cache' }).catch(() => {});
  }
}

/** Resolve a whole episode/chapter in the background and cache the exact result. */
export function prefetchInstantSource({
  sources = [],
  title,
  titles = [],
  kind = 'anime',
  target,
  malId = '',
  knownChapters = [],
  preferLang = 'ar',
} = {}) {
  if (target == null || target === '' || !String(malId || '').trim()) return Promise.resolve(null);
  const options = { kind, malId, target, preferLang };
  const cached = getInstantSource(options);
  if (cached) {
    if (knownChapters.length > (cached.chapters?.length || 0)) {
      const merged = { ...cached, chapters: knownChapters };
      rememberInstantSource(options, merged);
      return Promise.resolve(merged);
    }
    return Promise.resolve(cached);
  }
  const key = instantKey(options);
  if (pending.has(key)) return pending.get(key);
  const task = resolveAutoSource({
    sources,
    title,
    titles,
    kind,
    target,
    malId: String(malId),
    knownChapters,
    preferLang,
  })
    .then((result) => {
      if (!result?.media) return null;
      rememberInstantSource(options, result);
      warmMedia(result.media);
      return result;
    })
    .catch(() => null)
    .finally(() => pending.delete(key));
  pending.set(key, task);
  return task;
}

/**
 * Anime4up's direct route is usually available before the source catalogue has
 * finished searching. Warm it first so the first tap can play immediately.
 */
export function prefetchAnimeEpisode({ malId, episode, source = null, knownChapters = [], preferLang = 'ar' }) {
  const ep = Number(episode);
  if (!/^\d+$/.test(String(malId || '')) || !Number.isFinite(ep) || ep < 1) return Promise.resolve(null);
  const options = { kind: 'anime', malId, target: ep, preferLang };
  const cached = getInstantSource(options);
  if (cached) {
    if (knownChapters.length > (cached.chapters?.length || 0)) {
      const merged = { ...cached, chapters: knownChapters };
      rememberInstantSource(options, merged);
      return Promise.resolve(merged);
    }
    return Promise.resolve(cached);
  }
  const key = instantKey(options);
  if (pending.has(key)) return pending.get(key);
  const task = resolveAnime4upStream({ malId, episode: ep })
    .then((media) => {
      if (!media) return null;
      const chapter = { url: media.pageUrl, number: ep, label: String(ep) };
      const data = {
        source: source || { key: 'anime4up', name: 'Anime4up', lang: 'ar', base: 'https://animee4up.com', external: true },
        work: { url: media.pageUrl, title: '', score: 1 },
        chapter,
        media,
        chapters: knownChapters.length ? knownChapters : [chapter],
      };
      rememberInstantSource(options, data);
      warmMedia(media);
      return data;
    })
    .catch(() => null)
    .finally(() => pending.delete(key));
  pending.set(key, task);
  return task;
}
