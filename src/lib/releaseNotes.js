// releaseNotes.js — verified, developer-maintained version + changelog.
//
// Base44 does not expose publish-version metadata to app code, so the version
// and release notes are maintained HERE as the single source of truth. Bump
// APP_VERSION and add a RELEASE_HISTORY entry ONLY for changes that were
// actually implemented and confirmed working. Never fabricate features, fixes,
// version numbers, or dates. Categories with no confirmed changes stay empty.

export const APP_VERSION = '2.0.0';
export const APP_RELEASE_DATE = '2026-12-05';

// Newest first. Each entry = one published version with only confirmed changes.
export const RELEASE_HISTORY = [
  {
    version: '2.0.0',
    date: '2026-12-05',
    status: 'published',
    features: [
      'My Zord أصبح يعمل على خوادمه الخاصة بالكامل بعد الانتقال من Base44.',
      'واجهة Nova الجديدة: شاشة موافقة، واختيار ما يراه من مكتبتك، وإخفاء الحرق، وصفحة تحليل لذوقك.',
      'شعار جديد وفيديو افتتاحي متحرك مع صوت يظهر عند كل تشغيل بملء الشاشة (يمكن إيقافه من الإعدادات).',
      'تحديث إلزامي تلقائي: عند صدور نسخة جديدة تظهر شاشة توضح الخطوات والوقت المتوقع ثم يُعاد التشغيل تلقائياً.',
      'قسم «أين تشاهده / تقرأه رسمياً» وزر مشاركة رابط العمل في صفحة كل عمل.',
      'فلتر النوع في الاستكشاف: مانجا / مانهوا / مانها / رواية / ون شوت.',
      'تغيير كلمة المرور من الإعدادات، وخلفية أسود أو رمادي.',
      'ترتيب صفحة المواسم حسب الشعبية أو التقييم أو الأعضاء أو الاسم.',
    ],
    improvements: [
      'صفحة بيانات العمل تفتح أسرع وتنتقل للمصدر الاحتياطي خلال ثانيتين ونصف بدل 12 ثانية.',
      'تمييز المانجا والمانهوا والمانها بالاسم واللون في صفحة العمل والبطاقات.',
      'صفحة المواسم: التنقل السريع بين المواسم يلغي الطلبات القديمة ويعرض الموسم الجديد فوراً.',
      'التمرير اللانهائي يحمّل مبكراً، مع زر إعادة المحاولة عند فشل التحميل.',
      'تحميل مسبق ذكي: بيانات العمل تبدأ بالتحميل لحظة لمس البطاقة، وصفحات التطبيق تُجهَّز في الخلفية.',
      'إشعارات الهاتف بنص واضح بدون رموز تعبيرية مع شعار التطبيق.',
      'صفحتا الأنمي والمانجا في المكتبة بشبكة واحدة مرتبة، وتجميع المواسم في مجلد واحد بشكل أدق.',
      'صفحات الدخول والتسجيل واستعادة كلمة المرور أصبحت بالعربية.',
    ],
    fixes: [
      'أزرار الشريط العلوي (البحث، الإشعارات، Nova، القائمة) تستجيب للمس من أي جزء منها.',
      'الشخصيات والأعمال المرتبطة والمقترحات تظهر حتى عند تعطل المصدر الأساسي، وصفحة الشخصية تعمل.',
      'زر المفضلة يحفظ حالته ولا يحذف العمل عند إعادة فتحه.',
      'فلاتر التصنيف والسنة تعمل، وأسماء التصنيفات مصححة.',
      'قائمة الإجراءات السريعة بالضغط المطوّل لم تعد تختفي عند رفع الإصبع.',
      'تبديل الحسابات وقفل الرمز السري والإعدادات تعمل فوراً.',
      'تعطل صفحة بيانات العمل عند استخدام المصدر الاحتياطي.',
      'إيقاف نافذة Google التي كانت تظهر عند الضغط المطوّل.',
    ],
    other: [
      'تحسينات أمان: حماية الروابط من التوجيه الخارجي، وحماية خادم الإشعارات، وحدود للصور المرفوعة.',
      'إزالة مصادر البث غير المرخّصة من مشغّل الحلقات.',
    ],
  },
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