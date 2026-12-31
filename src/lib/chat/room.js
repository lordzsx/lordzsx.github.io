// The live room of one chat: typing, who is here, calls and watching together
// all speak on the one private channel chat:<id>. The server lets a device join
// a channel once, so everybody who needs it shares this one and the last to
// leave closes it.
import * as api from './api';

const rooms = new Map();

function build(chat, me) {
  const r = { chat, users: 0, up: false, ears: new Map(), seen: new Set(), waiting: new Set(), marks: 0 };
  r.channel = api.channel(`chat:${chat}`, { broadcast: { self: false, ack: false }, presence: { key: me } });
  r.channel.on('broadcast', { event: '*' }, ({ event, payload }) => r.ears.get(event)?.forEach((f) => f(payload || {})));
  r.channel.on('presence', { event: 'sync' }, () => { const all = Object.keys(r.channel.presenceState()); r.seen.forEach((f) => f(all)); });
  r.channel.subscribe((status) => {
    r.up = status === 'SUBSCRIBED';
    if (!r.up) return;
    r.waiting.forEach((f) => f()); r.waiting.clear();
    if (r.marks) r.channel.track({}).catch(() => {});
  });
  return r;
}

/** Enter a chat's room. Every caller gets its own handle and must close it. */
export function openRoom(chat, me) {
  let r = rooms.get(chat);
  if (!r) { r = build(chat, me); rooms.set(chat, r); }
  r.users += 1;
  clearTimeout(r.bye);
  const offs = [];
  let marked = false; let closed = false;
  return {
    on(event, handler) {
      if (!r.ears.has(event)) r.ears.set(event, new Set());
      const f = (p) => handler(p); // the same handler may listen twice
      r.ears.get(event).add(f);
      offs.push(() => r.ears.get(event).delete(f));
    },
    onHere(handler) { r.seen.add(handler); offs.push(() => r.seen.delete(handler)); handler(Object.keys(r.channel.presenceState?.() || {})); },
    /** Tell the others I am looking at this chat. */
    markHere() { if (marked) return; marked = true; r.marks += 1; if (r.up && r.marks === 1) r.channel.track({}).catch(() => {}); },
    markAway() { if (!marked) return; marked = false; r.marks -= 1; if (r.up && !r.marks) r.channel.untrack().catch(() => {}); },
    send(event, payload) { if (r.up && !closed) r.channel.send({ type: 'broadcast', event, payload }); return r.up; },
    whenUp: (ms = 12000) => (r.up ? Promise.resolve() : new Promise((resolve, reject) => {
      const t = setTimeout(() => { r.waiting.delete(go); reject(new Error('lost')); }, ms);
      const go = () => { clearTimeout(t); resolve(); };
      r.waiting.add(go);
    })),
    close() {
      if (closed) return;
      closed = true;
      offs.forEach((f) => f());
      if (marked) { r.marks -= 1; if (!r.marks && r.up) r.channel.untrack().catch(() => {}); }
      r.users -= 1;
      // A page change often comes straight back to the same chat.
      if (!r.users) r.bye = setTimeout(() => { if (r.users) return; rooms.delete(chat); api.dropChannel(r.channel); }, 1500);
    },
  };
}
