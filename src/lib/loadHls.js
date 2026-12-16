// hls.js is ~600 KB: load it only when an HLS (.m3u8) stream is actually played,
// instead of with every work page.
let pending = null;
export function loadHls() {
  if (!pending) pending = import('hls.js').then((m) => m.default).catch((e) => { pending = null; throw e; });
  return pending;
}
