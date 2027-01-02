/* Starred messages, kept on this device for each account. */
const key = (me) => `zord-stars:${me}`;
export const readStars = (me) => { try { return JSON.parse(localStorage.getItem(key(me))) || []; } catch { return []; } };
export function toggleStar(me, msg) {
  const list = readStars(me);
  const had = list.some((s) => s.id === msg.id);
  const next = had ? list.filter((s) => s.id !== msg.id) : [{ id: msg.id, chat: msg.chat_id, text: String(msg.body || '').slice(0, 160), who: msg.sender_id, at: msg.created_at }, ...list].slice(0, 200);
  try { localStorage.setItem(key(me), JSON.stringify(next)); } catch { return had; }
  return !had;
}
