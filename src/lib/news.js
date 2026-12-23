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
