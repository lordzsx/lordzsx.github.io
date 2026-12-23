import { getPref } from './prefs';

/**
 * High-Resolution Asset Pipeline
 * Forces highest quality images from Jikan/MAL
 */

/**
 * Get the best available image URL from a Jikan images object
 * Priority: webp large > jpg large > webp > jpg > fallback
 */
export function getBestImage(images, fallback = null) {
  if (!images) return fallback;
  // Data saver (Settings): medium images instead of large ones
  let saver = false;
  try { saver = getPref('dataSaver', false) === true; } catch { /* ignore */ }
  if (saver) {
    const small = images.webp?.image_url || images.jpg?.image_url;
    if (small) return small;
  }

  // Prefer webp large (best quality, modern format)
  if (images.webp?.large_image_url) return images.webp.large_image_url;
  // Then jpg large
  if (images.jpg?.large_image_url) return images.jpg.large_image_url;
  // Then webp medium
  if (images.webp?.image_url) return images.webp.image_url;
  // Then jpg medium
  if (images.jpg?.image_url) return images.jpg.image_url;
  // Then small fallbacks
  if (images.webp?.small_image_url) return images.webp.small_image_url;
  if (images.jpg?.small_image_url) return images.jpg.small_image_url;

  return fallback;
}

/**
 * Upgrade a MAL image URL to the highest resolution variant
 * MAL image pattern: .../images/anime/X/Y.jpg → Y.webp or Y.jpg (large)
 */
export function upgradeImageUrl(url) {
  if (!url) return url;
  // Replace small/medium variants with large
  return url
    .replace(/\/r\/\d+x\d+\//, '/')  // Remove resize prefix
    .replace(/\?s=[a-f0-9]+$/, '')   // Remove hash param
    .replace(/t\.jpg$/, '.jpg')       // Remove thumbnail suffix
    .replace(/l\.jpg$/, '.jpg');      // Normalize
}

/**
 * Get character image at best resolution
 */
export function getCharacterImage(images, fallback = null) {
  if (!images) return fallback;
  if (images.webp?.image_url) return images.webp.image_url;
  if (images.jpg?.image_url) return images.jpg.image_url;
  return fallback;
}