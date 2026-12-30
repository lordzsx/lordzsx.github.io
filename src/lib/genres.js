// Single source of truth for genres / themes / demographics (MyAnimeList ids).
// Adult categories (Hentai, Erotica, Boys/Girls Love) are never offered.
export const GENRE_GROUPS = [
  { key: 'genre', label: 'التصنيفات' },
  { key: 'theme', label: 'المواضيع' },
  { key: 'demo', label: 'الفئة المستهدفة' },
  { key: 'tag', label: 'وسوم تفصيلية' },
];


// Tags MyAnimeList does not have. Their ids are ours (1001+), never sent to MAL.
const EXTRA_TAGS = [
  [1001, 'Magic', 'سحر'], [1002, 'Demons', 'شياطين'], [1003, 'Dragons', 'تنانين'], [1004, 'Gods', 'آلهة'],
  [1005, 'Dungeon', 'زنزانات'], [1006, 'Cultivation', 'زراعة الطاقة'], [1007, 'Wuxia', 'ووشيا'], [1008, 'Swordplay', 'مبارزة بالسيف'],
  [1009, 'Necromancy', 'استحضار الأرواح'], [1010, 'Kingdom Management', 'إدارة مملكة'], [1011, 'Age Regression', 'عودة إلى الصغر'], [1012, 'Time Loop', 'حلقة زمنية'],
  [1013, 'Virtual World', 'عالم افتراضي'], [1014, 'Artificial Intelligence', 'ذكاء اصطناعي'], [1015, 'Robots', 'روبوتات'], [1016, 'Aliens', 'كائنات فضائية'],
  [1017, 'Cyberpunk', 'سايبربانك'], [1018, 'Steampunk', 'ستيمبانك'], [1019, 'Dystopian', 'عالم مستبد'], [1020, 'Post-Apocalyptic', 'ما بعد النهاية'],
  [1021, 'Zombie', 'زومبي'], [1022, 'Ghost', 'أشباح'], [1023, 'Witch', 'ساحرات'], [1024, 'Exorcism', 'طرد الأرواح'],
  [1025, 'Cosmic Horror', 'رعب كوني'], [1026, 'Kaiju', 'وحوش عملاقة'], [1027, 'Superhero', 'أبطال خارقون'], [1028, 'Anti-Hero', 'بطل مضاد'],
  [1029, 'Revenge', 'انتقام'], [1030, 'Tragedy', 'مأساة'], [1031, 'War', 'حرب'], [1032, 'Politics', 'سياسة'],
  [1033, 'Conspiracy', 'مؤامرات'], [1034, 'Espionage', 'تجسس'], [1035, 'Assassins', 'قتلة مأجورون'], [1036, 'Crime', 'جريمة'],
  [1037, 'Police', 'شرطة'], [1038, 'Pirates', 'قراصنة'], [1039, 'Ninja', 'نينجا'], [1040, 'Guns', 'أسلحة نارية'],
  [1041, 'Death Game', 'لعبة موت'], [1042, 'Battle Royale', 'باتل رويال'], [1043, 'Philosophy', 'فلسفي'], [1044, 'Coming of Age', 'نضوج'],
  [1045, 'Found Family', 'عائلة بالاختيار'], [1046, 'Family Life', 'حياة عائلية'], [1047, 'Marriage', 'زواج'], [1048, 'Arranged Marriage', 'زواج مدبر'],
  [1049, 'Unrequited Love', 'حب من طرف واحد'], [1050, 'College', 'جامعة'], [1051, 'Bullying', 'تنمر'], [1052, 'Travel', 'سفر'],
  [1053, 'Rural', 'ريفي'], [1054, 'Camping', 'تخييم'], [1055, 'Band', 'فرقة موسيقية'], [1056, 'Football', 'كرة قدم'],
  [1057, 'Basketball', 'كرة سلة'], [1058, 'Volleyball', 'كرة طائرة'], [1059, 'Baseball', 'بيسبول'], [1060, 'Boxing', 'ملاكمة'],
  [1061, 'Female Protagonist', 'البطلة فتاة'], [1062, 'Male Protagonist', 'البطل فتى'], [1063, 'Ensemble Cast', 'بطولة جماعية'], [1064, 'Episodic', 'حلقات منفصلة'],
  [1065, 'Full Color', 'ملوّن'], [1066, 'Memory Manipulation', 'تلاعب بالذاكرة'], [1067, 'Shapeshifting', 'تحوّل الشكل'], [1068, 'Yandere', 'يانديري'],
];

