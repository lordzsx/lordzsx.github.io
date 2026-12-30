/** When each work brought from another list was finished there (see recapCore.js). */
import { scoped } from './accountScope';
import { getPreference, setPreference } from './userStore';

const PREF = 'imported_dates_v1';
const localKey = () => scoped('zord_imported_dates_v1');
const parse = (value) => { try { const v = JSON.parse(value || '{}'); return v && typeof v === 'object' ? v : {}; } catch { return {}; } };

export const getImportedDates = () => { try { return parse(localStorage.getItem(localKey())); } catch { return {}; } };
const keep = (dates) => { try { localStorage.setItem(localKey(), JSON.stringify(dates)); } catch { /* full */ } };

export async function loadImportedDates() {
  const key = localKey();
  const cloud = parse(await getPreference(PREF, '{}'));
  if (localKey() !== key) return getImportedDates();
  const all = { ...getImportedDates(), ...cloud };
  if (Object.keys(cloud).length) keep(all);
  return all;
}

export async function addImportedDates(dates) {
  const all = { ...(await loadImportedDates()), ...dates };
  keep(all);
  return setPreference(PREF, JSON.stringify(all));
}
