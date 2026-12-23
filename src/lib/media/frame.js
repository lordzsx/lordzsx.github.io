export const FRAME_ZOOM_MIN = 1;
export const FRAME_ZOOM_MAX = 2;
export const FRAME_CROP_MAX = 40;

const STORAGE_PREFIX = 'zord_frame_v2:';

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

export function normalizeFrame(value) {
  const source = value && typeof value === 'object' ? value : {};
  const zoom = Number(source.zoom);
  const y = Number(source.y);
  return {
    zoom: clamp(Number.isFinite(zoom) ? zoom : 1, FRAME_ZOOM_MIN, FRAME_ZOOM_MAX),
    y: clamp(Number.isFinite(y) ? y : 0, 0, FRAME_CROP_MAX),
  };
}

/**
 * A source header is measured in CSS pixels, while the frame is persisted as a
 * percentage. Percent keeps the same crop after rotation or a window resize.
 */
export function smartFrame({ offset = 0, height = 0, defaultCrop = 0, zoom = 1.04 } = {}) {
  const measuredHeight = Number(height) > 0 ? Number(height) : 0;
  const header = Number(offset) > 0 ? Number(offset) : 0;
  const crop = measuredHeight > 0 && header > 0
    ? (header / measuredHeight) * 100
    : Number(defaultCrop) || 0;
  return normalizeFrame({ zoom, y: clamp(crop, 0, FRAME_CROP_MAX) });
}

export function effectiveZoom(value) {
  const frame = normalizeFrame(value);
  const required = 1 / Math.max(0.01, 1 - frame.y / 100);
  return Math.max(frame.zoom, required);
}

export function frameStyle(value) {
  const frame = normalizeFrame(value);
  const scale = effectiveZoom(frame);
  return {
    top: '0',
    left: '0',
    width: '100%',
    height: '100%',
    transform: `translateY(-${frame.y * scale}%) scale(${scale})`,
    transformOrigin: 'center top',
  };
}

export function frameStorageKey(url) {
  try {
    return `${STORAGE_PREFIX}${new URL(String(url || '')).hostname.toLowerCase()}`;
  } catch {
    return `${STORAGE_PREFIX}unknown`;
  }
}

export function readStoredFrame(url) {
  if (typeof localStorage === 'undefined') return null;
  try {
    const raw = localStorage.getItem(frameStorageKey(url));
    if (!raw) return null;
    return normalizeFrame(JSON.parse(raw));
  } catch {
    return null;
  }
}

export function writeStoredFrame(url, value) {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(frameStorageKey(url), JSON.stringify(normalizeFrame(value)));
  } catch { /* storage may be unavailable in private mode */ }
}
