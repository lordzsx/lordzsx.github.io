/**
 * libraryUpdater.js — Background-style library refresh.
 *
 * On app open, refreshes library items whose data is stale (older than 6h)
 * from the AniList API. Only changed fields are written back; the user's
 * manual status (item.status) is never touched. airingStatus / nextEpisode
 * are stored separately so the smart-status system can use them.
 *
 * On any failure the existing data is kept untouched.
 * Before nextEpisode moves on, episodeChecker alerts for the one that aired.
 *
 * The true periodic background loop (every 6h) is implemented natively with
 * WorkManager — see the Kotlin code provided to the user. This module is the
 * app-open companion check so users never wait for the periodic window.
 */

import { getSection, updateItemsBatch, addNotification, isNotifEnabled } from './storage';
import { nextAutoLibraryStatus } from './smartStatus';
import { hasPremiered, refreshOrder, savedStatusFor } from './premiere.js';
import { checkNewEpisodes } from './episodeChecker';
import { parseWorkId, aniListWorkId, detailPathFor } from './workId';
import { getMangaDexMangaMany } from './mangadex';
import { latestComixChapter, selectComixCandidates } from './comix.js';
import { releaseMessage } from './releaseAlerts';
import { getLang } from './i18n';
import { latestChapters } from './chapterFeed';

const ANILIST_URL = 'https://graphql.anilist.co';
const STALE_MS = 60 * 60 * 1000;            // 1 hour
const RUN_THROTTLE = 30 * 60 * 1000;        // min 30 min between full runs
const RUN_KEY = 'zord_libup_last_run';

const FIELDS = `id status episodes chapters volumes averageScore startDate{ year month day } nextAiringEpisode{ episode airingAt }`;

// ── Automatic On-Hiatus system (Sections 29–33) ────────────────────────────────
// When the source reports a work as On Hiatus, restorable user statuses are
// moved to the hiatus display while the previous status is preserved. On
// resume, the previous status is restored. Dropped/Completed are never
// touched, and a saved previousStatus is never overwritten while still on
// hiatus (idempotent). Status lives on the user's own library record, so it
// is inherently per-user.
const HIATUS_STATUS = 'معلّق';
const PROTECTED_STATUSES = new Set(['مكتمل', 'متروك']); // Completed / Dropped

const BATCH_SIZE = 50;

// AniList often trails Comix by a chapter or two on ongoing manhwa/manhua.
// Each run asks Comix about a few works (never the whole library), and a work
// is asked again only after a few hours, so the extra reads stay small.
const COMIX_PER_RUN = 6;

/** One AniList request for up to 50 works; returns Map(idMal -> media). */
async function fetchAniListBatch(idMals, type) {
  const q = `query($ids:[Int]){ Page(page:1, perPage:${BATCH_SIZE}){ media(idMal_in:$ids, type:${type}){ idMal ${FIELDS} } } }`;
  const res = await fetch(ANILIST_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ query: q, variables: { ids: idMals } }),
  });
  if (!res.ok) throw new Error(`anilist ${res.status}`);
  const j = await res.json();
  if (j.errors && !j.data) throw new Error(j.errors[0]?.message || 'anilist error');
  const out = new Map();
  for (const m of j.data?.Page?.media || []) if (m?.idMal) out.set(String(m.idMal), m);
  return out;
}

/**
 * Same refresh, but for a work with no MAL page (item.malId is an al:<id>
 * workId -- see workId.js). Looked up by AniList's own id instead of idMal.
 * Returns a Map keyed by the al:<id> string so the caller can look items up
 * by item.malId exactly like fetchAniListBatch()'s idMal-keyed map.
 */
async function fetchAniListBatchByAlId(aniListIds, type) {
  const q = `query($ids:[Int]){ Page(page:1, perPage:${BATCH_SIZE}){ media(id_in:$ids, type:${type}){ id ${FIELDS} } } }`;
  const res = await fetch(ANILIST_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ query: q, variables: { ids: aniListIds } }),
  });
  if (!res.ok) throw new Error(`anilist ${res.status}`);
  const j = await res.json();
  if (j.errors && !j.data) throw new Error(j.errors[0]?.message || 'anilist error');
  const out = new Map();
  for (const m of j.data?.Page?.media || []) if (m?.id) out.set(aniListWorkId(m.id), m);
  return out;
}

/**
 * What AniList says now about the given library works, keyed by item.malId.
 * A group that could not be read is left out, so its works keep their data.
 */
