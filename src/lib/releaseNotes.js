// releaseNotes.js — verified, developer-maintained version + changelog.
//
// Base44 does not expose publish-version metadata to app code, so the version
// and release notes are maintained HERE as the single source of truth. Bump
// APP_VERSION and add a RELEASE_HISTORY entry ONLY for changes that were
// actually implemented and confirmed working. Never fabricate features, fixes,
// version numbers, or dates. Categories with no confirmed changes stay empty.

export const APP_VERSION = '1.0.0';
export const APP_RELEASE_DATE = '2026-10-01';

// Newest first. Each entry = one published version with only confirmed changes.
export const RELEASE_HISTORY = [
  {
    version: '1.0.0',
    date: '2026-10-01',
    status: 'published',
    features: [
      'نظام إشعارات التحديثات: نافذة منبثقة تعرض رقم الإصدار وتاريخه والتغييرات المؤكدة عند أول فتح بعد تحديث جديد، مع حفظ الإصدار المُشاهد.',
      'بحث وفرز وتحديث في صفحة المواسم مع منع تكرار الأعمال وإخفاء البطاقات الناقصة.',
      'موجز «أحدث الحلقات» يعتمد بيانات مؤكدة من الجدول الزمني للبث مع رقم حلقة محقّق وبطاقة واحدة لكل عمل وترتيب حسب وقت البث.',
    ],
    improvements: [
      'صفحة معلومات العمل تستعيد البيانات تلقائياً من مصدر احتياطي عند تعذّر المصدر الأساسي، مع زر إعادة محاولة وعرض التصنيف العمري والعناوين البديلة.',
    ],
    fixes: [],
    other: [],
  },
];

const SEEN_KEY = 'zord_seen_version';

export function getSeenVersion() {
  try { return localStorage.getItem(SEEN_KEY) || ''; } catch { return ''; }
}

export function markVersionSeen(v) {
  try { localStorage.setItem(SEEN_KEY, v); } catch {}
}

// Latest release the user hasn't acknowledged yet, or null.
export function getPendingUpdate() {
  const seen = getSeenVersion();
  const latest = RELEASE_HISTORY[0];
  if (!latest) return null;
  if (latest.version === seen) return null;
  // Only show if there's at least one confirmed change to display.
  const hasContent =
    (latest.features?.length || 0) + (latest.improvements?.length || 0) +
    (latest.fixes?.length || 0) + (latest.other?.length || 0) > 0;
  return hasContent ? latest : null;
}