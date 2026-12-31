/**
 * Unified Jikan (MyAnimeList) API client — stale-while-revalidate.
 *
 * Every page fetches through this so the whole app uses ONE robust method:
 *  - returns a cached response INSTANTLY if present (fresh or stale)
 *  - when stale, fires a silent background refresh so the cache stays current
 *  - when no cache, fetches live with short retries, then falls back to
 *    AniList GraphQL (normalized to Jikan shape) so cards always render
 *  - prunes oldest entries automatically when localStorage quota is hit
 */

import { anilistFallback } from './anilist';
import { isBlocked, withSection } from './contentFilter';
import { isStale } from './bootPlan.js';
import { openedAt } from './bootState.js';

const JIKAN_BASE = 'https://api.jikan.moe/v4';
const MAX_ATTEMPTS = 2;        // interactive requests: two tries, never more
const BASE_DELAY = 400;
const ATTEMPT_TIMEOUT = 6000;  // 6s per attempt — a detail page can't hang 25s+

const CACHE_PREFIX = 'zord_jikan_cache:';
const CACHE_TTL = 60 * 60 * 1000; // 1 hour — serve fresh; refresh in background when stale

function cacheKey(path) { return CACHE_PREFIX + path; }

function readCache(path) {
  try {
    if (typeof localStorage === 'undefined') return null;
    const raw = localStorage.getItem(cacheKey(path));
    if (!raw) return null;
    const entry = JSON.parse(raw);
    if (!entry || typeof entry !== 'object') return null;
    if (Array.isArray(entry.data) && entry.data.length === 0) return null; // never serve a cached empty list
    return entry; // { data, pagination, ts }
  } catch { return null; }
}

function getAllCacheKeys() {
  const keys = [];
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    if (k && k.startsWith(CACHE_PREFIX)) keys.push(k);
  }
  return keys;
}

function pruneOldest(fraction) {
  const entries = getAllCacheKeys().map(k => {
    let ts = 0;
    try { const e = JSON.parse(localStorage.getItem(k)); ts = e?.ts || 0; } catch {}
    return { k, ts };
  }).sort((a, b) => a.ts - b.ts);
  const n = Math.max(1, Math.floor(entries.length * fraction));
  for (let i = 0; i < n && i < entries.length; i++) localStorage.removeItem(entries[i].k);
}

function writeCache(path, json) {
  if (Array.isArray(json?.data) && json.data.length === 0) return; // don't cache empty lists
  try {
    if (typeof localStorage === 'undefined') return;
    const payload = JSON.stringify({ data: json.data, pagination: json.pagination, ts: Date.now() });
    try {
      localStorage.setItem(cacheKey(path), payload);
    } catch {
      // quota exceeded — prune oldest 30% and retry once
      try { pruneOldest(0.3); localStorage.setItem(cacheKey(path), payload); } catch { /* give up */ }
    }
  } catch { /* private mode — ignore */ }
}

function isRetryable(status) {
  return status === 429 || status === 504 || (status >= 500 && status < 600);
}

// After this long without a Jikan answer, the AniList backup starts in
// parallel and whichever answers first wins — a slow or rate-limited Jikan can
// no longer leave a page loading for 10+ seconds.
const HEDGE_MAX = 2000;
const HEDGE_MIN = 900;

// Jikan health, learnt from real responses during this session:
// - while Jikan has failed recently, AniList starts at once (no waiting);
// - otherwise the backup waits ~2x Jikan's typical response time.
const health = (() => {
  try { return JSON.parse(sessionStorage.getItem('zord_jikan_health') || 'null') || { ewma: 900, downUntil: 0 }; }
  catch { return { ewma: 900, downUntil: 0 }; }
})();
function saveHealth() { try { sessionStorage.setItem('zord_jikan_health', JSON.stringify(health)); } catch { /* ignore */ } }
function noteJikanOk(ms) { health.ewma = Math.round(health.ewma * 0.7 + ms * 0.3); health.downUntil = 0; saveHealth(); }
function noteJikanFail() { health.downUntil = Date.now() + 3 * 60 * 1000; saveHealth(); }
function hedgeDelay() {
  if (Date.now() < health.downUntil) return 0;
  return Math.max(HEDGE_MIN, Math.min(HEDGE_MAX, health.ewma * 2));
}

