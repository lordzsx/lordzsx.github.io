/**
 * Reads the lettering in one video frame, on the viewer's device and off the
 * main thread so playback stays smooth. See src/assets/ocr/README.md.
 */
import * as ort from 'onnxruntime-web/wasm';
import modelUrl from '../assets/ocr/screen-text.onnx?url';
import lettersUrl from '../assets/ocr/letters.txt?url';
import { findTextColumns, findTextRows, letterCells, letterColor, readSteps, readingLanguage, toGray } from './textRegions';

const ENGINE = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.31.1/dist/';
const TALL = 48;
let ready = null;

function load() {
  if (!ready) {
    ready = (async () => {
      ort.env.wasm.wasmPaths = ENGINE;
      ort.env.wasm.numThreads = 1;
      const [model, letters] = await Promise.all([
        fetch(modelUrl).then((r) => { if (!r.ok) throw new Error(`model ${r.status}`); return r.arrayBuffer(); }),
        fetch(lettersUrl).then((r) => { if (!r.ok) throw new Error(`letters ${r.status}`); return r.text(); }),
      ]);
      const session = await ort.InferenceSession.create(new Uint8Array(model), { executionProviders: ['wasm'] });
      return { session, letters: letters.split('\n') };
    })().catch((error) => { ready = null; throw error; });
  }
  return ready;
}

/** Cut a line out, 48 pixels tall, with an upright line laid out left to right. */
function lineCanvas(frame, gray, w, row) {
  const c = row.cover;
  if (!row.vertical) {
    const pad = 3;
    const sh = c.y1 - c.y0 + pad * 2; const sw = c.x1 - c.x0 + pad * 4;
    const width = Math.max(48, Math.min(1600, Math.round((sw * TALL) / sh)));
    const out = new OffscreenCanvas(width, TALL);
    const ctx = out.getContext('2d', { willReadFrequently: true });
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(frame, c.x0 - pad * 2, c.y0 - pad, sw, sh, 0, 0, width, TALL);
    return ctx.getImageData(0, 0, width, TALL);
  }
  const size = c.x1 - c.x0;
  const ink = [];
  for (let y = c.y0; y < c.y1; y += 1) {
    let lo = 255; let hi = 0;
    for (let x = c.x0; x < c.x1; x += 1) { const v = gray[y * w + x]; if (v < lo) lo = v; if (v > hi) hi = v; }
    ink.push(hi - lo > 45 ? 1 : 0);
  }
  const cells = letterCells(ink, size);
  const out = new OffscreenCanvas(Math.max(48, cells.length * TALL), TALL);
  const ctx = out.getContext('2d', { willReadFrequently: true });
  ctx.imageSmoothingQuality = 'high';
  cells.forEach(([a, b], i) => {
    const mid = c.y0 + (a + b) / 2; const side = size + 4;
    ctx.drawImage(frame, c.x0 - 2, mid - side / 2, side, side, i * TALL, 0, TALL, TALL);
  });
  return ctx.getImageData(0, 0, out.width, TALL);
}

async function readLine({ session, letters }, image) {
  const { data, width } = image;
  const plane = width * TALL;
  const input = new Float32Array(plane * 3);
  for (let i = 0; i < plane; i += 1) {
    input[i] = data[i * 4 + 2] / 127.5 - 1;
    input[plane + i] = data[i * 4 + 1] / 127.5 - 1;
    input[plane * 2 + i] = data[i * 4] / 127.5 - 1;
  }
  const result = await session.run({ [session.inputNames[0]]: new ort.Tensor('float32', input, [1, 3, TALL, width]) });
  const out = result[session.outputNames[0]];
  return readSteps(out.data, out.dims[1], out.dims[2], letters);
}

const touches = (a, b) => Math.min(a.x1, b.x1) > Math.max(a.x0, b.x0) && Math.min(a.y1, b.y1) > Math.max(a.y0, b.y0);

self.onmessage = async ({ data: { id, width: w, height: h, pixels } }) => {
  try {
    const engine = await load();
    const rgba = new Uint8ClampedArray(pixels);
    const frame = new OffscreenCanvas(w, h);
    frame.getContext('2d').putImageData(new ImageData(rgba, w, h), 0, 0);
    const gray = toGray(rgba, w, h);
    const lines = [];
    const rows = findTextRows(gray, w, h, { limit: 32 });
    const columns = findTextColumns(gray, w, h, { limit: 12 });
    const all = [...rows, ...columns];
    for (let i = 0; i < all.length; i += 1) {
      const row = all[i];
      if (row.vertical && lines.some((l) => touches(l.box, row.cover))) continue;
      const { text, sure } = await readLine(engine, lineCanvas(frame, gray, w, row));
      const from = readingLanguage(text, sure);
      if (from) lines.push({ text, from, sure, box: row.cover, vertical: !!row.vertical, color: letterColor(rgba, gray, w, row) });
      self.postMessage({ id, progress: (i + 1) / all.length });
    }
    self.postMessage({ id, lines });
  } catch (error) {
    self.postMessage({ id, error: String(error?.message || error) });
  }
};
