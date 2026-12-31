/**
 * What the reader likes, worked out from their own ratings, favourites and
 * lists, and which works fit it. Pure, so it can be tested; taste.js fetches.
 */
const DONE = 'مكتمل';
const DROPPED = 'متروك';
const WATCHING = new Set(['يشاهد حالياً', 'يقرأ حالياً']);
const PLANNED = new Set(['مشاهدة لاحقاً', 'قراءة لاحقاً']);

/** How much a work says about its reader: above 0 liked, below 0 disliked. Their own rating outranks everything else. */
export function likingOf({ rating, favorite, status }) {
  if (rating) return rating >= 7 ? rating - 5 : rating >= 5 ? 0.2 : rating - 6;
  if (status === DROPPED) return -1.5;
  const base = status === DONE ? 1 : WATCHING.has(status) ? 0.8 : PLANNED.has(status) ? 0.2 : 0;
  return base + (favorite ? 2 : 0);
}

export const genresOf = (text) => [...new Set(String(text || '').split(/[,،]/).map((g) => g.trim().toLowerCase()).filter(Boolean))];

/** Genre -> -1 … 1. One work alone cannot push a genre far. */
export function genreTaste(works) {
  const sums = new Map();
  for (const w of works) {
    const liking = likingOf(w);
    if (!liking) continue;
    for (const g of genresOf(w.genres)) {
      const at = sums.get(g) || { sum: 0, n: 0 };
      at.sum += liking; at.n += 1;
      sums.set(g, at);
    }
  }
  return new Map([...sums].map(([g, { sum, n }]) => [g, Math.max(-1, Math.min(1, sum / (n + 3) / 2))]));
}

export const SEEDS = 12;
/** The works to start from: the most liked ones, and a few more that change every day. */
export function pickSeeds(works, day = 0) {
  const liked = works.map((w) => ({ ...w, liking: likingOf(w) })).filter((w) => w.liking >= 0.8)
    .sort((a, b) => b.liking - a.liking || (b.at || 0) - (a.at || 0));
  const fixed = liked.slice(0, SEEDS / 2);
  const rest = liked.slice(SEEDS / 2, SEEDS / 2 + 30);
  const turn = rest.map((_, i) => rest[(i + day * (SEEDS / 2)) % rest.length]);
  return [...fixed, ...turn.slice(0, SEEDS / 2)];
}

/**
 * Votes of people who liked the same works. `found`: [{ seed, list: [{ id, votes }] }].
 * A seed's votes are measured against its own best, so a famous work does not
 * drown the others. Returns id -> { score, seed } with the seed that says most.
 */
export function countVotes(found) {
  const out = new Map();
  for (const { seed, list } of found) {
    const best = Math.max(1, ...list.map((r) => r.votes));
    for (const { id, votes } of list) {
      if (votes <= 0) continue;
      const add = seed.liking * (Math.log2(1 + votes) / Math.log2(1 + best));
      const have = out.get(id) || { score: 0, seed, top: 0 };
      have.score += add;
      if (add > have.top) { have.top = add; have.seed = seed; }
      out.set(id, have);
    }
  }
  return out;
}

/** Final order. The same reason in a row gets dull, so each repeat of a seed counts for less. */
export function arrange(candidates, taste, limit = 30) {
  const pool = candidates.map((c) => {
    const genres = genresOf(c.genres);
    const fit = genres.length ? genres.reduce((n, g) => n + (taste.get(g) || 0), 0) / genres.length : 0;
    return { ...c, value: c.score * (1 + fit) };
  });
  const used = new Map();
  const out = [];
  while (pool.length && out.length < limit) {
    let best = 0;
    let top = -Infinity;
    pool.forEach((c, i) => {
      const value = c.value * 0.7 ** (used.get(c.seed.key) || 0);
      if (value > top) { top = value; best = i; }
    });
    const [pick] = pool.splice(best, 1);
    used.set(pick.seed.key, (used.get(pick.seed.key) || 0) + 1);
    out.push(pick);
  }
  return out;
}

/** Which sentence explains a suggestion. */
export function reasonOf(seed) {
  if (seed.rating) return { kind: 'rated', title: seed.title, score: seed.rating };
  if (seed.favorite) return { kind: 'favorite', title: seed.title };
  return { kind: seed.status === DONE ? 'finished' : 'following', title: seed.title };
}
