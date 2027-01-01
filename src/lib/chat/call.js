// One voice or video call. Sound and picture go straight between the two
// devices over WebRTC, encrypted by the browsers; the server only rings, and
// the private chat:<id> channel carries the handshake. When no direct way opens,
// the call itself moves onto that channel (wire.js) until one does.
import { useSyncExternalStore } from 'react';
import * as api from './api';
import { iceServers } from './ice';
import { on } from './live';
import { reportError } from '@/lib/errorMonitor';
import { openRoom } from './room';
import { openWire, smallVoice } from './wire';

const DEVICE = Math.random().toString(36).slice(2, 10);
const IDLE = { phase: 'idle' };
let myId = '';
let state = IDLE;
let s = null; // what the running call holds: pc, line, timers
const subs = new Set();
const set = (patch) => { state = patch === IDLE ? IDLE : { ...state, ...patch }; subs.forEach((f) => f()); };
export const useCall = () => useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => state);

/** One short sound for joined and ended. */
function blip(notes) {
  try {
    const ctx = new AudioContext();
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator(); const gain = ctx.createGain(); const t = ctx.currentTime + 0.02 + i * 0.11;
      osc.frequency.value = freq; osc.connect(gain); gain.connect(ctx.destination);
      gain.gain.setValueAtTime(0, t); gain.gain.linearRampToValueAtTime(0.07, t + 0.02); gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
      osc.start(t); osc.stop(t + 0.24);
    });
    setTimeout(() => ctx.close().catch(() => {}), 900);
  } catch { /* silent */ }
}
/* Zord's own ring, made here so nothing is downloaded. */
export const TUNE = [[0, 587, 0.25], [0.12, 880, 0.25], [0.24, 1175, 0.4], [0.5, 1109, 0.25], [0.62, 880, 0.5], [1, 988, 0.25], [1.12, 1319, 0.25], [1.24, 1760, 0.9]];
let ringing = null;
function ring(kind) {
  stopRing();
  try {
    const ctx = new AudioContext();
    const note = (at, freq, len) => {
      const osc = ctx.createOscillator(); const gain = ctx.createGain();
      osc.type = 'triangle'; osc.frequency.value = freq; osc.connect(gain); gain.connect(ctx.destination);
      gain.gain.setValueAtTime(0, at); gain.gain.linearRampToValueAtTime(kind === 'in' ? 0.16 : 0.05, at + 0.04); gain.gain.exponentialRampToValueAtTime(0.0001, at + len);
      osc.start(at); osc.stop(at + len);
    };
    const play = () => { const t = ctx.currentTime + 0.05; if (kind === 'in') { TUNE.forEach(([at, freq, len]) => { note(t + at, freq, len); }); navigator.vibrate?.([350, 150, 350]); } else note(t, 440, 1); };
    play();
    const timer = setInterval(play, kind === 'in' ? 2400 : 3000);
    ringing = () => { clearInterval(timer); navigator.vibrate?.(0); ctx.close().catch(() => {}); };
  } catch { /* silent */ }
}
function stopRing() { ringing?.(); ringing = null; }

const camera = (facing = 'user') => ({ facingMode: facing, width: { ideal: 1920 }, height: { ideal: 1080 }, frameRate: { ideal: 30, max: 30 } });
const SOUND = { echoCancellation: true, noiseSuppression: true, autoGainControl: true, voiceIsolation: true, channelCount: 1, sampleRate: 48000 };
async function getMedia(kind) {
  const audio = SOUND;
  try {
    return await navigator.mediaDevices.getUserMedia({ audio, video: kind === 'video' ? camera() : false });
  } catch (e) {
    if (kind === 'video' && e.name !== 'NotAllowedError') { // no camera: join with the voice
      try { return await navigator.mediaDevices.getUserMedia({ audio }); } catch { /* below */ }
    }
    throw new Error(kind === 'video' ? 'no_cam' : 'no_mic');
  }
}
const say = (data) => s?.line?.send('rtc', { call: s.id, from: DEVICE, ...data });

