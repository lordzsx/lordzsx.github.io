const KNOWN = new Set(['winter', 'spring', 'summer', 'fall']);

/** "Spring" as the sources write it, in the reader's language. */
export function seasonName(season, t) {
  const key = String(season || '').toLowerCase();
  return KNOWN.has(key) ? t(`season.${key}`) : season || '';
}
