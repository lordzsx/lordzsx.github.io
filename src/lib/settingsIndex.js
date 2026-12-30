// What the settings search can find: every setting's label key by section,
// plus extra words people type for it in either language.
const INDEX = {
  appearance: {
    'settings.section.appearance': 'theme look ثيم شكل',
    'settings.appearance.accentColor': 'theme accent hex custom ثيم الوان مخصص',
    'settings.appearance.background': 'dark amoled black dim midnight اسود داكن ليلي',
    'settings.appearance.cardSize': 'grid posters بطاقات كروت شبكة',
    'settings.appearance.radius': 'rounded sharp دائري حاد',
    'settings.appearance.showScores': 'score rating تقييم',
    'settings.appearance.showTitles': 'names اسماء',
    'settings.appearance.fontSize': 'text size zoom تكبير نص',
    'settings.appearance.motion': 'animation speed انميشن حركة سرعة',
    'settings.appearance.glass': 'blur ضبابية',
  },
  content: {
    'settings.section.content': '',
    'settings.content.startPage': 'home البداية الرئيسية',
    'settings.content.titleLang': 'english japanese اسم عنوان',
    'settings.content.franchiseScope': 'series season مواسم اجزاء',
    'settings.content.dataSaver': 'internet mobile انترنت بيانات صور',
    'settings.content.notifications': 'alerts push تنبيهات',
    'settings.content.introVideo': 'intro logo مقدمة',
  },
  language: { 'settings.language.label': 'arabic english عربي انجليزي لغه' },
  player: {
    'settings.section.player': 'video فيديو',
    'settings.player.autoPlay': 'next episode الحلقة التالية',
    'settings.player.subtitleSize': 'subtitle captions ترجمة',
    'settings.player.subtitleStyle': 'subtitle captions ترجمة',
    'settings.player.subtitleFont': 'subtitle captions tajawal cairo ترجمة',
    'settings.player.subtitleBg': 'subtitle captions ترجمة',
    'settings.player.mangaReadMode': 'reader webtoon قارئ ويبتون',
    'settings.player.chapterLang': 'manga chapter فصل مانجا',
    'settings.player.mangaReaderBg': 'reader قارئ',
  },
  shortcuts: { 'settings.section.shortcuts': 'keyboard keys mouse hotkeys كيبورد ازرار ماوس لوحة المفاتيح' },
  security: {
    'changePassword.title': 'password كلمة السر باسورد',
    'settings.security.pinLabel': 'pin lock code قفل رمز',
    'settings.security.autoLock': 'pin lock قفل',
  },
  data: {
    'settings.section.data': 'storage مساحة',
    'settings.data.importList': 'mal anilist myanimelist list نقل قائمة ماي انمي ليست انيليست',
    'settings.data.export': 'backup json نسخة احتياطية',
    'settings.data.import': 'restore backup json استعادة نسخة',
    'settings.data.clearCache': 'cache storage كاش مساحة',
  },
  account: {
    'settings.section.account': '',
    'settings.account.requestPermission': 'admin role صلاحيات مشرف',
    'settings.account.logout': 'sign out log out خروج',
  },
  about: { 'drawer.nav.install': 'app apk install android iphone تطبيق تثبيت تحميل اندرويد ايفون', 'settings.section.about': 'version build changelog help privacy contact الاصدار الجديد مساعدة خصوصية تواصل' },
  danger: {
    'settings.danger.clearAll': 'delete erase reset حذف',
    'settings.danger.deleteAccount': 'delete remove حذف ازالة',
  },
};

/** Arabic is typed with and without hamzas, taa marbuta and marks. */
export function foldText(text) {
  return String(text || '').toLowerCase()
    .replace(/[\u064B-\u0652\u0640]/g, '')
    .replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي');
}

/** Settings matching every typed word, those matching by name first. */
export function searchSettings(query, t) {
  const words = foldText(query).split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const hits = [];
  for (const [section, items] of Object.entries(INDEX)) {
    for (const [key, extra] of Object.entries(items)) {
      const label = foldText(t(key));
      const all = `${label} ${foldText(extra)}`;
      if (words.every((w) => all.includes(w))) hits.push({ section, key, byName: words.every((w) => label.includes(w)) });
    }
  }
  return hits.sort((a, b) => b.byName - a.byName);
}

export const indexedKeys = () => Object.values(INDEX).flatMap((items) => Object.keys(items));
