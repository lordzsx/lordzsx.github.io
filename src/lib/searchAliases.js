/**
 * searchAliases — instant, client-side search intelligence.
 *
 * No network, no model: a small community dictionary of acronyms + Arabic
 * names, plus a typo-tolerant matcher. It turns "op", "jjk", "onepice" or
 * "ون بيس" into the real title before the search request leaves the device,
 * so every provider finds the work on the first try.
 */

// Community acronyms / short names → official English title.
export const ACRONYMS = {
  op: 'One Piece',
  jjk: 'Jujutsu Kaisen',
  dbz: 'Dragon Ball Z',
  db: 'Dragon Ball',
  aot: 'Attack on Titan',
  snk: 'Attack on Titan',
  sl: 'Solo Leveling',
  tbate: 'The Beginning After The End',
  orv: "Omniscient Reader's Viewpoint",
  lotm: 'Lord of the Mysteries',
  ri: 'Reverend Insanity',
  btth: 'Battle Through the Heavens',
  todg: 'Tales of Demons and Gods',
  mp: 'Martial Peak',
  mha: 'My Hero Academia',
  bnha: 'My Hero Academia',
  hxh: 'Hunter x Hunter',
  fmab: 'Fullmetal Alchemist Brotherhood',
  sao: 'Sword Art Online',
  kny: 'Demon Slayer',
  ds: 'Demon Slayer',
  tg: 'Tokyo Ghoul',
  opm: 'One Punch Man',
  bc: 'Black Clover',
  mha2: 'My Hero Academia',
  ngnl: 'No Game No Life',
  re0: 'Re:Zero',
  rezero: 'Re:Zero',
  oshi: 'Oshi no Ko',
  csm: 'Chainsaw Man',
  aotf: 'Attack on Titan',
  gim: 'The Gamer',
  gosu: 'Gosu',
  tcf: 'Trash of the Count’s Family',
  tdr: 'The Demon Prince Goes to the Academy',
  sss: 'SSS-Class Suicide Hunter',
  nmb: 'Nano Machine',
  fff: 'FFF-Class Trash Hero',
  rtn: 'Return of the Mount Hua Sect',
  mw: 'Martial World',
  wmw: 'Warlock of the Magus World',
  issth: 'I Shall Seal the Heavens',
  atg: 'Against the Gods',
  ccg: 'Coiling Dragon',
  dg: 'Desolate Era',
  sw: 'Stellar Transformations',
  tdg: 'Tales of Demons and Gods',
  tmk: 'The Max Level Hero has Returned!',
  vl: 'Villain to Kill',
  lms: 'The Legendary Mechanic',
  tls: 'The Last Summoner',
  tcf2: 'Trash of the Count’s Family',
  ptr: 'Player Who Returned 10,000 Years Later',
  // Popular English names for Chinese/Korean works (MAL sometimes lists a
  // literal translation instead of the name readers actually use).
  'the devil butler': 'Magic Emperor',
  'devil butler': 'Magic Emperor',
  'mo huang da guanjia': 'Magic Emperor',
  'demon king steward': 'Magic Emperor',
  // Arabic community names → official English title
  'ون بيس': 'One Piece',
  'هجوم العملاق': 'Attack on Titan',
  'هجوم العمالقة': 'Attack on Titan',
  'سولو ليفلينغ': 'Solo Leveling',
  'سولو ليفيلينغ': 'Solo Leveling',
  'قاتل الشياطين': 'Demon Slayer',
  'جوجوتسو كايسن': 'Jujutsu Kaisen',
  'بطل الأكاديمية': 'My Hero Academia',
  'طوكيو غول': 'Tokyo Ghoul',
  'ناروتو': 'Naruto',
  'بليتش': 'Bleach',
  'ون بنش مان': 'One Punch Man',
  'عملاق': 'Attack on Titan',
  'بداية بعد النهاية': 'The Beginning After The End',
  'قراءة الأفكار': "Omniscient Reader's Viewpoint",
  'المستوى المنفرد': 'Solo Leveling',
};

