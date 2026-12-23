/** One released/total label shared by cards, information blocks and lists. */
export function episodeCountLabel(released, total) {
  const r = Math.max(0, Number(released) || 0);
  const t = Math.max(0, Number(total) || 0);
  if (r && t && r < t) return `${r} / ${t}`;
  return String(t || r || '');
}

const WEEK = 7 * 24 * 60 * 60 * 1000;
const DAY_INDEX = { sunday: 0, monday: 1, tuesday: 2, wednesday: 3, thursday: 4, friday: 5, saturday: 6 };

/**
 * How many episodes have actually aired. Providers rarely expose this, so we
 * prefer explicit fields, then the next-episode pointer, then a weekly count
 * from the broadcast start (the common TV schedule). It never exceeds the
 * announced total.
 */
export function releasedEpisodeCount(item = {}, now = Date.now()) {
  const total = Math.max(0, Number(item.episodes) || 0);
  const explicit = Math.max(0, Number(item.airedEpisodes) || 0);
  const next = Math.max(0, Number(item.nextEpisode) || 0);
  const start = item.aired?.from ? Date.parse(item.aired.from) : NaN;

  let count = explicit || (next > 1 ? next - 1 : 0);
  if (!count && Number.isFinite(start) && now >= start) {
    const broadcast = String(item.broadcast || '').toLowerCase();
    const dayName = Object.keys(DAY_INDEX).find((d) => broadcast.includes(d));
    const startDay = new Date(start).getUTCDay();
    const targetDay = dayName ? DAY_INDEX[dayName] : startDay;
    let offset = (targetDay - startDay + 7) % 7;
    count = Math.floor((now - (start + offset * 24 * 60 * 60 * 1000)) / WEEK) + 1;
  }
  if (total) count = Math.min(total, Math.max(0, count));
  return count || null;
}
