// Watching together. Everyone plays the episode in their own player, from
// wherever that player gets it; only "play", "stop", "go to 12:40" travels
// between the devices, straight over WebRTC. No picture is ever sent.
import { plainText } from './rich';
import { useSyncExternalStore } from 'react';
import * as api from './api';
import { openMesh } from './peer';
import { allReady, inviteLink, keyOf, leaderOf, newer, place, sameTurn, steer } from './partySync';
import { openRoom } from './room';

const KEPT = 'zord_party';
const BEAT = 4000;
const LONGEST_WAIT = 20000;
const now = () => performance.now();
const NONE = { on: false };

/** @type {any} */
let p = null; // the running party
let shelf = null; // the episode open on this device: { work, ep, title, go }
let screen = null; // its <video>, once there is one: { el, key, stop }
let view = NONE;
let go = (_path) => {}; // opens a page; the host gives it
const subs = new Set();
const show = (patch) => { view = patch === NONE ? NONE : { ...view, ...patch }; subs.forEach((f) => f()); };
export const useParty = () => useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => view);
export const setPartyNavigator = (f) => { go = f; };
export const partyChat = () => p?.chat || null;
const shelfKey = () => (shelf ? `${shelf.work}:${shelf.ep}` : '');

/* ---- members ---- */
function drawMembers() {
  if (!p) return;
  const others = [...p.members.entries()].map(([id, m]) => ({ id, ...m.who, ready: m.ready && m.key === keyOf(p.state), blind: m.blind, up: p.mesh.isUp(id) }));
  show({ members: [{ id: p.id, ...p.who, me: true, ready: mine().ready, blind: mine().blind, up: true }, ...others] });
}
const mine = () => ({ ready: !!p.ready, key: p.follow ? shelfKey() : '', blind: !p.follow || !!p.blind });
const card = () => ({ who: p.who, ...mine(), state: p.state && { ...p.state, pos: place(p.state, p.base, now()) } });
function meet(from, m) {
  if (!m.who || typeof m.who.name !== 'string') return;
  const was = p.members.get(from);
  const who = { user: String(m.who.user || ''), name: m.who.name.slice(0, 40), avatar: /^https:\/\//.test(m.who.avatar || '') ? m.who.avatar : null };
  p.members.set(from, { who, ready: !!m.ready, key: String(m.key || ''), blind: !!m.blind, seen: now() });
  if (!was) { p.mesh.connect(from); if (p.greeted) say({ joined: who.name }); }
  drawMembers();
}
const leads = () => leaderOf([p.id, ...p.members.keys()]) === p.id;

/* ---- the shared state ---- */
/** Take a state in. `late` is how long it was on the way, in seconds. */
function take(state, from) {
  const late = from ? p.mesh.delay(from) : 0;
  const clean = {
    rev: Number(state.rev) || 0, by: String(state.by || ''), work: String(state.work || '').slice(0, 40), ep: Number(state.ep) || 1, title: String(state.title || '').slice(0, 200),
    playing: !!state.playing, wait: !!state.wait, rate: Math.max(0.25, Math.min(4, Number(state.rate) || 1)),
  };
  if (!/^[\w-]+$/.test(clean.work)) return;
  const pos = Math.max(0, Number(state.pos) || 0) + (clean.playing ? late * clean.rate : 0);
  if (!newer(clean, p.state)) {
    // Same moment told again: the leader's word also evens out clocks that drift apart over an hour.
    if (from && sameTurn(clean, p.state) && from === leaderOf([p.id, ...p.members.keys()]) && Math.abs(pos - place(p.state, p.base, now())) > 0.08) p.base = { pos, t: now() };
    return;
  }
  const before = keyOf(p.state);
  if (from) tellDeed(p.state, clean, pos);
  if (clean.wait && !p.state?.wait) p.waitedFrom = now();
  p.state = clean; p.base = { pos, t: now() };
  show({ work: clean.work, ep: clean.ep, title: clean.title, playing: clean.playing, wait: clean.wait });
  if (keyOf(clean) !== before) { p.waitedFrom = now(); p.ready = false; follow(); }
  drive();
  drawMembers();
}
/** Who did what, in a short line over the picture. */
function tellDeed(old, next, pos) {
  if (!old || keyOf(old) !== keyOf(next) || next.wait || old.wait) return;
  const name = p.members.get(next.by)?.who.name;
  if (!name) return;
  const far = Math.abs(pos - place(old, p.base, now())) > 3;
  if (far) say({ name, did: 'seek', at: pos }); else if (old.playing !== next.playing) say({ name, did: next.playing ? 'play' : 'pause' });
}
/** My picture may start a little later or earlier than theirs (another source, another opening): seconds, only here. */
export function shiftMine(by) {
  if (!p) return;
  p.shift = Math.max(-90, Math.min(90, Math.round((p.shift + by) * 10) / 10));
  show({ shift: p.shift });
  drive(true);
}
/** Do not wait any longer for those still loading. */
export function startNow() { if (p?.state?.wait) publish({ playing: true, wait: false }); }
/* Players of other sites cannot be steered, so everybody presses play on the same count. */
const COUNT = 5;
function countDown(left) {
  if (!p) return;
  clearInterval(p.count);
  const run = p; const end = now() + left * 1000;
  const draw = () => {
    if (p !== run) { clearInterval(run.count); return; }
    const n = Math.ceil((end - now()) / 1000);
    if (n !== view.count) show({ count: n > 0 ? n : 0 });
    if (n <= 0) { clearInterval(run.count); setTimeout(() => { if (p === run) show({ count: null }); }, 1600); }
  };
  run.count = setInterval(draw, 100); draw();
}
export function countTogether() {
  if (!p) return;
  const run = p;
  countDown(COUNT);
  p.members.forEach((_, id) => p.mesh.send({ k: 'count', left: Math.max(1, COUNT - p.mesh.delay(id)) }, id));
  // Those whose player does listen start on the same beat.
  if (p.state && !p.state.playing) setTimeout(() => { if (p === run && !p.state.playing) publish({ playing: true, wait: false }); }, COUNT * 1000);
}
/** Something changed on this device: everyone else follows. */
function publish(patch) {
  if (!p) return;
  const pos = patch.pos ?? (p.state ? place(p.state, p.base, now()) : 0);
  const state = { rate: 1, wait: false, playing: false, ...p.state, ...patch, rev: (p.state?.rev || 0) + 1, by: p.id, pos };
  take(state, null);
  p.mesh.send({ k: 'card', ...card() });
}

/* ---- the episode on this device ---- */
/** Open the party's episode here, unless this member went to do something else. */
function follow() {
  if (!p?.state || !p.follow || shelfKey() === keyOf(p.state)) return;
  p.going = keyOf(p.state);
  if (shelf && shelf.work === p.state.work && shelf.go) shelf.go(p.state.ep);
  else go(`/watch/${encodeURIComponent(p.state.work)}/${encodeURIComponent(p.state.ep)}`);
}
/** The player page says which episode it shows. Returns the undo. */
export function openShelf(next) {
  shelf = next;
  const key = shelfKey();
  if (p) {
    if (p.state && key === keyOf(p.state)) { p.follow = true; p.going = ''; show({ away: false }); }
    else if (p.state && p.follow && key !== p.going) {
      // Chosen here, not sent by someone: take the others along.
      publish({ work: next.work, ep: next.ep, title: next.title, pos: 0, playing: false, wait: true });
    }
    p.ready = false; p.blind = false;
    tellCard();
  }
  return () => { if (shelf === next) { shelf = null; if (p) p.ready = false; } };
}
/** The page changed: leaving the title means leaving the shared screen, not the party. */
export function partyRoute(pathname) {
  if (!p?.state) return;
  p.going = ''; // whatever page this is, the way there is over
  const here = pathname.startsWith('/watch/') || pathname.startsWith('/discover/') || pathname.startsWith('/movies/');
  if (here && pathname.split('/').includes(p.state.work)) return;
  if (p.follow) { p.follow = false; p.ready = false; show({ away: true }); tellCard(); }
}
/** Episodes inside another site's player cannot be steered from here. */
export function partyBlind(on) { if (p && p.blind !== on) { p.blind = on; show({ blind: on }); tellCard(); } else if (!p) pendingBlind = on; }
let pendingBlind = false;
export function backToParty() { if (!p?.state) return; p.follow = true; show({ away: false }); follow(); }

/** Hand over the <video> of the open episode. Returns the undo. */
export function watchScreen(el) {
  const v = { el, settled: false, quiet: 0, jump: null, rate: null, good: 0, stall: 0 };
  screen = v;
  const live = () => p && p.follow && p.state && shelfKey() === keyOf(p.state) && v.settled;
  const own = () => now() > v.quiet && !document.hidden && !el.ended && el.readyState >= 2;
  const here = () => Math.max(0, el.currentTime - p.shift); // in the time everybody shares
  const ear = {
    emptied: () => { v.settled = false; setReady(false); },
    play: () => { if (live() && !p.state.playing && own()) publish({ playing: true, wait: false, pos: here() }); },
    pause: () => { if (live() && p.state.playing && own() && !el.seeking) publish({ playing: false, wait: false, pos: here() }); },
    seeking: () => {
      if (!live() || document.hidden) return;
      const to = el.currentTime;
      if (v.jump !== null && Math.abs(to - v.jump) < 0.6) return;
      if (Math.abs(here() - place(p.state, p.base, now())) < 0.5) return;
      publish({ pos: here() });
    },
    seeked: () => { v.jump = null; drive(); },
    ratechange: () => { if (live() && el.playbackRate !== v.rate) { v.rate = el.playbackRate; publish({ rate: el.playbackRate }); } },
    playing: () => { show({ tap: false }); drive(); },
    canplay: () => drive(),
  };
  Object.entries(ear).forEach(([name, f]) => el.addEventListener(name, f));
  drive();
  return () => { Object.entries(ear).forEach(([name, f]) => el.removeEventListener(name, f)); if (screen === v) { screen = null; if (p) setReady(false); } };
}
function setReady(ready) { if (p && p.ready !== ready) { p.ready = ready; tellCard(); drawMembers(); } }
const tellCard = () => { if (p) p.mesh.send({ k: 'card', ...card() }); };

/** Bring this device's player to where the party is. Runs on every change and four times a second. */
function drive(exact = false) {
  if (!p?.state) return;
  const v = screen;
  if (!v || !p.follow || shelfKey() !== keyOf(p.state)) return;
  const { el } = v;
  if (el.readyState < 1) return;
  const { playing } = p.state;
  let want = Math.max(0, place(p.state, p.base, now()) + p.shift);
  if (Number.isFinite(el.duration) && el.duration > 1) want = Math.min(want, el.duration - 0.05);
  const jump = (to) => { v.jump = to; v.quiet = now() + 600; el.currentTime = to; };
  const over = el.ended || (Number.isFinite(el.duration) && want >= el.duration - 0.1);
  const move = steer({ at: el.currentTime, want, playing, rate: p.state.rate });
  if (exact) move.seek = want;
  if ((exact || !el.seeking) && move.seek !== null && !(over && el.ended)) jump(Math.min(want + (playing ? 0.12 : 0), el.duration || want));
  if (el.playbackRate !== move.rate) { v.rate = move.rate; el.playbackRate = move.rate; }
  if (playing && el.paused && !over && !document.hidden) {
    v.quiet = now() + 600;
    el.play()?.then(() => show({ tap: false }), (e) => { if (e?.name === 'NotAllowedError') show({ tap: true }); });
  } else if (!playing && !el.paused) { v.quiet = now() + 600; el.pause(); }
  const fine = el.readyState >= 3 && !el.seeking && Math.abs(el.currentTime - want) < 0.5;
  if (fine) v.settled = true;
  setReady(fine);
  // Someone's picture stopped to load: wait for them, once in a while.
  if (playing && v.settled && !fine && !over && !document.hidden && !el.paused) {
    v.stall ||= now();
    if (now() - v.stall > 1300 && v.good > 12) { v.good = 0; v.stall = 0; publish({ playing: false, wait: true, pos: Math.max(0, el.currentTime - p.shift) }); }
  } else { v.stall = 0; if (playing && fine) v.good += 1; }
}
function tick() {
  if (!p) return;
  drive();
  if (p.state?.wait && leads()) {
    const all = [mine(), ...p.members.values()];
    const some = all.some((m) => m.ready);
    if (some && (allReady(all, keyOf(p.state)) || now() - p.waitedFrom > LONGEST_WAIT)) publish({ playing: true, wait: false });
  }
  if (now() - p.told > BEAT) {
    p.told = now();
    p.room.send('party', { k: 'hello', from: p.id, who: p.who, ...mine(), at: p.state && { work: p.state.work, ep: p.state.ep, title: p.state.title } });
    tellCard();
    for (const [id, m] of p.members) if (now() - m.seen > 20000) part(id);
  }
}
function part(id) {
  const m = p.members.get(id);
  if (!m) return;
  p.members.delete(id); p.mesh.forget(id);
  say({ left: m.who.name });
  drawMembers();
}

/* ---- words over the picture ---- */
let lines = 0;
/** A short line over the picture: { name, text } or { joined } or { left }. */
function say(line) {
  const id = lines += 1;
  show({ lines: [...(view.lines || []).slice(-3), { id, ...line }] });
  setTimeout(() => { if (view.on) show({ lines: view.lines.filter((l) => l.id !== id) }); }, 6500);
}
export const PARTY_EMOJI = ['😂', '😮', '😭', '🔥', '❤️', '👏'];
function fly(emoji, name) {
  if (!PARTY_EMOJI.includes(emoji)) return;
  const id = lines += 1;
  show({ flying: [...(view.flying || []).slice(-11), { id, emoji, name, x: Math.random() }] });
  setTimeout(() => { if (view.on) show({ flying: view.flying.filter((f) => f.id !== id) }); }, 2600);
}
export function sendFly(emoji) { if (!p) return; fly(emoji); p.mesh.send({ k: 'fly', emoji }); }
/**
 * What is said while watching lives only here, in the memory of those watching: it never enters
 * the members' own chat, and it is gone once they leave. Somebody who comes later is told it.
 */
const KEEP = 60;
function note(rows, aloud) {
  const known = new Set(p.talk.map((m) => m.id));
  const fresh = rows.filter((m) => m && typeof m.text === 'string' && m.text.trim() && typeof m.id === 'string' && !known.has(m.id))
    .map((m) => ({ id: m.id.slice(0, 40), user: String(m.user || ''), name: String(m.name || '').slice(0, 40), text: m.text.slice(0, 1000), at: now() - Math.max(0, Number(m.ago) || 0) }));
  if (!fresh.length) return;
  p.talk = [...p.talk, ...fresh].sort((x, y) => x.at - y.at).slice(-KEEP);
  show({ talk: p.talk });
  if (aloud) fresh.forEach((m) => say({ name: m.user === p.who.user ? '' : m.name, text: plainText(m.text).slice(0, 160) }));
}
const recall = (id) => { if (p.talk.length) p.mesh.send({ k: 'talk', rows: p.talk.slice(-40).map(({ at, ...m }) => ({ ...m, ago: Math.round(now() - at) })) }, id); };
export function partySay(text) {
  if (!p) return;
  const m = { id: crypto.randomUUID(), text };
  note([{ ...m, user: p.who.user, name: p.who.name }], true);
  p.mesh.send({ k: 'say', ...m });
}

/* ---- coming and going ---- */
function hear(from, m) {
  if (!p || !m) return;
  if (m.k === 'card') { meet(from, m); if (m.state) take(m.state, from); }
  if (m.k === 'fly' && p.members.has(from)) fly(m.emoji, p.members.get(from).who.name);
  if (m.k === 'say' && p.members.has(from)) { const { user, name } = p.members.get(from).who; note([{ id: m.id, text: m.text, user, name }], true); }
  if (m.k === 'talk' && p.members.has(from) && Array.isArray(m.rows)) note(m.rows.slice(0, 40), false);
  if (m.k === 'count' && p.members.has(from)) countDown(Math.max(1, Math.min(10, Number(m.left) || COUNT)));
  if (m.k === 'bye') part(from);
}
/**
 * @param {string} chat
 * @param {{ user_id: string, display_name: string, avatar_url?: string }} me
 * @param {{ work: string, ep: number, title?: string, pos?: number } | null} first  what to open when nobody is there yet
 */
export async function joinParty(chat, me, first, { start = false } = {}) {
  if (p?.chat === chat) { if (start && first) publish({ pos: 0, ...first, playing: false, wait: true }); else backToParty(); return; }
  leaveParty();
  const id = crypto.randomUUID().slice(0, 12);
  const room = openRoom(chat, me.user_id);
  p = /** @type {any} */ ({
    chat, id, room, members: new Map(), state: null, base: { pos: 0, t: now() }, ready: false, blind: pendingBlind, follow: true, going: '', waitedFrom: now(), told: 0, greeted: false, shift: 0, count: 0, talk: [],
    who: { user: me.user_id, name: me.display_name, avatar: me.avatar_url || null },
  });
  const run = p;
  p.mesh = openMesh({ room, id, tag: 'party', onMessage: hear, onLine: () => { if (p === run) { tellCard(); drawMembers(); } } });
  room.on('party', (d) => {
    if (p !== run || !d.from || d.from === id) return;
    if (d.k === 'bye') { part(d.from); return; }
    const isNew = !p.members.has(d.from);
    meet(d.from, d);
    if (isNew) { p.mesh.send({ k: 'card', ...card() }, d.from); recall(d.from); }
  });
  show(NONE);
  show({ on: true, chat, members: [], lines: [], talk: [], flying: [], work: first?.work, ep: first?.ep, title: first?.title, playing: false, wait: true, away: false, tap: false, blind: pendingBlind, shift: 0, count: null });
  drawMembers();
  try { sessionStorage.setItem(KEPT, chat); } catch { /* this page only */ }
  p.clock = setInterval(tick, 250);
  if (start && first) begin(first);
  try { await room.whenUp(); } catch (e) { if (p === run) leaveParty(); throw e; }
  if (p !== run) return;
  p.told = 0; tick();
  if (!p.state) setTimeout(() => { if (p === run && !p.state && first) begin(first); }, 3500); // nobody answered: I am the first
  setTimeout(() => { if (p === run) p.greeted = true; }, 5000);
}
function begin(first) {
  const el = screen?.el;
  const open = shelf && shelf.work === first.work && Number(shelf.ep) === Number(first.ep);
  if (open && el && el.readyState >= 2) { screen.settled = true; publish({ ...first, pos: el.currentTime, playing: !el.paused, rate: el.playbackRate }); } else publish({ pos: 0, ...first, playing: false, wait: true });
}
export function leaveParty() {
  if (!p) return;
  const old = p;
  old.room.send('party', { k: 'bye', from: old.id });
  if (screen?.settled && old.follow && old.state) { screen.rate = old.state.rate; screen.el.playbackRate = old.state.rate; }
  p = null;
  clearInterval(old.clock); clearInterval(old.count);
  try { sessionStorage.removeItem(KEPT); } catch { /* nothing kept */ }
  setTimeout(() => { old.mesh.close(); old.room.close(); }, 200); // let the goodbye out
  show(NONE);
}
/** The party this tab was in before a reload. */
export const keptParty = () => { try { return sessionStorage.getItem(KEPT); } catch { return null; } };
/** The invitation as a chat message: the title, then a link that opens the episode. */
export const sendInvite = (chat, { work, ep, title }) => api.send({ id: crypto.randomUUID(), chat_id: chat, kind: 'text', body: `${title || ''}\n${inviteLink({ chat, work, ep })}`.trim() });
