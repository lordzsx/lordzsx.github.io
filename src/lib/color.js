// Colour maths for the free accent colour (Settings → Appearance).
const clamp = (n, min, max) => Math.min(max, Math.max(min, n));

/** '#abc', 'abc' or '#aabbcc' → '#aabbcc'; anything else → null. */
export function normalizeHex(value) {
  let hex = String(value ?? '').trim().replace(/^#/, '').toLowerCase();
  if (/^[0-9a-f]{3}$/.test(hex)) hex = [...hex].map((c) => c + c).join('');
  return /^[0-9a-f]{6}$/.test(hex) ? `#${hex}` : null;
}

export function hexToRgb(hex) {
  const n = parseInt(normalizeHex(hex).slice(1), 16);
  return [n >> 16, (n >> 8) & 255, n & 255];
}

export function rgbToHex(rgb) {
  return `#${rgb.map((v) => clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0')).join('')}`;
}

function hueOf(r, g, b, max, delta) {
  if (!delta) return 0;
  const h = max === r ? ((g - b) / delta) % 6 : max === g ? (b - r) / delta + 2 : (r - g) / delta + 4;
  return (h * 60 + 360) % 360;
}

/** hue 0-360, saturation and value 0-1 */
export function hexToHsv(hex) {
  const [r, g, b] = hexToRgb(hex).map((v) => v / 255);
  const max = Math.max(r, g, b);
  const delta = max - Math.min(r, g, b);
  return { h: hueOf(r, g, b, max, delta), s: max ? delta / max : 0, v: max };
}

export function hsvToHex({ h, s, v }) {
  const f = (n) => {
    const k = (n + h / 60) % 6;
    return 255 * (v - v * s * Math.max(0, Math.min(k, 4 - k, 1)));
  };
  return rgbToHex([f(5), f(3), f(1)]);
}

/** hue 0-360, saturation and lightness 0-100 */
export function hexToHsl(hex) {
  const [r, g, b] = hexToRgb(hex).map((v) => v / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const delta = max - min;
  const s = delta ? delta / (1 - Math.abs(2 * l - 1)) : 0;
  return { h: hueOf(r, g, b, max, delta), s: s * 100, l: l * 100 };
}

function luminance(hex) {
  const [r, g, b] = hexToRgb(hex).map((v) => {
    const c = v / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrast(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

// The accent is also used for text and icons on the app's dark surfaces, so a
// very dark choice is mixed with white until it reads on the lightest of them.
const SURFACE = '#1f1f1f';
const MIN_CONTRAST = 3;

export function readableAccent(hex) {
  const base = hexToRgb(hex);
  for (let mix = 0; mix <= 1; mix += 0.04) {
    const out = rgbToHex(base.map((v) => v + (255 - v) * mix));
    if (contrast(out, SURFACE) >= MIN_CONTRAST) return out;
  }
  return '#ffffff';
}

/** The CSS variable values for any accent colour. */
export function accentFromHex(value) {
  const hex = readableAccent(value);
  const { h, s, l } = hexToHsl(hex);
  return {
    hex,
    rgb: hexToRgb(hex).join(' '),
    hsl: `${h.toFixed(1)} ${s.toFixed(1)}% ${l.toFixed(1)}%`,
    fg: contrast(hex, '#000000') >= contrast(hex, '#ffffff') ? '0 0% 0%' : '0 0% 100%',
  };
}

/** feColorMatrix values that turn the red logo into this accent ("r g b"). */
export function logoTintMatrix(rgb) {
  const rows = String(rgb).trim().split(/\s+/).map((v) => {
    const c = Math.min(1, Number(v) / 255);
    const rest = 1 - c;
    return [c, rest * 0.3, rest * 0.7, 0, 0].map((n) => +n.toFixed(4)).join(' ');
  });
  return [...rows, '0 0 0 1 0'].join(' ');
}
