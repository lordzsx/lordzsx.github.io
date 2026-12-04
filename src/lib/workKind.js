/**
 * One place that names a work's kind in Arabic, so Manga / Manhwa / Manhua
 * (and anime formats) are told apart the same way everywhere.
 */

const TYPE_AR = {
  tv: 'مسلسل', 'tv special': 'حلقة خاصة', tv_short: 'مسلسل قصير', movie: 'فلم', ova: 'أوفا',
  ona: 'أونا', special: 'خاصة', music: 'موسيقي', cm: 'إعلان', pv: 'عرض ترويجي',
  manga: 'مانجا', manhwa: 'مانهوا', manhua: 'مانها', novel: 'رواية', 'light novel': 'رواية خفيفة',
  lightnovel: 'رواية خفيفة', 'one-shot': 'ون شوت', one_shot: 'ون شوت', oneshot: 'ون شوت',
  doujinshi: 'دوجينشي', doujin: 'دوجينشي', oel: 'كوميك إنجليزي',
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

export function typeLabelAr(item) {
  const t = String(item?.type || '').toLowerCase();
  return TYPE_AR[t] || item?.type || '';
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
