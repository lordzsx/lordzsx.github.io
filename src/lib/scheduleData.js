/**
 * Schedule data layer: a tiny stale-while-revalidate cache on top of Jikan.
 *
 * The schedule grid used to clear itself and make three sequential requests
 * with a 300 ms pause on every day change. This keeps the last good day on
 * screen, paints cached data instantly, and only fetches what is missing.
 */

import { isStale } from './bootPlan.js';
import { openedAt } from './bootState.js';

const CACHE_KEY = 'zord_schedule_cache_v2';
const TTL = 20 * 60 * 1000;

function readAll() {
  try { return JSON.parse(localStorage.getItem(CACHE_KEY) || '{}') || {}; } catch { return {}; }
}

export function readScheduleCache(day) {
  try {
    const entry = readAll()[day];
    if (!entry || !Array.isArray(entry.items)) return null;
    return { ...entry, stale: isStale(entry.at, TTL, openedAt) };
  } catch { return null; }
}

export function writeScheduleCache(day, items) {
  try {
    const all = readAll();
    all[day] = { items, at: Date.now() };
    // Keep the cache small: one week of schedule lists is plenty.
    for (const key of Object.keys(all)) {
      if (Date.now() - (all[key]?.at || 0) > 7 * 24 * 60 * 60 * 1000) delete all[key];
    }
    localStorage.setItem(CACHE_KEY, JSON.stringify(all));
  } catch { /* quota/private mode */ }
}

/** @param {string} day @param {{ signal?: AbortSignal, fresh?: boolean }} [options] */
export async function fetchScheduleDay(day, { signal, fresh = false } = {}) {
  const { jikanGet } = await import('./jikan');
  const pages = [];
  const first = await jikanGet(`/schedules?filter=${day}&limit=25&page=1`, { signal, allowCache: !fresh });
  pages.push(first);
  if (first.pagination?.has_next_page && !signal?.aborted) {
    // Two remaining pages in parallel: fewer round trips without hammering
    // Jikan's rate limit, and every result still goes through its cache.
    const rest = await Promise.all([2, 3].map(page => (
      jikanGet(`/schedules?filter=${day}&limit=25&page=${page}`, { signal, allowCache: !fresh }).catch(() => null)
    )));
    for (const result of rest) if (result) pages.push(result);
  }
  const seen = new Set();
  const items = [];
  for (const page of pages) {
    for (const item of page?.data || []) {
      if (!item?.mal_id || seen.has(item.mal_id)) continue;
      seen.add(item.mal_id);
      if (item.status && item.status !== 'Currently Airing') continue;
      items.push(item);
    }
  }
  return items;
}

/** Parse "Sundays at 23:00 (JST)" into minutes after midnight in JST. */
export function parseBroadcast(anime) {
  const text = anime?.broadcast?.string || '';
  const match = text.match(/(\d{1,2}):(\d{2})\s*\(JST\)/i);
  if (!match) return null;
  const h = Number(match[1]);
  const m = Number(match[2]);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return null;
  return { h, m, minutes: h * 60 + m };
}

/** Format a JST broadcast time in KSA (UTC+3) as 12-hour time. */
export function ksaTime(anime, isEn = false) {
  const parsed = parseBroadcast(anime);
  if (!parsed) return '';
  const total = (parsed.minutes - 6 * 60 + 24 * 60) % (24 * 60);
  const h24 = Math.floor(total / 60);
  const m = total % 60;
  const suffix = h24 >= 12 ? (isEn ? 'PM' : 'م') : (isEn ? 'AM' : 'ص');
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${suffix}`;
}

export function durationMinutes(anime) {
  const value = String(anime?.duration || '');
  const hours = Number((value.match(/(\d+)\s*hr/i) || [])[1] || 0);
  const mins = Number((value.match(/(\d+)\s*min/i) || [])[1] || 0);
  const total = hours * 60 + mins;
  return total > 0 ? total : 24;
}

/**
 * Timestamp of the airing that belongs to this week's date. JST is UTC+9 and
 * KSA is UTC+3, so the KSA clock is six hours behind (a 02:00 JST episode is
 * 20:00 KSA on the previous calendar day).
 */
export function airingTimestamp(anime, date) {
  const parsed = parseBroadcast(anime);
  if (!parsed || !(date instanceof Date)) return null;
  return Date.UTC(date.getFullYear(), date.getMonth(), date.getDate(), parsed.h - 6, parsed.m);
}

export function airingState(anime, date, now = Date.now()) {
  const start = airingTimestamp(anime, date);
  if (start == null) return { kind: 'unknown', start: null };
  const end = start + durationMinutes(anime) * 60 * 1000;
  if (now >= start && now < end) return { kind: 'live', start, end, progress: Math.min(1, Math.max(0, (now - start) / (end - start))) };
  if (now < start) return { kind: 'soon', start, end, inMs: start - now };
  return { kind: 'done', start, end };
}
