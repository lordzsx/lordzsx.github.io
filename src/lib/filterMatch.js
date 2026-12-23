import { GENRES } from './genres.js';

const statusKey = (raw) => String(raw || '').trim().toLowerCase().replace(/[\s-]+/g, '_');

/** Jikan + AniList status values → the four unified status buckets. */
export function statusBucket(raw) {
  const s = statusKey(raw);
  if (!s) return '';
  if (/currently_airing|publishing|releasing|ongoing|airing/.test(s)) return 'airing';
  if (/finished|completed|complete/.test(s)) return 'complete';
  if (/not_yet|upcoming/.test(s)) return 'upcoming';
  if (/hiatus/.test(s)) return 'hiatus';
  if (/discontinued|cancelled/.test(s)) return 'complete';
  return '';
}

/** Anime calendar season from an air/release date (winter Jan–Mar …). */
export function seasonOf(date) {
  if (!date) return '';
  const d = new Date(date);
  if (!Number.isFinite(d.getTime())) return '';
  const month = d.getUTCMonth() + 1;
  if (month <= 3) return 'winter';
  if (month <= 6) return 'spring';
  if (month <= 9) return 'summer';
  return 'fall';
}

/** Match a Jikan-shaped item (cards in Latest / Discover lists) against the unified filter value. */
export function matchesFilter(it, v) {
  if (!v) return true;
  if (v.types?.length) {
    // "One-shot", "one_shot" and "oneshot" are the same kind; the same goes
    // for "Light Novel" and "lightnovel". Normalising separators keeps every
    // manga type chip working across MangaDex, Jikan and Comix records.
    const normType = (x) => String(x || '').toLowerCase().replace(/[\s_-]+/g, '');
    const t = normType(it.type || it.format);
    if (!v.types.some(x => t === normType(x))) return false;
  }
  if (v.status && statusBucket(it.status || it.airingStatus) !== v.status) return false;
  if (v.minScore && !(Number(it.score) >= Number(v.minScore))) return false;
  const from = it.aired?.from || it.published?.from || it.releasedAt || it.publishAt || it.airedAt;
  if (v.year) {
    // Items with no real air/publish date must never silently match a year
    // filter: new Date(0) (the old fallback) resolves to 1970, so an item
    // with no date data at all would wrongly match a "1970" filter.
    const y = it.year || (from ? new Date(from).getFullYear() : null);
    if (!y || String(y) !== String(v.year)) return false;
  }
  if (v.season) {
    const season = String(it.season || seasonOf(from)).toLowerCase();
    if (season !== String(v.season).toLowerCase()) return false;
  }
  if (v.rating) {
    // MangaDex uses safe/suggestive/erotica; AniList uses G/PG-13/R. Normalise
    // both to the three chips the Latest/Discover filter shows.
    const raw = String(it.rating || it.contentRating || it.ratingAge || '').toLowerCase();
    const bucket = /porn|erotic|hentai|r\+?|18|mature|r17/.test(raw) ? 'r17'
      : /suggest|teen|pg-?13|13/.test(raw) ? 'pg13' : 'g';
    if (bucket !== v.rating) return false;
  }
  const ids = new Set([...(it.genres || []), ...(it.themes || []), ...(it.demographics || [])].map(g => g.mal_id ?? GENRES.find(x => x.en === g.name)?.id));
  if (v.genres?.length && !v.genres.every(id => ids.has(id))) return false;
  if (v.exclude?.length && v.exclude.some(id => ids.has(id))) return false;
  return true;
}
