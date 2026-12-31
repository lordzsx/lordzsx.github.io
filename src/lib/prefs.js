import { scopedMigrate } from './accountScope';
import { getCurrentUserId, getPreference, getAllPreferences, setPreference } from './userStore';

/**
 * Account-scoped preferences.
 *
 * Every setting is written to a per-account local slot immediately (so the UI
 * can react without waiting for the network) and mirrored to the signed-in
 * account's UserPreferences row. New devices hydrate from the account before
 * the first page paints its settings.
 */
const PREFIX = 'zord_pref';
const CLOUD_PREFIX = 'app_setting';
export const PREFS_EVENT = 'zord_pref_changed';

// Old flat keys are only a migration source. Never read one directly after
// this module has claimed it for an account.
export const LEGACY_KEYS = {
  appearance: 'zord_appearance',
  quality: 'zord_quality',
  autoplay: 'zord_autoplay',
  autoskip: 'zord_autoskip',
  theater: 'zord_player_theater',
  signs: 'zord_player_signs',
  signPlacement: 'zord_player_sign_place',
  subSize: 'zord_sub_size',
  subColor: 'zord_sub_color',
  subBg: 'zord_sub_bg',
  subBgOpacity: 'zord_sub_bg_opacity',
  subStyle: 'zord_sub_style',
  subLang: 'zord_sub_lang',
  subDelay: 'zord_sub_delay',
  speed: 'zord_speed',
  aspect: 'zord_aspect',
  ambient: 'zord_ambient',
  volume: 'zord_volume',
  brightness: 'zord_brightness',
  mangaMode: 'zord_manga_mode',
  mangaFlip: 'zord_manga_flip',
  readerMode: 'zord_reader_mode',
  readerRtl: 'zord_reader_rtl',
  mangaBg: 'zord_manga_bg',
  dataSaver: 'zord_data_saver',
  autolock: 'zord_autolock',
  libSort: 'zord_lib_sort',
  recentSearches: 'zord_recent_searches',
  epSort: 'zord_ep_sort',
  epPageSize: 'zord_ep_page_size',
  epView: 'zord_ep_view',
  focusOffset: 'zord_focus_offset',
  chLang: 'zord_ch_lang',
  // Scoped feature settings (their cloud key is app_setting.<raw key>).
  zord_player_shortcuts_v1: 'zord_player_shortcuts_v1',
  zord_player_gestures_v1: 'zord_player_gestures_v1',
  zord_ep_sort: 'zord_ep_sort',
  zord_ep_page_size: 'zord_ep_page_size',
  zord_ep_view: 'zord_ep_view',
  zord_lib_sort: 'zord_lib_sort',
  zord_focus_offset: 'zord_focus_offset',
  zord_reader_spread: 'zord_reader_spread',
  zord_reader_fit: 'zord_reader_fit',
  zord_reader_gap: 'zord_reader_gap',
  zord_reader_brightness: 'zord_reader_brightness',
  zord_reader_warmth: 'zord_reader_warmth',
  zord_reader_crop: 'zord_reader_crop',
  zord_reader_skipnon: 'zord_reader_skipnon',
  zord_reader_chain: 'zord_reader_chain',
  zord_reader_autospeed: 'zord_reader_autospeed',
  zord_reader_vzoom: 'zord_reader_vzoom',
  zord_tr_plate: 'zord_tr_plate',
  zord_tr_view: 'zord_tr_view',
  chat_pins: 'chat_pins',
  chat_quiet: 'chat_quiet',
  chat_look: 'chat_look',
};

// Choices made on this device whose upload has not finished. The background
// sync must not put the older account value back over them.
const localWrites = new Map(); // key -> { at, pending }
// Survives closing the app, so an upload that never finished is retried
// instead of being overwritten by the older account value.
const dirtyKey = (key) => scopedMigrate(`zord_dirty_${key}`);
const isDirty = (key) => { try { return localStorage.getItem(dirtyKey(key)) != null; } catch { return false; } };
function trackWrite(key, upload) {
  const flag = dirtyKey(key);
  const stamp = `${Date.now()}-${Math.random()}`;
  try { localStorage.setItem(flag, stamp); } catch { /* ignore */ }
  Promise.resolve(upload).then((ok) => {
    if (ok !== false && localStorage.getItem(flag) === stamp) localStorage.removeItem(flag);
  }).catch(() => {});
  const entry = { at: Date.now(), pending: true };
  localWrites.set(key, entry);
  Promise.resolve(upload).catch(() => {}).finally(() => { entry.pending = false; entry.at = Date.now(); });
}
const changedSince = (key, time) => {
  const entry = localWrites.get(key);
  return !!entry && (entry.pending || entry.at >= time);
};