// One abort signal that fires on the caller's cancel OR our own timeout.
function linkSignals(signal, timeoutMs) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  const onAbort = () => ctrl.abort();
  if (signal) {
    if (signal.aborted) ctrl.abort();
    else signal.addEventListener('abort', onAbort, { once: true });
  }
  return {
    signal: ctrl.signal,
    done: () => { clearTimeout(timer); if (signal) signal.removeEventListener('abort', onAbort); },
  };
}

const abortError = () => {
  try { return new DOMException('Aborted', 'AbortError'); } catch { const e = new Error('Aborted'); e.name = 'AbortError'; return e; }
};

/**
 * MyAnimeList's popularity is a rank (1 = most popular), so `popularity` +
 * `desc` starts from the least known works. Callers mean "most popular first",
 * which is the number of members, descending.
 */
const wirePath = (path) => (/[?&]order_by=popularity(&|$)/.test(path) && /[?&]sort=desc(&|$)/.test(path)
  ? path.replace('order_by=popularity', 'order_by=members') : path);

/** Jikan only: retries transient failures; 429 gives up at once. */
async function fetchJikan(path, signal, { maxAttempts = MAX_ATTEMPTS, timeoutMs = ATTEMPT_TIMEOUT, fresh = false } = {}) {
  let lastErr;
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    if (signal?.aborted) throw abortError();
    const link = linkSignals(signal, timeoutMs);
    let retryAfterMs = 0;
    let stop = false;
    try {
      const res = await fetch(`${JIKAN_BASE}${wirePath(path)}`, { signal: link.signal, ...(fresh ? { cache: 'reload' } : {}) });
      if (res.ok) return await res.json();
      if (res.status === 429) {
        lastErr = new Error('Jikan HTTP 429');
        stop = true;
      } else if (isRetryable(res.status)) {
        lastErr = new Error(`Jikan HTTP ${res.status}`);
        const ra = parseInt(res.headers.get('retry-after') || '0', 10);
        retryAfterMs = ra > 0 ? Math.min(ra * 1000, 2000) : 800;
      } else {
        let msg = `Jikan HTTP ${res.status}`;
        try { const j = await res.json(); if (j?.message) msg = j.message; } catch {}
        lastErr = new Error(msg);
        stop = true;
      }
    } catch (err) {
      if (signal?.aborted) throw abortError();
      lastErr = err?.name === 'AbortError' ? new Error('انتهت مهلة الاتصال') : err;
      if (err?.name !== 'AbortError') noteJikanFail(); // unreachable: let other requests go straight to the backup
    } finally {
      link.done();
    }
    if (stop) break;
    if (attempt < maxAttempts - 1) {
      await new Promise(r => setTimeout(r, retryAfterMs || BASE_DELAY * Math.pow(2, attempt)));
    }
  }
  throw lastErr || new Error('تعذّر الاتصال بـ Jikan');
}

/**
 * Live fetch: Jikan first; AniList backup races in after hedgeDelay() or as
 * soon as Jikan fails. First good answer wins and is cached.
 */
function fetchLive(path, { signal, allowFallback = true, timeoutMs, maxAttempts, fresh = false } = {}) {
  return new Promise((resolve, reject) => {
    let settled = false;
    let jikanErr = null;
    let jikanDone = false;
    let fbState = 'idle'; // idle | running | failed
    let hedgeTimer = null;

    const finish = (fn, v) => {
      if (settled) return;
      settled = true;
      clearTimeout(hedgeTimer);
      fn(v);
    };
    const maybeFail = () => {
      if (jikanDone && jikanErr && fbState === 'failed') finish(reject, jikanErr);
    };
    const startFallback = () => {
      if (!allowFallback || fbState !== 'idle' || settled) return;
      fbState = 'running';
      anilistFallback(path)
        .then(fb => {
          if (fb) { if (!settled) writeCache(path, fb); finish(resolve, fb); }
          else { fbState = 'failed'; maybeFail(); }
        })
        .catch(() => { fbState = 'failed'; maybeFail(); });
    };

    if (signal) {
      if (signal.aborted) { reject(abortError()); return; }
      signal.addEventListener('abort', () => finish(reject, abortError()), { once: true });
    }

    const delay = hedgeDelay();
    if (delay === 0) startFallback(); else hedgeTimer = setTimeout(startFallback, delay);
    const t0 = Date.now();
    fetchJikan(path, signal, { timeoutMs, maxAttempts, fresh })
      .then(json => {
        jikanDone = true;
        noteJikanOk(Date.now() - t0);
        writeCache(path, json); // better data for next time, even if AniList won
        finish(resolve, json);
      })
      .catch(err => {
        jikanDone = true;
        if (err?.name === 'AbortError') { finish(reject, err); return; }
        noteJikanFail();
        jikanErr = err;
        if (!allowFallback) finish(reject, err);
        else if (fbState === 'idle') startFallback();
        else maybeFail();
      });
  });
}

