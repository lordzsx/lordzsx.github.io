// App language (Arabic / English) — same pattern as appearance.js: stored on
// this device, applied instantly to <html dir/lang>, with a custom event so
// every open page re-renders without a reload.
//
// This is phase 1 of the bilingual system: the engine (getLang/setLang/useLang/t)
// plus the direction flip (dir="rtl" for Arabic, dir="ltr" for English) are
// fully wired app-wide. Only a first slice of screens (bottom navigation,
// the Settings page) is translated through t() so far — the rest of the app
// still shows Arabic text regardless of the chosen language, and gets moved
// over to t() incrementally. A string requested through t() that has no
// translation yet falls back to Arabic, so nothing ever renders blank.
import { useEffect, useState } from 'react';

const KEY = 'zord_lang';
const EVENT = 'zord_lang_changed';

export const LANGS = [
  { id: 'ar', label: 'العربية', nativeLabel: 'العربية' },
  { id: 'en', label: 'English', nativeLabel: 'English' },
];

const DEFAULT_LANG = 'ar';

export function getLang() {
  try {
    const v = localStorage.getItem(KEY);
    if (v === 'ar' || v === 'en') return v;
  } catch { /* ignore */ }
  return DEFAULT_LANG;
}

// Pre-existing name kept for the modules that already read the app language
// this way (chapter/subtitle/caption language defaults, synopsis-translation
// gating) — same thing as getLang(), just the original export name.
export const appLang = getLang;

export function dirFor(lang) {
  return lang === 'en' ? 'ltr' : 'rtl';
}

export function applyLang(lang = getLang()) {
  const root = document.documentElement;
  root.dir = dirFor(lang);
  root.lang = lang === 'en' ? 'en' : 'ar';
}

export function setLang(lang) {
  if (lang !== 'ar' && lang !== 'en') return getLang();
  try { localStorage.setItem(KEY, lang); } catch { /* storage full/unavailable */ }
  applyLang(lang);
  window.dispatchEvent(new Event(EVENT));
  return lang;
}

/** React hook: { lang, dir, setLang, t }. Re-renders when the language changes. */
export function useLang() {
  const [lang, setLangState] = useState(getLang);
  useEffect(() => {
    const on = () => setLangState(getLang());
    window.addEventListener(EVENT, on);
    window.addEventListener('storage', on);
    return () => { window.removeEventListener(EVENT, on); window.removeEventListener('storage', on); };
  }, []);
  const t = (key, fallback) => {
    const dict = STRINGS[lang] || STRINGS.ar;
    if (Object.prototype.hasOwnProperty.call(dict, key)) return dict[key];
    if (Object.prototype.hasOwnProperty.call(STRINGS.ar, key)) return STRINGS.ar[key];
    return fallback ?? key;
  };
  return { lang, dir: dirFor(lang), setLang, t };
}

// Flat key → string dictionary, one entry per translated UI string. Grouped
// by screen/area as the rollout grows. A key missing from `en` silently
// falls back to the Arabic text (see useLang's t() above), so adding a key
// here only to `ar` is safe and never breaks the English build.
export const STRINGS = {
  ar: {
    // Bottom navigation
    'nav.home': 'الرئيسية',
    'nav.news': 'الأخبار',
    'nav.seasons': 'المواسم',
    'nav.schedule': 'الجدول',
    'nav.discover': 'استكشف',
    'nav.library': 'المكتبة',
    'nav.latest': 'الأحدث',

    // Settings — page chrome
    'settings.title': 'الإعدادات',
    'settings.subtitle': 'كل تغيير يُطبَّق فوراً ويُحفظ على هذا الجهاز',
    'settings.section.language': 'اللغة',
    'settings.language.label': 'لغة التطبيق',
    'settings.language.sub': 'تُطبَّق فوراً على كل الشاشات',
    'settings.section.appearance': 'المظهر',
    'settings.section.content': 'التصفح والمحتوى',
    'settings.section.player': 'المشغل والقارئ',
    'settings.section.data': 'البيانات والنسخ الاحتياطي',
    'settings.section.security': 'الأمان والخصوصية',
    'settings.section.account': 'الحساب',
    'settings.section.about': 'حول التطبيق',
  },
  en: {
    'nav.home': 'Home',
    'nav.news': 'News',
    'nav.seasons': 'Seasons',
    'nav.schedule': 'Schedule',
    'nav.discover': 'Discover',
    'nav.library': 'Library',
    'nav.latest': 'Latest',

    'settings.title': 'Settings',
    'settings.subtitle': 'Every change applies instantly and is saved on this device',
    'settings.section.language': 'Language',
    'settings.language.label': 'App language',
    'settings.language.sub': 'Applies instantly across every screen',
    'settings.section.appearance': 'Appearance',
    'settings.section.content': 'Browsing & content',
    'settings.section.player': 'Player & reader',
    'settings.section.data': 'Data & backup',
    'settings.section.security': 'Security & privacy',
    'settings.section.account': 'Account',
    'settings.section.about': 'About',
  },
};
