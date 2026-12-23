/**
 * subtitlePack — the release-level subtitle contract used by the player.
 *
 * The product rule is: an episode may be published only when the same video
 * can be watched as RAW, with Arabic subtitles, and with English subtitles.
 * Soft tracks are preferred because they can be toggled and synced. When a
 * source ships only one of the two languages, the missing one is generated as
 * an AI track from the other (never from guessing timings).
 *
 * Hardcoded subtitles are recognised but cannot be toggled or translated; the
 * player chooses a hardcoded stream only when it matches the requested
 * language and no soft track exists.
 */

export const RELEASE_LANGUAGES = Object.freeze(['raw', 'ar', 'en']);
export const SOFT_LANGUAGES = Object.freeze(['ar', 'en', 'ja']);
export const AI_LABEL = Object.freeze({ ar: 'AR', en: 'EN' });

const packCache = new Map();
const PACK_CACHE_LIMIT = 24;

const LANG_ALIASES = new Map([
  ['ar', 'ar'], ['ara', 'ar'], ['arabic', 'ar'], ['العربية', 'ar'], ['عربي', 'ar'],
  ['en', 'en'], ['eng', 'en'], ['english', 'en'], ['الإنجليزية', 'en'], ['انجليزي', 'en'],
  ['ja', 'ja'], ['jpn', 'ja'], ['japanese', 'ja'], ['اليابانية', 'ja'], ['ياباني', 'ja'],
  ['raw', 'raw'], ['none', 'raw'], ['und', 'raw'], ['original', 'raw'],
]);

export function normalizeSubtitleLang(value = '') {
  const raw = String(value || '').trim().toLowerCase();
  if (!raw) return '';
  return LANG_ALIASES.get(raw) || raw.match(/^(ar|en|ja)/)?.[1] || '';
}

export function normalizeTrack(track = {}) {
  const lang = normalizeSubtitleLang(track.lang || track.srclang || track.language || track.label);
  return {
    ...track,
    lang,
    label: String(track.label || track.name || lang.toUpperCase()),
    cues: Array.isArray(track.cues) ? track.cues : [],
    ai: track.ai === true,
  };
}

/** Deduplicate by language while keeping the richest track. */
export function uniqueTracks(tracks = []) {
  const out = new Map();
  for (const raw of tracks || []) {
    const track = normalizeTrack(raw);
    if (!SOFT_LANGUAGES.includes(track.lang) || !track.cues.length) continue;
    const previous = out.get(track.lang);
    if (!previous || previous.cues.length < track.cues.length) out.set(track.lang, track);
  }
  return [...out.values()];
}

/**
 * Infer a burned-in subtitle language from stream/server metadata. This is
 * deliberately conservative: an unknown value is better than labelling a
 * clean video as hardsubbed.
 */
export function detectHardcodedSubtitle(media = {}) {
  if (Array.isArray(media.subtitleTracks) && media.subtitleTracks.length) {
    return { lang: '', inferred: false, evidence: 'soft tracks present' };
  }
  const declared = normalizeSubtitleLang(
    media.hardSubtitle || media.hardSubtitleLang || media.subtitleModeLanguage || '',
  );
  if (declared === 'ar' || declared === 'en') {
    return { lang: declared, inferred: false, evidence: media.hardSubtitle || 'declared' };
  }
  if (media.subtitleMode === 'hard' || media.hardcoded === true) {
    const lang = normalizeSubtitleLang(media.language || media.serverLanguage || '');
    return { lang: lang === 'en' ? 'en' : 'ar', inferred: true, evidence: 'subtitleMode=hard' };
  }
  for (const server of media.servers || []) {
    const language = String(server?.language || '').toLowerCase();
    const label = String(`${server?.label || ''} ${server?.providerText || ''}`).toLowerCase();
    if (language === 'raw' || /raw|بدون ترجمة/.test(label)) continue;
    if (/eng|english|إنجليزي/.test(label)) return { lang: 'en', inferred: true, evidence: label.slice(0, 40) };
    if (/arab|عربي|مترجم/.test(label)) return { lang: 'ar', inferred: true, evidence: label.slice(0, 40) };
    if (language === 'sub' && /anime|sub/i.test(server?.providerText || '')) {
      return { lang: 'ar', inferred: true, evidence: 'Arabic-sub source server' };
    }
  }
  return { lang: '', inferred: false, evidence: '' };
}

