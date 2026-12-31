/** Arabic counting: عمل واحد, عملان, 3 أعمال, 11 عملاً, 100 عمل. */
const WORDS = {
  work: ['عمل واحد', 'عملان', 'أعمال', 'عملاً', 'عمل', 'title', 'titles'],
  episode: ['حلقة واحدة', 'حلقتان', 'حلقات', 'حلقة', 'حلقة', 'episode', 'episodes'],
  chapter: ['فصل واحد', 'فصلان', 'فصول', 'فصلاً', 'فصل', 'chapter', 'chapters'],
  movie: ['فيلم واحد', 'فيلمان', 'أفلام', 'فيلماً', 'فيلم', 'movie', 'movies'],
  day: ['يوم واحد', 'يومان', 'أيام', 'يوماً', 'يوم', 'day', 'days'],
  week: ['أسبوع واحد', 'أسبوعان', 'أسابيع', 'أسبوعاً', 'أسبوع', 'week', 'weeks'],
  hour: ['ساعة واحدة', 'ساعتان', 'ساعات', 'ساعة', 'ساعة', 'hour', 'hours'],
  genre: ['تصنيف واحد', 'تصنيفان', 'تصنيفات', 'تصنيفاً', 'تصنيف', 'genre', 'genres'],
  comment: ['تعليق واحد', 'تعليقان', 'تعليقات', 'تعليقاً', 'تعليق', 'comment', 'comments'],
  kind: ['نوع واحد', 'نوعان', 'أنواع', 'نوعاً', 'نوع', 'kind', 'kinds'],
};

/**
 * "12 episodes" in the reader's language. `after`: true behind a preposition
 * (ساعتين), 'obj' behind a verb (عملاً واحداً).
 */
export function countOf(n, word, lang = 'ar', /** @type {boolean | 'obj'} */ after = false) {
  const w = WORDS[word];
  const shown = Number(n).toLocaleString('en-US');
  if (lang === 'en') return `${shown} ${n === 1 ? w[5] : w[6]}`;
  if (n === 1) return after === 'obj' && !w[0].endsWith('ة') ? w[0].replace(' ', 'اً ').replace(/$/, 'اً') : w[0];
  if (n === 2) return after ? w[1].replace(/ان$/, 'ين') : w[1];
  const rest = n % 100;
  return `${shown} ${rest >= 3 && rest <= 10 ? w[2] : rest >= 11 ? w[3] : w[4]}`;
}
