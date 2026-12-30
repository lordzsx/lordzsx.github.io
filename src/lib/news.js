const CATEGORY_EN = {
  'أنمي': 'Anime',
  'أفلام': 'Movies',
  'مانغا': 'Manga',
  'ألعاب': 'Games',
  'الكل': 'All',
  anime: 'Anime',
  movies: 'Movies',
  manga: 'Manga',
  games: 'Games',
  all: 'All',
};

export function newsHeadline(article, lang) {
  return (lang === 'en' && article?.headline_en) || article?.headline || '';
}

export function newsSummary(article, lang) {
  return (lang === 'en' && article?.summary_en) || article?.summary || '';
}

/** Account-language article copy with original text kept as a safe fallback. */
export function localizedNews(article, lang) {
  if (!article) return article;
  return { ...article, headline: newsHeadline(article, lang), summary: newsSummary(article, lang) };
}

export function newsCategoryLabel(category, lang) {
  if (!category) return '';
  if (lang === 'en') return CATEGORY_EN[category] || category;
  return category;
}

const AGO_AR = {
  minute: ['دقيقة', 'دقيقتين', 'دقائق'],
  hour: ['ساعة', 'ساعتين', 'ساعات'],
  day: ['يوم', 'يومين', 'أيام'],
};

/** "قبل 3 ساعات" / "3h ago"; a date once it is older than a week. */
export function newsAgo(iso, lang = 'ar', now = Date.now()) {
  const at = Date.parse(iso || '');
  if (!at) return '';
  const minutes = Math.floor(Math.max(0, now - at) / 60000);
  if (minutes < 1) return lang === 'en' ? 'Just now' : 'الآن';
  const [n, unit] = minutes < 60 ? [minutes, 'minute'] : minutes < 1440 ? [Math.floor(minutes / 60), 'hour'] : [Math.floor(minutes / 1440), 'day'];
  if (unit === 'day' && n > 7) return newsDate(iso, lang);
  if (lang === 'en') return `${n}${unit[0]} ago`;
  const [one, two, few] = AGO_AR[unit];
  if (n === 1) return unit === 'day' ? 'أمس' : `قبل ${one}`;
  if (n === 2) return `قبل ${two}`;
  return `قبل ${n} ${n <= 10 ? few : unit === 'day' ? 'يوماً' : one}`;
}

export function newsDate(iso, lang = 'ar', withTime = false) {
  const at = Date.parse(iso || '');
  if (!at) return '';
  return new Date(at).toLocaleString(lang === 'en' ? 'en-US' : 'ar-u-nu-latn', {
    day: 'numeric', month: 'long', year: 'numeric', ...(withTime ? { hour: 'numeric', minute: '2-digit' } : {}),
  });
}

/**
 * Width divided by height of an article's picture, as well as it is known
 * before the picture arrives: measured by the news workflow, written in its
 * address, or the usual shape of what that site publishes.
 */
export function pictureRatio(article) {
  const { image_w: w, image_h: h, image_url: url = '' } = article || {};
  if (w > 0 && h > 0) return w / h;
  const [, a, b] = /[/-](\d{3,4})x(\d{3,4})(?=[/.]|g[A-Z\d]{2}\/)/.exec(url) || /crop(\d{3,4})x(\d{3,4})/.exec(url) || [];
  if (a && b) return Number(a) / Number(b);
  return /anilistcdn\/media\//.test(url) ? 0.7 : 16 / 9;
}

/** Other articles to read next: same work first, then the same section. */
export function relatedNews(articles, article, count = 4) {
  const others = articles.filter((a) => a.source_url !== article.source_url);
  const same = article.work?.malId ? others.filter((a) => a.work?.malId === article.work.malId && a.work.type === article.work.type) : [];
  return [...new Set([...same, ...others.filter((a) => a.category === article.category)])].slice(0, count);
}
