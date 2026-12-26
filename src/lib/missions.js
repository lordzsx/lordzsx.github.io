/**
 * Watch missions: "finish this work from episode X to Y", with the count, the
 * time it will take and the date it lands on at a given daily pace.
 *
 * Everything here is pure except the four storage helpers at the bottom, so the
 * arithmetic can be tested without a browser.
 */

export const MISSION_STORE = 'zord_missions_v1';
export const DEFAULT_EPISODE_MINUTES = 24;
export const DEFAULT_DAILY_MINUTES = 60;

const int = (value, fallback) => {
  const n = Math.floor(Number(value));
  return Number.isFinite(n) ? n : fallback;
};

/** First and last episode, always sane: from >= 1 and to >= from. */
export function missionRange(mission) {
  const from = Math.max(1, int(mission?.from, 1));
  return { from, to: Math.max(from, int(mission?.to, from)) };
}

/** How many episodes the mission covers, inclusive on both ends. */
export function missionSpan(mission) {
  const { from, to } = missionRange(mission);
  return to - from + 1;
}

/** Watched episodes that actually fall inside the range. */
export function watchedIn(mission) {
  const { from, to } = missionRange(mission);
  const marks = new Set((mission?.watched || []).map((n) => int(n, 0)));
  let count = 0;
  for (let ep = from; ep <= to; ep += 1) if (marks.has(ep)) count += 1;
  return count;
}

export function remainingEpisodes(mission) {
  return Math.max(0, missionSpan(mission) - watchedIn(mission));
}

export function progressPercent(mission) {
  const span = missionSpan(mission);
  if (!span) return 0;
  return Math.round((watchedIn(mission) / span) * 100);
}

/** The first episode in the range that is not marked yet, or null. */
export function nextEpisode(mission) {
  const { from, to } = missionRange(mission);
  const marks = new Set((mission?.watched || []).map((n) => int(n, 0)));
  for (let ep = from; ep <= to; ep += 1) if (!marks.has(ep)) return ep;
  return null;
}

/** Minutes still owed at the given per-episode length. */
export function minutesLeft(mission, minutesPerEpisode = DEFAULT_EPISODE_MINUTES) {
  const given = int(minutesPerEpisode, DEFAULT_EPISODE_MINUTES);
  const per = given > 0 ? given : DEFAULT_EPISODE_MINUTES;
  return remainingEpisodes(mission) * per;
}

/** Whole days needed at the given daily pace (at least one when work is left). */
export function daysNeeded(minutes, minutesPerDay = DEFAULT_DAILY_MINUTES) {
  const given = int(minutesPerDay, DEFAULT_DAILY_MINUTES);
  const perDay = given > 0 ? given : DEFAULT_DAILY_MINUTES;
  const left = Math.max(0, int(minutes, 0));
  if (!left) return 0;
  return Math.ceil(left / perDay);
}

/** The day the mission finishes if the pace holds. Nothing left means today. */
export function finishDate(now, minutes, minutesPerDay = DEFAULT_DAILY_MINUTES) {
  const date = new Date(now);
  const days = daysNeeded(minutes, minutesPerDay);
  date.setHours(0, 0, 0, 0);
  date.setDate(date.getDate() + days);
  return date;
}

/** 195 -> "3 ساعات و15 دقيقة" in Arabic, "3h 15m" in English. */
export function formatDuration(minutes, lang = 'ar') {
  const total = Math.max(0, Math.round(Number(minutes) || 0));
  const hours = Math.floor(total / 60);
  const mins = total % 60;
  if (lang === 'ar') {
    if (!hours) return `${mins} دقيقة`;
    if (!mins) return `${hours} ساعة`;
    return `${hours} ساعة و${mins} دقيقة`;
  }
  if (!hours) return `${mins}m`;
  if (!mins) return `${hours}h`;
  return `${hours}h ${mins}m`;
}

/** "12 مارس" style label for the finish date. */
export function formatDay(date, lang = 'ar') {
  try {
    return new Intl.DateTimeFormat(lang === 'ar' ? 'ar' : 'en-GB', {
      day: 'numeric',
      month: 'long',
    }).format(date);
  } catch {
    return new Date(date).toISOString().slice(0, 10);
  }
}

