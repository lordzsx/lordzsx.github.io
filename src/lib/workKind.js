/**
 * One place that names a work's kind (Manga / Manhwa / Manhua and anime
 * formats), so every page tells them apart the same way. Pass the current
 * app language (from useLang()) to get it in English; omitted, it stays
 * Arabic, so every existing call site keeps working unchanged.
 */

const TYPE_AR = {
  tv: 'مسلسل', 'tv special': 'حلقة خاصة', tv_short: 'مسلسل قصير', movie: 'فلم', ova: 'أوفا',
  ona: 'أونا', special: 'خاصة', music: 'موسيقي', cm: 'إعلان', pv: 'عرض ترويجي',
  manga: 'مانجا', manhwa: 'مانهوا', manhua: 'مانها', novel: 'رواية', 'light novel': 'رواية خفيفة',
  lightnovel: 'رواية خفيفة', 'one-shot': 'ون شوت', one_shot: 'ون شوت', oneshot: 'ون شوت',
  doujinshi: 'دوجينشي', doujin: 'دوجينشي', oel: 'كوميك إنجليزي',
};

const TYPE_EN = {
  tv: 'TV', 'tv special': 'TV Special', tv_short: 'TV Short', movie: 'Movie', ova: 'OVA',
  ona: 'ONA', special: 'Special', music: 'Music', cm: 'Commercial', pv: 'Promo',
  manga: 'Manga', manhwa: 'Manhwa', manhua: 'Manhua', novel: 'Novel', 'light novel': 'Light Novel',
  lightnovel: 'Light Novel', 'one-shot': 'One-shot', one_shot: 'One-shot', oneshot: 'One-shot',
  doujinshi: 'Doujinshi', doujin: 'Doujinshi', oel: 'OEL',
};

/** 'manga' | 'manhwa' | 'manhua' | 'novel' | 'oneshot' | null (anime) */
export function mangaKind(item) {
  const t = String(item?.type || '').toLowerCase();
  if (t === 'manhwa') return 'manhwa';
  if (t === 'manhua') return 'manhua';
  if (t.includes('novel')) return 'novel';
  if (t === 'one-shot' || t === 'one_shot' || t === 'oneshot') return 'oneshot';
  if (t === 'manga' || t === 'doujinshi') return 'manga';
  return null;
}

export function typeLabelAr(item, lang = 'ar') {
  const t = String(item?.type || '').toLowerCase();
  const dict = lang === 'en' ? TYPE_EN : TYPE_AR;
  return dict[t] || item?.type || '';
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
  { value: 'manga', label: 'مانجا' },
  { value: 'manhwa', label: 'مانهوا' },
  { value: 'manhua', label: 'مانها' },
  { value: 'lightnovel', label: 'رواية خفيفة' },
  { value: 'novel', label: 'رواية' },
  { value: 'oneshot', label: 'ون شوت' },
];

/** Same filter list, translated -- pass the current app language. */
export function mangaTypeFilters(lang = 'ar') {
  if (lang !== 'en') return MANGA_TYPE_FILTERS;
  return [
    { value: 'manga', label: 'Manga' },
    { value: 'manhwa', label: 'Manhwa' },
    { value: 'manhua', label: 'Manhua' },
    { value: 'lightnovel', label: 'Light Novel' },
    { value: 'novel', label: 'Novel' },
    { value: 'oneshot', label: 'One-shot' },
  ];
}
