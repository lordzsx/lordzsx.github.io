/** Reads the account's year for /recap and keeps a copy of it once it is over. */
import { scoped } from './accountScope';
import { getDays, hydrateYear } from './dayLog';
import { getImportedDates, loadImportedDates } from './importedDates';
import { getMarks, marksAt } from './readMarks';
import { buildRecap, recapYear } from './recapCore';
import { workKey } from './sameWork';
import { getSection } from './storage';
import { getPreference, setPreference } from './userStore';

const localKey = (year) => scoped(`zord_recap_${year}`);
const prefKey = (year) => `recap:${year}`;

export function liveRecap(year) {
  const clean = (section) => getSection(section).map((i) => ({ ...i, malId: workKey(i) }));
  return buildRecap({
    year, anime: clean('anime'), manga: clean('manga'), days: getDays(year), imported: getImportedDates(),
    sizeOf: (section, id) => (id ? getMarks(section, id).size : 0), changedAt: marksAt,
  });
}

function savedRecap(value, year) {
  try { const r = JSON.parse(value || 'null'); return r?.year === year ? r : null; } catch { return null; }
}

/** The year as it stands. A finished year shows the copy kept in its last days. */
export async function loadRecap(year, now = new Date()) {
  await Promise.all([hydrateYear(year, now), loadImportedDates()]);
  if (now.getFullYear() > year) {
    const kept = savedRecap(await getPreference(prefKey(year), ''), year)
      || savedRecap(localStorage.getItem(localKey(year)), year);
    if (kept) return kept;
  }
  return liveRecap(year);
}

/** From 26 December the numbers are kept, before next year's marks move them. */
export async function keepRecap(now = new Date()) {
  if (now.getMonth() !== 11 || now.getDate() < 26) return;
  const year = recapYear(now);
  await Promise.all([hydrateYear(year, now), loadImportedDates()]);
  const recap = JSON.stringify(liveRecap(year));
  if (recap === localStorage.getItem(localKey(year))) return;
  if (!JSON.parse(recap).works) return;
  try { localStorage.setItem(localKey(year), recap); } catch { /* full */ }
  await setPreference(prefKey(year), recap);
}
