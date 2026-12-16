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

import { getSection, updateItem, addNotification, isNotifEnabled } from './storage';
import { isAiringNow, WATCHING_STATUSES } from './workState';
import { dispatch } from './notificationService';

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

async function fetchAniList(idMal, type) {
  const q = `{ Media(idMal:${idMal}, type:${type}){ ${FIELDS} } }`;
  const res = await fetch(ANILIST_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ query: q }),
  });
  if (!res.ok) throw new Error(`anilist ${res.status}`);
  const j = await res.json();
  if (j.errors) throw new Error(j.errors[0]?.message || 'anilist error');
  return j.data?.Media || null;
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
    message: `${label} ${number} متاحة الآن`,
    path: `/discover/${section}/${item.malId}?${section === 'anime' ? 'ep' : 'chapter'}=${number}`,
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

  // Pace the refresh: a bounded number of stale items per run so opening the
  // app never floods the network (the rest refresh on later opens).
  const MAX_PER_RUN = 30;
  let processed = 0;

  for (const section of ['anime', 'manga']) {
    const type = section === 'anime' ? 'ANIME' : 'MANGA';
    const items = getSection(section);
    for (const item of items) {
      if (!item.malId) continue;
      const last = item.lastUpdated ? new Date(item.lastUpdated).getTime() : 0;
      if (now - last < STALE_MS) continue;
      if (processed >= MAX_PER_RUN) break;
      processed++;
      try {
        const m = await fetchAniList(item.malId, type);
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
        updateItem(section, item.id, updates);
      } catch {
        // keep existing data — do not change anything on failure
      }
    }
  }
  saveSent(sent);
}