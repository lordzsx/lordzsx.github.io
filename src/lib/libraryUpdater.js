/**
 * libraryUpdater.js — Background-style library refresh.
 *
 * On app open, refreshes library items whose data is stale (older than 6h)
 * from the AniList API. Only changed fields are written back; the user's
 * manual status (item.status) is never touched. airingStatus / nextEpisode
 * are stored separately so the smart-status system can use them.
 *
 * On any failure the existing data is kept untouched.
 * Fires a deduped in-app notification when a new episode/chapter is detected.
 *
 * The true periodic background loop (every 6h) is implemented natively with
 * WorkManager — see the Kotlin code provided to the user. This module is the
 * app-open companion check so users never wait for the periodic window.
 */

import { getSection, updateItemsBatch, addNotification, isNotifEnabled } from './storage';
import { isAiringNow, WATCHING_STATUSES } from './workState';
import { nextAutoLibraryStatus } from './smartStatus';
import { dispatch } from './notificationService';
import { detailPathFor, isMalWorkId, parseWorkId, aniListWorkId } from './workId';
import { getMangaDexMangaMany } from './mangadex';

const ANILIST_URL = 'https://graphql.anilist.co';
const STALE_MS = 60 * 60 * 1000;            // 1 hour
const RUN_THROTTLE = 30 * 60 * 1000;        // min 30 min between full runs
const RUN_KEY = 'zord_libup_last_run';
const SENT_KEY = 'zord_libup_sent';

const FIELDS = `id status episodes chapters volumes averageScore nextAiringEpisode{ episode airingAt }`;

const STATUS_MAP = {
  RELEASING: 'Currently Airing',
  FINISHED: 'Finished Airing',
  NOT_YET_RELEASED: 'Not yet aired',
  CANCELLED: 'Cancelled',
  HIATUS: 'On hiatus',
};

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

function loadSent() { try { return JSON.parse(localStorage.getItem(SENT_KEY) || '{}'); } catch { return {}; } }
function saveSent(s) { localStorage.setItem(SENT_KEY, JSON.stringify(s)); }

function fireNotif(item, section, number, label) {
  addNotification({
    type: section,
    malId: String(item.malId),
    title: item.title,
    imageUrl: item.imageUrl,
    number,
    message: section === 'anime' ? `الحلقة ${number} متاحة الآن 🔥` : `الفصل ${number} متاح الآن 📖`,
    path: `${detailPathFor(section, item.malId)}?${section === 'anime' ? 'ep' : 'chapter'}=${number}`,
  });
  // Discord + Telegram channels on new episode/chapter detection
  dispatch({ malId: String(item.malId), title: item.title, type: section, number, imageUrl: item.imageUrl, isFirstRelease: false }, true).catch(() => {});
}

let ranThisLaunch = false;
export async function updateLibraryOnce() {
  const now = Date.now();
  // The first run after the app is opened always goes through (full close → reopen refreshes);
  // later calls in the same session are throttled.
  if (ranThisLaunch && now - parseInt(localStorage.getItem(RUN_KEY) || '0') < RUN_THROTTLE) return;
  ranThisLaunch = true;
  localStorage.setItem(RUN_KEY, String(now));

  const sent = loadSent();
  Object.keys(sent).forEach(k => { if (now - sent[k] > 14 * 86400000) delete sent[k]; });

  // Pace the refresh: a bounded number of stale items per run, fetched in
  // batches of 50 per AniList request (the rest refresh on later opens).
  const MAX_PER_RUN = 150;
  let processed = 0;

  for (const section of ['anime', 'manga']) {
    const type = section === 'anime' ? 'ANIME' : 'MANGA';
    const stale = [];
    for (const item of getSection(section)) {
      if (!item.malId) continue;
      const last = item.lastUpdated ? new Date(item.lastUpdated).getTime() : 0;
      if (now - last < STALE_MS) continue;
      if (processed >= MAX_PER_RUN) break;
      processed++;
      stale.push(item);
    }
    // Three lookups: a numeric malId refreshes by MAL id (the ~100% existing
    // case), an al:<id> item (no MAL page -- see workId.js) refreshes by
    // AniList's own id, and an md:<uuid> item (MangaDex-only) refreshes from
    // MangaDex's chapter count. All populate the same `media` map, keyed by
    // item.malId either way, so every line below this is unaware of the split.
    const malItems = stale.filter(it => isMalWorkId(it.malId));
    const alItems = stale.filter(it => parseWorkId(it.malId).source === 'al');
    const mdItems = stale.filter(it => parseWorkId(it.malId).source === 'md');
    const media = new Map();
    for (let i = 0; i < malItems.length; i += BATCH_SIZE) {
      const chunk = malItems.slice(i, i + BATCH_SIZE);
      try {
        const got = await fetchAniListBatch([...new Set(chunk.map((it) => Number(it.malId)))], type);
        got.forEach((m, k) => media.set(k, m));
      } catch {
        // keep existing data for this chunk
      }
    }
    for (let i = 0; i < alItems.length; i += BATCH_SIZE) {
      const chunk = alItems.slice(i, i + BATCH_SIZE);
      try {
        const got = await fetchAniListBatchByAlId([...new Set(chunk.map((it) => Number(parseWorkId(it.malId).id)))], type);
        got.forEach((m, k) => media.set(k, m));
      } catch {
        // keep existing data for this chunk
      }
    }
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
    const pending = new Map();
    for (const item of stale) {
      try {
        const m = media.get(String(item.malId));
        if (!m) continue;
        const updates = {};
        const airingStatus = STATUS_MAP[m.status] || item.airingStatus;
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

        // Only a work that is actually releasing now may alert. Adding a
        // finished work (or a completed library entry) never produces an
        // "episode available" message.
        const current = { ...item, ...updates };
        const canAlert = WATCHING_STATUSES.includes(item.status)
          && isNotifEnabled(`mal_${item.malId}`, section)
          && isAiringNow(current);
        if (section === 'anime') {
          const ep = m.episodes ?? null;
          if (ep != null && ep !== item.episodes) {
            updates.episodes = ep;
            if (canAlert && ep > (item.episodes || 0)) {
              const dk = `libup_${item.malId}_ep${ep}`;
              if (!sent[dk]) { sent[dk] = now; fireNotif(item, section, ep, 'حلقة'); }
            }
          }
        } else {
          const ch = m.chapters ?? null;
          if (ch != null && ch !== item.chapters) {
            updates.chapters = ch;
            if (canAlert && ch > (item.chapters || 0)) {
              const dk = `libup_${item.malId}_ch${ch}`;
              if (!sent[dk]) { sent[dk] = now; fireNotif(item, section, ch, 'فصل'); }
            }
          }
        }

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
  saveSent(sent);
}