/**
 * Episode availability is decided once, for every episode number, so the
 * Episodes tab never hides an episode and never renders a dead row.
 *
 * Priority:
 *   1. licensed in-app stream (official YouTube channel via the Data API)
 *   2. official platform episode page (Crunchyroll, Muse, etc.)
 *   3. unavailable yet → notify option
 */

export const EPISODE_AVAILABILITY = Object.freeze({
  IN_APP: 'in-app',
  OFFICIAL: 'official',
  UNAVAILABLE: 'unavailable',
});

export function buildEpisodeAvailability({
  total = 0,
  officialEpisodes = [],
  platformEpisodes = {},
  platformLinks = [],
  inAppFallback = false,
} = {}) {
  const inApp = new Map();
  for (const ep of officialEpisodes || []) {
    const n = Number(ep?.n);
    if (Number.isFinite(n) && n > 0 && ep?.videoId) inApp.set(n, ep);
  }
  const fallbackLink = (platformLinks || []).find((l) => l?.url) || null;

  const list = [];
  const count = Math.max(0, Number(total) || 0);
  for (let n = 1; n <= count; n += 1) {
    const youtube = inApp.get(n);
    const platform = platformEpisodes?.[n] || platformEpisodes?.[String(n)] || null;
    const url = platform?.url || fallbackLink?.url || null;
    const state = youtube
      ? EPISODE_AVAILABILITY.IN_APP
      : url
        ? EPISODE_AVAILABILITY.OFFICIAL
        : inAppFallback
          ? EPISODE_AVAILABILITY.IN_APP
          : EPISODE_AVAILABILITY.UNAVAILABLE;
    list.push({
      n,
      state,
      videoId: youtube?.videoId || null,
      thumb: youtube?.thumb || platform?.thumb || null,
      title: youtube?.title || platform?.title || '',
      officialUrl: state === EPISODE_AVAILABILITY.OFFICIAL ? url : null,
      officialLabel: platform?.site || fallbackLink?.site || fallbackLink?.label || null,
    });
  }

  const byNumber = new Map(list.map((e) => [e.n, e]));
  return {
    list,
    byNumber,
    inApp: list.filter((e) => e.state === EPISODE_AVAILABILITY.IN_APP).length,
    official: list.filter((e) => e.state === EPISODE_AVAILABILITY.OFFICIAL).length,
    unavailable: list.filter((e) => e.state === EPISODE_AVAILABILITY.UNAVAILABLE).length,
  };
}
