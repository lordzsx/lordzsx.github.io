import test from 'node:test';
import assert from 'node:assert/strict';
import { FAMILIES, achievementList, achievementStats, finishedIn, goalYear, mergeEarned, newlyEarned, weekChallenges, weekProgress, weekStart } from './achievementsCore.js';
import { addDays } from './dayLogCore.js';

const stats = achievementStats({
  anime: [
    { malId: '1', status: 'مكتمل', type: 'Movie', genre: 'Action, Drama', releaseDate: '1988-07-16' },
    { malId: '2', status: 'يشاهد حالياً', type: 'TV', genre: 'Comedy' },
  ],
  manga: [{ malId: '3', status: 'يقرأ حالياً', type: 'Manhwa' }, { malId: '4', status: 'قراءة لاحقاً', type: 'Manga' }],
  sizeOf: (section, id) => ({ 'anime:1': 1, 'anime:2': 9, 'manga:3': 40 })[`${section}:${id}`] || 0,
});

test('numbers come from finished works and marks only', () => {
  assert.deepEqual([stats.finished, stats.movies, stats.classics, stats.genres, stats.episodes, stats.chapters, stats.origins, stats.library], [1, 1, 1, 2, 10, 40, 1, 4]);
});

test('an earned level stays when the number drops', () => {
  const earned = Object.fromEntries(newlyEarned(stats).map((k) => [k, '2026-12-30']));
  assert.ok(earned['episodes:10'] && earned['finished:1']);
  assert.deepEqual(newlyEarned(stats, earned), []);
  const later = achievementList({ ...stats, episodes: 0 }, earned).find((f) => f.id === 'episodes');
  assert.deepEqual([later.level, later.next], [1, 100]);
});

test('two devices keep the earlier day', () => {
  assert.deepEqual(mergeEarned({ a: '2026-12-30' }, { a: '2026-12-01', b: '2026-12-02' }), { a: '2026-12-01', b: '2026-12-02' });
});

test('every week has three different goals and the next week differs', () => {
  let start = weekStart('2026-12-30');
  assert.equal(start, '2026-12-27');
  for (let i = 0; i < 60; i += 1) {
    const goals = weekChallenges(start);
    assert.equal(new Set(goals.map((g) => g.id)).size, 3);
    assert.ok(goals.every((g) => g.target > 0));
    const next = addDays(start, 7);
    assert.notDeepEqual(goals, weekChallenges(next));
    start = next;
  }
});

test('a week counts its own days only', () => {
  const act = (n) => Array.from({ length: n }, (_, i) => `a:${i}:1`).concat(Array.from({ length: n }, (_, i) => `m:${i}:1`), ['c:a:1', 'c:a:2']);
  const days = Object.fromEntries([0, 1, 2, 3, 4].map((i) => [addDays('2026-12-27', i), act(40)]));
  assert.equal(weekProgress(days, '2026-12-31').done, true);
  assert.equal(weekProgress({ '2026-12-26': act(40) }, '2026-12-31').goals.every((g) => g.value === 0), true);
  assert.equal(weekProgress({}, '2027-01-02').daysLeft, 1);
});

test('the year goal counts a work once, in its year', () => {
  assert.equal(finishedIn({ '2027-01-01': ['c:a:1'], '2027-05-01': ['c:a:1', 'c:m:1'], '2026-12-31': ['c:a:9'] }, 2027), 2);
  assert.equal(goalYear(new Date(2026, 11, 30)), 2027);
  assert.equal(goalYear(new Date(2027, 0, 2)), 2027);
});

test('levels climb', () => {
  for (const f of FAMILIES) assert.deepEqual(f.levels, [...f.levels].sort((a, b) => a - b));
});
