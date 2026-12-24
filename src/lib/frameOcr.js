// The text reader is downloaded only when a viewer asks for a frame to be
// translated, and then stays for the whole visit.
let worker = null;
let seq = 0;
const waiting = new Map();

function start() {
  if (worker) return worker;
  worker = new Worker(new URL('./ocr.worker.js', import.meta.url), { type: 'module' });
  worker.onmessage = ({ data }) => {
    const job = waiting.get(data.id);
    if (!job) return;
    if (data.progress != null) { job.onProgress?.(data.progress); return; }
    waiting.delete(data.id);
    if (data.error) job.reject(new Error(data.error)); else job.resolve(data.lines);
  };
  worker.onerror = (event) => {
    const failed = new Error(event?.message || 'text reader');
    waiting.forEach((job) => job.reject(failed));
    waiting.clear();
    worker?.terminate();
    worker = null;
  };
  return worker;
}

/**
 * Copy the picture on screen. Throws when the video's own site does not let
 * other pages read its pixels.
 */
export function grabFrame(video, maxWidth = 1280) {
  const scale = Math.min(1, maxWidth / video.videoWidth);
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(video.videoWidth * scale));
  canvas.height = Math.max(1, Math.round(video.videoHeight * scale));
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
  return ctx.getImageData(0, 0, canvas.width, canvas.height);
}

/** Every line of foreign text in the frame: [{ original, from, color, vertical, box }], box in % of the picture. */
export async function readFrameText(image, onProgress = null) {
  const { width, height } = image;
  const id = (seq += 1);
  const pixels = image.data.slice().buffer;
  const lines = await new Promise((resolve, reject) => {
    waiting.set(id, { resolve, reject, onProgress });
    start().postMessage({ id, width, height, pixels }, [pixels]);
  });
  return lines.map(({ text, from, box, color, vertical }) => {
    const pad = 2 + Math.min(box.x1 - box.x0, box.y1 - box.y0) * 0.12;
    const x0 = Math.max(0, box.x0 - pad); const y0 = Math.max(0, box.y0 - pad);
    const x1 = Math.min(width, box.x1 + pad); const y1 = Math.min(height, box.y1 + pad);
    return {
      original: text, text, from, color, vertical, kind: 'ocr',
      box: { x: (x0 / width) * 100, y: (y0 / height) * 100, w: ((x1 - x0) / width) * 100, h: ((y1 - y0) / height) * 100 },
    };
  });
}
