/**
 * What the phone shows for a playing video: its notification, lock screen and
 * headset controls. Without this the browser falls back to the site's icon.
 */

/** Covers to try in order (episode still first, then the work), as usable absolute addresses. */
export function coverCandidates(list, base) {
  const out = [];
  for (const raw of list || []) {
    if (!raw || typeof raw !== 'string') continue;
    let url;
    try { url = new URL(raw, base); } catch { continue; }
    if (url.protocol === 'http:' && String(base).startsWith('https:')) url.protocol = 'https:';
    if (!/^(https?|data|blob):$/.test(url.protocol)) continue;
    if (!out.includes(url.href)) out.push(url.href);
  }
  return out;
}

/** Title lines: the episode on top and the work under it; a one-part work shows only its name. */
export function sessionText({ work = '', episode = '', episodeTitle = '', single = false }) {
  const label = single ? '' : [episode, episodeTitle].filter(Boolean).join(' • ');
  if (!label) return { title: work || 'My Zord', artist: 'My Zord', album: '' };
  return { title: label, artist: work || 'My Zord', album: 'My Zord' };
}

/** Position for setPositionState, or null when the length is not known (live or still loading). */
export function positionOf(video) {
  const duration = Number(video?.duration);
  if (!Number.isFinite(duration) || duration <= 0) return null;
  const position = Math.min(duration, Math.max(0, Number(video.currentTime) || 0));
  return { duration, position, playbackRate: video.playbackRate > 0 ? video.playbackRate : 1 };
}
