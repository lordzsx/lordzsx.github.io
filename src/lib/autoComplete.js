/**
 * autoComplete — «مكتمل» means finished, everywhere.
 *
 * When a work's library status is «مكتمل», every episode (anime) and every
 * chapter (manga/manhwa/manhua) is marked done automatically, so the detail
 * page, the player grid and the library eye icons all agree without the user
 * ticking hundreds of episodes by hand.
 *
 * How it stays out of the user's way:
 *  - it only ever ADDS marks, never removes one;
 *  - it remembers the size it filled (`zord_autodone_<section>_<malId>`), so
 *    un-ticking an episode by hand is never overwritten on the next sync;
 *  - it runs again only when the official count changes (a new season, new
 *    chapters) or when the work is re-opened with its real chapter list.
 *
 * Entry point: one `initAutoComplete()` subscription to `zord_data_changed`
 * covers the detail page, Library bulk actions and every other place that
 * writes `status`.
 */
import { getSection } from './storage';
import { markMany } from './readMarks';

export const DONE_STATUS = 'مكتمل';

const markKey = (section, malId) => `zord_autodone_${section}_${malId}`;

function readMark(section, malId) {
  try {
    const v = localStorage.getItem(markKey(section, malId));
    return v == null ? null : String(v);
  } catch { return null; }
}

function writeMark(section, malId, value) {
  try { localStorage.setItem(markKey(section, malId), String(value)); } catch { /* ignore */ }
}

function officialTotal(section, work) {
  return section === 'manga'
    ? Number(work?.chapters) || 0
    : Number(work?.episodes) || 0;
}

/**
 * Fill every unit of one already-completed work.
 *
 * @param {'anime'|'manga'} section
 * @param {object} work        library record or a minimal { malId, status, episodes|chapters }
 * @param {object} [opts]
 * @param {number} [opts.total]   known count when the record does not carry it
 * @param {string[]} [opts.listed] real chapter keys (beats a 1..total range)
 * @returns {boolean} true when new marks were written
 */
export function applyAutoComplete(section, work, { total = null, listed = null } = {}) {
  if (!work || work.status !== DONE_STATUS) return false;
  const malId = String(work.malId ?? work.mal_id ?? '');
  if (!malId) return false;

  const counted = Number(total) || officialTotal(section, work);
  const keys = Array.isArray(listed) ? listed.filter(k => k != null && k !== '') : [];
  if (!counted && !keys.length) return false; // nothing reliable to fill

  // Snapshot = what "fully done" meant this time. A changed snapshot means the
  // work grew, so the new units get filled; an unchanged one is left alone so
  // the user's manual un-ticks stay un-ticked.
  const snapshot = counted > 0 ? `N${counted}` : `L${keys.length}`;
  if (readMark(section, malId) === snapshot) return false;

  const units = keys.length
    ? keys.map(String)
    : Array.from({ length: Math.floor(counted) }, (_, i) => String(i + 1));
  if (!units.length) return false;

  const added = markMany(section === 'manga' ? 'manga' : 'anime', malId, units);
  writeMark(section, malId, snapshot);
  return added > 0;
}

/** Sweep the whole library: every completed work gets its units filled. */
export function syncCompletedLibrary() {
  let changed = false;
  for (const section of ['anime', 'manga']) {
    for (const item of getSection(section)) {
      if (!item || item.status !== DONE_STATUS) continue;
      try { if (applyAutoComplete(section, item)) changed = true; } catch { /* ignore */ }
    }
  }
  return changed;
}

let started = false;
let timer = null;

/** Start the one-and-only library watch (safe to call from anywhere). */
export function initAutoComplete() {
  if (started || typeof window === 'undefined') return;
  started = true;

  const run = () => {
    clearTimeout(timer);
    timer = setTimeout(() => { try { syncCompletedLibrary(); } catch { /* ignore */ } }, 350);
  };

  // localStorage is synchronous, so the first pass is instant; the event keeps
  // it in step with every later status change.
  try { syncCompletedLibrary(); } catch { /* ignore */ }
  window.addEventListener('zord_data_changed', run);
  // The cloud sync lands shortly after sign-in; sweep once more when it does.
  setTimeout(() => { try { syncCompletedLibrary(); } catch { /* ignore */ } }, 3000);
}
