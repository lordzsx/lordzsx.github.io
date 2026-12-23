/**
 * Single source of truth for the desktop player controls.
 *
 * Shortcut keys are stored as normalized strings (Space, ArrowLeft, k, [, +)
 * so the player, the shortcuts hub and the settings page always agree. Mouse
 * gesture toggles live next to them because both are desktop-only affordances.
 */
// Account-scoped local storage without importing prefs (this module is also
// loaded by node:test, where the browser-only auth client is unavailable).
function accountId() {
  try {
    for (let i = 0; i < localStorage.length; i += 1) {
      const key = localStorage.key(i);
      if (!key || !/^sb-.*-auth-token$/.test(key)) continue;
      const value = JSON.parse(localStorage.getItem(key) || 'null');
      const id = value?.user?.id || value?.currentSession?.user?.id;
      if (id) return id;
    }
  } catch { /* guest */ }
  return null;
}
function scopedRead(key, fallback) {
  try {
    const id = accountId();
    const scoped = (name) => (id ? `${name}::acct_${id}` : name);
    const raw = localStorage.getItem(scoped(`zord_pref_${key}`))
      ?? localStorage.getItem(scoped(key))
      ?? localStorage.getItem(key);
    return raw === null ? fallback : JSON.parse(raw);
  } catch { return fallback; }
}
function scopedWrite(key, value) {
  try {
    const id = accountId();
    const name = `zord_pref_${key}`;
    localStorage.setItem(id ? `${name}::acct_${id}` : name, JSON.stringify(value));
  } catch { /* ignore */ }
  // Mirror global shortcut/gesture settings to the signed-in account.
  import('./prefs').then((p) => p.setScopedPref(key, value)).catch(() => {});
}

export const SHORTCUT_GROUPS = [
  { id: 'playback', label: { ar: 'التشغيل والتوقيت', en: 'Playback & timing' } },
  { id: 'subtitles', label: { ar: 'الترجمة والـ AI', en: 'Subtitles & AI' } },
  { id: 'mouse', label: { ar: 'الماوس والإيماءات', en: 'Mouse & gestures' } },
  { id: 'screen', label: { ar: 'الشاشة والتنقل', en: 'Screen & navigation' } },
];

export const SHORTCUT_ACTIONS = [
  { id: 'playPause', group: 'playback', keys: ['Space', 'k'], label: { ar: 'تشغيل / إيقاف مؤقت', en: 'Play / pause' } },
  { id: 'seekBack', group: 'playback', keys: ['ArrowLeft'], label: { ar: 'تأخير 5 ثوانٍ (Shift 15 / Ctrl 1)', en: 'Back 5s (Shift 15 / Ctrl 1)' } },
  { id: 'seekForward', group: 'playback', keys: ['ArrowRight'], label: { ar: 'تقديم 5 ثوانٍ (Shift 15 / Ctrl 1)', en: 'Forward 5s (Shift 15 / Ctrl 1)' } },
  { id: 'jumpBack', group: 'playback', keys: ['j'], label: { ar: 'تأخير 10 ثوانٍ', en: 'Back 10s' } },
  { id: 'jumpForward', group: 'playback', keys: ['l'], label: { ar: 'تقديم 10 ثوانٍ', en: 'Forward 10s' } },
  { id: 'frameBack', group: 'playback', keys: [','], label: { ar: 'إطار للخلف (عند الإيقاف)', en: 'Previous frame (paused)' } },
  { id: 'frameForward', group: 'playback', keys: ['.'], label: { ar: 'إطار للأمام (عند الإيقاف)', en: 'Next frame (paused)' } },
  { id: 'skipIntro', group: 'playback', keys: ['s'], label: { ar: 'تخطي البداية', en: 'Skip intro' } },
  { id: 'toggleSubLang', group: 'subtitles', keys: ['v'], label: { ar: 'تبديل العربية AI / English', en: 'Toggle Arabic AI / English' } },
  { id: 'toggleSubs', group: 'subtitles', keys: ['c'], label: { ar: 'إظهار / إخفاء الترجمة', en: 'Show / hide subtitles' } },
  { id: 'subSizeUp', group: 'subtitles', keys: ['+', '='], label: { ar: 'تكبير خط الترجمة', en: 'Subtitle font bigger' } },
  { id: 'subSizeDown', group: 'subtitles', keys: ['-'], label: { ar: 'تصغير خط الترجمة', en: 'Subtitle font smaller' } },
  { id: 'subDelayDown', group: 'subtitles', keys: ['['], label: { ar: 'تقديم التوقيت 0.1 ث', en: 'Subtitle earlier 0.1s' } },
  { id: 'subDelayUp', group: 'subtitles', keys: [']'], label: { ar: 'تأخير التوقيت 0.1 ث', en: 'Subtitle later 0.1s' } },
  { id: 'volumeUp', group: 'screen', keys: ['ArrowUp'], label: { ar: 'رفع الصوت 5%', en: 'Volume +5%' } },
  { id: 'volumeDown', group: 'screen', keys: ['ArrowDown'], label: { ar: 'خفض الصوت 5%', en: 'Volume -5%' } },
  { id: 'mute', group: 'screen', keys: ['m'], label: { ar: 'كتم الصوت', en: 'Mute' } },
  { id: 'fullscreen', group: 'screen', keys: ['f'], label: { ar: 'ملء الشاشة', en: 'Fullscreen' } },
  { id: 'theater', group: 'screen', keys: ['t'], label: { ar: 'وضع السينما', en: 'Theater mode' } },
  { id: 'pip', group: 'screen', keys: ['i'], label: { ar: 'صورة داخل صورة', en: 'Picture in picture' } },
  { id: 'nextEpisode', group: 'screen', keys: ['n'], label: { ar: 'الحلقة التالية', en: 'Next episode' } },
  { id: 'prevEpisode', group: 'screen', keys: ['p'], label: { ar: 'الحلقة السابقة', en: 'Previous episode' } },
];

