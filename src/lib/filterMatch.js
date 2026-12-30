/**
 * The one test of "does this work pass the filter", for every page and every
 * catalogue shape (Jikan, AniList, MangaDex, a saved library row).
 *
 * A work that does not say what a filter asks about does not pass it: a
 * missing year is not 1970 and a missing rating is not "all ages".
 */
import { itemGenreIds } from './genres.js';
import { normalizeWorkType } from './workKind.js';
import { LENGTHS } from './filterSpec.js';

const statusKey = (raw) => String(raw || '').trim().toLowerCase().replace(/[\s-]+/g, '_');

/** Jikan + AniList status values → the five unified status buckets. */
export function statusBucket(raw) {
  const s = statusKey(raw);
  if (!s) return '';
  if (/not_yet|upcoming/.test(s)) return 'upcoming';
  if (/discontinued|cancelled|canceled/.test(s)) return 'cancelled';
  if (/hiatus/.test(s)) return 'hiatus';
  if (/finished|completed|^complete$/.test(s)) return 'complete';
  if (/currently_airing|publishing|releasing|ongoing|^airing$/.test(s)) return 'airing';
  return '';
}

/** Anime calendar season from an air/release date (winter Jan–Mar …). */
export function seasonOf(date) {
  if (!date) return '';
  // "2014" and "2014-00" name no month, so they name no season.
  if (typeof date === 'string' && !/^\d{4}-(0[1-9]|1[0-2])/.test(date) && /^\d{4}(\D|$)/.test(date)) return '';
  const d = new Date(date);
  if (!Number.isFinite(d.getTime())) return '';
  return ['winter', 'spring', 'summer', 'fall'][Math.floor(d.getUTCMonth() / 3)];
}

/** One spelling per kind, so "TV", "تلفاز" and "tv_short" meet the same chip. */
export function typeKey(raw) {
  const name = normalizeWorkType({ type: raw }, 'manga') || String(raw || '');
  const key = name.toLowerCase().replace(/[\s_-]+/g, '');
  if (key === 'tvshort') return 'tv';
  if (key === 'tvspecial') return 'special';
  return key;
}

/** 'g' | 'pg' | 'pg13' | 'r17' | '' for the rating texts of MAL, Kitsu and MangaDex. */
export function ratingBucket(raw) {
  const s = String(raw || '').trim().toLowerCase();
  if (!s) return '';
  if (/^(rx|r18|r\+)|hentai|porn|erotic/.test(s)) return '';
  if (/^pg-?13|teen|suggestive/.test(s)) return 'pg13';
  if (/^pg\b|children/.test(s)) return 'pg';
  if (/^g\b|all ages|^safe$/.test(s)) return 'g';
  if (/^r\b|^r-?17|17\+/.test(s)) return 'r17';
  return '';
}

const releaseDate = (it) => it.aired?.from || it.published?.from || it.releaseDate || it.release_date || '';
const dateYear = (raw) => Number(String(raw || '').match(/^(\d{4})/)?.[1]) || (raw ? new Date(raw).getUTCFullYear() : 0) || 0;

/** The year a work started. With a season, the year that season belongs to. */
export function yearOf(it, seasonal = false) {
  const date = dateYear(releaseDate(it));
  const own = Number(String(it.year || '').match(/\d{4}/)?.[0]) || 0;
  return (seasonal && it.season ? own || date : date || own) || 0;
}

const seasonIn = (it) => {
  if (it.season) return String(it.season).toLowerCase();
  return it.startMonth === null ? '' : seasonOf(releaseDate(it));
};

const isMangaShape = (it) => ['manga', 'manhwa', 'manhua', 'oneshot', 'doujinshi'].includes(typeKey(it.type || it.format));

/** Match one work against a filter value. */
export function matchesFilter(it, v) {
  if (!v) return true;
  if (v.types?.length) {
    const key = typeKey(it.type || it.format);
    if (!v.types.some((x) => typeKey(x) === key)) return false;
  }
  if (v.status && statusBucket(it.airingStatus || it.status) !== (v.status === 'publishing' ? 'airing' : v.status)) return false;
  if (v.minScore && !(Number.parseFloat(it.score) >= Number(v.minScore))) return false;
  if (v.year) {
    const y = yearOf(it, !!v.season);
    if (!y || y < Number(v.year) || y > Number(v.yearTo || v.year)) return false;
  }
  if (v.season && seasonIn(it) !== String(v.season).toLowerCase()) return false;
  if (v.rating && ratingBucket(it.rating || it.contentRating) !== v.rating) return false;
  if (v.length) {
    const manga = it.section ? it.section === 'manga' : isMangaShape(it);
    const [min, max] = LENGTHS[manga ? 'manga' : 'anime'][v.length] || [1, null];
    const n = Number(manga ? it.chapters : it.episodes) || 0;
    if (n < min || (max && n > max)) return false;
  }
  if (v.genres?.length || v.exclude?.length) {
    const ids = itemGenreIds(it);
    if (v.genres?.some((id) => !ids.has(Number(id)))) return false;
    if (v.exclude?.some((id) => ids.has(Number(id)))) return false;
  }
  return true;
}
