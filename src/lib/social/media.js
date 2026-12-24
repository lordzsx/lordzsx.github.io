// Getting pictures, clips, sounds and files small enough to send, and sent.
import * as api from './api';
import { CLIP_SECONDS, clipPlan, toBars } from './format';

export const MAX_BYTES = 38 * 1024 * 1024;

const canvasFor = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });
const toBlob = (canvas, quality) => new Promise((resolve, reject) => {
  canvas.toBlob((b) => (b && b.type === 'image/webp' ? resolve(b) : canvas.toBlob((j) => (j ? resolve(j) : reject(new Error('bad_media'))), 'image/jpeg', quality)), 'image/webp', quality);
});
const ext = (type, fallback = 'bin') => ({ 'image/webp': 'webp', 'image/jpeg': 'jpg', 'image/png': 'png', 'image/gif': 'gif', 'video/mp4': 'mp4', 'video/webm': 'webm', 'audio/mp4': 'm4a', 'audio/webm': 'webm', 'audio/ogg': 'ogg' })[String(type).split(';')[0]] || fallback;
const newId = () => crypto.randomUUID();

/** Redrawing also drops the place and camera data photos carry. */
async function shrinkImage(file, max = 1600) {
  const picture = await createImageBitmap(file, { imageOrientation: 'from-image' }).catch(() => { throw new Error('bad_media'); });
  const scale = Math.min(1, max / Math.max(picture.width, picture.height));
  const canvas = canvasFor(Math.round(picture.width * scale), Math.round(picture.height * scale));
  canvas.getContext('2d').drawImage(picture, 0, 0, canvas.width, canvas.height);
  picture.close();
  return { blob: await toBlob(canvas, 0.82), w: canvas.width, h: canvas.height };
}

/** Length, size and a still from a clip. */
async function readVideo(file) {
  const url = URL.createObjectURL(file);
  const video = Object.assign(document.createElement('video'), { muted: true, playsInline: true, preload: 'auto', src: url });
  const wait = (event) => new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('bad_video')), 12000);
    video.addEventListener(event, () => { clearTimeout(t); resolve(); }, { once: true });
    video.addEventListener('error', () => { clearTimeout(t); reject(new Error('bad_video')); }, { once: true });
  });
  try {
    await wait('loadeddata');
    let dur = video.duration;
    if (!Number.isFinite(dur)) { // clips recorded in a browser do not state their length
      const ready = wait('durationchange'); video.currentTime = 1e7; await ready; dur = video.duration;
    }
    const seeked = wait('seeked'); video.currentTime = Math.min(0.3, dur / 3); await seeked;
    const scale = Math.min(1, 720 / Math.max(video.videoWidth, video.videoHeight));
    const canvas = canvasFor(Math.round(video.videoWidth * scale), Math.round(video.videoHeight * scale));
    canvas.getContext('2d').drawImage(video, 0, 0, canvas.width, canvas.height);
    return { dur, w: video.videoWidth, h: video.videoHeight, poster: await toBlob(canvas, 0.75) };
  } finally { video.removeAttribute('src'); video.load(); URL.revokeObjectURL(url); }
}

/** Re-encode on the device's own video chip. Null when this browser cannot. */
async function shrinkVideo(file, info, plan, onProgress, signal) {
  if (typeof VideoEncoder === 'undefined') return null;
  const awake = await navigator.wakeLock?.request('screen').catch(() => null); // a long clip takes minutes
  let job; const stop = () => job?.cancel().catch(() => {});
  try {
    const { Input, Output, Conversion, BlobSource, BufferTarget, Mp4OutputFormat, ALL_FORMATS, canEncodeAudio } = await import('mediabunny');
    const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
    const output = new Output({ format: new Mp4OutputFormat({ fastStart: 'in-memory' }), target: new BufferTarget() });
    const even = (n) => Math.round(n / 2) * 2;
    const scale = Math.min(1, plan.side / Math.min(info.w, info.h));
    // Some devices make AAC only at 96 kbit/s and above; Opus covers the light rates there.
    let sound = { codec: 'aac', bitrate: plan.audio };
    if (!(await canEncodeAudio('aac', { bitrate: plan.audio }))) sound = (await canEncodeAudio('opus', { bitrate: plan.audio })) ? { codec: 'opus', bitrate: plan.audio } : { bitrate: 96_000 };
    job = await Conversion.init({
      input, output,
      video: { width: even(info.w * scale), height: even(info.h * scale), fit: 'contain', codec: 'avc', bitrate: plan.video, ...(plan.fps ? { frameRate: plan.fps } : {}), forceTranscode: true },
      audio: sound,
    });
    const lost = job.discardedTracks.some((d) => ['undecodable_source_codec', 'no_encodable_target_codec', 'unknown_source_codec'].includes(d.reason));
    if (!job.isValid || lost) return null;
    job.onProgress = onProgress;
    signal?.addEventListener('abort', stop, { once: true });
    if (signal?.aborted) stop();
    await job.execute();
    return new Blob([output.target.buffer], { type: 'video/mp4' });
  } catch { return null; } finally { signal?.removeEventListener('abort', stop); awake?.release().catch(() => {}); }
}

const halt = (signal) => { if (signal?.aborted) throw new Error('stopped'); };
async function prepareVideo(file, { limit, onProgress, signal }) {
  const info = await readVideo(file);
  if (limit && info.dur > limit + 1) throw new Error(limit === CLIP_SECONDS.story ? 'story_long' : 'too_long');
  halt(signal);
  const plan = clipPlan(info.dur);
  let blob = file;
  // A clip already light enough for its length is sent as it is.
  if (file.size > Math.min(plan.bytes * 1.15, MAX_BYTES) || !/mp4|webm/.test(file.type)) {
    const small = await shrinkVideo(file, info, plan, onProgress, signal);
    halt(signal);
    if (small && small.size < file.size) blob = small;
  }
  if (blob.size > MAX_BYTES) throw new Error('too_big');
  return { blob, info };
}