/** Join the chat's room for the handshake; resolves when it is up. */
function openLine(chat, id) {
  const line = openRoom(chat, myId);
  s.line = line;
  line.on('rtc', (p) => { if (!s || p.call !== id || p.from === DEVICE) return; const mine = s; mine.turnstile = (mine.turnstile || Promise.resolve()).then(() => (s === mine ? hear(p) : null)).catch(() => {}); }); // one after the other: two halves of a handshake must not overlap
  line.on('air', (p) => { if (!s || p.call !== id || p.from === DEVICE) return; s.heard = Date.now(); s.wire?.take(p); });
  return line.whenUp();
}
/** No direct way after a few seconds: talk over the chat's own line, and keep looking for the direct one. */
const PATIENCE = 4500;
function longWaySoon() {
  const mine = s;
  if (mine.soon) return;
  mine.soon = setTimeout(() => { mine.soon = null; if (s === mine && mine.pc?.connectionState !== 'connected') longWay(); }, PATIENCE);
}
async function longWay() {
  const mine = s;
  if (!mine?.stream || mine.wire || mine.wiring) return;
  mine.wiring = true;
  mine.opus ??= await smallVoice();
  let asks = 0;
  const ask = () => {
    if (s !== mine || mine.theirWay || mine.pc?.connectionState === 'connected') { clearInterval(mine.asking); return; }
    asks += 1;
    if (asks > 16 && !state.since) noWay(); else say({ way: 1, opus: mine.opus });
  };
  clearInterval(mine.asking); ask(); mine.asking = setInterval(ask, 1500);
  if (!mine.theirWay) { mine.wiring = false; return; } // it opens once the other side agrees: an older version never does
  try {
    const wire = await openWire({
      opus: mine.opus && mine.theirWay.opus,
      tracks: () => ({ audio: mine.stream.getAudioTracks()[0], video: (mine.screen || mine.stream).getVideoTracks()[0] }),
      send: (m) => { if (s === mine) mine.line.send('air', { call: mine.id, from: DEVICE, ...m }); },
      onVoice: (t) => { if (s === mine) speak(t); },
      onPicture: (t) => { if (s !== mine) return; set({ remote: new MediaStream([t]), tick: Date.now() }); },
    });
    if (s !== mine || mine.pc?.connectionState === 'connected') { wire.close(); mine.wiring = false; return; }
    mine.wire = wire; mine.wiring = false; mine.heard = Date.now();
    steady(); clearTimeout(mine.patience); clearInterval(mine.knock);
    joined(2);
    clearInterval(mine.pulse);
    mine.pulse = setInterval(() => { // the other side speaks at least every three seconds
      if (s !== mine || !mine.wire) { clearInterval(mine.pulse); return; }
      const still = Date.now() - mine.heard;
      if (still > 45000) finish('lost'); else if ((still > 9000) !== !!state.weak) set({ weak: still > 9000 });
    }, 2000);
    mine.look = setInterval(() => { // a network may change during the call
      mine.looks = (mine.looks || 0) + 1;
      if (s !== mine || !mine.wire || mine.looks > 6) { clearInterval(mine.look); return; }
      if (mine.caller) offer(true).catch(() => {});
    }, 20000);
  } catch { mine.wiring = false; mine.noWire = true; if (!state.since) noWay(); }
}
function dropWire() {
  const old = s?.wire;
  clearInterval(s.asking); clearTimeout(s.soon); s.soon = null; clearInterval(s.look); clearInterval(s.pulse); s.theirWay = null;
  if (!old) return;
  s.wire = null; old.close();
  const track = s.audio?.receiver.track;
  if (track) speak(track);
  set({ remote: s.remote, tick: Date.now() });
}
function joined(signal) {
  if (!state.since) { blip([523, 784]); navigator.vibrate?.(40); }
  set({ phase: 'live', weak: false, signal, since: state.since || Date.now() });
  stayAwake();
}

