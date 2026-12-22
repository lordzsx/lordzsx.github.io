// releaseNotes.js — verified, developer-maintained version + changelog.
//
// Base44 does not expose publish-version metadata to app code, so the version
// and release notes are maintained HERE as the single source of truth. Bump
// APP_VERSION here and add a RELEASE_HISTORY entry (releaseHistory.js) ONLY for changes that were
// actually implemented and confirmed working. Never fabricate features, fixes,
// version numbers, or dates. Categories with no confirmed changes stay empty.

export const APP_VERSION = '2.17.0';
export const APP_RELEASE_DATE = '2026-12-19';
// Bilingual from this release on: { ar, en }. Pick with splashNote(lang) below
// rather than reading this directly, so every surface follows account language.
export const SPLASH_NOTE = {
  ar: 'تسميات مخصصة للفصول والحلقات، عودة تلقائية لموضع الصفحة بعد التحديث، وتحسينات في الأحدث وأسماء الأعمال الآسيوية',
  en: 'Custom chapter/episode labels, automatic scroll/page restoration after refresh, and better Latest and Asian-title handling',
};

/** SPLASH_NOTE in the given app language, with an Arabic fallback. */
export function splashNote(lang) {
  if (typeof SPLASH_NOTE === 'string') return SPLASH_NOTE; // legacy shape safety
  return SPLASH_NOTE[lang] || SPLASH_NOTE.ar || SPLASH_NOTE.en || '';
}

// The changelog itself lives in releaseHistory.js so it is downloaded only by
// the update popup and the Settings page, not with every app start.
