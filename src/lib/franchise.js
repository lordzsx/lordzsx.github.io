/**
 * One franchise key for every page (Library, Anime, Manga), so seasons, parts
 * and sequels of the same work are grouped the same way everywhere.
 * "Shingeki no Kyojin Season 2", "... 2nd Season", "...: The Final Season",
 * "... Part 2" and "... 2" all map to "shingeki no kyojin".
 */
export function normalizeTitle(title) {
  if (!title) return '';
  return String(title)
    .toLowerCase()
    .replace(/\s*\(.*?\)/g, '')
    .replace(/\s*[-:]\s*(the\s+)?final\s+season.*$/i, '')
    .replace(/\s*(the\s+)?final\s+season.*$/i, '')
    .replace(/\s*\d+(?:st|nd|rd|th)\s*season/gi, '')
    .replace(/\s*season\s*\d+/gi, '')
    .replace(/\s*(part|cour|cours)\s*\d+/gi, '')
    .replace(/\s*[-:]\s*(season|part|cour)\s*$/gi, '')
    .replace(/\s+(ii|iii|iv|v)$/i, '')
    .replace(/\s+\d{1,2}$/, '')
    .replace(/^(.{4,}?)\s*:\s*.+$/, '$1') // drop a subtitle, but not in names like "Re:Zero"
    .replace(/[^\w؀-ۿ ]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}
