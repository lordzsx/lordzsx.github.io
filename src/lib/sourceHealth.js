/**
 * sourceHealth — the scoring and circuit-breaker layer of the aggregator.
 *
 * The player asks for one episode; the aggregator tries sources in a stable,
 * measured order instead of whatever order the registry happens to use.
 * Health is device-local and intentionally small: it is telemetry, not user
 * content, so it can be discarded at any time without losing anything.
 */

const KEY = 'zord_source_health_v1';
const FAILURE_LIMIT = 3;
const OPEN_MS = 20 * 60 * 1000;
const HALF_OPEN_MS = 2 * 60 * 1000;
const MAX_SAMPLES = 24;

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const readAll = () => {
  try {
    const data = JSON.parse(localStorage.getItem(KEY) || '{}');
    return data && typeof data === 'object' ? data : {};
  } catch {
    return {};
  }
};
const writeAll = (data) => {
  try { localStorage.setItem(KEY, JSON.stringify(data)); } catch { /* optional telemetry */ }
};

export function resetSourceHealth() {
  try { localStorage.removeItem(KEY); } catch { /* ignore */ }
}

export function circuitState(entry, now = Date.now()) {
  if (!entry?.openUntil) return 'closed';
  if (entry.openUntil > now) return 'open';
  if (entry.openUntil > now - HALF_OPEN_MS) return 'half-open';
  return 'closed';
}

export function sourceHealth(id, now = Date.now()) {
  const entry = readAll()[id];
  if (!entry) return { id, state: 'closed', score: 50, attempts: 0, successes: 0, failures: 0 };
  return {
    id,
    ...entry,
    state: circuitState(entry, now),
    score: scoreEntry(entry, now),
  };
}

/**
 * @param {{ok:boolean, ttfb?:number, hasAr?:boolean, hasEn?:boolean, soft?:boolean,
 *          error?:string, now?:number}} outcome
 */
export function recordSourceOutcome(id, outcome = {}) {
  if (!id) return null;
  const now = outcome.now || Date.now();
  const all = readAll();
  const prev = all[id] || {};
  const ok = outcome.ok === true;
  const samples = Array.isArray(prev.samples) ? prev.samples.slice(-MAX_SAMPLES + 1) : [];
  if (ok && Number.isFinite(outcome.ttfb)) samples.push(clamp(Number(outcome.ttfb), 0, 60000));
  const next = {
    ...prev,
    attempts: (prev.attempts || 0) + 1,
    successes: (prev.successes || 0) + (ok ? 1 : 0),
    failures: ok ? 0 : (prev.failures || 0) + 1,
    consecutiveFailures: ok ? 0 : (prev.consecutiveFailures || 0) + 1,
    lastOkAt: ok ? now : prev.lastOkAt || 0,
    lastFailAt: ok ? prev.lastFailAt || 0 : now,
    lastError: ok ? '' : String(outcome.error || 'failed').slice(0, 160),
    lastTtfb: ok && Number.isFinite(outcome.ttfb) ? Number(outcome.ttfb) : prev.lastTtfb || 0,
    samples,
    soft: outcome.soft == null ? prev.soft === true : outcome.soft === true,
    hasAr: outcome.hasAr == null ? prev.hasAr === true : outcome.hasAr === true,
    hasEn: outcome.hasEn == null ? prev.hasEn === true : outcome.hasEn === true,
    openUntil: ok ? 0 : (prev.consecutiveFailures || 0) + 1 >= FAILURE_LIMIT ? now + OPEN_MS : prev.openUntil || 0,
  };
  all[id] = next;
  writeAll(all);
  return sourceHealth(id, now);
}

/** 0–100. Availability 45, speed 25, subtitle pack 20, stability 10. */
export function scoreEntry(entry = {}, now = Date.now()) {
  const attempts = Number(entry.attempts) || 0;
  if (!attempts) return 50;
  const successes = Number(entry.successes) || 0;
  const availability = (successes / Math.max(1, attempts)) * 45;
  const avg = entry.samples?.length
    ? entry.samples.reduce((sum, n) => sum + n, 0) / entry.samples.length
    : Number(entry.lastTtfb) || 0;
  const speed = avg > 0 ? clamp(25 - (avg / 8000) * 25, 0, 25) : 12.5;
  const pack = (entry.soft ? 10 : 0) + (entry.hasAr ? 5 : 0) + (entry.hasEn ? 5 : 0);
  const stability = entry.consecutiveFailures ? 0 : 10;
  const openPenalty = circuitState(entry, now) === 'open' ? 30 : 0;
  return Math.round(clamp(availability + speed + pack + stability - openPenalty, 0, 100));
}

export function isSourceOpen(source, now = Date.now()) {
  if (!source) return false;
  const id = source.key || source.id;
  return circuitState(readAll()[id], now) === 'open';
}

/**
 * Rank registry sources by health, requested language and subtitle promise.
 * A source that is circuit-open is moved to the end, never removed: the user
 * can still open it manually or retry after the cooldown.
 */
export function orderSourcesByScore(sources = [], { preferLang = 'ar', now = Date.now() } = {}) {
  return [...sources].sort((a, b) => {
    const ah = sourceHealth(a.key || a.id, now);
    const bh = sourceHealth(b.key || b.id, now);
    const ao = ah.state === 'open' ? 1 : 0;
    const bo = bh.state === 'open' ? 1 : 0;
    if (ao !== bo) return ao - bo;
    const al = String(a.lang || '').startsWith(preferLang) ? 0 : String(a.lang || '').startsWith('en') ? 1 : 2;
    const bl = String(b.lang || '').startsWith(preferLang) ? 0 : String(b.lang || '').startsWith('en') ? 1 : 2;
    if (al !== bl) return al - bl;
    if (bh.score !== ah.score) return bh.score - ah.score;
    return (a.priority || 99) - (b.priority || 99);
  });
}

export const SOURCE_HEALTH_CONSTANTS = Object.freeze({ FAILURE_LIMIT, OPEN_MS, HALF_OPEN_MS, MAX_SAMPLES });