export async function fetchLibraryMedia(section, items) {
  const type = section === 'anime' ? 'ANIME' : 'MANGA';
  const media = new Map();
  const read = async (source, fetchBatch) => {
    const ids = [...new Set(items.filter((it) => parseWorkId(it.malId).source === source)
      .map((it) => Number(parseWorkId(it.malId).id)))].filter(Boolean);
    for (let i = 0; i < ids.length; i += BATCH_SIZE) {
      try {
        (await fetchBatch(ids.slice(i, i + BATCH_SIZE), type)).forEach((m, k) => media.set(k, m));
      } catch {
        // keep existing data for this group
      }
    }
  };
  await read('mal', fetchAniListBatch);
  await read('al', fetchAniListBatchByAlId);
  return media;
}

/** Chapters already out of manga that the source still calls unreleased. */
export async function chaptersOut(section, media) {
  if (section !== 'manga') return new Map();
  const keys = [...media].filter(([, m]) => m.status && !hasPremiered(m)).map(([key]) => key);
  if (!keys.length) return new Map();
  return latestChapters(keys).catch(() => new Map());
}

const COMIX_SEEN_KEY = 'zord_comix_lib_seen';

const readComixSeen = () => {
  try { return JSON.parse(localStorage.getItem(COMIX_SEEN_KEY) || '{}') || {}; } catch { return {}; }
};

const writeComixSeen = (map) => {
  try { localStorage.setItem(COMIX_SEEN_KEY, JSON.stringify(map)); } catch { /* full */ }
};

/** Per-work Comix bookkeeping, kept on the device: when it was checked, when its last chapter landed. */
export function readComixLibraryInfo() {
  const seen = readComixSeen();
  const out = new Map();
  for (const [id, value] of Object.entries(seen)) {
    if (value && typeof value === 'object') {
      out.set(id, {
        checkedAt: Number(value.at) || 0,
        releasedAt: Number(value.releasedAt) || null,
        cover: value.cover || null,
        status: value.status || null,
        type: value.type || null,
        url: value.url || null,
        title: value.title || null,
      });
    } else {
      out.set(id, { checkedAt: Number(value) || 0, releasedAt: null, cover: null, status: null, type: null, url: null, title: null });
    }
  }
  return out;
}

/**
 * The Comix details worth keeping for a library work. A fuzzy match may give a
 * usable chapter number, but only an exact title match may supply a cover or a
 * status: a wrong cover is worse than none.
 */
const comixMeta = (info, exact) => {
  const base = { releasedAt: Number(info?.updatedAt) || null, url: info?.url || null };
  if (!exact) return base;
  return {
    ...base,
    cover: info.cover || null,
    status: info.status || null,
    type: info.type || null,
    title: info.title || null,
  };
};

let infoCache = null;
let infoCacheAt = 0;

/** One library card's Comix details, without re-parsing device storage per card. */
export function comixInfoFor(id) {
  const now = Date.now();
  if (!infoCache || now - infoCacheAt > 5000) {
    infoCache = readComixLibraryInfo();
    infoCacheAt = now;
  }
  return infoCache.get(id) || null;
}

/** A work whose last chapter is older than this is worth showing as "quiet". */
export const QUIET_DAYS = 90;

function notifyNewChapter(item, number) {
  try {
    const key = item.malId ? `mal_${item.malId}` : item.id;
    if (!isNotifEnabled(key, 'manga')) return;
    addNotification({
      malId: String(item.malId || item.id),
      title: item.title,
      type: 'manga',
      number,
      imageUrl: item.imageUrl,
      message: releaseMessage('manga', number, getLang()),
      path: item.malId ? detailPathFor('manga', item.malId) : null,
    });
  } catch {
    // A missing bell entry must never stop the count update.
  }
}

/**
 * Ask Comix about every work in the manga library once, whatever its age.
 * The manual "update now" button runs this; the app-open refresh only takes a
 * few works at a time.
 */
/** @param {{ onProgress?: (p: { done: number, total: number, raised: number }) => void }} [options] */
export async function refreshAllChapterCounts({ onProgress } = {}) {
  return runComixChecks(getSection('manga'), { onProgress });
}

/**
 * The next few works that have waited longest, for a per-minute loop: a large
 * library is covered in turns instead of bursting every title at once.
 * @param {number} [limit]
 * @param {{ onProgress?: (p: { done: number, total: number, raised: number }) => void }} [options]
 */
