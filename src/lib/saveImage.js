// Save an image to the device for real (not just open it in a new tab).
const URL_ = import.meta.env.VITE_SUPABASE_URL;
const ANON = import.meta.env.VITE_SUPABASE_ANON_KEY;

async function getBlob(url) {
  try {
    const r = await fetch(url, { mode: 'cors' });
    if (r.ok) return await r.blob();
  } catch { /* cross-origin blocked: use the relay */ }
  const r = await fetch(`${URL_}/functions/v1/img?u=${encodeURIComponent(url)}`, { headers: { apikey: ANON, Authorization: `Bearer ${ANON}` } });
  if (!r.ok) throw new Error('img');
  return r.blob();
}

export async function saveImage(url, name = 'image') {
  const blob = await getBlob(url);
  const ext = (blob.type.split('/')[1] || 'jpg').replace('jpeg', 'jpg');
  const file = `${String(name).replace(/[^\w؀-ۿ -]+/g, '').trim().slice(0, 60) || 'image'}.${ext}`;
  // Android / iOS: the share sheet offers "Save image" (gallery).
  try {
    const f = new File([blob], file, { type: blob.type || 'image/jpeg' });
    if (navigator.canShare?.({ files: [f] }) && /Android|iPhone|iPad/i.test(navigator.userAgent)) {
      await navigator.share({ files: [f] });
      return true;
    }
  } catch (e) { if (e?.name === 'AbortError') return false; }
  const href = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = href; a.download = file;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(href), 4000);
  return true;
}
