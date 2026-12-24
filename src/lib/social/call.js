// One voice or video call. Sound and picture go straight between the two
// devices over WebRTC, encrypted by the browsers; the server only rings, and
// the private chat:<id> channel carries the handshake.
import { useSyncExternalStore } from 'react';
import * as api from './api';
import { on } from './live';

const DEVICE = Math.random().toString(36).slice(2, 10);
const IDLE = { phase: 'idle' };
const FALLBACK_ICE = [{ urls: ['stun:stun.cloudflare.com:3478', 'stun:stun.l.google.com:19302'] }];
let state = IDLE;
let s = null; // what the running call holds: pc, line, timers
const subs = new Set();
const set = (patch) => { state = patch === IDLE ? IDLE : { ...state, ...patch }; subs.forEach((f) => f()); };
export const useCall = () => useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => state);

/* A soft two-note ring made here, so nothing is downloaded. */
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
    const play = () => { const t = ctx.currentTime + 0.05; if (kind === 'in') { note(t, 659, 0.5); note(t + 0.28, 880, 0.7); navigator.vibrate?.([300, 200, 300]); } else note(t, 440, 1); };
    play();
    const timer = setInterval(play, kind === 'in' ? 2000 : 3000);
    ringing = () => { clearInterval(timer); navigator.vibrate?.(0); ctx.close().catch(() => {}); };
  } catch { /* silent */ }
}
function stopRing() { ringing?.(); ringing = null; }

async function getMedia(kind) {
  const audio = { echoCancellation: true, noiseSuppression: true, autoGainControl: true };
  try {
    return await navigator.mediaDevices.getUserMedia({ audio, video: kind === 'video' ? { facingMode: 'user', width: { ideal: 960 }, height: { ideal: 540 } } : false });
  } catch (e) {
    if (kind === 'video' && e.name !== 'NotAllowedError') { // no camera: join with the voice
      try { return await navigator.mediaDevices.getUserMedia({ audio }); } catch { /* below */ }
    }
    throw new Error(kind === 'video' ? 'no_cam' : 'no_mic');
  }
}
const iceServers = () => Promise.race([
  api.fn('ice').then((r) => (r?.iceServers?.length ? r.iceServers : FALLBACK_ICE)),
  new Promise((resolve) => { setTimeout(resolve, 2500, FALLBACK_ICE); }),
]).catch(() => FALLBACK_ICE);

const say = (data) => s?.line?.send({ type: 'broadcast', event: 'rtc', payload: { call: s.id, from: DEVICE, ...data } });

/** Join the handshake channel; resolves when it is up. */
function openLine(chat, id) {
  return new Promise((resolve, reject) => {
    const line = api.channel(`chat:${chat}`, { broadcast: { self: false, ack: false } });
    s.line = line;
    line.on('broadcast', { event: 'rtc' }, ({ payload }) => { if (s && payload.call === id && payload.from !== DEVICE) hear(payload).catch(() => {}); });
    line.subscribe((status, err) => { if (status === 'SUBSCRIBED') resolve(); else if (status === 'CHANNEL_ERROR') reject(err || new Error('line')); });
  });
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
  pc.ontrack = ({ track }) => { remote.addTrack(track); set({ remote, tick: Date.now() }); };
  pc.onicecandidate = ({ candidate }) => { if (candidate) say({ ice: candidate.toJSON() }); };
  pc.onconnectionstatechange = () => {
    if (!s || s.pc !== pc) return;
    if (pc.connectionState === 'connected') {
      clearTimeout(s.lost); s.lost = null;
      set({ phase: 'live', weak: false, since: state.since || Date.now() });
    } else if (['disconnected', 'failed'].includes(pc.connectionState)) {
      set({ weak: true });
      if (s.caller && pc.connectionState === 'failed') offer(true).catch(() => {});
      if (!s.lost) s.lost = setTimeout(() => finish('lost'), 25000);
    }
  };
}
async function fill() {
  const [a] = s.stream.getAudioTracks(); const [v] = s.stream.getVideoTracks();
  await Promise.all([s.audio.sender.replaceTrack(a || null), s.video.sender.replaceTrack(v || null)]);
  try { // enough for a phone screen, and light on mobile data
    const p = s.video.sender.getParameters();
    if (p.encodings?.length) { p.encodings[0].maxBitrate = 900000; await s.video.sender.setParameters(p); }
  } catch { /* keep the browser's own choice */ }
}
async function offer(restart = false) {
  await s.pc.setLocalDescription(await s.pc.createOffer({ iceRestart: restart }));
  say({ sdp: s.pc.localDescription.toJSON(), cam: state.cam, mic: state.mic });
}
async function hear(p) {
  if (p.ready && s.caller) { // the other side is listening now
    if (!s.offered) { s.offered = true; await s.ready; await fill(); await offer(); } else if (s.pc?.localDescription) say({ sdp: s.pc.localDescription.toJSON(), cam: state.cam, mic: state.mic });
    return;
  }
  if ('cam' in p || 'mic' in p) set({ ...('cam' in p ? { theirCam: p.cam } : {}), ...('mic' in p ? { theirMic: p.mic } : {}) });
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
      say({ sdp: s.pc.localDescription.toJSON(), cam: state.cam, mic: state.mic });
    }
    for (const c of s.waiting.splice(0)) await s.pc.addIceCandidate(c).catch(() => {});
  }
  if (p.ice) { if (s.pc?.remoteDescription) await s.pc.addIceCandidate(p.ice).catch(() => {}); else s.waiting.push(p.ice); }
}