/** Count how many release languages the current stream can offer. */
export function packAvailability({ tracks = [], hardcoded = null, videoReady = true } = {}) {
  const byLang = new Map();
  for (const track of uniqueTracks(tracks)) byLang.set(track.lang, track);
  return {
    raw: Boolean(videoReady),
    ar: byLang.has('ar') || hardcoded?.lang === 'ar',
    en: byLang.has('en') || hardcoded?.lang === 'en',
    ja: byLang.has('ja'),
  };
}

export function packComplete(availability) {
  return RELEASE_LANGUAGES.every((lang) => availability?.[lang] === true);
}

/** Re-time generated cues from a source track without changing its timing. */
export function translateCues(cues, translations) {
  const map = translations instanceof Map ? translations : new Map(Object.entries(translations || {}));
  return (cues || []).map((cue) => {
    const text = map.get(cue.text);
    return text ? { ...cue, text } : { ...cue };
  });
}

/**
 * Build the complete RAW + AR + EN pack.
 * `translate(texts, target, source)` must return a Map of original → translated.
 */
export async function buildSubtitlePack(tracks = [], options = {}) {
  const {
    media = {},
    translate = null,
    onProgress = null,
    cacheKey = '',
  } = options;
  if (cacheKey && packCache.has(cacheKey)) return packCache.get(cacheKey);
  const base = uniqueTracks(tracks);
  const byLang = new Map(base.map((track) => [track.lang, track]));
  const hardcoded = detectHardcodedSubtitle(media);
  const generated = [];
  let failed = false;

  if (translate) {
    const originalSource = byLang.get('ja') || byLang.get('ar') || byLang.get('en') || null;
    for (const target of ['ar', 'en']) {
      if (byLang.has(target)) continue;
      const source = originalSource;
      if (!source) break;
      const sourceLang = source.lang;
      try {
        const original = [...new Set(source.cues.map((cue) => cue.text).filter(Boolean))];
        const translations = await translate(original, target, sourceLang, onProgress);
        let changed = 0;
        for (const [text, translated] of translations || []) {
          if (String(translated || '').trim() !== text) changed += 1;
        }
        const coverage = original.length ? changed / original.length : 0;
        if (translations?.size && coverage >= 0.5) {
          byLang.set(target, {
            ...source,
            lang: target,
            label: `${AI_LABEL[target]} · AI`,
            ai: true,
            sourceLang,
            aiCoverage: coverage,
            cues: translateCues(source.cues, translations),
          });
          generated.push(target);
        } else {
          failed = true;
        }
      } catch {
        failed = true;
      }
    }
  }

  const resultTracks = [...byLang.values()];
  const availability = packAvailability({ tracks: resultTracks, hardcoded, videoReady: media.kind !== 'none' });
  const pack = {
    tracks: resultTracks,
    byLang,
    availability,
    complete: packComplete(availability),
    hardcoded,
    generated,
    failed,
    source: media.source || '',
  };
  if (cacheKey && pack.complete) {
    packCache.set(cacheKey, pack);
    if (packCache.size > PACK_CACHE_LIMIT) packCache.delete(packCache.keys().next().value);
  }
  return pack;
}

/** A small, non-player-facing status object for settings/diagnostics. */
export function packStatusText(pack, lang = 'ar') {
  const availability = pack?.availability || {};
  const mark = (ok) => (ok ? '✓' : '—');
  return `${'RAW'} ${mark(availability.raw)} · AR ${mark(availability.ar)} · EN ${mark(availability.en)}`;
}
