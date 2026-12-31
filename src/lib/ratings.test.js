import test from 'node:test';
import assert from 'node:assert/strict';
import { averageOf, cleanEntry, cleanScore, groupByScore, isEmpty, mergeRatings, MAX_NOTE } from './ratingsCore.js';

test('only whole ratings from 1 to 10 count; 0 means not rated', () => {
  assert.deepEqual([0, 1, 8.4, 10, 11, '9', null, 'x'].map(cleanScore), [null, 1, 8, 10, null, 9, null, null]);
});

test('an entry is cleaned, and a broken one refused', () => {
  const e = cleanEntry({ s: 9, n: `  ${'x'.repeat(MAX_NOTE + 5)}`, at: 5, t: 'T' });
  assert.deepEqual([e.s, e.n.length, e.at, e.i], [9, MAX_NOTE, 5, '']);
  assert.equal(cleanEntry([]), null);
  assert.equal(isEmpty(cleanEntry({ s: null, n: ' ' })), true);
  assert.equal(isEmpty(cleanEntry({ n: 'note' })), false);
});

test('two devices join by work, the later change wins, and a deletion is not undone', () => {
  const a = { 'anime:1': { s: 9, n: '', at: 10 }, 'anime:2': { s: null, n: '', at: 30 } };
  const b = { 'anime:1': { s: 7, n: '', at: 20 }, 'anime:2': { s: 8, n: '', at: 5 }, 'manga:3': { s: 5, n: '', at: 1 } };
  const both = mergeRatings(a, b);
  assert.deepEqual([both['anime:1'].s, both['anime:2'].s, both['manga:3'].s], [7, null, 5]);
  assert.deepEqual(mergeRatings(b, a), both);
  assert.equal(averageOf(both), '6.0');
  assert.equal(averageOf({}), null);
});

test('works are grouped best first, ids that hold a colon included', () => {
  const groups = groupByScore({ 'anime:al:7': { s: 9, n: '', at: 1 }, 'manga:2': { s: 10, n: '', at: 2 }, 'anime:3': { s: 9, n: '', at: 3 }, 'anime:4': { s: null, n: 'only', at: 4 }, 'anime:5': { s: null, n: '', at: 5 } });
  assert.deepEqual(groups.map(([s, l]) => [s, l.map((w) => w.id)]), [[10, ['2']], [9, ['3', 'al:7']], [null, ['4']]]);
});
