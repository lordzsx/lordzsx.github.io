// What a work card says depends on why the reader is on that page: when the
// next episode airs, when a new work starts, who makes this season's shows.
import { GENRES, genreLabel } from './genres.js';
import { nextAiring } from './featured.js';
import { momentDate, releaseMoment } from './countdown.js';

const byName = new Map(GENRES.map((g) => [g.en.toLowerCase(), g]));

export function genreNames(item, lang = 'ar', max = 2) {
  return [...(item?.genres || []), ...(item?.themes || [])]
    .map((g) => (typeof g === 'string' ? g : g?.name))
    .filter(Boolean)
    .slice(0, max)
    .map((name) => genreLabel(byName.get(name.toLowerCase()), lang) || name);
}

const UNITS = { ar: { minutes: 'د', hours: 'س', days: 'ي' }, en: { minutes: 'm', hours: 'h', days: 'd' } };

/** "بعد 2 ي" / "in 2d" — short enough for the band of a small cover. */
export function shortWait(next, lang = 'ar') {
  return lang === 'en' ? `in ${next.n}${UNITS.en[next.unit]}` : `بعد ${next.n} ${UNITS.ar[next.unit]}`;
}

function startDate(item, lang) {
  const moment = releaseMoment(item);
  if (moment) return momentDate(moment, lang);
  const raw = item?.aired?.from || item?.published?.from;
  const date = raw ? new Date(raw) : null;
  if (!date || Number.isNaN(date.getTime())) return '';
  const locale = lang === 'en' ? 'en' : 'ar-u-nu-latn';
  // Sources write "sometime that month" as the first day; do not invent a day.
  const exact = date.getUTCDate() !== 1;
  return new Intl.DateTimeFormat(locale, exact
    ? { day: 'numeric', month: 'long', timeZone: 'UTC' }
    : { month: 'long', timeZone: 'UTC' }).format(date);
}

/**
 * How many episodes or chapters there are, when that can be true. Some sources
 * list only part of a long work ("episode 1177 of 603"): no total then.
 */
export function believableTotal(at, ...totals) {
  for (const total of totals) {
    const n = Number(total);
    if (n > 0 && n >= Math.floor(Number(at) || 0)) return n;
  }
  return null;
}

const joined = (parts, lang) => parts.filter(Boolean).join(lang === 'en' ? ', ' : '، ');

/**
 * { main, meta } for a cover card. `main` goes on the band, `meta`
 * under the title.
 */
export function cardFacts(item, context, lang = 'ar') {
  const year = item?.year ? String(item.year) : '';
  const [genre] = genreNames(item, lang, 1);
  const studio = item?.studios?.[0]?.name || '';
  switch (context) {
    case 'airing': {
      const next = nextAiring(item);
      if (!next) return { meta: joined([genre], lang) };
      return { main: shortWait(next, lang), meta: lang === 'en' ? `Episode ${next.episode}` : `الحلقة ${next.episode}` };
    }
    case 'upcoming':
      // With a day announced the band counts down to it (PosterCard) and the
      // date moves under the title.
      return { main: startDate(item, lang) || year || null, meta: joined([releaseMoment(item) && startDate(item, lang), studio || genre], lang) };
    case 'season': {
      const next = nextAiring(item);
      const unstarted = /not yet/i.test(item?.status || '');
      return {
        main: unstarted ? startDate(item, lang) || null : next ? shortWait(next, lang) : null,
        meta: joined([releaseMoment(item) && startDate(item, lang), studio || genre], lang),
      };
    }
    case 'browse':
      return { meta: joined([year, genre], lang) };
    default:
      return { meta: year };
  }
}
