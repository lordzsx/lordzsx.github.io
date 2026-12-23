/**
 * workState.js — SINGLE SOURCE OF TRUTH for a work's effective personal state
 * and notification eligibility. Every screen (Work page, cards, Library filter,
 * Latest, event dispatch) reads eligibility from here — never re-implement it.
 *
 * Rules (spec §2):
 *  - Episode/chapter notification: eligible = inLibrary AND Watching/Reading AND currently releasing AND pref ON.
 *  - New-anime announcement (anime only, unreleased): eligible = inLibrary AND comingSoon AND pref ON.
 *  - Completed / On hold / Dropped / Plan / finished works are NEVER eligible.
 *  - The user's saved preference (prefOn) is kept separate from eligibility and is
 *    never overwritten by it — so when conditions return, eligibility returns.
 */
import { isNotStarted } from './smartStatus';
import { isNotifEnabled } from './storage';

export const WATCHING_STATUSES = ['يشاهد حالياً', 'يقرأ حالياً'];

/** Automatic "coming soon" — derived from the source release status, never manual. */
export function isComingSoon(item) {
  return isNotStarted(item);
}

/**
 * True only while the source says the work is actually releasing now.
 * Finished / upcoming / hiatus works never produce episode/chapter alerts.
 * Unknown legacy records fall back to a known next airing time.
 */
export function isAiringNow(item) {
  if (!item) return false;
  const status = String(item.airingStatus || item.status || '').toLowerCase().replace(/[_\-]+/g, ' ');
  if (status) {
    if (/finished|completed|not yet|upcoming|hiatus|cancelled|discontinued/.test(status)) return false;
    return /currently airing|publishing|releasing|ongoing|مستمر|يُعرض|يعرض/.test(status);
  }
  return !!item.nextEpisodeAt;
}

/**
 * Notification state for ONE work.
 * returns { prefOn, eligible }
 */
export function getWorkNotifState(item) {
  if (!item || !item.malId) return { prefOn: false, eligible: false };
  const section = item.section || 'anime';
  const prefOn = isNotifEnabled(`mal_${item.malId}`, section);
  if (!prefOn) return { prefOn, eligible: false };

  let eligible;
  if (isComingSoon(item)) eligible = section === 'anime'; // new-anime announcement only
  else eligible = WATCHING_STATUSES.includes(item.status) && isAiringNow(item);

  return { prefOn, eligible };
}