function makePeer(servers, stream) {
  const pc = new RTCPeerConnection({ iceServers: servers, bundlePolicy: 'max-bundle' });
  const remote = new MediaStream();
  s.pc = pc; s.remote = remote;
  // Both lanes exist from the start, so a camera can be turned on later without a new handshake.
  if (s.caller) {
    s.audio = pc.addTransceiver('audio', { direction: 'sendrecv', streams: [stream] });
    s.video = pc.addTransceiver('video', { direction: 'sendrecv', streams: [stream] });
    sturdy(s.audio);
  }
  pc.ontrack = ({ track }) => { remote.addTrack(track); if (s?.wire) return; if (track.kind === 'audio') speak(track); set({ remote, tick: Date.now() }); };
  // Each address goes at once, and all of them again when the list is full: one lost on the way must not cost the call.
  s.ways = [];
  pc.onicecandidate = ({ candidate }) => { if (!s || s.pc !== pc) return; if (candidate) { s.ways.push(candidate.toJSON()); say({ ice: candidate.toJSON() }); } else if (s.ways.length) say({ ices: s.ways.slice(-40) }); };
  pc.onconnectionstatechange = () => {
    if (!s || s.pc !== pc) return;
    if (pc.connectionState === 'connected') {
      steady(); dropWire(); joined(3); s.fails = 0;
      if (!s.gauge) s.gauge = setInterval(() => measure().catch(() => {}), 2000);
    } else if (s.wire) { /* the talk goes on over the other way */ } else if (state.since) { if (['disconnected', 'failed'].includes(pc.connectionState)) reconnect(pc.connectionState === 'failed' ? 0 : 2000); } else if (pc.connectionState === 'failed') {
      // No way through yet: look again, a phone's network often opens on the second try.
      s.fails = (s.fails || 0) + 1;
      if (s.fails > 1) longWay(); else if (s.caller) offer(true).catch(() => {}); else say({ again: true });
    }
  };
}
/** Send every sound twice in small packets when the browsers can: the voice survives a line that drops some. */
function sturdy(lane) {
  try {
    const all = RTCRtpReceiver.getCapabilities('audio').codecs;
    const red = all.filter((c) => /\/red$/i.test(c.mimeType));
    if (red.length) lane.setCodecPreferences([...red, ...all.filter((c) => !red.includes(c))]);
  } catch { /* the plain voice */ }
}
/** The voice has a player of its own: one shared with the picture stays silent until a first picture comes. */
function speak(track) {
  const voice = new Audio();
  voice.autoplay = true;
  voice.srcObject = new MediaStream([track]);
  s.voice?.pause();
  s.voice = voice;
  // A browser may refuse sound until the page is touched (a call answered from its notification).
  voice.play().then(() => set({ hushed: false }), (e) => { if (e?.name === 'NotAllowedError' && s?.voice === voice) set({ hushed: true }); });
}
export function hearNow() { s?.wire?.ctx.resume().catch(() => {}); s?.voice?.play().then(() => set({ hushed: false }), () => {}); }
/** Another app or a phone call can take the microphone away; take it back when it is free. */
function guardMic() {
  const mine = s;
  const [track] = mine.stream.getAudioTracks();
  if (!track) return;
  const lost = async () => {
    if (s !== mine || !mine.stream.getAudioTracks().includes(track)) return;
    const fresh = await navigator.mediaDevices.getUserMedia({ audio: SOUND }).catch(() => null);
    if (s !== mine) { fresh?.getTracks().forEach((t) => t.stop()); return; }
    if (!fresh) { set({ mic: false }); say({ mic: false }); mine.micGone = lost; return; }
    mine.micGone = null;
    const [next] = fresh.getAudioTracks();
    next.enabled = state.mic;
    mine.stream.removeTrack(track); mine.stream.addTrack(next);
    await mine.audio?.sender.replaceTrack(next);
    guardMic();
  };
  track.onended = lost;
}
/* A phone's browser offers its loudspeaker and its earpiece as two microphones; the sound follows the one in use. */
const LOUD = /speaker ?phone/i; const EAR = /earpiece/i;
async function findSpeaker() {
  const mine = s;
  const all = await navigator.mediaDevices.enumerateDevices().catch(() => []);
  if (s !== mine || !mine) return;
  const mics = all.filter((d) => d.kind === 'audioinput');
  mine.loud = mics.find((d) => LOUD.test(d.label)); mine.ear = mics.find((d) => EAR.test(d.label));
  if (mine.loud && mine.ear) set({ speaker: !EAR.test(mine.stream?.getAudioTracks()[0]?.label || '') });
}
/** Loudspeaker, or the phone held to the ear. */
export async function toggleSpeaker() {
  const mine = s;
  if (!mine?.stream || state.speaker === null) return;
  const to = state.speaker ? mine.ear : mine.loud;
  const [old] = mine.stream.getAudioTracks();
  const fresh = await navigator.mediaDevices.getUserMedia({ audio: { ...SOUND, deviceId: { exact: to.deviceId } } }).catch(() => null);
  if (!fresh) return; // the sound stays where it was
  if (s !== mine) { fresh.getTracks().forEach((t) => t.stop()); return; }
  const [next] = fresh.getAudioTracks();
  next.enabled = state.mic;
  if (old) { old.onended = null; mine.stream.removeTrack(old); old.stop(); }
  mine.stream.addTrack(next);
  await mine.audio?.sender.replaceTrack(next);
  guardMic();
  set({ speaker: to === mine.loud });
}
function steady() { clearTimeout(s.lost); s.lost = null; clearInterval(s.again); s.again = null; }
/** Look for a new path and keep trying: a phone that leaves Wi-Fi needs a fresh one. */
function reconnect(after = 0) {
  if (!s?.pc || !state.since) return;
  set({ weak: true });
  if (!s.lost) s.lost = setTimeout(() => finish('lost'), 45000);
  if (s.again) return;
  const mine = s;
  mine.shaky = Date.now();
  longWaySoon();
  const tryIt = () => { if (s !== mine) return; if (s.caller) offer(true).catch(() => {}); else say({ again: true }); };
  s.again = setInterval(tryIt, 5000);
  setTimeout(() => { if (s === mine && mine.again) tryIt(); }, after);
}
/** Dimmed screens end calls on many phones. */
async function stayAwake() {
  const mine = s;
  try { const lock = await navigator.wakeLock?.request('screen'); if (s === mine && mine) { mine.lock?.release().catch(() => {}); mine.lock = lock; } else lock?.release(); } catch { /* not allowed now */ }
}

