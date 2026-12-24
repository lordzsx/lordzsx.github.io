/**
 * Finds lines of lettering inside a video frame.
 *
 * A text reader fed the whole picture reads clouds and hair as letters, so the
 * frame is first reduced to the parts that look written: thin strokes clearly
 * lighter (or darker) than what is right around them, lined up in a row.
 * Everything here is plain arithmetic on pixels, so it can be tested alone.
 */

export function toGray(rgba, w, h) {
  const out = new Uint8ClampedArray(w * h);
  for (let i = 0, p = 0; i < out.length; i += 1, p += 4) out[i] = (rgba[p] * 77 + rgba[p + 1] * 150 + rgba[p + 2] * 29) >> 8;
  return out;
}

/** Average of the (2r+1) square around every pixel. */
export function boxMean(gray, w, h, r) {
  const sum = new Uint32Array((w + 1) * (h + 1));
  for (let y = 0; y < h; y += 1) {
    let row = 0;
    for (let x = 0; x < w; x += 1) {
      row += gray[y * w + x];
      sum[(y + 1) * (w + 1) + x + 1] = sum[y * (w + 1) + x + 1] + row;
    }
  }
  const out = new Uint8ClampedArray(w * h);
  for (let y = 0; y < h; y += 1) {
    const y0 = Math.max(0, y - r); const y1 = Math.min(h, y + r + 1);
    for (let x = 0; x < w; x += 1) {
      const x0 = Math.max(0, x - r); const x1 = Math.min(w, x + r + 1);
      const total = sum[y1 * (w + 1) + x1] - sum[y0 * (w + 1) + x1] - sum[y1 * (w + 1) + x0] + sum[y0 * (w + 1) + x0];
      out[y * w + x] = total / ((y1 - y0) * (x1 - x0));
    }
  }
  return out;
}

/** Connected groups of set pixels as { x0, y0, x1, y1, n } (x1/y1 exclusive). */
export function components(mask, w, h) {
  const label = new Int32Array(w * h);
  const stack = new Int32Array(w * h);
  const out = [];
  for (let start = 0; start < mask.length; start += 1) {
    if (!mask[start] || label[start]) continue;
    const id = out.length + 1;
    const box = { x0: w, y0: h, x1: 0, y1: 0, n: 0 };
    let top = 0;
    stack[top] = start; top += 1; label[start] = id;
    while (top) {
      top -= 1;
      const i = stack[top];
      const x = i % w; const y = (i - x) / w;
      box.n += 1;
      if (x < box.x0) box.x0 = x; if (x >= box.x1) box.x1 = x + 1;
      if (y < box.y0) box.y0 = y; if (y >= box.y1) box.y1 = y + 1;
      for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) {
        const nx = x + dx; const ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        const j = ny * w + nx;
        if (mask[j] && !label[j]) { label[j] = id; stack[top] = j; top += 1; }
      }
    }
    out.push(box);
  }
  return out;
}

const overlap = (a0, a1, b0, b1) => Math.min(a1, b1) - Math.max(a0, b0);

