// Read / watched marks per work, on this device.
//  anime → zord_watched_<malId> (numbers, shared with the video player)
//  manga → zord_read_<malId>    (chapter numbers as strings, e.g. "12.5")
const key = (type, malId) => (type === 'anime' ? `zord_watched_${malId}` : `zord_read_${malId}`);
export const MARKS_EVENT = 'zord_marks_changed';

export function getMarks(type, malId) {
  try { return new Set((JSON.parse(localStorage.getItem(key(type, malId)) || '[]')).map(String)); } catch { return new Set(); }
}
function save(type, malId, set) {
  const arr = [...set].sort((a, b) => parseFloat(a) - parseFloat(b));
  try { localStorage.setItem(key(type, malId), JSON.stringify(type === 'anime' ? arr.map(Number) : arr)); } catch { /* full */ }
  try { window.dispatchEvent(new CustomEvent(MARKS_EVENT, { detail: { type, malId: String(malId) } })); } catch { /* ignore */ }
}
export function setMark(type, malId, num, on = true) {
  const s = getMarks(type, malId);
  const k = String(num);
  if (on) s.add(k); else s.delete(k);
  save(type, malId, s);
}
export function toggleMark(type, malId, num) {
  const s = getMarks(type, malId);
  setMark(type, malId, num, !s.has(String(num)));
}
/** Mark everything up to and including `num` (e.g. "read up to here"). */
export function markUpTo(type, malId, nums, num) {
  const s = getMarks(type, malId);
  nums.filter(n => parseFloat(n) <= parseFloat(num)).forEach(n => s.add(String(n)));
  save(type, malId, s);
}
