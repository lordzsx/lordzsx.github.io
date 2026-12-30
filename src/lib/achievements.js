/** Stores what the reader earned and tells them once when something new comes. */
import { achievementStats, mergeEarned, newlyEarned, weekProgress } from './achievementsCore';
import { currentAccountId, scoped } from './accountScope';
import { DAYS_EVENT, getDays, hydrateDays } from './dayLog';
import { dayKey, streaks } from './dayLogCore';
import { MARKS_EVENT, getMarks } from './readMarks';
import { getFavorites, getSection } from './storage';
import { getPreference, setPreference } from './userStore';
import { workKey } from './sameWork';

const PREF = 'achievements_v1';
const localKey = () => scoped('zord_achievements_v1');
export const EARNED_EVENT = 'zord_achievements_changed';

const parse = (value) => { try { const v = JSON.parse(value || '{}'); return v && typeof v === 'object' ? v : {}; } catch { return {}; } };
export const getEarned = () => { try { return parse(localStorage.getItem(localKey())); } catch { return {}; } };
function keepEarned(earned) {
  try { localStorage.setItem(localKey(), JSON.stringify(earned)); } catch { /* storage full */ }
  try { window.dispatchEvent(new Event(EARNED_EVENT)); } catch { /* no window */ }
}

export function currentStats(now = new Date()) {
  const days = getDays(now.getFullYear() - 1, now.getFullYear());
  const weeks = Object.keys(getEarned()).filter((k) => k.startsWith('week:')).length;
  const clean = (section) => getSection(section).map((i) => ({ ...i, malId: workKey(i) }));
  return achievementStats({
    anime: clean('anime'), manga: clean('manga'), favorites: getFavorites().length,
    streak: streaks(days, dayKey(now)).best, weeks,
    sizeOf: (section, id) => (id ? getMarks(section, id).size : 0),
  });
}

async function saveEarned(earned) {
  const owner = currentAccountId();
  if (!owner) return;
  const cloud = parse(await getPreference(PREF, '{}'));
  if (currentAccountId() !== owner) return;
  const all = mergeEarned(cloud, earned);
  if (Object.keys(all).length !== Object.keys(earned).length) keepEarned(mergeEarned(getEarned(), all));
  if (Object.keys(all).length !== Object.keys(cloud).length) await setPreference(PREF, JSON.stringify(all));
}

/**
 * Write down what was reached since the last look. Returns the new keys, or
 * none on an account's first look: old progress is counted, not announced.
 */
export async function checkAchievements(now = new Date()) {
  const today = dayKey(now);
  let earned = getEarned();
  const first = !earned.started;
  if (first) earned = { started: today };
  const week = weekProgress(getDays(now.getFullYear() - 1, now.getFullYear()), today);
  const fresh = week.done && !earned[`week:${week.start}`] ? [`week:${week.start}`] : [];
  for (const key of fresh) earned = { ...earned, [key]: today };
  if (fresh.length || first) keepEarned(earned);
  const keys = newlyEarned(currentStats(now), earned);
  fresh.push(...keys);
  if (!fresh.length && !first) return [];
  for (const key of keys) earned = { ...earned, [key]: today };
  keepEarned(earned);
  await saveEarned(earned);
  return first ? [] : fresh;
}

let stop = null;
/** Watch for new achievements; `onNew(keys)` is called at most once per batch. */
export function watchAchievements(onNew) {
  stop?.();
  let timer = 0;
  let owner = currentAccountId();
  const look = async () => {
    if (!currentAccountId()) return;
    const keys = await checkAchievements().catch(() => []);
    if (keys.length) onNew(keys);
  };
  const later = () => { clearTimeout(timer); timer = window.setTimeout(look, 4000); };
  const begin = async () => {
    owner = currentAccountId();
    if (!owner) return;
    // The account's own list first, or a new device would announce it all again.
    const cloud = parse(await getPreference(PREF, '{}'));
    if (currentAccountId() !== owner) return;
    if (Object.keys(cloud).length) keepEarned(mergeEarned(getEarned(), cloud));
    await hydrateDays().catch(() => {});
    later();
  };
  const onChange = () => { if (currentAccountId() !== owner) begin().catch(() => {}); else later(); };
  // Marks and the library are still arriving from the account just after launch.
  const start = window.setTimeout(() => {
    begin().catch(() => {});
    window.addEventListener(DAYS_EVENT, onChange);
    window.addEventListener(MARKS_EVENT, onChange);
    window.addEventListener('zord_data_changed', onChange);
  }, 12000);
  stop = () => {
    clearTimeout(start); clearTimeout(timer);
    window.removeEventListener(DAYS_EVENT, onChange);
    window.removeEventListener(MARKS_EVENT, onChange);
    window.removeEventListener('zord_data_changed', onChange);
  };
  return stop;
}

// ── The year goal ───────────────────────────────────────────────────────────
const goalPref = (year) => `goal:${year}`;
const goalKey = (year) => scoped(`zord_goal_${year}`);
export const getGoal = (year) => { try { return Number(localStorage.getItem(goalKey(year))) || 0; } catch { return 0; } };
export async function loadGoal(year) {
  const n = Number(await getPreference(goalPref(year), '')) || 0;
  if (n) { try { localStorage.setItem(goalKey(year), String(n)); } catch { /* full */ } }
  return n || getGoal(year);
}
export function setGoal(year, n) {
  try { localStorage.setItem(goalKey(year), String(n)); } catch { /* full */ }
  return setPreference(goalPref(year), String(n));
}