/** Join pieces of letters, then letters, into rows. */
export function groupRows(parts, frameH) {
  const rows = [];
  const maxH = frameH * 0.16;
  // Tall pieces first: they set the height of the row the small ones join.
  for (const p of [...parts].sort((a, b) => (b.y1 - b.y0) - (a.y1 - a.y0))) {
    const ph = p.y1 - p.y0;
    let best = null; let bestGap = Infinity;
    for (const r of rows) {
      const rh = r.y1 - r.y0;
      const shared = overlap(p.y0, p.y1, r.y0, r.y1);
      if (shared < Math.min(ph, rh) * 0.6 || Math.max(r.y1, p.y1) - Math.min(r.y0, p.y0) > rh * 1.3 + 1) continue;
      const gap = Math.max(0, -overlap(p.x0, p.x1, r.x0, r.x1));
      if (gap < bestGap && gap <= rh * 1.7) { best = r; bestGap = gap; }
    }
    if (best) {
      best.x0 = Math.min(best.x0, p.x0); best.x1 = Math.max(best.x1, p.x1);
      best.y0 = Math.min(best.y0, p.y0); best.y1 = Math.max(best.y1, p.y1);
      best.n += p.n; best.parts += 1;
    } else if (ph <= maxH) rows.push({ ...p, parts: 1 });
  }
  // Rows started from two ends of one line meet here.
  let merged = true;
  while (merged) {
    merged = false;
    for (let i = 0; i < rows.length && !merged; i += 1) for (let j = i + 1; j < rows.length; j += 1) {
      const a = rows[i]; const b = rows[j];
      const ah = a.y1 - a.y0; const bh = b.y1 - b.y0;
      const tall = Math.max(ah, bh);
      if (overlap(a.y0, a.y1, b.y0, b.y1) < Math.min(ah, bh) * 0.6) continue;
      if (Math.max(a.y1, b.y1) - Math.min(a.y0, b.y0) > tall * 1.3 + 1) continue;
      if (-overlap(a.x0, a.x1, b.x0, b.x1) > tall * 1.7) continue;
      rows[i] = { x0: Math.min(a.x0, b.x0), y0: Math.min(a.y0, b.y0), x1: Math.max(a.x1, b.x1), y1: Math.max(a.y1, b.y1), n: a.n + b.n, parts: a.parts + b.parts };
      rows.splice(j, 1);
      merged = true;
      break;
    }
  }
  return rows;
}

/** Strokes lighter (sign 1) or darker (sign -1) than their surroundings. */
export function strokeMask(gray, mean, sign, cut) {
  const mask = new Uint8Array(gray.length);
  for (let i = 0; i < gray.length; i += 1) if ((gray[i] - mean[i]) * sign > cut) mask[i] = 1;
  return mask;
}

/**
 * Rows that look like writing, best first:
 * [{ x0, y0, x1, y1, sign }] in pixels of the given frame.
 */
export function findTextRows(gray, w, h, { limit = 24, cut = 34 } = {}) {
  const mean = boxMean(gray, w, h, Math.max(6, Math.round(h / 45)));
  const found = [];
  for (const sign of [1, -1]) {
    const mask = strokeMask(gray, mean, sign, cut);
    const parts = components(mask, w, h).filter((c) => {
      const cw = c.x1 - c.x0; const ch = c.y1 - c.y0;
      return c.n >= 4 && ch <= h * 0.16 && cw <= h * 0.5 && Math.max(cw, ch) >= 3;
    });
    for (const r of groupRows(parts, h)) {
      const rw = r.x1 - r.x0; const rh = r.y1 - r.y0;
      const density = r.n / (rw * rh);
      if (rh < h * 0.018 || rw < rh * 1.2 || r.parts < 2 || density < 0.1 || density > 0.65) continue;
      found.push({ ...r, sign, density });
    }
  }
  return uniqueRows(found).sort((a, b) => b.n - a.n).slice(0, limit);
}

/**
 * Outlined lettering is found twice: once by its fill, once by its outline. The
 * inner find is the lettering; its cover grows a little to hide the outline.
 * An outer row that joins several inner ones (a job title and a name) gives way
 * to them, and an outer row that found much more replaces a mere fragment.
 */
export function uniqueRows(rows) {
  const area = (r) => (r.x1 - r.x0) * (r.y1 - r.y0);
  const shared = (a, b) => Math.max(0, overlap(a.x0, a.x1, b.x0, b.x1)) * Math.max(0, overlap(a.y0, a.y1, b.y0, b.y1));
  let out = [];
  for (const r of [...rows].sort((a, b) => area(a) - area(b))) {
    const own = { ...r, cover: { x0: r.x0, y0: r.y0, x1: r.x1, y1: r.y1 } };
    const inside = out.filter((k) => shared(k, r) > area(k) * 0.6);
    const filled = inside.reduce((sum, k) => sum + k.x1 - k.x0, 0);
    if (!inside.length) { out.push(own); continue; }
    if (filled < (r.x1 - r.x0) * 0.6) { out = [...out.filter((k) => !inside.includes(k)), own]; continue; }
    const reach = Math.ceil((r.y1 - r.y0) * 0.2);
    for (const k of inside) {
      const c = k.cover;
      k.cover = {
        x0: Math.max(k.x0 - reach, Math.min(c.x0, r.x0)), y0: Math.max(k.y0 - reach, Math.min(c.y0, r.y0)),
        x1: Math.min(k.x1 + reach, Math.max(c.x1, r.x1)), y1: Math.min(k.y1 + reach, Math.max(c.y1, r.y1)),
      };
    }
  }
  return out;
}

