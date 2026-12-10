// Appearance settings for My Zord — accent colour, background, card size,
// text size, roundness, motion and card details. Stored on this device and
// applied instantly through CSS variables / classes on <html>, so every page
// updates without a reload.
import { useEffect, useState } from 'react';

const KEY = 'zord_appearance';
const EVENT = 'zord_appearance';

export const ACCENTS = [
  { id: 'green',  label: 'أخضر نيون',    rgb: '57 255 20',   hsl: '105 100% 54%', fg: '0 0% 0%' },
  { id: 'red',    label: 'أحمر My Zord', rgb: '232 32 58',   hsl: '352 81% 52%',  fg: '0 0% 100%' },
  { id: 'violet', label: 'بنفسجي',       rgb: '157 107 255', hsl: '260 100% 71%', fg: '0 0% 100%' },
  { id: 'blue',   label: 'أزرق',         rgb: '59 158 255',  hsl: '210 100% 62%', fg: '0 0% 100%' },
  { id: 'cyan',   label: 'سماوي',        rgb: '34 230 230',  hsl: '180 80% 52%',  fg: '0 0% 0%' },
  { id: 'amber',  label: 'ذهبي',         rgb: '255 184 28',  hsl: '41 100% 55%',  fg: '0 0% 0%' },
  { id: 'pink',   label: 'وردي',         rgb: '255 79 163',  hsl: '331 100% 65%', fg: '0 0% 100%' },
];

export const BACKGROUNDS = [
  { id: 'dark',     label: 'أسود',       swatch: '#000000' },
  { id: 'dim',      label: 'رمادي',      swatch: '#141414' },
  { id: 'midnight', label: 'كحلي',       swatch: '#0b1020' },
];

export const CARD_SIZES = [
  { id: 'small',  label: 'صغير' },
  { id: 'medium', label: 'متوسط' },
  { id: 'large',  label: 'كبير' },
];

export const FONT_SIZES = [
  { id: 'sm', label: 'صغير', px: 15 },
  { id: 'md', label: 'عادي', px: 16 },
  { id: 'lg', label: 'كبير', px: 17.5 },
];

export const RADII = [
  { id: 'sharp',  label: 'حاد',   rem: '0.4rem' },
  { id: 'normal', label: 'عادي',  rem: '0.75rem' },
  { id: 'round',  label: 'دائري', rem: '1.15rem' },
];

export const DEFAULTS = {
  accent: 'green',
  background: 'dark',
  cardSize: 'medium',
  fontSize: 'md',
  radius: 'normal',
  motion: true,
  showScores: true,
  showTitles: true,
  glass: true,
  titleLang: 'main',
  startPage: 'home',
};

export const TITLE_LANGS = [
  { id: 'main',    label: 'الاسم الأشهر' },
  { id: 'english', label: 'الإنجليزي' },
  { id: 'native',  label: 'الياباني الأصلي' },
];

export const START_PAGES = [
  { id: 'home',     label: 'الرئيسية' },
  { id: 'news',     label: 'الأخبار' },
  { id: 'discover', label: 'استكشف' },
  { id: 'library',  label: 'المكتبة' },
  { id: 'latest',   label: 'الأحدث' },
  { id: 'seasons',  label: 'المواسم' },
];

export function getAppearance() {
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch { /* ignore */ }
  // Older builds kept the background in its own key
  if (!saved.background) {
    try { const t = localStorage.getItem('zord_theme'); if (t === 'dim') saved.background = 'dim'; } catch { /* ignore */ }
  }
  return { ...DEFAULTS, ...saved };
}

export function applyAppearance(a = getAppearance()) {
  const root = document.documentElement;
  const accent = ACCENTS.find(x => x.id === a.accent) || ACCENTS[0];
  const s = root.style;
  s.setProperty('--neon-rgb', accent.rgb);
  for (const v of ['--primary', '--ring', '--sidebar-primary', '--sidebar-ring', '--chart-1']) s.setProperty(v, accent.hsl);
  s.setProperty('--primary-foreground', accent.fg);
  s.setProperty('--sidebar-primary-foreground', accent.fg);
  root.classList.toggle('dim', a.background === 'dim');
  root.classList.toggle('midnight', a.background === 'midnight');
  const font = FONT_SIZES.find(x => x.id === a.fontSize) || FONT_SIZES[1];
  root.style.fontSize = `${font.px}px`;
  const r = RADII.find(x => x.id === a.radius) || RADII[1];
  s.setProperty('--radius', r.rem);
  root.classList.toggle('radius-sharp', a.radius === 'sharp');
  root.classList.toggle('radius-round', a.radius === 'round');
  root.classList.toggle('reduce-motion', !a.motion);
  root.classList.toggle('hide-scores', !a.showScores);
  root.classList.toggle('hide-titles', !a.showTitles);
  root.classList.toggle('no-glass', !a.glass);
  const meta = document.querySelector('meta[name="theme-color"]');
  const bg = BACKGROUNDS.find(x => x.id === a.background) || BACKGROUNDS[0];
  if (meta) meta.setAttribute('content', bg.swatch);
}

export function setAppearance(patch) {
  const next = { ...getAppearance(), ...patch };
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
    localStorage.setItem('zord_theme', next.background === 'dim' ? 'dim' : 'dark');
  } catch { /* ignore */ }
  applyAppearance(next);
  window.dispatchEvent(new Event(EVENT));
  return next;
}

export function resetAppearance() {
  try { localStorage.removeItem(KEY); localStorage.setItem('zord_theme', 'dark'); } catch { /* ignore */ }
  applyAppearance({ ...DEFAULTS });
  window.dispatchEvent(new Event(EVENT));
}

/** React hook: current appearance, re-renders when it changes. */
export function useAppearance() {
  const [a, setA] = useState(getAppearance);
  useEffect(() => {
    const on = () => setA(getAppearance());
    window.addEventListener(EVENT, on);
    window.addEventListener('storage', on);
    return () => { window.removeEventListener(EVENT, on); window.removeEventListener('storage', on); };
  }, []);
  return a;
}

/** Responsive grid columns for poster grids, following the card-size setting. */
export function gridColsClass(size) {
  if (size === 'small') return 'grid-cols-4 sm:grid-cols-5 md:grid-cols-6 lg:grid-cols-7 xl:grid-cols-9';
  if (size === 'large') return 'grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6';
  return 'grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 xl:grid-cols-7';
}
