// When an unreleased work starts, and how long that is from now. No DOM here,
// so it can be tested.
import { isNotStarted } from './smartStatus.js';
import { countOf } from './arCount.js';

const DAY = 86400000;
// The source needs a while to mark a work as started; until then say it began.
const JUST_STARTED = 3600000;

/** { year, month, day } only when the source really gives a day. */
function knownDay(item) {
  const own = item.startDate;
  if (own && typeof own === 'object') {
    return own.year && own.month && own.day ? { year: own.year, month: own.month, day: own.day } : null;
  }
  const from = item.aired?.from || item.published?.from || item.releaseDate;
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(from || ''));
  if (!m) return null;
  const [year, month, day] = m.slice(1).map(Number);
  // AniList says which parts are missing; elsewhere "sometime that month" is
  // written as its first day, so a first day on its own proves nothing.
  if (item.startDay !== undefined ? !item.startDay : day === 1) return null;
  return { year, month, day };
}

/**
 * The moment an unreleased work starts, or null when no day is announced.
 * `exact`: the hour is known (AniList's airing schedule), not only the day.
 */
export function releaseMoment(item, now = Date.now()) {
  if (!isNotStarted(item)) return null;
  const at = Number(item.nextAiringEpisode?.airingAt) * 1000 || Date.parse(item.nextEpisodeAt || '');
  if (at) return at > now - JUST_STARTED ? { at, exact: true } : null;
  const day = knownDay(item);
  if (!day) return null;
  const moment = { at: new Date(day.year, day.month - 1, day.day).getTime(), exact: false };
  return daysUntil(moment, now) >= 0 ? moment : null;
}

/** The same for a work page: AniList's bundle is newer than the page's own record. */
export function workMoment(item, bundle, now = Date.now()) {
  if (!bundle?.status) return item ? releaseMoment(item, now) : null;
  if (!isNotStarted({ status: bundle.status })) return null;
  return releaseMoment(bundle, now) || (item ? releaseMoment(item, now) : null);
}

/**
 * True until an unreleased work comes out. A date that has passed ends the wait
 * even while the source still calls the work unreleased.
 */
export function isWaiting(item, bundle, now = Date.now()) {
  if (!isNotStarted(bundle?.status ? { status: bundle.status } : item)) return false;
  for (const work of [bundle, item]) {
    const at = Number(work?.nextAiringEpisode?.airingAt) * 1000;
    if (at) return at > now;
    const day = work && knownDay(work);
    if (day) return new Date(day.year, day.month - 1, day.day).getTime() > now;
  }
  return true;
}

/** Calendar days on the reader's clock: 0 is today, 1 is tomorrow. */
export function daysUntil(moment, now = Date.now()) {
  const day = (ms) => { const d = new Date(ms); return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()); };
  return Math.round((day(moment.at) - day(now)) / DAY);
}

export function countdownParts(moment, now = Date.now()) {
  const left = Math.max(0, Math.ceil((moment.at - now) / 1000));
  return {
    done: left === 0,
    days: Math.floor(left / 86400),
    hours: Math.floor(left / 3600) % 24,
    minutes: Math.floor(left / 60) % 60,
    seconds: left % 60,
  };
}

const two = (n) => String(n).padStart(2, '0');

/** For the band of a small cover: "بعد 3 ي 5 س", and "05:12:33" on the last day. */
export function shortCountdown(moment, lang = 'ar', now = Date.now()) {
  const en = lang === 'en';
  const wait = (days, hours) => (en
    ? `in ${days}d${hours ? ` ${hours}h` : ''}`
    : `بعد ${days} ي${hours ? ` ${hours} س` : ''}`);
  if (!moment.exact) {
    const days = daysUntil(moment, now);
    if (days <= 0) return en ? 'Today' : 'اليوم';
    if (days === 1) return en ? 'Tomorrow' : 'غداً';
    return wait(days, 0);
  }
  const p = countdownParts(moment, now);
  if (p.done) return en ? 'Out now' : 'بدأ الآن';
  // A month away, the hours say nothing.
  if (p.days) return wait(p.days, p.days < 30 ? p.hours : 0);
  return `${two(p.hours)}:${two(p.minutes)}:${two(p.seconds)}`;
}

/** When only the day is known: "اليوم", "غداً", "9 أيام". */
export function dayCountdown(moment, lang = 'ar', now = Date.now()) {
  const days = daysUntil(moment, now);
  if (days <= 1) return shortCountdown(moment, lang, now);
  return countOf(days, 'day', lang);
}

/** The date itself on the reader's clock, with the hour when it is known. */
export function momentDate(moment, lang = 'ar', long = false) {
  return new Intl.DateTimeFormat(lang === 'en' ? 'en' : 'ar-u-nu-latn', long
    ? { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', ...(moment.exact ? { hour: 'numeric', minute: '2-digit' } : {}) }
    : { day: 'numeric', month: 'long' }).format(moment.at);
}
