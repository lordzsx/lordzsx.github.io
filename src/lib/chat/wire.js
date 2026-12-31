// The other way for a call. Some networks let no two devices meet directly, yet
// chat messages still pass; then the voice, and a small picture, travel on that
// same line. Each message carries 140 ms of sound with the picture's frames, and
// silence is not sent: the free server allows two million messages a month.
const RATE = 48000;
const FRAME = 960; // 20 ms
const TICKS = 7; // frames in one message
const WORKLET = `
class Ear extends AudioWorkletProcessor {
  constructor() { super(); this.buf = new Float32Array(${FRAME}); this.n = 0; }
  process([input]) {
    const x = input[0];
    for (let i = 0; i < 128; i += 1) { this.buf[this.n] = x ? x[i] : 0; this.n += 1; if (this.n === ${FRAME}) { this.port.postMessage(this.buf); this.buf = new Float32Array(${FRAME}); this.n = 0; } }
    return true;
  }
}
class Mouth extends AudioWorkletProcessor {
  constructor() {
    super(); this.q = []; this.at = 0; this.have = 0; this.hold = 4800; this.wait = 4800; this.on = false;
    this.port.onmessage = ({ data }) => {
      this.q.push(data); this.have += data.length;
      if (this.have > ${RATE}) while (this.have > ${RATE * 0.3} && this.q.length > 1) { this.have -= this.q.shift().length - this.at; this.at = 0; } // fell behind: catch up
    };
  }
  process(_, [output]) {
    const out = output[0];
    if (!this.on) { if (!this.have) return true; this.wait -= 128; if (this.wait > 0) return true; this.on = true; this.since = 0; }
    for (let i = 0; i < out.length; i += 1) {
      if (!this.q.length) { // a gap: a short one after steady talk means the line is uneven, so keep a little more in hand
        this.on = false; this.have = 0; this.hold = Math.max(4800, Math.min(14400, this.since < ${RATE * 2} ? this.hold + 2400 : this.hold - 1200)); this.wait = this.hold; return true;
      }
      out[i] = this.q[0][this.at]; this.at += 1; this.have -= 1; this.since += 1;
      if (this.at >= this.q[0].length) { this.q.shift(); this.at = 0; }
    }
    return true;
  }
}
registerProcessor('zord-ear', Ear); registerProcessor('zord-mouth', Mouth);`;

const pack = (u8) => { let s = ''; for (let i = 0; i < u8.length; i += 8192) s += String.fromCharCode(...u8.subarray(i, i + 8192)); return btoa(s); };
const open = (b64) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));

/* The plain voice for browsers without Opus here: 16 kHz, one byte a sample (mu-law). */
export function toPlain(pcm) {
  const out = new Uint8Array(pcm.length / 3);
  for (let i = 0; i < out.length; i += 1) {
    const v = Math.max(-1, Math.min(1, (pcm[i * 3] + pcm[i * 3 + 1] + pcm[i * 3 + 2]) / 3));
    out[i] = Math.round((Math.sign(v) * Math.log1p(255 * Math.abs(v)) / Math.log(256) + 1) * 127.5);
  }
  return out;
}
export function fromPlain(u8) {
  const out = new Float32Array(u8.length * 3);
  let last = 0;
  for (let i = 0; i < u8.length; i += 1) {
    const y = u8[i] / 127.5 - 1;
    const v = Math.sign(y) * (Math.expm1(Math.abs(y) * Math.log(256)) / 255);
    for (let k = 0; k < 3; k += 1) out[i * 3 + k] = last + (v - last) * ((k + 1) / 3);
    last = v;
  }
  return out;
}

const VOICE = { codec: 'opus', sampleRate: RATE, numberOfChannels: 1, bitrate: 24000 };
/** Can this browser pack and open the small voice? Told to the other side, which then chooses. */
export async function smallVoice() {
  try { return (await window.AudioEncoder.isConfigSupported(VOICE)).supported && (await window.AudioDecoder.isConfigSupported(VOICE)).supported; } catch { return false; }
}

