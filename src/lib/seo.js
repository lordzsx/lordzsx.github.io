// Search-engine text for every public page: one source for the published HTML
// files (scripts/publish-pages.mjs), the sitemap and the running app.
// Keep this file free of imports: Node reads it during the build.
export const SITE_URL = 'https://lordzsx.github.io';

const COMMON = 'My Zord, lordzsx, ماي زورد, أنمي, مانجا, anime, manga';

/**
 * Pages anyone may open without an account, in sitemap order.
 * `path` is the public address; each one except "/" is published as <path>.html,
 * so GitHub Pages answers it with 200 instead of the 404 shell.
 */
export const SEO_PAGES = [
  {
    path: '/',
    title: 'My Zord | مكتبتك العربية للأنمي والمانجا - Anime & Manga',
    description: 'My Zord (ماي زورد) موقع عربي لمتابعة الأنمي والمانجا: مكتبتك الشخصية، جدول الحلقات، أحدث الفصول والأخبار. Track anime and manga in Arabic and English.',
    keywords: 'متابعة الأنمي, مكتبة أنمي, مانهوا, جدول الأنمي, أخبار الأنمي, anime tracker, manga library, manhwa, anime news Arabic',
    ar: 'My Zord (ماي زورد) موقع عربي لمتابعة الأنمي والمانجا والمانهوا والمانها: مكتبة شخصية تحفظ تقدّمك وتقييماتك، وجدول بث ومواسم، وأحدث الحلقات والفصول، وأخبار يومية بالعربية.',
    en: 'My Zord is an Arabic-first site for tracking anime, manga, manhwa and manhua: a personal library with your progress and ratings, airing schedule and seasons, the latest episodes and chapters, and daily news.',
    name: { ar: 'الرئيسية', en: 'Home' },
  },
  {
    path: '/news',
    title: 'My Zord | أخبار الأنمي والمانجا - Anime & Manga News',
    description: 'آخر أخبار الأنمي والمانجا والأفلام والألعاب ملخّصة بالعربية ومحدّثة طوال اليوم على My Zord. Latest anime and manga news in Arabic and English.',
    keywords: 'أخبار الأنمي, أخبار المانجا, أنمي جديد, anime news, manga news, new anime',
    ar: 'آخر أخبار الأنمي والمانجا والأفلام والألعاب، ملخّصة بالعربية مع رابط المصدر الأصلي لكل خبر.',
    en: 'The latest anime, manga, movie and game news, summarised in Arabic and English with a link to each original source.',
    name: { ar: 'الأخبار', en: 'News' },
  },
  {
    path: '/discover',
    title: 'My Zord | استكشاف الأنمي والمانجا - Discover Anime',
    description: 'استكشف آلاف أعمال الأنمي والمانجا والمانهوا والمانها مع فلاتر التصنيف والحالة والترتيب على My Zord. Discover anime and manga by genre, status and rank.',
    keywords: 'استكشاف أنمي, أفضل أنمي, تصنيفات الأنمي, discover anime, best manga, anime genres',
    ar: 'استكشف آلاف أعمال الأنمي والمانجا والمانهوا والمانها، وصفِّها حسب التصنيف والحالة والترتيب.',
    en: 'Browse thousands of anime, manga, manhwa and manhua titles, filtered by genre, status and rank.',
    name: { ar: 'استكشاف', en: 'Discover' },
  },
  {
    path: '/latest',
    title: 'My Zord | أحدث الحلقات والفصول - Latest Releases',
    description: 'تابع أحدث حلقات الأنمي وفصول المانجا والأعمال الجديدة فور صدورها على My Zord. Follow the latest anime episodes and manga chapters as they are released.',
    keywords: 'أحدث حلقات الأنمي, أحدث فصول المانجا, latest anime episodes, new manga chapters',
    ar: 'أحدث حلقات الأنمي وفصول المانجا والأعمال الجديدة في قائمة واحدة، مع ما تتابعه أنت.',
    en: 'The newest anime episodes, manga chapters and new titles in one list, alongside the ones you follow.',
    name: { ar: 'الأحدث', en: 'Latest' },
  },
  {
    path: '/schedule',
    title: 'My Zord | جدول بث الأنمي الأسبوعي - Anime Schedule',
    description: 'جدول أسبوعي لمواعيد حلقات الأنمي بتوقيت السعودية، يوماً بيوم، على My Zord. Weekly anime airing schedule, day by day, in Saudi Arabia time.',
    keywords: 'جدول الأنمي, مواعيد حلقات الأنمي, anime schedule, airing anime',
    ar: 'مواعيد حلقات الأنمي لكل يوم من أيام الأسبوع بتوقيت السعودية.',
    en: 'When each anime episode airs, for every day of the week, in Saudi Arabia time.',
    name: { ar: 'جدول البث', en: 'Schedule' },
  },
  {
    path: '/seasons',
    title: 'My Zord | مواسم الأنمي - Seasonal Anime',
    description: 'تصفّح أنمي كل موسم: الشتاء والربيع والصيف والخريف، مع اختيار السنة على My Zord. Browse seasonal anime by season and year.',
    keywords: 'أنمي الموسم, أنمي الشتاء, أنمي الربيع, seasonal anime, winter anime, spring anime',
    ar: 'قائمة أنمي كل موسم: الشتاء والربيع والصيف والخريف، مع اختيار السنة.',
    en: 'Anime listed by season (winter, spring, summer and fall) and by year.',
    name: { ar: 'المواسم', en: 'Seasons' },
  },
  {
    path: '/chrono',
    title: 'My Zord | الإصدارات بالتاريخ - Chrono Drop',
    description: 'إصدارات الأنمي والمانجا مرتّبة بالتاريخ: اليوم وأمس وهذا الأسبوع والقادم على My Zord. Anime and manga releases sorted by date, from today to upcoming.',
    keywords: 'إصدارات الأنمي, أنمي قادم, anime release dates, upcoming anime',
    ar: 'الإصدارات مرتّبة بالتاريخ: اليوم، وأمس، وهذا الأسبوع، وهذا الشهر، والقادم.',
    en: 'Releases in date order: today, yesterday, this week, this month and upcoming.',
    name: { ar: 'Chrono Drop', en: 'Chrono Drop' },
  },
  {
    path: '/anime',
    title: 'My Zord | قائمة الأنمي - Anime List',
    description: 'قائمة الأنمي على My Zord: نظّم ما تشاهده، واحفظ تقدّمك وتقييماتك وملاحظاتك في مكان واحد. Your anime list with progress, ratings and notes.',
    keywords: 'قائمة أنمي, متابعة الأنمي, anime list, anime tracker',
    ar: 'نظّم الأنمي الذي تشاهده أو تنوي مشاهدته، واحفظ الحلقة التي وصلت إليها وتقييمك وملاحظاتك.',
    en: 'Organise the anime you watch or plan to watch, with your current episode, rating and notes.',
    name: { ar: 'قائمة الأنمي', en: 'Anime' },
  },
  {
    path: '/manga',
    title: 'My Zord | المانجا والمانهوا - Manga & Manhwa',
    description: 'قائمة المانجا والمانهوا والمانها على My Zord: تابع ما تقرأه واحفظ الفصل الذي وصلت إليه. Track the manga, manhwa and manhua you read.',
    keywords: 'قائمة مانجا, مانهوا, مانها, manga list, manhwa, manhua',
    ar: 'نظّم المانجا والمانهوا والمانها التي تقرأها، واحفظ الفصل الذي وصلت إليه.',
    en: 'Organise the manga, manhwa and manhua you read and keep the chapter you reached.',
    name: { ar: 'قائمة المانجا', en: 'Manga' },
  },
  {
    path: '/movies',
    title: 'My Zord | أفلام الأنمي - Anime Movies',
    description: 'دليل أفلام الأنمي على My Zord مع البحث والفرز والفلترة حسب التصنيف. A guide to anime movies with search, sorting and genre filters.',
    keywords: 'أفلام أنمي, أفضل أفلام الأنمي, anime movies, anime films',
    ar: 'دليل أفلام الأنمي مع البحث والفرز والفلترة.',
    en: 'A guide to anime movies with search, sorting and filters.',
    name: { ar: 'الأفلام', en: 'Movies' },
  },
  {
    path: '/characters',
    title: 'My Zord | شخصيات الأنمي والمانجا - Characters',
    description: 'دليل شخصيات الأنمي والمانجا على My Zord، مع صفحة تفاصيل لكل شخصية. A directory of anime and manga characters with a page for each one.',
    keywords: 'شخصيات أنمي, شخصيات مانجا, anime characters, manga characters',
    ar: 'دليل شخصيات الأنمي والمانجا، مع صفحة تفاصيل لكل شخصية.',
    en: 'A directory of anime and manga characters, with a page for each one.',
    name: { ar: 'الشخصيات', en: 'Characters' },
  },
  {
    path: '/search',
    title: 'My Zord | البحث في الأنمي والمانجا - Search',
    description: 'ابحث في الأنمي والمانجا والشخصيات بالعربية أو الإنجليزية على My Zord. Search anime, manga and characters in Arabic or English.',
    keywords: 'بحث أنمي, بحث مانجا, anime search, manga search',
    ar: 'بحث واحد في الأنمي والمانجا والشخصيات، بالعربية أو الإنجليزية، ويتحمّل الأخطاء الإملائية.',
    en: 'One search across anime, manga and characters, in Arabic or English, that forgives typos.',
    name: { ar: 'البحث', en: 'Search' },
  },
  {
    path: '/translate',
    title: 'My Zord | فريق الترجمة الذكية - AI Translation',
    description: 'أداة ترجمة بالذكاء الاصطناعي على My Zord للنصوص والصور وملفات الترجمة، مع مراجعة ومسرد مصطلحات. AI translation for text, images and subtitle files.',
    keywords: 'ترجمة بالذكاء الاصطناعي, ترجمة ملفات, AI translation, subtitle translation, Arabic translation',
    ar: 'ترجمة نص أو صورة أو ملف ترجمة بالذكاء الاصطناعي على مراحل: ترجمة ثم مراجعة ثم إعادة صياغة، مع مسرد للمصطلحات.',
    en: 'AI translation of text, images or subtitle files in stages (translate, review, rewrite) with a glossary.',
    name: { ar: 'فريق الترجمة', en: 'Translation team' },
  },
  {
    path: '/about',
    title: 'My Zord | عن الموقع والمساعدة - About & Help',
    description: 'تعرّف على My Zord: الأسئلة الشائعة، شروط الاستخدام، سياسة الخصوصية، المصادر والحقوق، والتواصل. About My Zord: help, terms, privacy, sources and contact.',
    keywords: 'عن My Zord, سياسة الخصوصية, شروط الاستخدام, about My Zord, privacy policy, help',
    ar: 'نظرة عامة على My Zord، والأسئلة الشائعة، والشروط، والخصوصية، والمصادر والحقوق، والتواصل.',
    en: 'About My Zord, with help, terms, privacy, sources and contact details.',
    name: { ar: 'عن الموقع', en: 'About' },
  },
].map((page) => ({ ...page, keywords: `${COMMON}, ${page.keywords}`, url: `${SITE_URL}${page.path}` }));

/** The public page at a path, or null for private pages and single works. */
export function seoFor(pathname) {
  const clean = String(pathname || '/').replace(/(.)\/+$/, '$1');
  return SEO_PAGES.find((page) => page.path === clean) || null;
}

/** Keeps the tab title and page tags in step with in-app navigation. */
export function applySeo(pathname) {
  const page = seoFor(pathname);
  document.title = page ? page.title : 'My Zord';
  const url = page ? page.url : `${SITE_URL}${pathname}`;
  const set = (selector, name, value) => document.head.querySelector(selector)?.setAttribute(name, value);
  set('link[rel="canonical"]', 'href', url);
  set('meta[property="og:url"]', 'content', url);
  set('meta[property="og:title"]', 'content', document.title);
  if (!page) return;
  set('meta[name="description"]', 'content', page.description);
  set('meta[name="keywords"]', 'content', page.keywords);
  set('meta[property="og:description"]', 'content', page.description);
}
