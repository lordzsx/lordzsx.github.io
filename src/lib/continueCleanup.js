// Entries that were cleaned out of an account's continue list, saved in its
// UserPreferences row `continue_removed_v1` as [[key, at], …].
//
// Devices keep a local copy of the list and merge it back into the cloud, so
// without this record a cleaned entry would return from the next device that
// opens the account. Watching the work again gives it a newer `at`, and it stays.
export const REMOVED_KEY = 'continue_removed_v1';

export function dropRemoved(list, raw) {
  let removed;
  try { removed = typeof raw === 'string' ? JSON.parse(raw) : raw; } catch { return list; }
  if (!Array.isArray(removed) || !removed.length) return list;
  const until = new Map(removed.filter(Array.isArray).map(([key, at]) => [key, Number(at) || 0]));
  return list.filter(entry => !until.has(entry.key) || Number(entry.at || 0) > until.get(entry.key));
}
