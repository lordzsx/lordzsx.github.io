/**
 * Episode cover snapshots.
 *
 * A real frame is captured from the episode stream after playback starts and
 * stored as a small JPEG. Until an episode is watched, the cover falls back to
 * a deterministic crop of the work poster, so every card has artwork without
 * loading dozens of streams just to build the list.
 */
const KEY = 'zord_episode_thumbs_v1';
const LIMIT = 120;
export const EPISODE_THUMBS_EVENT = 'zord:episode-thumbs';

let memory = null;

function read() {
  if (memory) return memory;
  try {
    const parsed = JSON.parse(localStorage.getItem(KEY) || '[]');
    memory = Array.isArray(parsed) ? parsed : [];
  } catch { memory = []; }
  return memory;
}

function persist(list) {
  memory = list.slice(0, LIMIT);
  try { localStorage.setItem(KEY, JSON.stringify(memory)); } catch { /* quota */ }
  try { window.dispatchEvent(new CustomEvent(EPISODE_THUMBS_EVENT)); } catch { /* ignore */ }
}

const keyOf = (workKey, number) => `${String(workKey || '')}:${Number(number)}`;

export function getEpisodeThumb(workKey, number) {
  const hit = read().find((item) => item.key === keyOf(workKey, number));
  return hit?.data || null;
}

export function saveEpisodeThumb(workKey, number, data) {
  if (!workKey || !Number(number) || !data) return null;
  const key = keyOf(workKey, number);
  persist([{ key, data, at: Date.now() }, ...read().filter((item) => item.key !== key)]);
  return data;
}

/** Capture a frame from a playing <video>; silently skips tainted canvases. */
export function captureEpisodeFrame(video, workKey, number) {
  if (!video || !workKey || !Number(number) || video.readyState < 2) return null;
  try {
    const width = 320;
    const height = 180;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.drawImage(video, 0, 0, width, height);
    return saveEpisodeThumb(workKey, number, canvas.toDataURL('image/jpeg', 0.62));
  } catch { return null; }
}

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (event) => {
    if (event.key === KEY) memory = null;
  });
}
