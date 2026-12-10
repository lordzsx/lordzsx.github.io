/**
 * File-name helpers: natural sort, episode / chapter number parsing, and the
 * fuzzy title matching used to find a work's folder inside a library folder.
 */

export const VIDEO_EXT = /\.(mp4|mkv|webm|m4v|mov)$/i;
export const COMIC_EXT = /\.(cbz|zip)$/i;
export const IMAGE_EXT = /\.(jpe?g|png|webp|gif|avif|bmp)$/i;
export const SUB_EXT = /\.(srt|vtt|ass|ssa)$/i;

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });
/** Natural order: "2" < "10", "Ep 01" < "Ep 02" < "Ep 10". */
export const naturalCompare = (a: string, b: string) => collator.compare(a, b);

export const stripExt = (name: string) => name.replace(/\.[a-z0-9]{2,4}$/i, '');

/** Hidden / system entries that are never media (macOS, Windows, dotfiles). */
export const isJunk = (name: string) => /^(\.|__MACOSX|Thumbs\.db$|desktop\.ini$)/i.test(name);

/**
 * Pull the episode / chapter number out of a file or folder name.
 *  "[Group] Title - 03 (1080p) [A1B2C3D4].mkv" → 3
 *  "Title S02E05.mp4" → 5 (season 2)
 *  "Chapter 105.5.cbz" → 105.5
 *  "الحلقة 12.mp4" → 12
 */
export function parseNumber(name: string): { num: number | null; season: number | null } {
  let s = stripExt(name);
  // drop CRC hashes, resolutions, codecs and release tags that carry digits
  s = s
    .replace(/\[[0-9A-F]{8}\]/gi, ' ')
    .replace(/\b(\d{3,4})p\b/gi, ' ')
    .replace(/\b[xh]\.?26[45]\b/gi, ' ')
    .replace(/\b(10|8)\s?bit\b/gi, ' ')
    .replace(/\b(aac|flac|opus|ac3|eac3)\s?\d(\.\d)?\b/gi, ' ')
    .replace(/(\d)v\d\b/gi, '$1').replace(/\bv\d\b/gi, ' ');

  const season = (() => { const m = s.match(/\bS(\d{1,2})\s?E\d+/i) || s.match(/\bseason\s?(\d{1,2})\b/i); return m ? parseInt(m[1], 10) : null; })();

  const tries: RegExp[] = [
    /\bS\d{1,2}\s?E(\d{1,4}(?:\.\d+)?)/i,
    /(?:episode|ep|e|chapter|chap|ch|c|#|الحلقة|حلقة|الفصل|فصل)[\s._-]*(\d{1,4}(?:\.\d+)?)/i,
    /\s-\s(\d{1,4}(?:\.\d+)?)(?:\s|$)/,
  ];
  for (const re of tries) {
    const m = s.match(re);
    if (m) return { num: parseFloat(m[1]), season };
  }
  // Fallback: the last standalone number that does not look like a year
  const all = [...s.matchAll(/(?:^|[^\d.])(\d{1,4}(?:\.\d+)?)(?![\d])/g)].map((m) => m[1]);
  const usable = all.filter((n) => !/^(19|20)\d{2}$/.test(n) || all.length === 1);
  if (usable.length) return { num: parseFloat(usable[usable.length - 1]), season };
  return { num: null, season };
}

/** Lower-case, strip punctuation / accents / season markers for comparing titles. */
export function normalizeTitle(t: string): string {
  return String(t || '')
    .normalize('NFKD').replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/\[[^\]]*\]|\([^)]*\)/g, ' ')        // [Group] (2024)
    .replace(/[’'`]/g, '')
    .replace(/[^a-z0-9؀-ۿ぀-ヿ一-鿿]+/g, ' ')
    .replace(/\b(the|a|an|season|part|cour|tv|ova|ona|movie)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Score how well a folder name matches any of a work's titles (0..1).
 * Exact normalized match = 1; otherwise token overlap (Jaccard) with a bonus
 * when one string fully contains the other.
 */
export function titleScore(folder: string, titles: string[]): number {
  const f = normalizeTitle(folder);
  if (!f) return 0;
  const fTok = new Set(f.split(' '));
  let best = 0;
  for (const raw of titles) {
    const t = normalizeTitle(raw);
    if (!t) continue;
    if (t === f) return 1;
    const tTok = new Set(t.split(' '));
    let inter = 0;
    tTok.forEach((x) => { if (fTok.has(x)) inter++; });
    const union = new Set([...fTok, ...tTok]).size || 1;
    let score = inter / union;
    if (f.includes(t) || t.includes(f)) score = Math.max(score, 0.85);
    best = Math.max(best, score);
  }
  return best;
}

export const MATCH_THRESHOLD = 0.6;
