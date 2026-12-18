// Single source of truth for genres / themes / demographics (MyAnimeList ids).
// Adult categories (Hentai, Erotica, Boys/Girls Love) are never offered.
export const GENRE_GROUPS = [
  { key: 'genre', label: 'التصنيفات' },
  { key: 'theme', label: 'المواضيع' },
  { key: 'demo', label: 'الفئة المستهدفة' },
];

export const GENRES = [
  ['genre', 1, 'Action', 'أكشن'], ['genre', 2, 'Adventure', 'مغامرات'], ['genre', 4, 'Comedy', 'كوميديا'],
  ['genre', 8, 'Drama', 'دراما'], ['genre', 10, 'Fantasy', 'فانتازيا'], ['genre', 14, 'Horror', 'رعب'],
  ['genre', 7, 'Mystery', 'غموض'], ['genre', 22, 'Romance', 'رومانسي'], ['genre', 24, 'Sci-Fi', 'خيال علمي'],
  ['genre', 36, 'Slice of Life', 'شريحة من الحياة'], ['genre', 30, 'Sports', 'رياضي'], ['genre', 37, 'Supernatural', 'خارق للطبيعة'],
  ['genre', 41, 'Suspense', 'تشويق'], ['genre', 46, 'Award Winning', 'حائز على جوائز'], ['genre', 47, 'Gourmet', 'طبخ'],
  ['genre', 5, 'Avant Garde', 'تجريبي'], ['genre', 9, 'Ecchi', 'إيتشي'],
  ['theme', 62, 'Isekai', 'إيسيكاي'], ['theme', 72, 'Reincarnation', 'تناسخ'], ['theme', 23, 'School', 'مدرسي'],
  ['theme', 17, 'Martial Arts', 'فنون قتالية'], ['theme', 38, 'Military', 'عسكري'], ['theme', 18, 'Mecha', 'ميكا'],
  ['theme', 40, 'Psychological', 'نفسي'], ['theme', 13, 'Historical', 'تاريخي'], ['theme', 6, 'Mythology', 'أساطير'],
  ['theme', 21, 'Samurai', 'ساموراي'], ['theme', 29, 'Space', 'فضاء'], ['theme', 32, 'Vampire', 'مصاصو دماء'],
  ['theme', 31, 'Super Power', 'قوى خارقة'], ['theme', 76, 'Survival', 'بقاء'], ['theme', 78, 'Time Travel', 'سفر عبر الزمن'],
  ['theme', 79, 'Video Game', 'ألعاب فيديو'], ['theme', 11, 'Strategy Game', 'ألعاب استراتيجية'], ['theme', 59, 'High Stakes Game', 'رهانات عالية'],
  ['theme', 58, 'Gore', 'دموي'], ['theme', 39, 'Detective', 'تحقيق'], ['theme', 68, 'Organized Crime', 'جريمة منظمة'],
  ['theme', 55, 'Delinquents', 'جانحون'], ['theme', 19, 'Music', 'موسيقى'], ['theme', 60, 'Idol', 'آيدول'],
  ['theme', 20, 'Parody', 'محاكاة ساخرة'], ['theme', 57, 'Gag Humor', 'كوميديا ساخرة'], ['theme', 63, 'Iyashikei', 'إياشيكي (مريح)'],
  ['theme', 48, 'Workplace', 'مكان العمل'], ['theme', 50, 'Adult Cast', 'شخصيات بالغة'], ['theme', 67, 'Medical', 'طبي'],
  ['theme', 3, 'Racing', 'سباقات'], ['theme', 77, 'Team Sports', 'رياضات جماعية'], ['theme', 54, 'Combat Sports', 'رياضات قتالية'],
  ['theme', 66, 'Mahou Shoujo', 'فتاة ساحرة'], ['theme', 82, 'Urban Fantasy', 'فانتازيا حضرية'], ['theme', 83, 'Villainess', 'الشريرة'],
  ['theme', 35, 'Harem', 'حريم'], ['theme', 73, 'Reverse Harem', 'حريم عكسي'], ['theme', 64, 'Love Polygon', 'مثلث حب'],
  ['theme', 53, 'Childcare', 'رعاية أطفال'], ['theme', 71, 'Pets', 'حيوانات أليفة'], ['theme', 69, 'Otaku Culture', 'ثقافة الأوتاكو'],
  ['theme', 52, 'CGDCT', 'فتيات لطيفات'], ['theme', 51, 'Anthropomorphic', 'تجسيد'], ['theme', 81, 'Crossdressing', 'تنكّر بالجنس الآخر'],
  ['theme', 74, 'Romantic Subtext', 'رومانسية ضمنية'], ['theme', 56, 'Educational', 'تعليمي'], ['theme', 80, 'Visual Arts', 'فنون بصرية'],
  ['theme', 70, 'Performing Arts', 'فنون أدائية'], ['theme', 75, 'Showbiz', 'عالم الفن'],
  ['demo', 27, 'Shounen', 'شونين'], ['demo', 25, 'Shoujo', 'شوجو'], ['demo', 42, 'Seinen', 'سينين'],
  ['demo', 43, 'Josei', 'جوسي'], ['demo', 15, 'Kids', 'أطفال'],
  // Adult categories — kept out of the normal list, offered only to the
  // whitelisted account (see WHITELIST_ONLY_GENRES below).
  ['genre', 12, 'Hentai', 'هنتاي'], ['genre', 49, 'Erotica', 'إيروتيكا'],
].map(([group, id, en, ar]) => ({ group, id, en, ar }));

export const genreById = (id) => GENRES.find(g => g.id === id);

/** A genre's display name in the given app language -- every entry already
 * carries both (`en`/`ar`), so this is just picking the right one. */
export const genreLabel = (g, lang = 'ar') => (g ? (lang === 'en' ? g.en : g.ar) : '');

/** GENRE_GROUPS' own labels, translated -- pass the current app language. */
export const GENRE_GROUP_LABELS_EN = { genre: 'Genres', theme: 'Themes', demo: 'Demographic' };
export const genreGroupLabel = (groupKey, lang = 'ar') => {
  if (lang === 'en') return GENRE_GROUP_LABELS_EN[groupKey] || groupKey;
  return GENRE_GROUPS.find(g => g.key === groupKey)?.label || groupKey;
};
/** Does a library item's "Action, Comedy" string contain this genre? */
export const itemHasGenre = (item, g) => {
  const s = String(item?.genre || '').toLowerCase();
  return !!s && (s.includes(g.en.toLowerCase()) || s.includes(g.ar));
};

/** Genre ids that actually occur in the given library items (only these are offered in the filter). */
export const presentGenreIds = (items = []) => {
  const out = new Set();
  for (const it of items) for (const g of GENRES) if (!out.has(g.id) && itemHasGenre(it, g)) out.add(g.id);
  return out;
};

/** Shown in the filter only for the whitelisted account. */
export const WHITELIST_ONLY_GENRES = [12, 49]; // Hentai + Erotica
