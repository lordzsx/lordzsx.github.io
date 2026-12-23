const TTL_MS = 10 * 60 * 1000;
const MAX_ENTRIES = 24;
const entries = new Map();

export const instantKey = ({ kind, malId, target, preferLang = 'ar' }) =>
  `${kind === 'manga' ? 'manga' : 'anime'}:${String(malId || '')}:${String(target ?? '')}:${preferLang === 'en' ? 'en' : 'ar'}`;

export function getInstantSource(options) {
  const key = instantKey(options);
  const entry = entries.get(key);
  if (!entry) return null;
  if (Date.now() - entry.at > TTL_MS) {
    entries.delete(key);
    return null;
  }
  return entry.data;
}

export function rememberInstantSource(options, data) {
  if (!data?.media) return data;
  const key = instantKey(options);
  entries.delete(key);
  entries.set(key, { at: Date.now(), data });
  while (entries.size > MAX_ENTRIES) entries.delete(entries.keys().next().value);
  return data;
}
