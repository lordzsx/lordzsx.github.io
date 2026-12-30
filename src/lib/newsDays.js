/** Drops stale stories, but never leaves the page with fewer than `keep`. */
export function freshOnly(sorted, now = Date.now(), days = 30, keep = 12) {
  const limit = now - days * 86_400_000;
  return sorted.filter((a, i) => i < keep || !(new Date(a.published_at).getTime() < limit));
}

export function dayLabel(date, lang = 'en', now = Date.now()) {
  const then = new Date(date);
  if (Number.isNaN(then.getTime())) return lang === 'en' ? 'Earlier' : 'سابقاً';
  const days = Math.round((new Date(now).setHours(0, 0, 0, 0) - new Date(then).setHours(0, 0, 0, 0)) / 86_400_000);
  if (days <= 0) return lang === 'en' ? 'Today' : 'اليوم';
  if (days === 1) return lang === 'en' ? 'Yesterday' : 'أمس';
  if (days < 7) return lang === 'en' ? 'This week' : 'هذا الأسبوع';
  return lang === 'en' ? 'Earlier' : 'سابقاً';
}
