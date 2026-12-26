import test from 'node:test';
import assert from 'node:assert/strict';
import { displayChapterTotal } from './chapterCount.js';

test('a fresh number above the stored one wins', () => {
  assert.equal(displayChapterTotal(951, 953), 953);
});

test('the stored number stays when the lookup finds nothing', () => {
  assert.equal(displayChapterTotal(951, 0), 951);
  assert.equal(displayChapterTotal(951, null), 951);
});

test('an empty stored count still shows the live one', () => {
  assert.equal(displayChapterTotal(0, 353), 353);
  assert.equal(displayChapterTotal(null, undefined), 0);
});
