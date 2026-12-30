import test from 'node:test';
import assert from 'node:assert/strict';
import { dropRemoved } from './continueCleanup.js';

const list = [{ key: 'anime:1', at: 100 }, { key: 'manga:1', at: 100 }, { key: 'anime:2', at: 50 }];

test('a cleaned entry does not return from a device copy, older or equal', () => {
  assert.deepEqual(dropRemoved(list, '[["anime:1",100],["anime:2",60]]').map(e => e.key), ['manga:1']);
});
test('watching the work again after the cleanup keeps it', () => {
  assert.equal(dropRemoved([{ key: 'anime:1', at: 101 }], [['anime:1', 100]]).length, 1);
});
test('no record, or an unreadable one, changes nothing', () => {
  for (const raw of [undefined, null, '', '[]', '{bad', '{}']) assert.equal(dropRemoved(list, raw), list);
});