/* Picture by what the line can carry; the voice always goes first. */
const STEPS = [{ rate: 3200000, by: 1 }, { rate: 1100000, by: 1.5 }, { rate: 300000, by: 3 }];
async function tune() {
  try {
    const a = s.audio.sender.getParameters();
    if (a.encodings?.length) { Object.assign(a.encodings[0], { maxBitrate: 96000, priority: 'high', networkPriority: 'high' }); await s.audio.sender.setParameters(a); }
  } catch { /* keep the browser's own choice */ }
  try {
    const p = s.video.sender.getParameters();
    const step = STEPS[s.step || 0];
    if (!p.encodings?.length) return;
    p.degradationPreference = state.screen ? 'maintain-resolution' : 'balanced';
    Object.assign(p.encodings[0], { maxBitrate: step.rate, scaleResolutionDownBy: state.screen ? 1 : step.by });
    await s.video.sender.setParameters(p);
  } catch { /* keep the browser's own choice */ }
}
/** Every two seconds: how good is the line? 3 good, 2 fair, 1 poor. */
async function measure() {
  const mine = s;
  if (!mine?.pc || mine.wire) return;
  // The line may have held all along: no event says so.
  if (state.weak && mine.pc.connectionState === 'connected' && Date.now() - mine.shaky > 4000) { steady(); set({ weak: false }); }
  let rtt = 0; let lost = 0; let got = 0; let theirLoss = 0;
  (await mine.pc.getStats()).forEach((r) => {
    if (r.type === 'candidate-pair' && r.state === 'succeeded' && r.nominated) rtt = r.currentRoundTripTime || 0;
    if (r.type === 'inbound-rtp') { lost += r.packetsLost || 0; got += r.packetsReceived || 0; }
    if (r.type === 'remote-inbound-rtp') theirLoss = Math.max(theirLoss, r.fractionLost || 0);
  });
  if (s !== mine) return;
  const was = mine.count || { lost, got };
  mine.count = { lost, got };
  const all = lost - was.lost + got - was.got;
  const loss = Math.max(all > 0 ? (lost - was.lost) / all : 0, theirLoss);
  const now = loss > 0.08 || rtt > 0.6 ? 1 : loss > 0.03 || rtt > 0.3 ? 2 : 3;
  // Fall at once, climb back only after the line has been good for a while.
  mine.calm = now === 3 ? (mine.calm || 0) + 1 : 0;
  const step = now === 1 ? 2 : now === 2 ? Math.max(mine.step || 0, 1) : mine.calm >= 5 ? Math.max(0, (mine.step || 0) - 1) : mine.step || 0;
  if (step !== (mine.step || 0)) { mine.step = step; mine.calm = 0; tune(); }
  if (now !== state.signal) set({ signal: now });
}
async function fill() {
  const [a] = s.stream.getAudioTracks(); const [v] = (s.screen || s.stream).getVideoTracks();
  await Promise.all([s.audio.sender.replaceTrack(a || null), s.video.sender.replaceTrack(v || null)]);
  await tune();
}
async function offer(restart = false) {
  const { pc } = s;
  s.asked = Date.now(); s.turn = (s.turn || 0) + 1;
  await pc.setLocalDescription(await pc.createOffer({ iceRestart: restart }));
  tellOffer();
  insist();
}
/** Anything said over the server's line can be lost on the way: until the two are joined, both keep saying where they stand. */
function insist() {
  const mine = s; let left = 15;
  clearInterval(mine.repeat);
  mine.repeat = setInterval(() => {
    const pc = mine.pc; left -= 1;
    if (s !== mine || left < 0 || (pc.connectionState === 'connected' && pc.signalingState === 'stable')) { clearInterval(mine.repeat); return; }
    if (mine.caller) { if (pc.signalingState === 'have-local-offer') tellOffer(); } else if (pc.localDescription) say({ sdp: pc.localDescription.toJSON(), turn: mine.turn, ...flags() });
    if (mine.ways.length) say({ ices: mine.ways.slice(-40) });
  }, 2000);
}
const tellOffer = () => { if (s?.pc?.localDescription) say({ sdp: s.pc.localDescription.toJSON(), turn: s.turn, ...flags() }); };
const flags = () => ({ cam: state.cam || !!state.screen, mic: state.mic, screen: !!state.screen, look: state.look });
async function hear(p) {
  if (p.emoji) { fly(p.emoji, false); return; }
  if (p.rings && s.caller) { if (state.phase === 'calling' && !state.rings) set({ rings: true }); return; }
  if (p.again && s.caller) { if (Date.now() - (s.asked || 0) > 3000) await offer(true); return; }
  if (p.way) {
    s.theirWay = { opus: !!p.opus };
    if (s.pc?.connectionState === 'connected' || s.noWire) return;
    if (p.way === 1) { s.opus ??= await smallVoice(); say({ way: 2, opus: s.opus }); } // 2: an answer, which needs none
    if (s && !s.wire) longWay();
    return;
  }
  if (p.ready && s.caller) { // the other side is listening now
    longWaySoon();
    if (!s.offered) { s.offered = true; await s.ready; await fill(); await offer(); } else tellOffer();
    return;
  }
  if ('look' in p) set({ theirLook: LOOKS[p.look] ? p.look : 'none' });
  if ('cam' in p || 'mic' in p) set({ ...('cam' in p ? { theirCam: p.cam } : {}), ...('mic' in p ? { theirMic: p.mic } : {}), ...('screen' in p ? { theirScreen: p.screen } : {}) });
  if (p.sdp) {
    await s.ready;
    if (p.sdp.type === 'answer' && (s.pc.signalingState !== 'have-local-offer' || (p.turn && p.turn !== s.turn))) return;
    await s.pc.setRemoteDescription(p.sdp);
    if (p.sdp.type === 'offer') {
      clearInterval(s.knock);
      const lanes = s.pc.getTransceivers();
      s.audio = lanes.find((l) => l.receiver.track.kind === 'audio'); s.video = lanes.find((l) => l.receiver.track.kind === 'video');
      s.audio.direction = 'sendrecv'; s.video.direction = 'sendrecv';
      await fill();
      await s.pc.setLocalDescription(await s.pc.createAnswer());
      say({ sdp: s.pc.localDescription.toJSON(), turn: p.turn, ...flags() });
      s.turn = p.turn; insist();
    }
    for (const c of s.waiting.splice(0)) await s.pc.addIceCandidate(c).catch(() => {});
  }
  for (const c of p.ice ? [p.ice] : Array.isArray(p.ices) ? p.ices.slice(0, 40) : []) { if (s?.pc?.remoteDescription) await s.pc.addIceCandidate(c).catch(() => {}); else s?.waiting.push(c); }
}

