/**
 * releaseLabels.js — the special text shown on some chapters/episodes:
 * "Prologue", "Trailer", "Season 3 finale", "Series finale", …
 *
 * Why rules instead of an AI call: a wrong "final chapter" badge is worse
 * than no badge, and the data needed to be certain is already in the payload
 * (chapter/episode number, the work's total, its airing/publishing status,
 * AniList's sequel relations, and the release title). Every label below is
 * emitted only when those facts agree; otherwise the row stays unlabeled.
 */

import { getWorkBundle } from './anilistWork';

const TITLE_RULES = [
  { key: 'trailer', tone: 'promo', ar: 'إعلان', en: 'Trailer', re: /\b(trailer|teaser|preview|pv)\b|إعلان|تشويق/i },
  { key: 'prologue', tone: 'prologue', ar: 'مقدمة', en: 'Prologue', re: /\b(prologue|prolog)\b|مقدمة|序章|プロローグ/i },
  { key: 'oneshot', tone: 'special', ar: 'قصة قصيرة', en: 'One-shot', re: /\b(one[- ]?shot|oneshot)\b|قصة قصيرة/i },
  { key: 'epilogue', tone: 'finale', ar: 'خاتمة', en: 'Epilogue', re: /\b(epilogue)\b|خاتمة/i },
  { key: 'recap', tone: 'special', ar: 'ملخص', en: 'Recap', re: /\b(recap|summary)\b|ملخص/i },
  { key: 'extra', tone: 'special', ar: 'إضافي', en: 'Extra', re: /\b(extra|bonus|side story|special)\b|إضافي|جانبي/i },
  { key: 'final', tone: 'finale', ar: 'الختام', en: 'Finale', re: /\b(final chapter|final episode|the end|finale)\b|نهاية|الختام/i },
];

const SEASON_PATTERNS = [
  /\bseason\s*(\d+)\b/i,
  /\b(\d+)(?:st|nd|rd|th)\s+season\b/i,
  /\bpart\s*(\d+)\b/i,
  /\bcour\s*(\d+)\b/i,
  /الموسم\s*(\d+)/,
  /الجزء\s*(\d+)/,
];

export function seasonNumberFromTitles(titles = []) {
  for (const raw of titles) {
    const title = String(raw || '');
    for (const re of SEASON_PATTERNS) {
      const m = title.match(re);
      if (m) {
        const n = Number(m[1]);
        if (Number.isFinite(n) && n > 0) return n;
      }
    }
  }
  return null;
}

/** A label derived from the release title alone (highest confidence). */
export function labelFromTitle(title) {
  const s = String(title || '');
  if (!s.trim()) return null;

  // Explicit finale wording carries the season number with it. Handle these
  // before the generic "finale" rule so the badge can say "Season 3 finale"
  // instead of a vague "Finale".
  const seasonFinale = s.match(/\bseason\s*(\d+)\s*finale\b|نهاية\s*الموسم\s*(\d+)/i);
  if (seasonFinale) {
    const n = Number(seasonFinale[1] || seasonFinale[2]);
    if (Number.isFinite(n) && n > 0) {
      return { key: 'seasonFinale', tone: 'finale', ar: `نهاية الموسم ${n}`, en: `Season ${n} finale` };
    }
    return { key: 'seasonFinale', tone: 'finale', ar: 'نهاية الموسم', en: 'Season finale' };
  }
  if (/\bseries\s*finale\b|نهاية\s*العمل/i.test(s)) {
    return { key: 'seriesFinale', tone: 'finale', ar: 'نهاية العمل', en: 'Series finale' };
  }
  const partFinale = s.match(/\bpart\s*(\d+)\s*finale\b|نهاية\s*الجزء\s*(\d+)/i);
  if (partFinale) {
    const n = Number(partFinale[1] || partFinale[2]);
    return {
      key: 'partFinale', tone: 'finale',
      ar: Number.isFinite(n) && n > 0 ? `نهاية الجزء ${n}` : 'نهاية الجزء',
      en: Number.isFinite(n) && n > 0 ? `Part ${n} finale` : 'Part finale',
    };
  }

  for (const rule of TITLE_RULES) {
    if (rule.re.test(s)) return { key: rule.key, tone: rule.tone, ar: rule.ar, en: rule.en };
  }
  return null;
}

/** True when AniList lists a sequel (any non-music format) for this work. */
export function hasSequelRelation(bundle) {
  return (bundle?.relations?.edges || []).some(
    (e) => e?.relationType === 'SEQUEL' && e?.node && e.node.format !== 'MUSIC',
  );
}

/**
 * Season number for an anime. Uses an explicit "Season N" in the title first;
 * otherwise walks the PREQUEL chain (max 12 hops, cached by getWorkBundle) so
 * season 3 is not mislabeled as season 2 just because its immediate prequel
 * title has no season marker.
 */