/** Send one picked file to `folder` and describe it: what the message or post keeps. */
export async function sendFile(file, folder, { limit = 0, onProgress = () => {}, onUpload = () => {}, signal } = {}) {
  const path = (type, name) => `${folder}/${newId()}.${ext(type, (name?.split('.').pop() || 'bin').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 8) || 'bin')}`;
  if (/^image\/(?!svg|gif)/.test(file.type)) {
    const { blob, w, h } = await shrinkImage(file);
    return { type: 'image', path: await put(path(blob.type), blob), w, h, size: blob.size };
  }
  if (file.type.startsWith('video/')) {
    const { blob, info } = await prepareVideo(file, { limit, onProgress, signal });
    onUpload();
    const poster = await put(path(info.poster.type), info.poster);
    return { type: 'video', path: await put(path(blob.type), blob), poster, w: info.w, h: info.h, dur: Math.round(info.dur * 10) / 10, size: blob.size };
  }
  if (file.size > MAX_BYTES) throw new Error('too_big');
  if (file.type === 'image/gif') return { type: 'image', path: await put(path(file.type), file), size: file.size };
  // Anything else is only ever offered as a download.
  return { type: 'file', path: await put(path('', file.name), file, 'application/octet-stream'), name: file.name.slice(0, 120), size: file.size };
}
/** Hand a stored file to the device. A link already on this device needs no trip to the server. */
export async function saveFile(path, name) {
  const url = await api.fileUrl(path);
  drop(url.startsWith('blob:') ? url : `${url}&download=${encodeURIComponent(name)}`, name);
}
function drop(href, name) { const a = Object.assign(document.createElement('a'), { href, download: name, rel: 'noopener' }); document.body.append(a); a.click(); a.remove(); }
/** Only the sound of a clip, taken out on the device: nothing is stored twice. */
export async function saveSound(path, name, onProgress) {
  const { Input, Output, Conversion, BlobSource, UrlSource, BufferTarget, Mp4OutputFormat, OggOutputFormat, ALL_FORMATS } = await import('mediabunny');
  const url = await api.fileUrl(path);
  const input = new Input({ source: url.startsWith('blob:') ? new BlobSource(await (await fetch(url)).blob()) : new UrlSource(url), formats: ALL_FORMATS });
  const track = await input.getPrimaryAudioTrack();
  if (!track) throw new Error('no_sound');
  const ogg = ['opus', 'vorbis'].includes(track.codec);
  const output = new Output({ format: ogg ? new OggOutputFormat() : new Mp4OutputFormat({ fastStart: 'in-memory' }), target: new BufferTarget() });
  const job = await Conversion.init({ input, output, video: { discard: true } });
  if (!job.isValid) throw new Error('bad_media');
  job.onProgress = onProgress;
  await job.execute();
  const href = URL.createObjectURL(new Blob([output.target.buffer], { type: ogg ? 'audio/ogg' : 'audio/mp4' }));
  drop(href, `${name}.${ogg ? 'ogg' : 'm4a'}`);
  setTimeout(() => URL.revokeObjectURL(href), 60000);
}

async function put(path, blob, type) {
  await api.upload(path, blob, type);
  if (type !== 'application/octet-stream') api.rememberUrl(path, URL.createObjectURL(blob)); // mine shows at once
  return path;
}

/** Hold-free voice notes: start, watch the level, then finish or cancel. */
export async function recordVoice(onLevel) {
  let stream;
  try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }); } catch { throw new Error('no_mic'); }
  const type = ['audio/mp4', 'audio/webm;codecs=opus', 'audio/webm', 'audio/ogg'].find((t) => MediaRecorder.isTypeSupported?.(t)) || '';
  const recorder = new MediaRecorder(stream, { ...(type ? { mimeType: type } : {}), audioBitsPerSecond: 32000 });
  const parts = [];
  const levels = [];
  recorder.ondataavailable = (e) => { if (e.data.size) parts.push(e.data); };
  const audio = new AudioContext();
  const meter = audio.createAnalyser();
  meter.fftSize = 512;
  audio.createMediaStreamSource(stream).connect(meter);
  const wave = new Uint8Array(meter.fftSize);
  const started = Date.now();
  const timer = setInterval(() => {
    meter.getByteTimeDomainData(wave);
    let sum = 0;
    for (const v of wave) sum += ((v - 128) / 128) ** 2;
    const level = Math.sqrt(sum / wave.length);
    levels.push(level);
    onLevel((Date.now() - started) / 1000, level);
  }, 80);
  recorder.start(1000);
  const close = () => { clearInterval(timer); stream.getTracks().forEach((t) => t.stop()); audio.close().catch(() => {}); };
  return {
    cancel() { recorder.onstop = null; if (recorder.state !== 'inactive') recorder.stop(); close(); },
    finish: () => new Promise((resolve) => {
      const dur = Math.round((Date.now() - started) / 100) / 10;
      recorder.onstop = () => { close(); resolve({ blob: new Blob(parts, { type: recorder.mimeType || type }), dur, bars: toBars(levels) }); };
      recorder.stop();
    }),
  };
}
export async function sendVoice({ blob, dur, bars }, folder) {
  const type = blob.type.split(';')[0] || 'audio/webm';
  return { type: 'audio', path: await put(`${folder}/${newId()}.${ext(type, 'webm')}`, blob, type), dur, bars, size: blob.size };
}
