/** Pure helpers for custom chapter/episode labels (no browser storage). */

export const MAX_LABEL_LENGTH = 40;

/** Single-line, trimmed and capped to what a chapter button can show. */
export function normalizeCustomLabel(value) {
  return String(value || '')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_LABEL_LENGTH);
}

export const customLabelObject = (text) => ({
  key: 'custom',
  tone: 'custom',
  custom: true,
  ar: text,
  en: text,
});

/** Merge automatic and custom labels; custom always wins for its own number. */
export function mergeLabelMaps(automatic, custom) {
  const out = new Map(automatic instanceof Map ? automatic : []);
  if (custom instanceof Map) {
    for (const [number, label] of custom) out.set(String(number), label);
  }
  return out;
}
