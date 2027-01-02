// How My Zord describes itself, everywhere: the About page, Settings, the
// search tags (seo.js), the foot of the home page. index.source.html,
// manifest.json and llms.txt repeat the tagline; brand.test.js checks them.
// Keep it short and plain. Keep this file free of imports: Node reads it.
//
// Every release with a new feature (3.11 -> 3.12) must review this file: update
// the intro and features if the release changes them, then set ABOUT_REVIEWED.
// The About page adds the version, date and latest updates by itself.
export const ABOUT_REVIEWED = '3.26';

export const BRAND = {
  ar: {
    tagline: 'الأنمي والمانجا في مكان واحد',
    intro: 'يحفظ My Zord ما تشاهده وما تقرؤه، ويذكّرك أين توقفت، وينبّهك عند صدور حلقة أو فصل جديد.',
    features: [
      ['library', 'المكتبة', 'حالة كل عمل وتقدّمك فيه وتقييمك وملاحظاتك.'],
      ['schedule', 'المواعيد والتنبيهات', 'مواعيد الحلقات بتوقيت السعودية، وتنبيه بجديد ما تتابعه.'],
      ['discover', 'الاستكشاف', 'بحث بالعربية والإنجليزية، واقتراحات تناسب ذوقك.'],
      ['news', 'الأخبار', 'أخبار يومية ملخّصة بالعربية، مع رابط المصدر.'],
      ['chat', 'المحادثات', 'رسائل ومكالمات مع أصدقائك، ومشاهدة جماعية.'],
      ['nova', 'المساعد Nova', 'اسأله عن أي أنمي أو مانجا، ويجيبك دون حرق.'],
    ],
  },
  en: {
    tagline: 'Anime and manga in one place',
    intro: 'My Zord keeps what you watch and read, remembers where you stopped, and lets you know when a new episode or chapter is out.',
    features: [
      ['library', 'Library', 'The status, progress, rating and notes for every title.'],
      ['schedule', 'Schedule and alerts', 'Episode times in Saudi Arabia time, and alerts for what you follow.'],
      ['discover', 'Discover', 'Search in Arabic or English, and suggestions that fit your taste.'],
      ['news', 'News', 'Short daily news, each with a link to its source.'],
      ['chat', 'Chats', 'Messages and calls with friends, and watching together.'],
      ['nova', 'Nova assistant', 'Ask about any anime or manga and get a spoiler-free answer.'],
    ],
  },
};
