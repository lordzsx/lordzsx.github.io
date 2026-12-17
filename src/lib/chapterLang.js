import { isWhitelisted } from './contentFilter';
import { scopedMigrate } from './accountScope';

// Language used for manga chapters. 'auto' (the default) follows the app language.
// The owner account always reads Arabic; English is only a fallback when no
// Arabic source has the requested chapter/episode.
export const CHAPTER_LANGS = [
  { id: 'auto', label: 'تلقائي (لغة التطبيق)' },
  { id: 'ar', label: 'العربية' },
  { id: 'en', label: 'English' },
];

export function chapterLangPref() {
  if (isWhitelisted()) return 'ar';
  try {
    const v = localStorage.getItem(scopedMigrate('zord_ch_lang'));
    return v === 'ar' || v === 'en' ? v : 'auto';   // old 'all' → auto
  } catch { return 'auto'; }
}

/** The resolved language: 'ar' or 'en'. */
export function chapterLang() {
  if (isWhitelisted()) return 'ar';
  const p = chapterLangPref();
  if (p !== 'auto') return p;
  try { return (localStorage.getItem('zord_lang') || 'ar') === 'en' ? 'en' : 'ar'; } catch { return 'ar'; }
}
