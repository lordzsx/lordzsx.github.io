// Appearance settings for My Zord — accent colour, background, card size,
// text size, roundness, motion and card details. Stored on this device and
// applied instantly through CSS variables / classes on <html>, so every page
// updates without a reload.
import { useEffect, useState } from 'react';
import { getPref, setPref, PREFS_EVENT } from './prefs';
import { accentFromHex, logoTintMatrix, normalizeHex, rgbToHex } from './color';

const KEY = 'appearance';
const DEVICE_BG = 'zord_boot_bg';
const EVENT = 'zord_appearance';

// label is the Arabic fallback (used wherever no t() is available, e.g. the
// splash screen before i18n has mounted); labelKey is the i18n key screens
// should render through t(opt.labelKey) so the name follows the chosen
// language, same pattern as UnifiedFilter's SEASONS/DEFAULT_SORTS.
export const ACCENTS = [
  { id: 'red',    label: 'أحمر My Zord', labelKey: 'settings.accent.red',    rgb: '232 32 58',   hsl: '352 81% 52%',  fg: '0 0% 100%' },
  { id: 'green',  label: 'أخضر نيون',    labelKey: 'settings.accent.green',  rgb: '57 255 20',   hsl: '105 100% 54%', fg: '0 0% 0%' },
  { id: 'violet', label: 'بنفسجي',       labelKey: 'settings.accent.violet', rgb: '157 107 255', hsl: '260 100% 71%', fg: '0 0% 100%' },
  { id: 'blue',   label: 'أزرق',         labelKey: 'settings.accent.blue',   rgb: '59 158 255',  hsl: '210 100% 62%', fg: '0 0% 100%' },
  { id: 'cyan',   label: 'سماوي',        labelKey: 'settings.accent.cyan',   rgb: '34 230 230',  hsl: '180 80% 52%',  fg: '0 0% 0%' },
  { id: 'amber',  label: 'ذهبي',         labelKey: 'settings.accent.amber',  rgb: '255 184 28',  hsl: '41 100% 55%',  fg: '0 0% 0%' },
  { id: 'pink',   label: 'وردي',         labelKey: 'settings.accent.pink',   rgb: '255 79 163',  hsl: '331 100% 65%', fg: '0 0% 100%' },
];

export const BACKGROUNDS = [
  { id: 'dark',     label: 'أسود',       labelKey: 'settings.background.dark',     swatch: '#000000' },
  { id: 'amoled',   label: 'AMOLED',     labelKey: 'settings.background.amoled',   swatch: '#000000' },
  { id: 'dim',      label: 'رمادي',      labelKey: 'settings.background.dim',      swatch: '#141414' },
  { id: 'midnight', label: 'كحلي',       labelKey: 'settings.background.midnight', swatch: '#0b1020' },
];

export const CARD_SIZES = [
  { id: 'small',  label: 'صغير',  labelKey: 'settings.cardSize.small' },
  { id: 'medium', label: 'متوسط', labelKey: 'settings.cardSize.medium' },
  { id: 'large',  label: 'كبير',  labelKey: 'settings.cardSize.large' },
];

export const FONT_SIZES = [
  { id: 'sm', label: 'صغير', labelKey: 'settings.fontSize.sm', px: 15 },
  { id: 'md', label: 'عادي', labelKey: 'settings.fontSize.md', px: 16 },
  { id: 'lg', label: 'كبير', labelKey: 'settings.fontSize.lg', px: 17.5 },
];

export const RADII = [
  { id: 'sharp',  label: 'حاد',   labelKey: 'settings.radius.sharp',  rem: '0.4rem' },
  { id: 'normal', label: 'عادي',  labelKey: 'settings.radius.normal', rem: '0.75rem' },
  { id: 'round',  label: 'دائري', labelKey: 'settings.radius.round',  rem: '1.15rem' },
];

export const DEFAULTS = {
  accent: 'red',        // a preset id, or 'custom' for customAccent
  customAccent: '',     // '#rrggbb' exactly as picked
  recentAccents: [],
  background: 'amoled',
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
  { id: 'main',    label: 'الاسم الأشهر',    labelKey: 'settings.titleLang.main' },
  { id: 'english', label: 'الإنجليزي',       labelKey: 'settings.titleLang.english' },
  { id: 'native',  label: 'الياباني الأصلي', labelKey: 'settings.titleLang.native' },
];

export const START_PAGES = [
  { id: 'home',     label: 'الرئيسية', labelKey: 'settings.startPage.home' },
  { id: 'news',     label: 'الأخبار',  labelKey: 'settings.startPage.news' },
  { id: 'discover', label: 'استكشف',   labelKey: 'settings.startPage.discover' },
  { id: 'library',  label: 'المكتبة',  labelKey: 'settings.startPage.library' },
  { id: 'latest',   label: 'الأحدث',   labelKey: 'settings.startPage.latest' },
  { id: 'seasons',  label: 'المواسم',  labelKey: 'settings.startPage.seasons' },
];