export async function resolveSeasonNumber(bundle) {
  if (!bundle) return null;
  const direct = seasonNumberFromTitles([bundle.title?.english, bundle.title?.romaji, bundle.title?.native]);
  if (direct) return direct;

  let count = 0;
  let cur = bundle;
  const seen = new Set([bundle.id]);
  while (cur && count < 12) {
    const prequels = (cur.relations?.edges || []).filter(
      (e) => e?.relationType === 'PREQUEL'
        && e?.node?.type === 'ANIME'
        && ['TV', 'ONA', 'TV_SHORT'].includes(e.node.format),
    );
    if (!prequels.length) break;

    const explicit = prequels
      .map((e) => seasonNumberFromTitles([e.node.title?.english, e.node.title?.romaji]))
      .filter(Boolean);
    if (explicit.length) return Math.max(...explicit) + 1;

    const next = prequels[0].node;
    if (!next.idMal || seen.has(next.id)) break;
    seen.add(next.id);
    cur = await getWorkBundle('anime', next.idMal).catch(() => null);
    if (!cur) break;
    count += 1;
  }
  return count ? count + 1 : null;
}

const FINISHED_RE = /finished|complete|completed|مكتمل/i;
const RELEASING_RE = /releasing|airing|publishing|مستمر|يعرض|ينشر/i;

/**
 * The one label (or null) for a release row.
 * @param {object} p
 * @param {'chapter'|'episode'} p.unit
 * @param {number} p.number
 * @param {string} [p.title]
 * @param {number} [p.total]
 * @param {string} [p.status]
 * @param {number|null} [p.seasonNumber]
 * @param {boolean} [p.hasSequel]
 */
export function labelForRelease({ unit = 'chapter', number, title = '', total = 0, status = '', seasonNumber = null, hasSequel = false }) {
  const n = Number(number);
  const byTitle = labelFromTitle(title);
  if (byTitle) return byTitle;

  if (!Number.isFinite(n)) return null;
  if (n === 0) {
    return unit === 'chapter'
      ? { key: 'prologue', tone: 'prologue', ar: 'مقدمة', en: 'Prologue' }
      : { key: 'special', tone: 'special', ar: 'حلقة خاصة', en: 'Special episode' };
  }

  const totalNum = Number(total) || 0;
  const isLast = totalNum > 0 && n >= totalNum;
  if (!isLast) return null;

  const finished = FINISHED_RE.test(String(status || ''));
  const releasing = RELEASING_RE.test(String(status || ''));

  if (unit === 'episode') {
    if (hasSequel) {
      return seasonNumber
        ? { key: 'seasonFinale', tone: 'finale', ar: `نهاية الموسم ${seasonNumber}`, en: `Season ${seasonNumber} finale` }
        : { key: 'seasonFinale', tone: 'finale', ar: 'نهاية الموسم', en: 'Season finale' };
    }
    if (finished) return { key: 'seriesFinale', tone: 'finale', ar: 'نهاية العمل', en: 'Series finale' };
    // Airing, total reached, no announced sequel: this is still the end of
    // the released season (a sequel may be announced later).
    if (releasing) {
      return seasonNumber
        ? { key: 'seasonFinale', tone: 'finale', ar: `نهاية الموسم ${seasonNumber}`, en: `Season ${seasonNumber} finale` }
        : { key: 'seasonFinale', tone: 'finale', ar: 'نهاية الموسم', en: 'Season finale' };
    }
    return null;
  }

  // Manga / manhwa / manhua
  if (hasSequel) return { key: 'partFinale', tone: 'finale', ar: 'نهاية الجزء', en: 'Part finale' };
  if (finished) return { key: 'seriesFinale', tone: 'finale', ar: 'نهاية العمل', en: 'Series finale' };
  return null;
}

/** Map keyed by the chapter's display number → label object. */
export function buildChapterLabels({ chapters = [], total = 0, status = '', hasSequel = false }) {
  const numbers = chapters
    .filter((c) => !c?.gap && c?.availability !== 'unavailable')
    .map((c) => Number(c?.chapter ?? c?.num))
    .filter(Number.isFinite);
  // MangaDex/AniList often omit the total chapter count while still listing
  // every chapter. The highest listed chapter is then the true last one, so
  // "Series finale" / "Part finale" can still be emitted reliably.
  const derivedTotal = numbers.length ? Math.max(...numbers) : 0;
  const effectiveTotal = Number(total) > 0 ? Number(total) : derivedTotal;

  const out = new Map();
  for (const c of chapters) {
    const raw = c?.chapter ?? c?.num;
    if (raw == null || raw === '') continue;
    const label = labelForRelease({ unit: 'chapter', number: Number(raw), title: c?.title, total: effectiveTotal, status, hasSequel });
    if (label) out.set(String(raw), label);
  }
  return out;
}

/** Object keyed by episode number → label object. */
export function buildEpisodeLabels({ total = 0, status = '', seasonNumber = null, hasSequel = false, titles = {} }) {
  const out = {};
  const last = Number(total) || 0;
  for (let n = 1; n <= last; n += 1) {
    const label = labelForRelease({
      unit: 'episode', number: n, title: titles?.[n]?.title || '',
      total: last, status, seasonNumber, hasSequel,
    });
    if (label) out[n] = label;
  }
  return out;
}

/** Pick the language of a label object. */
export function labelText(label, lang = 'ar') {
  if (!label) return '';
  return (lang === 'en' ? label.en : label.ar) || label.ar || label.en || '';
}