/** The same picture with its rows and columns swapped, so upright lines can be found as rows. */
export function transpose(gray, w, h) {
  const out = new Uint8ClampedArray(gray.length);
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) out[x * h + y] = gray[y * w + x];
  return out;
}

const flip = (b) => ({ ...b, x0: b.y0, y0: b.x0, x1: b.y1, y1: b.x1 });

/** Upright (top to bottom) lines of Japanese, in the picture's own coordinates. */
export function findTextColumns(gray, w, h, options) {
  return findTextRows(transpose(gray, w, h), h, w, options)
    .filter((r) => r.x1 - r.x0 > (r.y1 - r.y0) * 1.7)
    .map((r) => ({ ...flip(r), cover: flip(r.cover), vertical: true }));
}

/** Where to cut an upright line so every piece holds one letter: [[from, to], …]. */
export function letterCells(ink, size) {
  const cells = [];
  let from = -1;
  for (let y = 0; y <= ink.length; y += 1) {
    if (y < ink.length && ink[y]) { if (from < 0) from = y; } else if (from >= 0) { cells.push([from, y]); from = -1; }
  }
  // Letters such as 二 or 言 have empty rows inside them: join pieces up to one letter tall.
  const joined = [];
  for (const cell of cells) {
    const last = joined[joined.length - 1];
    if (last && cell[1] - last[0] <= size * 1.12) last[1] = cell[1]; else joined.push([...cell]);
  }
  // Letters that touch are cut evenly.
  return joined.flatMap(([a, b]) => {
    const n = Math.max(1, Math.round((b - a) / (size * 1.05)));
    return Array.from({ length: n }, (_, i) => [Math.round(a + ((b - a) * i) / n), Math.round(a + ((b - a) * (i + 1)) / n)]);
  });
}

/**
 * Colour of the lettering itself. With outlined letters the outline is what
 * meets the picture, so the fill is the strong strokes of the other kind.
 */
export function letterColor(rgba, gray, w, row) {
  const c = row.cover || row;
  const edge = [];
  for (let x = c.x0; x < c.x1; x += 1) edge.push(gray[c.y0 * w + x], gray[(c.y1 - 1) * w + x]);
  edge.sort((a, b) => a - b);
  const base = edge[edge.length >> 1];
  const cut = 32;
  let light = 0; let dark = 0; let lightFirst = 0; let darkFirst = 0;
  for (let y = c.y0; y < c.y1; y += 1) {
    let met = false;
    for (let x = c.x0; x < c.x1; x += 1) {
      const d = gray[y * w + x] - base;
      if (d > cut) { light += 1; if (!met) { lightFirst += 1; met = true; } } else if (d < -cut) { dark += 1; if (!met) { darkFirst += 1; met = true; } }
    }
  }
  const outlined = Math.min(light, dark) > Math.max(light, dark) * 0.2;
  let sign = light >= dark ? 1 : -1;
  if (outlined) sign = darkFirst >= lightFirst ? 1 : -1;
  const px = [];
  for (let y = c.y0; y < c.y1; y += 1) for (let x = c.x0; x < c.x1; x += 1) px.push(y * w + x);
  px.sort((a, b) => (gray[b] - gray[a]) * sign);
  const top = px.slice(0, Math.max(1, Math.round(px.length * 0.06)));
  const sum = [0, 0, 0];
  for (const i of top) for (let k = 0; k < 3; k += 1) sum[k] += rgba[i * 4 + k];
  return sum.map((v) => Math.round(v / top.length));
}