function begin(patch, caller) {
  clearTimeout(overTimer);
  s = /** @type {any} */ ({ caller, waiting: [], id: patch.id, test: !!patch.test, closed: !!patch.test });
  s.ready = new Promise((resolve) => { s.isReady = resolve; });
  set({ test: false, saying: false, ...patch, caller, speaker: null, mic: true, cam: patch.kind === 'video', theirCam: patch.kind === 'video', theirMic: true, screen: false, theirScreen: false, look: 'none', theirLook: 'none', facing: 'user', signal: 3, flying: [], weak: false, since: 0, remote: null, small: false, ended: '', rings: false, hushed: false });
}
let overTimer = null;
export const canCallAgain = () => state.phase === 'over' && !!state.caller && ['no_answer', 'declined', 'unreached'].includes(state.ended);
/** Take the ended call off the screen. */
export function dismissCall() { if (!s && state.phase === 'over') set(IDLE); }
export function callAgain() { const { chat, other, kind } = state; return canCallAgain() ? startCall(chat, other, kind) : undefined; }
/** Leave the call on this device. `why` shows for a moment. */
function finish(why = 'over') {
  if (!s) return;
  const old = s;
  s = null;
  stopRing(); quietNotice(old.id);
  if (state.since && why !== 'elsewhere') blip([523, 392]);
  clearInterval(old.again); clearInterval(old.gauge); old.lock?.release().catch(() => {});
  clearInterval(old.asking); clearTimeout(old.soon); clearInterval(old.look); clearInterval(old.pulse); old.wire?.close();
  old.screen?.getTracks().forEach((t) => t.stop());
  clearTimeout(old.lost); clearTimeout(old.patience); clearInterval(old.knock); clearInterval(old.repeat); clearInterval(old.bell);
  old.isReady();
  old.stream?.getTracks().forEach((t) => t.stop());
  old.pc?.close();
  if (old.voice) { old.voice.pause(); old.voice.srcObject = null; }
  old.line?.close();
  if (old.id && !old.closed) api.callSet(old.id, 'end', DEVICE).catch(() => {});
  set({ phase: 'over', ended: why, remote: null, local: null });
  // Nobody took it: the screen stays a while to offer calling again.
  clearTimeout(overTimer);
  overTimer = setTimeout(dismissCall, canCallAgain() ? 12000 : why === 'no_way' ? 4500 : 1800);
}
/** Answered, yet no sound could pass: say why, and leave a note for the site's own error list (no addresses in it). */
function noWay() {
  const kinds = [...new Set((s?.ways || []).map((w) => / typ (\w+)/.exec(w.candidate)?.[1]).filter(Boolean))].join(',');
  reportError(/** @type {any} */ ({ error: new Error('Chat call: no direct way between the two networks'), source: 'chat-call', context: { operation: 'connect', state: s?.pc?.iceConnectionState || 'none', kinds }, notify: false }));
  finish('no_way');
}
export const hangUp = () => finish('over');
/** Cannot talk now: decline, and say why in the chat. */
export async function declineWith(body) {
  if (state.phase !== 'ringing') return;
  const { chat, test } = state;
  finish('over');
  if (test) return;
  await api.send({ id: crypto.randomUUID(), chat_id: chat, kind: 'text', body });
}

