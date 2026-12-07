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

export const UPCOMING_COLOR = '#7C3AED';
export const UPCOMING_LABEL = 'قريباً';

const NOT_STARTED = ['not yet aired', 'not yet released', 'not yet published', 'upcoming'];

export function isNotStarted(item) {
  if (!item) return false;
  const s = String(item.airingStatus || '').toLowerCase();
  if (!s) return false;
  return NOT_STARTED.some(n => s.includes(n));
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
  const label = item.status || null;
  return { label, color: STATUS_COLORS[item.status] || '#6b7280', locked: false };
}