function refreshInBackground(path) {
  // fire-and-forget; never throw into the UI
  // `fresh`: past the browser's and the service worker's own older copies.
  schedule(() => fetchLive(path, { fresh: true })).catch(() => {});
}

// ── Request coordination ──────────────────────────────────────────────────────
// Cap concurrent live requests (Jikan allows ~3/sec) and dedupe identical
// in-flight paths, so N components asking for the same page cost ONE request
// and a slow endpoint can never starve every other page.
const MAX_CONCURRENT = 4;
let activeRequests = 0;
const waiting = [];       // normal priority (lists, characters, prefetch)
const waitingHigh = [];   // the work's own page (/anime/{id}, /manga/{id})
const inflight = new Map();

// Two queues: the main detail request always jumps ahead of the secondary
// requests it spawned (characters, relations) and of background prefetches.
function schedule(task, highPriority = false, signal) {
  return new Promise((resolve, reject) => {
    const run = () => {
      if (signal?.aborted) {
        reject(abortError());
        const next = waitingHigh.shift() || waiting.shift();
        if (next) next();
        return;
      }
      activeRequests++;
      task()
        .then(resolve, reject)
        .finally(() => {
          activeRequests--;
          const next = waitingHigh.shift() || waiting.shift();
          if (next) next();
        });
    };
    if (activeRequests < MAX_CONCURRENT) run();
    else (highPriority ? waitingHigh : waiting).push(run);
  });
}

const isDetailPath = (path) => /^\/(anime|manga)\/\d+$/.test(path);

// Lists of works. A page that forgets to filter its list still never receives
// a banned work: it is dropped here, on the way out of the shared client. The
// cache keeps the raw answer, because the same list is allowed after unlocking.
const LIST_PATH = /^\/(?:(anime|manga)(?:\?|$)|top\/(anime|manga)(?:\?|$)|seasons\/|schedules)/;

function withoutBanned(path, json) {
  const match = LIST_PATH.exec(path);
  if (!match || !Array.isArray(json?.data)) return json;
  const section = match[1] || match[2] || 'anime';
  return { ...json, data: json.data.filter((item) => !isBlocked(withSection(item, section))) };
}

/**
 * Fetch a Jikan v4 path with stale-while-revalidate semantics.
 * Cached data (fresh or stale) is returned instantly; a stale cache triggers
 * a silent background refresh. With no cache, it fetches live.
 */
export async function jikanGet(path, options) {
  return withoutBanned(path, await requestJikan(path, options));
}

async function requestJikan(path, { signal, allowCache = true, allowFallback = true, priority, timeoutMs, maxAttempts } = {}) {
  if (allowCache) {
    const cached = readCache(path);
    if (cached) {
      if (isStale(cached.ts, CACHE_TTL, openedAt)) refreshInBackground(path); // stale → refresh silently
      return { data: cached.data, pagination: cached.pagination };
    }
  }
  // Dedupe: an identical path already in flight shares the same promise.
  // (Not shared when the caller can cancel: one caller's cancel must not
  // reject another caller's request.)
  if (!signal && inflight.has(path)) return inflight.get(path);
  const high = priority ?? isDetailPath(path);
  const p = schedule(() => fetchLive(path, { signal, allowFallback, timeoutMs, maxAttempts, fresh: !allowCache }), high, signal);
  if (signal) return p;
  const shared = p.finally(() => inflight.delete(path));
  inflight.set(path, shared);
  return shared;
}

/**
 * Fetch a Jikan list endpoint and return { items, hasNext }.
 */
export async function jikanList(path, opts = {}) {
  const json = await jikanGet(path, opts);
  return {
    items: json.data || [],
    hasNext: json.pagination?.has_next_page ?? false,
    total: json.pagination?.items?.total ?? null,
  };
}