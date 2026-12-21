/** Small, locale-aware date helpers for release cards and chapter rows. */

export function toDate(value) {
  if (!value) return null;
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;
  if (typeof value === 'number') {
    // AniList airing times are Unix seconds; a JS timestamp is milliseconds.
    const ms = value < 1e12 ? value * 1000 : value;
    const d = new Date(ms);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}

// Intl formatters are expensive to construct. Release cards and chapter rows
// call these helpers dozens of times per render, so build each locale once.
const DATE_FORMATS = new Map();
const REL_FORMATS = new Map();

function dateFormat(lang) {
  const key = lang === 'en' ? 'en' : 'ar';
  let f = DATE_FORMATS.get(key);
  if (!f) {
    f = new Intl.DateTimeFormat(key === 'en' ? 'en-GB' : 'ar-u-nu-latn', {
      day: 'numeric', month: 'short', year: 'numeric',
    });
    DATE_FORMATS.set(key, f);
  }
  return f;
}

function relativeFormat(lang) {
  const key = lang === 'en' ? 'en' : 'ar';
  let f = REL_FORMATS.get(key);
  if (!f) {
    f = new Intl.RelativeTimeFormat(key === 'en' ? 'en' : 'ar-u-nu-latn', { numeric: 'auto' });
    REL_FORMATS.set(key, f);
  }
  return f;
}

export function formatReleaseDate(value, lang = 'ar') {
  const d = toDate(value);
  if (!d) return '';
  try {
    return dateFormat(lang).format(d);
  } catch {
    return d.toISOString().slice(0, 10);
  }
}

/** "قبل 3 ساعات" / "3 hours ago"; empty when the date is unknown. */
export function formatRelativeTime(value, lang = 'ar') {
  const d = toDate(value);
  if (!d) return '';
  const diffMs = d.getTime() - Date.now();
  const abs = Math.abs(diffMs);
  const minute = 60 * 1000;
  const hour = 60 * minute;
  const day = 24 * hour;
  const week = 7 * day;
  const month = 30 * day;
  const year = 365 * day;

  let amount;
  let unit;
  if (abs < minute) { amount = 0; unit = 'second'; }
  else if (abs < hour) { amount = Math.round(diffMs / minute); unit = 'minute'; }
  else if (abs < day) { amount = Math.round(diffMs / hour); unit = 'hour'; }
  else if (abs < week) { amount = Math.round(diffMs / day); unit = 'day'; }
  else if (abs < month) { amount = Math.round(diffMs / week); unit = 'week'; }
  else if (abs < year) { amount = Math.round(diffMs / month); unit = 'month'; }
  else { amount = Math.round(diffMs / year); unit = 'year'; }

  try {
    return relativeFormat(lang).format(amount, unit);
  } catch {
    return formatReleaseDate(d, lang);
  }
}

/** Exact release date + relative age, e.g. "19 ديسمبر 2026 • قبل 3 ساعات". */
export function formatReleaseStamp(value, lang = 'ar') {
  return [formatReleaseDate(value, lang), formatRelativeTime(value, lang)].filter(Boolean).join(' • ');
}