export async function startCall(chat, other, kind) {
  if (s) return;
  begin({ phase: 'calling', id: null, chat, kind, other }, true);
  const mine = s;
  try {
    mine.stream = await getMedia(kind);
    if (s !== mine) { mine.stream.getTracks().forEach((t) => t.stop()); return; }
    set({ local: mine.stream, cam: mine.stream.getVideoTracks().length > 0 });
    const call = await api.callStart(chat, kind);
    mine.id = call.id;
    if (s !== mine) { api.callSet(call.id, 'end', DEVICE).catch(() => {}); return; }
    api.fn('ring', { call: call.id }).catch(() => {}); // the database rings them too, sometimes late
    ring('out');
    mine.patience = setTimeout(() => { if (state.phase === 'calling') finish(state.rings ? 'no_answer' : 'unreached'); }, 42000);
    const [servers] = await Promise.all([iceServers(), openLine(chat, call.id)]);
    if (s !== mine) return;
    makePeer(servers, mine.stream); guardMic(); findSpeaker();
    mine.isReady();
  } catch (e) {
    if (s === mine) { finish('failed'); set(IDLE); }
    throw e;
  }
}
export async function answerCall() {
  if (state.phase !== 'ringing') return;
  const mine = s;
  if (mine.test) { await answerTest(); return; }
  stopRing(); quietNotice(mine.id);
  set({ phase: 'joining', small: false });
  try {
    mine.stream = await getMedia(state.kind);
    if (s !== mine) { mine.stream.getTracks().forEach((t) => t.stop()); return; }
    set({ local: mine.stream, cam: mine.stream.getVideoTracks().length > 0 });
    await api.callSet(mine.id, 'accept', DEVICE);
    const [servers] = await Promise.all([iceServers(), mine.line ? mine.line.whenUp() : openLine(state.chat, mine.id)]);
    if (s !== mine) return;
    makePeer(servers, mine.stream); guardMic(); findSpeaker();
    mine.isReady();
    say({ ready: true }); longWaySoon();
    mine.knock = setInterval(() => say({ ready: true }), 1500); // until the offer arrives
    mine.patience = setTimeout(() => { if (s === mine && state.phase !== 'live') noWay(); }, 32000);
  } catch (e) {
    if (s === mine) finish(e.message === 'call_over' ? 'over' : 'failed');
    throw e;
  }
}
/* Picture filters: each side draws them on its own screen, so they cost no bandwidth or sharpness. */
export const LOOKS = {
  none: ['بدون', 'None', 'none'],
  bright: ['إضاءة', 'Bright', 'brightness(1.18) contrast(1.04)'],
  warm: ['دافئ', 'Warm', 'sepia(.25) saturate(1.3)'],
  cool: ['بارد', 'Cool', 'hue-rotate(-12deg) saturate(1.1) brightness(1.04)'],
  vivid: ['زاهي', 'Vivid', 'saturate(1.6) contrast(1.1)'],
  soft: ['ناعم', 'Soft', 'brightness(1.08) contrast(.92) blur(.6px)'],
  mono: ['أبيض وأسود', 'Mono', 'grayscale(1) contrast(1.15)'],
};
export function setLook(look) { if (!s || !LOOKS[look]) return; set({ look }); say({ look }); }
export function toggleMic() {
  const [track] = s?.stream?.getAudioTracks() || [];
  if (!track) return;
  track.enabled = !track.enabled;
  set({ mic: track.enabled }); say({ mic: track.enabled });
}
export async function toggleCam() {
  if (!s?.stream) return;
  if (state.screen) { await stopScreen(); return; }
  const [old] = s.stream.getVideoTracks();
  if (old) { // really off: the camera light goes out
    old.stop(); s.stream.removeTrack(old);
    await s.video?.sender.replaceTrack(null);
    set({ cam: false, tick: Date.now() }); say({ cam: false });
    return;
  }
  const fresh = await navigator.mediaDevices.getUserMedia({ video: camera(state.facing) }).catch(() => { throw new Error('no_cam'); });
  if (!s) { fresh.getTracks().forEach((t) => t.stop()); return; }
  const [track] = fresh.getVideoTracks();
  s.stream.addTrack(track);
  await s.video?.sender.replaceTrack(track);
  set({ cam: true, tick: Date.now() }); say({ cam: true });
}
export async function flipCam() {
  const [old] = s?.stream?.getVideoTracks() || [];
  if (!old || state.screen) return;
  const facing = state.facing === 'environment' ? 'user' : 'environment';
  old.stop(); // phones open one camera at a time
  const fresh = await navigator.mediaDevices.getUserMedia({ video: camera(facing) }).catch(() => null);
  if (!s) { fresh?.getTracks().forEach((t) => t.stop()); return; }
  s.stream.removeTrack(old);
  const [track] = fresh?.getVideoTracks() || [];
  await s.video?.sender.replaceTrack(track || null);
  if (track) s.stream.addTrack(track);
  set({ cam: !!track, facing, tick: Date.now() });
  if (!track) { say({ cam: false }); throw new Error('no_cam'); }
}
export const canShareScreen = () => !!navigator.mediaDevices?.getDisplayMedia && !/Android|iPhone|iPad/.test(navigator.userAgent);
async function stopScreen() {
  const old = s?.screen;
  if (!old) return;
  s.screen = null;
  old.getTracks().forEach((t) => t.stop());
  const [cam] = s.stream.getVideoTracks();
  await s.video?.sender.replaceTrack(cam || null);
  set({ screen: false, cam: !!cam, tick: Date.now() }); say(flags());
  await tune();
}
/** Show this computer's screen in place of the camera. */
export async function toggleScreen() {
  if (!s?.stream || state.phase !== 'live') return;
  if (s.screen) { await stopScreen(); return; }
  const now = s;
  const got = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: { ideal: 15, max: 30 } }, audio: false }).catch((e) => { if (e.name === 'NotAllowedError') return null; throw new Error('no_screen'); });
  if (!got) return; // changed their mind
  if (s !== now) { got.getTracks().forEach((t) => t.stop()); return; }
  s.screen = got;
  const [track] = got.getVideoTracks();
  track.contentHint = 'detail';
  track.onended = () => stopScreen().catch(() => {}); // the browser's own stop button
  await s.video?.sender.replaceTrack(track);
  set({ screen: true, tick: Date.now() }); say(flags());
  await tune();
}
/* Emoji that float over both screens. */
export const CALL_EMOJI = ['❤️', '😂', '🔥', '👏', '😮', '🎉'];
let flights = 0;
function fly(emoji, own) {
  if (!CALL_EMOJI.includes(emoji) || !s) return;
  const id = flights += 1;
  set({ flying: [...state.flying.slice(-11), { id, emoji, own, x: Math.random() }] });
  setTimeout(() => { if (state.flying?.length) set({ flying: state.flying.filter((f) => f.id !== id) }); }, 2600);
}
export function sendEmoji(emoji) { fly(emoji, true); say({ emoji }); }
/** The device's own notification stops ringing once the call is settled here. */
function quietNotice(id) {
  if (!id || !('serviceWorker' in navigator)) return;
  navigator.serviceWorker.getRegistrations().then((all) => all.forEach((r) => r.active?.postMessage({ type: 'call-over', id }))).catch(() => {});
}
/* Its notification was pressed: show the call whole, and answer it if that was the button. */
let pressed = null;
/** `say`: the app's own call screen asked to decline with a message. */
export async function openCall(id, answer, say = false) {
  pressed = id;
  try {
    if (!s && isTest(id)) testCall('audio', id);
    if (!s) { const k = await api.callRinging(); if (k) incoming(k, false); }
    if (!s) throw new Error('call_over');
    if (id && s.id !== id) return;
    if (state.phase !== 'ringing') { set({ small: false }); return; } // the call that is already running
    set({ small: false, saying: say });
    if (answer) await answerCall();
  } finally { pressed = null; }
}
export const shrink = (small) => set({ small });

