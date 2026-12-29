import test from 'node:test';
import assert from 'node:assert/strict';
import { newForYou } from './newForYou.js';

test('lists only titles that are behind', () => {
  const entries = [{ malId: '1', number: 4 }, { malId: '2', number: 12 }, { malId: '3', number: 1 }];
  const latest = { 1: 7, 2: 12, 3: null };
  assert.deepEqual(newForYou(entries, (_, id) => latest[id]).map((e) => [e.malId, e.behind]), [['1', 3]]);
});
