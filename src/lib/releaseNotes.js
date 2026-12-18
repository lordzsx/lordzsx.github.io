// releaseNotes.js — verified, developer-maintained version + changelog.
//
// Base44 does not expose publish-version metadata to app code, so the version
// and release notes are maintained HERE as the single source of truth. Bump
// APP_VERSION here and add a RELEASE_HISTORY entry (releaseHistory.js) ONLY for changes that were
// actually implemented and confirmed working. Never fabricate features, fixes,
// version numbers, or dates. Categories with no confirmed changes stay empty.

export const APP_VERSION = '2.10.17';
export const APP_RELEASE_DATE = '2026-12-18';
export const SPLASH_NOTE = 'إصلاح زر الحالة في صفحة تفاصيل العمل — كان لا يتغيّر إلا بإعادة تحميل الصفحة، الآن يتحدّث فوراً عند اختيار حالة جديدة';

// The changelog itself lives in releaseHistory.js so it is downloaded only by
// the update popup and the Settings page, not with every app start.