export function getAppearance() {
  let saved = getPref(KEY, {}) || {};
  if (typeof saved !== 'object' || Array.isArray(saved)) saved = {};
  // Older builds kept the background in its own key
  if (!saved.background) {
    try { const t = localStorage.getItem('zord_theme'); if (t === 'dim') saved.background = 'dim'; } catch { /* ignore */ }
  }
  const merged = { ...DEFAULTS, ...saved };
  try { merged.background = localStorage.getItem(DEVICE_BG) || 'amoled'; } catch { /* ignore */ }
  return merged;
}

/** The accent as chosen: the preset's colour or the free one. */
export function accentHex(a) {
  const custom = a.accent === 'custom' && normalizeHex(a.customAccent);
  if (custom) return custom;
  return rgbToHex((ACCENTS.find(x => x.id === a.accent) || ACCENTS[0]).rgb.split(' ').map(Number));
}

/**
 * The logo is one red picture on black. A colour matrix sends its red light to
 * the accent and leaves white and black alone, so it stays the same drawing in
 * any colour. On the brand red the original picture shows untouched.
 */
function tintLogo(rgb) {
  const root = document.documentElement;
  const tinted = rgb !== ACCENTS[0].rgb;
  root.classList.toggle('logo-tinted', tinted);
  if (!tinted) return;
  let matrix = document.getElementById('zord-logo-tint-matrix');
  if (!matrix) {
    if (!document.body) return;
    document.body.insertAdjacentHTML('beforeend', '<svg width="0" height="0" style="position:absolute" aria-hidden="true"><filter id="zord-logo-tint" color-interpolation-filters="sRGB"><feColorMatrix id="zord-logo-tint-matrix" type="matrix"/></filter></svg>');
    matrix = document.getElementById('zord-logo-tint-matrix');
  }
  matrix.setAttribute('values', logoTintMatrix(rgb));
}

/** Paints an accent without saving it; used live while the picker is dragged. */
export function paintAccent(accent) {
  const s = document.documentElement.style;
  s.setProperty('--neon-rgb', accent.rgb);
  for (const v of ['--primary', '--ring', '--sidebar-primary', '--sidebar-ring', '--chart-1']) s.setProperty(v, accent.hsl);
  s.setProperty('--primary-foreground', accent.fg);
  s.setProperty('--sidebar-primary-foreground', accent.fg);
  tintLogo(accent.rgb);
}

/** What the launch screen needs before any script has arrived (src/boot/boot.js). */
function keepBootLook(rgb) {
  try {
    localStorage.setItem('zord_boot_look', JSON.stringify({ rgb, matrix: rgb === ACCENTS[0].rgb ? null : logoTintMatrix(rgb) }));
  } catch { /* storage blocked */ }
}

export function applyAppearance(a = getAppearance()) {
  const root = document.documentElement;
  const s = root.style;
  const custom = a.accent === 'custom' && normalizeHex(a.customAccent);
  const accent = custom ? accentFromHex(custom) : ACCENTS.find(x => x.id === a.accent) || ACCENTS[0];
  paintAccent(accent);
  keepBootLook(accent.rgb);
  root.classList.toggle('dim', a.background === 'dim');
  root.classList.toggle('midnight', a.background === 'midnight');
  root.classList.toggle('amoled', a.background === 'amoled');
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
  try { if (patch.background) localStorage.setItem(DEVICE_BG, patch.background); } catch { /* ignore */ }
  setPref(KEY, next);
  try { localStorage.setItem('zord_theme', next.background === 'dim' ? 'dim' : 'dark'); } catch { /* ignore */ }
  applyAppearance(next);
  window.dispatchEvent(new Event(EVENT));
  return next;
}

/** Save a free accent colour and remember it among the recent ones. */
export function setCustomAccent(value) {
  const hex = normalizeHex(value);
  if (!hex) return;
  const { recentAccents } = getAppearance();
  const recent = Array.isArray(recentAccents) ? recentAccents.map(normalizeHex).filter(Boolean) : [];
  setAppearance({ accent: 'custom', customAccent: hex, recentAccents: [hex, ...recent.filter(x => x !== hex)].slice(0, 6) });
}

export function resetAppearance() {
  try { localStorage.removeItem(DEVICE_BG); } catch { /* ignore */ }
  setPref(KEY, { ...DEFAULTS });
  try { localStorage.setItem('zord_theme', 'dark'); } catch { /* ignore */ }
  applyAppearance({ ...DEFAULTS });
  window.dispatchEvent(new Event(EVENT));
}

/** React hook: current appearance, re-renders when it changes. */
export function useAppearance() {
  const [a, setA] = useState(getAppearance);
  useEffect(() => {
    const on = () => setA(getAppearance());
    window.addEventListener(EVENT, on);
    window.addEventListener(PREFS_EVENT, on);
    window.addEventListener('storage', on);
    return () => { window.removeEventListener(EVENT, on); window.removeEventListener(PREFS_EVENT, on); window.removeEventListener('storage', on); };
  }, []);
  return a;
}

/** Responsive grid columns for poster grids, following the card-size setting. */
export function gridColsClass(size) {
  if (size === 'small') return 'grid-cols-4 sm:grid-cols-5 md:grid-cols-6 lg:grid-cols-7 xl:grid-cols-9';
  if (size === 'large') return 'grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6';
  return 'grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 xl:grid-cols-7';
}
