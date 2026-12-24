/**
 * Plain-text side of the novel reader: decoding a file of unknown encoding and
 * cutting it into chapters. No DOM here, so it is unit-tested directly.
 */

const RTL = /[\u0590-\u08FF\uFB1D-\uFDFF\uFE70-\uFEFF]/g;
const LTR = /[A-Za-z\u00C0-\u024F\u0400-\u04FF\u3040-\u30FF\u4E00-\u9FFF\uAC00-\uD7AF]/g;

/** 'rtl' | 'ltr' from the letters the text really uses. */
export function textDirection(text) {
  const sample = String(text || '').slice(0, 6000);
  const rtl = (sample.match(RTL) || []).length;
  const ltr = (sample.match(LTR) || []).length;
  return rtl > ltr ? 'rtl' : 'ltr';
}

/** UTF-8 and UTF-16, then the old Arabic Windows encoding many files still use. */
export function decodeText(buffer) {
  const bytes = new Uint8Array(buffer);
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder('utf-16le').decode(bytes);
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder('utf-16be').decode(bytes);
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes).replace(/^\uFEFF/, '');
  } catch {
    const arabic = new TextDecoder('windows-1256').decode(bytes);
    const latin = new TextDecoder('windows-1252').decode(bytes);
    // Western accents decoded as Arabic give a few stray letters, real Arabic
    // gives mostly Arabic letters.
    return textDirection(arabic) === 'rtl' ? arabic : latin;
  }
}

const NUMBER = '(?:\\d+|[\u0660-\u0669]+|[ivxlcdm]+\\b|one\\b|two\\b|three\\b|four\\b|five\\b|six\\b|seven\\b|eight\\b|nine\\b|ten\\b)';
const HEADING = new RegExp(
  '^(?:'
  + `(?:chapter|volume|book|part|episode|act)\\s+${NUMBER}`
  + '|(?:prologue|epilogue|afterword|interlude|foreword)(?=$|[\\s:.\\-–—])'
  + '|(?:ال)?(?:فصل|باب|جزء|مجلد|حلقة)\\s+(?:ال\\S+|\\d+|[\u0660-\u0669]+)'
  + '|(?:المقدمة|مقدمة|الخاتمة|خاتمة|تمهيد|التمهيد)(?=$|[\\s:.\\-–—])'
  + '|第\\s*[\\d一二三四五六七八九十百千〇零]+\\s*[章話回卷]'
  + ')', 'i',
);

/** A short line on its own that names a chapter, not a sentence that starts like one. */
export function isHeading(line) {
  const text = String(line || '').trim().replace(/^[#*=\-\s]+|[#*=\-\s]+$/g, '');
  if (!text || text.length > 90) return false;
  if (!HEADING.test(text)) return false;
  return !/[،,;؛]$/.test(text) && !(text.length > 60 && /[.!?؟]$/.test(text));
}

const cleanHeading = (line) => line.trim().replace(/^[#*=\-\s]+|[#*=\-\s]+$/g, '');

/** Lines to paragraphs. Files wrapped at a fixed width are joined back together. */
export function paragraphsOf(lines) {
  const filled = lines.filter((line) => line.trim());
  if (!filled.length) return [];
  const blanks = lines.length - filled.length;
  const lengths = filled.map((line) => line.length).sort((a, b) => a - b);
  const typical = lengths[Math.floor(lengths.length * 0.75)];
  const wrapped = blanks > 0 && filled.length > blanks * 1.8 && typical >= 45 && typical <= 100
    && lengths[lengths.length - 1] <= typical * 1.35;
  if (!wrapped) return filled.map((line) => line.trim());
  const out = [];
  let current = [];
  for (const line of lines) {
    if (line.trim()) { current.push(line.trim()); continue; }
    if (current.length) out.push(current.join(' '));
    current = [];
  }
  if (current.length) out.push(current.join(' '));
  return out;
}

const PART_SIZE = 18000;

/**
 * [{ title, paragraphs }]. `title` is empty for a part the file gives no name.
 */
export function splitChapters(text) {
  const lines = String(text || '').replace(/\r\n?/g, '\n').split('\n');
  const marks = [];
  lines.forEach((line, i) => { if (isHeading(line)) marks.push(i); });
  // A table of contents at the top repeats every heading with nothing between.
  const real = marks.filter((at, i) => {
    const end = marks[i + 1] ?? lines.length;
    return lines.slice(at + 1, end).some((line) => line.trim());
  });
  if (real.length >= 2) {
    const chapters = [];
    const before = paragraphsOf(lines.slice(0, real[0]).filter((line) => !isHeading(line)));
    if (before.join('').length > 200) chapters.push({ title: '', paragraphs: before });
    real.forEach((at, i) => {
      chapters.push({ title: cleanHeading(lines[at]), paragraphs: paragraphsOf(lines.slice(at + 1, real[i + 1] ?? lines.length).filter((line) => !isHeading(line))) });
    });
    return chapters;
  }
  const chapters = [];
  let part = [];
  let size = 0;
  for (const paragraph of paragraphsOf(lines)) {
    part.push(paragraph);
    size += paragraph.length;
    if (size >= PART_SIZE) { chapters.push({ title: '', paragraphs: part }); part = []; size = 0; }
  }
  if (part.length) chapters.push({ title: '', paragraphs: part });
  return chapters;
}

/** Resolve a link inside an EPUB: ('OEBPS/text/a.xhtml', '../img/b.png#x'). */
export function resolvePath(from, href) {
  const [raw, anchor = ''] = String(href || '').split('#');
  let path = raw;
  try { path = decodeURIComponent(raw); } catch { /* keep the raw name */ }
  if (!path) return { path: from, anchor };
  const parts = path.startsWith('/') ? [] : from.split('/').slice(0, -1);
  for (const piece of path.split('/')) {
    if (piece === '..') parts.pop();
    else if (piece && piece !== '.') parts.push(piece);
  }
  return { path: parts.join('/'), anchor };
}

/** How far into the whole book a position is, 0 to 100. */
export function bookPercent(sizes, chapter, ratio) {
  const total = sizes.reduce((sum, n) => sum + n, 0);
  if (!total) return 0;
  const before = sizes.slice(0, chapter).reduce((sum, n) => sum + n, 0);
  const pct = ((before + (sizes[chapter] || 0) * Math.max(0, Math.min(1, ratio || 0))) / total) * 100;
  return Math.max(0, Math.min(100, Math.round(pct * 10) / 10));
}

/** The chapter and place a percentage of the book falls on. */
export function placeAtPercent(sizes, percent) {
  const total = sizes.reduce((sum, n) => sum + n, 0);
  let left = (total * Math.max(0, Math.min(100, percent))) / 100;
  for (let i = 0; i < sizes.length; i += 1) {
    if (left <= sizes[i] || i === sizes.length - 1) return { chapter: i, ratio: sizes[i] ? Math.min(1, left / sizes[i]) : 0 };
    left -= sizes[i];
  }
  return { chapter: 0, ratio: 0 };
}
