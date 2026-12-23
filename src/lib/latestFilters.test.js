import test from 'node:test';
import assert from 'node:assert/strict';
import { freshnessStart, releaseTime, sortLatest, withinFreshness } from './latestFilters.js';

const now = Date.parse('2026-12-23T12:00:00Z');

test('releaseTime accepts ISO strings and Unix seconds', () => {
  assert.equal(releaseTime({ releasedAt: '2026-12-23T10:00:00Z' }), Date.parse('2026-12-23T10:00:00Z'));
  assert.equal(releaseTime({ releasedAt: 1798000000 }), 1798000000000);
  assert.equal(releaseTime({}), 0);
});

test('freshness windows include only recent releases', () => {
  assert.equal(withinFreshness({ releasedAt: '2026-12-23T10:00:00Z' }, 'today', now), true);
  assert.equal(withinFreshness({ releasedAt: '2026-12-20T10:00:00Z' }, 'today', now), false);
  assert.equal(withinFreshness({ releasedAt: '2026-12-20T10:00:00Z' }, 'week', now), true);
  assert.equal(withinFreshness({ releasedAt: '2026-12-01T10:00:00Z' }, 'week', now), false);
  assert.equal(withinFreshness({}, 'week', now), false);
  assert.equal(withinFreshness({}, 'all', now), true);
});

test('today starts at local midnight', () => {
  const start = new Date(freshnessStart('today', now));
  assert.equal(start.getHours(), 0);
  assert.equal(start.getMinutes(), 0);
});

test('sortLatest orders by release date and title', () => {
  const a = { title: 'Beta', releasedAt: '2026-12-20T10:00:00Z' };
  const b = { title: 'Alpha', releasedAt: '2026-12-22T10:00:00Z' };
  assert.deepEqual(sortLatest([a, b], 'newest'), [b, a]);
  assert.deepEqual(sortLatest([b, a], 'oldest'), [a, b]);
  assert.deepEqual(sortLatest([a, b], 'title'), [b, a]);
});
