import test from 'node:test';
import assert from 'node:assert/strict';
import { addDays, mergeMonths, standing, streaks, sumDays, writeActs } from './dayLogCore.js';

test('doing and undoing on one day cancel out, also across devices', () => {
  let month = writeActs({}, '2026-12-30', ['a:21:5', 'a:21:6']);
  const cloud = month;
  month = writeActs(month, '2026-12-30', ['-a:21:5']);
  assert.deepEqual(standing(mergeMonths(cloud, month)['2026-12-30']), ['a:21:6']);
  assert.deepEqual(writeActs({}, '2026-12-30', ['-a:1:1']), { '2026-12-30': [] });
});

test('the same act from two devices counts once', () => {
  const both = mergeMonths({ '2026-12-30': ['m:13:1', 'm:13:2'] }, { '2026-12-30': ['m:13:2', 'c:a:21'] });
  assert.deepEqual(sumDays(both, '2026-12-01', '2026-12-31'), { episodes: 0, chapters: 2, finished: 1, works: 2, days: 1 });
});

test('ids with a colon stay one work', () => {
  assert.equal(sumDays({ '2026-12-30': ['a:al:99:1', 'a:al:99:2'] }, '2026-12-30', '2026-12-30').works, 1);
});

test('a streak survives until the day is over and crosses the year', () => {
  const on = ['a:1:1'];
  const days = { '2026-12-30': on, '2026-12-31': on, '2027-01-01': on, '2026-12-01': on };
  assert.deepEqual(streaks(days, '2027-01-02'), { now: 3, best: 3 });
  assert.equal(streaks(days, '2027-01-03').now, 0);
  assert.equal(addDays('2028-02-28', 1), '2028-02-29');
});