export async function refreshNextChapterCounts(limit = 3, { onProgress } = {}) {
  const seen = readComixSeen();
  const items = getSection('manga')
    .map((item) => ({ item, at: Number(seen[item.id]?.at ?? seen[item.id]) || 0 }))
    .sort((a, b) => a.at - b.at)
    .slice(0, Math.max(1, limit))
    .map((entry) => entry.item);
  return runComixChecks(items, { onProgress });
}

/**
 * @param {Array<object>} [items]
 * @param {{ onProgress?: (p: { done: number, total: number, raised: number }) => void }} [options]
 */
async function runComixChecks(items = [], { onProgress } = {}) {
  const seen = readComixSeen();
  const updates = new Map();
  const queue = [...items];
  let done = 0;
  let raised = 0;

  const worker = async () => {
    while (queue.length) {
      const item = queue.shift();
      let info = null;
      try {
        info = await latestComixChapter({
          titles: [item.title, item.originalTitle].filter(Boolean),
          year: item.year || null,
          fresh: true,
        });
      } catch {
        info = null;
      }
      const latest = Number(info?.latest) || 0;
      seen[item.id] = { at: Date.now(), ...comixMeta(info, Number(info?.score) >= 100) };
      if (latest > (Number(item.chapters) || 0)) {
        updates.set(item.id, { chapters: latest });
        raised++;
        notifyNewChapter(item, latest);
      }
      done++;
      onProgress?.({ done, total: items.length, raised });
    }
  };

  await Promise.all(Array.from({ length: Math.min(4, queue.length) }, worker));
  writeComixSeen(seen);
  if (updates.size) updateItemsBatch('manga', updates);
  return { total: items.length, raised };
}

/**
 * Ask Comix for the newest chapter of a few manga and write back any higher
 * number. Pacing lives on the device: the server record only ever receives
 * the chapter count, never the bookkeeping around it.
 */
async function refreshComixChapterCounts(now = Date.now()) {
  const seen = readComixSeen();
  const items = getSection('manga').map((item) => ({
    ...item,
    chaptersCheckedAt: Number(seen[item.id]?.at ?? seen[item.id]) || 0,
  }));
  const candidates = selectComixCandidates(items, now, COMIX_PER_RUN);
  if (!candidates.length) return;

  const findings = await Promise.all(candidates.map(async (item) => {
    try {
      const info = await latestComixChapter({
        titles: [item.title, item.originalTitle].filter(Boolean),
        year: item.year || null,
      });
      return { item, latest: Number(info?.latest) || 0, meta: comixMeta(info, Number(info?.score) >= 100) };
    } catch {
      return { item, latest: 0, meta: { releasedAt: null, url: null } };
    }
  }));

  const pending = new Map();
  for (const { item, latest, meta } of findings) {
    const prev = seen[item.id] && typeof seen[item.id] === 'object' ? seen[item.id] : {};
    seen[item.id] = { ...prev, ...meta, at: now, releasedAt: meta.releasedAt || prev.releasedAt || null };
    if (latest > (Number(item.chapters) || 0)) {
      pending.set(item.id, { chapters: latest });
      notifyNewChapter(item, latest);
    }
  }
  writeComixSeen(seen);
  if (pending.size) updateItemsBatch('manga', pending);
}

/**
 * Raise the library's chapter counts from the server's list, the whole library in
 * one go. Returns false when the server has nothing, so the caller can fall back.
 */
export async function syncChapterCounts() {
  const items = getSection('manga').filter((item) => item.malId);
  if (!items.length) return true;
  const latest = await latestChapters(items.map((item) => item.malId));
  if (!latest.size) return false;
  const pending = new Map();
  for (const item of items) {
    const number = Math.floor(latest.get(String(item.malId))?.number || 0);
    if (number > (Number(item.chapters) || 0)) pending.set(item.id, { chapters: number });
  }
  if (pending.size) updateItemsBatch('manga', pending);
  return true;
}