const STORE_KEY = 'zord_player_shortcuts_v1';
const GESTURE_KEY = 'zord_player_gestures_v1';
const CHANGE_EVENT = 'zord-shortcuts-changed';

export const GESTURE_OPTIONS = [
  { id: 'holdSpeed', label: { ar: 'التسريع بالضغط المطول (2x)', en: 'Hold to speed up (2x)' } },
  { id: 'wheelVolume', label: { ar: 'التحكم بالصوت عبر عجلة الماوس', en: 'Volume with mouse wheel' } },
  { id: 'horizontalSeek', label: { ar: 'التمرير الأفقي للتقديم/التأخير', en: 'Horizontal scroll to seek' } },
  { id: 'contextMenu', label: { ar: 'قائمة الكليك يمين المخصصة', en: 'Custom right-click menu' } },
];

export const DEFAULT_SHORTCUTS = Object.fromEntries(
  SHORTCUT_ACTIONS.map(a => [a.id, [...a.keys]]),
);

export const DEFAULT_GESTURES = {
  holdSpeed: true,
  wheelVolume: true,
  horizontalSeek: true,
  contextMenu: true,
};

export function normalizeKey(eventOrKey) {
  const key = typeof eventOrKey === 'string' ? eventOrKey : eventOrKey?.key;
  if (!key) return '';
  if (key === ' ') return 'Space';
  if (key === 'Esc') return 'Escape';
  if (key.length === 1) return key.toLowerCase();
  return key;
}

export function keyLabel(key) {
  if (key === 'Space') return 'Space';
  if (key === 'ArrowLeft') return '←';
  if (key === 'ArrowRight') return '→';
  if (key === 'ArrowUp') return '↑';
  if (key === 'ArrowDown') return '↓';
  if (key === 'Escape') return 'Esc';
  if (key === '+') return '+';
  return key.length === 1 ? key.toUpperCase() : key;
}

export function getShortcuts() {
  try {
    const saved = scopedRead(STORE_KEY, null);
    if (!saved || typeof saved !== 'object') return { ...DEFAULT_SHORTCUTS };
    const merged = { ...DEFAULT_SHORTCUTS };
    for (const action of SHORTCUT_ACTIONS) {
      const value = saved[action.id];
      if (Array.isArray(value) && value.length) merged[action.id] = value.map(normalizeKey).filter(Boolean);
    }
    return merged;
  } catch {
    return { ...DEFAULT_SHORTCUTS };
  }
}

export function saveShortcuts(map) {
  scopedWrite(STORE_KEY, map);
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

export function setShortcut(actionId, key) {
  const map = getShortcuts();
  const normalized = normalizeKey(key);
  // A key can only drive one action; remove it from every other binding first.
  for (const id of Object.keys(map)) {
    if (id !== actionId) map[id] = map[id].filter(k => k !== normalized);
  }
  map[actionId] = [normalized];
  saveShortcuts(map);
  return map;
}

export function resetShortcuts() {
  scopedWrite(STORE_KEY, { ...DEFAULT_SHORTCUTS });
  window.dispatchEvent(new Event(CHANGE_EVENT));
  return { ...DEFAULT_SHORTCUTS };
}

export function matchesShortcut(event, actionId, map = getShortcuts()) {
  const key = normalizeKey(event);
  return (map[actionId] || []).includes(key);
}

export function shortcutLabel(actionId, map = getShortcuts()) {
  const action = SHORTCUT_ACTIONS.find(a => a.id === actionId);
  const keys = map[actionId] || action?.keys || [];
  return keys.map(keyLabel).join(' / ');
}

export function getGesturePrefs() {
  try {
    const saved = scopedRead(GESTURE_KEY, null);
    return { ...DEFAULT_GESTURES, ...(saved && typeof saved === 'object' ? saved : {}) };
  } catch {
    return { ...DEFAULT_GESTURES };
  }
}

export function setGesturePref(id, value) {
  const prefs = { ...getGesturePrefs(), [id]: !!value };
  scopedWrite(GESTURE_KEY, prefs);
  window.dispatchEvent(new Event(CHANGE_EVENT));
  return prefs;
}

export function subscribeShortcuts(handler) {
  window.addEventListener(CHANGE_EVENT, handler);
  window.addEventListener('storage', handler);
  return () => {
    window.removeEventListener(CHANGE_EVENT, handler);
    window.removeEventListener('storage', handler);
  };
}

export function openShortcutsHub() {
  window.dispatchEvent(new Event('zord-open-shortcuts'));
}
