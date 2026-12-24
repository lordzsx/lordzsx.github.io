// What the featured shelf on Home shows. No DOM here, so it can be tested.

export const FEATURED_COUNT = 7;

/** Keeps the real trending order; a work without a cover cannot stand on a shelf. */
export function featuredItems(items, hasCover) {
  return (items || [])
    .map((item, i) => ({ ...item, trendingRank: item.trendingRank || i + 1 }))
    .filter((item) => item.mal_id && hasCover(item))
    .slice(0, FEATURED_COUNT);
}

/** The next episode still ahead of us, or null. */
export function nextAiring(item, now = Date.now()) {
  const next = item?.nextAiringEpisode;
  const ms = Number(next?.airingAt) * 1000 - now;
  if (!next?.episode || !(ms > 0)) return null;
  const minutes = Math.round(ms / 60000);
  if (minutes < 60) return { episode: next.episode, unit: 'minutes', n: Math.max(1, minutes) };
  if (minutes < 48 * 60) return { episode: next.episode, unit: 'hours', n: Math.round(minutes / 60) };
  return { episode: next.episode, unit: 'days', n: Math.round(minutes / 1440) };
}
