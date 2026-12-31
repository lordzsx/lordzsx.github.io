import test from 'node:test';
import assert from 'node:assert/strict';
import { airedFromLibrary, freshnessStart, groupByDay, releaseTime, sortLatest, startTime, withinFreshness } from './latestFilters.js';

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

test('works without a date close the list in both orders', () => {
  const a = { title: 'A', releasedAt: '2026-12-20T10:00:00Z' };
  const b = { title: 'B', releasedAt: '2026-12-22T10:00:00Z' };
  const none = { title: 'C' };
  assert.deepEqual(sortLatest([none, a, b], 'newest'), [b, a, none]);
  assert.deepEqual(sortLatest([none, a, b], 'oldest'), [a, b, none]);
});

test('a start known only by its year is not a date', () => {
  assert.equal(startTime({ aired: { from: '2027-01-01T00:00:00+00:00', string: '2027 to ?' } }), 0);
  assert.equal(startTime({ _announced: true, startMonth: null, aired: { from: '2027-01-01T00:00:00+00:00' } }), 0);
  assert.equal(startTime({ aired: { from: '2027-04-03T00:00:00+00:00', string: 'Apr 3, 2027 to ?' } }), Date.parse('2027-04-03T00:00:00Z'));
  assert.equal(startTime({ published: { from: '2027-04-03T00:00:00+00:00' } }), Date.parse('2027-04-03T00:00:00Z'));
});

test('groupByDay cuts a dated list into days', () => {
  const noon = new Date(2026, 11, 23, 12).getTime();
  const at = (days) => ({ releasedAt: new Date(2026, 11, 23 - days, 9).toISOString() });
  const groups = groupByDay([at(0), at(0), at(1), at(3), at(6), at(8), at(12), {}], noon);
  assert.deepEqual(groups.map((g) => [g.kind, g.items.length]), [
    ['today', 2], ['yesterday', 1], ['day', 1], ['day', 1], ['older', 2], ['undated', 1],
  ]);
});

test('a library work shows the episode that is out, not the next one', () => {
  assert.deepEqual(airedFromLibrary({ nextEpisode: 13, nextEpisodeAt: '2026-12-25T00:00:00Z' }, now), { nextEpisode: 12 });
  assert.deepEqual(airedFromLibrary({ nextEpisode: 1, nextEpisodeAt: '2026-12-25T00:00:00Z' }, now), { nextEpisode: null });
  assert.equal(airedFromLibrary({ nextEpisode: 13, nextEpisodeAt: '2026-12-22T00:00:00Z' }, now).nextEpisode, 13);
  assert.deepEqual(airedFromLibrary({}, now), { nextEpisode: null });
});
