/**
 * Story order, not release order. AniList's PREQUEL/SEQUEL graph gives the
 * main chain (Season 1 → Season 2 → …); side stories, summaries and
 * alternative versions follow it in year order. Cycles are tolerated.
 */
const FORMAT_RANK = {
  TV: 0, TV_SHORT: 1, ONA: 2, MANGA: 3, NOVEL: 4, MOVIE: 5,
  OVA: 6, SPECIAL: 7, ONE_SHOT: 8, MUSIC: 9,
};

const byStableOrder = (a, b) => (
  (FORMAT_RANK[a.format] ?? 20) - (FORMAT_RANK[b.format] ?? 20)
  || (a.year || 9999) - (b.year || 9999)
  || String(a.title || '').localeCompare(String(b.title || ''))
);

export function orderFranchiseTimeline(entries = [], edges = [], rootId = null) {
  const list = entries.filter(Boolean);
  const byId = new Map(list.map((e) => [String(e.aniListId ?? e.id), e]));
  const sequel = new Map();
  const indegree = new Map(list.map((e) => [String(e.aniListId ?? e.id), 0]));

  for (const edge of edges) {
    if (edge?.relationType !== 'SEQUEL') continue;
    const from = String(edge.from);
    const to = String(edge.to);
    if (!byId.has(from) || !byId.has(to) || from === to) continue;
    const out = sequel.get(from) || [];
    if (!out.includes(to)) {
      out.push(to);
      sequel.set(from, out);
      indegree.set(to, (indegree.get(to) || 0) + 1);
    }
  }

  const queue = [...indegree.entries()]
    .filter(([, n]) => n === 0)
    .map(([id]) => byId.get(id))
    .sort((a, b) => {
      if (String(a.aniListId ?? a.id) === String(rootId)) return -1;
      if (String(b.aniListId ?? b.id) === String(rootId)) return 1;
      return byStableOrder(a, b);
    });

  const ordered = [];
  const seen = new Set();
  while (queue.length) {
    const node = queue.shift();
    const id = String(node.aniListId ?? node.id);
    if (seen.has(id)) continue;
    seen.add(id);
    ordered.push(node);
    const next = (sequel.get(id) || []).map((n) => byId.get(n)).filter(Boolean);
    for (const n of next) {
      const nid = String(n.aniListId ?? n.id);
      indegree.set(nid, Math.max(0, (indegree.get(nid) || 0) - 1));
      if (indegree.get(nid) === 0) queue.push(n);
    }
    queue.sort(byStableOrder);
  }

  // A relation cycle (or disconnected side stories) must still show every
  // part, never an empty timeline.
  const rest = list.filter((e) => !seen.has(String(e.aniListId ?? e.id))).sort(byStableOrder);
  return [...ordered, ...rest].map((e, i) => ({ ...e, timelineIndex: i + 1 }));
}
