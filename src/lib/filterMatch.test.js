import test from 'node:test';
import assert from 'node:assert/strict';
import { matchesFilter } from './filterMatch.js';

test('manga type filters match separator variants', () => {
  assert.equal(matchesFilter({ type: 'Manga' }, { types: ['manga'] }), true);
  assert.equal(matchesFilter({ type: 'Manhwa' }, { types: ['manhwa'] }), true);
  assert.equal(matchesFilter({ type: 'One-shot' }, { types: ['oneshot'] }), true);
  assert.equal(matchesFilter({ type: 'one_shot' }, { types: ['one-shot'] }), true);
  assert.equal(matchesFilter({ type: 'Light Novel' }, { types: ['lightnovel'] }), true);
  assert.equal(matchesFilter({ type: 'Manhua' }, { types: ['manga'] }), false);
});
