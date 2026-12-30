/**
 * Keeps the day log on this device and in the account: one UserPreferences row
 * per month (days:2026-12), so only the current month is ever rewritten.
 */
import { currentAccountId, scoped } from './accountScope';
import { dayKey, mergeMonths, monthOf, writeActs } from './dayLogCore';
import { getPreference, setPreference } from './userStore';

export const DAYS_EVENT = 'zord_days_changed';
// Ticking off a long backlog is bookkeeping, not a day's watching.
const BACKLOG = 12;
const prefKey = (month) => `days:${month}`;
const localKey = (month) => scoped(`zord_days_${month}`);
const timers = new Map();

function parse(value) {
  try { const v = JSON.parse(value || '{}'); return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; } catch { return {}; }
}
const readMonth = (month) => { try { return parse(localStorage.getItem(localKey(month))); } catch { return {}; } };
function keep(month, data) {
  try { localStorage.setItem(localKey(month), JSON.stringify(data)); } catch { /* storage full */ }
}
const changed = () => { try { window.dispatchEvent(new Event(DAYS_EVENT)); } catch { /* no window */ } };

/** Joins the account's copy of a month with this device's. */
async function syncMonth(month) {
  const owner = currentAccountId();
  if (!owner) return;
  const cloud = parse(await getPreference(prefKey(month), '{}'));
  if (currentAccountId() !== owner) return; // another account signed in meanwhile
  const local = readMonth(month);
  const both = mergeMonths(cloud, local);
  if (JSON.stringify(both) !== JSON.stringify(local)) { keep(month, both); changed(); }
  // The union only ever grows, so an equal size means the account has it all.
  if (size(both) !== size(cloud)) await setPreference(prefKey(month), JSON.stringify(both));
}
const size = (month) => Object.values(month).reduce((n, acts) => n + acts.length, 0);

function write(acts) {
  if (!acts.length) return;
  const day = dayKey();
  const month = monthOf(day);
  keep(month, writeActs(readMonth(month), day, acts));
  changed();
  clearTimeout(timers.get(month));
  timers.set(month, setTimeout(() => { timers.delete(month); syncMonth(month).catch(() => {}); }, 5000));
}

/** Called with a work's marks before and after a change the reader made. */
export function noteMarks(type, malId, before, after) {
  const letter = type === 'anime' ? 'a' : 'm';
  const added = [...after].filter((n) => !before.has(n));
  const removed = [...before].filter((n) => !after.has(n));
  if (added.length > BACKLOG || removed.length > BACKLOG) return;
  write([...added.map((n) => `${letter}:${malId}:${n}`), ...removed.map((n) => `-${letter}:${malId}:${n}`)]);
}

/** Called when the reader marks works as completed. */
export function noteFinished(section, malIds) {
  if (malIds.length > BACKLOG) return;
  write(malIds.filter(Boolean).map((id) => `c:${section === 'manga' ? 'm' : 'a'}:${id}`));
}

const monthsOf = (year) => Array.from({ length: 12 }, (_, i) => `${year}-${String(i + 1).padStart(2, '0')}`);

/** Every day kept on this device for these years. */
export function getDays(...years) {
  return Object.assign({}, ...years.flatMap(monthsOf).map(readMonth));
}

/** Bring this month and the last one from the account. */
export async function hydrateDays(now = new Date()) {
  const last = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  await Promise.all([monthOf(dayKey(now)), monthOf(dayKey(last))].map((m) => syncMonth(m).catch(() => {})));
}

/** Bring a whole year, for the pages that look back over it. */
export async function hydrateYear(year, now = new Date()) {
  const until = monthOf(dayKey(now));
  await Promise.all(monthsOf(year).filter((m) => m <= until).map((m) => syncMonth(m).catch(() => {})));
}
