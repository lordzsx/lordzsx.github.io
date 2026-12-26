/**
 * Missions that come from the library instead of being typed by hand.
 *
 * A work you are watching or plan to watch becomes one mission covering every
 * episode; how far you already got comes from the watch history, so the time
 * left and the finish date stay true without touching anything.
 */

import { DEFAULT_DAILY_MINUTES, DEFAULT_EPISODE_MINUTES, createMission } from './missions.js';

export const DISMISSED_STORE = 'zord_missions_dismissed_v1';

/** Statuses in the library that describe work still ahead of you. */
export const AUTO_STATUSES = ['يشاهد حالياً', 'مشاهدة لاحقاً'];
export const AUTO_STATUSES_READING = ['يقرأ حالياً', 'قراءة لاحقاً'];
const READ_STATUS = new Set(AUTO_STATUSES_READING);

const sourceKeyOf = (item) =>
  String(item?.malId ?? item?.mal_id ?? item?.id ?? '').replace(/^mal_/, '').trim();

/** 'chapter' for a manga row, 'episode' for everything else. */
export function unitOf(item) {
  if (item?.section === 'manga' || item?.type === 'manga') return 'chapter';
  return 'episode';
}

/** Total episodes (or chapters) of a library work, 0 when unknown. */
export function episodeTotal(item) {
  const raw = unitOf(item) === 'chapter'
    ? (item?.chapters ?? item?.chaptersTotal ?? item?.episodes)
    : (item?.episodes ?? item?.episodesTotal ?? item?.totalEpisodes);
  const total = Number(raw);
  return Number.isFinite(total) && total > 0 ? Math.floor(total) : 0;
}

/** How many episodes the watch history says are behind you. */
export function watchedFromHistory(item, history = []) {
  const key = sourceKeyOf(item);
  if (!key) return 0;
  const total = episodeTotal(item);
  let watched = 0;
  for (const row of history || []) {
    if (String(row?.malId ?? '').replace(/^mal_/, '') !== key) continue;
    const episode = Number(row?.episodeNumber ?? 0);
    if (Number.isFinite(episode)) watched = Math.max(watched, Math.floor(episode));
  }
  if (total) watched = Math.min(watched, total);
  return Math.max(0, watched);
}

const marksUpTo = (count, total) => {
  const marks = [];
  for (let ep = 1; ep <= Math.min(count, total); ep += 1) marks.push(ep);
  return marks;
};

/** A mission row for one library work, covering episodes 1..total. */
export function missionFromItem(item, watched = 0, minutes = DEFAULT_EPISODE_MINUTES) {
  const total = episodeTotal(item);
  const title = String(item?.title ?? item?.name ?? '').trim();
  if (!total || !title) return null;
  const key = sourceKeyOf(item);
  if (!key) return null;
  const mission = createMission({
    title,
    from: 1,
    to: total,
    minutesPerEpisode: minutes,
    minutesPerDay: DEFAULT_DAILY_MINUTES,
    unit: unitOf(item),
    watched: marksUpTo(watched, total),
  });
  return { ...mission, auto: true, sourceKey: key, kind: unitOf(item) === 'chapter' ? 'manga' : 'anime' };
}

/**
 * Rebuild the automatic part of the mission list.
 *
 * - One mission per library work that is being watched or planned.
 * - Already watched episodes come from the watch history; marks a person added
 *   by hand are kept.
 * - An automatic mission whose work left the library (or that was deleted on
 *   purpose) is dropped instead of being recreated on the next visit.
 */
export function planAutoMissions({
  items = [],
  history = [],
  missions = [],
  dismissed = [],
  minutesPerEpisode = DEFAULT_EPISODE_MINUTES,
} = {}) {
  const gone = new Set((dismissed || []).map(String));
  const manual = missions.filter((m) => !m?.auto);
  const before = new Map(
    missions.filter((m) => m?.auto && m.sourceKey).map((m) => [String(m.sourceKey), m]),
  );

  // An empty library usually means the cache has not arrived yet, so missions
  // are kept rather than wiped; they are dropped once the library shows up
  // without that work.
  const prune = items.length > 0;

  const auto = [];
  let added = 0;
  let updated = 0;
  let skipped = 0;

  for (const item of items) {
    const status = String(item?.status ?? '').trim();
    const wanted = unitOf(item) === 'chapter' ? AUTO_STATUSES_READING : AUTO_STATUSES;
    if (!wanted.includes(status)) continue;
    const key = sourceKeyOf(item);
    if (!key || gone.has(key)) continue;
    if (!episodeTotal(item)) {
      skipped += 1;
      continue;
    }

    const watched = watchedFromHistory(item, history);
    const rebuilt = missionFromItem(item, watched, minutesPerEpisode);
    if (!rebuilt) continue;

    const previous = before.get(key);
    if (!previous) {
      auto.push(rebuilt);
      added += 1;
      continue;
    }

    // Keep hand-made marks and the pace this mission already uses.
    const marks = new Set([...(previous.watched || []), ...rebuilt.watched].map(Number));
    auto.push({
      ...rebuilt,
      id: previous.id,
      createdAt: previous.createdAt,
      minutesPerDay: previous.minutesPerDay || DEFAULT_DAILY_MINUTES,
      watched: [...marks].filter((ep) => ep >= 1 && ep <= rebuilt.to).sort((a, b) => a - b),
    });
    updated += 1;
  }

  const kept = prune ? auto : [
    ...auto,
    ...missions.filter((m) => m?.auto && m.sourceKey && !auto.some((row) => row.sourceKey === m.sourceKey)),
  ];

  return { missions: [...kept, ...manual], added, updated, skipped };
}

export function loadDismissed(storage) {
  try {
    const shop = storage || globalThis.localStorage;
    const raw = shop?.getItem?.(DISMISSED_STORE);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}

export function dismissAuto(sourceKey, storage) {
  const key = String(sourceKey || '');
  if (!key) return loadDismissed(storage);
  const list = [...new Set([...loadDismissed(storage), key])];
  try {
    const shop = storage || globalThis.localStorage;
    shop?.setItem?.(DISMISSED_STORE, JSON.stringify(list));
  } catch {
    /* private mode: the mission simply comes back next visit */
  }
  return list;
}
