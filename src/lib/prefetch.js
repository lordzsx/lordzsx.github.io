/**
 * Prefetch the most-used endpoints on app open so their results are in the
 * localStorage cache before the user navigates to them. Each call returns
 * instantly when the cache is already fresh, so this is cheap after the first
 * run. Runs fire-and-forget, sequentially with a tiny gap to stay gentle on
 * Jikan rate limits (and on AniList when Jikan is down).
 */

import { jikanGet } from './jikan';
import { fetchScheduleDay, readScheduleCache, writeScheduleCache } from './scheduleData';

function currentSeason() {
  const m = new Date().getMonth() + 1;
  const y = new Date().getFullYear();
  let s;
  if (m >= 3 && m <= 5) s = 'spring';
  else if (m >= 6 && m <= 8) s = 'summer';
  else if (m >= 9 && m <= 11) s = 'fall';
  else s = 'winter';
  return { y, s };
}

const ENDPOINTS = () => {
  const { y, s } = currentSeason();
  return [
    `/seasons/${y}/${s}?limit=24&page=1`,                                  // Seasons (default tab)
    `/anime?status=airing&order_by=start_date&sort=desc&limit=24&page=1`,   // Latest episodes (anime)
    `/anime?order_by=mal_id&sort=desc&limit=24&page=1`,                     // New titles (anime)
    `/manga?status=publishing&order_by=start_date&sort=desc&limit=24&page=1`, // Latest (manga)
  ];
};

const DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];

export function prefetchCommon() {
  (async () => {
    const today = DAYS[new Date().getDay()];
    const kept = readScheduleCache(today);
    if (!kept || kept.stale) await fetchScheduleDay(today, { fresh: true }).then((list) => writeScheduleCache(today, list)).catch(() => {});
    for (const p of ENDPOINTS()) {
      try { await jikanGet(p); } catch { /* ignore — best-effort warm */ }
      await new Promise(r => setTimeout(r, 150));
    }
  })();
}

// Warm a work's detail endpoint the moment the card is touched, so the detail
// page opens against the cache instead of waiting on the network.
const _warmed = new Set();
let _detailModule = null;
// Warm the detail route chunk itself so the first tap never waits on a lazy import.
function warmDetailModule() {
  if (!_detailModule) _detailModule = import('../pages/AnimeDetail.jsx').catch(() => null);
}
// Card data the user just tapped, so the work page can paint instantly
// (title, cover, score, synopsis) while the full record loads.
const _previews = new Map();
const PREVIEW_PREFIX = 'zord_preview:';
const PREVIEW_TTL = 7 * 24 * 60 * 60 * 1000;

export function getPreview(type, id) {
  const key = `${type === 'manga' ? 'manga' : 'anime'}/${id}`;
  const memory = _previews.get(key);
  if (memory) return memory;
  try {
    const cached = JSON.parse(localStorage.getItem(PREVIEW_PREFIX + key) || 'null');
    if (cached?.item && Date.now() - cached.at < PREVIEW_TTL) {
      _previews.set(key, cached.item);
      return cached.item;
    }
  } catch { /* ignore */ }
  return null;
}

export function prefetchDetail(type, id, item) {
  if (!id) return;
  warmDetailModule();
  const t = type === 'manga' ? 'manga' : 'anime';
  const key = `${t}/${id}`;
  if (item && item.images && (item.title || item.title_english)) {
    _previews.set(key, item);
    if (_previews.size > 60) _previews.delete(_previews.keys().next().value);
    try { localStorage.setItem(PREVIEW_PREFIX + key, JSON.stringify({ at: Date.now(), item })); } catch { /* ignore */ }
  }
  if (_warmed.has(key)) return;
  _warmed.add(key);
  // A non-MAL work's id is al:<id> / md:<uuid>; Jikan cannot resolve it, so
  // warming that endpoint would only produce a guaranteed 404.
  if (/^\d+$/.test(String(id))) jikanGet(`/${t}/${id}`).catch(() => {});
}