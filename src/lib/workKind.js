/**
 * One place that names a work's kind (Manga / Manhwa / Manhua and anime
 * formats). Code compares the English names from normalizeWorkType; what the
 * reader sees goes through typeNameIn, in their language (since 3.0.0).
 */

const TYPE_NAMES_AR = {
  TV: 'مسلسل', 'TV Special': 'حلقة خاصة', 'TV Short': 'مسلسل قصير', Movie: 'فيلم', OVA: 'أوفا', ONA: 'أونا',
  Special: 'حلقة خاصة', Music: 'موسيقي', Commercial: 'إعلان', Promo: 'عرض ترويجي',
  Manga: 'مانجا', Manhwa: 'مانهوا', Manhua: 'مانها', 'One-shot': 'فصل واحد', Doujinshi: 'دوجينشي', OEL: 'مانجا إنجليزية',
};

/** A type's name in the reader's language. An unknown one stays as it came. */
export const typeNameIn = (type, lang = 'ar') => (lang === 'en' ? type : TYPE_NAMES_AR[type] || type) || '';

/** 'manga' | 'manhwa' | 'manhua' | 'oneshot' | null (anime) */
export function mangaKind(item) {
  const t = String(item?.type || '').toLowerCase();
  if (t === 'manhwa') return 'manhwa';
  if (t === 'manhua') return 'manhua';
  if (t === 'one-shot' || t === 'one_shot' || t === 'oneshot') return 'oneshot';
  if (t === 'manga' || t === 'doujinshi') return 'manga';
  return null;
}

const TYPE_ALIASES = {
  tv: 'TV', 'tv special': 'TV Special', 'tv specials': 'TV Special', 'tv short': 'TV Short',
  tvshort: 'TV Short', tv_short: 'TV Short', movie: 'Movie', film: 'Movie', ova: 'OVA',
  ona: 'ONA', special: 'Special', specials: 'Special', music: 'Music', cm: 'Commercial',
  pv: 'Promo', manga: 'Manga', manhwa: 'Manhwa', manhua: 'Manhua',
  'one-shot': 'One-shot',
  one_shot: 'One-shot', oneshot: 'One-shot', doujinshi: 'Doujinshi', doujin: 'Doujinshi', oel: 'OEL',
  'مسلسل': 'TV', 'تلفاز': 'TV', 'تلفزيون': 'TV', 'فلم': 'Movie', 'فيلم': 'Movie', 'أوفا': 'OVA',
  'أونا': 'ONA', 'خاصة': 'Special', 'مانجا': 'Manga', 'مانهوا': 'Manhwa', 'مانها': 'Manhua',
  'مسلسل قصير': 'TV Short', 'قصير': 'TV Short', 'خاص': 'Special', 'حلقة خاصة': 'TV Special',
  'موسيقي': 'Music', 'موسيقى': 'Music', 'إعلان': 'Commercial', 'عرض ترويجي': 'Promo', 'دوجينشي': 'Doujinshi',
  'ون شوت': 'One-shot',
};

function canonicalType(value) {
  const raw = String(value || '').trim().toLowerCase().replace(/[_\s]+/g, ' ');
  return TYPE_ALIASES[raw] || TYPE_ALIASES[raw.replace(/\s/g, '')] || '';
}

/**
 * Normalize the format without ever letting a broadcast TV work drift to ONA:
 * if either the explicit format or the type says TV, TV wins.
 */
export function normalizeWorkType(item, section = 'anime') {
  const raw = canonicalType(item?.type);
  const format = canonicalType(item?.format || item?.media_type || item?.mediaType);
  if (section === 'manga') return raw || format || '';
  if (raw === 'TV Short' || format === 'TV Short') return 'TV Short';
  if (raw === 'TV Special' || format === 'TV Special') return 'TV Special';
  if (raw === 'Movie' || format === 'Movie') return 'Movie';
  if (raw === 'OVA' || format === 'OVA') return 'OVA';
  if (raw === 'Special' || format === 'Special') return 'Special';
  if (raw === 'TV' || format === 'TV') return 'TV';
  return raw || format || '';
}

/** The type as shown to the reader. */
export function typeLabelAr(item, lang = 'ar') {
  return typeNameIn(normalizeWorkType(item, 'anime') || item?.type || '', lang);
}


/** Badge colours per kind: manga red, manhwa blue, manhua amber. */
export const KIND_BADGE = {
  manga: 'bg-red-600/90 text-white',
  manhwa: 'bg-sky-600/90 text-white',
  manhua: 'bg-amber-500/90 text-black',
  oneshot: 'bg-zinc-600/90 text-white',
};

export const MANGA_TYPE_FILTERS = [
  { value: 'manga', label: 'Manga' },
  { value: 'manhwa', label: 'Manhwa' },
  { value: 'manhua', label: 'Manhua' },
  { value: 'oneshot', label: 'One-shot' },
];

export function mangaTypeFilters() {
  return MANGA_TYPE_FILTERS;
}
