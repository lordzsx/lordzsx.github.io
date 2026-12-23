const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL;
const ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY;
const MD_COVER_RE = /^https:\/\/uploads\.mangadex\.org\//i;

/**
 * MangaDex's image CDN rejects browser hotlinks from some networks. Fetch the
 * cover through the existing read-only image relay as a blob, then show that
 * local object URL. Returns null when the relay is unavailable so callers can
 * keep walking their normal fallback chain.
 */
export async function mangadexCoverObjectUrl(url) {
  if (!SUPABASE_URL || !ANON_KEY || !MD_COVER_RE.test(String(url || ''))) return null;
  try {
    const res = await fetch(`${SUPABASE_URL}/functions/v1/img?u=${encodeURIComponent(url)}`, {
      headers: { apikey: ANON_KEY, Authorization: `Bearer ${ANON_KEY}` },
    });
    if (!res.ok) return null;
    const blob = await res.blob();
    return blob.size ? URL.createObjectURL(blob) : null;
  } catch {
    return null;
  }
}