const newId = () =>
  (globalThis.crypto?.randomUUID?.() || `m-${Date.now()}-${Math.random().toString(16).slice(2)}`);

/** Validate and normalise a new mission. Throws only on a missing title. */
export function createMission(input = {}) {
  const title = String(input.title ?? '').trim();
  if (!title) throw new Error('missing title');
  const { from, to } = missionRange(input);
  return {
    id: input.id || newId(),
    title,
    workId: input.workId ? String(input.workId) : '',
    from,
    to,
    minutesPerEpisode: Math.max(1, int(input.minutesPerEpisode, DEFAULT_EPISODE_MINUTES)),
    minutesPerDay: Math.max(1, int(input.minutesPerDay, DEFAULT_DAILY_MINUTES)),
    unit: input.unit === 'chapter' ? 'chapter' : 'episode',
    watched: Array.isArray(input.watched) ? input.watched.map((n) => int(n, 0)).filter(Boolean) : [],
    // A mission built from the library keeps its link to that work, otherwise
    // every load turns it into a loose mission and the sync adds a copy.
    auto: input.auto === true,
    sourceKey: input.sourceKey ? String(input.sourceKey) : '',
    kind: input.kind === 'manga' ? 'manga' : input.kind === 'anime' ? 'anime' : '',
    createdAt: input.createdAt || new Date().toISOString(),
  };
}

/** New mission object with one episode marked or unmarked. */
export function toggleEpisode(mission, episode) {
  const ep = int(episode, 0);
  const { from, to } = missionRange(mission);
  if (ep < from || ep > to) return mission;
  const marks = new Set((mission?.watched || []).map((n) => int(n, 0)));
  if (marks.has(ep)) marks.delete(ep);
  else marks.add(ep);
  return { ...mission, watched: [...marks].filter(Boolean).sort((a, b) => a - b) };
}

/** Mark the next unwatched episode. Returns the same mission when finished. */
export function watchNext(mission) {
  const ep = nextEpisode(mission);
  return ep == null ? mission : toggleEpisode(mission, ep);
}

/** Totals for the page header across every mission. */
export function summary(missions = [], now = new Date()) {
  let episodes = 0;
  let watched = 0;
  let minutes = 0;
  for (const mission of missions) {
    episodes += missionSpan(mission);
    watched += watchedIn(mission);
    minutes += minutesLeft(mission, mission.minutesPerEpisode);
  }
  // Every mission finishes at its own pace, so the days add up one by one.
  const days = missions.reduce(
    (total, mission) => total + minutesLeft(mission, mission.minutesPerEpisode) / (mission.minutesPerDay || DEFAULT_DAILY_MINUTES),
    0,
  );
  const rounded = Math.ceil(days);
  return {
    missions: missions.length,
    episodes,
    watched,
    percent: episodes ? Math.round((watched / episodes) * 100) : 0,
    minutes,
    days: rounded,
    date: new Date(now.getTime() + rounded * 86400000),
  };
}

// ── storage (localStorage; a broken payload is never fatal) ───────────────────
const shop = (storage) => storage || (typeof globalThis !== 'undefined' ? globalThis.localStorage : null);

export function loadMissions(storage) {
  try {
    const raw = shop(storage)?.getItem?.(MISSION_STORE);
    const parsed = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((m) => m && m.title).map((m) => createMission(m));
  } catch {
    return [];
  }
}

export function saveMissions(missions, storage) {
  try {
    shop(storage)?.setItem?.(MISSION_STORE, JSON.stringify(missions || []));
    return true;
  } catch {
    return false;
  }
}

export function addMission(mission, storage) {
  const list = [mission, ...loadMissions(storage)];
  saveMissions(list, storage);
  return list;
}

export function updateMission(id, patch, storage) {
  const list = loadMissions(storage).map((m) => (m.id === id ? { ...m, ...patch } : m));
  saveMissions(list, storage);
  return list;
}

export function removeMission(id, storage) {
  const list = loadMissions(storage).filter((m) => m.id !== id);
  saveMissions(list, storage);
  return list;
}