let ranThisLaunch = false;
export async function updateLibraryOnce() {
  const now = Date.now();
  checkNewEpisodes().catch(() => {});
  // The first run after the app is opened always goes through (full close → reopen refreshes);
  // later calls in the same session are throttled.
  if (ranThisLaunch && now - parseInt(localStorage.getItem(RUN_KEY) || '0') < RUN_THROTTLE) return;
  ranThisLaunch = true;
  localStorage.setItem(RUN_KEY, String(now));

  // Pace the refresh: a bounded number of stale items per run, fetched in
  // batches of 50 per AniList request (the rest refresh on later opens).
  const MAX_PER_RUN = 150;
  const queue = refreshOrder(['anime', 'manga'].flatMap((section) => getSection(section)
    .filter((item) => item.malId).map((item) => ({ section, item }))), now, STALE_MS, MAX_PER_RUN);

  for (const section of ['anime', 'manga']) {
    const stale = queue.filter((row) => row.section === section).map((row) => row.item);
    // Three lookups: a numeric malId refreshes by MAL id (the ~100% existing
    // case), an al:<id> item (no MAL page -- see workId.js) refreshes by
    // AniList's own id, and an md:<uuid> item (MangaDex-only) refreshes from
    // MangaDex's chapter count. All populate the same `media` map, keyed by
    // item.malId either way, so every line below this is unaware of the split.
    const mdItems = stale.filter(it => parseWorkId(it.malId).source === 'md');
    const media = await fetchLibraryMedia(section, stale);
    if (mdItems.length) {
      try {
        const got = await getMangaDexMangaMany(mdItems.map((it) => parseWorkId(it.malId).id));
        for (const item of mdItems) {
          const m = got.get(parseWorkId(item.malId).id);
          const ch = Number(m?.attributes?.lastChapter);
          if (Number.isFinite(ch) && ch > 0) media.set(String(item.malId), { chapters: ch });
        }
      } catch {
        // keep existing data for md items
      }
    }
    const out = await chaptersOut(section, media);
    const pending = new Map();
    for (const item of stale) {
      try {
        const m = media.get(String(item.malId));
        if (!m) continue;
        const updates = {};
        const airingStatus = savedStatusFor(item, m, Date.now(), out.get(String(item.malId))?.number);
        if (airingStatus !== item.airingStatus) updates.airingStatus = airingStatus;

        // ── Automatic On-Hiatus handling ──────────────────────────────────────
        const userStatus = item.status || '';
        if (airingStatus === 'On hiatus') {
          // Work entered hiatus: move restorable statuses to the hiatus display
          // and store the previous one. Never override Dropped/Completed, and
          // never overwrite an already-saved previousStatus (idempotency).
          if (!PROTECTED_STATUSES.has(userStatus) && userStatus !== HIATUS_STATUS) {
            updates.previousStatus = userStatus;
            updates.status = HIATUS_STATUS;
          }
        } else if (item.airingStatus === 'On hiatus' && userStatus === HIATUS_STATUS && item.previousStatus) {
          // Work resumed: restore the saved previous status and clear it.
          updates.status = item.previousStatus;
          updates.previousStatus = null;
        }

        // The source is the authority here: an unstarted plan entry moves to
        // «قريباً» immediately, and a «قريباً» entry only returns to
        // watch/read-later once the work has actually started. Completed,
        // dropped and other manual statuses are never touched.
        const autoStatus = nextAutoLibraryStatus({ ...item, ...updates });
        if (autoStatus && autoStatus !== (updates.status ?? userStatus)) updates.status = autoStatus;

        // Alerts are episodeChecker's job: `episodes` and `chapters` here are
        // the planned totals, not what has come out.
        if (section === 'anime') {
          if (m.episodes != null && m.episodes !== item.episodes) updates.episodes = m.episodes;
        } else if (m.chapters != null && m.chapters !== item.chapters) updates.chapters = m.chapters;

        // MAL score is primary — only fall back to AniList when no score exists.
        if (m.averageScore && (item.score == null || item.score === 0)) {
          updates.score = +(m.averageScore / 10).toFixed(2);
        }

        if (m.nextAiringEpisode) {
          updates.nextEpisode = m.nextAiringEpisode.episode;
          updates.nextEpisodeAt = m.nextAiringEpisode.airingAt
            ? new Date(m.nextAiringEpisode.airingAt * 1000).toISOString() : null;
        } else if (item.nextEpisode) {
          updates.nextEpisode = null;
          updates.nextEpisodeAt = null;
        }

        updates.lastUpdated = new Date().toISOString();
        pending.set(item.id, updates);
      } catch {
        // keep existing data — do not change anything on failure
      }
    }
    updateItemsBatch(section, pending);
  }

  try {
    if (!(await syncChapterCounts())) await refreshComixChapterCounts(now);
  } catch {
    // The library keeps its current numbers when Comix cannot be reached.
  }
}