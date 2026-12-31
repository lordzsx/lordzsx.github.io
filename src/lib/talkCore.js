// What the episode and chapter discussions work out on the device. Pure, so it is unit-tested.

/** The furthest number in a set of marks, 0 when there is none. */
export function furthest(marks) {
  let top = 0;
  for (const mark of marks || []) {
    const n = Number(mark);
    if (Number.isFinite(n) && n > top) top = n;
  }
  return top;
}

/** Comments, oldest first, as threads. A reply whose first comment is gone is left out. */
export function threadsOf(comments) {
  const top = new Map();
  for (const c of comments || []) if (!c.parent_id) top.set(c.id, { ...c, replies: [] });
  for (const c of comments || []) if (c.parent_id) top.get(c.parent_id)?.replies.push(c);
  return [...top.values()];
}

/**
 * The order threads keep while the discussion is open: the most liked first, then the newest.
 * Threads that arrive later go on top, so nothing moves under the reader's finger.
 */
export function keepOrder(before, threads) {
  const known = new Set(before);
  const here = new Set(threads.map((t) => t.id));
  const fresh = threads.filter((t) => !known.has(t.id))
    .sort((a, b) => (before.length ? 0 : b.likes - a.likes) || Date.parse(b.created_at) - Date.parse(a.created_at))
    .map((t) => t.id);
  return [...fresh, ...before.filter((id) => here.has(id))];
}

/** The numbers offered at the top: those people talk about, and the ones around this one. */
export function numberStrip(counts, current, reached, last = 0) {
  const near = [Math.ceil(current) - 1, current, Math.floor(current) + 1, reached];
  const all = new Set([...counts.map((c) => Number(c.n)), ...near.filter((n) => n >= 1 && (!last || n <= last || n === current || n === reached))]);
  const by = new Map(counts.map((c) => [Number(c.n), Number(c.count)]));
  return [...all].sort((a, b) => a - b).map((n) => ({ n, count: by.get(n) || 0, locked: n > reached }));
}

const LATER = {
  anime: /(?:حلق[ةه]|episode|ep)\.?\s*(?:رقم\s*)?#?(\d{1,5})/gi,
  manga: /(?:فصل|chapter|ch)\.?\s*(?:رقم\s*)?#?(\d{1,5})/gi,
};
const westernDigits = (text) => String(text || '').replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x660));

/** An episode or chapter after `number` that the text names outside hidden parts, or null. */
export function laterNumber(text, number, type) {
  const open = westernDigits(text).replace(/\|\|(?=\S)[\s\S]*?\S\|\|/g, ' ');
  for (const hit of open.matchAll(LATER[type] || LATER.anime)) if (Number(hit[1]) > Number(number)) return Number(hit[1]);
  return null;
}

/** Puts ||hidden|| marks around the chosen words, or around everything. */
export function hideWords(text, from = 0, to = 0) {
  const start = to > from ? from : 0;
  const end = to > from ? to : text.length;
  const chosen = text.slice(start, end);
  const inner = chosen.replaceAll('||', '').trim();
  if (!inner) return text;
  const lead = chosen.match(/^\s*/)[0];
  const tail = chosen.match(/\s*$/)[0];
  return `${text.slice(0, start)}${lead}||${inner}||${tail}${text.slice(end)}`;
}
