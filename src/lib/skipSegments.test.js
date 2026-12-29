import test from 'node:test';
import assert from 'node:assert/strict';
import { parseSkipTimes, hasBonusScene } from './skipSegments.js';

test('reads ranges and spots a scene after the ending', () => {
  const { op, ed } = parseSkipTimes({ results: [{ skipType: 'ed', interval: { startTime: 1290, endTime: 1380 } }] });
  assert.equal(op, null);
  assert.equal(hasBonusScene(ed, 1420), true);
  assert.equal(hasBonusScene(ed, 1385), false);
  assert.equal(hasBonusScene(null, 1420), false);
});
