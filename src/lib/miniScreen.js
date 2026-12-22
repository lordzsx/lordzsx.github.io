const OPEN_EVENT = 'zord:mini-screen:open';
let fullscreenRequest = 0;
let fullscreenOwned = false;

/**
 * Ask the browser for site-wide fullscreen while the open click still counts
 * as a user gesture. The whole document is used (not the <video>) so the tab
 * strip and movable window chrome disappear; the fixed overlay still fills
 * the viewport when the browser refuses.
 */
export function enterMiniScreenFullscreen() {
  if (typeof document === 'undefined' || !document.documentElement?.requestFullscreen) return;
  if (document.fullscreenElement) return;
  const id = ++fullscreenRequest;
  try {
    const request = document.documentElement.requestFullscreen({ navigationUI: 'hide' });
    request?.then?.(() => {
      if (id !== fullscreenRequest) {
        document.exitFullscreen?.().catch(() => {});
        return;
      }
      fullscreenOwned = true;
    }).catch(() => {});
  } catch { /* unsupported */ }
}

export function exitMiniScreenFullscreen() {
  fullscreenRequest += 1;
  if (!fullscreenOwned) return;
  fullscreenOwned = false;
  if (typeof document !== 'undefined' && document.fullscreenElement) {
    document.exitFullscreen?.().catch(() => {});
  }
}

/** Open the global floating mini-screen. Only external http(s) URLs are allowed. */
function emit(detail) {
  if (typeof window === 'undefined') return false;
  window.dispatchEvent(new CustomEvent(OPEN_EVENT, { detail }));
  return true;
}

/** Open an external site in the iframe-backed mini-screen. */
export function openMiniScreen(payload) {
  const url = safeMiniScreenUrl(payload?.url);
  if (!url) return false;
  enterMiniScreenFullscreen();
  return emit({ ...payload, mode: 'iframe', url });
}

/** Open extracted video/HLS media natively — no iframe, no re-buffering UI. */
export function openMiniPlayer(payload) {
  const url = safeMediaUrl(payload?.media?.url);
  if (!url) return false;
  enterMiniScreenFullscreen();
  return emit({ ...payload, mode: 'video', media: { ...payload.media, url } });
}

/** Open extracted manga pages natively in a compact reader. */
export function openMiniReader(payload) {
  const pages = (Array.isArray(payload?.pages) ? payload.pages : []).filter(safeImageUrl);
  if (!pages.length) return false;
  enterMiniScreenFullscreen();
  return emit({ ...payload, mode: 'reader', pages });
}

function safeMediaUrl(value) {
  try {
    const url = new URL(String(value || ''), window.location.href);
    return ['http:', 'https:', 'blob:'].includes(url.protocol) ? url.href : null;
  } catch {
    return null;
  }
}

function safeImageUrl(value) {
  try {
    const url = new URL(String(value || ''), window.location.href);
    return ['http:', 'https:', 'blob:', 'data:'].includes(url.protocol) ? url.href : null;
  } catch {
    return null;
  }
}

export function onMiniScreenOpen(handler) {
  if (typeof window === 'undefined') return () => {};
  const listener = (event) => handler(event.detail);
  window.addEventListener(OPEN_EVENT, listener);
  return () => window.removeEventListener(OPEN_EVENT, listener);
}

/**
 * A mini-screen iframe must never point back at My Zord itself: with
 * allow-scripts + allow-same-origin a same-origin page could escape the
 * sandbox. External http(s) only.
 */
export function safeMiniScreenUrl(value) {
  try {
    const url = new URL(String(value || ''), window.location.href);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
    if (url.origin === window.location.origin) return null;
    return url.href;
  } catch {
    return null;
  }
}

export function miniScreenOrigin(value) {
  try {
    const url = new URL(String(value || ''));
    return url.origin;
  } catch {
    return '';
  }
}