const normalize = (s = '') =>
  String(s)
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();

const compact = (s = '') => normalize(s).replace(/\s+/g, '');

// Bounded Levenshtein — enough for title-length strings.
function distance(a = '', b = '', max = 3) {
  if (a === b) return 0;
  if (Math.abs(a.length - b.length) > max) return max + 1;
  const prev = new Array(b.length + 1);
  const cur = new Array(b.length + 1);
  for (let j = 0; j <= b.length; j++) prev[j] = j;
  for (let i = 1; i <= a.length; i++) {
    cur[0] = i;
    let best = cur[0];
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
      if (cur[j] < best) best = cur[j];
    }
    if (best > max) return max + 1;
    for (let j = 0; j <= b.length; j++) prev[j] = cur[j];
  }
  return prev[b.length];
}

/** True when the query looks like a title fragment (2+ letters). */
export function isUsefulQuery(q) {
  return normalize(q).replace(/\s+/g, '').length >= 2;
}

/**
 * Returns the canonical title for an acronym, Arabic name, or a close typo.
 * '' when nothing confident was found — the caller keeps the raw query.
 */
export function expandSearchTerm(query = '') {
  const raw = query.trim();
  if (!isUsefulQuery(raw)) return '';
  const key = normalize(raw);
  const keyCompact = compact(raw);

  // Exact acronym / Arabic alias.
  const direct = ACRONYMS[key] || ACRONYMS[keyCompact];
  if (direct) return direct;

  // Typo tolerance only for short acronyms (e.g. "jjj" → "jjk"). It must
  // never rewrite a real word: "one", "the" and "my" are title fragments,
  // not misspelled acronyms, and hijacking them hid most search results.
  if (keyCompact.length >= 3 && keyCompact.length <= 5) {
    let best = '';
    let bestD = 2;
    for (const [k, v] of Object.entries(ACRONYMS)) {
      const kc = compact(k);
      if (kc.length < 3 || kc.length > 5) continue;
      const d = distance(keyCompact, kc, 1);
      if (d === 1 && d < bestD) { bestD = d; best = v; }
    }
    if (best) return best;
  }
  return '';
}

/** Normalise + strip punctuation for local comparisons. */
export const normalizeQuery = normalize;

/**
 * Fuzzy relevance score for a title against a query.
 * 0 = no match. Higher = better. Handles word prefixes, subsequences,
 * space-less matches and one/two-letter typos.
 */
export function fuzzyScore(query, title) {
  const q = normalize(query);
  const t = normalize(title);
  if (!q || !t) return 0;
  if (t === q) return 100;
  if (t.startsWith(q)) return 88;
  if (t.includes(q)) return 74;

  const qc = q.replace(/\s+/g, '');
  const tc = t.replace(/\s+/g, '');
  if (qc.length >= 3 && tc.includes(qc)) return 68;

  // Every query word starts a word in the title (in any order).
  const words = t.split(' ');
  const qWords = q.split(' ');
  if (qWords.length > 1 && qWords.every(w => words.some(x => x.startsWith(w)))) return 60;

  // Subsequence match ("slvlng" → "solo leveling").
  if (qc.length >= 3) {
    let i = 0;
    for (const ch of tc) if (ch === qc[i]) i++;
    if (i === qc.length) return 45;
  }

  // Typo tolerance for short queries on short titles.
  if (qc.length >= 3 && qc.length <= 12) {
    const d = distance(qc, tc.slice(0, Math.max(qc.length, 12)), 2);
    if (d <= 2) return 40 - d * 5;
  }
  return 0;
}

/** Best score of a query against any known title of a work. */
export function bestTitleScore(query, titles = []) {
  let best = 0;
  for (const t of titles) {
    if (!t) continue;
    const s = fuzzyScore(query, t);
    if (s > best) best = s;
  }
  return best;
}
