import test from 'node:test';
import assert from 'node:assert/strict';
import { groupState, paintRange, withGroup } from './selectionCore.js';

const one = (key) => [{ key }];
const groups = [one('a'), [{ key: 'b1' }, { key: 'b2' }], one('c'), one('d')];
const keys = (map) => [...map.keys()].sort();

test('a series folder is all, some or none', () => {
  const some = withGroup(new Map(), one('b1'), true);
  assert.equal(groupState(some, groups[1]), 'some');
  assert.equal(groupState(withGroup(some, groups[1], true), groups[1]), 'all');
  assert.equal(groupState(new Map(), groups[1]), 'none');
});

test('dragging forward and back restores what was there before', () => {
  const before = withGroup(new Map(), one('d'), true);
  assert.deepEqual(keys(paintRange(before, groups, 0, 2, true)), ['a', 'b1', 'b2', 'c', 'd']);
  assert.deepEqual(keys(paintRange(before, groups, 0, 0, true)), ['a', 'd']);
});

test('a drag can start from the end and can also deselect', () => {
  const all = paintRange(new Map(), groups, 3, 0, true);
  assert.equal(all.size, 5);
  assert.deepEqual(keys(paintRange(all, groups, 2, 1, false)), ['a', 'd']);
});