const localKey = (key) => scopedMigrate(`${PREFIX}_${key}`);

function parse(raw) {
  if (raw == null) return undefined;
  try { return JSON.parse(raw); } catch { return raw; }
}

function coerceLegacy(raw, fallback) {
  if (raw == null) return undefined;
  if (typeof fallback === 'boolean') return raw !== 'false';
  if (typeof fallback === 'number') {
    const n = Number(raw);
    return Number.isFinite(n) ? n : fallback;
  }
  if (fallback && typeof fallback === 'object') return parse(raw);
  return raw;
}

/** Synchronous read of the current account's saved value. */
export function getPref(key, fallback) {
  try {
    const raw = localStorage.getItem(localKey(key));
    if (raw != null) return parse(raw);
    const legacy = LEGACY_KEYS[key];
    if (legacy) {
      const old = localStorage.getItem(scopedMigrate(legacy)) ?? localStorage.getItem(legacy);
      if (old != null) {
        const value = coerceLegacy(old, fallback);
        localStorage.setItem(localKey(key), JSON.stringify(value));
        try { localStorage.removeItem(scopedMigrate(legacy)); localStorage.removeItem(legacy); } catch { /* ignore */ }
        return value;
      }
    }
  } catch { /* storage full/unavailable */ }
  return fallback;
}

/** Write locally, then mirror to the signed-in account. */
export function setPref(key, value) {
  try { localStorage.setItem(localKey(key), JSON.stringify(value)); } catch { /* storage full */ }
  window.dispatchEvent(new CustomEvent(PREFS_EVENT, { detail: { key, value } }));
  if (getCurrentUserId()) trackWrite(key, setPreference(`${CLOUD_PREFIX}.${key}`, JSON.stringify(value)));
  return value;
}

/** Read a pref that is scoped to a work/row rather than the whole account. */
export function getScopedPref(key, fallback, legacyKey = '') {
  try {
    const raw = localStorage.getItem(scopedMigrate(`${PREFIX}_${key}`));
    if (raw != null) return parse(raw);
    if (legacyKey) {
      const old = localStorage.getItem(scopedMigrate(legacyKey));
      if (old != null) {
        const value = coerceLegacy(old, fallback);
        localStorage.setItem(scopedMigrate(`${PREFIX}_${key}`), JSON.stringify(value));
        localStorage.removeItem(scopedMigrate(legacyKey));
        return value;
      }
    }
  } catch { /* storage full/unavailable */ }
  return fallback;
}

export function setScopedPref(key, value) {
  try { localStorage.setItem(scopedMigrate(`${PREFIX}_${key}`), JSON.stringify(value)); } catch { /* ignore */ }
  window.dispatchEvent(new CustomEvent(PREFS_EVENT, { detail: { key, value } }));
  if (getCurrentUserId()) trackWrite(key, setPreference(`${CLOUD_PREFIX}.${key}`, JSON.stringify(value)));
  return value;
}

/**
 * Pull every known setting from the account. Missing cloud values are seeded
 * from this device's local value, so the first sign-in keeps the current
 * choices instead of resetting them.
 */
export async function hydratePrefsFromAccount(keys = Object.keys(LEGACY_KEYS)) {
  const account = getCurrentUserId();
  if (!account) return;
  const startedAt = Date.now();
  const all = await getAllPreferences();
  const cloudFor = async (key) => (
    all ? all[`${CLOUD_PREFIX}.${key}`] ?? null : getPreference(`${CLOUD_PREFIX}.${key}`, null)
  );
  await Promise.all(keys.map(async (key) => {
    try {
      const cloud = await cloudFor(key);
      // The account was switched, or the setting changed here, meanwhile.
      if (getCurrentUserId() !== account || changedSince(key, startedAt)) return;
      if (isDirty(key)) {
        trackWrite(key, setPreference(`${CLOUD_PREFIX}.${key}`, JSON.stringify(getPref(key, undefined))));
      } else if (cloud != null) {
        const value = parse(cloud);
        if (JSON.stringify(getPref(key, undefined)) === JSON.stringify(value)) return;
        try { localStorage.setItem(localKey(key), JSON.stringify(value)); } catch { /* ignore */ }
        window.dispatchEvent(new CustomEvent(PREFS_EVENT, { detail: { key, value } }));
      } else {
        const local = getPref(key, undefined);
        if (local !== undefined) await setPreference(`${CLOUD_PREFIX}.${key}`, JSON.stringify(local));
      }
    } catch { /* best-effort sync */ }
  }));
}
