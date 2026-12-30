// One work is one card. An account can still hold several rows for the same
// work (saved twice before the library was read in full), so reads fold them
// together and writes reach all of them.
const PLANNED = new Set(['', 'مشاهدة لاحقاً', 'قراءة لاحقاً', 'قريباً']);

export const isPlanned = (status) => PLANNED.has(String(status || ''));

export function workKey(item) {
  return String(item?.malId ?? item?.mal_id ?? '').replace(/^mal_/, '');
}

const time = (item) => new Date(item?.createdAt || 0).getTime() || 0;
const empty = (value) => value === null || value === undefined || value === '';

// Progress beats a plan; between two of a kind, the newer row is the later choice.
function better(a, b) {
  const pa = isPlanned(a.status);
  const pb = isPlanned(b.status);
  if (pa !== pb) return pa ? b : a;
  return time(b) > time(a) ? b : a;
}

/** Fold rows of the same work into one, in the place of the first of them. */
export function collapseSameWork(rows) {
  const at = new Map();
  const out = [];
  for (const row of rows || []) {
    const key = workKey(row);
    const index = key ? at.get(key) : undefined;
    if (index === undefined) {
      if (key) at.set(key, out.length);
      out.push(row);
      continue;
    }
    const keep = better(out[index], row);
    const other = keep === row ? out[index] : row;
    const merged = { ...keep };
    for (const [field, value] of Object.entries(other)) {
      if (empty(merged[field]) && !empty(value)) merged[field] = value;
    }
    out[index] = merged;
  }
  return out;
}

/** The given ids plus the ids of every other row that holds the same work. */
export function withTwins(rows, ids) {
  const wanted = new Set(ids);
  const keys = new Set();
  for (const row of rows || []) if (wanted.has(row.id) && workKey(row)) keys.add(workKey(row));
  if (keys.size) for (const row of rows) if (keys.has(workKey(row))) wanted.add(row.id);
  return [...wanted];
}
