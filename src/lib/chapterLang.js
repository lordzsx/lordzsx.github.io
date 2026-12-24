import { isOwnerAccount } from './ownerAccount';
import { getPref } from './prefs';

// Language used for manga chapters. 'auto' (the default) follows the app language.
// The owner account always reads Arabic; English is only a fallback when no
// Arabic source has the requested chapter/episode.
export const CHAPTER_LANGS = [
  { id: 'auto', label: 'تلقائي (لغة التطبيق)' },
  { id: 'ar', label: 'العربية' },
  { id: 'en', label: 'English' },
];

export function chapterLangPref() {
  if (isOwnerAccount()) return 'ar';
  try {
    const v = getPref('chLang', 'auto');
    return v === 'ar' || v === 'en' ? v : 'auto';   // old 'all' → auto
  } catch { return 'auto'; }
}

/** The resolved language: 'ar' or 'en'. */
export function chapterLang() {
  if (isOwnerAccount()) return 'ar';
  const p = chapterLangPref();
  if (p !== 'auto') return p;
  try { return (localStorage.getItem('zord_lang') || 'ar') === 'en' ? 'en' : 'ar'; } catch { return 'ar'; }
}