function begin(patch, caller) {
  s = { caller, waiting: [], id: patch.id };
  s.ready = new Promise((resolve) => { s.isReady = resolve; });
  set({ ...patch, mic: true, cam: patch.kind === 'video', theirCam: patch.kind === 'video', theirMic: true, weak: false, since: 0, remote: null, small: false, ended: '' });
}
/** Leave the call on this device. `why` shows for a moment. */
function finish(why = 'over') {
  if (!s) return;
  const old = s;
  s = null;
  stopRing();
  clearTimeout(old.lost); clearTimeout(old.patience); clearInterval(old.knock);
  old.isReady();
  old.stream?.getTracks().forEach((t) => t.stop());
  old.pc?.close();
  if (old.line) api.dropChannel(old.line);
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
  stopRing();
  set({ phase: 'joining' });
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
  const [old] = s.stream.getVideoTracks();
  if (old) { // really off: the camera light goes out
    old.stop(); s.stream.removeTrack(old);
    await s.video?.sender.replaceTrack(null);
    set({ cam: false, tick: Date.now() }); say({ cam: false });
    return;
  }
  const fresh = await navigator.mediaDevices.getUserMedia({ video: { facingMode: s.facing || 'user', width: { ideal: 960 }, height: { ideal: 540 } } }).catch(() => { throw new Error('no_cam'); });
  if (!s) { fresh.getTracks().forEach((t) => t.stop()); return; }
  const [track] = fresh.getVideoTracks();
  s.stream.addTrack(track);
  await s.video?.sender.replaceTrack(track);
  set({ cam: true, tick: Date.now() }); say({ cam: true });
}
export async function flipCam() {
  if (!s?.stream?.getVideoTracks().length) return;
  s.facing = s.facing === 'environment' ? 'user' : 'environment';
  await toggleCam(); await toggleCam();
}
export const shrink = (small) => set({ small });

/** An incoming call, from the live line or from opening its notification. */
function incoming(call) {
  if (s) { if (s.id !== call.id) return; return; }
  if (Date.now() - new Date(call.created_at) > 55000) return;
  begin({ phase: 'ringing', id: call.id, chat: call.chat_id, kind: call.kind, other: call.from }, false);
  ring('in');
  const mine = s;
  mine.patience = setTimeout(() => { if (s === mine && state.phase === 'ringing') { mine.closed = true; finish('no_answer'); } }, 45000);
}
export function listenForCalls(myId) {
  const offCall = on('call', incoming);
  const offState = on('call_state', (k) => {
    if (!s || s.id !== k.id) return;
    if (k.status === 'active') {
      if (k.callee_id === myId && k.device !== DEVICE) { s.closed = true; finish('elsewhere'); }
      else if (s.caller) { stopRing(); clearTimeout(s.patience); set({ phase: 'joining' }); s.patience = setTimeout(() => { if (state.phase === 'joining') finish('lost'); }, 30000); }
    } else if (k.status !== 'ringing') { s.closed = true; finish(k.status === 'declined' && s.caller ? 'declined' : 'over'); }
  });
  const check = () => api.callRinging().then((k) => k && incoming(k)).catch(() => {});
  const offSync = on('resync', check);
  check();
  const bye = () => { if (s) finish(); };
  window.addEventListener('pagehide', bye);
  return () => { offCall(); offState(); offSync(); window.removeEventListener('pagehide', bye); bye(); };
}
