// App language (Arabic / English) — same pattern as appearance.js: stored on
// this device, applied instantly to <html dir/lang>, with a custom event so
// every open page re-renders without a reload.
//
// This is phase 1 of the bilingual system: the engine (getLang/setLang/useLang/t)
// plus the direction flip (dir="rtl" for Arabic, dir="ltr" for English) are
// fully wired app-wide. Only a first slice of screens (bottom navigation,
// the Settings page) is translated through t() so far — the rest of the app
// still shows Arabic text regardless of the chosen language, and gets moved
// over to t() incrementally. A string requested through t() that has no
// translation yet falls back to Arabic, so nothing ever renders blank.
import { useEffect, useState } from 'react';

const KEY = 'zord_lang';
const EVENT = 'zord_lang_changed';

export const LANGS = [
  { id: 'ar', label: 'العربية', nativeLabel: 'العربية' },
  { id: 'en', label: 'English', nativeLabel: 'English' },
];

const DEFAULT_LANG = 'ar';

export function getLang() {
  try {
    const v = localStorage.getItem(KEY);
    if (v === 'ar' || v === 'en') return v;
  } catch { /* ignore */ }
  return DEFAULT_LANG;
}

// Pre-existing name kept for the modules that already read the app language
// this way (chapter/subtitle/caption language defaults, synopsis-translation
// gating) — same thing as getLang(), just the original export name.
export const appLang = getLang;

export function dirFor(lang) {
  return lang === 'en' ? 'ltr' : 'rtl';
}

export function applyLang(lang = getLang()) {
  const root = document.documentElement;
  root.dir = dirFor(lang);
  root.lang = lang === 'en' ? 'en' : 'ar';
}

export function setLang(lang) {
  if (lang !== 'ar' && lang !== 'en') return getLang();
  try { localStorage.setItem(KEY, lang); } catch { /* storage full/unavailable */ }
  applyLang(lang);
  window.dispatchEvent(new Event(EVENT));
  return lang;
}

/** React hook: { lang, dir, setLang, t }. Re-renders when the language changes. */
export function useLang() {
  const [lang, setLangState] = useState(getLang);
  useEffect(() => {
    const on = () => setLangState(getLang());
    window.addEventListener(EVENT, on);
    window.addEventListener('storage', on);
    return () => { window.removeEventListener(EVENT, on); window.removeEventListener('storage', on); };
  }, []);
  // t(key, params?) -- params is an optional {name: value} map substituted
  // into `{name}` placeholders in the string (e.g. t('x.episodes', { n: 12 })
  // for a string stored as '{n} حلقة' / '{n} episodes'). No params → plain lookup.
  const t = (key, params) => {
    const dict = STRINGS[lang] || STRINGS.ar;
    const raw = Object.prototype.hasOwnProperty.call(dict, key) ? dict[key]
      : (Object.prototype.hasOwnProperty.call(STRINGS.ar, key) ? STRINGS.ar[key] : key);
    if (!params) return raw;
    return raw.replace(/\{(\w+)\}/g, (_, k) => (Object.prototype.hasOwnProperty.call(params, k) ? params[k] : `{${k}}`));
  };
  return { lang, dir: dirFor(lang), setLang, t };
}

