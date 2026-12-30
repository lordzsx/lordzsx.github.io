/** Order of the parts inside a series folder: season 1 first. */
const releaseMs = (p) => {
  const t = new Date(p?.releaseDate || p?.airedFrom || p?.publishedFrom || 0).getTime();
  return Number.isNaN(t) ? 0 : t;
};

// "Season 2", "2nd Season", "Part 3". No number means the first season;
// an unnumbered "Final Season" comes after the numbered ones.
function seasonNum(title) {
  const s = String(title || '');
  const m = s.match(/(?:season|part|cour|موسم|جزء)\s*(\d+)/i) || s.match(/(\d+)(?:st|nd|rd|th)\s+season/i);
  if (m) return Number(m[1]);
  return /final|الأخير/i.test(s) ? 99 : 1;
}

const known = (a, b) => (a && b ? a - b : 0);

export function partOrder(a, b) {
  return known(releaseMs(a), releaseMs(b))
    // One date missing must not push a first season behind its sequel.
    || seasonNum(a.title) - seasonNum(b.title)
    || known(Number(a.timelineIndex) || 0, Number(b.timelineIndex) || 0)
    || known(Number(a.malId) || 0, Number(b.malId) || 0);
}

/** A title without its season marker, to spot seasons of one series. */
export function baseTitle(title) {
  return String(title || '').toLowerCase()
    .replace(/\s*[:-]?\s*(\d+(st|nd|rd|th)\s+season|(season|part|cour)\s*\d+|(the\s+)?final\s+season)\s*$/i, '')
    .trim();
}

/** Joins groups that hold seasons of the same title in the same section. */
export function mergeSeasonGroups(groups) {
  const byTitle = new Map();
  const merged = [];
  for (const group of groups) {
    const keys = group.map((p) => `${p.section || ''}|${baseTitle(p.title)}`);
    const target = keys.map((k) => byTitle.get(k)).find(Boolean) || [];
    if (!target.length) merged.push(target);
    target.push(...group);
    keys.forEach((k) => byTitle.set(k, target));
  }
  return merged;
}

// Separate series that source relations wrongly link into one franchise.
export const seriesFamily = (title) => (/kaguya|かぐや/i.test(String(title || '')) ? '|kaguya' : '');

const nameKey = (value) => String(value || '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');

/** One card per work inside a series: drops copies, whatever label they carry. */
export function uniqueParts(group) {
  const seen = new Set();
  return group.filter((p) => {
    // Anime remakes share a title, so their date keeps them apart.
    const key = `${p.section || ''}|${nameKey(p.title)}|${p.section === 'manga' ? '' : p.releaseDate || ''}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/** True when the query matches any name the work is known by. */
export function matchesAnyName(item, query) {
  const needle = nameKey(query);
  return [item.title, item.title_english, item.title_japanese, item.titleEnglish, item.titleRomaji, item.titleNative,
    ...(item.synonyms || item.title_synonyms || []), ...(item.titles || []).map((t) => t?.title)]
    .some((name) => nameKey(name).includes(needle));
}