/** Best letter at every step, repeats and blanks removed: { text, sure } with sure 0–1. */
export function readSteps(scores, steps, classes, letters) {
  let text = ''; let total = 0; let count = 0; let prev = 0;
  for (let s = 0; s < steps; s += 1) {
    let best = 0; let top = -Infinity;
    for (let c = 0; c < classes; c += 1) { const v = scores[s * classes + c]; if (v > top) { top = v; best = c; } }
    if (best && best !== prev) { text += best <= letters.length ? letters[best - 1] : ' '; total += top; count += 1; }
    prev = best;
  }
  return { text: text.replace(/\s+/g, ' ').trim(), sure: count ? total / count : 0 };
}

const EASTERN = /[\u3040-\u30ff\u3400-\u9fff\uff66-\uff9f\uac00-\ud7af]/g;

/**
 * Is this worth translating, and from what? Clouds, hair and site marks also
 * come back as "text", so short or doubtful readings are dropped.
 */
export function readingLanguage(text, sure) {
  const east = (text.match(EASTERN) || []).length;
  if (east >= 2 && sure >= 0.72) return /[\uac00-\ud7af]/.test(text) ? 'auto' : 'ja';
  if (east === 1 && text.length === 1 && sure >= 0.97) return 'ja';
  const words = text.match(/[A-Za-z][A-Za-z'’]+/g) || [];
  if (!east && words.length >= 2 && words.join('').length >= text.replace(/\s/g, '').length * 0.75 && sure >= 0.86 && !/\.(com|net|org|tv|me|io)\b|www/i.test(text)) return 'en';
  return '';
}

/**
 * The picture as it would look without the lettering: every covered pixel is
 * blended from the nearest uncovered ones on its four sides, softened, and
 * faded at the edge so no patch outline shows.
 * Returns one { x, y, w, h, data } (RGBA) per box.
 */
export function fillBehind(rgba, w, h, boxes, feather = 3) {
  const covered = new Uint8Array(w * h);
  const clean = boxes.map((b) => ({ x0: Math.max(0, Math.floor(b.x0)), y0: Math.max(0, Math.floor(b.y0)), x1: Math.min(w, Math.ceil(b.x1)), y1: Math.min(h, Math.ceil(b.y1)) }));
  for (const b of clean) for (let y = b.y0; y < b.y1; y += 1) covered.fill(1, y * w + b.x0, y * w + b.x1);
  return clean.map((b) => {
    const bw = b.x1 - b.x0; const bh = b.y1 - b.y0;
    if (bw <= 0 || bh <= 0) return null;
    const left = new Int32Array(bh); const right = new Int32Array(bh); const up = new Int32Array(bw); const down = new Int32Array(bw);
    for (let y = 0; y < bh; y += 1) {
      let x = b.x0 - 1; while (x >= 0 && covered[(b.y0 + y) * w + x]) x -= 1; left[y] = x;
      x = b.x1; while (x < w && covered[(b.y0 + y) * w + x]) x += 1; right[y] = x;
    }
    for (let x = 0; x < bw; x += 1) {
      let y = b.y0 - 1; while (y >= 0 && covered[y * w + b.x0 + x]) y -= 1; up[x] = y;
      y = b.y1; while (y < h && covered[y * w + b.x0 + x]) y += 1; down[x] = y;
    }
    const raw = new Float32Array(bw * bh * 3);
    for (let y = 0; y < bh; y += 1) for (let x = 0; x < bw; x += 1) {
      const px = b.x0 + x; const py = b.y0 + y;
      let r = 0; let g = 0; let bl = 0; let sum = 0;
      const add = (i, d) => { const k = 1 / (d * d); r += rgba[i] * k; g += rgba[i + 1] * k; bl += rgba[i + 2] * k; sum += k; };
      if (left[y] >= 0) add((py * w + left[y]) * 4, px - left[y]);
      if (right[y] < w) add((py * w + right[y]) * 4, right[y] - px);
      if (up[x] >= 0) add((up[x] * w + px) * 4, py - up[x]);
      if (down[x] < h) add((down[x] * w + px) * 4, down[x] - py);
      const o = (y * bw + x) * 3;
      if (sum) { raw[o] = r / sum; raw[o + 1] = g / sum; raw[o + 2] = bl / sum; }
    }
    // Two gentle passes hide the streaks that single edge pixels leave.
    const radius = Math.max(1, Math.round(Math.min(bw, bh) / 7));
    let src = raw;
    for (const [dx, dy] of [[1, 0], [0, 1]]) {
      const out = new Float32Array(raw.length);
      for (let y = 0; y < bh; y += 1) for (let x = 0; x < bw; x += 1) for (let k = 0; k < 3; k += 1) {
        let total = 0; let n = 0;
        for (let d = -radius; d <= radius; d += 1) {
          const xx = x + dx * d; const yy = y + dy * d;
          if (xx < 0 || yy < 0 || xx >= bw || yy >= bh) continue;
          total += src[(yy * bw + xx) * 3 + k]; n += 1;
        }
        out[(y * bw + x) * 3 + k] = total / n;
      }
      src = out;
    }
    const data = new Uint8ClampedArray(bw * bh * 4);
    for (let y = 0; y < bh; y += 1) for (let x = 0; x < bw; x += 1) {
      const o = (y * bw + x) * 4; const i = (y * bw + x) * 3;
      const edge = Math.min(x + 1, y + 1, bw - x, bh - y);
      data[o] = src[i]; data[o + 1] = src[i + 1]; data[o + 2] = src[i + 2];
      data[o + 3] = 255 * Math.min(1, edge / (feather + 1));
    }
    return { x: b.x0, y: b.y0, w: bw, h: bh, data };
  });
}

/** What surrounds a box: its average colour, and whether that is artwork (busy) or a plain bubble. */
export function artAround(rgba, w, h, b) {
  const x0 = Math.max(0, Math.floor(b.x0)); const y0 = Math.max(0, Math.floor(b.y0));
  const x1 = Math.min(w - 1, Math.ceil(b.x1)); const y1 = Math.min(h - 1, Math.ceil(b.y1));
  const sum = [0, 0, 0]; const lights = [];
  const add = (x, y) => {
    const i = (y * w + x) * 4;
    for (let k = 0; k < 3; k += 1) sum[k] += rgba[i + k];
    lights.push(rgba[i] * 0.3 + rgba[i + 1] * 0.59 + rgba[i + 2] * 0.11);
  };
  for (let x = x0; x <= x1; x += 1) { add(x, y0); add(x, y1); }
  for (let y = y0; y <= y1; y += 1) { add(x0, y); add(x1, y); }
  const color = sum.map((v) => Math.round(v / lights.length));
  // A bubble's outline crosses the edge in a few places; artwork varies along most of it.
  lights.sort((a, c) => a - c);
  const at = (q) => lights[Math.floor((lights.length - 1) * q)];
  return { color, busy: at(0.8) - at(0.2) > 40 };
}

/** Small brightness print of a box, to tell whether its lettering is still on screen. */
export function boxPrint(gray, w, h, b, cols = 24, rows = 8) {
  const out = new Float32Array(cols * rows);
  const cut = (from, to, i, n, max) => Math.min(max, Math.max(0, Math.round(from + (i * (to - from)) / n)));
  let mean = 0;
  for (let r = 0; r < rows; r += 1) for (let c = 0; c < cols; c += 1) {
    const x0 = cut(b.x0, b.x1, c, cols, w - 1); const x1 = Math.max(x0 + 1, cut(b.x0, b.x1, c + 1, cols, w));
    const y0 = cut(b.y0, b.y1, r, rows, h - 1); const y1 = Math.max(y0 + 1, cut(b.y0, b.y1, r + 1, rows, h));
    let sum = 0;
    for (let y = y0; y < y1; y += 1) for (let x = x0; x < x1; x += 1) sum += gray[y * w + x];
    out[r * cols + c] = sum / ((x1 - x0) * (y1 - y0));
    mean += out[r * cols + c] / out.length;
  }
  for (let i = 0; i < out.length; i += 1) out[i] -= mean;
  return out;
}

/** 1 = same print, 0 = unrelated. */
export function samePrint(a, b) {
  let ab = 0; let aa = 0; let bb = 0;
  for (let i = 0; i < a.length; i += 1) { ab += a[i] * b[i]; aa += a[i] * a[i]; bb += b[i] * b[i]; }
  return aa && bb ? ab / Math.sqrt(aa * bb) : 0;
}
