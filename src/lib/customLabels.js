/**
 * customLabels.js — per-work labels chosen by the reader for a specific
 * chapter/episode (e.g. "Trailer", "Season 3 finale", "Hiatus note").
 *
 * The verified automatic labels in releaseLabels.js still provide the
 * defaults. A custom label only overrides the row it was attached to, is
 * stored per account, and is deliberately capped to a short plain-text value
 * so it can never break the row layout.
 */
import { scopedMigrate } from './accountScope.js';
import { MAX_LABEL_LENGTH, normalizeCustomLabel, customLabelObject, mergeLabelMaps } from './customLabelsCore.js';

export { MAX_LABEL_LENGTH, normalizeCustomLabel, mergeLabelMaps };
export const LABELS_EVENT = 'zord_labels_changed';

const storageKey = (unit, workKey) => scopedMigrate(`zord_custom_labels_${unit}_${String(workKey || 'none')}`);

function readAll(unit, workKey) {
  try {
    const raw = JSON.parse(localStorage.getItem(storageKey(unit, workKey)) || '{}');
    return raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  } catch {
    return {};
  }
}

function writeAll(unit, workKey, value) {
  try {
    localStorage.setItem(storageKey(unit, workKey), JSON.stringify(value));
  } catch { /* storage full/blocked — the label is optional */ }
  try {
    window.dispatchEvent(new CustomEvent(LABELS_EVENT, { detail: { unit, workKey: String(workKey || '') } }));
  } catch { /* ignore */ }
}

/** Map of chapter/episode number -> custom label object. */
export function getCustomLabelMap(unit, workKey) {
  const out = new Map();
  for (const [number, text] of Object.entries(readAll(unit, workKey))) {
    const clean = normalizeCustomLabel(text);
    if (number !== '' && clean) out.set(String(number), customLabelObject(clean));
  }
  return out;
}

/** Text for one number, or '' when it has no custom label. */
export function getCustomLabelText(unit, workKey, number) {
  const clean = normalizeCustomLabel(readAll(unit, workKey)[String(number)]);
  return clean;
}

/** Set/replace a custom label. Returns the cleaned text, or '' if invalid. */
export function setCustomLabel(unit, workKey, number, text) {
  const value = normalizeCustomLabel(text);
  if (number === null || number === undefined || number === '' || !value) return '';
  const all = readAll(unit, workKey);
  all[String(number)] = value;
  writeAll(unit, workKey, all);
  return value;
}

/** Remove one custom label (the automatic label becomes visible again). */
export function removeCustomLabel(unit, workKey, number) {
  const all = readAll(unit, workKey);
  if (!(String(number) in all)) return;
  delete all[String(number)];
  writeAll(unit, workKey, all);
}