// Flat key → string dictionary, one entry per translated UI string. Grouped
// by screen/area as the rollout grows. A key missing from `en` silently
// falls back to the Arabic text (see useLang's t() above), so adding a key
// here only to `ar` is safe and never breaks the English build.
export const STRINGS = {
  ar: {
    // Bottom navigation
    'nav.home': 'الرئيسية',
    'nav.news': 'الأخبار',
    'nav.seasons': 'المواسم',
    'nav.schedule': 'الجدول',
    'nav.discover': 'استكشف',
    'nav.library': 'المكتبة',
    'nav.latest': 'الأحدث',

    // Settings — page chrome
    'settings.title': 'الإعدادات',
    'settings.subtitle': 'كل تغيير يُطبَّق فوراً ويُحفظ على هذا الجهاز',
    'settings.section.language': 'اللغة',
    'settings.language.label': 'لغة التطبيق',
    'settings.language.sub': 'تُطبَّق فوراً على كل الشاشات',
    'settings.section.appearance': 'المظهر',
    'settings.section.content': 'التصفح والمحتوى',
    'settings.section.player': 'المشغل والقارئ',
    'settings.section.data': 'البيانات والنسخ الاحتياطي',
    'settings.section.security': 'الأمان والخصوصية',
    'settings.section.account': 'الحساب',
    'settings.section.about': 'حول التطبيق',

    // Home page
    'anime.type.tv': 'مسلسل',
    'anime.type.movie': 'فلم',
    'anime.type.ova': 'أوفا',
    'anime.type.ona': 'أونا',
    'anime.type.special': 'خاصة',
    'anime.type.tvshort': 'مسلسل قصير',
    'status.airingNow': 'مستمر حالياً',
    'status.finished': 'مكتمل',
    'season.winter': 'شتاء',
    'season.spring': 'ربيع',
    'season.summer': 'صيف',
    'season.fall': 'خريف',
    'home.episodesCount': '{n} حلقة',
    'home.chaptersCount': '{n} فصل',
    'home.nextEpisode': 'الحلقة {n}',
    'home.featured': 'مميّز',
    'home.continue': 'متابعة',
    'home.startWatching': 'ابدأ المشاهدة',
    'home.details': 'التفاصيل',
    'home.slide': 'الشريحة {n}',
    'home.section.trendingNow': 'الرائج الآن',
    'home.section.newReleases': 'إصدارات جديدة',
    'home.section.airingNow': 'يُعرض الآن',
    'home.section.trendingManga': 'مانجا رائجة',
    'home.section.recommended': 'مُقترح لك',
    'home.section.gems': 'جواهر خفية',
    'home.section.upcoming': 'قريباً',
    'discover.sectionEmpty': 'لا توجد أعمال في هذا القسم',

    // Shared list states (loading/empty/error) used across the app
    'list.loadFailed': 'تعذّر تحميل البيانات',
    'list.retry': 'إعادة المحاولة',
    'list.viewAll': 'عرض الكل ←',
    'list.next': 'التالي',
    'list.previous': 'السابق',
    'homerow.empty': 'لا توجد أعمال هنا الآن',
    'library.inLibrary': 'في مكتبتك',
    'library.inLibraryWithStatus': 'في مكتبتك: {status}',
    'continue.remove': 'إزالة',
    'continue.chapterNumber': 'الفصل {n}',
    'continue.watchingAnime': 'تابع مشاهدة الأنمي',
    'continue.readingManga': 'تابع قراءة المانجا',
    'poster.new': 'جديد',
    'poster.ongoing': 'مستمر',

    // Library page
    'library.tab.anime': 'الأنمي',
    'library.tab.manga': 'المانجا',
    'library.search.placeholder': 'بحث بأي اسم رسمي...',
    'library.sort.type': 'حسب النوع',
    'library.sort.recent': 'الأحدث إضافة',
    'library.sort.oldest': 'الأقدم إضافة',
    'library.sort.rating': 'التقييم',
    'library.sort.popularity': 'الشعبية',
    'library.resultCount': '{n} عنوان',
    'library.searching': 'يبحث...',
    'library.noResults': 'لا نتائج مطابقة',
    'library.emptyHere': 'مكتبتك فارغة هنا',
    'library.tryAnotherName': 'جرب اسماً أو مرادفاً آخر',
    'library.emptyHint': 'أضف أعمالاً من صفحة الاستكشاف لتظهر هنا',
    'library.exploreWorks': 'استكشف الأعمال',
    'library.showMore': 'عرض المزيد ({n})',

    // Shared filter sheet (Library, Discover, Anime, Manga, Favorites...)
    'filter.season.winter': 'شتاء',
    'filter.season.spring': 'ربيع',
    'filter.season.summer': 'صيف',
    'filter.season.fall': 'خريف',
    'filter.rating.g': 'للجميع',
    'filter.sort.added_desc': 'الأحدث',
    'filter.sort.added_asc': 'الأقدم',
    'filter.sort.rating': 'التقييم',
    'filter.sort.popularity': 'الشعبية',
    'filter.trigger': 'فلتر',
    'filter.aria': 'الفلتر',
    'filter.remove': 'إزالة',
    'filter.clearAll': 'مسح الكل',
    'filter.sortLabel': 'ترتيب: {label}',
    'filter.yearLabel': 'سنة: {year}',
    'filter.withoutGenre': 'بدون {genre}',
    'filter.reset': 'إعادة تعيين',
    'filter.showResults': 'عرض ({n})',
    'filter.apply': 'تطبيق',
    'filter.readyPresets': 'اقتراحات جاهزة',
    'filter.group.sort': 'الترتيب حسب',
    'filter.group.type': 'النوع',
    'filter.group.status': 'الحالة',
    'filter.group.year': 'السنة',
    'filter.group.season': 'الموسم',
    'filter.group.age': 'العمر',
    'filter.group.minScore': 'التقييم الأدنى',
    'filter.group.genres': 'التصنيفات والوسوم ({n})',
    'filter.allYears': 'كل السنوات',
    'filter.genreSearch': 'ابحث عن تصنيف أو وسم…',
    'filter.genreAll': 'الكل',
    'filter.excludeHint': 'اضغط للإظهار فقط • ✕ للإخفاء',
    'filter.hide': 'إخفاء',
    'filter.noResults': 'لا نتائج',
    'genreGroup.genre': 'التصنيفات',
    'genreGroup.theme': 'المواضيع',
    'genreGroup.demo': 'الفئة المستهدفة',

    // Discover page
    'discover.type.anime': 'أنمي',
    'discover.type.manga': 'مانجا',
    'discover.title': 'استكشف',
    'discover.subtitle': 'ابحث وصفِّ آلاف {kind}',
    'discover.subtitle.anime': 'الأنميات',
    'discover.subtitle.manga': 'المانجا والمانهوا والمانها',
    'discover.search.anime': 'ابحث عن أنمي بالاسم…',
    'discover.search.manga': 'ابحث عن مانجا أو مانهوا…',
    'discover.clearSearch': 'مسح البحث',
    'discover.smartSearch': 'بحث ذكي:',
    'discover.status.airing': 'مستمرة',
    'discover.status.complete.anime': 'مكتمل',
    'discover.status.complete.manga': 'مكتملة',
    'discover.status.upcoming': 'قريباً',
    'discover.status.publishing': 'مستمرة',
    'discover.status.hiatus': 'متوقفة',
    'discover.sort.newest': 'الأحدث إضافة',
    'discover.sort.oldest': 'الأقدم إضافة',
    'discover.sort.rating': 'التقييم',
    'discover.sort.popularity': 'الشعبية',
    'discover.sortLabel.popularity': 'الأشهر',
    'discover.sortLabel.rating': 'الأعلى تقييماً',
    'discover.sortLabel.added_desc': 'الأحدث',
    'discover.sortLabel.added_asc': 'الأقدم',
    'discover.sortLabel.az': 'أ-ي',
    'discover.sortLabel.za': 'ي-أ',
    'discover.loadFailed': 'تعذّر الاتصال بالمصدر (قد يكون مشغولاً). حاول مرة أخرى.',
    'discover.noResults': 'لا توجد نتائج',
    'discover.tryAnother': 'جرّب كلمة أخرى أو خفّف الفلاتر',
    'discover.resetSearch': 'إعادة تعيين البحث',
    'discover.resultsFor': 'نتائج «{q}»',
    'discover.allAnime': 'كل الأنمي',
    'discover.allManga': 'كل المانجا',
    'discover.shownOf': '{shown}{total} عمل معروض',
    'discover.ofTotal': ' من {total}',
    'discover.retry': 'إعادة المحاولة',
    'discover.endOfResults': 'وصلت إلى نهاية النتائج',
    'discover.backToTop': 'العودة للأعلى',
    'discover.preset.topRatedAnime': 'الأعلى تقييماً على الإطلاق',
    'discover.preset.airingNow': 'يُعرض الآن',
    'discover.preset.upcomingSoon': 'قادم قريباً',
    'discover.preset.bingeComplete': 'مكتمل للمشاهدة دفعة واحدة',
    'discover.preset.movies': 'أفلام',
    'discover.preset.seasonYear': 'موسم {year}',
    'discover.preset.isekai': 'إيسيكاي',
    'discover.preset.romcom': 'رومانسي كوميدي',
    'discover.preset.topRatedManga': 'الأعلى تقييماً',
    'discover.preset.popularManhwa': 'مانهوا شائعة',
    'discover.preset.popularManhua': 'مانها شائعة',
    'discover.preset.ongoingManga': 'مانجا مستمرة',
    'discover.preset.lightNovels': 'روايات خفيفة',
    'discover.preset.actionFantasy': 'أكشن وفانتازيا',

    // Schedule page
    'schedule.day.sunday': 'الأحد',
    'schedule.day.monday': 'الإثنين',
    'schedule.day.tuesday': 'الثلاثاء',
    'schedule.day.wednesday': 'الأربعاء',
    'schedule.day.thursday': 'الخميس',
    'schedule.day.friday': 'الجمعة',
    'schedule.day.saturday': 'السبت',
    'schedule.day.short.sunday': 'أحد',
    'schedule.day.short.monday': 'إثنين',
    'schedule.day.short.tuesday': 'ثلاثاء',
    'schedule.day.short.wednesday': 'أربعاء',
    'schedule.day.short.thursday': 'خميس',
    'schedule.day.short.friday': 'جمعة',
    'schedule.day.short.saturday': 'سبت',
    'schedule.title': 'جدول البث',
    'schedule.animeCount': '{n} أنمي',
    'schedule.today': 'اليوم',
    'schedule.noAiringToday': 'لا يوجد بث هذا اليوم',
    'schedule.episodeNumber': 'الحلقة {n}',
    'schedule.episodesCount': '{n} حلقة',
    'schedule.mecca': 'مكة',
    'schedule.am': 'ص',
    'schedule.pm': 'م',

    // Latest releases page
    'latest.tab.episodes': 'الحلقات والفصول',
    'latest.tab.new': 'أعمال جديدة',
    'latest.tab.following': 'ما أتابعه',
    'latest.desc.episodes.anime': 'أحدث الحلقات الصادرة — بطاقة واحدة لكل عمل، وأحدث حلقة تُصعَد للأولى',
    'latest.desc.episodes.manga': 'أحدث الفصول الصادرة — بطاقة واحدة لكل عمل، وأحدث فصل يُصعَد للأولى',
    'latest.desc.new.anime': 'كل الأعمال الجديدة والقادمة — الأعمال التي لم تُعرض بعد تظهر بشارة «قريباً»',
    'latest.desc.new.manga': 'كل الأعمال الجديدة والقادمة — المانجا التي لم تبدأ بعد تظهر بشارة «قريباً»',
    'latest.desc.following.anime': 'الأعمال التي تشاهدها الآن من مكتبتك فقط',
    'latest.desc.following.manga': 'الأعمال التي تقرأها الآن من مكتبتك فقط',
    'latest.auto': 'تلقائي',

    // News page (category chips and feed text stay in Arabic -- see code
    // comment: they're the feed's own language/matching keys, not UI chrome)
    'news.timeAgo.now': 'الآن',
    'news.timeAgo.minutes': 'قبل {n} دقيقة',
    'news.timeAgo.hour': 'قبل ساعة',
    'news.timeAgo.twoHours': 'قبل ساعتين',
    'news.timeAgo.hours': 'قبل {n} ساعات',
    'news.timeAgo.yesterday': 'أمس',
    'news.timeAgo.twoDays': 'قبل يومين',
    'news.timeAgo.days': 'قبل {n} أيام',
    'news.loadFailed': 'تعذّر تحميل الأخبار. تحقق من الاتصال ثم حاول مجدداً.',
    'news.retry': 'إعادة المحاولة',
    'news.noSearchResults': 'لا توجد أخبار تطابق بحثك',
    'news.noCategoryResults': 'لا توجد أخبار في هذا التصنيف حالياً',
  },
  en: {
    'nav.home': 'Home',
    'nav.news': 'News',
    'nav.seasons': 'Seasons',
    'nav.schedule': 'Schedule',
    'nav.discover': 'Discover',
    'nav.library': 'Library',
    'nav.latest': 'Latest',

    'settings.title': 'Settings',
    'settings.subtitle': 'Every change applies instantly and is saved on this device',
    'settings.section.language': 'Language',
    'settings.language.label': 'App language',
    'settings.language.sub': 'Applies instantly across every screen',
    'settings.section.appearance': 'Appearance',
    'settings.section.content': 'Browsing & content',
    'settings.section.player': 'Player & reader',
    'settings.section.data': 'Data & backup',
    'settings.section.security': 'Security & privacy',
    'settings.section.account': 'Account',
    'settings.section.about': 'About',

    'anime.type.tv': 'TV',
    'anime.type.movie': 'Movie',
    'anime.type.ova': 'OVA',
    'anime.type.ona': 'ONA',
    'anime.type.special': 'Special',
    'anime.type.tvshort': 'TV Short',
    'status.airingNow': 'Airing now',
    'status.finished': 'Finished',
    'season.winter': 'Winter',
    'season.spring': 'Spring',
    'season.summer': 'Summer',
    'season.fall': 'Fall',
    'home.episodesCount': '{n} episodes',
    'home.chaptersCount': '{n} chapters',
    'home.nextEpisode': 'Episode {n}',
    'home.featured': 'Featured',
    'home.continue': 'Continue',
    'home.startWatching': 'Start watching',
    'home.details': 'Details',
    'home.slide': 'Slide {n}',
    'home.section.trendingNow': 'Trending now',
    'home.section.newReleases': 'New releases',
    'home.section.airingNow': 'Airing now',
    'home.section.trendingManga': 'Trending manga',
    'home.section.recommended': 'Recommended for you',
    'home.section.gems': 'Hidden gems',
    'home.section.upcoming': 'Coming soon',
    'discover.sectionEmpty': 'No works in this section',

    'list.loadFailed': 'Couldn\u2019t load the data',
    'list.retry': 'Retry',
    'list.viewAll': 'View all \u2192',
    'list.next': 'Next',
    'list.previous': 'Previous',
    'homerow.empty': 'No works here yet',
    'library.inLibrary': 'In your library',
    'library.inLibraryWithStatus': 'In your library: {status}',
    'continue.remove': 'Remove',
    'continue.chapterNumber': 'Chapter {n}',
    'continue.watchingAnime': 'Continue watching anime',
    'continue.readingManga': 'Continue reading manga',
    'poster.new': 'New',
    'poster.ongoing': 'Ongoing',

    'library.tab.anime': 'Anime',
    'library.tab.manga': 'Manga',
    'library.search.placeholder': 'Search by any official name...',
    'library.sort.type': 'By type',
    'library.sort.recent': 'Recently added',
    'library.sort.oldest': 'Oldest added',
    'library.sort.rating': 'Rating',
    'library.sort.popularity': 'Popularity',
    'library.resultCount': '{n} titles',
    'library.searching': 'Searching...',
    'library.noResults': 'No matching results',
    'library.emptyHere': 'Your library is empty here',
    'library.tryAnotherName': 'Try another name or alias',
    'library.emptyHint': 'Add works from the Discover page to see them here',
    'library.exploreWorks': 'Explore works',
    'library.showMore': 'Show more ({n})',

    'filter.season.winter': 'Winter',
    'filter.season.spring': 'Spring',
    'filter.season.summer': 'Summer',
    'filter.season.fall': 'Fall',
    'filter.rating.g': 'All ages',
    'filter.sort.added_desc': 'Newest',
    'filter.sort.added_asc': 'Oldest',
    'filter.sort.rating': 'Rating',
    'filter.sort.popularity': 'Popularity',
    'filter.trigger': 'Filter',
    'filter.aria': 'Filter',
    'filter.remove': 'Remove',
    'filter.clearAll': 'Clear all',
    'filter.sortLabel': 'Sort: {label}',
    'filter.yearLabel': 'Year: {year}',
    'filter.withoutGenre': 'Without {genre}',
    'filter.reset': 'Reset',
    'filter.showResults': 'Show ({n})',
    'filter.apply': 'Apply',
    'filter.readyPresets': 'Quick presets',
    'filter.group.sort': 'Sort by',
    'filter.group.type': 'Type',
    'filter.group.status': 'Status',
    'filter.group.year': 'Year',
    'filter.group.season': 'Season',
    'filter.group.age': 'Age rating',
    'filter.group.minScore': 'Minimum rating',
    'filter.group.genres': 'Genres & tags ({n})',
    'filter.allYears': 'All years',
    'filter.genreSearch': 'Search a genre or tag…',
    'filter.genreAll': 'All',
    'filter.excludeHint': 'Tap to show only • ✕ to hide',
    'filter.hide': 'Hide',
    'filter.noResults': 'No results',
    'genreGroup.genre': 'Genres',
    'genreGroup.theme': 'Themes',
    'genreGroup.demo': 'Demographic',

    'discover.type.anime': 'Anime',
    'discover.type.manga': 'Manga',
    'discover.title': 'Discover',
    'discover.subtitle': 'Search and filter thousands of {kind}',
    'discover.subtitle.anime': 'anime titles',
    'discover.subtitle.manga': 'manga, manhwa and manhua titles',
    'discover.search.anime': 'Search anime by name…',
    'discover.search.manga': 'Search manga or manhwa…',
    'discover.clearSearch': 'Clear search',
    'discover.smartSearch': 'Smart search:',
    'discover.status.airing': 'Airing',
    'discover.status.complete.anime': 'Finished',
    'discover.status.complete.manga': 'Completed',
    'discover.status.upcoming': 'Upcoming',
    'discover.status.publishing': 'Publishing',
    'discover.status.hiatus': 'On hiatus',
    'discover.sort.newest': 'Recently added',
    'discover.sort.oldest': 'Oldest added',
    'discover.sort.rating': 'Rating',
    'discover.sort.popularity': 'Popularity',
    'discover.sortLabel.popularity': 'Most popular',
    'discover.sortLabel.rating': 'Highest rated',
    'discover.sortLabel.added_desc': 'Newest',
    'discover.sortLabel.added_asc': 'Oldest',
    'discover.sortLabel.az': 'A-Z',
    'discover.sortLabel.za': 'Z-A',
    'discover.loadFailed': 'Could not reach the source (it may be busy). Try again.',
    'discover.noResults': 'No results',
    'discover.tryAnother': 'Try another word or loosen the filters',
    'discover.resetSearch': 'Reset search',
    'discover.resultsFor': 'Results for "{q}"',
    'discover.allAnime': 'All anime',
    'discover.allManga': 'All manga',
    'discover.shownOf': '{shown}{total} shown',
    'discover.ofTotal': ' of {total}',
    'discover.retry': 'Retry',
    'discover.endOfResults': "You've reached the end of the results",
    'discover.backToTop': 'Back to top',
    'discover.preset.topRatedAnime': 'Highest rated ever',
    'discover.preset.airingNow': 'Airing now',
    'discover.preset.upcomingSoon': 'Coming soon',
    'discover.preset.bingeComplete': 'Complete, ready to binge',
    'discover.preset.movies': 'Movies',
    'discover.preset.seasonYear': '{year} season',
    'discover.preset.isekai': 'Isekai',
    'discover.preset.romcom': 'Romance comedy',
    'discover.preset.topRatedManga': 'Highest rated',
    'discover.preset.popularManhwa': 'Popular manhwa',
    'discover.preset.popularManhua': 'Popular manhua',
    'discover.preset.ongoingManga': 'Ongoing manga',
    'discover.preset.lightNovels': 'Light novels',
    'discover.preset.actionFantasy': 'Action & fantasy',

    'schedule.day.sunday': 'Sunday',
    'schedule.day.monday': 'Monday',
    'schedule.day.tuesday': 'Tuesday',
    'schedule.day.wednesday': 'Wednesday',
    'schedule.day.thursday': 'Thursday',
    'schedule.day.friday': 'Friday',
    'schedule.day.saturday': 'Saturday',
    'schedule.day.short.sunday': 'Sun',
    'schedule.day.short.monday': 'Mon',
    'schedule.day.short.tuesday': 'Tue',
    'schedule.day.short.wednesday': 'Wed',
    'schedule.day.short.thursday': 'Thu',
    'schedule.day.short.friday': 'Fri',
    'schedule.day.short.saturday': 'Sat',
    'schedule.title': 'Broadcast Schedule',
    'schedule.animeCount': '{n} anime',
    'schedule.today': 'Today',
    'schedule.noAiringToday': 'Nothing airs today',
    'schedule.episodeNumber': 'Episode {n}',
    'schedule.episodesCount': '{n} episodes',
    'schedule.mecca': 'Mecca',
    'schedule.am': 'AM',
    'schedule.pm': 'PM',

    'latest.tab.episodes': 'Episodes & Chapters',
    'latest.tab.new': 'New Releases',
    'latest.tab.following': "What I'm Following",
    'latest.desc.episodes.anime': 'Latest episodes released — one card per title, newest episode shown first',
    'latest.desc.episodes.manga': 'Latest chapters released — one card per title, newest chapter shown first',
    'latest.desc.new.anime': 'All new and upcoming titles — unreleased ones show an "Upcoming" badge',
    'latest.desc.new.manga': 'All new and upcoming titles — manga that hasn\u2019t started yet shows an "Upcoming" badge',
    'latest.desc.following.anime': "What you're currently watching from your library",
    'latest.desc.following.manga': "What you're currently reading from your library",
    'latest.auto': 'Auto',

    'news.timeAgo.now': 'Just now',
    'news.timeAgo.minutes': '{n}m ago',
    'news.timeAgo.hour': '1h ago',
    'news.timeAgo.twoHours': '2h ago',
    'news.timeAgo.hours': '{n}h ago',
    'news.timeAgo.yesterday': 'Yesterday',
    'news.timeAgo.twoDays': '2 days ago',
    'news.timeAgo.days': '{n} days ago',
    'news.loadFailed': 'Could not load the news. Check your connection and try again.',
    'news.retry': 'Retry',
    'news.noSearchResults': 'No news matches your search',
    'news.noCategoryResults': 'No news in this category right now',
  },
};
