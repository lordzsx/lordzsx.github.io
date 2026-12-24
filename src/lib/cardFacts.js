// What a work card says depends on why the reader is on that page: when the
// next episode airs, when a new work starts, who makes this season's shows.
import { GENRES, genreLabel } from './genres.js';
import { nextAiring } from './featured.js';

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

const joined = (parts, lang) => parts.filter(Boolean).join(lang === 'en' ? ', ' : '، ');

/**
 * { main, meta, status } for a cover card. `main` goes on the band, `meta`
 * under the title; `status: false` drops a state every card on the page shares.
 */
export function cardFacts(item, context, lang = 'ar') {
  const year = item?.year ? String(item.year) : '';
  const [genre] = genreNames(item, lang, 1);
  const studio = item?.studios?.[0]?.name || '';
  switch (context) {
    case 'airing': {
      const next = nextAiring(item);
      if (!next) return { meta: joined([genre], lang), status: true };
      return { main: shortWait(next, lang), meta: lang === 'en' ? `Episode ${next.episode}` : `الحلقة ${next.episode}`, status: false };
    }
    case 'upcoming':
      return { main: startDate(item, lang) || year || null, meta: joined([studio || genre], lang), status: false };
    case 'season': {
      const next = nextAiring(item);
      const unstarted = /not yet/i.test(item?.status || '');
      return {
        main: unstarted ? startDate(item, lang) || null : next ? shortWait(next, lang) : null,
        meta: joined([studio || genre], lang),
        status: !studio && !genre,
      };
    }
    case 'browse':
      return { meta: joined([year, genre], lang), status: true };
    default:
      return { meta: year, status: true };
  }
}
