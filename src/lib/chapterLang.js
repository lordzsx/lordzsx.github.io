// Language used for manga chapters. 'auto' (the default) follows the app language.
export const CHAPTER_LANGS = [
  { id: 'auto', label: 'تلقائي (لغة التطبيق)' },
  { id: 'ar', label: 'العربية' },
  { id: 'en', label: 'English' },
];

export function chapterLangPref() {
  try {
    const v = localStorage.getItem('zord_ch_lang');
    return v === 'ar' || v === 'en' ? v : 'auto';   // old 'all' → auto
  } catch { return 'auto'; }
}

/** The resolved language: 'ar' or 'en'. */
export function chapterLang() {
  const p = chapterLangPref();
  if (p !== 'auto') return p;
  try { return (localStorage.getItem('zord_lang') || 'ar') === 'en' ? 'en' : 'ar'; } catch { return 'ar'; }
}
