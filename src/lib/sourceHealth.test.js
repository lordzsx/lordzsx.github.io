import test from 'node:test';
import assert from 'node:assert/strict';

class MemoryStorage {
  constructor() { this.map = new Map(); }
  getItem(key) { return this.map.has(key) ? this.map.get(key) : null; }
  setItem(key, value) { this.map.set(key, String(value)); }
  removeItem(key) { this.map.delete(key); }
}

globalThis.localStorage = new MemoryStorage();

const {
  recordSourceOutcome, sourceHealth, orderSourcesByScore, resetSourceHealth,
  SOURCE_HEALTH_CONSTANTS,
} = await import('./sourceHealth.js');

test('three consecutive failures open the circuit breaker', () => {
  resetSourceHealth();
  const now = 1_000_000;
  for (let i = 0; i < SOURCE_HEALTH_CONSTANTS.FAILURE_LIMIT; i += 1) {
    recordSourceOutcome('broken', { ok: false, error: 'timeout', now: now + i });
  }
  assert.equal(sourceHealth('broken', now + 10).state, 'open');
});

test('healthy multilingual sources rank above failing ones', () => {
  resetSourceHealth();
  recordSourceOutcome('good', { ok: true, ttfb: 700, soft: true, hasAr: true, hasEn: true });
  recordSourceOutcome('slow', { ok: false, error: 'timeout' });
  const ordered = orderSourcesByScore([
    { key: 'slow', lang: 'ar' },
    { key: 'good', lang: 'ar' },
  ]);
  assert.equal(ordered[0].key, 'good');
  assert.ok(sourceHealth('good').score > 50);
});
