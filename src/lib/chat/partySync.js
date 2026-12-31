// The rules of watching together, free of the browser so they can be tested.
// Everybody holds the same small state: which episode, playing or not, and
// where it was at one moment. Whoever touches the player writes the next one.

/** `rev` counts changes; two made at once are settled by the device's id. */
export const newer = (a, b) => !b || a.rev > b.rev || (a.rev === b.rev && a.by > b.by);
export const sameTurn = (a, b) => !!a && !!b && a.rev === b.rev && a.by === b.by;
export const keyOf = (s) => (s ? `${s.work}:${s.ep}` : '');

/** Where the film should be now. `base` is { pos, t }, t in milliseconds of this device's own clock. */
export const place = (state, base, now) => Math.max(0, base.pos + (state.playing ? ((now - base.t) / 1000) * (state.rate || 1) : 0));

/**
 * What brings a player from `at` to `want`. A small gap closes by playing a
 * touch faster or slower, which nobody hears; a wide one jumps.
 */
export function steer({ at, want, playing, rate = 1 }) {
  const gap = at - want;
  if (!playing) return { seek: Math.abs(gap) > 0.15 ? want : null, rate };
  if (Math.abs(gap) > 1.2) return { seek: want, rate };
  if (Math.abs(gap) < 0.035) return { seek: null, rate };
  const nudge = Math.max(-0.07, Math.min(0.07, gap * 0.5));
  return { seek: null, rate: Math.round((rate * (1 - nudge)) * 1000) / 1000 };
}

/** Is everyone who has the player open ready at this episode? */
export const allReady = (members, key) => members.every((m) => m.blind || (m.ready && m.key === key));
/** One device decides when a shared wait ends: the lowest id, so all agree on who. */
export const leaderOf = (ids) => [...ids].sort()[0];

const SITE = 'https://lordzsx.github.io';
export const inviteLink = ({ chat, work, ep }) => `${SITE}/watch/${encodeURIComponent(work)}/${encodeURIComponent(ep)}?party=${chat}`;
/** { chat, work, ep, title } when a message is an invitation to watch, else null. */
export function readInvite(text) {
  const m = /https:\/\/lordzsx\.github\.io\/watch\/([\w-]{1,40})\/([\d.]{1,8})\?party=([0-9a-f-]{36})\s*$/i.exec(String(text || ''));
  if (!m) return null;
  return { work: m[1], ep: Number(m[2]), chat: m[3], title: text.slice(0, m.index).trim().slice(0, 200) };
}