export const isExtraTag = (id) => Number(id) > 1000;

/**
 * How AniList names each entry: { g } is one of its genres, { t } its tags.
 * Several tags mean "any of them" (MAL's Racing is AniList's Cars or
 * Motorcycles). An entry missing here exists on MyAnimeList only.
 */
const ANILIST = {
  1: { g: 'Action' }, 2: { g: 'Adventure' }, 4: { g: 'Comedy' }, 8: { g: 'Drama' }, 10: { g: 'Fantasy' }, 14: { g: 'Horror' },
  7: { g: 'Mystery' }, 22: { g: 'Romance' }, 24: { g: 'Sci-Fi' }, 36: { g: 'Slice of Life' }, 30: { g: 'Sports' },
  37: { g: 'Supernatural' }, 41: { g: 'Thriller' }, 9: { g: 'Ecchi' }, 18: { g: 'Mecha' }, 19: { g: 'Music' },
  40: { g: 'Psychological' }, 66: { g: 'Mahou Shoujo' }, 47: { t: ['Food'] },
  27: { t: ['Shounen'] }, 42: { t: ['Seinen'] }, 25: { t: ['Shoujo'] }, 43: { t: ['Josei'] }, 15: { t: ['Kids'] },
  62: { t: ['Isekai'] }, 72: { t: ['Reincarnation'] }, 23: { t: ['School'] }, 17: { t: ['Martial Arts'] }, 38: { t: ['Military'] },
  13: { t: ['Historical'] }, 6: { t: ['Mythology'] }, 21: { t: ['Samurai'] }, 29: { t: ['Space'] }, 32: { t: ['Vampire'] },
  31: { t: ['Super Power'] }, 76: { t: ['Survival'] }, 78: { t: ['Time Manipulation'] }, 79: { t: ['Video Games'] },
  11: { t: ['Board Game', 'Card Battle', 'Shogi', 'Go', 'Mahjong'] }, 59: { t: ['Gambling', 'Death Game'] }, 58: { t: ['Gore'] },
  39: { t: ['Detective'] }, 68: { t: ['Mafia', 'Yakuza', 'Gangs', 'Triads'] }, 55: { t: ['Delinquents'] }, 60: { t: ['Idol'] },
  20: { t: ['Parody'] }, 57: { t: ['Slapstick', 'Surreal Comedy'] }, 63: { t: ['Iyashikei'] }, 48: { t: ['Work', 'Office'] },
  50: { t: ['Primarily Adult Cast'] }, 67: { t: ['Medicine'] }, 3: { t: ['Cars', 'Motorcycles', 'Cycling'] },
  77: { t: ['Football', 'Basketball', 'Volleyball', 'Baseball', 'Rugby', 'Handball'] },
  54: { t: ['Boxing', 'Wrestling', 'Judo'] }, 82: { t: ['Urban Fantasy'] }, 83: { t: ['Villainess'] },
  // AniList names a harem after its members; MAL's plain "Harem" is one boy among girls.
  35: { t: ['Female Harem'] }, 73: { t: ['Male Harem'] }, 64: { t: ['Love Triangle'] }, 53: { t: ['Parenthood'] },
  71: { t: ['Animals'] }, 69: { t: ['Otaku Culture'] }, 52: { t: ['Cute Girls Doing Cute Things'] }, 51: { t: ['Anthropomorphism'] },
  81: { t: ['Crossdressing'] }, 56: { t: ['Educational'] }, 80: { t: ['Drawing'] }, 75: { t: ['Acting'] },
  70: { t: ['Dancing', 'Musical Theater', 'Rakugo'] },
};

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
  ...EXTRA_TAGS.map(([id, en, ar]) => ['tag', id, en, ar]),
].map(([group, id, en, ar]) => ({ group, id, en, ar, al: group === 'tag' ? { t: [en] } : ANILIST[id] || null }));

export const genreById = (id) => BY_ID.get(Number(id));

/** A genre's display name in the given app language -- every entry already
 * carries both (`en`/`ar`), so this is just picking the right one. */
export const genreLabel = (g, lang = 'ar') => (g ? (lang === 'en' ? g.en : g.ar) : '');

