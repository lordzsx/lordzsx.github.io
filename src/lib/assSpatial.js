// Spatial ASS/SSA signs. Dialogue stays with the native caption track; only
// positioned lines (\pos/\move) become frame-anchored signs.
const DEFAULT_X = 1280;
const DEFAULT_Y = 720;

const toSec = (h, m, s, ms = '0') => Number(h) * 3600 + Number(m) * 60 + Number(s) + Number(String(ms).padEnd(3, '0').slice(0, 3)) / 1000;

function parseTime(value) {
  const m = String(value || '').match(/(\d+):(\d{2}):(\d{2})[.:](\d{1,3})/);
  return m ? toSec(m[1], m[2], m[3], m[4]) : 0;
}

function tagNumber(tags, name, fallback = 0) {
  const re = new RegExp(`\\\\${name}\\(([^)]*)\\)`, 'i');
  const m = tags.match(re);
  if (!m) return fallback;
  const n = Number.parseFloat(m[1].split(',')[0]);
  return Number.isFinite(n) ? n : fallback;
}

function posFromTags(tags) {
  const pos = tags.match(/\\pos\(([^)]*)\)/i);
  if (pos) {
    const [x, y] = pos[1].split(',').map(Number);
    if (Number.isFinite(x) && Number.isFinite(y)) return { x, y };
  }
  const move = tags.match(/\\move\(([^)]*)\)/i);
  if (move) {
    const [x, y] = move[1].split(',').map(Number);
    if (Number.isFinite(x) && Number.isFinite(y)) return { x, y };
  }
  return null;
}

function stripAss(text) {
  return String(text || '')
    .replace(/\{[^}]*\}/g, '')
    .replace(/\\N/gi, '\n')
    .replace(/\\h/gi, ' ')
    .trim();
}

function textWidth(text, fontSize) {
  const units = [...String(text || '')].reduce((n, ch) => n + (/[\u3000-\u9fff\uff00-\uffef]/.test(ch) ? 1 : 0.58), 0);
  return Math.max(fontSize * 1.4, units * fontSize * 0.92);
}

/**
 * Parse the positioned signs in an ASS/SSA file into percentage boxes relative
 * to the video frame. Unpositioned dialogue is deliberately ignored so it does
 * not duplicate the normal bottom captions.
 */
export function parseAssSpatial(text) {
  const src = String(text || '').replace(/^\uFEFF/, '');
  const playRes = { x: DEFAULT_X, y: DEFAULT_Y };
  const styles = new Map();
  let section = '';
  let styleFormat = null;
  let eventFormat = null;
  const signs = [];

  for (const raw of src.split(/\r?\n/)) {
    const line = raw.trim();
    const sec = line.match(/^\[([^\]]+)\]/);
    if (sec) { section = sec[1].toLowerCase(); continue; }
    if (section === 'script info') {
      const x = line.match(/^PlayResX\s*:\s*(\d+)/i);
      const y = line.match(/^PlayResY\s*:\s*(\d+)/i);
      if (x) playRes.x = Math.max(1, Number(x[1]));
      if (y) playRes.y = Math.max(1, Number(y[1]));
      continue;
    }
    if (section === 'v4+ styles' || section === 'v4 styles') {
      if (/^format\s*:/i.test(line)) {
        styleFormat = line.slice(line.indexOf(':') + 1).split(',').map(s => s.trim().toLowerCase());
        continue;
      }
      if (!/^style\s*:/i.test(line) || !styleFormat) continue;
      const parts = line.slice(line.indexOf(':') + 1).split(',');
      const get = (key) => String(parts[styleFormat.indexOf(key)] || '').trim();
      const name = get('name');
      if (!name) continue;
      styles.set(name.toLowerCase(), {
        fontSize: Number.parseFloat(get('fontsize')) || 40,
        alignment: Number.parseInt(get('alignment'), 10) || 2,
      });
      continue;
    }
    if (section !== 'events') continue;
    if (/^format\s*:/i.test(line)) {
      eventFormat = line.slice(line.indexOf(':') + 1).split(',').map(s => s.trim().toLowerCase());
      continue;
    }
    if (!/^dialogue\s*:/i.test(line) || !eventFormat) continue;
    const parts = line.slice(line.indexOf(':') + 1).split(',');
    const textIdx = eventFormat.indexOf('text');
    if (textIdx < 0) continue;
    const fields = [...parts.slice(0, textIdx), parts.slice(textIdx).join(',')];
    const get = (key) => String(fields[eventFormat.indexOf(key)] || '').trim();
    const tags = (get('text').match(/\{[^}]*\}/g) || []).join('');
    if (/\\p[1-9]/i.test(tags)) continue;
    const pos = posFromTags(tags);
    if (!pos) continue;
    const original = stripAss(get('text'));
    if (!original || /^m\s+-?\d/i.test(original)) continue;

    const style = styles.get(get('style').toLowerCase()) || { fontSize: 40, alignment: 2 };
    const fontSize = Math.max(8, tagNumber(tags, 'fs', style.fontSize));
    const anchor = Math.min(9, Math.max(1, Math.round(tagNumber(tags, 'an', style.alignment))));
    const wPct = Math.min(72, Math.max(5, (textWidth(original, fontSize) / playRes.x) * 100));
    const hPct = Math.min(24, Math.max(2.5, ((fontSize * 1.35) / playRes.y) * 100));
    let xPct = (pos.x / playRes.x) * 100;
    let yPct = (pos.y / playRes.y) * 100;
    // ASS anchors: 1-3 bottom, 4-6 middle, 7-9 top; 1/4/7 left, 2/5/8 center, 3/6/9 right.
    if (anchor <= 3) yPct -= hPct;
    else if (anchor <= 6) yPct -= hPct / 2;
    const col = ((anchor - 1) % 3);
    if (col === 1) xPct -= wPct / 2;
    else if (col === 2) xPct -= wPct;
    xPct = Math.max(0, Math.min(100 - wPct, xPct));
    yPct = Math.max(0, Math.min(100 - hPct, yPct));

    signs.push({
      id: `ass-${signs.length}-${Math.round(pos.x)}-${Math.round(pos.y)}`,
      start: parseTime(get('start')),
      end: Math.max(parseTime(get('start')) + 0.2, parseTime(get('end'))),
      original,
      text: original,
      box: { x: xPct, y: yPct, w: wPct, h: hPct },
      kind: 'ass',
    });
  }
  return signs.sort((a, b) => a.start - b.start);
}

export function activeSpatialSigns(signs, time) {
  const at = Number(time) || 0;
  return (signs || []).filter((sign) => sign.start <= at && sign.end >= at);
}