/**
 * tracks(): what I send now, { audio, video }. send(message) puts it on the line.
 * onVoice / onPicture hand over the other side's tracks.
 */
export async function openWire({ opus, tracks, send, onVoice, onPicture }) {
  const ctx = new AudioContext({ sampleRate: RATE, latencyHint: 'interactive' });
  const url = URL.createObjectURL(new Blob([WORKLET], { type: 'text/javascript' }));
  try { await ctx.audioWorklet.addModule(url); } catch (e) { ctx.close().catch(() => {}); throw e; } finally { URL.revokeObjectURL(url); }
  ctx.resume().catch(() => {});
  let gone = false; let n = 0; let ticks = 0;
  let voice = []; let film = []; let quiet = 99; const before = [];

  /* sound out */
  const ear = new AudioWorkletNode(ctx, 'zord-ear', { numberOfOutputs: 1 });
  const mute = ctx.createGain(); mute.gain.value = 0;
  ear.connect(mute).connect(ctx.destination); // a node that leads nowhere is not run
  let source = null; let from = null;
  const listen = () => {
    const { audio } = tracks();
    if (audio === from) return;
    source?.disconnect(); source = null; from = audio;
    if (audio) { source = ctx.createMediaStreamSource(new MediaStream([audio])); source.connect(ear); }
  };
  const encoder = opus ? new window.AudioEncoder({ output: (c) => { const b = new Uint8Array(c.byteLength); c.copyTo(b); voice.push(b); }, error: () => {} }) : null;
  encoder?.configure(VOICE);
  let stamp = 0;
  const say = (pcm) => {
    if (!encoder) { voice.push(toPlain(pcm)); return; }
    const d = new window.AudioData({ format: 'f32-planar', sampleRate: RATE, numberOfFrames: FRAME, numberOfChannels: 1, timestamp: stamp, data: pcm });
    stamp += 20000; encoder.encode(d); d.close();
  };
  const flush = (force) => {
    if (!voice.length && !film.length && !force) return;
    n += 1;
    send({ n, ...(voice.length ? { [opus ? 'o' : 'u']: voice.map(pack) } : {}), ...(film.length ? { v: film } : {}) });
    voice = []; film = []; last = Date.now();
  };
  let last = 0;
  ear.port.onmessage = ({ data: pcm }) => { // this is also the clock: timers sleep in a hidden page
    if (gone) return;
    let sum = 0; for (let i = 0; i < FRAME; i += 4) sum += pcm[i] * pcm[i];
    if (Math.sqrt(sum / (FRAME / 4)) > 0.002) { while (before.length) say(before.shift()); quiet = 0; } else quiet += 1;
    if (quiet < 25) say(pcm); else { before.push(pcm); if (before.length > 3) before.shift(); }
    ticks += 1;
    if (ticks % 25 === 0) listen();
    if (ticks % 5 === 0) look();
    if (ticks % TICKS === 0) flush(Date.now() - last > 3000); // and a sign of life in silence
  };

  /* picture out */
  const eye = Object.assign(document.createElement('video'), { muted: true, playsInline: true });
  const board = document.createElement('canvas'); const pen = board.getContext('2d', { willReadFrequently: true });
  let watching = null; let camera = null; let frames = 0; let key = true;
  const look = () => {
    const video = window.VideoEncoder ? tracks().video : null;
    if ((video || null) !== watching) { watching = video || null; eye.srcObject = video ? new MediaStream([video]) : null; if (video) eye.play().catch(() => {}); key = true; }
    if (!watching || !eye.videoWidth || (camera && camera.encodeQueueSize > 2)) return;
    const by = Math.min(1, 400 / Math.max(eye.videoWidth, eye.videoHeight));
    const w = Math.round(eye.videoWidth * by / 2) * 2; const h = Math.round(eye.videoHeight * by / 2) * 2;
    try {
      if (!camera || camera.state === 'closed') camera = new window.VideoEncoder({ output: (c) => { const b = new Uint8Array(c.byteLength); c.copyTo(b); film.push({ k: c.type === 'key' ? 1 : 0, d: pack(b) }); }, error: () => { key = true; } });
      if (board.width !== w || board.height !== h || camera.state === 'unconfigured') { board.width = w; board.height = h; camera.configure({ codec: 'vp8', width: w, height: h, bitrate: 140000, framerate: 10, latencyMode: 'realtime' }); key = true; }
      pen.drawImage(eye, 0, 0, w, h);
      const f = new window.VideoFrame(board, { timestamp: frames * 100000 });
      camera.encode(f, { keyFrame: key || frames % 40 === 0 }); f.close(); frames += 1; key = false;
    } catch { key = true; }
  };

  /* what comes in */
  const mouth = new AudioWorkletNode(ctx, 'zord-mouth', { numberOfInputs: 0, outputChannelCount: [1] });
  const out = ctx.createMediaStreamDestination(); mouth.connect(out);
  const hear = (pcm) => mouth.port.postMessage(pcm, [pcm.buffer]);
  let decoder = null; let heard = 0; let theirs = 0; let blind = true; let asked = 0;
  const screen = document.createElement('canvas'); const brush = screen.getContext('2d');
  let projector = null; let shown = null;
  onVoice(out.stream.getAudioTracks()[0]);
  const take = (m) => {
    if (gone || !m) return;
    if (m.key) key = true;
    if (Number.isFinite(m.n)) { if (m.n !== theirs + 1) blind = true; theirs = m.n; }
    try {
      if (Array.isArray(m.o) && window.AudioDecoder) {
        if (!decoder || decoder.state === 'closed') {
          decoder = new window.AudioDecoder({ output: (d) => { const pcm = new Float32Array(d.numberOfFrames); d.copyTo(pcm, { planeIndex: 0, format: 'f32-planar' }); d.close(); hear(pcm); }, error: () => {} });
          decoder.configure({ codec: 'opus', sampleRate: RATE, numberOfChannels: 1 });
        }
        for (const b of m.o.slice(0, 40)) { decoder.decode(new window.EncodedAudioChunk({ type: 'key', timestamp: heard, data: open(b) })); heard += 20000; }
      } else if (Array.isArray(m.u)) for (const b of m.u.slice(0, 40)) hear(fromPlain(open(b)));
      for (const f of Array.isArray(m.v) && window.VideoDecoder ? m.v.slice(0, 20) : []) {
        if (f.k) blind = false;
        if (blind) { if (Date.now() - asked > 1500) { asked = Date.now(); send({ key: 1 }); } continue; } // a piece is missing: wait for a whole picture
        if (!projector || projector.state === 'closed') {
          projector = new window.VideoDecoder({ output: (p) => { if (screen.width !== p.displayWidth || screen.height !== p.displayHeight) { screen.width = p.displayWidth; screen.height = p.displayHeight; } brush.drawImage(p, 0, 0); p.close(); if (!shown && !gone) { [shown] = screen.captureStream().getVideoTracks(); onPicture(shown); } }, error: () => { blind = true; } });
          projector.configure({ codec: 'vp8', optimizeForLatency: true });
        }
        projector.decode(new window.EncodedVideoChunk({ type: f.k ? 'key' : 'delta', timestamp: heard, data: open(f.d) }));
      }
    } catch { blind = true; }
  };
  listen();
  return {
    take, ctx,
    close() {
      if (gone) return;
      gone = true;
      [encoder, camera, decoder, projector].forEach((c) => { try { if (c && c.state !== 'closed') c.close(); } catch { /* already */ } });
      source?.disconnect(); eye.srcObject = null; shown?.stop();
      ctx.close().catch(() => {});
    },
  };
}
