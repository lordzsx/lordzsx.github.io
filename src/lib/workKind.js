/**
 * One place that names a work's kind (Manga / Manhwa / Manhua and anime
 * formats). Work types are always shown in English, regardless of the UI
 * language, because TV/ONA/OVA are catalogue terms rather than prose.
 */



/** 'manga' | 'manhwa' | 'manhua' | 'novel' | 'oneshot' | null (anime) */
export function mangaKind(item) {
  const t = String(item?.type || '').toLowerCase();
  if (t === 'manhwa') return 'manhwa';
  if (t === 'manhua') return 'manhua';
  if (t.includes('novel') || t.includes('رواية')) return 'novel';
  if (t === 'one-shot' || t === 'one_shot' || t === 'oneshot') return 'oneshot';
  if (t === 'manga' || t === 'doujinshi') return 'manga';
  return null;
}

/** Novels are saved beside manga in the account and shown as a type of their own. */
export const isNovelWork = (item) => mangaKind(item) === 'novel';

/**
 * A favourite keeps only a title, so its kind comes from the library row
 * (`rows`), a file of the user's own, or the work page this device last saw.
 */
export function isNovelFavorite(favorite, rows = []) {
  if (favorite?.type !== 'manga') return false;
  const id = String(favorite.originalId || favorite.malId || '').replace(/^mal_/, '');
  if (id.startsWith('bk:')) return true;
  const row = rows.find((item) => String(item.malId) === id);
  if (row) return isNovelWork(row);
  try { return isNovelWork(JSON.parse(localStorage.getItem(`zord_work_cache:manga_${id}`) || 'null')?.item); } catch { return false; }
}

const TYPE_ALIASES = {
  tv: 'TV', 'tv special': 'TV Special', 'tv specials': 'TV Special', 'tv short': 'TV Short',
  tvshort: 'TV Short', tv_short: 'TV Short', movie: 'Movie', film: 'Movie', ova: 'OVA',
  ona: 'ONA', special: 'Special', specials: 'Special', music: 'Music', cm: 'Commercial',
  pv: 'Promo', manga: 'Manga', manhwa: 'Manhwa', manhua: 'Manhua', novel: 'Novel',
  'light novel': 'Light Novel', lightnovel: 'Light Novel', 'one-shot': 'One-shot',
  one_shot: 'One-shot', oneshot: 'One-shot', doujinshi: 'Doujinshi', doujin: 'Doujinshi', oel: 'OEL',
  'مسلسل': 'TV', 'تلفاز': 'TV', 'تلفزيون': 'TV', 'فلم': 'Movie', 'فيلم': 'Movie', 'أوفا': 'OVA',
  'أونا': 'ONA', 'خاصة': 'Special', 'مانجا': 'Manga', 'مانهوا': 'Manhwa', 'مانها': 'Manhua',
  'مسلسل قصير': 'TV Short', 'قصير': 'TV Short', 'خاص': 'Special', 'حلقة خاصة': 'TV Special',
  'موسيقي': 'Music', 'موسيقى': 'Music', 'إعلان': 'Commercial', 'عرض ترويجي': 'Promo', 'دوجينشي': 'Doujinshi',
  'رواية': 'Novel', 'رواية خفيفة': 'Light Novel', 'ون شوت': 'One-shot',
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

export function typeLabelAr(item, lang = 'ar') {
  void lang;
  return normalizeWorkType(item, 'anime') || item?.type || '';
}


/** Badge colours per kind: manga red, manhwa blue, manhua amber. */
export const KIND_BADGE = {
  manga: 'bg-red-600/90 text-white',
  manhwa: 'bg-sky-600/90 text-white',
  manhua: 'bg-amber-500/90 text-black',
  novel: 'bg-violet-600/90 text-white',
  oneshot: 'bg-zinc-600/90 text-white',
};

export const MANGA_TYPE_FILTERS = [
  { value: 'manga', label: 'Manga' },
  { value: 'manhwa', label: 'Manhwa' },
  { value: 'manhua', label: 'Manhua' },
  { value: 'lightnovel', label: 'Light Novel' },
  { value: 'novel', label: 'Novel' },
  { value: 'oneshot', label: 'One-shot' },
];

const NOVEL_TYPES = new Set(['novel', 'lightnovel']);
export const NOVEL_TYPE_FILTERS = MANGA_TYPE_FILTERS.filter((type) => NOVEL_TYPES.has(type.value));
/** Manga formats without novels, for pages where novels have their own tab. */
export const COMIC_TYPE_FILTERS = MANGA_TYPE_FILTERS.filter((type) => !NOVEL_TYPES.has(type.value));

export function mangaTypeFilters() {
  return MANGA_TYPE_FILTERS;
}