/** GENRE_GROUPS' own labels, translated -- pass the current app language. */
export const GENRE_GROUP_LABELS_EN = { genre: 'Genres', theme: 'Themes', demo: 'Demographic', tag: 'Detailed tags' };
export const genreGroupLabel = (groupKey, lang = 'ar') => {
  if (lang === 'en') return GENRE_GROUP_LABELS_EN[groupKey] || groupKey;
  return GENRE_GROUPS.find(g => g.key === groupKey)?.label || groupKey;
};

const BY_ID = new Map(GENRES.map((g) => [g.id, g]));
const nameKey = (value) => String(value || '').toLowerCase().normalize('NFKD').replace(/[\u064B-\u0652\u0670\u0640]/g, '')
  .replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

// Every whole name a catalogue or a saved card may use, in both languages.
const BY_NAME = new Map();
const BY_TAG = new Map();
for (const g of GENRES) {
  for (const name of [g.en, g.ar]) if (!BY_NAME.has(nameKey(name))) BY_NAME.set(nameKey(name), g.id);
  if (g.al?.g) BY_NAME.set(nameKey(g.al.g), g.id);
  for (const tag of g.al?.t || []) BY_TAG.set(tag, [...(BY_TAG.get(tag) || []), g.id]);
}
for (const [name, id] of [['Shonen', 27], ['Shojo', 25], ['Science Fiction', 24], ['Magical Girls', 66], ['School Life', 23], ['Cooking', 47],
  ['Mafia', 68], ['Police', 1037], ['Post Apocalyptic', 1020], ['Philosophical', 1043], ['Superhero', 1027],
  ['Animals', 71], ['Office Workers', 48], ['Video Games', 79], ['Zombies', 1021], ['Ghosts', 1022], ['Vampires', 32], ['اكشن', 1], ['ايسيكاي', 62]]) {
  if (id && !BY_NAME.has(nameKey(name))) BY_NAME.set(nameKey(name), id);
}

/** Tags AniList members only half agree on say nothing about the work. */
export const MIN_TAG_RANK = 40;

/** Our genre ids for a work described by AniList. */
export function idsFromAniList(genres = [], tags = []) {
  const ids = new Set();
  for (const name of genres || []) { const id = BY_NAME.get(nameKey(name)); if (id) ids.add(id); }
  for (const tag of tags || []) {
    if (!tag || (tag.rank != null && tag.rank < MIN_TAG_RANK)) continue;
    for (const id of BY_TAG.get(tag.name) || []) ids.add(id);
  }
  return [...ids];
}

const idCache = new WeakMap(); // a library of thousands is matched on every tap

/** Every genre id a work carries, whatever shape it came in. Names match whole, so "Sports" is not "Team Sports". */
export function itemGenreIds(item) {
  if (!item || typeof item !== 'object') return new Set();
  const known = idCache.get(item);
  if (known) return known;
  const ids = new Set((item?.filterIds || []).map(Number));
  const add = (value) => {
    if (value == null || value === '') return;
    const name = typeof value === 'object' ? value.name : value;
    const byName = BY_NAME.get(nameKey(name));
    if (byName) { ids.add(byName); return; }
    const id = Number(typeof value === 'object' ? value.mal_id : value);
    if (BY_ID.has(id)) ids.add(id);
  };
  for (const key of ['genres', 'themes', 'demographics', 'explicit_genres']) {
    if (Array.isArray(item?.[key])) item[key].forEach(add);
  }
  if (typeof item?.genre === 'string') item.genre.split(/[,،|]/).forEach(add);
  idCache.set(item, ids);
  return ids;
}

/** Does a library item's "Action, Comedy" string contain this genre? */
export const itemHasGenre = (item, g) => itemGenreIds(item).has(g.id);

/** Genre ids that actually occur in the given works (only these are offered in the filter). */
export const presentGenreIds = (items = []) => {
  const out = new Set();
  for (const it of items) for (const id of itemGenreIds(it)) out.add(id);
  return out;
};

/** Genres whose name, in either language, contains the typed text. */
export function searchGenres(query, list = GENRES) {
  const q = nameKey(query);
  return q ? list.filter((g) => nameKey(g.ar).includes(q) || nameKey(g.en).includes(q)) : list;
}