/** An incoming call, from the live line or from opening its notification. */
function incoming(call, small = true) {
  if (s?.test) finish('elsewhere'); // somebody is really calling
  if (s) return;
  if (Date.now() - Date.parse(call.created_at) > 55000) return;
  begin({ phase: 'ringing', id: call.id, chat: call.chat_id, kind: call.kind, other: call.from }, false);
  set({ small }); // a banner at the top of any page; the whole screen once pressed
  ring('in');
  const mine = s;
  // Be ready before the answer: it then connects at once, and the caller sees that it rings here.
  iceServers();
  openLine(call.chat_id, call.id).catch(() => {});
  mine.bell = setInterval(() => { if (s === mine && state.phase === 'ringing') say({ rings: true }); else clearInterval(mine.bell); }, 1200);
  mine.patience = setTimeout(() => { if (s === mine && state.phase === 'ringing') { mine.closed = true; finish('no_answer'); } }, 45000);
}
/* A call from nobody: it rings, opens and shrinks as a real one does, and reaches no server and no other person. */
const isTest = (id) => /^test-/.test(id || '');
export function testCall(kind = 'audio', id = `test-${Date.now()}`, name = 'My Zord', small = true) {
  if (s) return '';
  begin({ phase: 'ringing', id, chat: '', kind, other: { user_id: 'test', display_name: name, avatar_url: '/icon-512-v3.png' }, test: true }, false);
  set({ small });
  ring('in');
  const mine = s;
  mine.patience = setTimeout(() => { if (s === mine && state.phase === 'ringing') finish('no_answer'); }, 45000);
  return id;
}
async function answerTest() {
  const mine = s;
  stopRing(); quietNotice(mine.id); clearTimeout(mine.patience);
  set({ phase: 'joining', small: false });
  const stream = await getMedia(state.kind).catch(() => new MediaStream()); // the look can be tried without a microphone
  if (s !== mine) { stream.getTracks().forEach((t) => t.stop()); return; }
  mine.stream = stream;
  set({ local: stream, mic: stream.getAudioTracks().length > 0, cam: stream.getVideoTracks().length > 0, theirCam: false });
  if (stream.getAudioTracks().length) { guardMic(); findSpeaker(); }
  await new Promise((resolve) => { setTimeout(resolve, 900); });
  if (s !== mine) return;
  joined(3);
  mine.patience = setTimeout(() => { if (s === mine) finish('over'); }, 300000); // a forgotten one ends by itself
}
export function listenForCalls(me) {
  myId = me;
  const offCall = on('call', incoming);
  const offState = on('call_state', (k) => {
    if (!s || s.id !== k.id) return;
    if (k.status === 'active') {
      if (k.callee_id === myId && k.device !== DEVICE) { s.closed = true; finish('elsewhere'); }
      else if (s.caller) { stopRing(); clearTimeout(s.patience); set({ phase: 'joining' }); s.patience = setTimeout(() => { if (state.phase === 'joining') noWay(); }, 32000); }
    } else if (k.status !== 'ringing') { s.closed = true; finish(k.status === 'declined' && s.caller ? 'declined' : 'over'); }
  });
  const check = () => api.callRinging().then((k) => k && incoming(k, pressed ? false : undefined)).catch(() => {});
  const offSync = on('resync', check);
  check();
  // A page that closes or reloads while the call still rings here has not declined it: opening the call's
  // notification loads the page anew, and the call must still be there to answer.
  const bye = () => { if (!s) return; if (state.phase === 'ringing') s.closed = true; finish(); };
  // A closing page drops ordinary requests; this one outlives it, so the other side is not left waiting.
  const leaving = () => { if (s?.id && !s.closed && state.phase !== 'ringing') { s.closed = true; api.callEndNow(s.id, DEVICE); } bye(); };
  window.addEventListener('pagehide', leaving);
  const moved = () => { if (state.phase === 'live') reconnect(); }; // Wi-Fi to mobile data, or back online
  const back = () => { if (document.visibilityState === 'visible' && state.phase === 'live') { stayAwake(); s?.micGone?.(); if (s?.voice?.paused) hearNow(); } };
  window.addEventListener('online', moved);
  document.addEventListener('visibilitychange', back);
  return () => { offCall(); offState(); offSync(); window.removeEventListener('pagehide', leaving); window.removeEventListener('online', moved); document.removeEventListener('visibilitychange', back); bye(); };
}
