/**
 * Tiny stale-while-revalidate cache for the AniList / MangaDex feeds.
 *
 * Cached data is returned synchronously (whatever its age) so a page paints its
 * real content on the first frame — no skeletons on repeat visits — and the
 * feed is refreshed silently in the background only when it is older than the TTL.
 */
import { isStale } from './bootPlan.js';
import { openedAt } from './bootState.js';

const PREFIX = 'zord_feed:';
const MAX_ENTRIES = 48;
const PRUNE_EVERY_MS = 30000;
let lastPrune = 0;

// In-memory mirror: avoids re-parsing JSON on every render.
const mem = new Map(); // key -> { ts, data }

function prune() {
  try {
    const entries = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (!k || !k.startsWith(PREFIX)) continue;
      let ts = 0;
      try { ts = JSON.parse(localStorage.getItem(k))?.ts || 0; } catch {}
      entries.push({ k, ts });
    }
    if (entries.length <= MAX_ENTRIES) return;
    entries.sort((a, b) => a.ts - b.ts)
      .slice(0, entries.length - MAX_ENTRIES)
      .forEach(e => localStorage.removeItem(e.k));
  } catch {}
}

/** Cached entry `{ ts, data }` for a feed key, or null. */
export function readFeed(key) {
  if (mem.has(key)) return mem.get(key);
  try {
    const raw = localStorage.getItem(PREFIX + key);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || !parsed.ts) return null;
    mem.set(key, parsed);
    return parsed;
  } catch {
    return null;
  }
}

/** Store a feed payload (array or object) under a key. */
export function writeFeed(key, data) {
  const entry = { ts: Date.now(), data };
  mem.set(key, entry);
  try {
    localStorage.setItem(PREFIX + key, JSON.stringify(entry));
    // Scanning every localStorage key after every feed write competes with
    // the page's first paint when several home rows refresh together.
    const now = Date.now();
    if (now - lastPrune > PRUNE_EVERY_MS) { lastPrune = now; prune(); }
  } catch {}
}

/**
 * Read-through helper: returns the cached value immediately plus a promise for
 * fresh data. `fresh` is true when the cache is still within its TTL.
 */
export function swrFeed(key, fetcher, ttlMs = 5 * 60 * 1000) {
  const cached = readFeed(key);
  const fresh = !!cached && !isStale(cached.ts, ttlMs, openedAt);
  const promise = fresh
    ? Promise.resolve(cached.data)
    : Promise.resolve()
        .then(fetcher)
        .then(data => { writeFeed(key, data); return data; })
        .catch(err => { if (cached) return cached.data; throw err; });
  return { data: cached ? cached.data : null, fresh, promise };
}