import test from 'node:test';
import assert from 'node:assert/strict';
import { orderFranchiseTimeline } from './timelineOrder.js';

const e = (id, format, year) => ({ aniListId: id, format, year, title: String(id) });

test('follows SEQUEL edges instead of release year', () => {
  const entries = [e(1, 'TV', 2020), e(2, 'TV', 2022), e(3, 'MOVIE', 2021)];
  const edges = [
    { from: 1, to: 2, relationType: 'SEQUEL' },
    { from: 3, to: 2, relationType: 'SEQUEL' },
  ];
  const out = orderFranchiseTimeline(entries, edges, 1).map((x) => x.aniListId);
  assert.equal(out[0], 1);
  assert.equal(out[out.length - 1], 2);
});

test('keeps every entry when relations contain a cycle', () => {
  const entries = [e(1, 'TV', 2020), e(2, 'TV', 2021)];
  const edges = [
    { from: 1, to: 2, relationType: 'SEQUEL' },
    { from: 2, to: 1, relationType: 'SEQUEL' },
  ];
  assert.equal(orderFranchiseTimeline(entries, edges, 1).length, 2);
});

test('places disconnected side stories after the main chain', () => {
  const entries = [e(1, 'TV', 2020), e(2, 'TV', 2021), e(9, 'SPECIAL', 2019)];
  const edges = [{ from: 1, to: 2, relationType: 'SEQUEL' }];
  const out = orderFranchiseTimeline(entries, edges, 1).map((x) => x.aniListId);
  assert.deepEqual(out.slice(0, 2), [1, 2]);
  assert.equal(out[2], 9);
});
