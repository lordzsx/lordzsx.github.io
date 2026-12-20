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

export function formatReleaseDate(value, lang = 'ar') {
  const d = toDate(value);
  if (!d) return '';
  try {
    return new Intl.DateTimeFormat(lang === 'en' ? 'en-GB' : 'ar-u-nu-latn', {
      day: 'numeric', month: 'short', year: 'numeric',
    }).format(d);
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
    return new Intl.RelativeTimeFormat(lang === 'en' ? 'en' : 'ar-u-nu-latn', { numeric: 'auto' }).format(amount, unit);
  } catch {
    return formatReleaseDate(d, lang);
  }
}

/** Exact release date + relative age, e.g. "19 ديسمبر 2026 • قبل 3 ساعات". */
export function formatReleaseStamp(value, lang = 'ar') {
  return [formatReleaseDate(value, lang), formatRelativeTime(value, lang)].filter(Boolean).join(' • ');
}
