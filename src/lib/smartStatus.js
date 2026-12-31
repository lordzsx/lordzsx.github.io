/**
 * smartStatus.js — Smart automatic status system.
 *
 * A work that has not started airing/publishing yet is ALWAYS shown as
 * "قادم قريباً" (#7C3AED), regardless of the manual status the user picked.
 * The user's manual choice is preserved separately (item.status) and is
 * restored automatically once the work actually starts.
 *
 * "قادم قريباً" is fully automatic — users cannot select it manually.
 */

// The one colour for "coming soon / not released yet" everywhere (Khaled's
// choice). CSS has it as --soon, --soon-rgb and --soon-band in cards.css.
export const UPCOMING_COLOR = '#7C3AED';
export const UPCOMING_LABEL = 'قريباً';

const NOT_STARTED = ['not yet aired', 'not yet released', 'not yet published', 'upcoming'];

const normalizeStatus = (value) => String(value || '')
  .toLowerCase()
  .replace(/[_\-]+/g, ' ')
  .replace(/\s+/g, ' ')
  .trim();

export function isNotStarted(item) {
  if (!item) return false;
  const s = normalizeStatus(item.airingStatus || item.status);
  if (!s) return false;
  return NOT_STARTED.some((needle) => s.includes(needle));
}

/** The plan status an unstarted work is filed under until it begins airing. */
export function planStatusFor(item) {
  const section = item?.section
    || (/manga|manhwa|manhua|one.?shot|مانجا|مانهوا|مانها/i.test(String(item?.type || '')) ? 'manga' : 'anime');
  return section === 'manga' ? 'قراءة لاحقاً' : 'مشاهدة لاحقاً';
}

const PLAN_STATUSES = ['مشاهدة لاحقاً', 'قراءة لاحقاً'];

/**
 * Automatic library status: an unstarted work is stored as «قريباً»; once the
 * source says it started, it returns to the same watch/read-later status.
 * Completed, dropped and every other manual status are left alone.
 */
export function nextAutoLibraryStatus(item) {
  if (!item) return null;
  const status = item.status;
  if (isNotStarted(item)) {
    return PLAN_STATUSES.includes(status) ? UPCOMING_LABEL : null;
  }
  return status === UPCOMING_LABEL ? planStatusFor(item) : null;
}

const STATUS_COLORS = {
  'يشاهد حالياً':  '#22c55e',
  'يقرأ حالياً':   '#22c55e',
  'مكتمل':         '#DC143C',
  'مشاهدة لاحقاً': '#3b82f6',
  'قراءة لاحقاً':  '#3b82f6',
  'معلّق':         '#f97316',
  'متروك':         '#6b7280',
  // legacy
  'يُشاهد حالياً': '#22c55e',
  'يُقرأ حالياً':  '#22c55e',
  'خطة للمشاهدة': '#3b82f6',
  'خطة للقراءة':  '#3b82f6',
  'موقوف':         '#f97316',
  'مُسقط':         '#6b7280',
};

/**
 * Returns the status that should be DISPLAYED on a card.
 * { label, color, locked } — locked=true means the user cannot change it.
 */
export function getDisplayStatus(item) {
  if (!item) return { label: null, color: null, locked: false };
  if (isNotStarted(item)) return { label: UPCOMING_LABEL, color: UPCOMING_COLOR, locked: true };
  // Older rows could store the automatic label as a manual status. Once the
  // work starts, that stale value must fall back to the chosen plan status.
  const label = item.status === UPCOMING_LABEL ? planStatusFor(item) : (item.status || null);
  return { label, color: STATUS_COLORS[label] || '#6b7280', locked: false };
}
