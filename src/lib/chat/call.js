// One voice or video call. Sound and picture go straight between the two
// devices over WebRTC, encrypted by the browsers; the server only rings, and
// the private chat:<id> channel carries the handshake.
import { useSyncExternalStore } from 'react';
import * as api from './api';
import { iceServers } from './ice';
import { on } from './live';
import { openRoom } from './room';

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
/* Zord's own ring, made here so nothing is downloaded. The Android app plays the same tune. */
export const TUNE = [[0, 659, 0.32], [0.16, 988, 0.32], [0.32, 1319, 0.7], [0.72, 988, 0.32], [0.88, 1175, 0.9]];
let ringing = null;
function ring(kind) {
  stopRing();
  try {
    const ctx = new AudioContext();
    const note = (at, freq, len) => {
      const osc = ctx.createOscillator(); const gain = ctx.createGain();
      osc.frequency.value = freq; osc.connect(gain); gain.connect(ctx.destination);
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

const camera = (facing = 'user') => ({ facingMode: facing, width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30, max: 30 } });
async function getMedia(kind) {
  const audio = { echoCancellation: true, noiseSuppression: true, autoGainControl: true };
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
  line.on('rtc', (p) => { if (s && p.call === id && p.from !== DEVICE) hear(p).catch(() => {}); });
  return line.whenUp();
}

function makePeer(servers, stream) {
  const pc = new RTCPeerConnection({ iceServers: servers, bundlePolicy: 'max-bundle' });
  const remote = new MediaStream();
  s.pc = pc; s.remote = remote;
  // Both lanes exist from the start, so a camera can be turned on later without a new handshake.
  if (s.caller) {
    s.audio = pc.addTransceiver('audio', { direction: 'sendrecv', streams: [stream] });
    s.video = pc.addTransceiver('video', { direction: 'sendrecv', streams: [stream] });
  }
  pc.ontrack = ({ track }) => { remote.addTrack(track); if (track.kind === 'audio') speak(track); set({ remote, tick: Date.now() }); };
  pc.onicecandidate = ({ candidate }) => { if (candidate) say({ ice: candidate.toJSON() }); };
  pc.onconnectionstatechange = () => {
    if (!s || s.pc !== pc) return;
    if (pc.connectionState === 'connected') {
      steady();
      if (!state.since) { blip([523, 784]); navigator.vibrate?.(40); }
      set({ phase: 'live', weak: false, since: state.since || Date.now() });
      if (!s.gauge) s.gauge = setInterval(() => measure().catch(() => {}), 2000);
      stayAwake();
    } else if (['disconnected', 'failed'].includes(pc.connectionState)) reconnect(pc.connectionState === 'failed' ? 0 : 2000);
  };
}
/** The voice has a player of its own: one shared with the picture stays silent until a first picture comes. */
function speak(track) {
  const voice = new Audio();
  voice.autoplay = true;
  voice.srcObject = new MediaStream([track]);
  voice.play().catch(() => {});
  s.voice = voice;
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
const STEPS = [{ rate: 1700000, by: 1 }, { rate: 700000, by: 1.5 }, { rate: 260000, by: 3 }];
async function tune() {
  try {
    const a = s.audio.sender.getParameters();
    if (a.encodings?.length) { Object.assign(a.encodings[0], { maxBitrate: 64000, priority: 'high', networkPriority: 'high' }); await s.audio.sender.setParameters(a); }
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
  if (!mine?.pc) return;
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
  s.asked = Date.now();
  await s.pc.setLocalDescription(await s.pc.createOffer({ iceRestart: restart }));
  say({ sdp: s.pc.localDescription.toJSON(), ...flags() });
}
const flags = () => ({ cam: state.cam || !!state.screen, mic: state.mic, screen: !!state.screen });
async function hear(p) {
  if (p.emoji) { fly(p.emoji, false); return; }
  if (p.again && s.caller) { if (state.since && Date.now() - (s.asked || 0) > 3000) await offer(true); return; }
  if (p.ready && s.caller) { // the other side is listening now
    if (!s.offered) { s.offered = true; await s.ready; await fill(); await offer(); } else if (s.pc?.localDescription) say({ sdp: s.pc.localDescription.toJSON(), ...flags() });
    return;
  }
  if ('cam' in p || 'mic' in p) set({ ...('cam' in p ? { theirCam: p.cam } : {}), ...('mic' in p ? { theirMic: p.mic } : {}), ...('screen' in p ? { theirScreen: p.screen } : {}) });
  if (p.sdp) {
    await s.ready;
    if (p.sdp.type === 'answer' && s.pc.signalingState !== 'have-local-offer') return;
    await s.pc.setRemoteDescription(p.sdp);
    if (p.sdp.type === 'offer') {
      clearInterval(s.knock);
      const lanes = s.pc.getTransceivers();
      s.audio = lanes.find((l) => l.receiver.track.kind === 'audio'); s.video = lanes.find((l) => l.receiver.track.kind === 'video');
      s.audio.direction = 'sendrecv'; s.video.direction = 'sendrecv';
      await fill();
      await s.pc.setLocalDescription(await s.pc.createAnswer());
      say({ sdp: s.pc.localDescription.toJSON(), ...flags() });
    }
    for (const c of s.waiting.splice(0)) await s.pc.addIceCandidate(c).catch(() => {});
  }
  if (p.ice) { if (s.pc?.remoteDescription) await s.pc.addIceCandidate(p.ice).catch(() => {}); else s.waiting.push(p.ice); }
}

function begin(patch, caller) {
  s = /** @type {any} */ ({ caller, waiting: [], id: patch.id });
  s.ready = new Promise((resolve) => { s.isReady = resolve; });
  set({ ...patch, mic: true, cam: patch.kind === 'video', theirCam: patch.kind === 'video', theirMic: true, screen: false, theirScreen: false, facing: 'user', signal: 3, flying: [], weak: false, since: 0, remote: null, small: false, ended: '' });
}
/** Leave the call on this device. `why` shows for a moment. */
function finish(why = 'over') {
  if (!s) return;
  const old = s;
  s = null;
  stopRing(); quietNotice(old.id);
  if (state.since && why !== 'elsewhere') blip([523, 392]);
  clearInterval(old.again); clearInterval(old.gauge); old.lock?.release().catch(() => {});
  old.screen?.getTracks().forEach((t) => t.stop());
  clearTimeout(old.lost); clearTimeout(old.patience); clearInterval(old.knock);
  old.isReady();
  old.stream?.getTracks().forEach((t) => t.stop());
  old.pc?.close();
  if (old.voice) { old.voice.pause(); old.voice.srcObject = null; }
  old.line?.close();
  if (old.id && !old.closed) api.callSet(old.id, 'end', DEVICE).catch(() => {});
  set({ phase: 'over', ended: why, remote: null, local: null });
  setTimeout(() => { if (!s && state.phase === 'over') set(IDLE); }, 1800);
}
export const hangUp = () => finish('over');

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
    ring('out');
    mine.patience = setTimeout(() => { if (state.phase === 'calling') finish('no_answer'); }, 42000);
    const [servers] = await Promise.all([iceServers(), openLine(chat, call.id)]);
    if (s !== mine) return;
    makePeer(servers, mine.stream);
    mine.isReady();
  } catch (e) {
    if (s === mine) { finish('failed'); set(IDLE); }
    throw e;
  }
}
export async function answerCall() {
  if (state.phase !== 'ringing') return;
  const mine = s;
  stopRing(); quietNotice(mine.id);
  set({ phase: 'joining', small: false });
  try {
    mine.stream = await getMedia(state.kind);
    if (s !== mine) { mine.stream.getTracks().forEach((t) => t.stop()); return; }
    set({ local: mine.stream, cam: mine.stream.getVideoTracks().length > 0 });
    await api.callSet(mine.id, 'accept', DEVICE);
    const [servers] = await Promise.all([iceServers(), openLine(state.chat, mine.id)]);
    if (s !== mine) return;
    makePeer(servers, mine.stream);
    mine.isReady();
    say({ ready: true });
    mine.knock = setInterval(() => say({ ready: true }), 1500); // until the offer arrives
    mine.patience = setTimeout(() => { if (s === mine && state.phase !== 'live') finish('lost'); }, 30000);
  } catch (e) {
    if (s === mine) finish(e.message === 'call_over' ? 'over' : 'failed');
    throw e;
  }
}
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
  await s.video.sender.replaceTrack(track);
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
export async function openCall(id, answer) {
  pressed = id;
  try {
    if (!s) { const k = await api.callRinging(); if (k) incoming(k, false); }
    if (state.phase !== 'ringing' || (id && s.id !== id)) return;
    set({ small: false });
    if (answer) await answerCall();
  } finally { pressed = null; }
}
export const shrink = (small) => set({ small });

/** An incoming call, from the live line or from opening its notification. */
function incoming(call, small = true) {
  if (s) { if (s.id !== call.id) return; return; }
  if (Date.now() - Date.parse(call.created_at) > 55000) return;
  begin({ phase: 'ringing', id: call.id, chat: call.chat_id, kind: call.kind, other: call.from }, false);
  set({ small }); // a banner over the page, as phones do; whole when its notification was pressed
  ring('in');
  const mine = s;
  mine.patience = setTimeout(() => { if (s === mine && state.phase === 'ringing') { mine.closed = true; finish('no_answer'); } }, 45000);
}
export function listenForCalls(me) {
  myId = me;
  const offCall = on('call', incoming);
  const offState = on('call_state', (k) => {
    if (!s || s.id !== k.id) return;
    if (k.status === 'active') {
      if (k.callee_id === myId && k.device !== DEVICE) { s.closed = true; finish('elsewhere'); }
      else if (s.caller) { stopRing(); clearTimeout(s.patience); set({ phase: 'joining' }); s.patience = setTimeout(() => { if (state.phase === 'joining') finish('lost'); }, 30000); }
    } else if (k.status !== 'ringing') { s.closed = true; finish(k.status === 'declined' && s.caller ? 'declined' : 'over'); }
  });
  const check = () => api.callRinging().then((k) => k && incoming(k, !pressed)).catch(() => {});
  const offSync = on('resync', check);
  check();
  const bye = () => { if (s) finish(); };
  // A closing page drops ordinary requests; this one outlives it, so the other side is not left waiting.
  const leaving = () => { if (s?.id && !s.closed) { s.closed = true; api.callEndNow(s.id, DEVICE); } bye(); };
  window.addEventListener('pagehide', leaving);
  const moved = () => { if (state.phase === 'live') reconnect(); }; // Wi-Fi to mobile data, or back online
  const back = () => { if (document.visibilityState === 'visible' && state.phase === 'live') stayAwake(); };
  window.addEventListener('online', moved);
  document.addEventListener('visibilitychange', back);
  return () => { offCall(); offState(); offSync(); window.removeEventListener('pagehide', leaving); window.removeEventListener('online', moved); document.removeEventListener('visibilitychange', back); bye(); };
}
